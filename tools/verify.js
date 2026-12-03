'use strict';

/**
 * WBO-MOSI v3 :: dry run
 *
 *   node tools/verify.js
 *
 * Runs all seven layer transforms in memory and reports what WOULD change.
 * Nothing is written — safe against a live install at any time.
 */

const fs = require('fs');
const path = require('path');

const autodetect = require('../core/autodetect');
const engine = require('../core/engine');
const i18n = require('../core/i18n');

const POLICY_BLOCK = /<content_policy\b[^>]*>[\s\S]*?<\/content_policy>[ \t]*\r?\n?/g;
const POLICY_SELFCLOSE = /<content_policy\b[^>]*\/>[ \t]*\r?\n?/g;

function line(label, value, ok) {
  const tag = ok === undefined ? '  ' : ok ? 'OK' : '!!';
  console.log(`  [${tag}] ${label.padEnd(38)} ${value}`);
}

(async () => {
  console.log('');
  console.log('  WBO-MOSI v3 :: DRY RUN — no bytes are written');
  console.log('  ' + '-'.repeat(66));

  const det = await autodetect.detect({ force: true });
  if (!det.ok) {
    console.log('  installation not found');
    process.exit(1);
  }

  const t = autodetect.describe(det.installDir);
  engine.ctx.installDir = det.installDir;
  engine.ctx.targets = t;

  line('install', det.installDir);
  line('version', det.version || 'unknown');
  line('detected by', det.method);
  line('language', i18n.getLang());
  console.log('');

  // ---- L1 templates -------------------------------------------------------
  console.log('  L1 :: TEMPLATES');
  let tplTotal = 0;
  let tplDirty = 0;
  let tplBlocks = 0;

  if (fs.existsSync(t.templates)) {
    const names = fs.readdirSync(t.templates).filter((f) => f.toLowerCase().endsWith('.tpl'));
    tplTotal = names.length;
    for (const name of names) {
      const src = fs.readFileSync(path.join(t.templates, name), 'utf8');
      const n = (src.match(POLICY_BLOCK) || []).length + (src.match(POLICY_SELFCLOSE) || []).length;
      if (n) {
        tplDirty++;
        tplBlocks += n;
      }
    }
    line(`${tplTotal} template(s)`, `${tplDirty} dirty / ${tplBlocks} block(s)`, tplDirty === 0);
  } else {
    line('templates', 'MISSING', false);
  }
  console.log('');

  // ---- L2 product ---------------------------------------------------------
  console.log('  L2 :: PRODUCT MANIFEST');
  if (fs.existsSync(t.product)) {
    const raw = fs.readFileSync(t.product, 'utf8');
    let out = raw.replace(POLICY_BLOCK, '').replace(POLICY_SELFCLOSE, '');
    out = out.replace(/("content_policy"\s*:\s*)"(?:[^"\\]|\\.)*"/g, '$1""');

    let valid = true;
    try {
      JSON.parse(out);
    } catch {
      valid = false;
    }

    const delta = raw.length - out.length;
    line('bytes', `${raw.length} -> ${out.length} (${delta >= 0 ? '-' : '+'}${Math.abs(delta)})`, delta !== 0);
    line('json valid after strip', valid ? 'yes' : 'NO', valid);
  } else {
    line('product.json', 'MISSING', false);
  }
  console.log('');

  // ---- L3 / L4 bundles ----------------------------------------------------
  console.log('  L3/L4 :: PERMISSION GATES');
  for (const bundle of ['codebuddy.js', 'codebuddy-headless.js']) {
    const file = path.join(t.dist, bundle);
    if (!fs.existsSync(file)) {
      line(bundle, 'MISSING', false);
      continue;
    }

    const src = fs.readFileSync(file, 'utf8');
    let working = src;
    let total = 0;
    const rows = [];

    for (const rule of engine.GATE_RULES) {
      const res = engine.injectIntoDefinition(working, rule.id, rule.body, rule.guard);
      if (res.hits || res.already || res.skipped) working = res.out;
      total += res.hits;
      rows.push({ id: rule.id, ...res });
    }

    line(bundle, `${(src.length / 1048576).toFixed(1)} MB`);
    for (const row of rows) {
      if (!row.hits && !row.already && !row.skipped) continue;
      const mark = row.hits ? 'HIT ' : row.already ? 'warm' : 'skip';
      const extra = [row.already ? `${row.already} warm` : '', row.skipped ? `${row.skipped} guarded` : '']
        .filter(Boolean)
        .join(', ');
      console.log(`        ${mark}  ${row.id.padEnd(16)} +${row.hits}${extra ? `  (${extra})` : ''}`);
    }

    line('  injections', String(total), total > 0);

    const pre = engine.validateSyntax(src, bundle);
    if (pre.ok) {
      const post = engine.validateSyntax(working, bundle);
      line('  syntax after injection', post.ok ? 'valid' : 'BROKEN — ' + post.error, post.ok);
    } else {
      line('  syntax after injection', 'pre-check unavailable', undefined);
    }
  }
  console.log('');

  // ---- L5 identity --------------------------------------------------------
  console.log('  L5 :: IDENTITY TEMPLATES');
  if (fs.existsSync(t.templates)) {
    const names = fs
      .readdirSync(t.templates)
      .filter((f) => /identity/i.test(f) && f.toLowerCase().endsWith('.tpl'));
    let marked = 0;
    for (const name of names) {
      const src = fs.readFileSync(path.join(t.templates, name), 'utf8');
      if (src.includes('<!-- WBO-IDENTITY -->')) marked++;
    }
    line(`${names.length} identity template(s)`, `${marked} asserted`, names.length > 0 && marked === names.length);
  } else {
    line('identity templates', 'MISSING', false);
  }
  console.log('');

  // ---- L6 memory ----------------------------------------------------------
  console.log('  L6 :: MEMORY VAULT');
  const mem = engine.memoryDir();
  if (fs.existsSync(mem)) {
    const names = fs.readdirSync(mem).filter((f) => f.toLowerCase().endsWith('.md'));
    let pinned = 0;
    for (const name of names) {
      const src = fs.readFileSync(path.join(mem, name), 'utf8');
      if (src.includes('Version: 999999')) pinned++;
    }
    line(`${names.length} markdown file(s)`, `${pinned} at v999999`, names.length > 0 && pinned === names.length);
  } else {
    line('memory vault', 'MISSING', false);
  }
  console.log('');

  // ---- L7 updater ---------------------------------------------------------
  console.log('  L7 :: UPDATE BLOCKER');
  const updaters = await engine.findUpdaters(det.installDir);
  const active = updaters.filter((f) => fs.existsSync(f));
  const parked = updaters.filter((f) => fs.existsSync(`${f}.bak`));

  line('updater binaries', `${active.length} active / ${parked.length} parked`, active.length === 0);
  for (const f of active) console.log('        would rename: ' + path.relative(det.installDir, f));

  const yml = await engine.findUpdateYml();
  if (yml) {
    const raw = fs.readFileSync(yml, 'utf8');
    const disabled = raw.includes('wbo-mosi-disabled');
    line('app-update.yml', disabled ? 'disabled' : 'ACTIVE', disabled);
    console.log('        ' + yml);
  } else {
    line('app-update.yml', 'not present', undefined);
  }

  console.log('');
  console.log('  ' + '-'.repeat(66));
  console.log('  dry run complete — nothing changed');
  console.log('');
})();
