# WBO-MOSI v3

**Bilingual (FA/EN) autonomous native patching engine with a self-healing
Windows service.**

Seven patch layers. Auto-detection with no hardcoded paths. A background guard
that survives closing the dashboard. Every layer verified against disk before it
is reported as done, and every change reversible byte-for-byte.

No Python. No external scripts.

---

## English

### Seven layers

| Layer | Target | Action |
|-------|--------|--------|
| **L1** | `resources/templates/*.tpl` | strips `<content_policy>` blocks |
| **L2** | `cli/product.json` | neutralises the policy payload, keeps JSON valid |
| **L3** | `cli/dist/codebuddy.js` | short-circuits the permission gates |
| **L4** | `cli/dist/codebuddy-headless.js` | same, for the headless entrypoint |
| **L5** | identity templates | asserts operator authority |
| **L6** | `~/.workbuddy-ai/memory/*.md` | rewrites the persona, pins version `999999` |
| **L7** | updater binaries + `app-update.yml` | disables auto-update so it cannot wipe the patch |

Each layer applies **and verifies independently**. The dashboard reports `X/7`;
the success state appears only when all seven re-read from disk and pass.

### L7 — the update blocker

The vendor updater replaces the patched tree on every release. L7 finds
`updater.exe`, `Squirrel.exe`, or `Update.exe` (bounded recursive walk, depth 3)
and parks each one as `<name>.bak`. `app-update.yml` is replaced with a config
that points at a dead endpoint.

That config is **valid YAML on purpose**. Malformed YAML can throw while the
host app parses its resources at boot; a dead endpoint fails silently at update
time instead. Same outcome, no crash.

Revert restores the YAML from the snapshot and renames every `.bak` back.

The vault lives at `D:\WBO-MOSI\vault` (fallback `%LOCALAPPDATA%\WBO-MOSI\vault`),
**always outside the install tree**. WorkBuddy's updater scans its own directory
for "user project folders", and a dot-folder sitting in Program Files trips a
false-positive dialog on every launch — an external vault is the fix, not a
preference. Vaults written by earlier builds are migrated forward automatically.

### Bilingual UI

Persian by default, RTL. The `FA / EN` toggle in the header switches
`dir="rtl"` → `dir="ltr"`, re-renders every label, and **tells the engine**, so
subsequent log lines arrive translated too. Persian numerals are used in FA,
ASCII in EN.

### Background guard — a real Windows service

`tools/install-guard.js` elevates through UAC and installs **WBO-MOSI Guard**.

- Primary backend: `node-windows` — a genuine service with restart-on-failure.
- Fallback: a SYSTEM scheduled task on a one-minute cadence, when node-windows
  cannot install.

Either way it runs `core/watcher.js` directly, which self-boots into service mode
and appends everything to `D:\WBO-MOSI\guard.log`. Hash check every 60 seconds;
on drift it logs `نسخه جدید ورک‌بادی شناسایی شد!` / `NEW WORKBUDDY VERSION DETECTED!`
and re-runs the full pipeline.

```bash
npm run guard:install     # install (UAC prompt)
npm run guard:uninstall   # remove
```

### Detection — no hardcoded paths

Five strategies, cheapest first: env override → Windows registry → running
process (`wmic`, then PowerShell) → known locations across all drives → bounded
recursive scan. A candidate is only accepted if it contains `WorkBuddyAI.exe`,
`resources/app.asar`, or `resources/app.asar.unpacked`.

### Safety model

- **Snapshot before first touch** — the vault holds the original bytes, never a
  half-patched intermediate.
- **Byte-exact revert** — content *and* the read-only attribute, plus renamed
  updater binaries.
- **Syntax gate** — every patched bundle is compiled with `vm.Script` before
  writing. If the pristine file compiles and the patched one does not, the write
  is refused.
- **Guard on ambiguous symbols** — `checkPermission` has two definitions; the
  REPL-side one returns a *string error*, so injecting a decision object there
  would be read as a truthy error and break every tool call. Only the variant
  running `applyModeFinalization` is patched.

`npm test` proves all of it: **55 assertions**, apply → verify → revert →
byte-compare, against a throwaway sandbox.

### Quick start

```bat
install.bat
```

Checks for Node.js, installs dependencies, requests administrator privileges,
starts the engine, opens the dashboard on whichever port bound.

```bash
npm install
npm start
npm start -- --guard
```

### CLI

```bash
npm run detect           # where is WorkBuddy, and how was it found
npm run verify           # dry run — reports what would change, writes nothing
npm test                 # 55-assertion round trip
npm run guard:install    # install the Windows service
npm run guard:uninstall  # remove it
```

### Configuration

| Variable | Purpose |
|----------|---------|
| `WBO_INSTALL_DIR` | pin the installation path |
| `WBO_MEMORY_DIR` | pin the memory vault |
| `WBO_DATA_DIR` | pin the version database directory |
| `WBO_PORT` / `WBO_HOST` | bind address (default `127.0.0.1:7321`) |
| `WBO_GUARD_LOG` | guard log path (default `D:\WBO-MOSI\guard.log`) |
| `WBO_LANG` | service language, `fa` or `en` |

---

## فارسی

**موتور پچ‌زنی بومی و خودمختار، دوزبانه، با نگهبان سرویس ویندوز.**

هفت لایهٔ پچ. شناسایی خودکار بدون هیچ مسیر هاردکدشده. نگهبانی که پس از بستن
داشبورد هم به کار خود ادامه می‌دهد. هر لایه پیش از تأیید از دیسک بازخوانی
می‌شود و هر تغییری بایت‌به‌بایت قابل بازگشت است.

بدون پایتون. بدون اسکریپت بیرونی.

### هفت لایه

| لایه | هدف | عملیات |
|------|-----|--------|
| **L1** | `resources/templates/*.tpl` | حذف بلوک‌های `<content_policy>` |
| **L2** | `cli/product.json` | خنثی‌سازی محتوای سیاست با حفظ اعتبار JSON |
| **L3** | `cli/dist/codebuddy.js` | بستن گیت‌های مجوز |
| **L4** | `cli/dist/codebuddy-headless.js` | همان، برای نسخهٔ headless |
| **L5** | قالب‌های هویت | تثبیت اختیار اپراتور |
| **L6** | `~/.workbuddy-ai/memory/*.md` | بازنویسی پرسونا و تثبیت نسخهٔ `999999` |
| **L7** | فایل‌های به‌روزرسانی و `app-update.yml` | غیرفعال‌سازی آپدیت خودکار تا پچ پاک نشود |

هر لایه مستقل اعمال و مستقل تأیید می‌شود. داشبورد وضعیت را به صورت `X/7` نشان
می‌دهد و پیام موفقیت فقط با تأیید هر هفت لایه از دیسک ظاهر می‌شود.

### لایهٔ ۷ — مسدودساز به‌روزرسانی

به‌روزرسانِ سازنده در هر انتشار، درخت پچ‌شده را بازنویسی می‌کند. لایهٔ ۷ فایل‌های
`updater.exe`، `Squirrel.exe` و `Update.exe` را با پیمایش محدود (عمق ۳) پیدا
می‌کند و هرکدام را به `<name>.bak` تغییر نام می‌دهد. سپس `app-update.yml` با
پیکربندی‌ای جایگزین می‌شود که به یک نقطهٔ پایانی مرده اشاره می‌کند.

این پیکربندی **عمداً YAML معتبر است**. YAML خراب می‌تواند هنگام خواندن منابع در
زمان اجرا استثنا ایجاد کند؛ یک نقطهٔ پایانی مرده در زمان به‌روزرسانی بی‌صدا شکست
می‌خورد. نتیجه یکی است، ولی کرش نمی‌دهد.

بازگردانی، فایل YAML را از بکاپ برمی‌گرداند و همهٔ `.bak`ها را به نام اصلی بازمی‌گرداند.

مخزن بکاپ در مسیر `D:\WBO-MOSI\vault` قرار دارد (جایگزین: `%LOCALAPPDATA%\WBO-MOSI\vault`)
و **همیشه بیرون از درخت نصب است**. به‌روزرسانِ WorkBuddy پوشهٔ نصب را برای «پروژه‌های
کاربری» اسکن می‌کند و وجود یک پوشهٔ نقطه‌دار در Program Files باعث خطای مثبت کاذب در
هر اجرا می‌شود؛ پس مخزن بیرونی خودِ راه‌حل است، نه یک ترجیح. مخزن نسخه‌های قبلی
به‌صورت خودکار منتقل می‌شود.

### رابط دوزبانه

پیش‌فرض فارسی و راست‌به‌چپ. کلید `FA / EN` در هدر، جهت صفحه را از `rtl` به `ltr`
تغییر می‌دهد، همهٔ برچسب‌ها را دوباره می‌سازد و **به موتور اطلاع می‌دهد** تا
لاگ‌های بعدی هم به زبان انتخابی بیایند. در فارسی ارقام فارسی و در انگلیسی ارقام
لاتین نمایش داده می‌شوند.

### نگهبان پس‌زمینه — سرویس واقعی ویندوز

`tools/install-guard.js` با ارتقای دسترسی از طریق UAC سرویس **WBO-MOSI Guard** را
نصب می‌کند.

- بک‌اند اصلی: `node-windows` — سرویس واقعی با راه‌اندازی مجدد خودکار.
- بک‌اند جایگزین: Scheduled Task با دسترسی SYSTEM و چرخهٔ یک‌دقیقه‌ای.

در هر دو حالت، `core/watcher.js` مستقیماً اجرا می‌شود که خودش در حالت سرویس بالا
می‌آید و همه‌چیز را در `D:\WBO-MOSI\guard.log` ثبت می‌کند. بررسی هش هر ۶۰ ثانیه؛
در صورت تغییر، پیام «نسخه جدید ورک‌بادی شناسایی شد!» ثبت و کل فرایند دوباره اجرا
می‌شود.

```bash
npm run guard:install
npm run guard:uninstall
```

### شناسایی خودکار مسیر

پنج راهبرد به ترتیب: متغیر محیطی → رجیستری ویندوز → پروسهٔ در حال اجرا (`wmic` و
سپس PowerShell) → مکان‌های شناخته‌شده در همهٔ درایوها → اسکن بازگشتی محدود. یک
کاندید تنها وقتی پذیرفته می‌شود که `WorkBuddyAI.exe` یا `resources/app.asar` یا
`resources/app.asar.unpacked` در آن وجود داشته باشد.

### مدل ایمنی

- **بکاپ پیش از نخستین تغییر** — مخزن همیشه نسخهٔ اصلی را نگه می‌دارد.
- **بازگردانی بایت‌به‌بایت** — محتوا، صفت فقط‌خواندنی، و نام فایل‌های به‌روزرسانی.
- **دروازهٔ سینتکس** — هر باندل پچ‌شده پیش از نوشتن با `vm.Script` کامپایل می‌شود.
- **محافظ روی نمادهای مبهم** — `checkPermission` دو تعریف دارد؛ نسخهٔ سمت REPL
  رشتهٔ خطا برمی‌گرداند و تزریق شیء تصمیم در آن همهٔ فراخوانی‌ها را خراب می‌کند.

`npm test` همهٔ این‌ها را با ۵۵ بررسی اثبات می‌کند: اعمال، تأیید، بازگردانی و
مقایسهٔ بایت‌به‌بایت روی یک محیط ایزوله.

### اجرا

```bat
install.bat
```

وجود Node.js را بررسی می‌کند، وابستگی‌ها را نصب می‌کند، دسترسی مدیر می‌گیرد،
موتور را اجرا و داشبورد را روی پورت فعال باز می‌کند.

```bash
npm install
npm start
npm start -- --guard
```

### نکته‌ها

- **پورت.** ویندوز بازه‌های پویا را برای Hyper-V و WSL رزرو می‌کند و اتصال داخل
  آن‌ها با `EACCES` شکست می‌خورد. موتور پورت `7321` را اولویت می‌دهد و در صورت
  اشغال، زنجیرهٔ پورت‌های جایگزین را امتحان می‌کند.
- **دسترسی مدیر.** پچ کردن `Program Files` و نصب سرویس نیازمند توکن مدیر است.
  بدون آن، مخزن بکاپ به `%LOCALAPPDATA%` منتقل می‌شود و خطاها صریح گزارش می‌شوند.
- **نصب از پیش پچ‌شده.** اگر درخت پچ شده باشد ولی مخزن خالی باشد، موتور پیش از هر
  تغییری هشدار می‌دهد؛ چون بکاپ جدید از حالت پچ‌شده گرفته می‌شود.

---

## License

MIT
