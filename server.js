'use strict';

/**
 * WBO-MOSI v3 :: control server
 *
 * Express serves the bilingual dashboard; a WebSocket channel carries the
 * engine log stream, layer progress, guard status, and operator commands.
 */

const path = require('path');
const http = require('http');
const { execFile } = require('child_process');
const express = require('express');
const { WebSocketServer } = require('ws');
const fse = require('fs-extra');

const engine = require('./core/engine');
const watcher = require('./core/watcher');
const autodetect = require('./core/autodetect');
const i18n = require('./core/i18n');
const service = require('./core/service');

const PREFERRED_PORT = Number(process.env.WBO_PORT) || 7321;
const HOST = process.env.WBO_HOST || '127.0.0.1';
const GUARD_AT_BOOT = process.argv.includes('--guard');

// Windows reserves dynamic port bands (Hyper-V / WSL / Docker claim them at
// boot) and a bind inside one fails with EACCES, not EADDRINUSE. Keep 7321 as
// first choice, then walk forward instead of dying.
const PORT_CANDIDATES = [PREFERRED_PORT, 7418, 7500, 8081, 8090, 9099];

let portIndex = 0;
let activePort = PORT_CANDIDATES[0];

const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

// ws re-emits the HTTP server's 'error' on the WebSocketServer instance.
// Without a listener that re-emit is an unhandled 'error' and Node exits
// before the bind-retry logic ever sees it.
wss.on('error', (err) => {
  engine.say(engine.msg('server.socket.error', { err: err.code || err.message }), 'error');
});

app.disable('x-powered-by');
app.use(express.json({ limit: '256kb' }));
app.use(express.static(path.join(__dirname, 'public'), { etag: false, maxAge: 0 }));

// ---------------------------------------------------------------------------
// broadcast
// ---------------------------------------------------------------------------

function broadcast(payload) {
  const data = JSON.stringify(payload);
  for (const client of wss.clients) {
    if (client.readyState === 1) {
      try {
        client.send(data);
      } catch {
        /* dead socket, reaped on close */
      }
    }
  }
}

// sc/schtasks are subprocess calls; poll them at most every few seconds.
let guardCache = { at: 0, value: null };

async function guardStatus(force = false) {
  if (!force && guardCache.value && Date.now() - guardCache.at < 5000) return guardCache.value;
  const value = await service.getStatus();
  guardCache = { at: Date.now(), value };
  return value;
}

async function pushStatus() {
  try {
    const state = await engine.status();
    const guard = await guardStatus();
    broadcast({ type: 'status', state, watcher: watcher.state(), guard });
  } catch (err) {
    broadcast({
      type: 'status',
      state: { error: err.message },
      watcher: watcher.state(),
      guard: guardCache.value
    });
  }
}

// ---------------------------------------------------------------------------
// console capture
// ---------------------------------------------------------------------------

const COLOR = {
  info: '\x1b[32m',
  ok: '\x1b[92m',
  warn: '\x1b[33m',
  error: '\x1b[91m',
  step: '\x1b[36m',
  head: '\x1b[95m',
  alert: '\x1b[1;91m',
  success: '\x1b[1;92m',
  dim: '\x1b[90m'
};
const RESET = '\x1b[0m';

engine.onLog((entry) => {
  const stamp = new Date(entry.ts).toLocaleTimeString('en-GB', { hour12: false });
  const color = COLOR[entry.level] || COLOR.info;
  process.stdout.write(`[${stamp}] ${color}${entry.text}${RESET}\n`);
  broadcast({ ...entry, type: 'log' });
});

const native = {
  log: console.log.bind(console),
  warn: console.warn.bind(console),
  error: console.error.bind(console)
};

function safeString(value) {
  try {
    return typeof value === 'object' ? JSON.stringify(value) : String(value);
  } catch {
    return String(value);
  }
}

function capture(level, original) {
  return (...args) => {
    const text = args
      .map((a) => (typeof a === 'string' ? a : a instanceof Error ? a.stack || a.message : safeString(a)))
      .join(' ');
    original(...args);
    broadcast({ type: 'log', text, level, ts: new Date().toISOString() });
  };
}

console.log = capture('info', native.log);
console.warn = capture('warn', native.warn);
console.error = capture('error', native.error);

// ---------------------------------------------------------------------------
// HTTP
// ---------------------------------------------------------------------------

app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    engine: 'WBO-MOSI v3',
    lang: i18n.getLang(),
    uptime: process.uptime(),
    clients: wss.clients.size,
    port: activePort
  });
});

app.get('/api/status', async (req, res) => {
  try {
    const state = await engine.status();
    res.json({ ok: true, state, watcher: watcher.state(), guard: await guardStatus() });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.get('/api/guard', async (req, res) => {
  try {
    res.json({ ok: true, guard: await guardStatus(true), service: service.SERVICE_NAME });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.get('/api/i18n', (req, res) => {
  res.json({ lang: i18n.getLang(), langs: i18n.LANGS, dir: i18n.dirOf() });
});

// ---------------------------------------------------------------------------
// guard install helpers
// ---------------------------------------------------------------------------

function runScript(scriptName, args = []) {
  return new Promise((resolve) => {
    const script = path.join(__dirname, 'tools', scriptName);
    execFile(
      process.execPath,
      [script, '--json', ...args],
      { timeout: 90000, windowsHide: true },
      (err, stdout) => {
        const text = String(stdout || '').trim();
        const line = text.split(/\r?\n/).filter(Boolean).pop() || '';
        try {
          resolve(JSON.parse(line));
        } catch {
          resolve({ ok: false, error: err ? err.message : 'no output from ' + scriptName });
        }
      }
    );
  });
}

// ---------------------------------------------------------------------------
// WebSocket protocol
// ---------------------------------------------------------------------------

async function handle(ws, raw) {
  let msg;
  try {
    msg = JSON.parse(raw.toString());
  } catch {
    ws.send(JSON.stringify({ type: 'error', text: engine.msg('server.frame.invalid') }));
    return;
  }

  const action = msg && msg.action;

  try {
    switch (action) {
      case 'lang': {
        const lang = i18n.setLang(msg.lang);
        ws.send(JSON.stringify({ type: 'lang', lang, dir: i18n.dirOf(lang) }));
        engine.say(lang === 'fa' ? 'زبان رابط به فارسی تغییر کرد' : 'interface language set to English', 'dim');
        pushStatus();
        break;
      }

      case 'detect': {
        const result = await autodetect.detect({
          force: true,
          onProgress: (m) =>
            broadcast({ type: 'log', text: m, level: 'dim', ts: new Date().toISOString() })
        });
        ws.send(JSON.stringify({ type: 'result', action, ok: result.ok, detect: result }));
        pushStatus();
        break;
      }

      case 'install': {
        broadcast({ type: 'busy', action, active: true });
        const report = await engine.install();
        ws.send(JSON.stringify({ type: 'result', action, ok: report.ok, report }));
        pushStatus();
        broadcast({ type: 'busy', action, active: false });
        break;
      }

      case 'revert': {
        broadcast({ type: 'busy', action, active: true });
        const report = await engine.revert();
        ws.send(JSON.stringify({ type: 'result', action, ok: report.ok, report }));
        pushStatus();
        broadcast({ type: 'busy', action, active: false });
        break;
      }

      case 'watch': {
        const state = await watcher.start();
        ws.send(JSON.stringify({ type: 'result', action, ok: state.running, watcher: state }));
        pushStatus();
        break;
      }

      case 'unwatch': {
        const state = watcher.stop();
        ws.send(JSON.stringify({ type: 'result', action, ok: true, watcher: state }));
        pushStatus();
        break;
      }

      case 'guard-status': {
        const guard = await guardStatus(true);
        ws.send(JSON.stringify({ type: 'guard', guard }));
        break;
      }

      case 'guard-install': {
        engine.say(engine.msg('svc.installing'), 'step');
        broadcast({ type: 'busy', action, active: true });

        const result = await runScript('install-guard.js');

        if (result.needsElevation) {
          engine.say(engine.msg('svc.noAdmin'), 'warn');
        } else if (result.ok) {
          engine.say(engine.msg('svc.installed'), 'success');
        } else {
          engine.say(engine.msg('svc.failed', { err: result.error || 'unknown' }), 'error');
        }

        // The elevated child may still be finishing; give it a beat.
        await new Promise((r) => setTimeout(r, 2500));
        const guard = await guardStatus(true);

        ws.send(JSON.stringify({ type: 'result', action, ok: result.ok, guard, service: result }));
        pushStatus();
        broadcast({ type: 'busy', action, active: false });
        break;
      }

      case 'guard-uninstall': {
        engine.say(engine.msg('svc.removing'), 'step');
        broadcast({ type: 'busy', action, active: true });

        const result = await runScript('uninstall-guard.js');

        if (result.needsElevation) engine.say(engine.msg('svc.noAdmin'), 'warn');
        else if (result.ok) engine.say(engine.msg('svc.removed'), 'success');
        else engine.say(engine.msg('svc.failed', { err: result.error || 'unknown' }), 'error');

        await new Promise((r) => setTimeout(r, 1500));
        const guard = await guardStatus(true);

        ws.send(JSON.stringify({ type: 'result', action, ok: result.ok, guard, service: result }));
        pushStatus();
        broadcast({ type: 'busy', action, active: false });
        break;
      }

      case 'status': {
        const state = await engine.status();
        ws.send(
          JSON.stringify({
            type: 'status',
            state,
            watcher: watcher.state(),
            guard: await guardStatus()
          })
        );
        break;
      }

      case 'ping': {
        ws.send(JSON.stringify({ type: 'pong', ts: Date.now() }));
        break;
      }

      default:
        ws.send(JSON.stringify({ type: 'error', text: engine.msg('server.cmd.unknown', { action }) }));
    }
  } catch (err) {
    engine.say(engine.msg('server.cmd.fail', { action, err: err.message }), 'error');
    ws.send(JSON.stringify({ type: 'error', action, text: err.message }));
    broadcast({ type: 'busy', action, active: false });
  }
}

wss.on('connection', async (ws, req) => {
  ws.isAlive = true;
  ws.on('pong', () => {
    ws.isAlive = true;
  });

  engine.say(
    engine.msg('server.client.connect', {
      addr: req.socket.remoteAddress,
      n: wss.clients.size
    }),
    'dim'
  );

  ws.send(
    JSON.stringify({
      type: 'hello',
      engine: 'WBO-MOSI v3',
      port: activePort,
      lang: i18n.getLang(),
      dir: i18n.dirOf(),
      installDir: engine.ctx.installDir,
      version: engine.ctx.version,
      watcher: watcher.state(),
      guard: await guardStatus()
    })
  );

  ws.on('message', (raw) => {
    handle(ws, raw).catch((err) =>
      engine.say(engine.msg('server.dispatch.fail', { err: err.message }), 'error')
    );
  });

  ws.on('close', () =>
    engine.say(engine.msg('server.client.close', { n: wss.clients.size }), 'dim')
  );
  ws.on('error', () => {});

  pushStatus();
});

const heartbeat = setInterval(() => {
  for (const ws of wss.clients) {
    if (ws.isAlive === false) {
      ws.terminate();
      continue;
    }
    ws.isAlive = false;
    try {
      ws.ping();
    } catch {
      /* ignore */
    }
  }
}, 30000);

heartbeat.unref();

// ---------------------------------------------------------------------------
// boot
// ---------------------------------------------------------------------------

server.on('error', (err) => {
  const retryable = err.code === 'EACCES' || err.code === 'EADDRINUSE';

  if (retryable && portIndex < PORT_CANDIDATES.length - 1) {
    const failed = activePort;
    portIndex++;
    engine.say(
      engine.msg('server.port.reserved', {
        port: failed,
        code: err.code,
        next: PORT_CANDIDATES[portIndex]
      }),
      'warn'
    );
    setTimeout(() => server.listen(PORT_CANDIDATES[portIndex], HOST), 150);
    return;
  }

  process.stderr.write(`\n  cannot bind ${HOST}:${activePort} — ${err.code} ${err.message}\n\n`);
  process.exit(1);
});

function boot() {
  server.listen(activePort, HOST, async () => {
    activePort = server.address().port;

    const banner = [
      '',
      '  ┌────────────────────────────────────────────────────────────┐',
      '  │   WBO-MOSI  v3   ::   ENGINE ONLINE                        │',
      '  └────────────────────────────────────────────────────────────┘',
      `     dashboard   http://${HOST}:${activePort}`,
      `     socket      ws://${HOST}:${activePort}/ws`,
      `     project     ${__dirname}`,
      ''
    ].join('\n');

    process.stdout.write(banner + '\n');

    // install.bat reads this to open the browser on whatever port actually bound.
    try {
      await fse.outputFile(path.join(__dirname, 'data', 'port.txt'), String(activePort), 'utf8');
    } catch {
      /* non-fatal */
    }

    engine.say(engine.msg('server.online'), 'success');
    if (activePort !== PREFERRED_PORT) {
      engine.say(
        engine.msg('server.port.shift', { pref: PREFERRED_PORT, port: activePort }),
        'warn'
      );
    }

    try {
      const det = await autodetect.detect({});
      if (det.ok) {
        engine.ctx.installDir = det.installDir;
        engine.ctx.version = det.version;
        engine.ctx.detectedBy = det.method;
        engine.ctx.targets = autodetect.describe(det.installDir);
        engine.say(
          engine.msg('server.detected', {
            version: det.version || '?',
            dir: det.installDir
          }),
          'ok'
        );
      } else {
        engine.say(engine.msg('server.notfound'), 'warn');
      }
    } catch (err) {
      engine.say(engine.msg('server.detect.fail', { err: err.message }), 'warn');
    }

    if (GUARD_AT_BOOT) {
      engine.say(engine.msg('server.guard.boot'), 'warn');
      await watcher.start();
    }

    pushStatus();
  });
}

boot();

function shutdown(signal) {
  process.stdout.write(`\n  ${signal} — shutting down\n`);
  watcher.stop();
  clearInterval(heartbeat);
  for (const ws of wss.clients) {
    try {
      ws.close(1001, 'server shutdown');
    } catch {
      /* ignore */
    }
  }
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 1500).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('uncaughtException', (err) =>
  engine.say(engine.msg('server.uncaught', { err: err.message }), 'error')
);
process.on('unhandledRejection', (err) =>
  engine.say(engine.msg('server.unhandled', { err: err && err.message ? err.message : err }), 'error')
);
