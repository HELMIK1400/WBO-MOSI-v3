'use strict';

/**
 * WBO-MOSI v3 :: remove the background guard
 *
 *   node tools/uninstall-guard.js [--json]
 *
 * Removes "WBO-MOSI Guard" from both backends (service and scheduled task).
 * Elevates through UAC when needed.
 */

const service = require('../core/service');

const JSON_OUT = process.argv.includes('--json');

function emit(payload) {
  if (JSON_OUT) {
    process.stdout.write(JSON.stringify(payload) + '\n');
    return;
  }

  console.log('');
  console.log('  WBO-MOSI v3 :: REMOVE BACKGROUND GUARD');
  console.log('  ' + '-'.repeat(58));
  console.log('  service   ' + service.SERVICE_NAME);
  console.log('');

  if (payload.needsElevation) {
    console.log('  administrator required — UAC prompt issued');
  } else if (payload.ok) {
    console.log(payload.already ? '  nothing to remove' : '  REMOVED');
  } else {
    console.log('  FAILED: ' + (payload.error || 'unknown error'));
  }
  console.log('');
}

(async () => {
  const elevated = await service.isElevated();

  if (!elevated) {
    emit({ ok: false, needsElevation: true });
    await service.elevate(__filename, ['--json']);
    process.exit(0);
  }

  const result = await service.uninstall();
  emit(result);
  process.exit(result.ok ? 0 : 1);
})().catch((err) => {
  emit({ ok: false, error: err && err.message ? err.message : String(err) });
  process.exit(1);
});
