'use strict';

/**
 * WBO-MOSI v3 :: dashboard client
 *
 * Bilingual by construction: every visible string resolves through the local
 * dictionary, and switching language flips the document direction, re-renders
 * static labels, and tells the engine so subsequent logs arrive translated.
 */

(() => {
  // ------------------------------------------------------------------ dict

  const I18N = {
    fa: {
      'brand.title': 'WBO-MOSI | داشبورد اختصاصی کنترل',
      'brand.sub': 'موتور پچ‌زنی بومی و خودمختار',
      'chip.connecting': 'در حال اتصال…',
      'chip.connected': 'متصل',
      'chip.disconnected': 'قطع',
      'chip.error': 'خطا',
      'chip.state': 'وضعیت',
      'state.full': 'کامل',
      'state.partial': 'نیمه',
      'state.raw': 'خام',
      'card.version': 'نسخه ورک‌بادی',
      'card.path': 'مسیر نصب',
      'card.guard': 'وضعیت نگهبان',
      'card.patches': 'پچ‌های موفق',
      'guard.active': 'فعال',
      'guard.inactive': 'غیرفعال',
      'guard.unknown': 'نامشخص',
      'guard.meta.off': 'برای فعال‌سازی، دکمه نصب نگهبان را بزنید',
      'guard.meta.on': '{checks} بررسی · {heals} ترمیم',
      'guard.meta.svc': 'سرویس ویندوز · {state}',
      'btn.install': '۱. نصب و پچ کامل',
      'btn.install.en': 'INSTALL & PATCH',
      'btn.revert': '۲. بازگردانی',
      'btn.revert.en': 'REVERT TO PRISTINE',
      'btn.guard': 'نصب نگهبان پس‌زمینه',
      'btn.guard.en': 'INSTALL BACKGROUND GUARD',
      'btn.guardOff': 'حذف نگهبان پس‌زمینه',
      'btn.guardOff.en': 'REMOVE BACKGROUND GUARD',
      'btn.clear': 'پاک‌سازی',
      'console.title': 'wbo-mosi://v3/engine',
      'console.lines': '{n} خط',
      'console.waiting': 'در انتظار جریان لاگ از هستهٔ موتور…',
      'success.title': 'نصب و پچ با موفقیت کامل شد',
      'success.count': '{passed} / {total} لایه',
      'success.close': 'بستن',
      'boot.ready': 'WBO-MOSI v3 — رابط کنترل آماده است',
      'boot.hint': 'برای شروع، دکمه «نصب و پچ کامل» را بزنید. میان‌بر: Ctrl+Enter',
      'msg.requestInstall': '▶ درخواست نصب و پچ کامل ارسال شد',
      'msg.requestRevert': '▶ درخواست بازگردانی ارسال شد',
      'msg.requestGuard': '▶ درخواست نصب نگهبان پس‌زمینه ارسال شد',
      'msg.requestGuardOff': '▶ درخواست حذف نگهبان پس‌زمینه ارسال شد',
      'msg.noChannel': 'کانال کنترل در دسترس نیست',
      'msg.connected': 'کانال کنترل برقرار شد',
      'msg.disconnected': 'اتصال قطع شد — تلاش مجدد…',
      'msg.error': 'خطا: {text}',
      'msg.reverted': 'بازگردانی کامل شد — {n} فایل',
      'msg.revertFail': 'بازگردانی با خطا پایان یافت',
      'msg.incomplete': 'عملیات کامل نشد — {passed} از {total} لایه تأیید شد',
      'msg.guardInstalled': 'نگهبان پس‌زمینه نصب شد',
      'msg.guardRemoved': 'نگهبان پس‌زمینه حذف شد',
      'msg.elevation': 'درخواست دسترسی مدیر ارسال شد — پنجره UAC را تأیید کنید',
      'msg.lang': 'زبان رابط: فارسی',
      'msg.detected': 'هسته: {dir}',
      'method.prefix': 'کشف: {method}',
      'method.none': '—'
    },
    en: {
      'brand.title': 'WBO-MOSI | Control Dashboard',
      'brand.sub': 'AUTONOMOUS NATIVE PATCH ENGINE',
      'chip.connecting': 'connecting…',
      'chip.connected': 'connected',
      'chip.disconnected': 'disconnected',
      'chip.error': 'error',
      'chip.state': 'Status',
      'state.full': 'full',
      'state.partial': 'partial',
      'state.raw': 'raw',
      'card.version': 'WorkBuddy version',
      'card.path': 'Install path',
      'card.guard': 'Guard status',
      'card.patches': 'Successful patches',
      'guard.active': 'active',
      'guard.inactive': 'inactive',
      'guard.unknown': 'unknown',
      'guard.meta.off': 'press install guard to enable',
      'guard.meta.on': '{checks} checks · {heals} heals',
      'guard.meta.svc': 'windows service · {state}',
      'btn.install': '1. Install & Patch',
      'btn.install.en': 'INSTALL & PATCH',
      'btn.revert': '2. Revert',
      'btn.revert.en': 'REVERT TO PRISTINE',
      'btn.guard': 'Install Background Guard',
      'btn.guard.en': 'WINDOWS SERVICE',
      'btn.guardOff': 'Remove Background Guard',
      'btn.guardOff.en': 'UNINSTALL SERVICE',
      'btn.clear': 'Clear',
      'console.title': 'wbo-mosi://v3/engine',
      'console.lines': '{n} lines',
      'console.waiting': 'waiting for the engine log stream…',
      'success.title': 'Install and patch completed successfully',
      'success.count': '{passed} / {total} layers',
      'success.close': 'Close',
      'boot.ready': 'WBO-MOSI v3 — control surface ready',
      'boot.hint': 'Press Install & Patch to begin. Shortcut: Ctrl+Enter',
      'msg.requestInstall': '▶ install & patch requested',
      'msg.requestRevert': '▶ revert requested',
      'msg.requestGuard': '▶ background guard install requested',
      'msg.requestGuardOff': '▶ background guard removal requested',
      'msg.noChannel': 'control channel unavailable',
      'msg.connected': 'control channel established',
      'msg.disconnected': 'disconnected — retrying…',
      'msg.error': 'error: {text}',
      'msg.reverted': 'revert complete — {n} files',
      'msg.revertFail': 'revert finished with errors',
      'msg.incomplete': 'incomplete — {passed} of {total} layers confirmed',
      'msg.guardInstalled': 'background guard installed',
      'msg.guardRemoved': 'background guard removed',
      'msg.elevation': 'elevation requested — approve the UAC prompt',
      'msg.lang': 'interface language: English',
      'msg.detected': 'core: {dir}',
      'method.prefix': 'via: {method}',
      'method.none': '—'
    }
  };

  const FA_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

  let lang = localStorage.getItem('wbo.lang') || 'fa';
  if (!I18N[lang]) lang = 'fa';

  const $ = (id) => document.getElementById(id);

  const terminal = $('terminal');
  const counter = $('counter');
  const wsdot = $('wsdot');
  const wsstate = $('wsstate');
  const patchstate = $('patchstate');

  const btnInstall = $('btn-install');
  const btnRevert = $('btn-revert');
  const btnGuard = $('btn-guard');
  const btnClear = $('btn-clear');
  const overlay = $('overlay');
  const segs = [...document.querySelectorAll('#segments .seg')];

  let lines = 0;
  let pinned = true;
  let socket = null;
  let retry = 0;
  let busy = false;
  let lastState = null;
  let lastWatcher = null;
  let lastGuard = null;

  // ------------------------------------------------------------- language

  function t(key, vars) {
    const dict = I18N[lang] || I18N.fa;
    let text = dict[key] !== undefined ? dict[key] : key;
    if (vars) {
      for (const [name, value] of Object.entries(vars)) {
        text = text.split(`{${name}}`).join(String(value));
      }
    }
    return text;
  }

  /** Digits follow the language: Persian numerals in FA, ASCII in EN. */
  function num(value) {
    const text = String(value);
    if (lang !== 'fa') return text;
    return text.replace(/\d/g, (d) => FA_DIGITS[+d]);
  }

  function applyLang(next, announce = true) {
    lang = I18N[next] ? next : 'fa';
    localStorage.setItem('wbo.lang', lang);

    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'fa' ? 'rtl' : 'ltr';

    for (const el of document.querySelectorAll('[data-i18n]')) {
      el.textContent = t(el.dataset.i18n);
    }

    for (const el of document.querySelectorAll('[data-i18n-ph]')) {
      el.placeholder = t(el.dataset.i18nPh);
    }

    $('lang-fa').classList.toggle('active', lang === 'fa');
    $('lang-en').classList.toggle('active', lang === 'en');

    $('subline').textContent = `${t('brand.sub')} :: v3.0.0`;

    renderAll();

    if (announce) {
      push(t('msg.lang'), 'dim');
      send({ action: 'lang', lang });
    }
  }

  // ---------------------------------------------------------------- utils

  function stamp(date) {
    const p = (n, w = 2) => String(n).padStart(w, '0');
    return num(
      `${p(date.getHours())}:${p(date.getMinutes())}:${p(date.getSeconds())}.${p(date.getMilliseconds(), 3)}`
    );
  }

  function clearEmpty() {
    const empty = terminal.querySelector('.empty');
    if (empty) empty.remove();
  }

  function push(text, level) {
    clearEmpty();

    const row = document.createElement('div');
    row.className = `row lvl-${level || 'info'}`;

    const ts = document.createElement('span');
    ts.className = 'ts';
    ts.textContent = stamp(new Date());

    const body = document.createElement('span');
    body.className = 'txt';
    body.textContent = text;

    row.append(ts, body);
    terminal.appendChild(row);

    lines++;
    counter.textContent = num(lines);

    while (terminal.childElementCount > 1200) terminal.removeChild(terminal.firstElementChild);
    if (pinned) terminal.scrollTop = terminal.scrollHeight;
  }

  terminal.addEventListener('scroll', () => {
    const gap = terminal.scrollHeight - terminal.scrollTop - terminal.clientHeight;
    pinned = gap < 48;
  });

  function setBusy(state) {
    busy = state;
    btnInstall.disabled = state;
    btnRevert.disabled = state;
    btnGuard.disabled = state;
  }

  // --------------------------------------------------------------- render

  function renderAll() {
    if (lastState) renderStatus(lastState, lastWatcher, lastGuard);
  }

  function renderSegments(layers) {
    segs.forEach((seg, i) => {
      seg.className = 'seg';
      const layer = layers && layers[i];
      if (!layer) return;
      seg.classList.add(layer.ok ? 'ok' : 'fail');
      seg.title = layer.title || '';
    });
  }

  function renderStatus(state, watcherState, guard) {
    if (!state) return;
    lastState = state;
    if (watcherState) lastWatcher = watcherState;
    if (guard) lastGuard = guard;

    $('s-version').textContent = state.version ? `v${state.version}` : t('guard.unknown');
    $('s-version').className = `value${state.version ? '' : ' warn'}`;

    $('s-method').textContent = state.detectedBy
      ? t('method.prefix', { method: state.detectedBy })
      : t('method.none');

    const p = $('s-path');
    p.textContent = state.installDir || '—';
    p.className = `value small${state.installDir ? '' : ' bad'}`;
    p.title = state.installDir || '';

    const passed = state.passed || 0;
    const total = state.total || 7;

    $('s-count').textContent = `${num(passed)} / ${num(total)}`;
    $('s-count').className = `value${passed === total ? '' : passed ? ' warn' : ' bad'}`;

    renderSegments(state.layers);

    patchstate.textContent =
      passed === total ? t('state.full') : passed ? t('state.partial') : t('state.raw');
    patchstate.className = passed === total ? '' : passed ? 'warn' : 'bad';

    renderGuard(guard, watcherState);
  }

  function renderGuard(guard, watcherState) {
    const el = $('s-guard');
    const meta = $('s-guard-meta');

    const svcActive = guard && guard.installed && guard.running;
    const loopActive = watcherState && watcherState.running;

    if (svcActive) {
      el.textContent = t('guard.active');
      el.className = 'value';
      meta.textContent = t('guard.meta.svc', { state: guard.state });
      btnGuard.classList.add('armed');
      btnGuard.innerHTML = `${t('btn.guardOff')}<span class="en">${t('btn.guardOff.en')}</span>`;
      return;
    }

    if (loopActive) {
      el.textContent = t('guard.active');
      el.className = 'value';
      meta.textContent = t('guard.meta.on', {
        checks: num(watcherState.checks || 0),
        heals: num(watcherState.heals || 0)
      });
    } else {
      el.textContent = guard && guard.installed ? t('guard.inactive') : t('guard.inactive');
      el.className = 'value warn';
      meta.textContent = t('guard.meta.off');
    }

    btnGuard.classList.remove('armed');
    btnGuard.innerHTML = `${t('btn.guard')}<span class="en">${t('btn.guard.en')}</span>`;
  }

  // --------------------------------------------------------------- socket

  function send(payload) {
    if (socket && socket.readyState === 1) {
      socket.send(JSON.stringify(payload));
      return true;
    }
    push(t('msg.noChannel'), 'warn');
    return false;
  }

  function connect() {
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    socket = new WebSocket(`${proto}://${location.host}/ws`);

    socket.onopen = () => {
      retry = 0;
      wsdot.classList.add('on');
      wsstate.textContent = t('chip.connected');
      push(t('msg.connected'), 'ok');
      send({ action: 'lang', lang });
      send({ action: 'status' });
    };

    socket.onclose = () => {
      wsdot.classList.remove('on');
      wsstate.textContent = t('chip.disconnected');
      push(t('msg.disconnected'), 'warn');
      retry = Math.min(retry + 1, 6);
      setTimeout(connect, 600 * retry);
    };

    socket.onerror = () => {
      wsstate.textContent = t('chip.error');
    };

    socket.onmessage = (event) => {
      let msg;
      try {
        msg = JSON.parse(event.data);
      } catch {
        return;
      }
      handleFrame(msg);
    };
  }

  function handleFrame(msg) {
    switch (msg.type) {
      case 'log':
        push(msg.text, msg.level);
        if (msg.layer && msg.level === 'step') {
          segs.forEach((s, i) => {
            if (i + 1 < msg.layer) s.classList.add('ok');
            else if (i + 1 === msg.layer) s.classList.add('active');
          });
        }
        break;

      case 'hello':
        if (msg.port) $('subline').textContent = `${t('brand.sub')} :: v3.0.0 :: PORT ${msg.port}`;
        if (msg.installDir) {
          $('s-path').textContent = msg.installDir;
          $('s-path').className = 'value small';
        }
        if (msg.guard) lastGuard = msg.guard;
        if (msg.watcher) lastWatcher = msg.watcher;
        break;

      case 'lang':
        break;

      case 'status':
        renderStatus(msg.state, msg.watcher, msg.guard);
        break;

      case 'guard':
        renderGuard(msg.guard, lastWatcher);
        break;

      case 'busy':
        setBusy(!!msg.active);
        break;

      case 'result':
        setBusy(false);
        if (msg.watcher) lastWatcher = msg.watcher;
        if (msg.guard) lastGuard = msg.guard;
        handleResult(msg);
        send({ action: 'status' });
        break;

      case 'error':
        setBusy(false);
        push(t('msg.error', { text: msg.text }), 'error');
        break;

      default:
        break;
    }
  }

  function handleResult(msg) {
    const report = msg.report || {};

    if (msg.action === 'install') {
      const passed = report.passed || 0;
      const total = report.total || 7;

      if (msg.ok && passed === total) {
        $('success-count').textContent = t('success.count', {
          passed: num(passed),
          total: num(total)
        });
        $('success-path').textContent = report.installDir || '';
        overlay.classList.add('show');
      } else {
        push(t('msg.incomplete', { passed: num(passed), total: num(total) }), 'error');
      }
      return;
    }

    if (msg.action === 'revert') {
      push(
        msg.ok ? t('msg.reverted', { n: num(report.restored || 0) }) : t('msg.revertFail'),
        msg.ok ? 'success' : 'error'
      );
      return;
    }

    if (msg.action === 'guard-install') {
      const svc = msg.service || {};
      if (svc.needsElevation) push(t('msg.elevation'), 'warn');
      else if (msg.ok) push(t('msg.guardInstalled'), 'success');
      else push(t('msg.error', { text: svc.error || 'unknown' }), 'error');
      renderGuard(msg.guard, lastWatcher);
      return;
    }

    if (msg.action === 'guard-uninstall') {
      const svc = msg.service || {};
      if (svc.needsElevation) push(t('msg.elevation'), 'warn');
      else if (msg.ok) push(t('msg.guardRemoved'), 'success');
      else push(t('msg.error', { text: svc.error || 'unknown' }), 'error');
      renderGuard(msg.guard, lastWatcher);
    }
  }

  // -------------------------------------------------------------- actions

  btnInstall.addEventListener('click', () => {
    if (busy) return;
    setBusy(true);
    segs.forEach((s) => (s.className = 'seg'));
    push(t('msg.requestInstall'), 'step');
    if (!send({ action: 'install' })) setBusy(false);
  });

  btnRevert.addEventListener('click', () => {
    if (busy) return;
    setBusy(true);
    push(t('msg.requestRevert'), 'step');
    if (!send({ action: 'revert' })) setBusy(false);
  });

  btnGuard.addEventListener('click', () => {
    if (busy) return;
    const installed = lastGuard && lastGuard.installed;
    setBusy(true);
    push(installed ? t('msg.requestGuardOff') : t('msg.requestGuard'), 'step');
    if (!send({ action: installed ? 'guard-uninstall' : 'guard-install' })) setBusy(false);
  });

  btnClear.addEventListener('click', () => {
    terminal.innerHTML = `<div class="empty">${t('console.waiting')}</div>`;
    lines = 0;
    counter.textContent = num(0);
  });

  $('lang-fa').addEventListener('click', () => {
    if (lang !== 'fa') applyLang('fa');
  });

  $('lang-en').addEventListener('click', () => {
    if (lang !== 'en') applyLang('en');
  });

  $('btn-close-overlay').addEventListener('click', () => overlay.classList.remove('show'));
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) overlay.classList.remove('show');
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') overlay.classList.remove('show');
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      btnInstall.click();
    }
  });

  // ----------------------------------------------------------------- boot

  applyLang(lang, false);
  counter.textContent = num(0);
  push(t('boot.ready'), 'head');
  push(t('boot.hint'), 'dim');
  connect();
})();
