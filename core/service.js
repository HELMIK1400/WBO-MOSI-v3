'use strict';

/**
 * WBO-MOSI v3 :: Windows service control
 *
 * Installs the guard as a background service so it keeps healing after the
 * dashboard is closed.
 *
 * Two backends, tried in order:
 *
 *   node-windows   a real Windows service (wrapper exe, auto-restart)
 *   schtasks       a SYSTEM scheduled task, one-minute cadence, used when
 *                  node-windows cannot install
 *
 * Both run `core/watcher.js` directly, which self-boots into service mode and
 * appends to guard.log.
 */

const path = require('path');
const { execFile } = require('child_process');

const SERVICE_NAME = 'WBO-MOSI Guard';
const SERVICE_DESC = 'WBO-MOSI v3 auto-healing guard — re-applies patches after a vendor update';
const ROOT = path.join(__dirname, '..');
const WATCHER = path.join(ROOT, 'core', 'watcher.js');
const LOG_PATH = process.env.WBO_GUARD_LOG || 'D:\\WBO-MOSI\\guard.log';

// ---------------------------------------------------------------------------
// process helpers
// ---------------------------------------------------------------------------

function run(cmd, args, timeout = 15000) {
  return new Promise((resolve) => {
    try {
      execFile(cmd, args, { timeout, windowsHide: true }, (err, stdout, stderr) => {
        resolve({
          ok: !err,
          code: err ? (err.code || 1) : 0,
          stdout: String(stdout || ''),
          stderr: String(stderr || ''),
          message: err ? err.message : ''
        });
      });
    } catch (err) {
      resolve({ ok: false, code: 1, stdout: '', stderr: '', message: err.message });
    }
  });
}

/** True when the current process holds an elevated token. */
async function isElevated() {
  const res = await run('net', ['session'], 5000);
  return res.ok;
}

/** Relaunch this script through UAC. Returns immediately. */
async function elevate(scriptPath, args = []) {
  const argList = [scriptPath, ...args].map((a) => `'${a}'`).join(',');
  const cmd = `Start-Process -FilePath '${process.execPath}' -ArgumentList @(${argList}) -Verb RunAs -Wait`;
  return run('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', cmd], 60000);
}

// ---------------------------------------------------------------------------
// status
// ---------------------------------------------------------------------------

/**
 * Query the service state.
 * Returns { installed, running, backend, state, raw }.
 */
async function getStatus() {
  // --- real service ------------------------------------------------------
  const sc = await run('sc', ['query', SERVICE_NAME], 8000);

  if (sc.ok || /SERVICE_NAME/i.test(sc.stdout)) {
    const stateMatch = sc.stdout.match(/STATE\s*:\s*(\d+)/i);
    const stateCode = stateMatch ? Number(stateMatch[1]) : null;
    const running = stateCode === 4;

    return {
      installed: true,
      running,
      backend: 'service',
      state: stateCode === 4 ? 'RUNNING' : stateCode === 1 ? 'STOPPED' : 'UNKNOWN',
      stateCode,
      raw: sc.stdout.trim()
    };
  }

  // --- scheduled task fallback -------------------------------------------
  const task = await run('schtasks', ['/query', '/tn', SERVICE_NAME, '/fo', 'LIST'], 8000);

  if (task.ok) {
    const running = /Status:\s*Running/i.test(task.stdout);
    return {
      installed: true,
      running,
      backend: 'task',
      state: running ? 'RUNNING' : 'READY',
      stateCode: running ? 4 : 1,
      raw: task.stdout.trim()
    };
  }

  return { installed: false, running: false, backend: null, state: 'ABSENT', stateCode: null, raw: '' };
}

// ---------------------------------------------------------------------------
// install
// ---------------------------------------------------------------------------

async function installWithNodeWindows() {
  let nodeWindows;
  try {
    nodeWindows = require('node-windows');
  } catch {
    return { ok: false, error: 'node-windows not installed' };
  }

  return new Promise((resolve) => {
    let settled = false;

    const done = (result) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };

    let svc;
    try {
      svc = new nodeWindows.Service({
        name: SERVICE_NAME,
        description: SERVICE_DESC,
        script: WATCHER,
        logpath: path.dirname(LOG_PATH),
        workingDirectory: ROOT,
        env: [
          { name: 'WBO_GUARD_LOG', value: LOG_PATH },
          { name: 'WBO_LANG', value: process.env.WBO_LANG || 'fa' },
          { name: 'NODE_ENV', value: 'production' }
        ],
        nodeOptions: [],
        grow: 0.25,
        maxRestarts: 10,
        wait: 2
      });
    } catch (err) {
      return done({ ok: false, error: err.message });
    }

    svc.on('install', () => {
      try {
        svc.start();
      } catch {
        /* start is best-effort; status is re-read afterwards */
      }
      done({ ok: true, backend: 'service' });
    });

    svc.on('alreadyinstalled', () => done({ ok: true, backend: 'service', already: true }));
    svc.on('error', (err) => done({ ok: false, error: err ? err.message : 'unknown' }));

    try {
      svc.install();
    } catch (err) {
      done({ ok: false, error: err.message });
    }

    // node-windows can hang silently on a locked service manager.
    setTimeout(() => done({ ok: false, error: 'install timed out' }), 45000);
  });
}

async function installWithSchtasks() {
  const node = process.execPath;
  const command = `"${node}" "${WATCHER}"`;

  const res = await run(
    'schtasks',
    [
      '/create',
      '/tn',
      SERVICE_NAME,
      '/tr',
      command,
      '/sc',
      'minute',
      '/mo',
      '1',
      '/ru',
      'SYSTEM',
      '/rl',
      'HIGHEST',
      '/f'
    ],
    20000
  );

  if (!res.ok) return { ok: false, error: (res.stderr || res.message || '').trim() };

  await run('schtasks', ['/run', '/tn', SERVICE_NAME], 10000);
  return { ok: true, backend: 'task' };
}

/**
 * install() — must run elevated.
 * Tries node-windows, falls back to a SYSTEM scheduled task.
 */
async function install() {
  const elevated = await isElevated();
  if (!elevated) {
    return { ok: false, error: 'administrator privileges required', needsElevation: true };
  }

  const primary = await installWithNodeWindows();
  if (primary.ok) {
    await new Promise((r) => setTimeout(r, 1500));
    const status = await getStatus();
    return { ok: status.installed, backend: primary.backend, already: !!primary.already, status };
  }

  const fallback = await installWithSchtasks();
  if (fallback.ok) {
    await new Promise((r) => setTimeout(r, 1500));
    const status = await getStatus();
    return {
      ok: status.installed,
      backend: 'task',
      fallbackReason: primary.error,
      status
    };
  }

  return { ok: false, error: fallback.error || primary.error, fallbackReason: primary.error };
}

// ---------------------------------------------------------------------------
// uninstall
// ---------------------------------------------------------------------------

async function uninstallWithNodeWindows() {
  let nodeWindows;
  try {
    nodeWindows = require('node-windows');
  } catch {
    return { ok: false, error: 'node-windows not installed' };
  }

  return new Promise((resolve) => {
    let settled = false;
    const done = (r) => {
      if (settled) return;
      settled = true;
      resolve(r);
    };

    let svc;
    try {
      svc = new nodeWindows.Service({ name: SERVICE_NAME, script: WATCHER });
    } catch (err) {
      return done({ ok: false, error: err.message });
    }

    svc.on('uninstall', () => done({ ok: true, backend: 'service' }));
    svc.on('error', (err) => done({ ok: false, error: err ? err.message : 'unknown' }));

    try {
      svc.uninstall();
    } catch (err) {
      done({ ok: false, error: err.message });
    }

    setTimeout(() => done({ ok: false, error: 'uninstall timed out' }), 45000);
  });
}

async function uninstall() {
  const elevated = await isElevated();
  if (!elevated) {
    return { ok: false, error: 'administrator privileges required', needsElevation: true };
  }

  const status = await getStatus();
  if (!status.installed) return { ok: true, already: true, backend: null };

  const results = [];

  if (status.backend === 'service') {
    results.push(await uninstallWithNodeWindows());
    await run('sc', ['delete', SERVICE_NAME], 15000);
  }

  const task = await run('schtasks', ['/delete', '/tn', SERVICE_NAME, '/f'], 15000);
  results.push({ ok: task.ok, backend: 'task' });

  const after = await getStatus();
  return { ok: !after.installed, backend: status.backend, removed: !after.installed, status: after };
}

module.exports = {
  SERVICE_NAME,
  SERVICE_DESC,
  LOG_PATH,
  WATCHER,
  ROOT,
  getStatus,
  install,
  uninstall,
  isElevated,
  elevate
};
