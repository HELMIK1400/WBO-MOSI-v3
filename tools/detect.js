'use strict';

/**
 * WBO-MOSI v2 :: detection CLI
 *
 *   node tools/detect.js [--verbose]
 *
 * Prints where the engine believes WorkBuddy lives, how it found it, and the
 * version string it read. Nothing is modified.
 */

const autodetect = require('../core/autodetect');

const verbose = process.argv.includes('--verbose');

(async () => {
  console.log('');
  console.log('  WBO-MOSI v2 :: INSTALLATION DETECTION');
  console.log('  ' + '-'.repeat(64));

  const started = Date.now();

  const result = await autodetect.detect({
    force: true,
    onProgress: (m) => {
      if (verbose) console.log('    .. ' + m);
    }
  });

  console.log('');
  if (result.ok) {
    console.log('  FOUND');
    console.log('    path     ' + result.installDir);
    console.log('    version  ' + (result.version || 'unknown'));
    console.log('    method   ' + result.method);
    console.log('    marker   ' + result.marker);
    console.log('    elapsed  ' + (Date.now() - started) + ' ms');

    const layout = autodetect.describe(result.installDir);
    console.log('');
    console.log('  LAYOUT');
    for (const [key, value] of Object.entries(layout)) {
      if (key === 'installDir' || key === 'version') continue;
      console.log('    ' + key.padEnd(10) + value);
    }
  } else {
    console.log('  NOT FOUND');
    console.log('    ' + (result.error || 'unknown'));
  }

  if (verbose) {
    console.log('');
    console.log('  STRATEGIES');
    for (const step of result.tried || []) {
      console.log('    ' + step.step.padEnd(10) + step.result);
    }
  }

  console.log('');
  process.exit(result.ok ? 0 : 1);
})();
