'use strict';
/* رابط کاربری سامانه (GitHub Pages) — جاوااسکریپت ساده، بدون کتابخانه. سرور: Google Apps Script */
(function () {
  const J = window.Jalali;
  const W = window.Work;
  const S = { me: null, today: null, cfg: null, v2: false, github: false, projects: null, work: null, workErr: '', conflicts: [] };
  const isMgmt = () => S.me && (S.me.role === 'admin' || S.me.role === 'manager');

  const ROLE = { admin: 'صاحب شرکت', accountant: 'حسابدار', employee: 'کارشناس', manager: 'مدیر پیگیری' };
  const WORK_STATUS = { in_progress: 'در حال انجام', done: 'تکمیل شده' };
  const REC_STATUS = { pending: 'در انتظار تایید', approved: 'تایید شده', rejected: 'رد شده' };
  const PROJECT_STATUS = { active: 'فعال', done: 'پایان‌یافته', stopped: 'متوقف' };
  const EXP_KINDS = { general: 'عمومی', project: 'اختصاصی پروژه' };
  const INC_KINDS = { contract: 'عمومی (قرارداد)', project: 'اختصاصی پروژه' };

  const TABS = {
    employee: [['worklog', 'ثبت کارکرد'], ['assignments', 'امور محوله']],
    accountant: [['expense', 'ثبت هزینه'], ['income', 'ثبت درآمد'], ['records', 'ثبت‌های من'], ['worklog', 'ثبت کارکرد'], ['assignments', 'امور محوله']],
  };
  // منوی مدیریت (صاحب شرکت و مدیر پیگیری)
  const NAV = [
    ['', [['overview', 'وضعیت شرکت', '🏢'], ['projects', 'پروژه‌ها', '📁'], ['clients', 'کارفرمایان', '🤝']]],
    ['ایجنت‌ها', [['outputs', 'خروجی‌ها', '▤'], ['tasks', 'کارها', '☑'], ['request', 'درخواست از مدیر', '＋'], ['agents', 'تیم ایجنت‌ها', '🤖'], ['reports', 'گزارش‌های مدیر', '✎'], ['activity', 'فعالیت لحظه‌ای', '⟳']]],
    ['کارکنان', [['assignments', 'امور محوله', '👤'], ['worklogs', 'گزارش کارکرد', '⏱'], ['users', 'کاربران', '👥'], ['salary', 'حقوق', '💳']]],
    ['مالی', [['approvals', 'تایید رکوردها', '✓'], ['entry', 'ثبت هزینه/درآمد', '±'], ['finance', 'گزارش مالی', '📊'], ['budget', 'بودجه پروژه‌ها', '🎯']]],
    ['', [['settings', 'تنظیمات', '⚙']]]
  ];
  const WORK_VIEWS = ['outputs', 'tasks', 'request', 'agents', 'reports', 'activity'];

  /* ===================== ابزارها ===================== */

  const $ = (sel, el) => (el || document).querySelector(sel);
  const $$ = (sel, el) => Array.from((el || document).querySelectorAll(sel));
  const esc = (s) => String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const toEn = (s) => String(s || '').replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
  const faDigits = (s) => String(s).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d]);
  const fa = (n) => faDigits(Math.round(Number(n) || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',')).replace(/^-/, '−');
  const faHours = (n) => faDigits(String(Math.round((Number(n) || 0) * 10) / 10));
  const money = (n) => fa(n);
  const signed = (n) => '<span dir="ltr" class="num ' + (n < 0 ? 'neg' : n > 0 ? 'pos' : '') + '">' + money(n) + '</span>';
  const parseMoney = (s) => toEn(s).replace(/[^\d]/g, '');
  const badge = (cls, text) => '<span class="badge ' + esc(cls) + '">' + esc(text) + '</span>';
  const dateFa = (k) => '<span class="num">' + faDigits(k) + '</span>';

  // ارتباط با سرور Google Apps Script. درخواست به‌صورت text/plain فرستاده می‌شود تا مرورگر پیش‌درخواست CORS نفرستد.
  const API_URL = (window.APP_CONFIG && window.APP_CONFIG.API_URL) || '';
  const TOKEN_KEY = 'hr_token';
  const getToken = () => { try { return localStorage.getItem(TOKEN_KEY) || ''; } catch (_) { return ''; } };
  const setToken = (t) => { try { if (t) localStorage.setItem(TOKEN_KEY, t); else localStorage.removeItem(TOKEN_KEY); } catch (_) { /* ignore */ } };
  let busy = 0;
  function setBusy(d) { busy = Math.max(0, busy + d); document.body.classList.toggle('busy', busy > 0); }

  async function api(method, url, body) {
    if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(API_URL)) {
      throw new Error('آدرس سرور در فایل config.js تنظیم نشده است.');
    }
    setBusy(1);
    let res, data = null;
    try {
      res = await fetch(API_URL, { method: 'POST', redirect: 'follow', body: JSON.stringify({ method, path: url, body: body || {}, token: getToken() }) });
      data = await res.json();
    } catch (_) {
      throw new Error('ارتباط با سرور برقرار نشد؛ اینترنت را بررسی کنید و دوباره تلاش کنید.');
    } finally { setBusy(-1); }
    if (!data || typeof data !== 'object') throw new Error('پاسخ نامعتبر از سرور.');
    if (data.token) setToken(data.token);
    if (!data.ok) {
      if (data.status === 401 && url !== '/api/login') { setToken(''); renderLogin(); }
      throw new Error(data.error || 'خطای سرور');
    }
    return data.data;
  }

  // دانلود خروجی اکسل (CSV) که سرور به‌صورت متن برمی‌گرداند
  async function downloadCsv(path, btn) {
    await guard(btn, async () => {
      const d = await api('GET', path);
      const blob = new Blob([d.csv], { type: 'text/csv;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = d.filename;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    });
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-csv]');
    if (b) { e.preventDefault(); downloadCsv(b.dataset.csv, b); }
  });

  function toast(msg, type) {
    const el = document.createElement('div');
    el.className = 'toast ' + (type || '');
    el.textContent = msg;
    $('#toasts').appendChild(el);
    setTimeout(() => el.remove(), type === 'bad' ? 7000 : 3500);
  }

  async function guard(btn, fn) {
    if (btn) btn.disabled = true;
    try { return await fn(); }
    catch (err) { toast(err.message, 'bad'); }
    finally { if (btn) btn.disabled = false; }
  }

  function modal(title, bodyHtml, { submitText = 'ذخیره', onSubmit, wide } = {}) {
    const root = $('#modal-root');
    root.innerHTML = '<div class="modal-back"><form class="modal"' + (wide ? ' data-wide' : '') + '><header>' + esc(title) + '</header>' +
      '<div class="body form">' + bodyHtml + '</div><footer><button class="btn" type="submit">' + esc(submitText) + '</button>' +
      '<button class="btn light" type="button" data-close>انصراف</button></footer></form></div>';
    const form = $('form', root);
    const close = () => { root.innerHTML = ''; };
    $('[data-close]', root).onclick = close;
    $('.modal-back', root).addEventListener('mousedown', (e) => { if (e.target.classList.contains('modal-back')) close(); });
    bindMoneyInputs(form);
    form.onsubmit = async (e) => {
      e.preventDefault();
      const btn = $('button[type=submit]', form);
      await guard(btn, async () => { await onSubmit(form); close(); });
    };
    const first = $('input, select, textarea', form);
    if (first) first.focus();
    return form;
  }

  function confirmBox(title, text, okText) {
    return new Promise((resolve) => {
      modal(title, '<p>' + esc(text) + '</p>', { submitText: okText || 'تایید', onSubmit: async () => resolve(true) });
      $('#modal-root [data-close]').addEventListener('click', () => resolve(false));
    });
  }

  function table(headers, rows, { foot, empty = 'موردی وجود ندارد.', tall } = {}) {
    return '<div class="table-wrap' + (tall ? ' tall' : '') + '"><table><thead><tr>' + headers.map((h) => '<th>' + h + '</th>').join('') + '</tr></thead><tbody>' +
      (rows.length ? rows.map((r) => '<tr>' + r.map((c) => '<td>' + c + '</td>').join('') + '</tr>').join('')
        : '<tr><td class="empty" colspan="' + headers.length + '">' + esc(empty) + '</td></tr>') +
      '</tbody>' + (foot && rows.length ? '<tfoot><tr>' + foot.map((c) => '<td>' + c + '</td>').join('') + '</tr></tfoot>' : '') + '</table></div>';
  }

  function bars(items, fmt) {
    if (!items.length) return '<p class="muted small">داده‌ای وجود ندارد.</p>';
    const max = Math.max(...items.map((i) => i.value), 1);
    return '<div class="bars">' + items.map((i) => '<div class="bar"><span class="name" title="' + esc(i.name) + '">' + esc(i.name) + '</span>' +
      '<span class="track"><span class="fill" data-w="' + Math.max(2, Math.round((i.value / max) * 100)) + '"></span></span>' +
      '<span class="val">' + (fmt || fa)(i.value) + '</span></div>').join('') + '</div>';
  }
  // CSP اجازه style درون‌خطی نمی‌دهد؛ عرض میله‌ها بعد از رندر با جاوااسکریپت تنظیم می‌شود
  function paint(root) { requestAnimationFrame(() => $$('.fill[data-w]', root).forEach((el) => { el.style.width = el.dataset.w + '%'; })); }

  function options(list, selected, { blank } = {}) {
    return (blank !== undefined ? '<option value="">' + esc(blank) + '</option>' : '') +
      list.map(([v, t]) => '<option value="' + esc(v) + '"' + (String(v) === String(selected) ? ' selected' : '') + '>' + esc(t) + '</option>').join('');
  }

  /* ---------- انتخاب تاریخ شمسی ---------- */
  function years() {
    const out = [];
    for (let y = S.today.jy + 1; y >= Math.min(S.cfg.firstYear, S.today.jy); y--) out.push(y);
    return out;
  }
  function dateInput(name, d) {
    d = d || S.today;
    const days = J.monthLength(d.jy, d.jm);
    return '<div class="date" data-date="' + name + '">' +
      '<select data-part="jd" aria-label="روز">' + options(Array.from({ length: days }, (_, i) => [i + 1, faDigits(i + 1)]), d.jd) + '</select>' +
      '<select data-part="jm" aria-label="ماه">' + options(J.MONTHS.map((m, i) => [i + 1, m]), d.jm) + '</select>' +
      '<select data-part="jy" aria-label="سال">' + options(years().map((y) => [y, faDigits(y)]), d.jy) + '</select></div>';
  }
  function readDateInput(root, name) {
    const el = $('[data-date="' + name + '"]', root);
    return { jy: Number($('[data-part=jy]', el).value), jm: Number($('[data-part=jm]', el).value), jd: Number($('[data-part=jd]', el).value) };
  }
  function setDateInput(root, name, d) {
    const el = $('[data-date="' + name + '"]', root);
    el.outerHTML = dateInput(name, d);
    bindDateInput(root, name, el._onChange);
  }
  function bindDateInput(root, name, onChange) {
    const el = $('[data-date="' + name + '"]', root);
    el._onChange = onChange;
    el.addEventListener('change', (e) => {
      if (e.target.dataset.part !== 'jd') {
        const d = readDateInput(root, name);
        const max = J.monthLength(d.jy, d.jm);
        const jdSel = $('[data-part=jd]', el);
        jdSel.innerHTML = options(Array.from({ length: max }, (_, i) => [i + 1, faDigits(i + 1)]), Math.min(d.jd, max));
      }
      if (onChange) onChange(readDateInput(root, name));
    });
  }
  function periodFilters(p, { month = true, allYears = true } = {}) {
    return '<label class="field"><span>سال</span><select data-f="jy">' + options(years().map((y) => [y, faDigits(y)]), p.jy, allYears ? { blank: 'همه سال‌ها' } : {}) + '</select></label>' +
      (month ? '<label class="field"><span>ماه</span><select data-f="jm">' + options(J.MONTHS.map((m, i) => [i + 1, m]), p.jm, { blank: 'همه ماه‌ها' }) + '</select></label>' : '');
  }
  const readFilters = (root) => Object.fromEntries($$('[data-f]', root).map((el) => [el.dataset.f, el.value]));
  const qs = (o) => Object.entries(o).filter(([, v]) => v !== '' && v !== null && v !== undefined).map(([k, v]) => k + '=' + encodeURIComponent(v)).join('&');

  function bindMoneyInputs(root) {
    $$('input.money', root).forEach((inp) => {
      // متن کمکی زیر فیلد هنگام تایپ به‌روز می‌شود (نه هنگام خروج از فیلد) و جایش از قبل رزرو شده،
      // تا با کلیک روی دکمه ثبت، فرم جابه‌جا نشود و کلیک از دست نرود
      inp.addEventListener('input', () => {
        const raw = parseMoney(inp.value);
        inp.value = raw ? Number(raw).toLocaleString('en-US') : '';
        const help = inp.parentElement.querySelector('.money-help');
        if (help) help.textContent = raw ? fa(raw) + ' تومان' : '';
      });
    });
  }
  const moneyField = (name, label, value) => '<label class="field"><span>' + esc(label) + '</span><input class="money" name="' + name +
    '" inputmode="numeric" autocomplete="off" value="' + (value ? Number(value).toLocaleString('en-US') : '') + '"><small class="hint money-help"></small></label>';

  /* ===================== ورود و رمز ===================== */

  function renderLogin() {
    S.me = null;
    $('#app').innerHTML = '<div class="login-wrap"><form class="card login form" autocomplete="on">' +
      '<h1>سامانه‌ی طراح وب</h1><p class="muted small">برای ادامه وارد شوید</p>' +
      '<label class="field"><span>نام کاربری</span><input name="username" class="ltr" autocomplete="username" required autofocus></label>' +
      '<label class="field"><span>رمز عبور</span><input name="password" type="password" class="ltr" autocomplete="current-password" required></label>' +
      '<button class="btn block" type="submit">ورود</button></form></div>';
    const form = $('#app form');
    form.onsubmit = (e) => {
      e.preventDefault();
      guard($('button', form), async () => {
        await api('POST', '/api/login', { username: toEn(form.username.value), password: form.password.value });
        await boot();
      });
    };
  }

  function passwordForm(forced) {
    return '<label class="field"><span>رمز فعلی</span><input name="current" type="password" class="ltr" autocomplete="current-password" required></label>' +
      '<label class="field"><span>رمز جدید (حداقل ۸ کاراکتر)</span><input name="next" type="password" class="ltr" autocomplete="new-password" minlength="8" required></label>' +
      '<label class="field"><span>تکرار رمز جدید</span><input name="next2" type="password" class="ltr" autocomplete="new-password" minlength="8" required></label>' +
      (forced ? '<p class="hint">برای امنیت حساب، در اولین ورود باید رمز عبور را عوض کنید.</p>' : '');
  }
  async function submitPassword(form) {
    if (form.next.value !== form.next2.value) throw new Error('تکرار رمز جدید یکسان نیست.');
    await api('POST', '/api/me/password', { current: form.current.value, next: form.next.value });
    toast('رمز عبور تغییر کرد.', 'ok');
  }
  function renderForcedPassword() {
    $('#app').innerHTML = '<div class="login-wrap"><form class="card login form"><h1>تغییر رمز عبور</h1><p class="muted small">' + esc(S.me.full_name) + '</p>' +
      passwordForm(true) + '<button class="btn block" type="submit">ذخیره و ادامه</button>' +
      '<button class="btn light block" type="button" data-logout>خروج</button></form></div>';
    const form = $('#app form');
    $('[data-logout]', form).onclick = logout;
    form.onsubmit = (e) => { e.preventDefault(); guard($('button', form), async () => { await submitPassword(form); await boot(); }); };
  }
  async function logout() {
    try { await api('POST', '/api/logout', {}); } catch (_) { /* ignore */ }
    setToken('');
    renderLogin();
  }

  /* ===================== قاب اصلی ===================== */

  async function boot() {
    if (!getToken()) return renderLogin();
    try {
      const me = await api('GET', '/api/me');
      S.me = me.user; S.today = me.today; S.cfg = me.config; S.v2 = me.version >= 2; S.v4 = me.version >= 4; S.github = !!me.config.github;
    } catch (err) {
      if (getToken()) $('#app').innerHTML = '<div class="login-wrap"><div class="card login"><div class="status-line bad">' + esc(err.message) + '</div>' +
        '<button class="btn block" type="button" data-retry>تلاش دوباره</button></div></div>';
      const r = $('[data-retry]'); if (r) r.onclick = boot;
      return;
    }
    if (S.me.must_change_password) return renderForcedPassword();
    S.projects = null; S.work = null; S.workErr = ''; S.conflicts = [];
    const buttons = '<button type="button" data-pw>تغییر رمز</button><button type="button" data-logout>خروج</button>';
    if (isMgmt()) {
      $('#app').innerHTML = '<div class="layout"><nav class="side" id="side"><div class="side-brand">طراح وب<small>سامانه‌ی یکپارچه</small></div>' +
        NAV.map(([g, items]) => (g ? '<div class="side-g">' + g + '</div>' : '') + items.map(([k, t, ico]) => '<a href="#/' + k + '" data-tab="' + k + '"><span class="ico">' + ico + '</span><span>' + t + '</span></a>').join('')).join('') +
        '<div class="side-foot"><b>' + esc(S.me.full_name) + '</b> (' + ROLE[S.me.role] + ')<div class="side-btns">' + buttons + '</div></div></nav>' +
        '<div class="shell"><header class="headbar"><button type="button" class="btn light sm menu-btn" data-menu aria-label="منو">☰</button><h1 id="page-title"></h1><span class="spacer"></span>' +
        '<span class="small muted" id="loaded-at"></span><button type="button" class="btn light sm" data-refresh>↻ به‌روزرسانی</button><a class="btn sm" href="#/new-project">+ پروژه</a></header>' +
        (S.v2 ? '' : '<div class="status-line warn srv">سرور هنوز به‌روز نشده است. تا وقتی Code.gs جدید در Apps Script جایگزین نشود، بخش ایجنت‌ها و فرم یکپارچه کار نمی‌کند. <a href="agents/">پنل قبلی ایجنت‌ها</a></div>') +
        '<main id="view"></main></div><div class="side-shade" data-menu></div></div>';
      $$('[data-menu]').forEach((b) => b.onclick = () => $('.layout').classList.toggle('open'));
      $('[data-refresh]').onclick = (e) => guard(e.currentTarget, async () => { S.projects = null; if (S.work) await ensureWork(true); route(); });
    } else {
      const tabs = TABS[S.me.role];
      $('#app').innerHTML = '<header class="topbar"><span class="brand">سامانه‌ی طراح وب</span><span class="spacer"></span>' +
        '<span class="who"><b>' + esc(S.me.full_name) + '</b> <span class="role">(' + ROLE[S.me.role] + ')</span></span>' + buttons + '</header>' +
        '<nav class="tabs">' + tabs.map(([k, t]) => '<a href="#/' + k + '" data-tab="' + k + '">' + t + '</a>').join('') + '</nav><main id="view"></main>';
    }
    $('[data-logout]').onclick = logout;
    $('[data-pw]').onclick = () => modal('تغییر رمز عبور', passwordForm(false), { onSubmit: submitPassword });
    window.onhashchange = route;
    route();
    if (isMgmt()) refreshPendingBadge(); else refreshAssignmentsBadge();
  }

  function parseHash() {
    const [path, qs] = location.hash.replace(/^#\/?/, '').split('?');
    const parts = path.split('/'), q = {};
    new URLSearchParams(qs || '').forEach((v, k) => { q[k] = v; });
    return { tab: parts[0], id: parts[1] ? decodeURIComponent(parts[1]) : '', q };
  }
  function setTitle(t) { const h = $('#page-title'); if (h) h.textContent = t; document.title = t + ' — طراح وب'; }

  let routeNo = 0;
  function route() {
    if (!S.me) return;
    W.closeDrawer(true);
    let { tab, id, q } = parseHash();
    if (isMgmt()) {
      if (tab === 'dashboard' || tab === 'item' || !(VIEWS[tab] || WORK_VIEWS.includes(tab)) || ['worklog', 'expense', 'income', 'records'].includes(tab)) { if (tab !== 'item') id = ''; tab = 'overview'; }
      else if (tab === 'new' ) tab = 'new-project';
      $('.layout').classList.remove('open');
      const it = NAV.reduce((a, g) => a.concat(g[1]), []).find((x) => x[0] === tab);
      if (it) setTitle(it[1]);
    } else {
      const tabs = TABS[S.me.role];
      if (!tabs.some(([k]) => k === tab)) tab = tabs[0][0];
    }
    const on = tab === 'project' || tab === 'new-project' ? 'projects' : tab;
    $$('[data-tab]').forEach((a) => a.classList.toggle('active', a.dataset.tab === on));
    // هر بار یک ظرف تازه، تا رویدادهای صفحه قبلی روی صفحه جدید اجرا نشوند
    const oldView = $('#view');
    const view = oldView.cloneNode(false);
    view.className = '';
    oldView.replaceWith(view);
    view.innerHTML = '<div class="boot">در حال بارگذاری...</div>';
    const no = ++routeNo;
    const fail = (err) => { if (no === routeNo) view.innerHTML = '<div class="card"><div class="status-line bad">' + esc(err.message) + '</div></div>'; };
    const open = tab === 'overview' && /^\d+$/.test(id) ? +id : +q.open || 0;
    (async () => {
      if (isMgmt() && WORK_VIEWS.includes(tab)) {
        await ensureWork();
        if (no !== routeNo) return;
        view.className = 'wk';
        await W.views[tab](view, q, id);
      } else await VIEWS[tab](view, q, id);
      if (open && isMgmt()) { await ensureWork(); if (no === routeNo) W.openItem(open); }
    })().catch(fail);
  }

  /* ===================== داده‌ی مشترک: یک لیست پروژه برای همه‌ی بخش‌ها ===================== */

  async function getProjects(force) {
    if (!S.projects || force) {
      S.projects = await api('GET', '/api/admin/budget');
      if (!S.v2) { // سرور قدیمی شناسه را در این فهرست نمی‌فرستد
        const old = await api('GET', '/api/admin/projects');
        S.projects.forEach((p) => { const o = old.find((x) => x.code === p.code); if (o) p.id = o.id; });
      }
      S.projects.forEach((p) => { if (p.agents_slug) W.D.titles[p.agents_slug] = p.title; });
      W.D.all = S.projects;
    }
    return S.projects;
  }
  let workBusy = null;
  function ensureWork(force) {
    if (!S.v2) return Promise.reject(new Error('برای این بخش باید سرور (Code.gs) به‌روز شود.'));
    if (S.work && !force) return Promise.resolve();
    if (!workBusy) {
      workBusy = (async () => {
        try {
          await Promise.all([W.load(), getProjects()]);
          if (W.D.needsSync) {
            const x = await api('POST', '/api/work/sync');
            S.conflicts = x.conflicts;
            if (x.added.length || x.linked.length) { await getProjects(true); toast('به لیست پروژه‌ها اضافه یا وصل شد: ' + x.added.concat(x.linked).join('، '), 'ok'); }
          } else S.conflicts = [];
          S.work = true; S.workErr = '';
          const n = W.count(), a = $('.side a[data-tab=outputs]'), la = $('#loaded-at');
          if (a) { const o = $('.count', a); if (o) o.remove(); if (n) a.insertAdjacentHTML('beforeend', '<span class="count">' + fa(n) + '</span>'); }
          if (la) la.textContent = 'به‌روز شده: ' + faDigits(J.formatDateTime(new Date()).slice(11));
        } catch (e) { S.workErr = e.message; throw e; } finally { workBusy = null; }
      })();
    }
    return workBusy;
  }
  const findProject = (id) => S.projects.find((p) => String(p.id) === String(id) || (p.agents_slug && p.agents_slug === id));
  const connState = (p) => (p.agents_slug ? 'on' : p.agents_issue ? 'wait' : 'off');
  const moneyLine = (p) => 'مانده بودجه: ' + (p.budget ? signed(p.remaining) : '<span class="muted">بودجه ثبت نشده</span>') + ' · سود/زیان: ' + signed(p.profit) + ' · مانده دریافت: <span class="num">' + money(p.receivable) + '</span>';
  function projectCard(p) {
    const c = connState(p), st = c === 'on' && S.work ? W.stats(p.agents_slug) : null;
    const chips = [];
    if (p.status !== 'active') chips.push(badge(p.status, PROJECT_STATUS[p.status]));
    if (st) {
      chips.push(st.overdue ? badge('rejected', 'عقب‌ترین کار: ' + faDigits(st.daysBehind) + ' روز') : badge('approved', 'سر وقت'));
      if (st.awaiting) chips.push(badge('pending', fa(st.awaiting) + ' منتظر تأیید'));
      if (st.blocked) chips.push(badge('rejected', fa(st.blocked) + ' منتظر جواب'));
    } else if (c === 'wait') chips.push(badge('pending', 'ایجنت مدیر در حال بررسی'));
    else if (c === 'off') chips.push(badge('neutral', 'فقط انسانی'));
    return '<a class="p-row" href="#/project/' + p.id + '"><span class="p-head"><b>' + esc(p.title) + '</b>' + (p.client ? '<span class="small muted">' + esc(p.client) + '</span>' : '') + '<span class="spacer"></span>' + chips.join(' ') + '</span>' +
      (st ? '<span class="p-bar"><span style="width:' + st.pct + '%"></span></span><span class="small muted">' + faDigits(st.pct) + '٪ · ' + fa(st.done) + ' از ' + fa(st.total) + ' کار · 🤖 ' + fa(st.agentDone) + ' از ' + fa(st.agentTotal) + ' · 👤 ' + fa(st.humanDone) + ' از ' + fa(st.humanTotal) + '</span>' : '') +
      '<span class="small">' + moneyLine(p) + '</span></a>';
  }
  function conflictsHtml() {
    return S.conflicts.map((x, i) => '<div class="status-line warn"><b>«' + esc(x.title) + '»</b> در بخش ایجنت‌ها هست. همان پروژه‌ی ' + x.options.map((o) => '«' + esc(o.title) + '»').join(' یا ') + ' است؟<div class="actions mt1">' +
      x.options.map((o) => '<button class="btn sm" data-link="' + i + '" data-pid="' + o.id + '">بله، همان «' + esc(o.title) + '» است</button>').join('') + '<button class="btn light sm" data-link="' + i + '" data-pid="">نه، پروژه‌ی جداست</button></div></div>').join('');
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-link]');
    if (b) guard(b, async () => {
      await api('POST', '/api/work/link', { slug: S.conflicts[+b.dataset.link].slug, project_id: b.dataset.pid || null });
      toast('ثبت شد.', 'ok'); S.projects = null; await ensureWork(true); route();
    });
  });
  const workNote = () => !S.v2 ? '' : '<div class="status-line warn">بخش ایجنت‌ها خوانده نشد: ' + esc(S.workErr) + (/توکن/.test(S.workErr) ? (S.me.role === 'admin' ? ' <a href="#/settings">ثبت توکن در تنظیمات</a>' : ' به صاحب شرکت خبر دهید.') : '') + '</div>';

  /* ===================== وضعیت شرکت ===================== */

  async function viewOverview(view) {
    const [sum] = await Promise.all([api('GET', '/api/admin/summary'), getProjects()]);
    const draw = () => {
      const act = S.projects.filter((p) => p.status === 'active');
      const stats = S.work ? act.filter((p) => p.agents_slug).map((p) => W.stats(p.agents_slug)) : [];
      const n = (k) => stats.reduce((a, x) => a + x[k], 0), done = n('agentDone') + n('humanDone');
      const chip = (v, t, bad) => '<span class="o-chip' + (bad && v ? ' bad' : '') + '"><b>' + fa(v) + '</b> ' + t + '</span>';
      const todo = S.work ? W.todoItems() : [];
      if (sum.pending) todo.unshift('<div class="todo"><div class="todo-main"><div class="todo-t"><b>' + fa(sum.pending) + ' هزینه یا درآمد منتظر تأیید</b></div></div><div class="todo-a"><a class="btn sm" href="#/approvals">بررسی</a></div></div>');
      view.innerHTML = '<div class="o-chips">' + chip(act.length, 'پروژه‌ی فعال') + (S.work ? chip(stats.filter((x) => x.overdue).length, 'عقب از برنامه', true) : '') +
        chip(act.filter((p) => p.budget > 0 && p.remaining < 0).length, 'بیشتر از بودجه', true) + chip(act.filter((p) => p.profit < 0).length, 'تراز منفی', true) +
        (done ? '<span class="o-chip"><b>' + faDigits(Math.round(n('agentDone') / done * 100)) + '٪</b> کارهای تمام‌شده با ایجنت</span>' : '') + '</div>' +
        (S.workErr && !S.work ? workNote() : '') + conflictsHtml() +
        '<div class="card wk"><h2>کارهای امروز شما</h2>' + (!S.work && !S.workErr && S.v2 ? '<div class="empty">در حال خواندن کار ایجنت‌ها...</div>' : todo.length ? todo.slice(0, 6).join('') +
          (todo.length > 6 ? '<details class="more"><summary>' + fa(todo.length - 6) + ' مورد دیگر</summary>' + todo.slice(6).join('') + '</details>' : '') : '<div class="empty">' + (S.work ? 'امروز کاری از شما لازم نیست ✓' : 'کار ایجنت‌ها هنوز خوانده نشده است.') + '</div>') + '</div>' +
        '<div class="card"><div class="card-head"><h2>پروژه‌ها</h2><span class="spacer"></span><a class="small" href="#/projects">همه</a></div>' + (act.length ? act.map(projectCard).join('') : '<p class="muted">پروژه‌ی فعالی نیست.</p>') + '</div>' +
        '<div class="grid two">' + (S.work ? '<div class="card wk"><h2>خلاصه‌ی ایجنت مدیر</h2>' + W.reportCard() + '</div>' : '') +
        '<div class="card"><h2>این ماه</h2><div class="kv"><span>درآمد</span><b class="num">' + money(sum.month.income) + '</b><span>هزینه</span><b class="num">' + money(sum.month.expense) + '</b><span>سود/زیان</span><b>' + signed(sum.month.profit) + '</b><span>ساعت کارکرد کارکنان</span><b class="num">' + faHours(sum.monthHours) + '</b></div>' +
        (sum.notLoggedToday.length ? '<p class="small muted">امروز کارکرد ثبت نکرده‌اند: ' + sum.notLoggedToday.map(esc).join('، ') + '</p>' : '') + '</div></div>';
    };
    draw();
    if (S.v2 && !S.work) { try { await ensureWork(); } catch (_) { /* پیام در صفحه نشان داده می‌شود */ } draw(); }
  }

  async function refreshAssignmentsBadge() {
    if (isMgmt()) return; // مدیر خودش محول می‌کند؛ نشان لازم ندارد
    try {
      const c = await api('GET', '/api/assignments/count');
      const a = $('.tabs a[data-tab=assignments]');
      if (!a) return;
      const old = $('.badge', a); if (old) old.remove();
      if (c.unseen) a.insertAdjacentHTML('beforeend', ' <span class="badge count">' + fa(c.unseen) + '</span>');
    } catch (_) { /* ignore */ }
  }

  async function refreshPendingBadge() {
    try {
      const s = await api('GET', '/api/admin/summary');
      const a = $('.side a[data-tab=approvals]');
      if (!a) return;
      const old = $('.count', a);
      if (old) old.remove();
      if (s.pending) a.insertAdjacentHTML('beforeend', '<span class="count">' + fa(s.pending) + '</span>');
    } catch (_) { /* ignore */ }
  }

  /* ===================== کارشناس: ثبت کارکرد ===================== */

  async function viewWorklog(view) {
    const projects = await api('GET', '/api/projects/active');
    const MAX = S.cfg.maxDailyHours;
    const DURATIONS = S.cfg.durations.map((h) => [h, h === 0.5 ? 'نیم ساعت' : faHours(h) + ' ساعت']);
    const MAX_ROWS = Math.ceil(MAX / Math.min(...S.cfg.durations));
    let cur = { ...S.today };
    let loaded = null;
    let editable = true;

    view.innerHTML = '<div class="card"><div class="card-head"><h2>ثبت کارکرد روزانه</h2><span class="spacer"></span>' +
      '<div class="daynav"><button class="btn light sm" data-prev>روز قبل ›</button>' + dateInput('day', cur) +
      '<button class="btn light sm" data-next>‹ روز بعد</button><button class="btn light sm" data-today>امروز</button></div></div>' +
      '<div class="status-line info" data-status>در حال بارگذاری...</div>' +
      '<div class="wl-head"><span>پروژه</span><span>مدت</span><span>عنوان فعالیت</span><span>وضعیت</span><span></span></div>' +
      '<div class="slots" data-rows></div>' +
      '<div class="actions wl-foot"><button type="button" class="btn light" data-add>+ افزودن ردیف</button>' +
      '<span class="spacer"></span><span class="badge neutral" data-day-total></span></div>' +
      '<div class="actions"><button class="btn" data-save>ذخیره گزارش این روز</button>' +
      '<span class="hint">برای هر کاری که روی یک پروژه انجام داده‌اید یک ردیف بزنید. حداکثر ' + faHours(MAX) + ' ساعت در روز. برای حذف ردیف، علامت × را بزنید و ذخیره کنید.</span></div></div>' +
      '<div class="card"><div class="card-head"><h3 data-month-title></h3><span class="spacer"></span><span class="badge neutral" data-month-total></span></div>' +
      '<div class="days" data-days></div><div data-month-projects></div></div>';

    const status = (cls, text) => { const el = $('[data-status]', view); el.className = 'status-line ' + cls; el.textContent = text; };
    const rowsBox = () => $('[data-rows]', view);

    function rowHtml(row) {
      let projOpts = projects.map((p) => [p.id, p.title]);
      if (row && row.project_id && !projects.some((p) => p.id === row.project_id)) projOpts = [[row.project_id, row.project_title + ' (غیرفعال)'], ...projOpts];
      const dis = editable ? '' : ' disabled';
      return '<div class="slot wl' + (row ? ' filled' : '') + '">' +
        '<select name="project" aria-label="پروژه"' + dis + '>' + options(projOpts, row ? row.project_id : '', { blank: '— پروژه —' }) + '</select>' +
        '<select name="hours" aria-label="مدت"' + dis + '>' + options(DURATIONS, row ? row.hours : '', { blank: '— مدت —' }) + '</select>' +
        '<input name="activity" aria-label="عنوان فعالیت" placeholder="عنوان فعالیت" maxlength="300" value="' + esc(row ? row.activity : '') + '"' + dis + '>' +
        '<select name="status" aria-label="وضعیت"' + dis + '>' + options(Object.entries(WORK_STATUS), row ? row.status : '', { blank: '— وضعیت —' }) + '</select>' +
        '<button type="button" class="clear" title="حذف این ردیف"' + dis + '>×</button></div>';
    }

    function readRows() {
      return $$('.slot', rowsBox()).map((el) => ({
        project_id: $('[name=project]', el).value, hours: $('[name=hours]', el).value,
        activity: $('[name=activity]', el).value.trim(), status: $('[name=status]', el).value
      })).filter((r) => r.activity || r.project_id || r.hours || r.status);
    }

    function refreshTotal() {
      const total = readRows().reduce((s, r) => s + (Number(r.hours) || 0), 0);
      const el = $('[data-day-total]', view);
      el.textContent = 'جمع این روز: ' + faHours(total) + ' از ' + faHours(MAX) + ' ساعت';
      el.className = 'badge ' + (total > MAX ? 'rejected' : total > 0 ? 'approved' : 'neutral');
      const count = $$('.slot', rowsBox()).length;
      $('[data-add]', view).disabled = !editable || count >= MAX_ROWS;
    }

    function addRow(row) {
      rowsBox().insertAdjacentHTML('beforeend', rowHtml(row || null));
      refreshTotal();
    }

    async function load() {
      cur = readDateInput(view, 'day');
      const tDay = J.j2d(S.today.jy, S.today.jm, S.today.jd), cDay = J.j2d(cur.jy, cur.jm, cur.jd);
      $('[data-next]', view).disabled = cDay >= tDay;
      if (cDay > tDay) {
        rowsBox().innerHTML = '';
        editable = false;
        $('[data-save]', view).disabled = true;
        refreshTotal();
        status('warn', 'تاریخ آینده قابل ثبت نیست.');
        return;
      }
      status('info', 'در حال بارگذاری...');
      const data = await api('GET', '/api/worklog?' + qs(cur));
      loaded = data;
      editable = data.editable;
      rowsBox().innerHTML = data.rows.map(rowHtml).join('');
      if (!data.rows.length && editable) addRow();
      $('[data-save]', view).disabled = !editable;
      refreshTotal();
      const total = data.rows.reduce((s, r) => s + r.hours, 0);
      if (!editable) status('warn', data.reason);
      else if (data.rows.length) status('ok', 'گزارش ' + faDigits(data.date.key) + ' ثبت شده است (' + faHours(total) + ' ساعت). می‌توانید ویرایش و دوباره ذخیره کنید.');
      else status('info', 'برای ' + faDigits(data.date.key) + ' هنوز گزارشی ثبت نشده است.');
      loadMonth();
    }

    async function loadMonth() {
      const m = await api('GET', '/api/worklog/month?' + qs({ jy: cur.jy, jm: cur.jm }));
      $('[data-month-title]', view).textContent = 'کارکرد ' + J.MONTHS[cur.jm - 1] + ' ' + faDigits(cur.jy);
      $('[data-month-total]', view).textContent = 'جمع: ' + faHours(m.total) + ' ساعت';
      const hours = new Map(m.days.map((d) => [d.jd, d.hours]));
      const len = J.monthLength(cur.jy, cur.jm);
      $('[data-days]', view).innerHTML = Array.from({ length: len }, (_, i) => i + 1).map((d) =>
        '<button type="button" class="d' + (hours.has(d) ? ' has' : '') + (d === cur.jd ? ' sel' : '') + '" data-day="' + d + '">' + faDigits(d) +
        '<small>' + (hours.has(d) ? faHours(hours.get(d)) + ' س' : '—') + '</small></button>').join('');
      $('[data-month-projects]', view).innerHTML = m.byProject.length ? '<h3 class="small muted">به تفکیک پروژه</h3>' + bars(m.byProject.map((p) => ({ name: p.title, value: p.hours })), (v) => faHours(v) + ' ساعت') : '';
      paint(view);
    }

    function go(d) { setDateInput(view, 'day', d); load().catch((e) => status('bad', e.message)); }

    bindDateInput(view, 'day', () => load().catch((e) => status('bad', e.message)));
    $('[data-prev]', view).onclick = () => go(J.addDays(cur.jy, cur.jm, cur.jd, -1));
    $('[data-next]', view).onclick = () => go(J.addDays(cur.jy, cur.jm, cur.jd, 1));
    $('[data-today]', view).onclick = () => go(S.today);
    $('[data-add]', view).onclick = () => { addRow(); const last = $$('.slot', rowsBox()).pop(); if (last) $('[name=project]', last).focus(); };
    $('[data-days]', view).addEventListener('click', (e) => { const b = e.target.closest('[data-day]'); if (b) go({ jy: cur.jy, jm: cur.jm, jd: Number(b.dataset.day) }); });
    rowsBox().addEventListener('click', (e) => {
      if (!e.target.classList.contains('clear')) return;
      e.target.closest('.slot').remove();
      if (!$$('.slot', rowsBox()).length) addRow();
      refreshTotal();
    });
    const onEdit = (e) => {
      const row = e.target.closest('.slot');
      if (row) row.classList.toggle('filled', !!($('[name=activity]', row).value || $('[name=project]', row).value));
      refreshTotal();
    };
    rowsBox().addEventListener('input', onEdit);
    rowsBox().addEventListener('change', onEdit);
    $('[data-save]', view).onclick = (e) => guard(e.currentTarget, async () => {
      const rows = readRows();
      rows.forEach((r, i) => {
        const label = 'ردیف ' + faDigits(i + 1);
        if (!r.project_id) throw new Error('پروژه ' + label + ' را انتخاب کنید.');
        if (!r.hours) throw new Error('مدت زمان ' + label + ' را انتخاب کنید.');
        if (!r.activity) throw new Error('عنوان فعالیت ' + label + ' خالی است.');
        if (!r.status) throw new Error('وضعیت ' + label + ' را انتخاب کنید.');
      });
      const total = rows.reduce((s, r) => s + Number(r.hours), 0);
      if (total > MAX) throw new Error('جمع ساعت‌های این روز ' + faHours(total) + ' ساعت است؛ حداکثر ' + faHours(MAX) + ' ساعت مجاز است.');
      if (!rows.length && !(loaded && loaded.rows.length)) throw new Error('هیچ فعالیتی وارد نشده است.');
      const res = await api('PUT', '/api/worklog', { ...cur, rows: rows.map((r) => ({ ...r, hours: Number(r.hours) })) });
      toast(res.count ? 'گزارش ذخیره شد: ' + faDigits(res.count) + ' فعالیت، ' + faHours(res.hours) + ' ساعت.' : 'گزارش این روز حذف شد.', 'ok');
      await load();
    });
    await load();
  }

  /* ===================== حسابدار: ثبت هزینه و درآمد ===================== */

  async function expenseForm(container, { compact } = {}) {
    const [cats, projects] = await Promise.all([api('GET', '/api/categories'), api('GET', '/api/projects/active')]);
    container.innerHTML = '<form class="card form" autocomplete="off"><h2>ثبت هزینه</h2>' +
      '<label class="field"><span>تاریخ</span>' + dateInput('d') + '</label>' +
      '<div class="row"><label class="field"><span>نوع هزینه</span><select name="kind" required>' + options(Object.entries(EXP_KINDS), '', { blank: '— انتخاب کنید —' }) + '</select></label>' +
      '<label class="field"><span>دسته هزینه</span><select name="category_id" required><option value="">ابتدا نوع را انتخاب کنید</option></select></label></div>' +
      '<label class="field hidden" data-project><span>پروژه</span><select name="project_id">' + options(projects.map((p) => [p.id, p.title]), '', { blank: '— پروژه —' }) + '</select></label>' +
      moneyField('amount', 'مبلغ (تومان)') +
      '<label class="field"><span>توضیح</span><textarea name="note" maxlength="500" placeholder="مثلاً شماره فاکتور یا شرح خرید"></textarea></label>' +
      '<button class="btn" type="submit">ثبت هزینه</button>' +
      (isMgmt() ? '<p class="hint">هزینه‌ای که مدیر ثبت می‌کند، خودکار تایید می‌شود.</p>' : '<p class="hint">پس از ثبت، هزینه در انتظار تایید مدیر قرار می‌گیرد.</p>') + '</form>';
    const form = $('form', container);
    bindDateInput(form, 'd');
    bindMoneyInputs(form);
    form.kind.onchange = () => {
      const k = form.kind.value;
      form.category_id.innerHTML = options(cats.filter((c) => c.kind === k).map((c) => [c.id, c.name]), '', { blank: k ? '— دسته —' : 'ابتدا نوع را انتخاب کنید' });
      $('[data-project]', form).classList.toggle('hidden', k !== 'project');
      form.project_id.required = k === 'project';
    };
    form.onsubmit = (e) => {
      e.preventDefault();
      guard($('button[type=submit]', form), async () => {
        const amount = parseMoney(form.amount.value);
        if (!amount || Number(amount) <= 0) throw new Error('مبلغ را وارد کنید.');
        const r = await api('POST', '/api/expenses', { ...readDateInput(form, 'd'), kind: form.kind.value, category_id: form.category_id.value,
          project_id: form.kind.value === 'project' ? form.project_id.value : null, amount, note: form.note.value });
        toast(r.status === 'approved' ? 'هزینه ثبت و تایید شد.' : 'هزینه ثبت شد و در انتظار تایید مدیر است.', 'ok');
        form.amount.value = ''; form.note.value = ''; $('.money-help', form).textContent = '';
        if (compact && compact.onSaved) compact.onSaved();
      });
    };
  }

  async function incomeForm(container, { compact } = {}) {
    const projects = await api('GET', '/api/projects/active');
    container.innerHTML = '<form class="card form" autocomplete="off"><h2>ثبت درآمد</h2>' +
      '<label class="field"><span>تاریخ</span>' + dateInput('d') + '</label>' +
      '<div class="row"><label class="field"><span>نوع درآمد</span><select name="kind" required>' + options(Object.entries(INC_KINDS), '', { blank: '— انتخاب کنید —' }) + '</select></label>' +
      '<label class="field"><span>پروژه</span><select name="project_id" required>' + options(projects.map((p) => [p.id, p.title]), '', { blank: '— پروژه —' }) + '</select></label></div>' +
      moneyField('amount', 'مبلغ (تومان)') +
      '<label class="field"><span>توضیح</span><textarea name="note" maxlength="500" placeholder="مثلاً قسط دوم قرارداد"></textarea></label>' +
      '<button class="btn" type="submit">ثبت درآمد</button>' +
      (isMgmt() ? '<p class="hint">درآمدی که مدیر ثبت می‌کند، خودکار تایید می‌شود.</p>' : '<p class="hint">پس از ثبت، درآمد در انتظار تایید مدیر قرار می‌گیرد.</p>') + '</form>';
    const form = $('form', container);
    bindDateInput(form, 'd');
    bindMoneyInputs(form);
    form.onsubmit = (e) => {
      e.preventDefault();
      guard($('button[type=submit]', form), async () => {
        const amount = parseMoney(form.amount.value);
        if (!amount || Number(amount) <= 0) throw new Error('مبلغ را وارد کنید.');
        const r = await api('POST', '/api/incomes', { ...readDateInput(form, 'd'), kind: form.kind.value, project_id: form.project_id.value, amount, note: form.note.value });
        toast(r.status === 'approved' ? 'درآمد ثبت و تایید شد.' : 'درآمد ثبت شد و در انتظار تایید مدیر است.', 'ok');
        form.amount.value = ''; form.note.value = ''; $('.money-help', form).textContent = '';
        if (compact && compact.onSaved) compact.onSaved();
      });
    };
  }

  async function viewRecords(view) {
    const rows = await api('GET', '/api/my-records');
    view.innerHTML = '<div class="card"><div class="card-head"><h2>ثبت‌های من</h2><span class="spacer"></span><span class="muted small">۱۰۰ ثبت آخر</span></div>' +
      table(['تاریخ', 'نوع رکورد', 'نوع', 'دسته', 'پروژه', 'مبلغ (تومان)', 'توضیح', 'وضعیت', ''],
        rows.map((r) => [dateFa(r.date), r.type === 'expense' ? 'هزینه' : 'درآمد', esc(r.kind_label), esc(r.category || '—'), esc(r.project || '—'),
          '<span class="num">' + money(r.amount) + '</span>', esc(r.note), badge(r.status, REC_STATUS[r.status]) + (r.decision_note ? '<div class="small muted">' + esc(r.decision_note) + '</div>' : ''),
          r.status === 'pending' ? '<button class="btn light sm" data-del="' + r.type + '/' + r.id + '">حذف</button>' : '']),
        { empty: 'هنوز چیزی ثبت نکرده‌اید.' }) + '</div>';
    view.onclick = async (e) => {
      const b = e.target.closest('[data-del]');
      if (!b) return;
      if (!(await confirmBox('حذف رکورد', 'این رکورد حذف شود؟', 'حذف'))) return;
      await guard(b, async () => { await api('DELETE', '/api/records/' + b.dataset.del); toast('حذف شد.', 'ok'); await viewRecords(view); });
    };
  }

  function stat(label, value, go) {
    return '<div class="stat' + (go ? ' link" data-go="' + go : '') + '"><div class="label">' + esc(label) + '</div><div class="value">' + value + '</div></div>';
  }

  /* ===================== مدیر: تایید ===================== */

  async function viewApprovals(view) {
    const rows = await api('GET', '/api/admin/pending');
    view.innerHTML = '<div class="card"><div class="card-head"><h2>رکوردهای در انتظار تایید</h2><span class="spacer"></span>' +
      '<span class="badge neutral">' + fa(rows.length) + ' مورد</span></div>' +
      table(['تاریخ', 'نوع رکورد', 'نوع', 'دسته', 'پروژه', 'مبلغ (تومان)', 'توضیح', 'ثبت‌کننده', ''],
        rows.map((r) => [dateFa(r.date), r.type === 'expense' ? 'هزینه' : 'درآمد', esc(r.kind_label), esc(r.category || '—'), esc(r.project || '—'),
          '<span class="num">' + money(r.amount) + '</span>', esc(r.note), esc(r.created_by),
          '<div class="actions"><button class="btn ok sm" data-ok="' + r.type + '/' + r.id + '">تایید</button>' +
          '<button class="btn light sm" data-no="' + r.type + '/' + r.id + '">رد</button></div>']),
        { empty: 'رکوردی در انتظار تایید نیست ✓' }) + '</div>';
    view.onclick = async (e) => {
      const ok = e.target.closest('[data-ok]'), no = e.target.closest('[data-no]');
      if (ok) {
        await guard(ok, async () => { await api('POST', '/api/admin/records/' + ok.dataset.ok + '/decision', { decision: 'approved' }); toast('تایید شد.', 'ok'); });
        await viewApprovals(view); refreshPendingBadge();
      } else if (no) {
        modal('رد رکورد', '<label class="field"><span>دلیل رد (برای حسابدار نمایش داده می‌شود)</span><textarea name="note" maxlength="300"></textarea></label>', {
          submitText: 'رد کن',
          onSubmit: async (form) => {
            await api('POST', '/api/admin/records/' + no.dataset.no + '/decision', { decision: 'rejected', note: form.note.value });
            toast('رد شد.', 'ok'); await viewApprovals(view); refreshPendingBadge();
          }
        });
      }
    };
  }

  /* ===================== مدیر: گزارش کارکرد ===================== */

  async function viewWorklogs(view) {
    const [users, projects] = await Promise.all([api('GET', '/api/admin/users'), api('GET', '/api/admin/projects')]);
    const f = { jy: S.today.jy, jm: S.today.jm, user_id: '', project_id: '' };
    view.innerHTML = '<div class="card"><div class="card-head"><h2>گزارش کارکرد</h2></div><div class="row">' + periodFilters(f) +
      '<label class="field"><span>کارشناس</span><select data-f="user_id">' + options(users.filter((u) => u.role !== 'admin').map((u) => [u.id, u.full_name + (u.active ? '' : ' (غیرفعال)')]), '', { blank: 'همه' }) + '</select></label>' +
      '<label class="field"><span>پروژه</span><select data-f="project_id">' + options(projects.map((p) => [p.id, p.title]), '', { blank: 'همه' }) + '</select></label></div></div>' +
      '<div data-out></div>';
    async function load() {
      const q = qs(readFilters(view));
      const out = $('[data-out]', view);
      out.innerHTML = '<div class="boot">در حال بارگذاری...</div>';
      const d = await api('GET', '/api/admin/worklogs?' + q);
      out.innerHTML = '<div class="stats">' + stat('جمع ساعت', faHours(d.total)) + stat('تعداد بازه‌های ثبت‌شده', fa(d.count)) + '</div>' +
        '<div class="grid two"><div class="card"><h3>به تفکیک پروژه</h3>' + bars(d.byProject.map((x) => ({ name: x.name, value: x.hours })), (v) => faHours(v) + ' ساعت') + '</div>' +
        '<div class="card"><h3>به تفکیک کارشناس</h3>' + bars(d.byUser.map((x) => ({ name: x.name, value: x.hours })), (v) => faHours(v) + ' ساعت') + '</div></div>' +
        '<div class="card"><div class="card-head"><h3>جزئیات</h3><span class="spacer"></span><button type="button" class="btn light sm" data-csv="/api/admin/export/worklogs.csv?' + q + '">دانلود اکسل (CSV)</button></div>' +
        (d.truncated ? '<p class="hint">فقط ۲۰۰۰ ردیف آخر نمایش داده می‌شود؛ برای همه، فایل اکسل را بگیرید.</p>' : '') +
        table(['تاریخ', 'کارشناس', 'پروژه', 'عنوان فعالیت', 'وضعیت', 'ساعت'],
          d.rows.map((r) => [dateFa(r.date), esc(r.user), esc(r.project), esc(r.activity),
            badge(r.status, WORK_STATUS[r.status]), faHours(r.hours)]), { tall: true }) + '</div>';
      paint(out);
    }
    view.addEventListener('change', (e) => { if (e.target.dataset.f) load().catch((err) => toast(err.message, 'bad')); });
    await load();
  }

  /* ===================== مدیر: حقوق ===================== */

  async function viewSalary(view) {
    const prev = S.today.jm === 1 ? { jy: S.today.jy - 1, jm: 12 } : { jy: S.today.jy, jm: S.today.jm };
    view.innerHTML = '<div class="card"><div class="card-head"><h2>محاسبه و ثبت حقوق ماهانه</h2></div>' +
      '<p class="hint">حقوق هر نفر به نسبت ساعت‌هایی که در هر پروژه ثبت کرده، بین پروژه‌ها تقسیم می‌شود. حقوق کسانی که ساعت ثبت‌شده ندارند (مثل حسابدار) هزینه عمومی حساب می‌شود. حقوق ماهانه هر نفر را در بخش «کاربران» وارد کنید.</p>' +
      '<div class="row">' + periodFilters(prev, { allYears: false }).replace('<option value="">همه ماه‌ها</option>', '') + '</div></div><div data-out></div>';
    async function load() {
      const f = readFilters(view);
      const d = await api('GET', '/api/admin/salary?' + qs(f));
      const out = $('[data-out]', view);
      out.innerHTML = (d.missing.length ? '<div class="status-line warn">این افراد در این ماه ساعت کار دارند ولی حقوق ماهانه‌شان صفر است: ' + d.missing.map(esc).join('، ') + '</div>' : '') +
        (d.committed.rows ? '<div class="status-line ok">حقوق این ماه قبلاً ثبت شده (' + money(d.committed.amount) + ' تومان). ثبت دوباره، آن را جایگزین می‌کند.</div>' : '') +
        '<div class="stats">' + stat('مجموع حقوق', money(d.total)) + stat('توزیع‌شده روی پروژه‌ها', money(d.total - d.general)) + stat('هزینه عمومی (بدون ساعت)', money(d.general)) + '</div>' +
        '<div class="grid two"><div class="card"><h3>افراد</h3>' + table(['نام', 'حقوق ماهانه', 'ساعت این ماه', 'نحوه ثبت'],
          d.people.map((p) => [esc(p.name) + (p.active ? '' : ' ' + badge('inactive', 'غیرفعال')), '<span class="num">' + money(p.salary) + '</span>', faHours(p.hours),
            p.general ? badge('neutral', 'عمومی') : badge('approved', 'بین پروژه‌ها')]), { empty: 'هیچ کاربری حقوق ماهانه ندارد.' }) + '</div>' +
        '<div class="card"><h3>توزیع روی پروژه‌ها</h3>' + table(['پروژه', 'ساعت', 'تعداد نفر', 'سهم حقوق'],
          d.byProject.map((p) => [esc(p.title), faHours(p.hours), fa(p.count), '<span class="num">' + money(p.salary) + '</span>']),
          { foot: ['جمع', '', '', '<span class="num">' + money(d.total - d.general) + '</span>'], empty: 'در این ماه ساعتی ثبت نشده است.' }) + '</div></div>' +
        '<div class="card actions"><button class="btn" data-commit' + (d.total ? '' : ' disabled') + '>ثبت هزینه حقوق ' + J.MONTHS[d.jm - 1] + ' ' + faDigits(d.jy) + '</button>' +
        '<span class="hint">قبل از ثبت، مطمئن شوید همه کارشناسان گزارش‌های این ماه را کامل کرده‌اند.</span></div>';
      $('[data-commit]', out).onclick = async (e) => {
        const btn = e.currentTarget;
        if (!(await confirmBox('ثبت حقوق', 'هزینه حقوق ' + J.MONTHS[d.jm - 1] + ' ' + faDigits(d.jy) + ' به مبلغ ' + money(d.total) + ' تومان ثبت شود؟', 'ثبت کن'))) return;
        await guard(btn, async () => { const r = await api('POST', '/api/admin/salary', { jy: d.jy, jm: d.jm }); toast('حقوق ثبت شد (' + fa(r.rows) + ' ردیف).', 'ok'); await load(); });
      };
    }
    view.addEventListener('change', (e) => { if (e.target.dataset.f) load().catch((err) => toast(err.message, 'bad')); });
    await load();
  }

  /* ===================== مدیر: گزارش مالی ===================== */

  async function viewFinance(view) {
    view.innerHTML = '<div class="card"><div class="card-head"><h2>گزارش مالی (فقط رکوردهای تاییدشده)</h2></div><div class="row">' +
      periodFilters({ jy: S.today.jy, jm: '' }) +
      '<label class="field"><span>نوع هزینه</span><select data-f="kind">' + options([['general', 'عمومی'], ['project', 'اختصاصی پروژه'], ['salary', 'حقوق']], '', { blank: 'همه' }) + '</select></label></div></div><div data-out></div>';
    async function load() {
      const f = readFilters(view);
      const q = qs(f);
      const out = $('[data-out]', view);
      out.innerHTML = '<div class="boot">در حال بارگذاری...</div>';
      const [d, monthly] = await Promise.all([api('GET', '/api/admin/finance?' + q), f.jy && !f.jm ? api('GET', '/api/admin/monthly?jy=' + f.jy) : null]);
      out.innerHTML = '<div class="stats">' + stat('جمع درآمد', money(d.totals.income)) + stat('جمع هزینه' + (f.kind ? ' (فیلترشده)' : ''), money(d.totals.expense)) +
        stat('سود / زیان', signed(d.totals.profit)) + '</div>' +
        (monthly ? '<div class="card"><h3>به تفکیک ماه — ' + faDigits(f.jy) + '</h3>' + table(['ماه', 'درآمد قرارداد', 'درآمد اختصاصی', 'هزینه عمومی', 'هزینه پروژه', 'حقوق', 'سود/زیان', 'ساعت کارکرد'],
          monthly.filter((m) => m.income || m.expense || m.hours).map((m) => [m.month, money(m.incomeContract), money(m.incomeProject), money(m.expenseGeneral), money(m.expenseProject), money(m.expenseSalary), signed(m.profit), faHours(m.hours)]),
          { foot: ['جمع', ...['incomeContract', 'incomeProject', 'expenseGeneral', 'expenseProject', 'expenseSalary'].map((k) => money(monthly.reduce((s, m) => s + m[k], 0))), signed(monthly.reduce((s, m) => s + m.profit, 0)), faHours(monthly.reduce((s, m) => s + m.hours, 0))] }) + '</div>' : '') +
        '<div class="grid two"><div class="card"><h3>به تفکیک پروژه</h3>' + table(['پروژه', 'درآمد', 'هزینه', 'سود/زیان'],
          d.byProject.map((p) => [esc(p.title), money(p.income), money(p.expense), signed(p.profit)]),
          { foot: ['جمع', money(d.totals.income), money(d.totals.expense), signed(d.totals.profit)] }) + '</div>' +
        '<div class="card"><h3>هزینه‌ها به تفکیک دسته</h3>' + bars(d.byCategory.map((c) => ({ name: c.name, value: c.amount })), money) + '</div></div>' +
        '<div class="card"><div class="card-head"><h3>ریز هزینه‌ها</h3><span class="spacer"></span><button type="button" class="btn light sm" data-csv="/api/admin/export/finance.csv?' + qs({ jy: f.jy, jm: f.jm }) + '">دانلود اکسل همه رکوردها (CSV)</button></div>' +
        table(['تاریخ', 'نوع', 'دسته', 'پروژه', 'مبلغ', 'توضیح', 'ثبت‌کننده', ''], d.expenses.map((r) => [dateFa(r.date), esc(r.kind_label), esc(r.category), esc(r.project || '—'),
          '<span class="num">' + money(r.amount) + '</span>', esc(r.note), esc(r.created_by), r.kind === 'salary' ? '' : '<button class="btn light sm" data-del="expense/' + r.id + '">حذف</button>']), { tall: true }) + '</div>' +
        '<div class="card"><h3>ریز درآمدها</h3>' + table(['تاریخ', 'نوع', 'پروژه', 'مبلغ', 'توضیح', 'ثبت‌کننده', ''], d.incomes.map((r) => [dateFa(r.date), esc(r.kind_label), esc(r.project),
          '<span class="num">' + money(r.amount) + '</span>', esc(r.note), esc(r.created_by), '<button class="btn light sm" data-del="income/' + r.id + '">حذف</button>']), { tall: true }) + '</div>';
      paint(out);
    }
    view.addEventListener('change', (e) => { if (e.target.dataset.f) load().catch((err) => toast(err.message, 'bad')); });
    view.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-del]');
      if (!b) return;
      if (!(await confirmBox('حذف رکورد تاییدشده', 'این رکورد برای همیشه حذف شود؟ (در سوابق تغییرات ثبت می‌شود)', 'حذف'))) return;
      await guard(b, async () => { await api('DELETE', '/api/records/' + b.dataset.del); toast('حذف شد.', 'ok'); await load(); });
    });
    await load();
  }

  async function viewBudget(view) {
    const rows = await api('GET', '/api/admin/budget');
    const sum = (k) => rows.reduce((s, r) => s + r[k], 0);
    view.innerHTML = '<div class="card"><div class="card-head"><h2>بودجه و وضعیت مالی پروژه‌ها</h2></div>' +
      '<p class="hint">مبلغ قرارداد و بودجه اختصاصی را در صفحه‌ی هر پروژه («ویرایش») وارد کنید. «مانده بودجه» = بودجه اختصاصی − (هزینه اختصاصی + سهم حقوق). «مانده دریافت» = مبلغ قرارداد − درآمد دریافتی.</p>' +
      table(['پروژه', 'وضعیت', 'ساعت', 'مبلغ قرارداد', 'درآمد دریافتی', 'مانده دریافت', 'بودجه اختصاصی', 'هزینه اختصاصی', 'سهم حقوق', 'مانده بودجه', 'سود/زیان'],
        rows.map((r) => [esc(r.title), badge(r.status, PROJECT_STATUS[r.status]), faHours(r.hours), money(r.contract), money(r.income), signed(r.receivable),
          money(r.budget), money(r.projectExp), money(r.salaryExp), signed(r.remaining), signed(r.profit)]),
        { foot: ['جمع', '', faHours(sum('hours')), money(sum('contract')), money(sum('income')), signed(sum('receivable')), money(sum('budget')), money(sum('projectExp')), money(sum('salaryExp')), signed(sum('remaining')), signed(sum('profit'))], empty: 'هنوز پروژه‌ای ثبت نشده است.' }) + '</div>';
  }

  async function viewEntry(view) {
    view.innerHTML = '<div class="grid two"><div data-exp></div><div data-inc></div></div>';
    await Promise.all([expenseForm($('[data-exp]', view)), incomeForm($('[data-inc]', view))]);
  }

  /* ===================== پروژه‌ها ===================== */

  const helpers = { api, esc, guard, toast, toEn };

  async function viewProjects(view, q) {
    await getProjects(true);
    const f = q.s || 'active';
    const draw = () => {
      const list = S.projects.filter((p) => f === 'all' || (f === 'active' ? p.status === 'active' : p.status !== 'active'));
      view.innerHTML = conflictsHtml() + '<div class="card"><div class="card-head"><div class="seg2">' + [['active', 'فعال'], ['closed', 'تمام‌شده و متوقف'], ['all', 'همه']].map(([k, t]) => '<a href="#/projects?s=' + k + '" class="' + (f === k ? 'on' : '') + '">' + t + '</a>').join('') +
        '</div><span class="spacer"></span><a class="btn" href="#/new-project">+ پروژه جدید</a></div>' + (S.workErr && !S.work ? workNote() : '') +
        (list.length ? list.map(projectCard).join('') : '<p class="muted">پروژه‌ای در این بخش نیست.</p>') + '</div>';
    };
    draw();
    if (S.v2 && !S.work) { try { await ensureWork(); } catch (_) { /* در صفحه نشان داده می‌شود */ } draw(); }
  }

  const dateField = (name, label, value, required) => '<label class="field"><span>' + esc(label) + '</span><input name="' + name + '" class="ltr" inputmode="numeric" placeholder="1405/06/20"' + (required ? ' required' : '') + ' value="' + esc(value || '') + '"></label>';
  const textField = (name, label, value, ph) => '<label class="field"><span>' + esc(label) + '</span><input name="' + name + '" value="' + esc(value || '') + '" placeholder="' + esc(ph || '') + '"></label>';
  const areaField = (name, label, ph, rows) => '<label class="field"><span>' + esc(label) + '</span><textarea name="' + name + '" rows="' + (rows || 3) + '" placeholder="' + esc(ph || '') + '"></textarea></label>';
  const moneyFields = (p) => '<div class="row">' + dateField('start_date', 'تاریخ شروع', p ? p.start_date : J.key(S.today.jy, S.today.jm, S.today.jd), true) + dateField('end_date', 'تاریخ پایان', p ? p.end_date : '') + '</div>' +
    '<div class="row">' + moneyField('contract_amount', 'مبلغ کل قرارداد (تومان)', p && p.contract) + moneyField('budget_amount', 'بودجه‌ی اجرایی کل (تومان)', p && p.budget) + '</div>' +
    '<div class="row"><label class="field"><span>تعداد اقساط</span><input name="installments" class="ltr" inputmode="numeric" maxlength="3" value="' + esc(p && p.installments ? p.installments : '') + '"></label>' +
    '<label class="field"><span>شرایط پرداخت</span><input name="payment_terms" maxlength="500" placeholder="مثلاً: سه قسط، پنجم هر ماه" value="' + esc(p ? p.payment_terms : '') + '"></label></div>';
  const readMoney = (form) => ({ start_date: toEn(form.start_date.value), end_date: toEn(form.end_date.value), contract_amount: parseMoney(form.contract_amount.value) || 0,
    budget_amount: parseMoney(form.budget_amount.value) || 0, installments: parseMoney(form.installments.value) || 0, payment_terms: form.payment_terms.value });

  const SERVICES = [
    ['سایت', ['طراحی سایت (UI/UX و موبایل)', 'فروشگاه اینترنتی', 'بهینه‌سازی سرعت سایت', 'پشتیبانی و نگهداری سایت']],
    ['سئو', ['سئوی داخلی و فنی', 'سئوی خارجی (لینک‌سازی)']],
    ['محتوا و شبکه‌های اجتماعی', ['محتوای سایت (صفحات و مقاله)', 'محتوای اینستاگرام (تقویم، کپشن، ریلز)', 'ایده و سناریوی تبلیغاتی', 'مدیریت پیج', 'عکاسی', 'فیلمبرداری و تدوین']],
    ['برند', ['هویت بصری و لوگو']],
    ['تبلیغات و فروش', ['تبلیغات اینستاگرام', 'تبلیغات گوگل', 'ایده و اجرای کمپین', 'استراتژی مارکتینگ و KPI', 'دیوار / مارکت‌پلیس / نقشه‌ها', 'CRM و گزارش فروش']],
    ['بسته', ['فول مارکتینگ (بسته‌ی یکپارچه)']]
  ];
  const RATES = [['seo', 'سئو'], ['wordpress', 'وردپرس'], ['content', 'محتوا'], ['strategy', 'استراتژی'], ['planner', 'طرح و برنامه'], ['human', 'کار انسانی']];
  const briefFields = () => '<h3>برای ایجنت مدیر</h3><p class="hint">هرچه دقیق‌تر بنویسید، مدیر کمتر سؤال می‌پرسد. رمز و اطلاعات ورود ننویسید.</p>' +
    '<div class="field"><span class="flabel">خدمات این پروژه *</span><div class="svc">' + SERVICES.map(([g, l]) => '<div><b class="small">' + g + '</b>' + l.map((x) => '<label class="check"><input type="checkbox" name="svc" value="' + esc(x) + '"> ' + esc(x) + '</label>').join('') + '</div>').join('') + '</div></div>' +
    areaField('outputs', 'خروجی‌های مورد انتظار، با تعداد *', 'سایت ۸ صفحه‌ای\n۴ مقاله در ماه\n۱۲ پست و ۸ ریلز در ماه', 4) + areaField('goals', 'اهداف (قابل اندازه‌گیری) *', '۳۰ سرنخ فروش در ماه تا ۳ ماه دیگر') +
    '<div class="row"><label class="field"><span>نوع قرارداد</span><select name="ctype"><option value="">یک‌باره</option><option value="m">ماهانه</option></select></label><label class="field hidden" data-months><span>چند ماه</span><input name="months" class="ltr" inputmode="numeric" value="3"></label>' +
    '<label class="field"><span>اولویت</span><select name="priority"><option>عادی</option><option>فوری</option><option>کم</option></select></label></div>' +
    '<div class="row">' + textField('field', 'حوزه‌ی کسب‌وکار و شهر') + textField('audience', 'مخاطب هدف') + '</div><div class="row">' + textField('site', 'آدرس سایت') + textField('instagram', 'اینستاگرام') + '</div>' +
    '<details class="box"><summary>نرخ نفرساعت هر نقش (برای محاسبه‌ی هزینه)</summary><p class="hint">آخرین نرخ‌هایی که ثبت کرده‌اید خودکار پر می‌شود. اگر خالی بماند، ایجنت برنامه‌ریزی آن را از شما می‌پرسد.</p><div class="row">' + RATES.map(([k, t]) => moneyField('rate_' + k, t, (S.cfg.rates || {})[k])).join('') + '</div></details>' +
    '<details class="box"><summary>توضیحات بیشتر (اختیاری)</summary><div class="form">' + textField('rivals', 'رقبا') + areaField('current', 'وضعیت فعلی (اگر پروژه در جریان است)') + areaField('notes', 'توضیحات دیگر') + '</div></details>';
  function readBrief(form) {
    const services = $$('[name=svc]:checked', form).map((x) => x.value);
    if (!services.length) throw new Error('حداقل یک خدمت را انتخاب کنید.');
    if (!form.outputs.value.trim()) throw new Error('خروجی‌های مورد انتظار را بنویسید.');
    if (!form.goals.value.trim()) throw new Error('اهداف پروژه را بنویسید.');
    const rates = {}; RATES.forEach(([k]) => { rates[k] = parseMoney(form['rate_' + k].value) || 0; });
    const o = { services, rates, monthly: form.ctype.value === 'm', months: parseMoney(form.months.value) || 1, priority: form.priority.value };
    ['outputs', 'goals', 'field', 'audience', 'site', 'instagram', 'rivals', 'current', 'notes'].forEach((k) => { o[k] = form[k].value; });
    return o;
  }

  // یک فرم برای تعریف پروژه؛ با ?connect=ID همان پروژه‌ی موجود به ایجنت‌ها وصل می‌شود
  async function viewNewProject(view, q) {
    const [clients] = await Promise.all([api('GET', '/api/admin/clients'), getProjects()]);
    const ex = q.connect ? findProject(q.connect) : null;
    setTitle(ex ? 'وصل کردن «' + ex.title + '» به ایجنت‌ها' : 'تعریف پروژه');
    const can = S.v2 && S.github;
    const services = !ex && S.v4 ? await api('GET', '/api/admin/contract-services') : null;
    view.innerHTML = '<form class="card form narrow" autocomplete="off">' + (ex ? (ex.end_date ? '' : '<div class="row">' + dateField('end_date', 'تاریخ پایان پروژه *', '', true) + '</div>') + '<div class="form" data-brief>' + briefFields() + '</div>' :
      '<label class="field"><span>نام پروژه *</span><input name="title" required maxlength="150" placeholder="مثلاً: کلینیک نوین"></label>' +
      '<div class="row"><label class="field"><span>کارفرما</span><select name="client_id">' + options(clients.map((c) => [c.id, c.name]), '', { blank: '+ کارفرمای جدید' }) + '</select></label>' +
      '<label class="field" data-newc><span>نام کارفرما</span><input name="client_name" maxlength="120"></label><label class="field" data-newc><span>شماره تماس</span><input name="client_phone" class="ltr" maxlength="40"></label></div>' + moneyFields(null) + (services ? window.Contract.fields(window.Contract.blank(), services, helpers) : '') +
      '<label class="switch"><input type="checkbox" name="connect"' + (can ? '' : ' disabled') + '><span><b>این پروژه را به ایجنت‌ها وصل کن</b><small>' +
      (can ? 'مشخصات خودکار برای ایجنت مدیر می‌رود و برنامه‌ریزی شروع می‌شود. بعداً هم می‌توانید وصل کنید.' : S.v2 ? 'اول توکن گیت‌هاب باید در «تنظیمات» ثبت شود.' : 'بعد از به‌روز شدن سرور فعال می‌شود.') + '</small></span></label><div class="form hidden" data-brief></div>') +
      '<div class="actions"><button class="btn" type="submit">' + (ex ? 'وصل کن و بفرست' : 'ثبت پروژه') + '</button><a class="btn light" href="' + (ex ? '#/project/' + ex.id : '#/projects') + '">انصراف</a></div></form>';
    const form = $('form', view), box = $('[data-brief]', form);
    const bind = () => { bindMoneyInputs(form); if (form.ctype) form.ctype.onchange = () => $('[data-months]', form).classList.toggle('hidden', form.ctype.value !== 'm'); };
    bind();
    const readContract = services ? window.Contract.bind(form, window.Contract.blank(), helpers) : null;
    if (!ex) {
      form.client_id.onchange = () => $$('[data-newc]', form).forEach((x) => x.classList.toggle('hidden', !!form.client_id.value));
      form.connect.onchange = () => {
        if (form.connect.checked && !box.innerHTML) { box.innerHTML = briefFields(); if (form.ctype) form.ctype.onchange = () => $('[data-months]', form).classList.toggle('hidden', form.ctype.value !== 'm'); bindMoneyInputs(box); }
        box.classList.toggle('hidden', !form.connect.checked);
        $('button[type=submit]', form).textContent = form.connect.checked ? 'ثبت پروژه و ارسال به ایجنت مدیر' : 'ثبت پروژه';
      };
    }
    form.onsubmit = (e) => {
      e.preventDefault();
      guard($('button[type=submit]', form), async () => {
        let id, warning = '';
        if (ex) {
          const brief = readBrief(form);
          if (form.end_date) await api('PUT', '/api/admin/projects/' + ex.id, { end_date: toEn(form.end_date.value) });
          await api('POST', '/api/admin/projects/' + ex.id + '/connect', { brief });
          id = ex.id;
        } else {
          const on = form.connect.checked;
          if (on && !form.end_date.value.trim()) throw new Error('برای وصل کردن به ایجنت‌ها، تاریخ پایان لازم است.');
          const r = await api('POST', '/api/admin/projects', Object.assign(readMoney(form), { title: form.title.value, client_id: form.client_id.value || null, client_name: form.client_id.value ? '' : form.client_name.value,
            client_phone: form.client_phone.value, connect_agents: on, brief: on ? readBrief(form) : undefined }));
          id = r.id; warning = r.warning || '';
          if (readContract) {
            try { await api('PUT', '/api/admin/projects/' + id + '/contract', readContract()); }
            catch (e) { warning = 'پروژه ثبت شد، ولی مشخصات قرارداد ذخیره نشد: ' + e.message; }
          }
        }
        toast(warning || (ex || (form.connect && form.connect.checked) ? 'ثبت شد و برای ایجنت مدیر رفت ✓' : 'پروژه ثبت شد ✓'), warning ? 'bad' : 'ok');
        S.projects = null; S.work = null;
        location.hash = '#/project/' + id + (ex ? '' : '?new=1');
      });
    };
  }

  async function editProject(p) {
    const [clients, ct] = await Promise.all([api('GET', '/api/admin/clients'), S.v4 ? api('GET', '/api/admin/projects/' + p.id + '/contract') : null]);
    let readContract = null;
    const form = modal('ویرایش «' + p.title + '»', '<label class="field"><span>نام پروژه</span><input name="title" required maxlength="150" value="' + esc(p.title) + '"></label>' +
      '<div class="row"><label class="field"><span>وضعیت</span><select name="status">' + options(Object.entries(PROJECT_STATUS), p.status) + '</select></label><label class="field"><span>کارفرما</span><select name="client_id">' + options(clients.map((c) => [c.id, c.name]), p.client_id, { blank: '— بدون کارفرما —' }) + '</select></label></div>' + moneyFields(p) + (ct ? window.Contract.fields(ct.data, ct.services, helpers) : '') +
      (p.agents_issue ? '<label class="check"><input type="checkbox" name="notify" checked> تغییرات را به ایجنت مدیر هم خبر بده تا برنامه هماهنگ بماند</label>' : ''), {
      wide: true, onSubmit: async (f) => {
        const r = await api('PUT', '/api/admin/projects/' + p.id, Object.assign(readMoney(f), { title: f.title.value, status: f.status.value, client_id: f.client_id.value || null, notify_agents: !!(f.notify && f.notify.checked) }));
        S.projects = null;
        if (readContract) await api('PUT', '/api/admin/projects/' + p.id + '/contract', readContract());
        toast(r.warning || 'ذخیره شد.', r.warning ? 'bad' : 'ok'); route();
      }
    });
    if (ct) readContract = window.Contract.bind(form, ct.data, helpers);
    return form;
  }

  /* ===================== صفحه‌ی یک پروژه ===================== */

  async function viewProject(view, q, id) {
    await getProjects();
    let p = findProject(id);
    if (!p) { await getProjects(true); p = findProject(id); }
    if (!p && S.v2) { await ensureWork(); p = findProject(id); }
    if (!p) throw new Error('پروژه پیدا نشد.');
    setTitle(p.title);
    const c = connState(p);
    if (c !== 'off' && S.v2 && !S.work) { try { await ensureWork(); p = findProject(p.id) || p; } catch (_) { /* در صفحه نشان داده می‌شود */ } }
    const work = c !== 'off' && S.work, st = work && p.agents_slug ? W.stats(p.agents_slug) : null;
    const tabs = (work ? [['status', 'وضعیت'], ['outputs', 'خروجی‌ها'], ['tasks', 'کارها'], ['plan', 'برنامه'], ['brief', 'مشخصات'], ['chat', 'گفتگو با مدیر']] : []).concat([['money', 'مالی و کارکرد'], ['client', 'کارفرما'], ['contract', 'قرارداد']]);
    const tab = tabs.some(([k]) => k === q.tab) ? q.tab : tabs[0][0];
    const kpi = (l, v) => '<div class="stat"><div class="label">' + l + '</div><div class="value">' + v + '</div></div>';
    view.innerHTML = '<div class="card-head"><span class="muted small">' + esc(p.code) + (p.client ? ' · ' + esc(p.client) : '') + ' · ' + faDigits(p.start_date || '') + (p.end_date ? ' تا ' + faDigits(p.end_date) : '') + '</span>' + (p.status !== 'active' ? badge(p.status, PROJECT_STATUS[p.status]) : '') +
      '<span class="spacer"></span><a class="btn sm" href="#/project/' + p.id + '?tab=contract">📄 متن قرارداد</a>' + (work && p.agents_slug ? '<a class="btn light sm" href="#/request?project=' + encodeURIComponent(p.agents_slug) + '">درخواست از مدیر</a>' : '') + '<button class="btn light sm" data-edit>ویرایش</button></div>' +
      (q.new && tab !== 'contract' ? '<div class="card connect"><div><b>پروژه ثبت شد</b><div class="small muted">اگر مشخصات قرارداد کامل باشد، فایل آن آماده‌ی دریافت است.</div></div><a class="btn" href="#/project/' + p.id + '?tab=contract">📄 متن قرارداد</a></div>' : '') +
      (c === 'off' ? '<div class="card connect"><div><b>این پروژه به ایجنت‌ها وصل نیست</b><div class="small muted">با وصل کردن، مشخصات برای ایجنت مدیر می‌رود و برنامه، خروجی‌ها و گفتگو همین‌جا باز می‌شود.</div></div><a class="btn" href="#/new-project?connect=' + p.id + '">وصل کردن به ایجنت‌ها</a></div>' : S.workErr && !S.work ? workNote() : '') +
      '<div class="stats">' + (st ? kpi('پیشرفت', faDigits(st.pct) + '٪') + kpi('منتظر تأیید شما', fa(st.awaiting)) + kpi('عقب‌افتاده', st.overdue ? '<span class="neg">' + fa(st.overdue) + ' کار</span>' : '۰') : '') +
      kpi('مانده بودجه', p.budget ? signed(p.remaining) : '<span class="small muted">ثبت نشده</span>') + kpi('سود / زیان', signed(p.profit)) + '</div>' +
      '<div class="card"><div class="seg2 mb6">' + tabs.map(([k, t]) => '<a href="#/project/' + p.id + '?tab=' + k + '" class="' + (k === tab ? 'on' : '') + '">' + t + '</a>').join('') + '</div><div id="ptab"><div class="boot">در حال بارگذاری...</div></div></div>';
    $('[data-edit]', view).onclick = (e) => guard(e.currentTarget, () => editProject(p));
    const P = $('#ptab', view);
    if (tab === 'money') {
      const d = await api('GET', '/api/admin/worklogs?project_id=' + p.id);
      P.innerHTML = '<div class="kv"><span>مبلغ قرارداد</span><b class="num">' + money(p.contract) + '</b><span>دریافت‌شده</span><b class="num">' + money(p.income) + '</b><span>مانده دریافت</span><b class="num">' + money(p.receivable) + '</b><span>بودجه‌ی اجرایی</span><b class="num">' + (p.budget ? money(p.budget) : 'ثبت نشده') + '</b><span>هزینه‌ی مستقیم</span><b class="num">' + money(p.projectExp) + '</b><span>سهم حقوق کارکنان</span><b class="num">' + money(p.salaryExp) + '</b>' +
        (p.payment_terms ? '<span>شرایط پرداخت</span><b>' + esc(p.payment_terms) + '</b>' : '') + '</div><div class="actions mt1"><a class="btn light sm" href="#/entry">ثبت هزینه یا درآمد</a></div>' +
        '<h3 class="mt1">ساعت کارکرد کارکنان: ' + faHours(d.total) + '</h3>' + bars(d.byUser.map((x) => ({ name: x.name, value: x.hours })), (v) => faHours(v) + ' ساعت');
      paint(P);
    } else if (tab === 'client') await clientTab(P, p);
    else if (tab === 'contract') {
      if (!S.v4) P.innerHTML = '<div class="status-line warn">برای متن قرارداد، کد جدید سرور (Code.gs) باید در Apps Script قرار بگیرد.</div>';
      else await window.Contract.tab(P, p.id, helpers, () => editProject(p));
    }
    else { P.className = 'wk'; await W.projectTab(P, tab, p.agents_slug, p.agents_issue); }
  }

  async function clientTab(P, p) {
    const list = await api('GET', '/api/admin/clients');
    const c = list.find((x) => x.id === p.client_id) || list.find((x) => p.agents_slug && x.agents_slug === p.agents_slug);
    if (!c) { P.innerHTML = '<p>برای این پروژه کارفرمایی ثبت نشده است.</p><button class="btn sm" data-e>انتخاب کارفرما</button> <a class="btn light sm" href="#/clients">کارفرمای جدید</a>'; $('[data-e]', P).onclick = (e) => guard(e.currentTarget, () => editProject(p)); return; }
    P.innerHTML = '<p><b>' + esc(c.name) + '</b>' + (c.phone ? ' · <span class="num">' + esc(c.phone) + '</span>' : '') + ' ' + (c.connected ? badge('approved', 'به تلگرام وصل است') : badge('pending', 'هنوز به تلگرام وصل نشده')) + '</p>' +
      (c.connected ? '<button class="btn" data-r>ارسال گزارش به کارفرما</button>' : '<p>این کد را به کارفرما بدهید تا در ربات <b class="ltr">@tarahweb_agency_bot</b> بفرستد:</p><p class="code-box">' + esc(c.link_code) + '</p>');
    const b = $('[data-r]', P); if (b) b.onclick = () => guard(b, () => reportModal(c, p.id));
  }
  async function reportModal(c, pid) {
    const pv = await api('GET', '/api/admin/clients/' + c.id + '/preview' + (pid ? '?project_id=' + pid : ''));
    modal('ارسال گزارش به ' + c.name, '<p class="small muted">متن از وضعیت پروژه ساخته شده؛ ویرایش کنید و بفرستید.</p><label class="field"><span>متن گزارش</span><textarea name="msg" rows="12">' + esc(pv.message) + '</textarea></label>',
      { wide: true, submitText: 'ارسال به تلگرام کارفرما', onSubmit: async (f) => { await api('POST', '/api/admin/clients/' + c.id + '/report', { message: f.msg.value }); toast('گزارش ارسال شد ✓', 'ok'); } });
  }

  /* ===================== مدیر: کاربران ===================== */

  async function viewUsers(view) {
    const rows = await api('GET', '/api/admin/users');
    view.innerHTML = '<div class="card"><div class="card-head"><h2>کاربران</h2><span class="spacer"></span><button class="btn" data-add>+ کاربر جدید</button></div>' +
      table(['نام', 'نام کاربری', 'نقش', 'حقوق ماهانه', 'ساعت این ماه', 'وضعیت', ''],
        rows.map((u) => { const lock = S.me.role !== 'admin' && (u.role === 'admin' || u.role === 'manager'); return [esc(u.full_name) + (u.must_change_password ? ' <span class="small muted">(هنوز رمز را عوض نکرده)</span>' : ''), '<span class="num">' + esc(u.username) + '</span>',
          esc(ROLE[u.role]), money(u.monthly_salary), u.role !== 'admin' ? faHours(u.month_hours) : '—', u.active ? badge('active', 'فعال') : badge('inactive', 'غیرفعال'),
          lock ? '<span class="small muted">فقط صاحب شرکت</span>' : '<div class="actions"><button class="btn light sm" data-edit="' + u.id + '">ویرایش</button><button class="btn light sm" data-pass="' + u.id + '">رمز جدید</button></div>']; })) +
      '<p class="hint">کاربران حذف نمی‌شوند تا سوابقشان بماند؛ برای پایان همکاری، کاربر را غیرفعال کنید. کاربر غیرفعال دیگر نمی‌تواند وارد شود.</p></div>';
    const roleSel = (v) => '<label class="field"><span>نقش</span><select name="role">' + options([['employee', 'کارشناس — ثبت کارکرد و کارهای خودش'], ['accountant', 'حسابدار — ثبت هزینه، درآمد و کارکرد خودش']].concat(S.me.role === 'admin' ? [['manager', 'مدیر پیگیری — همه‌ی کارهای شرکت، بدون بک‌اند و دیتابیس'], ['admin', 'صاحب شرکت — دسترسی کامل']] : []), v || 'employee') + '</select></label>';
    $('[data-add]', view).onclick = () => modal('کاربر جدید',
      '<label class="field"><span>نام و نام خانوادگی</span><input name="full_name" required maxlength="100"></label>' +
      '<label class="field"><span>نام کاربری (انگلیسی، برای ورود)</span><input name="username" class="ltr" required pattern="[A-Za-z0-9._\\-]{3,32}" placeholder="ali.rezaei"></label>' +
      roleSel() + '<label class="field"><span>رمز اولیه (حداقل ۸ کاراکتر)</span><input name="password" class="ltr" required minlength="8" value="' + randomPassword() + '"></label>' +
      moneyField('monthly_salary', 'حقوق ماهانه (تومان) — برای محاسبه هزینه حقوق') +
      '<p class="hint">نام کاربری و رمز اولیه را به شخص بدهید. در اولین ورود، سیستم از او می‌خواهد رمز را عوض کند.</p>', {
      onSubmit: async (form) => {
        await api('POST', '/api/admin/users', { full_name: form.full_name.value, username: toEn(form.username.value), role: form.role.value, password: form.password.value, monthly_salary: parseMoney(form.monthly_salary.value) || 0 });
        toast('کاربر ساخته شد. نام کاربری: ' + form.username.value + ' — رمز اولیه: ' + form.password.value, 'ok');
        await viewUsers(view);
      }
    });
    view.onclick = (e) => {
      const ed = e.target.closest('[data-edit]'), pw = e.target.closest('[data-pass]');
      if (ed) {
        const u = rows.find((x) => String(x.id) === ed.dataset.edit);
        modal('ویرایش ' + u.full_name, '<label class="field"><span>نام و نام خانوادگی</span><input name="full_name" required maxlength="100" value="' + esc(u.full_name) + '"></label>' +
          roleSel(u.role) + moneyField('monthly_salary', 'حقوق ماهانه (تومان)', u.monthly_salary) +
          '<label class="checkbox"><input type="checkbox" name="active"' + (u.active ? ' checked' : '') + '> حساب فعال است</label>', {
          onSubmit: async (form) => {
            await api('PUT', '/api/admin/users/' + u.id, { full_name: form.full_name.value, role: form.role.value, monthly_salary: parseMoney(form.monthly_salary.value) || 0, active: form.active.checked });
            toast('ذخیره شد.', 'ok'); await viewUsers(view);
          }
        });
      } else if (pw) {
        const u = rows.find((x) => String(x.id) === pw.dataset.pass);
        modal('رمز جدید برای ' + u.full_name, '<label class="field"><span>رمز جدید (حداقل ۸ کاراکتر)</span><input name="password" class="ltr" required minlength="8" value="' + randomPassword() + '"></label>' +
          '<p class="hint">کاربر از همه دستگاه‌ها خارج می‌شود و در ورود بعدی باید رمز را عوض کند.</p>', {
          onSubmit: async (form) => { await api('POST', '/api/admin/users/' + u.id + '/password', { password: form.password.value }); toast('رمز جدید: ' + form.password.value, 'ok'); }
        });
      }
    };
  }
  function randomPassword() {
    const chars = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const a = new Uint32Array(10);
    crypto.getRandomValues(a);
    return Array.from(a, (n) => chars[n % chars.length]).join('');
  }

  /* ===================== مدیر: تنظیمات ===================== */

  async function viewSettings(view) {
    const [cats, audit] = await Promise.all([api('GET', '/api/admin/categories'), api('GET', '/api/admin/audit?limit=200')]);
    view.innerHTML = '<div class="grid two"><div class="card"><div class="card-head"><h2>دسته‌های هزینه</h2><span class="spacer"></span><button class="btn sm" data-add>+ دسته جدید</button></div>' +
      table(['نوع', 'نام دسته', 'وضعیت', ''], cats.map((c) => [esc(EXP_KINDS[c.kind]), esc(c.name), c.active ? badge('active', 'فعال') : badge('inactive', 'غیرفعال'),
        '<button class="btn light sm" data-toggle="' + c.id + '" data-active="' + (c.active ? 1 : 0) + '">' + (c.active ? 'غیرفعال کن' : 'فعال کن') + '</button>']), { tall: true }) + '</div>' +
      (S.me.role !== 'admin' ? '</div>' : '<div>' + (S.v4 ? '<div class="card" data-company></div>' : '') + '<div class="card"><h2>پشتیبان‌گیری</h2><p>همه داده‌ها در یک فایل گوگل‌شیت در Google Drive شما ذخیره می‌شود. سیستم هر شب ساعت ۳ یک کپی کامل در پوشه «HR Panel — پشتیبان‌ها» می‌گذارد (۱۴ نسخه آخر).</p>' +
      '<div class="actions"><button type="button" class="btn" data-backup>همین حالا پشتیبان بگیر</button></div><div data-backup-out></div></div>' +
      (S.v2 ? '<div class="card"><h2>اتصال به گیت‌هاب</h2><p>' + (S.github ? badge('approved', 'توکن ثبت شده') : badge('rejected', 'توکن ثبت نشده')) + ' این توکن کار ایجنت‌ها را به سامانه وصل می‌کند. فقط روی سرور می‌ماند و بعد از ثبت دیگر نمایش داده نمی‌شود.</p>' +
        '<form class="form" data-gh><label class="field"><span>توکن جدید (با github_pat_ شروع می‌شود)</span><input name="token" type="password" class="ltr" autocomplete="off" required></label><button class="btn" type="submit">ثبت توکن</button></form></div>' : '') + '</div></div>') +
      '<div class="card"><h2>سوابق تغییرات</h2>' + table(['زمان', 'کاربر', 'عملیات', 'جزئیات'], audit.map((a) => [dateFa(a.at), esc(a.user), esc(a.action), esc(a.details)]), { tall: true }) + '</div>';
    $('[data-add]', view).onclick = () => modal('دسته هزینه جدید', '<label class="field"><span>نوع</span><select name="kind">' + options(Object.entries(EXP_KINDS), 'general') + '</select></label>' +
      '<label class="field"><span>نام دسته</span><input name="name" required maxlength="80"></label>', {
      onSubmit: async (form) => { await api('POST', '/api/admin/categories', { kind: form.kind.value, name: form.name.value }); toast('اضافه شد.', 'ok'); await viewSettings(view); }
    });
    const co = $('[data-company]', view);
    if (co) await window.Contract.companyCard(co, helpers);
    const gf = $('[data-gh]', view);
    if (gf) gf.onsubmit = (e) => { e.preventDefault(); guard($('button', gf), async () => {
      await api('POST', '/api/system/github-token', { token: gf.token.value });
      S.github = true; S.work = null; S.workErr = ''; toast('توکن ثبت شد ✓', 'ok'); await viewSettings(view);
    }); };
    if ($('[data-backup]', view)) $('[data-backup]', view).onclick = (e) => guard(e.currentTarget, async () => {
      const r = await api('POST', '/api/admin/backup', {});
      $('[data-backup-out]', view).innerHTML = '<div class="status-line ok">پشتیبان «' + esc(r.name) + '» ساخته شد.</div>' +
        '<div class="actions"><a class="btn light sm" target="_blank" rel="noopener" href="' + esc(r.folder) + '">پوشه پشتیبان‌ها</a>' +
        '<a class="btn light sm" target="_blank" rel="noopener" href="' + esc(r.db) + '">فایل اصلی داده‌ها</a></div>' +
        '<p class="hint">این لینک‌ها فقط با حساب گوگل خودتان باز می‌شوند. فایل اصلی را دستی ویرایش نکنید.</p>';
    });
    view.onclick = async (e) => {
      const b = e.target.closest('[data-toggle]');
      if (!b) return;
      await guard(b, async () => { await api('PUT', '/api/admin/categories/' + b.dataset.toggle, { active: b.dataset.active !== '1' }); await viewSettings(view); });
    };
  }

  /* ===================== نقشه صفحه‌ها ===================== */

  /* ===================== امور محوله ===================== */

  const ASSIGN_URGENCY = { high: 'فوری', medium: 'عادی', low: 'کم' };
  const ASSIGN_STATUS = { new: 'جدید', seen: 'دیده شد', in_progress: 'در حال انجام', done: 'انجام شد', cancelled: 'لغو شد' };
  const urgCls = (u) => u === 'high' ? 'bad' : u === 'low' ? 'neutral' : 'warn';
  const statusCls = (s) => s === 'done' ? 'ok' : s === 'in_progress' ? 'info' : s === 'new' ? 'warn' : 'neutral';

  const readB64 = (file) => new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1] || ''); fr.onerror = () => rej(new Error('خواندن فایل ناموفق بود.')); fr.readAsDataURL(file); });
  async function uploadAssignFiles(id, files) {
    let last;
    for (const f of files) {
      if (f.size > 10 * 1024 * 1024) throw new Error('فایل «' + f.name + '» بزرگ‌تر از ۱۰ مگابایت است.');
      const content = await readB64(f);
      last = await api('POST', '/api/assignments/' + id + '/file', { name: f.name, content, mime: f.type || 'application/octet-stream' });
    }
    return last;
  }
  const filesLinks = (arr) => (arr && arr.length) ? '<div class="assign-files">📎 ' + arr.map((f) => '<a href="' + esc(f.url) + '" target="_blank" rel="noopener">' + esc(f.name) + '</a>').join(' · ') + '</div>' : '';

  async function viewAssignments(view) {
    if (isMgmt()) return viewAssignmentsAdmin(view);
    return viewAssignmentsWorker(view);
  }

  async function viewAssignmentsWorker(view) {
    const list = await api('GET', '/api/assignments');
    const open = list.filter((a) => a.status !== 'done');
    const done = list.filter((a) => a.status === 'done');
    const card = (a) => {
      const overdue = a.due_date && a.status !== 'done' && a.due_date < J.key(S.today.jy, S.today.jm, S.today.jd);
      return '<div class="assign-card ' + urgCls(a.urgency) + '">' +
        '<div class="assign-top">' + badge(urgCls(a.urgency), ASSIGN_URGENCY[a.urgency]) + badge(statusCls(a.status), ASSIGN_STATUS[a.status]) +
        (a.due_date ? badge(overdue ? 'bad' : 'neutral', 'مهلت: ' + faDigits(a.due_date) + (overdue ? ' (گذشته)' : '')) : '') +
        '<span class="spacer"></span><span class="small muted">از: ' + esc(a.created_by) + '</span></div>' +
        '<div class="assign-title">' + esc(a.title) + '</div>' +
        (a.description ? '<div class="assign-desc">' + esc(a.description).replace(/\n/g, '<br>') + '</div>' : '') +
        (a.source ? '<div class="small muted">مرجع: ' + esc(a.source) + '</div>' : '') +
        filesLinks(a.files) +
        (a.status === 'done' ? '<div class="small ok">انجام شد' + (a.done_at ? ' — ' + faDigits(a.done_at) : '') + (a.done_note ? ' | ' + esc(a.done_note) : '') + '</div>' +
            '<div class="actions"><button class="btn light sm" data-attach="' + a.id + '">📎 پیوست فایل</button></div>' :
          '<div class="actions">' +
          (a.status === 'new' || a.status === 'seen' ? '<button class="btn light sm" data-start="' + a.id + '">شروع کردم</button>' : '') +
          '<button class="btn light sm" data-attach="' + a.id + '">📎 پیوست فایل</button>' +
          '<button class="btn sm" data-done="' + a.id + '">✔ انجام شد</button></div>') +
        '</div>';
    };
    view.innerHTML = '<div class="card"><div class="card-head"><h2>امور محوله</h2><span class="spacer"></span>' +
      '<span class="badge neutral">' + fa(open.length) + ' کار باز</span></div>' +
      '<div class="muted small mb6">کارهایی که مدیر به شما سپرده است. وقتی کاری را شروع یا تمام کردید، وضعیتش را همین‌جا ثبت کنید.</div>' +
      (open.length ? open.map(card).join('') : '<div class="status-line ok">الان کار بازی ندارید 👌</div>') +
      (done.length ? '<h3 class="mt1">انجام‌شده‌ها</h3>' + done.map(card).join('') : '') + '</div>';

    // «دیده شد» را خودکار برای کارهای جدید ثبت کن
    const unseen = open.filter((a) => a.status === 'new').map((a) => a.id);
    if (unseen.length) { Promise.all(unseen.map((id) => api('POST', '/api/assignments/' + id + '/status', { status: 'seen' }).catch(() => 0))).then(refreshAssignmentsBadge); }

    view.onclick = async (e) => {
      const st = e.target.closest('[data-start]');
      if (st) return guard(st, async () => { await api('POST', '/api/assignments/' + st.dataset.start + '/status', { status: 'in_progress' }); await viewAssignmentsWorker(view); refreshAssignmentsBadge(); });
      const at = e.target.closest('[data-attach]');
      if (at) {
        modal('پیوست فایل برای مدیر', '<label>فایل‌ها (حداکثر ۱۰ مگابایت هر کدام)<input type="file" name="files" multiple></label>',
          { submitText: 'ارسال فایل', onSubmit: async (form) => {
            const files = Array.from($('[name=files]', form).files || []);
            if (!files.length) throw new Error('فایلی انتخاب نشده.');
            toast('در حال آپلود...'); await uploadAssignFiles(at.dataset.attach, files); toast('فایل ارسال شد', 'ok'); await viewAssignmentsWorker(view);
          } });
      }
      const dn = e.target.closest('[data-done]');
      if (dn) {
        modal('ثبت انجام کار', '<label>توضیح (اختیاری)<textarea name="note" rows="3" placeholder="چه کاری انجام شد؟"></textarea></label>' +
          '<label>پیوست فایل (اختیاری)<input type="file" name="files" multiple></label>',
          { submitText: 'ثبت انجام', onSubmit: async (form) => {
            const files = Array.from($('[name=files]', form).files || []);
            if (files.length) { toast('در حال آپلود فایل...'); await uploadAssignFiles(dn.dataset.done, files); }
            await api('POST', '/api/assignments/' + dn.dataset.done + '/status', { status: 'done', note: $('[name=note]', form).value });
            toast('ثبت شد', 'ok'); await viewAssignmentsWorker(view); refreshAssignmentsBadge();
          } });
      }
    };
  }

  async function viewAssignmentsAdmin(view) {
    const [list, users] = await Promise.all([api('GET', '/api/admin/assignments'), api('GET', '/api/admin/users')]);
    const workers = users.filter((u) => u.active && (u.role === 'employee' || u.role === 'accountant'));
    const open = list.filter((a) => a.status !== 'done' && a.status !== 'cancelled');
    const rows = (arr) => arr.map((a) => [
      badge(urgCls(a.urgency), ASSIGN_URGENCY[a.urgency]),
      esc(a.assignee), '<b>' + esc(a.title) + '</b>' + (a.description ? '<div class="small muted">' + esc(a.description).slice(0, 120) + '</div>' : ''),
      a.due_date ? dateFa(a.due_date) : '—', badge(statusCls(a.status), ASSIGN_STATUS[a.status]),
      (a.files && a.files.length ? a.files.map((f) => '<a href="' + esc(f.url) + '" target="_blank" rel="noopener">' + esc(f.name) + '</a>').join('<br>') : '—'),
      a.status === 'done' ? (a.done_note ? esc(a.done_note) : '✔') : '<button class="btn light sm" data-cancel="' + a.id + '">لغو</button>'
    ]);
    view.innerHTML = '<div class="card"><div class="card-head"><h2>محول کردن کار به کارشناس</h2><span class="spacer"></span>' +
      '<button class="btn" data-new>+ کار جدید</button></div>' +
      '<div class="muted small mb6">کار و اطلاعاتی را که کارشناس لازم دارد این‌جا به او بسپارید؛ در پنل خودش با فوریت و مهلت می‌بیند.</div>' +
      '<h3>کارهای باز</h3>' + table(['فوریت', 'کارشناس', 'کار', 'مهلت', 'وضعیت', 'فایل‌ها', ''], rows(open), { empty: 'کار باز محول‌شده‌ای نیست.' }) +
      '<h3 class="mt1">همه‌ی کارها</h3>' + table(['فوریت', 'کارشناس', 'کار', 'مهلت', 'وضعیت', 'فایل‌ها', ''], rows(list), { empty: 'هنوز کاری محول نشده.', tall: true }) + '</div>';

    const openForm = (preset) => {
      preset = preset || {};
      const mform = modal('کار جدید برای کارشناس', assignFormHtml(workers, preset), { wide: true, submitText: 'محول کن', onSubmit: async (form) => {
        const d = readDateInput(form, 'due');
        await api('POST', '/api/admin/assignments', {
          user_id: $('[name=user_id]', form).value, title: $('[name=title]', form).value, description: $('[name=description]', form).value,
          urgency: $('[name=urgency]', form).value, due_date: $('[data-usedue]', form).checked ? J.key(d.jy, d.jm, d.jd) : '', source: preset.source || ''
        });
        toast('کار محول شد', 'ok'); await viewAssignmentsAdmin(view);
      } });
      const chk = $('[data-usedue]', mform), wrap = $('[data-duewrap]', mform);
      if (chk && wrap) chk.onchange = () => { wrap.classList.toggle('hidden', !chk.checked); };
    };
    $('[data-new]', view).onclick = () => openForm();
    view.querySelectorAll('[data-cancel]').forEach((b) => b.onclick = () => guard(b, async () => {
      if (!await confirmBox('لغو کار', 'این کار محول‌شده لغو شود؟', 'لغو کار')) return;
      await api('PUT', '/api/admin/assignments/' + b.dataset.cancel, { status: 'cancelled' }); await viewAssignmentsAdmin(view);
    }));
  }

  function assignFormHtml(workers, preset) {
    return '<label>کارشناس<select name="user_id" required>' + options(workers.map((u) => [u.id, u.full_name + ' (' + ROLE[u.role] + ')']), preset.user_id, { blank: 'انتخاب کنید' }) + '</select></label>' +
      '<label>عنوان کار<input name="title" required maxlength="200" value="' + esc(preset.title || '') + '"></label>' +
      '<label>شرح کار و اطلاعات لازم<textarea name="description" rows="5">' + esc(preset.description || '') + '</textarea></label>' +
      '<label>فوریت<select name="urgency">' + options([['high', 'فوری'], ['medium', 'عادی'], ['low', 'کم']], preset.urgency || 'medium') + '</select></label>' +
      '<label class="check"><input type="checkbox" data-usedue> مهلت انجام دارد</label>' +
      '<div data-duewrap class="hidden">' + dateInput('due', S.today) + '</div>';
  }

  async function viewClients(view) {
    const [clients] = await Promise.all([api('GET', '/api/admin/clients'), getProjects(true)]);
    const rows = clients.map((c) => ['<b>' + esc(c.name) + '</b>' + (c.active ? '' : ' ' + badge('inactive', 'غیرفعال')), c.phone ? '<span class="num ltr">' + esc(c.phone) + '</span>' : '—',
      (c.projects || []).map((p) => '<a href="#/project/' + p.id + '">' + esc(p.title) + '</a>').join('، ') || badge('pending', 'بدون پروژه'),
      c.connected ? badge('approved', 'متصل') : badge('neutral', 'کد: ' + esc(c.link_code)),
      '<div class="actions">' + (c.connected ? '<button class="btn sm" data-report="' + c.id + '">ارسال گزارش</button>' : '<button class="btn light sm" data-connect="' + c.id + '">کد اتصال</button>') + '<button class="btn light sm" data-edit="' + c.id + '">ویرایش</button></div>']);
    view.innerHTML = '<div class="card"><div class="card-head"><h2>کارفرمایان</h2><span class="spacer"></span><button class="btn" data-new>+ کارفرمای جدید</button></div>' +
      '<p class="hint">کارفرما کد اختصاصی‌اش را در ربات <b class="ltr">@tarahweb_agency_bot</b> می‌فرستد و خودکار وصل می‌شود. بعد می‌توانید گزارش پروژه را برایش بفرستید.</p>' +
      table(['کارفرما', 'تماس', 'پروژه', 'تلگرام', ''], rows, { empty: 'هنوز کارفرمایی ثبت نشده.' }) + '</div>';
    const form = (c) => '<label class="field"><span>نام کارفرما / برند</span><input name="name" required maxlength="120" value="' + esc(c ? c.name : '') + '"></label><label class="field"><span>شماره تماس</span><input name="phone" class="ltr" maxlength="40" value="' + esc(c ? c.phone : '') + '"></label>' +
      (c && (c.projects || []).length > 1 ? '' : '<label class="field"><span>پروژه</span><select name="project_id">' + options(S.projects.map((p) => [p.id, p.title]), c && c.projects && c.projects[0] ? c.projects[0].id : '', { blank: '— بعداً —' }) + '</select></label>');
    const read = (f) => ({ name: $('[name=name]', f).value, phone: f.phone.value, project_id: f.project_id ? f.project_id.value || null : undefined });
    $('[data-new]', view).onclick = () => modal('کارفرمای جدید', form(), { submitText: 'ثبت', onSubmit: async (f) => { const r = await api('POST', '/api/admin/clients', read(f)); toast('ثبت شد. کد اتصال: ' + r.link_code, 'ok'); await viewClients(view); } });
    view.onclick = (e) => {
      const b = e.target.closest('[data-edit],[data-connect],[data-report]'); if (!b) return;
      const c = clients.find((x) => String(x.id) === (b.dataset.edit || b.dataset.connect || b.dataset.report));
      if (b.dataset.edit) modal('ویرایش کارفرما', form(c) + '<label class="check"><input type="checkbox" name="active"' + (c.active ? ' checked' : '') + '> فعال</label>',
        { onSubmit: async (f) => { await api('PUT', '/api/admin/clients/' + c.id, Object.assign(read(f), { active: f.active.checked })); toast('ذخیره شد', 'ok'); await viewClients(view); } });
      else if (b.dataset.report) guard(b, () => reportModal(c));
      else modal('کد اتصال کارفرما', '<p>این کد را به کارفرما بدهید تا در ربات <b class="ltr">@tarahweb_agency_bot</b> بفرستد:</p><p class="code-box">' + esc(c.link_code) + '</p>',
        { submitText: 'بررسی وضعیت اتصال', onSubmit: async () => { const r = await api('POST', '/api/admin/clients/' + c.id + '/connect'); toast(r.connected ? 'کارفرما وصل شد ✓' : 'هنوز کد را نفرستاده است.', r.connected ? 'ok' : ''); await viewClients(view); } });
    };
  }

  const VIEWS = {
    worklog: viewWorklog,
    expense: (v) => expenseForm(v),
    income: (v) => incomeForm(v),
    records: viewRecords,
    overview: viewOverview,
    project: viewProject,
    'new-project': viewNewProject,
    approvals: viewApprovals,
    worklogs: viewWorklogs,
    salary: viewSalary,
    finance: viewFinance,
    budget: viewBudget,
    entry: viewEntry,
    projects: viewProjects,
    users: viewUsers,
    assignments: viewAssignments,
    clients: viewClients,
    settings: viewSettings
  };

  W.init({ api, setTitle, route });
  // به‌روزرسانی خودکار صفحه‌های کار ایجنت‌ها، فقط وقتی کاربر مشغول نوشتن یا دیدن جزئیات نیست
  setInterval(async () => {
    if (!isMgmt() || !S.work || document.hidden || $('#modal-root').innerHTML || $('.drawer-bg') || document.querySelector('details[open]')) return;
    const { tab } = parseHash(), a = document.activeElement;
    if (tab === 'new-project' || tab === 'request' || !(WORK_VIEWS.includes(tab) || ['', 'overview', 'project', 'projects'].includes(tab)) || (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName))) return;
    try { await ensureWork(true); if (!$('.drawer-bg') && parseHash().tab === tab) route(); } catch (_) { /* ignore */ }
  }, 180000);
  document.addEventListener('DOMContentLoaded', boot);
})();
