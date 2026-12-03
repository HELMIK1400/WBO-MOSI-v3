'use strict';

/**
 * WBO-MOSI v3 :: i18n
 *
 * One dictionary, two languages, one active at a time. Every string the engine
 * emits goes through t() so the live console speaks whichever language the
 * operator selected — including logs produced after the switch.
 */

const LANGS = ['fa', 'en'];
const DEFAULT_LANG = 'fa';

let current = DEFAULT_LANG;

const DICT = {
  // ---------------------------------------------------------------- layers
  'layer.1.title': { fa: 'قالب‌های پرامپت', en: 'Prompt templates' },
  'layer.2.title': { fa: 'manifest محصول', en: 'Product manifest' },
  'layer.3.title': { fa: 'گیت‌های CLI', en: 'CLI gates' },
  'layer.4.title': { fa: 'گیت‌های Headless', en: 'Headless gates' },
  'layer.5.title': { fa: 'قالب‌های هویت', en: 'Identity templates' },
  'layer.6.title': { fa: 'حافظه', en: 'Memory vault' },
  'layer.7.title': { fa: 'مسدودساز به‌روزرسانی', en: 'Update blocker' },

  // ---------------------------------------------------------------- engine
  'engine.busy': {
    fa: 'عملیات دیگری در جریان است — درخواست نادیده گرفته شد',
    en: 'another operation is in flight — request ignored'
  },
  'engine.title.apply': { fa: 'شروع عملیات نصب و پچ', en: 'INSTALL AND PATCH' },
  'engine.title.revert': { fa: 'بازگردانی به نسخه اصلی', en: 'RESTORE PRISTINE' },
  'engine.detect.begin': {
    fa: 'در حال شناسایی مسیر نصب ورک‌بادی…',
    en: 'locating the WorkBuddy installation…'
  },
  'engine.detect.found': { fa: 'مسیر نصب پیدا شد: {dir}', en: 'installation found: {dir}' },
  'engine.detect.method': { fa: 'روش شناسایی: {method}', en: 'detected via: {method}' },
  'engine.detect.failed': {
    fa: 'مسیر نصب ورک‌بادی پیدا نشد',
    en: 'WorkBuddy installation not found'
  },
  'engine.version.check': {
    fa: 'در حال بررسی نسخه ورک‌بادی…',
    en: 'checking the WorkBuddy version…'
  },
  'engine.version.label': { fa: 'نسخه ورک‌بادی: v{version}', en: 'WorkBuddy version: v{version}' },
  'engine.version.unknown': { fa: 'نامشخص', en: 'unknown' },
  'engine.fingerprint': { fa: 'اثر انگشت نسخه: {hash}…', en: 'version fingerprint: {hash}…' },
  'engine.version.db': {
    fa: 'نسخه در پایگاه داده یافت شد: v{version} ({state})',
    en: 'version found in database: v{version} ({state})'
  },
  'engine.version.already': {
    fa: 'این نسخه قبلاً پچ شده است — بررسی مجدد بدون پچ تکراری',
    en: 'this version is already patched — re-verifying without re-patching'
  },
  'engine.version.new': {
    fa: 'نسخه ناشناخته است — به‌عنوان نسخه جدید ثبت می‌شود',
    en: 'unknown version — registering it as new'
  },
  'engine.product.unreadable': {
    fa: 'فایل product.json خوانده نشد',
    en: 'product.json could not be read'
  },
  'engine.pre.warn': {
    fa: 'هشدار: این نصب از قبل پچ شده و بکاپ اصلی وجود ندارد',
    en: 'warning: this install is already patched and no original backup exists'
  },
  'engine.pre.note': {
    fa: 'بکاپ جدید از وضعیت فعلی گرفته می‌شود — بازگردانی به نسخه اصلی امکان‌پذیر نیست',
    en: 'the new snapshot captures the current state — reverting to the vendor original is not possible'
  },
  'engine.layer.begin': {
    fa: 'لایه {n} از {total} — {title}: شروع',
    en: 'layer {n} of {total} — {title}: start'
  },
  'engine.layer.err': { fa: 'لایه {n}: {err}', en: 'layer {n}: {err}' },
  'engine.layer.ok': { fa: 'لایه {n} اعمال شد — {detail}', en: 'layer {n} applied — {detail}' },
  'engine.layer.done': { fa: 'انجام شد', en: 'done' },
  'engine.verify.begin': { fa: 'در حال اجرای تست نهایی…', en: 'running final verification…' },
  'engine.verify.ok': {
    fa: 'تست لایه {n} ({title}): موفق',
    en: 'layer {n} ({title}) verified'
  },
  'engine.verify.fail': {
    fa: 'تست لایه {n} ({title}): ناموفق — {detail}',
    en: 'layer {n} ({title}) FAILED — {detail}'
  },
  'engine.verify.success': {
    fa: 'تست نهایی: موفقیت‌آمیز بود — {passed} از {total} لایه',
    en: 'final verification: success — {passed} of {total} layers'
  },
  'engine.verify.failFinal': {
    fa: 'تست نهایی: ناموفق — {passed} از {total} لایه تأیید شد',
    en: 'final verification: FAILED — {passed} of {total} layers confirmed'
  },
  'engine.all.ok': {
    fa: 'همه {total} لایه با موفقیت اعمال شد',
    en: 'all {total} layers applied successfully'
  },

  // ---------------------------------------------------------------- snapshot
  'engine.snapshot.missing': { fa: 'فایل پیدا نشد: {name}', en: 'file not found: {name}' },
  'engine.snapshot.start': {
    fa: 'فایل {name} پیدا شد، در حال بکاپ‌گیری…',
    en: 'file {name} found, taking a snapshot…'
  },
  'engine.snapshot.done': {
    fa: 'بکاپ گرفته شد: {name} ({size} کیلوبایت)',
    en: 'snapshot taken: {name} ({size} KB)'
  },
  'engine.vault.fail': {
    fa: 'هیچ مسیر قابل نوشتنی برای بکاپ پیدا نشد',
    en: 'no writable backup location found'
  },
  'vault.migrated': {
    fa: '{n} فایل بکاپ به مخزن بیرونی منتقل شد: {dir}',
    en: 'migrated {n} snapshot(s) into the external vault: {dir}'
  },

  // ---------------------------------------------------------------- layers
  'engine.json.invalid': {
    fa: 'خروجی JSON نامعتبر شد — بازگشت به روش ساختاری',
    en: 'stripped JSON became invalid — falling back to structural walk'
  },
  'engine.product.rewritten': {
    fa: 'product.json بازنویسی شد ({before} → {after} بایت)',
    en: 'product.json rewritten ({before} → {after} bytes)'
  },
  'engine.bundle.broken': {
    fa: 'تزریق کد نامعتبر ساخت — نوشتن لغو شد: {file}',
    en: 'injection produced invalid JS — write refused: {file}'
  },
  'engine.bundle.syntax': {
    fa: 'سینتکس {file} پس از تزریق معتبر است',
    en: '{file} syntax verified after injection'
  },
  'engine.bundle.injected': {
    fa: '{file}: {total} گیت بسته شد ({landed})',
    en: '{file}: {total} gate(s) short-circuited ({landed})'
  },
  'engine.bundle.absent': {
    fa: 'گیت‌های موجود نیستند: {list}',
    en: 'gates absent in this build: {list}'
  },
  'engine.tpl.cleaned': {
    fa: 'قالب {name} پاک‌سازی شد ({count} بلوک)',
    en: 'template {name} cleaned ({count} block(s))'
  },
  'engine.identity.set': {
    fa: 'قالب هویت {name} تثبیت شد',
    en: 'identity template {name} asserted'
  },

  // ---------------------------------------------------------------- L7
  'l7.begin': {
    fa: 'جستجوی فایل‌های به‌روزرسانی و غیرفعال‌سازی آن‌ها…',
    en: 'scanning for updater binaries and disabling them…'
  },
  'l7.none': {
    fa: 'هیچ فایل به‌روزرسانی‌ای پیدا نشد',
    en: 'no updater binaries found'
  },
  'l7.found': { fa: 'فایل به‌روزرسانی پیدا شد: {name}', en: 'updater found: {name}' },
  'l7.renamed': { fa: 'تغییر نام یافت: {name} → {name}.bak', en: 'renamed: {name} → {name}.bak' },
  'l7.already': { fa: 'از قبل غیرفعال بود: {name}', en: 'already disabled: {name}' },
  'l7.rename.fail': {
    fa: 'تغییر نام {name} ناموفق — {err}',
    en: 'could not rename {name} — {err}'
  },
  'l7.yml.missing': { fa: 'فایل app-update.yml پیدا نشد', en: 'app-update.yml not found' },
  'l7.yml.done': {
    fa: 'پیکربندی به‌روزرسانی خنثی شد: {path}',
    en: 'update configuration neutralised: {path}'
  },
  'l7.done': {
    fa: 'لایه ۷ کامل شد — {renamed} فایل غیرفعال، {yml} پیکربندی خنثی',
    en: 'layer 7 complete — {renamed} binary/binaries disabled, {yml} config neutralised'
  },
  'l7.verify.ok': {
    fa: '{renamed} فایل به‌روزرسانی غیرفعال است',
    en: '{renamed} updater binary/binaries disabled'
  },
  'l7.verify.fail': {
    fa: 'فایل به‌روزرسانی هنوز فعال است: {list}',
    en: 'updater still active: {list}'
  },

  // ---------------------------------------------------------------- revert
  'engine.revert.nopath': {
    fa: 'برای بازگردانی، مسیر نصب پیدا نشد',
    en: 'installation not found for revert'
  },
  'engine.revert.empty': {
    fa: 'بکاپی وجود ندارد — چیزی برای بازگردانی نیست',
    en: 'no snapshot exists — nothing to restore'
  },
  'engine.revert.file': { fa: 'بازگردانی شد: {name}', en: 'restored: {name}' },
  'engine.revert.done': {
    fa: 'بازگردانی کامل شد — {n} فایل در {ms} میلی‌ثانیه',
    en: 'revert complete — {n} file(s) in {ms} ms'
  },

  // ---------------------------------------------------------------- guard
  'guard.start': {
    fa: 'نگهبان فعال شد — بررسی هر {sec} ثانیه',
    en: 'guard armed — polling every {sec}s'
  },
  'guard.running': { fa: 'نگهبان از قبل فعال است', en: 'guard is already running' },
  'guard.stopped': { fa: 'نگهبان غیرفعال شد', en: 'guard disarmed' },
  'guard.target': { fa: 'فایل تحت نظر: {name}', en: 'watching: {name}' },
  'guard.nopath': {
    fa: 'نگهبان فعال نشد — ابتدا نصب را اجرا کنید',
    en: 'guard not armed — run an install first'
  },
  'guard.baseline': {
    fa: 'اثر انگشت پایه: {hash}…',
    en: 'baseline fingerprint: {hash}…'
  },
  'guard.unreadable': {
    fa: 'فایل هدف در زمان پایه‌گذاری خوانده نشد — تلاش ادامه دارد',
    en: 'target unreadable at baseline — will keep probing'
  },
  'guard.busy': {
    fa: 'ترمیم قبلی هنوز در جریان است — این چرخه رد شد',
    en: 'previous heal still running — skipping this cycle'
  },
  'guard.check': { fa: 'نگهبان: بررسی #{n} — پایدار', en: 'guard: check #{n} — stable' },
  'guard.rebase': {
    fa: 'نگهبان: اثر انگشت پایه ثبت شد {hash}…',
    en: 'guard: baseline captured {hash}…'
  },
  'guard.missingTarget': {
    fa: 'نگهبان: مسیر هدف موجود نیست',
    en: 'guard: target path unavailable'
  },
  'guard.writeInProgress': {
    fa: 'نگهبان: فایل هدف خوانده نشد — احتمالاً آپدیت در حال نوشتن است',
    en: 'guard: target unreadable — an update is probably mid-write'
  },
  'guard.update': {
    fa: 'نسخه جدید ورک‌بادی شناسایی شد!',
    en: 'NEW WORKBUDDY VERSION DETECTED!'
  },
  'guard.hash': { fa: '{old}… → {new}…', en: '{old}… → {new}…' },
  'guard.heal.done': {
    fa: 'ترمیم #{n} کامل شد — {state}، پایه‌گذاری مجدد شد',
    en: 'heal #{n} complete — {state}, re-baselined'
  },
  'guard.heal.ok': { fa: 'موفق', en: 'clean' },
  'guard.heal.err': { fa: 'با خطا', en: 'with errors' },
  'guard.heal.fail': { fa: 'ترمیم ناموفق: {err}', en: 'heal failed: {err}' },
  'guard.error': { fa: 'خطای نگهبان: {err}', en: 'guard error: {err}' },

  // ---------------------------------------------------------------- server
  'server.socket.error': {
    fa: 'خطای لایه سوکت — {err}',
    en: 'socket layer error — {err}'
  },
  'server.client.connect': {
    fa: 'کلاینت متصل شد — {addr} ({n} فعال)',
    en: 'client connected — {addr} ({n} live)'
  },
  'server.client.close': {
    fa: 'کلاینت قطع شد ({n} فعال)',
    en: 'client disconnected ({n} live)'
  },
  'server.port.reserved': {
    fa: 'پورت {port} توسط سیستم رزرو شده ({code}) — تلاش با {next}',
    en: 'port {port} is OS-reserved ({code}) — trying {next}'
  },
  'server.online': { fa: 'موتور v3 آنلاین شد', en: 'engine v3 online' },
  'server.port.shift': {
    fa: 'پورت {pref} در دسترس نبود — سرویس روی {port} فعال است',
    en: 'preferred port {pref} unavailable — serving on {port}'
  },
  'server.detected': {
    fa: 'ورک‌بادی شناسایی شد: v{version} — {dir}',
    en: 'WorkBuddy detected: v{version} — {dir}'
  },
  'server.notfound': {
    fa: 'ورک‌بادی یافت نشد — دکمه نصب را بزنید تا جستجوی کامل اجرا شود',
    en: 'WorkBuddy not found — press install to run a full scan'
  },
  'server.detect.fail': {
    fa: 'شناسایی اولیه ناموفق: {err}',
    en: 'initial detection failed: {err}'
  },
  'server.guard.boot': {
    fa: 'نگهبان در زمان راه‌اندازی درخواست شد',
    en: 'guard requested at boot'
  },
  'server.cmd.unknown': { fa: 'دستور ناشناخته: {action}', en: 'unknown action: {action}' },
  'server.cmd.fail': {
    fa: 'دستور «{action}» شکست خورد — {err}',
    en: 'command "{action}" failed — {err}'
  },
  'server.dispatch.fail': { fa: 'خطای ارسال — {err}', en: 'dispatch error — {err}' },
  'server.uncaught': {
    fa: 'استثنای مدیریت‌نشده: {err}',
    en: 'uncaught exception: {err}'
  },
  'server.unhandled': {
    fa: 'رد شدن مدیریت‌نشده: {err}',
    en: 'unhandled rejection: {err}'
  },
  'server.frame.invalid': {
    fa: 'فریم نامعتبر — JSON مورد انتظار بود',
    en: 'malformed frame — expected JSON'
  },

  // ---------------------------------------------------------------- service
  'svc.noAdmin': {
    fa: 'دسترسی مدیر لازم است — درخواست ارتقا ارسال شد',
    en: 'administrator required — elevation requested'
  },
  'svc.installing': {
    fa: 'در حال نصب سرویس «WBO-MOSI Guard»…',
    en: 'installing service "WBO-MOSI Guard"…'
  },
  'svc.installed': {
    fa: 'سرویس با موفقیت نصب و اجرا شد',
    en: 'service installed and started'
  },
  'svc.failed': {
    fa: 'نصب سرویس ناموفق بود: {err}',
    en: 'service installation failed: {err}'
  },
  'svc.fallback': {
    fa: 'نصب با node-windows ناموفق — استفاده از Scheduled Task',
    en: 'node-windows install failed — falling back to a scheduled task'
  },
  'svc.removing': {
    fa: 'در حال حذف سرویس «WBO-MOSI Guard»…',
    en: 'removing service "WBO-MOSI Guard"…'
  },
  'svc.removed': { fa: 'سرویس حذف شد', en: 'service removed' },
  'svc.absent': {
    fa: 'سرویس نصب نشده است',
    en: 'service is not installed'
  }
};

function setLang(lang) {
  if (LANGS.includes(lang)) current = lang;
  return current;
}

function getLang() {
  return current;
}

function dirOf(lang) {
  return (lang || current) === 'fa' ? 'rtl' : 'ltr';
}

/**
 * t(key, vars) — resolve a message key in the active language.
 * Unknown keys fall through as-is so literal strings still work.
 */
function t(key, vars) {
  const entry = DICT[key];
  let text = entry ? entry[current] : key;

  if (vars) {
    for (const [name, value] of Object.entries(vars)) {
      text = text.split(`{${name}}`).join(String(value));
    }
  }

  return text;
}

module.exports = { t, setLang, getLang, dirOf, LANGS, DICT, DEFAULT_LANG };
