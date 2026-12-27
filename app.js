'use strict';
/* رابط کاربری سامانه (GitHub Pages) — جاوااسکریپت ساده، بدون کتابخانه. سرور: Google Apps Script */
(function () {
  const J = window.Jalali;
  const S = { me: null, today: null, cfg: null };

  const ROLE = { admin: 'مدیر', accountant: 'حسابدار', employee: 'کارشناس', manager: 'مدیر پیگیری' };
  const WORK_STATUS = { in_progress: 'در حال انجام', done: 'تکمیل شده' };
  const REC_STATUS = { pending: 'در انتظار تایید', approved: 'تایید شده', rejected: 'رد شده' };
  const PROJECT_STATUS = { active: 'فعال', done: 'پایان‌یافته', stopped: 'متوقف' };
  const EXP_KINDS = { general: 'عمومی', project: 'اختصاصی پروژه' };
  const INC_KINDS = { contract: 'عمومی (قرارداد)', project: 'اختصاصی پروژه' };

  const TABS = {
    employee: [['worklog', 'ثبت کارکرد'], ['assignments', 'امور محوله']],
    accountant: [['expense', 'ثبت هزینه'], ['income', 'ثبت درآمد'], ['records', 'ثبت‌های من'], ['worklog', 'ثبت کارکرد'], ['assignments', 'امور محوله']],
    manager: [['mgr-info', 'راهنما']],
    admin: [['dashboard', 'داشبورد'], ['approvals', 'تایید رکوردها'], ['worklogs', 'گزارش کارکرد'], ['salary', 'حقوق'],
      ['finance', 'گزارش مالی'], ['budget', 'بودجه پروژه‌ها'], ['entry', 'ثبت هزینه/درآمد'], ['projects', 'پروژه‌ها'],
      ['users', 'کاربران'], ['assignments', 'امور محوله'], ['clients', 'کارفرمایان'], ['settings', 'تنظیمات']]
  };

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
      '<h1>سامانه کارکرد و امور مالی</h1><p class="muted small">برای ادامه وارد شوید</p>' +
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
      S.me = me.user; S.today = me.today; S.cfg = me.config;
    } catch (err) {
      if (getToken()) $('#app').innerHTML = '<div class="login-wrap"><div class="card login"><div class="status-line bad">' + esc(err.message) + '</div>' +
        '<button class="btn block" type="button" data-retry>تلاش دوباره</button></div></div>';
      const r = $('[data-retry]'); if (r) r.onclick = boot;
      return;
    }
    if (S.me.must_change_password) return renderForcedPassword();
    const tabs = TABS[S.me.role];
    $('#app').innerHTML = '<header class="topbar"><span class="brand">سامانه کارکرد و امور مالی</span><span class="spacer"></span>' +
      '<span class="who"><b>' + esc(S.me.full_name) + '</b> <span class="role">(' + ROLE[S.me.role] + ')</span></span>' +
      '<button type="button" data-pw>تغییر رمز</button><button type="button" data-logout>خروج</button></header>' +
      (tabs.length > 1 ? '<nav class="tabs">' + tabs.map(([k, t]) => '<a href="#' + k + '" data-tab="' + k + '">' + t + '</a>').join('') + '</nav>' : '') +
      '<main id="view"></main>';
    $('[data-logout]').onclick = logout;
    $('[data-pw]').onclick = () => modal('تغییر رمز عبور', passwordForm(false), { onSubmit: submitPassword });
    window.onhashchange = route;
    route();
    if (S.me.role === 'admin') refreshPendingBadge();
    refreshAssignmentsBadge();
  }

  function route() {
    const tabs = TABS[S.me.role];
    let tab = location.hash.slice(1);
    if (!tabs.some(([k]) => k === tab)) tab = tabs[0][0];
    $$('.tabs a').forEach((a) => a.classList.toggle('active', a.dataset.tab === tab));
    // هر بار یک ظرف تازه، تا رویدادهای صفحه قبلی روی صفحه جدید اجرا نشوند
    const oldView = $('#view');
    const view = oldView.cloneNode(false);
    oldView.replaceWith(view);
    view.innerHTML = '<div class="boot">در حال بارگذاری...</div>';
    const fn = VIEWS[tab];
    Promise.resolve(fn(view)).catch((err) => { view.innerHTML = '<div class="card"><div class="status-line bad">' + esc(err.message) + '</div></div>'; });
  }

  async function refreshAssignmentsBadge() {
    if (S.me.role === 'admin') return; // مدیر خودش محول می‌کند؛ نشان لازم ندارد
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
      const a = $('.tabs a[data-tab=approvals]');
      if (!a) return;
      const old = $('.badge', a);
      if (old) old.remove();
      if (s.pending) a.insertAdjacentHTML('beforeend', ' <span class="badge count">' + fa(s.pending) + '</span>');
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
      (S.me.role === 'admin' ? '<p class="hint">هزینه‌ای که مدیر ثبت می‌کند، خودکار تایید می‌شود.</p>' : '<p class="hint">پس از ثبت، هزینه در انتظار تایید مدیر قرار می‌گیرد.</p>') + '</form>';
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
      (S.me.role === 'admin' ? '<p class="hint">درآمدی که مدیر ثبت می‌کند، خودکار تایید می‌شود.</p>' : '<p class="hint">پس از ثبت، درآمد در انتظار تایید مدیر قرار می‌گیرد.</p>') + '</form>';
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

  /* ===================== مدیر: داشبورد ===================== */

  async function viewDashboard(view) {
    const s = await api('GET', '/api/admin/summary');
    const monthName = J.MONTHS[s.today.jm - 1] + ' ' + faDigits(s.today.jy);
    view.innerHTML = '<h2>داشبورد — ' + esc(monthName) + '</h2><div class="stats">' +
      stat('ساعت کارکرد این ماه', faHours(s.monthHours)) +
      stat('درآمد تاییدشده ماه', money(s.month.income)) +
      stat('هزینه تاییدشده ماه', money(s.month.expense)) +
      stat('سود / زیان ماه', signed(s.month.profit)) +
      stat('در انتظار تایید', fa(s.pending), 'approvals') +
      stat('پروژه‌های فعال / کارشناسان فعال', fa(s.activeProjects) + ' / ' + fa(s.activeEmployees)) + '</div>' +
      '<div class="grid two"><div class="card"><h3>ساعت کارکرد این ماه به تفکیک پروژه</h3>' +
      bars(s.topProjects.map((p) => ({ name: p.name, value: p.hours })), (v) => faHours(v) + ' ساعت') + '</div>' +
      '<div class="card"><h3>کارشناسانی که امروز (' + faDigits(J.key(s.today.jy, s.today.jm, s.today.jd)) + ') ثبت نکرده‌اند</h3>' +
      (s.notLoggedToday.length ? '<div class="actions">' + s.notLoggedToday.map((n) => badge('pending', n)).join('') + '</div>'
        : '<p class="muted">همه کارشناسان امروز گزارش ثبت کرده‌اند ✓</p>') + '</div></div>';
    paint(view);
    view.onclick = (e) => { const c = e.target.closest('[data-go]'); if (c) location.hash = c.dataset.go; };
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
      '<p class="hint">مبلغ قرارداد و بودجه اختصاصی را در بخش «پروژه‌ها» وارد کنید. «مانده بودجه» = بودجه اختصاصی − (هزینه اختصاصی + سهم حقوق). «مانده دریافت» = مبلغ قرارداد − درآمد دریافتی.</p>' +
      table(['پروژه', 'وضعیت', 'ساعت', 'مبلغ قرارداد', 'درآمد دریافتی', 'مانده دریافت', 'بودجه اختصاصی', 'هزینه اختصاصی', 'سهم حقوق', 'مانده بودجه', 'سود/زیان'],
        rows.map((r) => [esc(r.title), badge(r.status, PROJECT_STATUS[r.status]), faHours(r.hours), money(r.contract), money(r.income), signed(r.receivable),
          money(r.budget), money(r.projectExp), money(r.salaryExp), signed(r.remaining), signed(r.profit)]),
        { foot: ['جمع', '', faHours(sum('hours')), money(sum('contract')), money(sum('income')), signed(sum('receivable')), money(sum('budget')), money(sum('projectExp')), money(sum('salaryExp')), signed(sum('remaining')), signed(sum('profit'))], empty: 'هنوز پروژه‌ای ثبت نشده است.' }) + '</div>';
  }

  async function viewEntry(view) {
    view.innerHTML = '<div class="grid two"><div data-exp></div><div data-inc></div></div>';
    await Promise.all([expenseForm($('[data-exp]', view)), incomeForm($('[data-inc]', view))]);
  }

  /* ===================== مدیر: پروژه‌ها ===================== */

  async function viewProjects(view) {
    const rows = await api('GET', '/api/admin/projects');
    const agentSlugs = await api('GET', '/api/admin/agents-projects').catch(() => []);
    const todayKey = J.key(S.today.jy, S.today.jm, S.today.jd);
    const sum = (k) => rows.reduce((s, p) => s + (p[k] || 0), 0);
    view.innerHTML = '<div class="card"><div class="card-head"><h2>پروژه‌ها و قراردادها</h2><span class="spacer"></span><button class="btn" data-add>+ پروژه جدید</button></div>' +
      table(['کد', 'عنوان', 'وضعیت', 'پروژه‌ی ایجنت', 'تاریخ قرارداد', 'پایان', 'مبلغ قرارداد', 'اقساط', 'شرایط پرداخت', 'بودجه اختصاصی', 'کل ساعت', ''],
        rows.map((p) => ['<span class="num">' + esc(p.code) + '</span>', esc(p.title), badge(p.status, PROJECT_STATUS[p.status]), (p.agents_slug ? '<span class="small ltr">' + esc(p.agents_slug) + '</span>' : '<span class="small muted">—</span>'), dateFa(p.start_date || '—'), dateFa(p.end_date || '—'),
          money(p.contract_amount), p.installments ? fa(p.installments) : '—', '<span class="small muted terms">' + esc(p.payment_terms || '—') + '</span>',
          money(p.budget_amount), faHours(p.total_hours), '<button class="btn light sm" data-edit="' + p.id + '">ویرایش</button>']),
        { foot: ['جمع', '', '', '', '', '', money(sum('contract_amount')), '', '', money(sum('budget_amount')), faHours(sum('total_hours')), ''],
          empty: 'هنوز پروژه‌ای ثبت نشده است. با دکمه «پروژه جدید» شروع کنید.' }) +
      '<p class="hint">پروژه‌ها حذف نمی‌شوند تا سوابقشان حفظ شود. پروژه تمام‌شده را «پایان‌یافته» کنید تا از فرم کارشناسان و حسابدار حذف شود. «مانده دریافت» هر قرارداد در تب «بودجه پروژه‌ها» است.</p></div>';
    const dateField = (name, label, value, required) => '<label class="field"><span>' + esc(label) + '</span><input name="' + name + '" class="ltr" inputmode="numeric" placeholder="1405/06/20"' +
      (required ? ' required' : '') + ' value="' + esc(value || '') + '"></label>';
    const fields = (p) => '<label class="field"><span>عنوان پروژه</span><input name="title" required maxlength="150" value="' + esc(p ? p.title : '') + '"></label>' +
      (p ? '<label class="field"><span>وضعیت</span><select name="status">' + options(Object.entries(PROJECT_STATUS), p.status) + '</select></label>' : '') +
      '<div class="row">' + dateField('start_date', 'تاریخ قرارداد', p ? p.start_date : todayKey, true) + dateField('end_date', 'تاریخ پایان قرارداد (اختیاری)', p ? p.end_date : '', false) + '</div>' +
      moneyField('contract_amount', 'مبلغ قرارداد (تومان)', p && p.contract_amount) +
      '<label class="field"><span>تعداد اقساط</span><input name="installments" class="ltr" inputmode="numeric" maxlength="3" value="' + esc(p && p.installments ? p.installments : '') + '" placeholder="1"></label>' +
      '<label class="field"><span>شرایط پرداخت</span><textarea name="payment_terms" maxlength="500" placeholder="مثلاً: سه قسط ماهانه، واریز روز ۵ هر ماه">' + esc(p ? p.payment_terms : '') + '</textarea></label>' +
      moneyField('budget_amount', 'بودجه اختصاصی پروژه (تومان)', p && p.budget_amount) +
      '<label class="field"><span>پروژه‌ی پنل ایجنت‌ها (برای اتصال کار و مالی)</span><select name="agents_slug">' + options(agentSlugs.map((x) => [x, x]), p ? p.agents_slug : '', { blank: '— بدون اتصال —' }) + '</select></label>';
    const payload = (form) => ({ title: form.title.value, status: form.status ? form.status.value : undefined,
      start_date: toEn(form.start_date.value), end_date: toEn(form.end_date.value),
      contract_amount: parseMoney(form.contract_amount.value) || 0, budget_amount: parseMoney(form.budget_amount.value) || 0,
      installments: parseMoney(form.installments.value) || 0, payment_terms: form.payment_terms.value,
      agents_slug: form.agents_slug ? form.agents_slug.value : '' });
    $('[data-add]', view).onclick = () => modal('پروژه جدید', fields(null), {
      onSubmit: async (form) => { const r = await api('POST', '/api/admin/projects', payload(form)); toast('پروژه با کد ' + r.code + ' ساخته شد.', 'ok'); await viewProjects(view); }
    });
    view.onclick = (e) => {
      const b = e.target.closest('[data-edit]');
      if (!b) return;
      const p = rows.find((x) => String(x.id) === b.dataset.edit);
      modal('ویرایش پروژه ' + p.code, fields(p), {
        onSubmit: async (form) => { await api('PUT', '/api/admin/projects/' + p.id, payload(form)); toast('ذخیره شد.', 'ok'); await viewProjects(view); }
      });
    };
  }

  /* ===================== مدیر: کاربران ===================== */

  async function viewUsers(view) {
    const rows = await api('GET', '/api/admin/users');
    view.innerHTML = '<div class="card"><div class="card-head"><h2>کاربران</h2><span class="spacer"></span><button class="btn" data-add>+ کاربر جدید</button></div>' +
      table(['نام', 'نام کاربری', 'نقش', 'حقوق ماهانه', 'ساعت این ماه', 'وضعیت', ''],
        rows.map((u) => [esc(u.full_name) + (u.must_change_password ? ' <span class="small muted">(هنوز رمز را عوض نکرده)</span>' : ''), '<span class="num">' + esc(u.username) + '</span>',
          esc(ROLE[u.role]), money(u.monthly_salary), u.role !== 'admin' ? faHours(u.month_hours) : '—', u.active ? badge('active', 'فعال') : badge('inactive', 'غیرفعال'),
          '<div class="actions"><button class="btn light sm" data-edit="' + u.id + '">ویرایش</button><button class="btn light sm" data-pass="' + u.id + '">رمز جدید</button></div>'])) +
      '<p class="hint">کاربران حذف نمی‌شوند تا سوابقشان بماند؛ برای پایان همکاری، کاربر را غیرفعال کنید. کاربر غیرفعال دیگر نمی‌تواند وارد شود.</p></div>';
    const roleSel = (v) => '<label class="field"><span>نقش</span><select name="role">' + options([['employee', 'کارشناس — فقط ثبت کارکرد'], ['accountant', 'حسابدار — ثبت هزینه، درآمد و کارکرد خودش'], ['manager', 'مدیر پیگیری — فقط پنل ایجنت‌ها، بدون دسترسی به ساختار'], ['admin', 'مدیر — دسترسی کامل']], v || 'employee') + '</select></label>';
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
      '<div class="card"><h2>پشتیبان‌گیری</h2><p>همه داده‌ها در یک فایل گوگل‌شیت در Google Drive شما ذخیره می‌شود. سیستم هر شب ساعت ۳ یک کپی کامل در پوشه «HR Panel — پشتیبان‌ها» می‌گذارد (۱۴ نسخه آخر).</p>' +
      '<div class="actions"><button type="button" class="btn" data-backup>همین حالا پشتیبان بگیر</button></div><div data-backup-out></div></div></div>' +
      '<div class="card"><h2>سوابق تغییرات</h2>' + table(['زمان', 'کاربر', 'عملیات', 'جزئیات'], audit.map((a) => [dateFa(a.at), esc(a.user), esc(a.action), esc(a.details)]), { tall: true }) + '</div>';
    $('[data-add]', view).onclick = () => modal('دسته هزینه جدید', '<label class="field"><span>نوع</span><select name="kind">' + options(Object.entries(EXP_KINDS), 'general') + '</select></label>' +
      '<label class="field"><span>نام دسته</span><input name="name" required maxlength="80"></label>', {
      onSubmit: async (form) => { await api('POST', '/api/admin/categories', { kind: form.kind.value, name: form.name.value }); toast('اضافه شد.', 'ok'); await viewSettings(view); }
    });
    $('[data-backup]', view).onclick = (e) => guard(e.currentTarget, async () => {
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
    if (S.me.role === 'admin') return viewAssignmentsAdmin(view);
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

  function viewManagerInfo(view) {
    view.innerHTML = '<div class="card"><h2>مدیر پیگیری</h2>' +
      '<p>حساب شما برای کار با <b>پنل ایجنت‌ها</b> است، نه این پنل.</p>' +
      '<p>برای پیگیری کارها، تأیید خروجی‌ها، پاسخ به مدیرعامل و سپردن کار به کارشناس‌ها، این آدرس را باز کنید و با همین یوزر و رمز وارد شوید:</p>' +
      '<p><a href="https://tarahwebco.github.io/hr-panel/agents/" target="_blank" rel="noopener">https://tarahwebco.github.io/hr-panel/agents/</a></p>' +
      '<p class="muted small">در آن پنل، گزینه‌ی «ورود مدیر پیگیری» را بزنید.</p></div>';
  }

  async function viewClients(view) {
    const [clients, slugs] = await Promise.all([api('GET', '/api/admin/clients'), api('GET', '/api/admin/agents-projects').catch(() => [])]);
    const rows = clients.map((c) => [
      '<b>' + esc(c.name) + '</b>', c.phone ? '<span class="num ltr">' + esc(c.phone) + '</span>' : '—',
      c.agents_slug ? esc(c.agents_slug) : badge('warn', 'بدون پروژه'),
      c.connected ? badge('ok', 'متصل') : badge('neutral', 'کد: ' + esc(c.link_code)),
      (c.connected && c.agents_slug ? '<button class="btn sm" data-report="' + c.id + '">ارسال گزارش</button> ' : '') +
      (!c.connected ? '<button class="btn light sm" data-connect="' + c.id + '">کد اتصال</button> ' : '') +
      '<button class="btn light sm" data-edit="' + c.id + '">ویرایش</button>'
    ]);
    view.innerHTML = '<div class="card"><div class="card-head"><h2>کارفرمایان</h2><span class="spacer"></span><button class="btn" data-new>+ کارفرمای جدید</button></div>' +
      '<div class="muted small mb6">برای هر کارفرما یک پروژه‌ی پنل ایجنت‌ها تعیین کنید. کارفرما با کد اختصاصی ربات را Start می‌زند و کد را می‌فرستد؛ <b>خودکار</b> وصل می‌شود. بعد با «ارسال گزارش» وضعیت پروژه و سؤال‌ها را برایش می‌فرستید.</div>' +
      table(['کارفرما', 'تماس', 'پروژه‌ی ایجنت‌ها', 'وضعیت اتصال', ''], rows, { empty: 'هنوز کارفرمایی ثبت نشده.' }) + '</div>';

    const slugOptions = (sel) => '<label>پروژه‌ی پنل ایجنت‌ها<select name="agents_slug">' + options([['', '— بعداً —']].concat(slugs.map((x) => [x, x])), sel || '') + '</select></label>';
    const form = (c) => '<label>نام کارفرما / برند<input name="name" required value="' + esc((c && c.name) || '') + '"></label>' +
      '<label>شماره تماس<input name="phone" class="ltr" value="' + esc((c && c.phone) || '') + '"></label>' + slugOptions(c && c.agents_slug);

    $('[data-new]', view).onclick = () => modal('کارفرمای جدید', form(), { submitText: 'ثبت', onSubmit: async (f) => {
      const res = await api('POST', '/api/admin/clients', { name: $('[name=name]', f).value, phone: $('[name=phone]', f).value, agents_slug: $('[name=agents_slug]', f).value });
      toast('کارفرما ثبت شد. کد اتصال: ' + res.link_code, 'ok'); await viewClients(view);
    } });
    view.querySelectorAll('[data-edit]').forEach((b) => b.onclick = () => { const c = clients.find((x) => x.id == b.dataset.edit); modal('ویرایش کارفرما', form(c) + '<label class="check"><input type="checkbox" name="active"' + (c.active ? ' checked' : '') + '> فعال</label>',
      { submitText: 'ذخیره', onSubmit: async (f) => { await api('PUT', '/api/admin/clients/' + c.id, { name: $('[name=name]', f).value, phone: $('[name=phone]', f).value, agents_slug: $('[name=agents_slug]', f).value, active: $('[name=active]', f).checked }); toast('ذخیره شد', 'ok'); await viewClients(view); } }); });
    view.querySelectorAll('[data-connect]').forEach((b) => b.onclick = () => { const c = clients.find((x) => x.id == b.dataset.connect);
      modal('کد اتصال کارفرما', '<p>این کد را به کارفرما بدهید. کارفرما ربات تلگرام <b class="ltr">@tarahweb_agency_bot</b> را باز می‌کند، <b>Start</b> می‌زند و این کد را می‌فرستد:</p><p class="code-box">' + esc(c.link_code) + '</p><p class="small muted">به‌محض فرستادن کد، خودکار وصل می‌شود. برای دیدن نتیجه، دکمه‌ی زیر را بزنید.</p>',
        { submitText: 'بررسی وضعیت اتصال', onSubmit: async () => { const res = await api('POST', '/api/admin/clients/' + c.id + '/connect'); toast(res.connected ? 'کارفرما وصل شد ✓' : 'هنوز کد را نفرستاده؛ کمی بعد دوباره بررسی کنید.', res.connected ? 'ok' : 'info'); await viewClients(view); } }); });
    view.querySelectorAll('[data-report]').forEach((b) => b.onclick = () => guard(b, async () => {
      const pv = await api('GET', '/api/admin/clients/' + b.dataset.report + '/preview');
      modal('ارسال گزارش به کارفرما', '<p class="small muted">متن زیر از وضعیت پروژه ساخته شده؛ می‌توانید ویرایش کنید، سؤال‌ها را کامل کنید و بعد بفرستید.</p>' +
        '<label>متن گزارش<textarea name="msg" rows="12">' + esc(pv.message) + '</textarea></label>',
        { wide: true, submitText: 'ارسال به تلگرام کارفرما', onSubmit: async (f) => { await api('POST', '/api/admin/clients/' + b.dataset.report + '/report', { message: $('[name=msg]', f).value }); toast('گزارش برای کارفرما ارسال شد ✓', 'ok'); } });
    }));
  }

  const VIEWS = {
    worklog: viewWorklog,
    expense: (v) => expenseForm(v),
    income: (v) => incomeForm(v),
    records: viewRecords,
    dashboard: viewDashboard,
    approvals: viewApprovals,
    worklogs: viewWorklogs,
    salary: viewSalary,
    finance: viewFinance,
    budget: viewBudget,
    entry: viewEntry,
    projects: viewProjects,
    users: viewUsers,
    assignments: viewAssignments,
    'mgr-info': viewManagerInfo,
    clients: viewClients,
    settings: viewSettings
  };

  document.addEventListener('DOMContentLoaded', boot);
})();
