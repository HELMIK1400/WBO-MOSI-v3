'use strict';

/**
 * WBO-MOSI v2 :: auto-detection
 *
 * Finds the WorkBuddy installation without a single hardcoded path.
 *
 * Five strategies run in order, cheapest and most authoritative first:
 *
 *   1. env override        WBO_INSTALL_DIR, for CI and multi-machine use
 *   2. Windows registry    Uninstall keys + App Paths
 *   3. running process     the exe that is actually executing right now
 *   4. known locations     Program Files / LocalAppData across every drive
 *   5. bounded scan        recursive walk, depth- and time-limited
 *
 * Every candidate is validated the same way before it is accepted: the folder
 * must look like an Electron install of this product, not merely carry the
 * name.
 */

const fs = require('fs-extra');
const path = require('path');
const os = require('os');
const { execFile } = require('child_process');

// A directory is only accepted if at least one of these exists inside it.
const MARKERS = ['WorkBuddyAI.exe', 'resources/app.asar', 'resources/app.asar.unpacked'];

// Directories that must never be walked — enormous, irrelevant, or both.
const SKIP = new Set([
  'windows',
  '$recycle.bin',
  'system volume information',
  'node_modules',
  '.git',
  'recovery',
  'perflogs',
  'config.msi',
  'msocache',
  'windows.old',
  'appdata'
]);

const REG_ROOTS = [
  'HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall',
  'HKLM\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall',
  'HKCU\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall'
];

const APP_PATHS = 'HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\App Paths\\WorkBuddyAI.exe';

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------

function exists(p) {
  try {
    return fs.existsSync(p);
  } catch {
    return false;
  }
}

function run(cmd, args, timeout = 4000) {
  return new Promise((resolve) => {
    try {
      execFile(cmd, args, { timeout, windowsHide: true, maxBuffer: 8 * 1024 * 1024 }, (err, stdout) => {
        resolve(err ? '' : String(stdout || ''));
      });
    } catch {
      resolve('');
    }
  });
}

function readVersion(dir) {
  const candidates = [
    path.join(dir, 'version'),
    path.join(dir, 'resources', 'app.asar.unpacked', 'cli', 'package.json')
  ];

  for (const file of candidates) {
    if (!exists(file)) continue;
    try {
      const raw = fs.readFileSync(file, 'utf8').trim();
      if (file.endsWith('.json')) {
        const pkg = JSON.parse(raw);
        if (pkg.version && pkg.version !== '0.0.0') return pkg.version;
        continue;
      }
      const first = raw.split(/\r?\n/)[0].trim();
      if (first) return first;
    } catch {
      /* try the next candidate */
    }
  }

  return null;
}

/**
 * Validate a candidate directory.
 * Returns the resolved absolute path when it is a real install, else null.
 */
function validate(dir) {
  if (!dir || typeof dir !== 'string') return null;

  let abs;
  try {
    abs = path.resolve(dir);
  } catch {
    return null;
  }

  if (!exists(abs)) return null;

  let stat;
  try {
    stat = fs.statSync(abs);
  } catch {
    return null;
  }
  if (!stat.isDirectory()) return null;

  for (const marker of MARKERS) {
    if (exists(path.join(abs, marker))) {
      return {
        installDir: abs,
        version: readVersion(abs),
        marker
      };
    }
  }

  return null;
}

/** Walk up from a path until something validates, max `depth` levels. */
function validateNear(filePath, depth = 3) {
  if (!filePath) return null;

  let dir;
  try {
    dir = path.resolve(filePath);
    const st = fs.statSync(dir);
    if (!st.isDirectory()) dir = path.dirname(dir);
  } catch {
    return null;
  }

  for (let i = 0; i <= depth; i++) {
    const hit = validate(dir);
    if (hit) return hit;

    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }

  return null;
}

function listDrives() {
  const drives = [];
  for (let code = 65; code <= 90; code++) {
    const root = `${String.fromCharCode(code)}:\\`;
    if (exists(root)) drives.push(root);
  }
  return drives;
}

function extractPaths(text) {
  const out = new Set();
  const re = /([A-Za-z]:\\[^"\r\n|<>]+)/g;
  let match;
  while ((match = re.exec(text)) !== null) {
    const raw = match[1].trim().replace(/[\\\s]+$/, '');
    if (raw.length > 3) out.add(raw);
  }
  return [...out];
}

// ---------------------------------------------------------------------------
// strategies
// ---------------------------------------------------------------------------

function strategyEnv() {
  const override = process.env.WBO_INSTALL_DIR;
  if (!override) return null;
  const hit = validate(override);
  return hit ? { ...hit, method: 'env' } : null;
}

async function strategyRegistry() {
  for (const root of REG_ROOTS) {
    const text = await run('reg', ['query', root, '/s', '/f', 'WorkBuddy', '/t', 'REG_SZ']);
    if (!text) continue;

    for (const candidate of extractPaths(text)) {
      const hit = validateNear(candidate, 3);
      if (hit) return { ...hit, method: 'registry' };
    }
  }

  // App Paths holds the exe path directly and is the most precise key there is.
  const appPath = await run('reg', ['query', APP_PATHS, '/ve']);
  for (const candidate of extractPaths(appPath)) {
    const hit = validateNear(candidate, 3);
    if (hit) return { ...hit, method: 'registry:app-paths' };
  }

  return null;
}

async function strategyProcess() {
  const wmic = await run('wmic', [
    'process',
    'where',
    "name='WorkBuddyAI.exe'",
    'get',
    'ExecutablePath',
    '/value'
  ]);

  for (const candidate of extractPaths(wmic)) {
    const hit = validateNear(candidate, 2);
    if (hit) return { ...hit, method: 'process:wmic' };
  }

  const ps = await run(
    'powershell',
    [
      '-NoProfile',
      '-NonInteractive',
      '-Command',
      "(Get-Process -Name WorkBuddyAI -ErrorAction SilentlyContinue | Select-Object -First 1 -ExpandProperty Path)"
    ],
    6000
  );

  for (const candidate of extractPaths(ps)) {
    const hit = validateNear(candidate, 2);
    if (hit) return { ...hit, method: 'process:powershell' };
  }

  return null;
}

function strategyKnownLocations() {
  const env = process.env;
  const bases = [];

  const push = (p) => {
    if (p) bases.push(p);
  };

  const programDirs = [
    env['ProgramFiles'],
    env['ProgramW6432'],
    env['ProgramFiles(x86)'],
    'C:\\Program Files',
    'C:\\Program Files (x86)'
  ];

  const userDirs = [
    env['LOCALAPPDATA'] && path.join(env['LOCALAPPDATA'], 'Programs'),
    env['LOCALAPPDATA'],
    env['APPDATA']
  ];

  const names = ['WorkBuddyAI', 'WorkBuddy', 'workbuddy'];

  for (const dir of [...programDirs, ...userDirs]) {
    if (!dir) continue;
    for (const name of names) push(path.join(dir, name));
  }

  for (const drive of listDrives()) {
    for (const name of names) {
      push(path.join(drive, name));
      push(path.join(drive, 'Program Files', name));
      push(path.join(drive, 'Program Files (x86)', name));
      push(path.join(drive, 'Apps', name));
      push(path.join(drive, 'Programs', name));
      push(path.join(drive, 'Software', name));
    }
  }

  for (const base of bases) {
    const hit = validate(base);
    if (hit) return { ...hit, method: 'known-locations' };
  }

  return null;
}

/**
 * Bounded recursive scan. Time-boxed and depth-boxed: an unbounded walk of
 * every drive is how a detector becomes a denial of service against itself.
 */
async function strategyScan({ budgetMs = 6000, maxDepth = 3, onProgress } = {}) {
  const deadline = Date.now() + budgetMs;
  const drives = listDrives();
  let visited = 0;

  const queue = drives.map((d) => ({ dir: d, depth: 0 }));

  while (queue.length) {
    if (Date.now() > deadline) break;

    const { dir, depth } = queue.shift();
    visited++;

    if (onProgress && visited % 200 === 0) {
      onProgress(`در حال اسکن دیسک… ${visited} پوشه بررسی شد`);
    }

    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }

    for (const entry of entries) {
      if (!entry.isDirectory()) continue;

      const lower = entry.name.toLowerCase();
      if (SKIP.has(lower)) continue;

      const full = path.join(dir, entry.name);

      if (/workbuddy/i.test(entry.name)) {
        const hit = validate(full);
        if (hit) return { ...hit, method: 'scan' };
      }

      if (depth < maxDepth) {
        // Only descend into plausible containers, never into random user data.
        const worthDescending =
          depth === 0 ||
          /^(program files( \(x86\))?|apps|programs|software|local|roaming|packages)$/i.test(entry.name) ||
          /workbuddy/i.test(entry.name);

        if (worthDescending) queue.push({ dir: full, depth: depth + 1 });
      }
    }
  }

  return null;
}

// ---------------------------------------------------------------------------
// public API
// ---------------------------------------------------------------------------

let cache = null;

/**
 * detect() — resolve the installation directory.
 *
 * @param {object}  opts
 * @param {boolean} opts.force       ignore the in-memory cache
 * @param {number}  opts.budgetMs    total wall-clock budget
 * @param {function} opts.onProgress receives Persian progress strings
 */
async function detect(opts = {}) {
  const { force = false, budgetMs = 15000, onProgress = null } = opts;

  if (cache && !force) return { ...cache, cached: true };

  const started = Date.now();
  const tried = [];
  const say = (msg) => {
    if (onProgress) onProgress(msg);
  };

  const deadline = started + budgetMs;

  const steps = [
    { name: 'env', fn: async () => strategyEnv() },
    { name: 'registry', fn: async () => strategyRegistry() },
    { name: 'process', fn: async () => strategyProcess() },
    { name: 'known', fn: async () => strategyKnownLocations() },
    {
      name: 'scan',
      fn: async () =>
        strategyScan({
          budgetMs: Math.max(1500, deadline - Date.now()),
          maxDepth: 3,
          onProgress: say
        })
    }
  ];

  for (const step of steps) {
    if (Date.now() > deadline && step.name !== 'env') {
      tried.push({ step: step.name, result: 'skipped: budget exhausted' });
      continue;
    }

    say(`در حال جستجو (${step.name})…`);

    let hit = null;
    try {
      hit = await step.fn();
    } catch (err) {
      tried.push({ step: step.name, result: `error: ${err.message}` });
      continue;
    }

    if (hit) {
      tried.push({ step: step.name, result: 'found' });
      const result = {
        ok: true,
        installDir: hit.installDir,
        version: hit.version,
        marker: hit.marker,
        method: hit.method || step.name,
        tried,
        elapsedMs: Date.now() - started,
        cached: false
      };
      cache = result;
      return result;
    }

    tried.push({ step: step.name, result: 'no match' });
  }

  return {
    ok: false,
    installDir: null,
    version: null,
    method: null,
    tried,
    elapsedMs: Date.now() - started,
    error: 'installation not found'
  };
}

function clearCache() {
  cache = null;
}

/** Structural description of a resolved install, used by the engine. */
function describe(installDir) {
  const unpacked = path.join(installDir, 'resources', 'app.asar.unpacked');

  const pick = (list, probe) => {
    for (const p of list) {
      if (exists(p) && (!probe || exists(path.join(p, probe)))) return p;
    }
    for (const p of list) if (exists(p)) return p;
    return list[0];
  };

  return {
    installDir,
    version: readVersion(installDir),
    templates: pick(
      [path.join(unpacked, 'resources', 'templates'), path.join(installDir, 'resources', 'templates')],
      null
    ),
    product: pick(
      [path.join(unpacked, 'cli', 'product.json'), path.join(installDir, 'cli', 'product.json')],
      null
    ),
    dist: pick(
      [path.join(unpacked, 'cli', 'dist'), path.join(installDir, 'cli', 'dist')],
      'codebuddy.js'
    )
  };
}

module.exports = {
  detect,
  describe,
  validate,
  readVersion,
  clearCache,
  listDrives,
  MARKERS,
  SKIP
};
