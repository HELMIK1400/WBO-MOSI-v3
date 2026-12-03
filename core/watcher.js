'use strict';

/**
 * WBO-MOSI v3 :: auto-healing guard
 *
 * Polls the product manifest every 60 seconds. A changed hash means the vendor
 * pushed an update and replaced the patched tree; the guard re-runs the full
 * install pipeline immediately and re-baselines.
 *
 * This module has two modes:
 *
 *   library    required by server.js, driven by the dashboard
 *   service    executed directly (require.main === module), which is how the
 *              Windows service runs it — no dashboard, no console, everything
 *              appended to guard.log
 */

const fs = require('fs-extra');
const path = require('path');
const { EventEmitter } = require('events');

const engine = require('./engine');
const i18n = require('./i18n');

const DEFAULT_INTERVAL = 60000;

class Watcher extends EventEmitter {
  constructor(options = {}) {
    super();
    this.intervalMs = Number(options.intervalMs) || DEFAULT_INTERVAL;
    this.timer = null;
    this.lastHash = null;
    this.checks = 0;
    this.heals = 0;
    this.busy = false;
    this.startedAt = null;
    this.lastCheckAt = null;
    this.lastHealAt = null;
    this.lastError = null;
  }

  get running() {
    return this.timer !== null;
  }

  target() {
    return engine.ctx.targets ? engine.ctx.targets.product : null;
  }

  state() {
    return {
      running: this.running,
      intervalMs: this.intervalMs,
      target: this.target(),
      checks: this.checks,
      heals: this.heals,
      startedAt: this.startedAt,
      lastCheckAt: this.lastCheckAt,
      lastHealAt: this.lastHealAt,
      lastError: this.lastError,
      hash: this.lastHash ? this.lastHash.slice(0, 12) : null
    };
  }

  async start() {
    if (this.running) {
      engine.say(engine.msg('guard.running'), 'warn');
      return this.state();
    }

    const target = this.target();
    if (!target) {
      engine.say(engine.msg('guard.nopath'), 'warn');
      return this.state();
    }

    engine.say(engine.msg('guard.start', { sec: this.intervalMs / 1000 }), 'head');
    engine.say(engine.msg('guard.target', { name: path.basename(target) }), 'dim');

    this.startedAt = new Date().toISOString();
    this.lastHash = await engine.hashFile(target);

    if (this.lastHash) {
      engine.say(engine.msg('guard.baseline', { hash: this.lastHash.slice(0, 16) }), 'dim');
    } else {
      engine.say(engine.msg('guard.unreadable'), 'warn');
    }

    this.timer = setInterval(() => {
      this.tick().catch((err) => {
        this.lastError = err.message;
        engine.say(engine.msg('guard.error', { err: err.message }), 'error');
      });
    }, this.intervalMs);

    if (typeof this.timer.unref === 'function') this.timer.unref();

    this.emit('started', this.state());
    return this.state();
  }

  stop() {
    if (!this.running) return this.state();

    clearInterval(this.timer);
    this.timer = null;
    engine.say(engine.msg('guard.stopped'), 'warn');
    this.emit('stopped', this.state());
    return this.state();
  }

  async tick() {
    if (this.busy) {
      engine.say(engine.msg('guard.busy'), 'dim');
      return;
    }

    const target = this.target();
    if (!target) {
      engine.say(engine.msg('guard.missingTarget'), 'warn');
      return;
    }

    this.checks++;
    this.lastCheckAt = new Date().toISOString();

    const current = await engine.hashFile(target);

    if (!current) {
      this.lastError = 'target unreadable';
      engine.say(engine.msg('guard.writeInProgress'), 'warn');
      return;
    }

    if (this.lastHash === null) {
      this.lastHash = current;
      engine.say(engine.msg('guard.rebase', { hash: current.slice(0, 16) }), 'ok');
      return;
    }

    if (current === this.lastHash) {
      engine.say(engine.msg('guard.check', { n: this.checks }), 'dim');
      return;
    }

    // Drift detected.
    engine.say(engine.msg('guard.update'), 'alert');
    engine.say(
      engine.msg('guard.hash', {
        old: this.lastHash.slice(0, 16),
        new: current.slice(0, 16)
      }),
      'warn'
    );

    this.busy = true;
    try {
      const report = await engine.install();
      this.heals++;
      this.lastHealAt = new Date().toISOString();
      this.lastHash = await engine.hashFile(target);

      engine.say(
        engine.msg('guard.heal.done', {
          n: this.heals,
          state: report.ok ? engine.msg('guard.heal.ok') : engine.msg('guard.heal.err')
        }),
        report.ok ? 'success' : 'error'
      );

      this.emit('healed', { report, state: this.state() });
    } catch (err) {
      this.lastError = err.message;
      engine.say(engine.msg('guard.heal.fail', { err: err.message }), 'error');
    } finally {
      this.busy = false;
    }
  }

  async forceCheck() {
    await this.tick();
    return this.state();
  }
}

const watcher = new Watcher();

module.exports = watcher;
module.exports.Watcher = Watcher;
module.exports.DEFAULT_INTERVAL = DEFAULT_INTERVAL;

// ---------------------------------------------------------------------------
// Service mode — executed directly by the Windows service
// ---------------------------------------------------------------------------

if (require.main === module) {
  const LOG_PATH = process.env.WBO_GUARD_LOG || 'D:\\WBO-MOSI\\guard.log';
  const LANG = process.env.WBO_LANG || 'fa';

  i18n.setLang(LANG);

  const stamp = () => new Date().toISOString();

  function append(line) {
    const text = `[${stamp()}] ${line}\n`;
    try {
      fs.ensureDirSync(path.dirname(LOG_PATH));
      fs.appendFileSync(LOG_PATH, text, 'utf8');
    } catch {
      /* log target unwritable — never kill the service over it */
    }
  }

  engine.onLog((entry) => append(`[${entry.level}] ${entry.text}`));
  append('--- WBO-MOSI Guard starting ---');
  append(`pid=${process.pid} node=${process.version} log=${LOG_PATH} lang=${LANG}`);

  (async () => {
    try {
      const det = await require('./autodetect').detect({ force: true });
      if (!det.ok) {
        append('installation not found — guard idle, retrying every 60s');
      } else {
        engine.ctx.installDir = det.installDir;
        engine.ctx.version = det.version;
        engine.ctx.detectedBy = det.method;
        engine.ctx.targets = require('./autodetect').describe(det.installDir);
        append(`installation: ${det.installDir} (v${det.version || '?'})`);
      }
    } catch (err) {
      append(`detection failed: ${err.message}`);
    }

    await watcher.start();

    // Keep the process alive even if the interval handle was unref'd.
    setInterval(() => {}, 1 << 30);
  })().catch((err) => {
    append(`fatal: ${err && err.stack ? err.stack : err}`);
    process.exit(1);
  });

  process.on('SIGTERM', () => {
    append('SIGTERM — guard stopping');
    watcher.stop();
    process.exit(0);
  });

  process.on('SIGINT', () => {
    append('SIGINT — guard stopping');
    watcher.stop();
    process.exit(0);
  });

  process.on('uncaughtException', (err) => {
    append(`uncaught: ${err && err.stack ? err.stack : err}`);
  });
}
