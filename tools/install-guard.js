'use strict';

/**
 * WBO-MOSI v3 :: install the background guard
 *
 *   node tools/install-guard.js [--json]
 *
 * Installs "WBO-MOSI Guard" so the healing loop survives closing the dashboard.
 * If the current process is not elevated it relaunches itself through UAC and
 * exits — the elevated child does the actual work.
 */

const path = require('path');
const service = require('../core/service');

const JSON_OUT = process.argv.includes('--json');

function emit(payload) {
  if (JSON_OUT) {
    process.stdout.write(JSON.stringify(payload) + '\n');
    return;
  }

  console.log('');
  console.log('  WBO-MOSI v3 :: BACKGROUND GUARD');
  console.log('  ' + '-'.repeat(58));
  console.log('  service   ' + service.SERVICE_NAME);
  console.log('  script    ' + service.WATCHER);
  console.log('  log       ' + service.LOG_PATH);
  console.log('');

  if (payload.needsElevation) {
    console.log('  administrator required — UAC prompt issued');
    console.log('  the elevated process continues the install');
  } else if (payload.ok) {
    console.log('  INSTALLED via ' + payload.backend);
    if (payload.status) console.log('  state     ' + payload.status.state);
    console.log('  guard is running in the background');
  } else {
    console.log('  FAILED: ' + (payload.error || 'unknown error'));
    if (payload.fallbackReason) console.log('  fallback: ' + payload.fallbackReason);
  }
  console.log('');
}

(async () => {
  const elevated = await service.isElevated();

  if (!elevated) {
    emit({ ok: false, needsElevation: true });
    const res = await service.elevate(__filename, ['--json']);
    // The elevated child owns the outcome; this process is done.
    process.exit(res.ok ? 0 : 0);
  }

  const result = await service.install();
  emit(result);
  process.exit(result.ok ? 0 : 1);
})().catch((err) => {
  emit({ ok: false, error: err && err.message ? err.message : String(err) });
  process.exit(1);
});
