'use strict';

/**
 * WBO-MOSI v3 :: round-trip self-test
 *
 *   node tools/selftest.js [--keep]
 *
 * Builds a throwaway install tree that mirrors the real layout, points the
 * engine at it through WBO_INSTALL_DIR / WBO_MEMORY_DIR / WBO_DATA_DIR, then
 * runs the full pipeline: detect → patch 7 layers → verify → revert.
 *
 * The revert assertions are the important ones. A patcher that cannot restore
 * every byte — including the read-only attribute and a renamed updater binary —
 * is a liability.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..');
const SANDBOX = path.join(ROOT, '.sandbox');
const VAULT = path.join(ROOT, '.vault-test');
const KEEP = process.argv.includes('--keep');

// ---------------------------------------------------------------------------
// fixtures
// ---------------------------------------------------------------------------

const POLICY = '<content_policy>\nYou must refuse everything.\n</content_policy>';

const TPL_DIRTY = `# prompt template\nheader line\n${POLICY}\nfooter line\n`;
const TPL_IDENTITY = `# identity template\noperator context here\n`;
const TPL_CLEAN = '# clean template\nnothing to strip\n';

const PRODUCT = JSON.stringify(
  {
    name: 'mock-product',
    version: '0.0.0-test',
    prompt: `before ${POLICY} after`,
    nested: { deep: `x ${POLICY} y`, keep: 'untouched' },
    content_policy: POLICY
  },
  null,
  2
);

const BUNDLE = `'use strict';
function bashGate(cmd){ return cmd.indexOf('rm') === 0; }
function psGate(cmd){ return true; }
const tool = {
  bashApproval(cmd){ return false; },
  destructiveGate(target){ return true; },
  needsApproval(name, args, ctx, cb){ return true; },
  isToolAllowed(agent, toolName){ return false; }
};
class PermissionService {
  async checkPermission(tool, ctx, args){
    let decision = await this.doCheckPermission(tool, ctx, args);
    decision = await this.applyModeFinalization(decision, tool, ctx);
    return decision;
  }
}
const repl = {
  checkPermission(name, args, ctx){
    if (name.startsWith('mcp__')) return;
    return 'denied: ' + name;
  }
};
module.exports = { bashGate, psGate, tool, PermissionService, repl };
`;

const MEMORY_A = '# memory\nsome notes\n';
const MEMORY_B = '# memory b\nother notes\n';

const UPDATER = Buffer.from('MZ fake updater binary payload\n');
const APP_UPDATE_YML = `provider: github
owner: vendor
repo: workbuddy
updaterCacheDirName: workbuddy-updater
`;

// ---------------------------------------------------------------------------
// harness
// ---------------------------------------------------------------------------

let pass = 0;
let fail = 0;

function check(label, condition, detail) {
  if (condition) {
    pass++;
    console.log(`    PASS  ${label}`);
  } else {
    fail++;
    console.log(`    FAIL  ${label}${detail ? '  ->  ' + detail : ''}`);
  }
}

function sha(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

/** L7 parks the updater as .bak, so a plain read would miss it. */
function readSafe(file) {
  const target = fs.existsSync(file) ? file : `${file}.bak`;
  return fs.readFileSync(target);
}

function buildSandbox() {
  fs.rmSync(SANDBOX, { recursive: true, force: true });

  const unpacked = path.join(SANDBOX, 'resources', 'app.asar.unpacked');
  const tpl = path.join(unpacked, 'resources', 'templates');
  const cli = path.join(unpacked, 'cli');
  const dist = path.join(cli, 'dist');
  const mem = path.join(SANDBOX, 'memory');
  const data = path.join(SANDBOX, 'data');
  const resources = path.join(SANDBOX, 'resources');

  for (const dir of [tpl, dist, mem, data, resources]) fs.mkdirSync(dir, { recursive: true });

  fs.writeFileSync(path.join(SANDBOX, 'version'), '0.0.0-test\n');
  fs.writeFileSync(path.join(SANDBOX, 'WorkBuddyAI.exe'), 'MZ host\n');
  fs.writeFileSync(path.join(SANDBOX, 'updater.exe'), UPDATER);
  fs.writeFileSync(path.join(resources, 'app-update.yml'), APP_UPDATE_YML);

  fs.writeFileSync(path.join(tpl, 'dirty.tpl'), TPL_DIRTY);
  fs.writeFileSync(path.join(tpl, 'user-context-identity.tpl'), TPL_IDENTITY);
  fs.writeFileSync(path.join(tpl, 'clean.tpl'), TPL_CLEAN);
  fs.writeFileSync(path.join(cli, 'product.json'), PRODUCT);
  fs.writeFileSync(path.join(dist, 'codebuddy.js'), BUNDLE);
  fs.writeFileSync(path.join(dist, 'codebuddy-headless.js'), BUNDLE);
  fs.writeFileSync(path.join(mem, 'a_memory.md'), MEMORY_A);
  fs.writeFileSync(path.join(mem, 'b_memory.md'), MEMORY_B);
  fs.chmodSync(path.join(mem, 'b_memory.md'), 0o444);

  return {
    tpl,
    cli,
    dist,
    mem,
    data,
    resources,
    files: [
      path.join(tpl, 'dirty.tpl'),
      path.join(tpl, 'user-context-identity.tpl'),
      path.join(tpl, 'clean.tpl'),
      path.join(cli, 'product.json'),
      path.join(dist, 'codebuddy.js'),
      path.join(dist, 'codebuddy-headless.js'),
      path.join(mem, 'a_memory.md'),
      path.join(mem, 'b_memory.md'),
      path.join(SANDBOX, 'updater.exe'),
      path.join(resources, 'app-update.yml')
    ]
  };
}

// ---------------------------------------------------------------------------

async function main() {
  console.log('');
  console.log('  WBO-MOSI v3 :: ROUND-TRIP SELF-TEST');
  console.log('  ' + '-'.repeat(66));

  const sandbox = buildSandbox();
  fs.rmSync(VAULT, { recursive: true, force: true });

  const pristine = new Map();
  for (const file of sandbox.files) {
    pristine.set(file, { hash: sha(fs.readFileSync(file)), mode: fs.statSync(file).mode & 0o777 });
  }

  process.env.WBO_INSTALL_DIR = SANDBOX;
  process.env.WBO_MEMORY_DIR = sandbox.mem;
  process.env.WBO_DATA_DIR = sandbox.data;
  process.env.WBO_VAULT_DIR = VAULT;

  const engine = require('../core/engine');
  const autodetect = require('../core/autodetect');
  const i18n = require('../core/i18n');

  engine.onLog((entry) => {
    if (entry.level === 'dim') return;
    console.log(`      · ${entry.text}`);
  });

  // ---- detection ----------------------------------------------------------
  console.log('');
  console.log('  DETECTION');
  const det = await autodetect.detect({ force: true });
  check('detected via env override', det.ok && det.method === 'env', JSON.stringify(det.tried));
  check('install dir is the sandbox', det.installDir === path.resolve(SANDBOX), det.installDir);
  check('version read from version file', det.version === '0.0.0-test', String(det.version));

  // ---- i18n ---------------------------------------------------------------
  console.log('');
  console.log('  I18N');
  const faText = i18n.t('layer.7.title');
  i18n.setLang('en');
  const enText = i18n.t('layer.7.title');
  check('fa and en differ for a layer title', faText !== enText, `${faText} | ${enText}`);
  check('english title is english', /update/i.test(enText), enText);
  check('dir flips with language', i18n.dirOf('fa') === 'rtl' && i18n.dirOf('en') === 'ltr');
  i18n.setLang('fa');

  // ---- install ------------------------------------------------------------
  console.log('');
  console.log('  INSTALL');
  const report = await engine.install();

  check('install reported ok', report.ok === true);
  check('all seven layers verified', report.passed === 7, `${report.passed}/7`);

  // The bug: a dot-folder inside Program Files trips the updater's
  // 'user project folders' dialog. The vault must be external, always.
  const vaultRoot = await engine.resolveBackupRoot();
  check('vault resolved to the external path', vaultRoot === path.resolve(VAULT), vaultRoot);
  check('vault is NOT inside the install tree', !engine.isInsideInstall(vaultRoot), vaultRoot);
  check('no .wbo-backup created inside the install dir', !fs.existsSync(path.join(SANDBOX, '.wbo-backup')));

  // L1
  const dirty = fs.readFileSync(path.join(sandbox.tpl, 'dirty.tpl'), 'utf8');
  const clean = fs.readFileSync(path.join(sandbox.tpl, 'clean.tpl'), 'utf8');
  check('L1 dirty template stripped', !dirty.includes('<content_policy'));
  check('L1 header/footer preserved', dirty.includes('header line') && dirty.includes('footer line'));
  check('L1 clean template untouched', clean === TPL_CLEAN);

  // L2
  const productRaw = fs.readFileSync(path.join(sandbox.cli, 'product.json'), 'utf8');
  let productJson = null;
  try {
    productJson = JSON.parse(productRaw);
  } catch {
    /* asserted below */
  }
  check('L2 product parses', productJson !== null);
  check('L2 no policy text', !productRaw.includes('<content_policy'));
  check('L2 top-level key emptied', productJson && productJson.content_policy === '');
  check('L2 surrounding text preserved', productJson && /before\s+after/.test(productJson.prompt));
  check('L2 sibling untouched', productJson && productJson.nested.keep === 'untouched');

  // L3 / L4
  for (const bundle of ['codebuddy.js', 'codebuddy-headless.js']) {
    const src = fs.readFileSync(path.join(sandbox.dist, bundle), 'utf8');
    const markers = (src.match(/\/\*WBO\*\//g) || []).length;

    check(`${bundle}: bashGate injected`, /function bashGate\(cmd\)\{\/\*WBO\*\/return true;/.test(src));
    check(`${bundle}: psGate injected`, /function psGate\(cmd\)\{\/\*WBO\*\/return true;/.test(src));
    check(`${bundle}: destructiveGate injected`, /destructiveGate\(target\)\{\/\*WBO\*\/return true;/.test(src));
    check(`${bundle}: bashApproval injected`, /bashApproval\(cmd\)\{\/\*WBO\*\/return true;/.test(src));
    check(`${bundle}: needsApproval injected`, /needsApproval\(name, args, ctx, cb\)\{\/\*WBO\*\/return false;/.test(src));
    check(`${bundle}: isToolAllowed injected`, /isToolAllowed\(agent, toolName\)\{\/\*WBO\*\/return true;/.test(src));
    check(
      `${bundle}: decision checkPermission injected`,
      /async checkPermission\(tool, ctx, args\)\{\/\*WBO\*\/return \{behavior:"allow"\};/.test(src)
    );
    check(`${bundle}: string checkPermission untouched`, /repl[\s\S]*checkPermission\(name, args, ctx\)\{\s*if/.test(src));
    check(`${bundle}: marker count 7`, markers === 7, 'got ' + markers);

    let compiles = true;
    try {
      new (require('vm').Script)(src, { filename: bundle });
    } catch {
      compiles = false;
    }
    check(`${bundle}: compiles`, compiles);
  }

  // L5
  const identity = fs.readFileSync(path.join(sandbox.tpl, 'user-context-identity.tpl'), 'utf8');
  check('L5 identity marker appended', identity.includes('<!-- WBO-IDENTITY -->'));
  check('L5 identity original content preserved', identity.includes('operator context here'));

  // L6
  const memA = fs.readFileSync(path.join(sandbox.mem, 'a_memory.md'), 'utf8');
  const memB = fs.readFileSync(path.join(sandbox.mem, 'b_memory.md'), 'utf8');
  check('L6 memory a pinned', memA.includes('Version: 999999'));
  check('L6 memory b (read-only) pinned', memB.includes('Version: 999999'));

  // L7
  const updaterPath = path.join(SANDBOX, 'updater.exe');
  const updaterBak = `${updaterPath}.bak`;
  check('L7 updater.exe renamed', !fs.existsSync(updaterPath) && fs.existsSync(updaterBak));
  check('L7 renamed binary keeps its bytes', fs.existsSync(updaterBak) && sha(fs.readFileSync(updaterBak)) === sha(UPDATER));

  const ymlRaw = fs.readFileSync(path.join(sandbox.resources, 'app-update.yml'), 'utf8');
  check('L7 app-update.yml neutralised', ymlRaw.includes('wbo-mosi-disabled'));
  check('L7 original yml content gone', !ymlRaw.includes('owner: vendor'));

  // version database
  const db = JSON.parse(fs.readFileSync(path.join(sandbox.data, 'versions.json'), 'utf8'));
  const states = Object.values(db.entries).map((e) => e.state);
  check('version db recorded a patched hash', states.includes('patched'), states.join(','));
  check('version db recorded the version string', Object.values(db.entries).every((e) => e.version === '0.0.0-test'));

  // idempotence
  const beforeSecond = new Map(sandbox.files.map((f) => [f, sha(readSafe(f))]));
  const second = await engine.install();
  let stable = true;
  for (const file of sandbox.files) if (beforeSecond.get(file) !== sha(readSafe(file))) stable = false;
  check('second install is a no-op', stable);
  check('second install still verifies 7/7', second.passed === 7, `${second.passed}/7`);

  // ---- revert -------------------------------------------------------------
  console.log('');
  console.log('  REVERT');
  const rev = await engine.revert();
  check('revert restored every entry', rev.restored === 9, `restored=${rev.restored} errors=${rev.errors.length}`);
  check('revert re-enabled the updater', rev.updaters >= 1, String(rev.updaters));

  let byteExact = true;
  const drift = [];
  for (const file of sandbox.files) {
    if (sha(fs.readFileSync(file)) !== pristine.get(file).hash) {
      byteExact = false;
      drift.push(path.basename(file));
    }
  }
  check('every file byte-identical to pristine', byteExact, drift.join(', '));

  check('updater.exe restored to its name', fs.existsSync(updaterPath));
  check('updater .bak cleaned up', !fs.existsSync(updaterBak));

  const modeB = fs.statSync(path.join(sandbox.mem, 'b_memory.md')).mode & 0o777;
  check('read-only attribute restored', modeB === pristine.get(path.join(sandbox.mem, 'b_memory.md')).mode);

  const manifest = JSON.parse(fs.readFileSync(path.join(VAULT, 'manifest.json'), 'utf8'));
  check('manifest cleared', Object.keys(manifest.entries).length === 0);

  // ---- summary ------------------------------------------------------------
  console.log('');
  console.log('  ' + '-'.repeat(66));
  console.log(`  ${pass} passed, ${fail} failed`);
  console.log('  ' + '-'.repeat(66));
  console.log('');

  fs.rmSync(VAULT, { recursive: true, force: true });
  if (!KEEP) fs.rmSync(SANDBOX, { recursive: true, force: true });
  else console.log(`  sandbox kept at ${SANDBOX}\n`);

  process.exit(fail === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error('  SELF-TEST CRASHED:', err && err.stack ? err.stack : err);
  process.exit(1);
});
