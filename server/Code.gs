/************************************************************
 * سامانه کارکرد و امور مالی — سرور (Google Apps Script)
 * پایگاه داده: یک فایل گوگل‌شیت در Drive شما (فقط خودتان به آن دسترسی دارید)
 * رابط کاربری: صفحات GitHub Pages که با این سرور صحبت می‌کنند
 *
 * نقش‌ها:
 *   admin      مدیر: همه چیز
 *   accountant حسابدار: فقط ثبت هزینه و درآمد و دیدن ثبت‌های خودش
 *   employee   کارشناس: فقط ثبت کارکرد خودش
 *
 * راه‌اندازی: تابع setup را یک بار اجرا کنید (راهنمای کامل در README).
 ************************************************************/

const CONFIG = {
  // مدت زمان‌های مجاز برای هر ردیف کارکرد (ساعت)
  durations: [0.5, 1, 2],
  // سقف ساعت کارکرد هر نفر در یک روز
  maxDailyHours: 9,
  sessionDays: 14,
  // کارشناس تا چند روز بعد می‌تواند گزارش یک روز را ویرایش کند (۰ = بدون محدودیت)
  worklogEditDays: 0,
  backupKeep: 14,
  firstYear: 1404,
  dbName: 'HR Panel — پایگاه داده (دست نزنید)',
  folderName: 'HR Panel',
  backupFolderName: 'HR Panel — پشتیبان‌ها'
};

const PROPS = PropertiesService.getScriptProperties();

/* ===================== جداول (هر جدول = یک شیت) ===================== */

const SCHEMA = {
  users: { cols: ['id', 'username', 'full_name', 'role', 'password_hash', 'active', 'monthly_salary', 'must_change_password', 'created_at'], num: ['id', 'monthly_salary'], bool: ['active', 'must_change_password'] },
  sessions: { cols: ['token_hash', 'user_id', 'expires_at'], num: ['user_id', 'expires_at'], bool: [] },
  projects: { cols: ['id', 'code', 'title', 'start_date', 'end_date', 'status', 'contract_amount', 'budget_amount', 'created_at', 'installments', 'payment_terms'], num: ['id', 'contract_amount', 'budget_amount', 'installments'], bool: [] },
  work_logs: { cols: ['id', 'user_id', 'jy', 'jm', 'jd', 'slot', 'activity', 'project_id', 'status', 'hours', 'updated_at'], num: ['id', 'user_id', 'jy', 'jm', 'jd', 'slot', 'project_id', 'hours'], bool: [] },
  categories: { cols: ['id', 'kind', 'name', 'active'], num: ['id'], bool: ['active'] },
  expenses: { cols: ['id', 'jy', 'jm', 'jd', 'kind', 'category', 'project_id', 'amount', 'note', 'created_by', 'status', 'decided_by', 'decided_at', 'decision_note', 'salary_period', 'created_at'], num: ['id', 'jy', 'jm', 'jd', 'project_id', 'amount', 'created_by', 'decided_by'], bool: [] },
  incomes: { cols: ['id', 'jy', 'jm', 'jd', 'kind', 'project_id', 'amount', 'note', 'created_by', 'status', 'decided_by', 'decided_at', 'decision_note', 'created_at'], num: ['id', 'jy', 'jm', 'jd', 'project_id', 'amount', 'created_by', 'decided_by'], bool: [] },
  audit_log: { cols: ['id', 'at', 'user_id', 'action', 'details'], num: ['id', 'user_id'], bool: [] },
  assignments: { cols: ['id', 'user_id', 'title', 'description', 'urgency', 'due_date', 'status', 'source', 'created_by', 'created_at', 'done_note', 'done_at', 'files'], num: ['id', 'user_id', 'created_by'], bool: [] },
  clients: { cols: ['id', 'name', 'phone', 'agents_slug', 'link_code', 'tg_chat_id', 'active', 'created_at'], num: ['id'], bool: ['active'] }
};

const DEFAULT_CATEGORIES = [
  ['general', 'اجاره'], ['general', 'قبوض (آب، برق، گاز)'], ['general', 'اینترنت و تلفن'],
  ['general', 'تجهیزات و لوازم اداری'], ['general', 'بازاریابی و تبلیغات'], ['general', 'حمل‌ونقل و سفر'],
  ['general', 'مالیات و بیمه'], ['general', 'پذیرایی'], ['general', 'متفرقه'],
  ['project', 'دامنه و هاست'], ['project', 'خرید نرم‌افزار و لایسنس'], ['project', 'خرید سخت‌افزار پروژه'],
  ['project', 'پیمانکار و مشاور پروژه'], ['project', 'تبلیغات پروژه'], ['project', 'حمل‌ونقل پروژه'], ['project', 'متفرقه پروژه']
];

let DB_ = null;
const CACHE_ = {};

function db_() {
  if (DB_) return DB_;
  const id = PROPS.getProperty('DB_ID');
  if (!id) throw new HttpError(500, 'سامانه هنوز راه‌اندازی نشده است؛ تابع setup را اجرا کنید.');
  DB_ = SpreadsheetApp.openById(id);
  return DB_;
}
const SHEET_OK_ = {};
// اگر در نسخه جدید ستونی به جدول اضافه شده باشد، به شیت موجود هم اضافه می‌شود (بدون نیاز به setup دوباره)
function sheet_(t) {
  let sh = db_().getSheetByName(t);
  if (!sh) {
    sh = db_().insertSheet(t);
    const cols0 = SCHEMA[t].cols;
    sh.getRange(1, 1, 1, cols0.length).setValues([cols0]).setFontWeight('bold').setBackground('#1F4E78').setFontColor('#FFFFFF');
    sh.getRange(1, 1, sh.getMaxRows(), cols0.length).setNumberFormat('@');
    sh.setFrozenRows(1);
    if (sh.getMaxColumns() > cols0.length) sh.deleteColumns(cols0.length + 1, sh.getMaxColumns() - cols0.length);
    SHEET_OK_[t] = true;
    return sh;
  }
  if (!SHEET_OK_[t]) {
    const cols = SCHEMA[t].cols;
    if (sh.getMaxColumns() < cols.length) sh.insertColumnsAfter(sh.getMaxColumns(), cols.length - sh.getMaxColumns());
    const head = sh.getRange(1, 1, 1, cols.length).getValues()[0];
    if (cols.some(function (c, i) { return head[i] !== c; })) {
      sh.getRange(1, 1, 1, cols.length).setValues([cols]).setFontWeight('bold').setBackground('#1F4E78').setFontColor('#FFFFFF');
      sh.getRange(1, 1, sh.getMaxRows(), cols.length).setNumberFormat('@');
    }
    SHEET_OK_[t] = true;
  }
  return sh;
}

function conv_(sc, c, v) {
  if (sc.num.indexOf(c) >= 0) return (v === '' || v === null || v === undefined) ? null : Number(v);
  if (sc.bool.indexOf(c) >= 0) return v === true || v === 1 || v === '1' || String(v).toUpperCase() === 'TRUE';
  return v === null || v === undefined ? '' : String(v);
}
function cell_(sc, c, v) {
  if (v === null || v === undefined) return '';
  if (sc.bool.indexOf(c) >= 0) return v ? '1' : '0';
  return String(v);
}

// همه ردیف‌های یک جدول (در طول یک درخواست کش می‌شود)
function all_(t) {
  if (CACHE_[t]) return CACHE_[t];
  const sc = SCHEMA[t], sh = sheet_(t), last = sh.getLastRow();
  const vals = last < 2 ? [] : sh.getRange(2, 1, last - 1, sc.cols.length).getValues();
  const out = [];
  vals.forEach(function (r, i) {
    if (r[0] === '' || r[0] === null) return;
    const o = { _row: i + 2 };
    sc.cols.forEach(function (c, j) { o[c] = conv_(sc, c, r[j]); });
    out.push(o);
  });
  CACHE_[t] = out;
  return out;
}

function nextId_(t) {
  const k = 'SEQ_' + t;
  const n = Number(PROPS.getProperty(k) || 0) + 1;
  PROPS.setProperty(k, String(n));
  return n;
}

function insert_(t, obj) {
  const sc = SCHEMA[t];
  if (sc.cols[0] === 'id' && !obj.id) obj.id = nextId_(t);
  const sh = sheet_(t);
  const row = sh.getLastRow() + 1;
  if (row > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), 200);
  // ستون‌ها متنی ذخیره می‌شوند تا گوگل‌شیت «1405/09/16» را به تاریخ میلادی تبدیل نکند
  sh.getRange(row, 1, 1, sc.cols.length).setNumberFormat('@')
    .setValues([sc.cols.map(function (c) { return cell_(sc, c, obj[c]); })]);
  delete CACHE_[t];
  return obj;
}

function update_(t, rowObj, patch) {
  const sc = SCHEMA[t];
  const merged = {};
  sc.cols.forEach(function (c) { merged[c] = Object.prototype.hasOwnProperty.call(patch, c) ? patch[c] : rowObj[c]; });
  sheet_(t).getRange(rowObj._row, 1, 1, sc.cols.length).setNumberFormat('@')
    .setValues([sc.cols.map(function (c) { return cell_(sc, c, merged[c]); })]);
  delete CACHE_[t];
}

function deleteWhere_(t, pred) {
  const rows = all_(t).filter(pred).map(function (r) { return r._row; }).sort(function (a, b) { return b - a; });
  const sh = sheet_(t);
  if (rows.length && sh.getMaxRows() - rows.length < 3) sh.insertRowsAfter(sh.getMaxRows(), 100);
  rows.forEach(function (r) { sh.deleteRow(r); });
  delete CACHE_[t];
  return rows.length;
}

function byId_(t, id) { return all_(t).filter(function (r) { return r.id === id; })[0] || null; }

/* ===================== تقویم شمسی ===================== */

const J = (function () {
  const div = function (a, b) { return ~~(a / b); };
  const mod = function (a, b) { return a - ~~(a / b) * b; };
  const BREAKS = [-61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210, 1635, 2060, 2097, 2192, 2262, 2324, 2394, 2456, 3178];
  function jalCal(jy) {
    const gy = jy + 621;
    let leapJ = -14, jp = BREAKS[0], jump = 0;
    if (jy < jp || jy >= BREAKS[BREAKS.length - 1]) throw new Error('سال خارج از محدوده تقویم است');
    for (let i = 1; i < BREAKS.length; i++) {
      const jm = BREAKS[i];
      jump = jm - jp;
      if (jy < jm) break;
      leapJ = leapJ + div(jump, 33) * 8 + div(mod(jump, 33), 4);
      jp = jm;
    }
    let n = jy - jp;
    leapJ = leapJ + div(n, 33) * 8 + div(mod(n, 33) + 3, 4);
    if (mod(jump, 33) === 4 && jump - n === 4) leapJ += 1;
    const leapG = div(gy, 4) - div((div(gy, 100) + 1) * 3, 4) - 150;
    const march = 20 + leapJ - leapG;
    if (jump - n < 6) n = n - jump + div(jump + 4, 33) * 33;
    let leap = mod(mod(n + 1, 33) - 1, 4);
    if (leap === -1) leap = 4;
    return { leap: leap, gy: gy, march: march };
  }
  function g2d(gy, gm, gd) {
    let d = div((gy + div(gm - 8, 6) + 100100) * 1461, 4) + div(153 * mod(gm + 9, 12) + 2, 5) + gd - 34840408;
    return d - div(div(gy + 100100 + div(gm - 8, 6), 100) * 3, 4) + 752;
  }
  function d2g(jdn) {
    let j = 4 * jdn + 139361631;
    j = j + div(div(4 * jdn + 183187720, 146097) * 3, 4) * 4 - 3908;
    const i = div(mod(j, 1461), 4) * 5 + 308;
    const gm = mod(div(i, 153), 12) + 1;
    return { gy: div(j, 1461) - 100100 + div(8 - gm, 6), gm: gm, gd: div(mod(i, 153), 5) + 1 };
  }
  function j2d(jy, jm, jd) { const r = jalCal(jy); return g2d(r.gy, 3, r.march) + (jm - 1) * 31 - div(jm, 7) * (jm - 7) + jd - 1; }
  function d2j(jdn) {
    const gy = d2g(jdn).gy;
    let jy = gy - 621;
    const r = jalCal(jy);
    let k = jdn - g2d(gy, 3, r.march);
    if (k >= 0) {
      if (k <= 185) return { jy: jy, jm: 1 + div(k, 31), jd: mod(k, 31) + 1 };
      k -= 186;
    } else { jy -= 1; k += 179; if (r.leap === 1) k += 1; }
    return { jy: jy, jm: 7 + div(k, 30), jd: mod(k, 30) + 1 };
  }
  const isLeap = function (jy) { return jalCal(jy).leap === 0; };
  const monthLength = function (jy, jm) { return jm <= 6 ? 31 : jm <= 11 ? 30 : (isLeap(jy) ? 30 : 29); };
  const pad = function (n) { return String(n).padStart(2, '0'); };
  function tehran(date) {
    const d = new Date((date ? date.getTime() : Date.now()) + 210 * 60000);
    return { gy: d.getUTCFullYear(), gm: d.getUTCMonth() + 1, gd: d.getUTCDate(), hh: d.getUTCHours(), mi: d.getUTCMinutes() };
  }
  return {
    j2d: j2d, monthLength: monthLength, pad: pad,
    MONTHS: ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'],
    isValid: function (jy, jm, jd) {
      return Number.isInteger(jy) && Number.isInteger(jm) && Number.isInteger(jd) && jy >= 1300 && jy <= 1500 &&
        jm >= 1 && jm <= 12 && jd >= 1 && jd <= monthLength(jy, jm);
    },
    key: function (jy, jm, jd) { return jy + '/' + pad(jm) + '/' + pad(jd); },
    today: function () { const p = tehran(); return d2j(g2d(p.gy, p.gm, p.gd)); },
    formatDateTime: function (date) {
      const p = tehran(date);
      const j = d2j(g2d(p.gy, p.gm, p.gd));
      return j.jy + '/' + pad(j.jm) + '/' + pad(j.jd) + ' ' + pad(p.hh) + ':' + pad(p.mi);
    }
  };
})();

/* ===================== ابزارها ===================== */

function HttpError(status, message) { this.status = status; this.message = message; this.name = 'HttpError'; }
HttpError.prototype = Object.create(Error.prototype);
function bad_(msg) { return new HttpError(400, msg); }

function toEn_(s) {
  return String(s === null || s === undefined ? '' : s)
    .replace(/[۰-۹]/g, function (d) { return '۰۱۲۳۴۵۶۷۸۹'.indexOf(d); })
    .replace(/[٠-٩]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(d); });
}
function clean_(s) { return String(s === null || s === undefined ? '' : s).replace(/\s+/g, ' ').trim(); }
// مقایسه بدون حساسیت به فاصله، نیم‌فاصله، اعراب، «ی/ک» عربی و علامت‌هایی مثل | - . ،
function normKey_(s) {
  return String(s || '').replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[\u200c\u200d\u200f\u200e\u202a-\u202e\s|\-_.,،:؛;()«»"'\/\\]/g, '')
    .replace(/ي/g, 'ی').replace(/ى/g, 'ی').replace(/ك/g, 'ک').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').toLowerCase();
}
function int_(v, name, opt) {
  opt = opt || {};
  const min = opt.min === undefined ? -Infinity : opt.min, max = opt.max === undefined ? Infinity : opt.max;
  if ((v === undefined || v === null || v === '') && opt.optional) return null;
  const n = Number(toEn_(v).replace(/[,٬\s]/g, ''));
  if (!Number.isInteger(n) || n < min || n > max) throw bad_(name + ' معتبر نیست.');
  return n;
}
function text_(v, name, opt) {
  opt = opt || {};
  const max = opt.max || 200, required = opt.required !== false;
  const s = clean_(v);
  if (required && !s) throw bad_(name + ' را وارد کنید.');
  if (s.length > max) throw bad_(name + ' حداکثر ' + max + ' کاراکتر است.');
  return s;
}
function money_(v, name) { return int_(v, name || 'مبلغ', { min: 1, max: 1e14 }); }

function readDate_(o, allowFuture) {
  const jy = int_(o.jy, 'سال'), jm = int_(o.jm, 'ماه'), jd = int_(o.jd, 'روز');
  if (!J.isValid(jy, jm, jd)) throw bad_('تاریخ ' + jy + '/' + jm + '/' + jd + ' وجود ندارد.');
  if (!allowFuture) {
    const t = J.today();
    if (J.j2d(jy, jm, jd) > J.j2d(t.jy, t.jm, t.jd)) throw bad_('تاریخ آینده قابل ثبت نیست.');
  }
  return { jy: jy, jm: jm, jd: jd, key: J.key(jy, jm, jd) };
}
function readPeriod_(q, requireYear) {
  const jy = q.jy ? int_(q.jy, 'سال', { min: 1300, max: 1500 }) : null;
  const jm = q.jm ? int_(q.jm, 'ماه', { min: 1, max: 12 }) : null;
  if (requireYear && !jy) throw bad_('سال را انتخاب کنید.');
  return { jy: jy, jm: jm };
}
// تاریخ شمسی متنی مثل 1405/8/2 یا ۱۴۰۵/۰۸/۰۲ ← 1405/08/02 (خالی مجاز است اگر optional باشد)
function dateText_(v, name, optional) {
  const s = toEn_(clean_(v)).replace(/[-.]/g, '/');
  if (!s) { if (optional) return ''; throw bad_(name + ' را وارد کنید.'); }
  const m = s.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/);
  if (!m || !J.isValid(Number(m[1]), Number(m[2]), Number(m[3]))) throw bad_(name + ' معتبر نیست (نمونه: 1405/06/20).');
  return J.key(Number(m[1]), Number(m[2]), Number(m[3]));
}
function inPeriod_(r, p) { return (!p.jy || r.jy === p.jy) && (!p.jm || r.jm === p.jm); }
function isoLabel_(s) { if (!s) return ''; const d = new Date(s); return isNaN(d) ? String(s) : J.formatDateTime(d); }
function nowIso_() { return new Date().toISOString(); }
function sum_(arr, f) { return arr.reduce(function (s, r) { return s + (f ? f(r) : r); }, 0); }

function audit_(userId, action, details) {
  insert_('audit_log', { at: nowIso_(), user_id: userId || null, action: action, details: String(details || '') });
}

/* ===================== رمز عبور و نشست ===================== */

function hex_(bytes) { return bytes.map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join(''); }
function sha256_(s) { return hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8)); }
function hmac_(s, key) { return hex_(Utilities.computeHmacSha256Signature(s, key, Utilities.Charset.UTF_8)); }

// هش رمز: HMAC-SHA256 تکراری با نمک تصادفی (۱۰۰۰ دور)
function hashPassword_(pw, salt, rounds) {
  salt = salt || Utilities.getUuid().replace(/-/g, '');
  rounds = rounds || 1000;
  let h = hmac_(String(pw), salt);
  for (let i = 1; i < rounds; i++) h = hmac_(h + String(pw), salt);
  return 'hs256$' + rounds + '$' + salt + '$' + h;
}
function verifyPassword_(pw, stored) {
  const p = String(stored || '').split('$');
  if (p[0] !== 'hs256' || p.length !== 4) return false;
  const calc = hashPassword_(pw, p[2], Number(p[1]));
  if (calc.length !== String(stored).length) return false;
  let diff = 0;
  for (let i = 0; i < calc.length; i++) diff |= calc.charCodeAt(i) ^ String(stored).charCodeAt(i);
  return diff === 0;
}
function checkNewPassword_(pw) {
  pw = String(pw || '');
  if (pw.length < 8) throw bad_('رمز عبور باید حداقل ۸ کاراکتر باشد.');
  if (pw.length > 128) throw bad_('رمز عبور خیلی طولانی است.');
  return pw;
}
function randomToken_() { return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''); }

function createSession_(userId) {
  const token = randomToken_();
  deleteWhere_('sessions', function (s) { return s.expires_at < Date.now(); });
  insert_('sessions', { token_hash: sha256_(token), user_id: userId, expires_at: Date.now() + CONFIG.sessionDays * 86400000 });
  return token;
}

function sessionUser_(token) {
  if (!token || !/^[a-f0-9]{64}$/.test(String(token))) return null;
  const th = sha256_(token);
  const cache = CacheService.getScriptCache();
  let uid = Number(cache.get('s_' + th) || 0);
  if (!uid) {
    const s = all_('sessions').filter(function (x) { return x.token_hash === th; })[0];
    if (!s || s.expires_at < Date.now()) return null;
    uid = s.user_id;
    cache.put('s_' + th, String(uid), 600);
  }
  const u = byId_('users', uid);
  if (!u || !u.active) return null;
  return { id: u.id, username: u.username, full_name: u.full_name, role: u.role, must_change_password: u.must_change_password, tokenHash: th };
}

function dropSessions_(userId, exceptHash) {
  const cache = CacheService.getScriptCache();
  deleteWhere_('sessions', function (s) {
    const hit = s.user_id === userId && s.token_hash !== exceptHash;
    if (hit) cache.remove('s_' + s.token_hash);
    return hit;
  });
}

/* ===================== مسیریابی ===================== */

const ROUTES = [];
function route_(method, pattern, roles, handler) {
  const keys = [];
  const re = new RegExp('^' + pattern.replace(/:(\w+)/g, function (_, k) { keys.push(k); return '([^/]+)'; }) + '$');
  ROUTES.push({ method: method, re: re, keys: keys, roles: roles, handler: handler });
}
const ALL = ['admin', 'accountant', 'employee', 'manager'];
const MGMT = ['admin', 'manager'];  // مدیر و مدیر پیگیری — اجازه‌ی کار با پنل ایجنت‌ها
const GH_REPO = 'tarahwebco/agency-os';
const ADMIN = ['admin'];
const FINANCE = ['admin', 'accountant'];
// کسانی که کارکرد روزانه ثبت می‌کنند (حسابدار هم می‌تواند ساعت کارش را ثبت کند)
const WORKERS = ['employee', 'accountant'];

function doGet() {
  return json_({ ok: true, data: { service: 'hr-panel', ready: !!PROPS.getProperty('DB_ID'), today: J.today() } });
}

function doPost(e) {
  let req;
  try { req = JSON.parse(e.postData.contents); }
  catch (_) { return json_({ ok: false, status: 400, error: 'درخواست نامعتبر.' }); }
  // پیام‌های وبهوک تلگرام (اتصال خودکار کارفرما)
  if (req && (req.update_id !== undefined || req.message || req.edited_message)) {
    try { telegramWebhook_(req); } catch (err) { console.error(err && err.stack ? err.stack : err); }
    return json_({ ok: true });
  }
  try {
    return json_(Object.assign({ ok: true }, handle_(req)));
  } catch (err) {
    const status = err instanceof HttpError ? err.status : 500;
    if (status === 500) console.error(err && err.stack ? err.stack : err);
    return json_({ ok: false, status: status, error: status === 500 ? 'خطای سرور: ' + (err && err.message ? err.message : err) : err.message });
  }
}

function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function handle_(req) {
  const method = String(req.method || 'GET').toUpperCase();
  const full = String(req.path || '');
  const qi = full.indexOf('?');
  const path = qi >= 0 ? full.slice(0, qi) : full;
  const query = {};
  if (qi >= 0) full.slice(qi + 1).split('&').forEach(function (p) {
    if (!p) return;
    const i = p.indexOf('=');
    query[decodeURIComponent(i >= 0 ? p.slice(0, i) : p)] = decodeURIComponent(i >= 0 ? p.slice(i + 1) : '');
  });

  let match = null;
  for (let i = 0; i < ROUTES.length && !match; i++) {
    const r = ROUTES[i];
    if (r.method !== method) continue;
    const m = path.match(r.re);
    if (m) match = { r: r, m: m };
  }
  if (!match) throw new HttpError(404, 'مسیر پیدا نشد.');
  const params = {};
  match.r.keys.forEach(function (k, i) { params[k] = decodeURIComponent(match.m[i + 1]); });

  const write = method !== 'GET';
  const lock = write ? LockService.getScriptLock() : null;
  if (lock && !lock.tryLock(25000)) throw new HttpError(503, 'سامانه مشغول است؛ چند ثانیه بعد دوباره تلاش کنید.');
  try {
    let user = null;
    if (match.r.roles) {
      user = sessionUser_(req.token);
      if (!user) throw new HttpError(401, 'لطفاً دوباره وارد شوید.');
      if (user.must_change_password && ['/api/me', '/api/me/password', '/api/logout'].indexOf(path) < 0) {
        throw new HttpError(403, 'ابتدا رمز عبور خود را تغییر دهید.');
      }
      if (match.r.roles.indexOf(user.role) < 0) throw new HttpError(403, 'شما به این بخش دسترسی ندارید.');
    }
    const result = match.r.handler({ user: user, params: params, query: query, body: req.body || {} });
    if (result && result.__extra) { const extra = result.__extra; delete result.__extra; return Object.assign({ data: result.data }, extra); }
    return { data: result === undefined ? { ok: true } : result };
  } finally {
    if (lock) lock.releaseLock();
  }
}

/* ===================== ورود و حساب کاربری ===================== */

route_('POST', '/api/login', null, function (c) {
  const username = clean_(toEn_(c.body.username)).toLowerCase();
  const cache = CacheService.getScriptCache();
  const rk = 'lf_' + sha256_(username);
  const fails = Number(cache.get(rk) || 0);
  if (fails >= 10) throw new HttpError(429, 'تعداد تلاش‌های ناموفق زیاد بود؛ ۱۵ دقیقه دیگر دوباره امتحان کنید.');
  const u = all_('users').filter(function (x) { return x.username.toLowerCase() === username; })[0];
  if (!u || !verifyPassword_(String(c.body.password || ''), u.password_hash)) {
    cache.put(rk, String(fails + 1), 900);
    throw new HttpError(401, 'نام کاربری یا رمز عبور اشتباه است.');
  }
  if (!u.active) throw new HttpError(403, 'حساب شما غیرفعال است.');
  cache.remove(rk);
  const token = createSession_(u.id);
  audit_(u.id, 'ورود', '');
  return { data: { ok: true }, __extra: { token: token } };
});

route_('POST', '/api/logout', ALL, function (c) {
  CacheService.getScriptCache().remove('s_' + c.user.tokenHash);
  deleteWhere_('sessions', function (s) { return s.token_hash === c.user.tokenHash; });
  return { ok: true };
});

route_('GET', '/api/me', ALL, function (c) {
  const u = c.user;
  return {
    user: { id: u.id, username: u.username, full_name: u.full_name, role: u.role, must_change_password: u.must_change_password },
    today: J.today(),
    config: { durations: CONFIG.durations, maxDailyHours: CONFIG.maxDailyHours, firstYear: CONFIG.firstYear, worklogEditDays: CONFIG.worklogEditDays }
  };
});

route_('POST', '/api/me/password', ALL, function (c) {
  const u = byId_('users', c.user.id);
  if (!verifyPassword_(String(c.body.current || ''), u.password_hash)) throw bad_('رمز فعلی اشتباه است.');
  const next = checkNewPassword_(c.body.next);
  if (next === String(c.body.current)) throw bad_('رمز جدید باید با رمز فعلی فرق داشته باشد.');
  update_('users', u, { password_hash: hashPassword_(next), must_change_password: false });
  dropSessions_(u.id, c.user.tokenHash);
  audit_(u.id, 'تغییر رمز', '');
  return { ok: true };
});

/* ===================== داده‌های پایه ===================== */

route_('GET', '/api/projects/active', ALL, function () {
  return all_('projects').filter(function (p) { return p.status === 'active'; })
    .map(function (p) { return { id: p.id, code: p.code, title: p.title }; })
    .sort(function (a, b) { return a.title.localeCompare(b.title, 'fa'); });
});

route_('GET', '/api/categories', FINANCE, function () {
  return all_('categories').filter(function (x) { return x.active; }).map(function (x) { return { id: x.id, kind: x.kind, name: x.name }; });
});

/* ===================== ثبت کارکرد (کارشناس) ===================== */

function worklogEditable_(d) {
  if (!CONFIG.worklogEditDays) return { editable: true };
  const t = J.today();
  const age = J.j2d(t.jy, t.jm, t.jd) - J.j2d(d.jy, d.jm, d.jd);
  return age > CONFIG.worklogEditDays
    ? { editable: false, reason: 'مهلت ویرایش این تاریخ (' + CONFIG.worklogEditDays + ' روز) گذشته است؛ برای اصلاح با مدیر تماس بگیرید.' }
    : { editable: true };
}
function dayLogs_(userId, d) {
  return all_('work_logs').filter(function (w) { return w.user_id === userId && w.jy === d.jy && w.jm === d.jm && w.jd === d.jd; });
}

route_('GET', '/api/worklog', WORKERS, function (c) {
  const d = readDate_(c.query, true);
  const projects = {};
  all_('projects').forEach(function (p) { projects[p.id] = p; });
  const rows = dayLogs_(c.user.id, d).sort(function (a, b) { return a.slot - b.slot; }).map(function (w) {
    const p = projects[w.project_id] || {};
    return { activity: w.activity, project_id: w.project_id, status: w.status, hours: w.hours, project_title: p.title || '', project_status: p.status || '' };
  });
  return Object.assign({ date: d, rows: rows }, worklogEditable_(d));
});

route_('PUT', '/api/worklog', WORKERS, function (c) {
  const d = readDate_(c.body, false);
  const ed = worklogEditable_(d);
  if (!ed.editable) throw bad_(ed.reason);
  const input = Array.isArray(c.body.rows) ? c.body.rows : [];
  const old = dayLogs_(c.user.id, d);
  const oldProjects = old.map(function (r) { return r.project_id; });
  const rows = [];
  input.forEach(function (r) {
    const activity = clean_(r.activity), status = clean_(r.status);
    const projectId = r.project_id ? int_(r.project_id, 'پروژه') : null;
    const hours = Number(toEn_(r.hours));
    if (!activity && !projectId) return;
    const label = 'ردیف ' + (rows.length + 1);
    if (!activity) throw bad_('عنوان فعالیت ' + label + ' خالی است.');
    if (activity.length > 300) throw bad_('عنوان فعالیت ' + label + ' خیلی طولانی است.');
    if (!projectId) throw bad_('پروژه ' + label + ' انتخاب نشده.');
    if (CONFIG.durations.indexOf(hours) < 0) throw bad_('مدت زمان ' + label + ' را انتخاب کنید.');
    if (status !== 'in_progress' && status !== 'done') throw bad_('وضعیت ' + label + ' را انتخاب کنید.');
    const p = byId_('projects', projectId);
    if (!p) throw bad_('پروژه ' + label + ' پیدا نشد.');
    // پروژه غیرفعال فقط وقتی پذیرفته می‌شود که در گزارش قبلی همین روز بوده باشد
    if (p.status !== 'active' && oldProjects.indexOf(p.id) < 0) throw bad_('پروژه «' + p.title + '» فعال نیست.');
    rows.push({ activity: activity, project_id: projectId, status: status, hours: hours });
  });
  if (!rows.length && !old.length) throw bad_('هیچ فعالیتی وارد نشده است.');
  const hours = sum_(rows, function (r) { return r.hours; });
  if (hours > CONFIG.maxDailyHours) throw bad_('جمع ساعت‌های این روز ' + hours + ' ساعت است؛ حداکثر ' + CONFIG.maxDailyHours + ' ساعت در روز مجاز است.');
  deleteWhere_('work_logs', function (w) { return w.user_id === c.user.id && w.jy === d.jy && w.jm === d.jm && w.jd === d.jd; });
  const now = nowIso_();
  rows.forEach(function (r, i) {
    insert_('work_logs', { user_id: c.user.id, jy: d.jy, jm: d.jm, jd: d.jd, slot: i, activity: r.activity, project_id: r.project_id, status: r.status, hours: r.hours, updated_at: now });
  });
  audit_(c.user.id, rows.length ? 'ثبت کارکرد' : 'حذف کارکرد روز', d.key + ' | ' + rows.length + ' فعالیت | ' + hours + ' ساعت');
  return { count: rows.length, hours: hours, date: d };
});

route_('GET', '/api/worklog/month', WORKERS, function (c) {
  const jy = int_(c.query.jy, 'سال'), jm = int_(c.query.jm, 'ماه', { min: 1, max: 12 });
  const logs = all_('work_logs').filter(function (w) { return w.user_id === c.user.id && w.jy === jy && w.jm === jm; });
  const days = {}, byP = {};
  const titles = {};
  all_('projects').forEach(function (p) { titles[p.id] = p.title; });
  logs.forEach(function (w) {
    days[w.jd] = (days[w.jd] || 0) + w.hours;
    const t = titles[w.project_id] || '?';
    byP[t] = (byP[t] || 0) + w.hours;
  });
  return {
    days: Object.keys(days).map(function (k) { return { jd: Number(k), hours: days[k] }; }).sort(function (a, b) { return a.jd - b.jd; }),
    byProject: Object.keys(byP).map(function (k) { return { title: k, hours: byP[k] }; }).sort(function (a, b) { return b.hours - a.hours; }),
    total: sum_(logs, function (w) { return w.hours; })
  };
});

/* ===================== هزینه و درآمد (حسابدار و مدیر) ===================== */

const EXPENSE_KINDS = { general: 'عمومی', project: 'اختصاصی پروژه', salary: 'حقوق ماهانه' };
const INCOME_KINDS = { contract: 'عمومی (قرارداد)', project: 'اختصاصی پروژه' };
const REC_STATUS = { pending: 'در انتظار تایید', approved: 'تایید شده', rejected: 'رد شده' };

function activeProject_(id) {
  const p = byId_('projects', int_(id, 'پروژه'));
  if (!p) throw bad_('پروژه پیدا نشد.');
  if (p.status !== 'active') throw bad_('پروژه «' + p.title + '» فعال نیست.');
  return p;
}

route_('POST', '/api/expenses', FINANCE, function (c) {
  const b = c.body, d = readDate_(b, false), kind = clean_(b.kind);
  if (kind !== 'general' && kind !== 'project') throw bad_('نوع هزینه را انتخاب کنید.');
  const cat = byId_('categories', int_(b.category_id, 'دسته هزینه'));
  if (!cat || !cat.active) throw bad_('دسته هزینه پیدا نشد یا غیرفعال است.');
  if (cat.kind !== kind) throw bad_('دسته «' + cat.name + '» مربوط به نوع «' + EXPENSE_KINDS[cat.kind] + '» است.');
  const projectId = kind === 'project' ? activeProject_(b.project_id).id : null;
  const amount = money_(b.amount);
  const note = text_(b.note, 'توضیح', { max: 500, required: false });
  const isAdmin = c.user.role === 'admin';
  const r = insert_('expenses', { jy: d.jy, jm: d.jm, jd: d.jd, kind: kind, category: cat.name, project_id: projectId, amount: amount, note: note,
    created_by: c.user.id, status: isAdmin ? 'approved' : 'pending', decided_by: isAdmin ? c.user.id : null, decided_at: isAdmin ? nowIso_() : '',
    decision_note: '', salary_period: '', created_at: nowIso_() });
  audit_(c.user.id, 'ثبت هزینه', d.key + ' | ' + cat.name + ' | ' + amount);
  return { id: r.id, status: r.status };
});

route_('POST', '/api/incomes', FINANCE, function (c) {
  const b = c.body, d = readDate_(b, false), kind = clean_(b.kind);
  if (!INCOME_KINDS[kind]) throw bad_('نوع درآمد را انتخاب کنید.');
  const p = activeProject_(b.project_id);
  const amount = money_(b.amount);
  const note = text_(b.note, 'توضیح', { max: 500, required: false });
  const isAdmin = c.user.role === 'admin';
  const r = insert_('incomes', { jy: d.jy, jm: d.jm, jd: d.jd, kind: kind, project_id: p.id, amount: amount, note: note, created_by: c.user.id,
    status: isAdmin ? 'approved' : 'pending', decided_by: isAdmin ? c.user.id : null, decided_at: isAdmin ? nowIso_() : '', decision_note: '', created_at: nowIso_() });
  audit_(c.user.id, 'ثبت درآمد', d.key + ' | ' + p.title + ' | ' + amount);
  return { id: r.id, status: r.status };
});

function lookups_() {
  const titles = {}, names = {};
  all_('projects').forEach(function (p) { titles[p.id] = p.title; });
  all_('users').forEach(function (u) { names[u.id] = u.full_name; });
  return { titles: titles, names: names };
}
function recordRow_(r, type, lk) {
  return {
    type: type, id: r.id, date: J.key(r.jy, r.jm, r.jd), kind: r.kind,
    kind_label: type === 'expense' ? EXPENSE_KINDS[r.kind] : INCOME_KINDS[r.kind],
    category: r.category || '', project: r.project_id ? (lk.titles[r.project_id] || '') : '', amount: r.amount, note: r.note,
    status: r.status, decision_note: r.decision_note || '', created_by: lk.names[r.created_by] || '', created_at: isoLabel_(r.created_at)
  };
}

route_('GET', '/api/my-records', FINANCE, function (c) {
  const lk = lookups_();
  const exp = all_('expenses').filter(function (r) { return r.created_by === c.user.id && r.kind !== 'salary'; }).map(function (r) { return recordRow_(r, 'expense', lk); });
  const inc = all_('incomes').filter(function (r) { return r.created_by === c.user.id; }).map(function (r) { return recordRow_(r, 'income', lk); });
  return exp.concat(inc).sort(function (a, b) { return b.created_at.localeCompare(a.created_at) || b.id - a.id; }).slice(0, 100);
});

route_('DELETE', '/api/records/:type/:id', FINANCE, function (c) {
  const t = c.params.type === 'expense' ? 'expenses' : c.params.type === 'income' ? 'incomes' : null;
  if (!t) throw bad_('نوع رکورد معتبر نیست.');
  const id = int_(c.params.id, 'شناسه');
  const r = byId_(t, id);
  if (!r) throw new HttpError(404, 'رکورد پیدا نشد.');
  if (r.kind === 'salary') throw bad_('ردیف حقوق را از بخش «حقوق» دوباره محاسبه و ثبت کنید.');
  if (c.user.role !== 'admin' && (r.created_by !== c.user.id || r.status !== 'pending')) {
    throw new HttpError(403, 'فقط ثبت‌های خودتان را که هنوز تایید نشده‌اند می‌توانید حذف کنید.');
  }
  deleteWhere_(t, function (x) { return x.id === id; });
  audit_(c.user.id, 'حذف ' + (t === 'expenses' ? 'هزینه' : 'درآمد'), J.key(r.jy, r.jm, r.jd) + ' | ' + r.amount + ' | وضعیت: ' + r.status);
  return { ok: true };
});

/* ===================== مدیر: کاربران ===================== */

route_('GET', '/api/admin/users', ADMIN, function () {
  const t = J.today();
  const hours = {};
  all_('work_logs').forEach(function (w) { if (w.jy === t.jy && w.jm === t.jm) hours[w.user_id] = (hours[w.user_id] || 0) + w.hours; });
  const order = { admin: 0, accountant: 1, employee: 2 };
  return all_('users').map(function (u) {
    return { id: u.id, username: u.username, full_name: u.full_name, role: u.role, active: u.active, monthly_salary: u.monthly_salary || 0,
      must_change_password: u.must_change_password, month_hours: hours[u.id] || 0 };
  }).sort(function (a, b) { return (b.active - a.active) || (order[a.role] - order[b.role]) || a.full_name.localeCompare(b.full_name, 'fa'); });
});

function readUserFields_(b, partial) {
  const out = {};
  if (!partial || b.full_name !== undefined) out.full_name = text_(b.full_name, 'نام کامل', { max: 100 });
  if (!partial || b.role !== undefined) {
    out.role = clean_(b.role);
    if (['admin', 'accountant', 'employee', 'manager'].indexOf(out.role) < 0) throw bad_('نقش کاربر معتبر نیست.');
  }
  if (!partial || b.monthly_salary !== undefined) out.monthly_salary = int_(b.monthly_salary || 0, 'حقوق ماهانه', { min: 0, max: 1e13 });
  return out;
}

route_('POST', '/api/admin/users', ADMIN, function (c) {
  const username = clean_(toEn_(c.body.username)).toLowerCase();
  if (!/^[a-z0-9._-]{3,32}$/.test(username)) throw bad_('نام کاربری باید ۳ تا ۳۲ حرف انگلیسی، عدد، نقطه، خط تیره یا زیرخط باشد.');
  if (all_('users').some(function (u) { return u.username.toLowerCase() === username; })) throw bad_('این نام کاربری قبلاً استفاده شده است.');
  const f = readUserFields_(c.body, false);
  const pw = checkNewPassword_(c.body.password);
  const r = insert_('users', { username: username, full_name: f.full_name, role: f.role, password_hash: hashPassword_(pw), active: true,
    monthly_salary: f.monthly_salary, must_change_password: true, created_at: nowIso_() });
  audit_(c.user.id, 'افزودن کاربر', username + ' | ' + f.full_name + ' | ' + f.role);
  return { id: r.id };
});

route_('PUT', '/api/admin/users/:id', ADMIN, function (c) {
  const id = int_(c.params.id, 'شناسه');
  const u = byId_('users', id);
  if (!u) throw new HttpError(404, 'کاربر پیدا نشد.');
  const f = readUserFields_(c.body, true);
  const active = c.body.active === undefined ? u.active : !!c.body.active;
  if (id === c.user.id && (!active || (f.role && f.role !== 'admin'))) throw bad_('نمی‌توانید حساب مدیریت خودتان را غیرفعال کنید یا نقشش را تغییر دهید.');
  const patch = { active: active };
  if (f.full_name !== undefined) patch.full_name = f.full_name;
  if (f.role !== undefined) patch.role = f.role;
  if (f.monthly_salary !== undefined) patch.monthly_salary = f.monthly_salary;
  update_('users', u, patch);
  if (!active || (f.role && f.role !== u.role)) dropSessions_(id, null);
  audit_(c.user.id, 'ویرایش کاربر', u.username + ' | نقش: ' + (f.role || u.role) + ' | فعال: ' + (active ? 'بله' : 'خیر') +
    (f.monthly_salary !== undefined && f.monthly_salary !== u.monthly_salary ? ' | حقوق: ' + u.monthly_salary + ' ← ' + f.monthly_salary : ''));
  return { ok: true };
});

route_('POST', '/api/admin/users/:id/password', ADMIN, function (c) {
  const id = int_(c.params.id, 'شناسه');
  const u = byId_('users', id);
  if (!u) throw new HttpError(404, 'کاربر پیدا نشد.');
  const pw = checkNewPassword_(c.body.password);
  update_('users', u, { password_hash: hashPassword_(pw), must_change_password: id !== c.user.id });
  if (id !== c.user.id) dropSessions_(id, null);
  audit_(c.user.id, 'تغییر رمز کاربر', u.username);
  return { ok: true };
});

/* ===================== مدیر: پروژه‌ها ===================== */

route_('GET', '/api/admin/projects', ADMIN, function () {
  const hours = {};
  all_('work_logs').forEach(function (w) { hours[w.project_id] = (hours[w.project_id] || 0) + w.hours; });
  const order = { active: 0, stopped: 1, done: 2 };
  return all_('projects').map(function (p) {
    return { id: p.id, code: p.code, title: p.title, start_date: p.start_date, end_date: p.end_date, status: p.status,
      contract_amount: p.contract_amount || 0, budget_amount: p.budget_amount || 0, installments: p.installments || 0,
      payment_terms: p.payment_terms || '', total_hours: hours[p.id] || 0 };
  }).sort(function (a, b) { return (order[a.status] - order[b.status]) || b.id - a.id; });
});

function assertUniqueTitle_(title, exceptId) {
  const k = normKey_(title);
  const dup = all_('projects').filter(function (p) { return p.id !== exceptId && normKey_(p.title) === k; })[0];
  if (dup) throw bad_('پروژه‌ای با عنوان «' + dup.title + '» از قبل وجود دارد.');
}

route_('POST', '/api/admin/projects', ADMIN, function (c) {
  const title = text_(c.body.title, 'عنوان پروژه', { max: 150 });
  assertUniqueTitle_(title, null);
  const max = all_('projects').reduce(function (m, r) { const x = String(r.code).match(/^P(\d+)$/i); return x ? Math.max(m, Number(x[1])) : m; }, 0);
  const code = 'P' + String(max + 1).padStart(3, '0');
  const t = J.today();
  const b = c.body;
  const r = insert_('projects', { code: code, title: title,
    start_date: b.start_date ? dateText_(b.start_date, 'تاریخ قرارداد') : J.key(t.jy, t.jm, t.jd),
    end_date: dateText_(b.end_date, 'تاریخ پایان قرارداد', true), status: 'active',
    contract_amount: int_(b.contract_amount || 0, 'مبلغ قرارداد', { min: 0, max: 1e14 }),
    budget_amount: int_(b.budget_amount || 0, 'بودجه اختصاصی', { min: 0, max: 1e14 }), created_at: nowIso_(),
    installments: int_(b.installments || 0, 'تعداد اقساط', { min: 0, max: 120 }),
    payment_terms: text_(b.payment_terms, 'شرایط پرداخت', { max: 500, required: false }) });
  audit_(c.user.id, 'افزودن پروژه', code + ' | ' + title);
  return { id: r.id, code: code };
});

route_('PUT', '/api/admin/projects/:id', ADMIN, function (c) {
  const id = int_(c.params.id, 'شناسه');
  const p = byId_('projects', id);
  if (!p) throw new HttpError(404, 'پروژه پیدا نشد.');
  const b = c.body;
  const title = b.title !== undefined ? text_(b.title, 'عنوان پروژه', { max: 150 }) : p.title;
  if (title !== p.title) assertUniqueTitle_(title, id);
  const status = b.status !== undefined ? clean_(b.status) : p.status;
  if (['active', 'done', 'stopped'].indexOf(status) < 0) throw bad_('وضعیت پروژه معتبر نیست.');
  const t = J.today();
  let end = b.end_date !== undefined ? dateText_(b.end_date, 'تاریخ پایان قرارداد', true) : p.end_date;
  // اگر پروژه پایان‌یافته شد و تاریخ پایان ندارد، امروز ثبت می‌شود
  if (status === 'done' && !end) end = J.key(t.jy, t.jm, t.jd);
  update_('projects', p, {
    title: title, status: status, end_date: end,
    start_date: b.start_date !== undefined ? dateText_(b.start_date, 'تاریخ قرارداد') : p.start_date,
    contract_amount: b.contract_amount !== undefined ? int_(b.contract_amount || 0, 'مبلغ قرارداد', { min: 0, max: 1e14 }) : p.contract_amount,
    budget_amount: b.budget_amount !== undefined ? int_(b.budget_amount || 0, 'بودجه اختصاصی', { min: 0, max: 1e14 }) : p.budget_amount,
    installments: b.installments !== undefined ? int_(b.installments || 0, 'تعداد اقساط', { min: 0, max: 120 }) : p.installments,
    payment_terms: b.payment_terms !== undefined ? text_(b.payment_terms, 'شرایط پرداخت', { max: 500, required: false }) : p.payment_terms
  });
  audit_(c.user.id, 'ویرایش پروژه', p.code + ' | ' + title + ' | ' + status);
  return { ok: true };
});

/* ===================== مدیر: دسته‌های هزینه ===================== */

route_('GET', '/api/admin/categories', ADMIN, function () {
  return all_('categories').map(function (x) { return { id: x.id, kind: x.kind, name: x.name, active: x.active }; })
    .sort(function (a, b) { return a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name, 'fa'); });
});

route_('POST', '/api/admin/categories', ADMIN, function (c) {
  const kind = clean_(c.body.kind);
  if (kind !== 'general' && kind !== 'project') throw bad_('نوع دسته معتبر نیست.');
  const name = text_(c.body.name, 'نام دسته', { max: 80 });
  if (normKey_(name) === normKey_('حقوق و دستمزد')) throw bad_('حقوق از بخش «حقوق» ثبت می‌شود؛ این دسته لازم نیست.');
  if (all_('categories').some(function (x) { return x.kind === kind && normKey_(x.name) === normKey_(name); })) throw bad_('این دسته وجود دارد.');
  insert_('categories', { kind: kind, name: name, active: true });
  audit_(c.user.id, 'افزودن دسته هزینه', EXPENSE_KINDS[kind] + ' | ' + name);
  return { ok: true };
});

route_('PUT', '/api/admin/categories/:id', ADMIN, function (c) {
  const x = byId_('categories', int_(c.params.id, 'شناسه'));
  if (!x) throw new HttpError(404, 'دسته پیدا نشد.');
  const active = c.body.active === undefined ? x.active : !!c.body.active;
  update_('categories', x, { active: active });
  audit_(c.user.id, 'ویرایش دسته هزینه', x.name + ' | فعال: ' + (active ? 'بله' : 'خیر'));
  return { ok: true };
});

/* ===================== مدیر: تایید رکوردها ===================== */

route_('GET', '/api/admin/pending', ADMIN, function () {
  const lk = lookups_();
  const exp = all_('expenses').filter(function (r) { return r.status === 'pending'; }).map(function (r) { return recordRow_(r, 'expense', lk); });
  const inc = all_('incomes').filter(function (r) { return r.status === 'pending'; }).map(function (r) { return recordRow_(r, 'income', lk); });
  return exp.concat(inc).sort(function (a, b) { return a.date.localeCompare(b.date) || a.id - b.id; });
});

route_('POST', '/api/admin/records/:type/:id/decision', ADMIN, function (c) {
  const t = c.params.type === 'expense' ? 'expenses' : c.params.type === 'income' ? 'incomes' : null;
  if (!t) throw bad_('نوع رکورد معتبر نیست.');
  const decision = clean_(c.body.decision);
  if (decision !== 'approved' && decision !== 'rejected') throw bad_('تصمیم معتبر نیست.');
  const r = byId_(t, int_(c.params.id, 'شناسه'));
  if (!r) throw new HttpError(404, 'رکورد پیدا نشد.');
  update_(t, r, { status: decision, decided_by: c.user.id, decided_at: nowIso_(), decision_note: text_(c.body.note, 'توضیح', { max: 300, required: false }) });
  audit_(c.user.id, (decision === 'approved' ? 'تایید ' : 'رد ') + (t === 'expenses' ? 'هزینه' : 'درآمد'), J.key(r.jy, r.jm, r.jd) + ' | ' + r.amount);
  return { ok: true };
});

/* ===================== مدیر: گزارش کارکرد ===================== */

function worklogRows_(q) {
  const p = readPeriod_(q, false);
  const uid = q.user_id ? int_(q.user_id, 'کاربر') : null, pid = q.project_id ? int_(q.project_id, 'پروژه') : null;
  const users = {}, projects = {};
  all_('users').forEach(function (u) { users[u.id] = u; });
  all_('projects').forEach(function (x) { projects[x.id] = x; });
  return all_('work_logs').filter(function (w) { return inPeriod_(w, p) && (!uid || w.user_id === uid) && (!pid || w.project_id === pid); })
    .map(function (w) {
      const u = users[w.user_id] || {}, pr = projects[w.project_id] || {};
      return { jy: w.jy, jm: w.jm, jd: w.jd, slot: w.slot, activity: w.activity, status: w.status, hours: w.hours,
        full_name: u.full_name || '?', code: pr.code || '', title: pr.title || '?' };
    })
    .sort(function (a, b) { return (a.jy - b.jy) || (a.jm - b.jm) || (a.jd - b.jd) || a.full_name.localeCompare(b.full_name, 'fa') || (a.slot - b.slot); });
}
function groupSum_(rows, keyFn) {
  const m = {};
  rows.forEach(function (r) { const k = keyFn(r); m[k] = (m[k] || 0) + r.hours; });
  return Object.keys(m).map(function (k) { return { name: k, hours: m[k] }; }).sort(function (a, b) { return b.hours - a.hours; });
}

route_('GET', '/api/admin/worklogs', ADMIN, function (c) {
  const rows = worklogRows_(c.query);
  return {
    total: sum_(rows, function (r) { return r.hours; }), count: rows.length,
    byProject: groupSum_(rows, function (r) { return r.title; }), byUser: groupSum_(rows, function (r) { return r.full_name; }),
    rows: rows.slice(-2000).map(function (r) {
      return { date: J.key(r.jy, r.jm, r.jd), user: r.full_name, activity: r.activity, code: r.code, project: r.title, status: r.status, hours: r.hours };
    }),
    truncated: rows.length > 2000
  };
});

/* ===================== مدیر: حقوق ===================== */

function computeSalary_(jy, jm) {
  const titles = {};
  all_('projects').forEach(function (p) { titles[p.id] = p.title; });
  const byUser = {};
  all_('work_logs').forEach(function (w) {
    if (w.jy !== jy || w.jm !== jm) return;
    if (!byUser[w.user_id]) byUser[w.user_id] = { total: 0, projects: {} };
    byUser[w.user_id].total += w.hours;
    byUser[w.user_id].projects[w.project_id] = (byUser[w.user_id].projects[w.project_id] || 0) + w.hours;
  });
  const people = [], missing = [], agg = {};
  let total = 0, general = 0;
  all_('users').forEach(function (u) {
    const e = byUser[u.id], h = e ? e.total : 0, salary = u.monthly_salary || 0;
    if (h > 0 && !salary) missing.push(u.full_name);
    if (!salary) return;
    // کاربر غیرفعال فقط اگر در همان ماه ساعت کاری داشته باشد (ماه آخر همکاری)
    if (!u.active && h <= 0) return;
    total += salary;
    people.push({ name: u.full_name, salary: salary, hours: h, active: u.active, general: h <= 0 });
    if (h <= 0) { general += salary; return; }
    Object.keys(e.projects).forEach(function (pid) {
      if (!agg[pid]) agg[pid] = { project_id: Number(pid), title: titles[pid] || '?', hours: 0, salary: 0, people: {} };
      agg[pid].hours += e.projects[pid];
      agg[pid].salary += (e.projects[pid] / h) * salary;
      agg[pid].people[u.id] = true;
    });
  });
  const byProject = Object.keys(agg).map(function (k) {
    const a = agg[k];
    return { project_id: a.project_id, title: a.title, hours: a.hours, salary: Math.round(a.salary), count: Object.keys(a.people).length };
  }).sort(function (a, b) { return b.salary - a.salary; });
  // اختلاف رند کردن به یک ردیف اضافه می‌شود تا جمع ردیف‌ها دقیقاً برابر کل باشد
  const diff = total - (general + sum_(byProject, function (p) { return p.salary; }));
  if (diff) { if (general > 0 || !byProject.length) general += diff; else byProject[0].salary += diff; }
  const period = jy + '-' + jm;
  const committed = all_('expenses').filter(function (r) { return r.kind === 'salary' && r.salary_period === period; });
  return { jy: jy, jm: jm, people: people, byProject: byProject, general: general, total: total, missing: missing,
    committed: { amount: sum_(committed, function (r) { return r.amount; }), rows: committed.length } };
}

route_('GET', '/api/admin/salary', ADMIN, function (c) {
  return computeSalary_(int_(c.query.jy, 'سال', { min: 1300, max: 1500 }), int_(c.query.jm, 'ماه', { min: 1, max: 12 }));
});

route_('POST', '/api/admin/salary', ADMIN, function (c) {
  const jy = int_(c.body.jy, 'سال', { min: 1300, max: 1500 }), jm = int_(c.body.jm, 'ماه', { min: 1, max: 12 });
  const s = computeSalary_(jy, jm);
  if (!s.total) throw bad_('مجموع حقوق صفر است؛ ابتدا حقوق ماهانه کاربران را در بخش «کاربران» وارد کنید.');
  const period = jy + '-' + jm, now = nowIso_();
  deleteWhere_('expenses', function (r) { return r.kind === 'salary' && r.salary_period === period; });
  let n = 0;
  const base = { jy: jy, jm: jm, jd: 1, kind: 'salary', category: 'حقوق و دستمزد', created_by: c.user.id, status: 'approved',
    decided_by: c.user.id, decided_at: now, decision_note: '', salary_period: period, created_at: now };
  s.byProject.forEach(function (p) {
    if (p.salary <= 0) return;
    insert_('expenses', Object.assign({}, base, { project_id: p.project_id, amount: p.salary, note: 'توزیع حقوق ' + jm + '/' + jy + ' (' + p.hours + ' ساعت)' }));
    n++;
  });
  if (s.general > 0) {
    insert_('expenses', Object.assign({}, base, { project_id: null, amount: s.general, note: 'حقوق پرسنل بدون ساعت ثبت‌شده ' + jm + '/' + jy }));
    n++;
  }
  audit_(c.user.id, 'ثبت حقوق ماهانه', period + ' | ' + n + ' ردیف | ' + s.total);
  return { rows: n, total: s.total };
});

/* ===================== مدیر: گزارش‌های مالی ===================== */

route_('GET', '/api/admin/finance', ADMIN, function (c) {
  const p = readPeriod_(c.query, false), kind = clean_(c.query.kind);
  const lk = lookups_();
  const expenses = all_('expenses').filter(function (r) { return r.status === 'approved' && inPeriod_(r, p) && (!kind || r.kind === kind); }).sort(byDate_);
  const incomes = all_('incomes').filter(function (r) { return r.status === 'approved' && inPeriod_(r, p); }).sort(byDate_);
  const totalExp = sum_(expenses, function (r) { return r.amount; }), totalInc = sum_(incomes, function (r) { return r.amount; });
  const proj = {};
  const bucket = function (pid) {
    const k = pid || 0;
    if (!proj[k]) proj[k] = { key: k, title: pid ? (lk.titles[pid] || '?') : 'عمومی (بدون پروژه)', income: 0, expense: 0 };
    return proj[k];
  };
  incomes.forEach(function (r) { bucket(r.project_id).income += r.amount; });
  expenses.forEach(function (r) { bucket(r.project_id).expense += r.amount; });
  const byProject = Object.keys(proj).map(function (k) { return proj[k]; })
    .sort(function (a, b) { return ((a.key === 0) - (b.key === 0)) || ((b.income - b.expense) - (a.income - a.expense)); })
    .map(function (v) { return { title: v.title, income: v.income, expense: v.expense, profit: v.income - v.expense }; });
  const cats = {};
  expenses.forEach(function (r) { cats[r.category] = (cats[r.category] || 0) + r.amount; });
  return {
    totals: { income: totalInc, expense: totalExp, profit: totalInc - totalExp },
    byProject: byProject,
    byCategory: Object.keys(cats).map(function (k) { return { name: k, amount: cats[k] }; }).sort(function (a, b) { return b.amount - a.amount; }),
    expenses: expenses.slice(-1000).map(function (r) { return recordRow_(r, 'expense', lk); }),
    incomes: incomes.slice(-1000).map(function (r) { return recordRow_(r, 'income', lk); })
  };
});
function byDate_(a, b) { return (a.jy - b.jy) || (a.jm - b.jm) || (a.jd - b.jd) || (a.id - b.id); }

route_('GET', '/api/admin/budget', ADMIN, function () {
  const exp = all_('expenses').filter(function (r) { return r.status === 'approved' && r.project_id; });
  const inc = all_('incomes').filter(function (r) { return r.status === 'approved'; });
  const hrs = {};
  all_('work_logs').forEach(function (w) { hrs[w.project_id] = (hrs[w.project_id] || 0) + w.hours; });
  return all_('projects').slice().sort(function (a, b) { return ((a.status === 'active' ? 0 : 1) - (b.status === 'active' ? 0 : 1)) || b.id - a.id; })
    .map(function (p) {
      const pe = sum_(exp.filter(function (r) { return r.project_id === p.id && r.kind === 'project'; }), function (r) { return r.amount; });
      const se = sum_(exp.filter(function (r) { return r.project_id === p.id && r.kind === 'salary'; }), function (r) { return r.amount; });
      const income = sum_(inc.filter(function (r) { return r.project_id === p.id; }), function (r) { return r.amount; });
      const contract = p.contract_amount || 0, budget = p.budget_amount || 0;
      return { code: p.code, title: p.title, status: p.status, start_date: p.start_date, end_date: p.end_date,
        installments: p.installments || 0, payment_terms: p.payment_terms || '', contract: contract, budget: budget, projectExp: pe, salaryExp: se, totalExp: pe + se,
        remaining: budget - (pe + se), income: income, receivable: contract - income, profit: income - (pe + se), hours: hrs[p.id] || 0 };
    });
});

route_('GET', '/api/admin/monthly', ADMIN, function (c) {
  const jy = int_(c.query.jy, 'سال', { min: 1300, max: 1500 });
  const exp = all_('expenses').filter(function (r) { return r.status === 'approved' && r.jy === jy; });
  const inc = all_('incomes').filter(function (r) { return r.status === 'approved' && r.jy === jy; });
  const logs = all_('work_logs').filter(function (w) { return w.jy === jy; });
  const v = function (arr, m, k) { return sum_(arr.filter(function (r) { return r.jm === m && (!k || r.kind === k); }), function (r) { return r.amount; }); };
  const out = [];
  for (let m = 1; m <= 12; m++) {
    const income = v(inc, m), expense = v(exp, m);
    out.push({ jm: m, month: J.MONTHS[m - 1], incomeContract: v(inc, m, 'contract'), incomeProject: v(inc, m, 'project'), income: income,
      expenseGeneral: v(exp, m, 'general'), expenseProject: v(exp, m, 'project'), expenseSalary: v(exp, m, 'salary'), expense: expense,
      profit: income - expense, hours: sum_(logs.filter(function (w) { return w.jm === m; }), function (w) { return w.hours; }) });
  }
  return out;
});

route_('GET', '/api/admin/summary', ADMIN, function () {
  const t = J.today();
  const logs = all_('work_logs').filter(function (w) { return w.jy === t.jy && w.jm === t.jm; });
  const employees = all_('users').filter(function (u) { return u.role === 'employee' && u.active; });
  const today = {};
  logs.forEach(function (w) { if (w.jd === t.jd) today[w.user_id] = true; });
  const inc = sum_(all_('incomes').filter(function (r) { return r.status === 'approved' && r.jy === t.jy && r.jm === t.jm; }), function (r) { return r.amount; });
  const exp = sum_(all_('expenses').filter(function (r) { return r.status === 'approved' && r.jy === t.jy && r.jm === t.jm; }), function (r) { return r.amount; });
  const titles = {};
  all_('projects').forEach(function (p) { titles[p.id] = p.title; });
  return {
    today: t,
    monthHours: sum_(logs, function (w) { return w.hours; }),
    activeProjects: all_('projects').filter(function (p) { return p.status === 'active'; }).length,
    activeEmployees: employees.length,
    notLoggedToday: employees.filter(function (u) { return !today[u.id]; }).map(function (u) { return u.full_name; }),
    pending: all_('expenses').filter(function (r) { return r.status === 'pending'; }).length + all_('incomes').filter(function (r) { return r.status === 'pending'; }).length,
    month: { income: inc, expense: exp, profit: inc - exp },
    topProjects: groupSum_(logs.map(function (w) { return { title: titles[w.project_id] || '?', hours: w.hours }; }), function (r) { return r.title; }).slice(0, 8)
  };
});

route_('GET', '/api/admin/audit', ADMIN, function (c) {
  const limit = Math.min(int_(c.query.limit || 200, 'تعداد', { min: 1, max: 1000 }), 1000);
  const names = lookups_().names;
  return all_('audit_log').slice(-limit).reverse()
    .map(function (a) { return { at: isoLabel_(a.at), user: names[a.user_id] || '—', action: a.action, details: a.details }; });
});

/* ===================== امور محوله (کار از طرف مدیر به کارشناس) ===================== */

const ASSIGN_URGENCY = { high: 'فوری', medium: 'عادی', low: 'کم' };
const ASSIGN_STATUS = { new: 'جدید', seen: 'دیده شد', in_progress: 'در حال انجام', done: 'انجام شد', cancelled: 'لغو شد' };

function parseFiles_(v) { try { const a = JSON.parse(v || '[]'); return Array.isArray(a) ? a : []; } catch (_) { return []; } }
function assignmentsFolder_() {
  const id = PROPS.getProperty('ASSIGN_FOLDER_ID');
  if (id) { try { return DriveApp.getFolderById(id); } catch (_) { /* rebuild */ } }
  const parentId = PROPS.getProperty('FOLDER_ID');
  const parent = parentId ? DriveApp.getFolderById(parentId) : DriveApp.getRootFolder();
  const f = parent.createFolder('HR Panel — فایل‌های امور محوله');
  PROPS.setProperty('ASSIGN_FOLDER_ID', f.getId());
  return f;
}
function assignmentRow_(a, names) {
  return {
    id: a.id, user_id: a.user_id, assignee: names[a.user_id] || '?', title: a.title, description: a.description,
    urgency: a.urgency, urgency_label: ASSIGN_URGENCY[a.urgency] || a.urgency, due_date: a.due_date || '',
    status: a.status, status_label: ASSIGN_STATUS[a.status] || a.status, source: a.source || '',
    created_by: names[a.created_by] || '', created_at: isoLabel_(a.created_at), done_note: a.done_note || '', done_at: isoLabel_(a.done_at),
    files: parseFiles_(a.files)
  };
}

// مدیر: کار جدید را به یک کارشناس محول می‌کند
route_('POST', '/api/admin/assignments', MGMT, function (c) {
  const b = c.body;
  const uid = int_(b.user_id, 'کارشناس');
  const u = byId_('users', uid);
  if (!u || !u.active) throw bad_('کارشناس انتخاب‌شده پیدا نشد یا غیرفعال است.');
  const urgency = clean_(b.urgency) || 'medium';
  if (!ASSIGN_URGENCY[urgency]) throw bad_('فوریت معتبر نیست.');
  const r = insert_('assignments', {
    user_id: uid, title: text_(b.title, 'عنوان کار', { max: 200 }),
    description: text_(b.description, 'شرح کار', { max: 4000, required: false }),
    urgency: urgency, due_date: dateText_(b.due_date, 'مهلت انجام', true),
    status: 'new', source: text_(b.source, 'منبع', { max: 500, required: false }),
    created_by: c.user.id, created_at: nowIso_(), done_note: '', done_at: ''
  });
  audit_(c.user.id, 'محول کردن کار', u.full_name + ' | ' + r.title);
  return { id: r.id };
});

// مدیر و مدیر پیگیری: فهرست ساده‌ی کارشناس‌ها برای سپردن کار (بدون حقوق)
route_('GET', '/api/assignable-users', MGMT, function () {
  return all_('users').filter(function (u) { return u.active && (u.role === 'employee' || u.role === 'accountant'); })
    .map(function (u) { return { id: u.id, full_name: u.full_name, role: u.role }; })
    .sort(function (a, b) { return a.full_name.localeCompare(b.full_name, 'fa'); });
});

// مدیر: فهرست همه‌ی کارهای محول‌شده
route_('GET', '/api/admin/assignments', ADMIN, function (c) {
  const names = lookups_().names;
  const uid = c.query.user_id ? int_(c.query.user_id, 'کارشناس') : null;
  const st = clean_(c.query.status);
  return all_('assignments')
    .filter(function (a) { return (!uid || a.user_id === uid) && (!st || a.status === st); })
    .map(function (a) { return assignmentRow_(a, names); })
    .sort(function (a, b) { return b.id - a.id; });
});

// مدیر: ویرایش یا لغو یک کار محول‌شده
route_('PUT', '/api/admin/assignments/:id', ADMIN, function (c) {
  const a = byId_('assignments', int_(c.params.id, 'شناسه'));
  if (!a) throw new HttpError(404, 'کار پیدا نشد.');
  const b = c.body, patch = {};
  if (b.title !== undefined) patch.title = text_(b.title, 'عنوان کار', { max: 200 });
  if (b.description !== undefined) patch.description = text_(b.description, 'شرح کار', { max: 4000, required: false });
  if (b.urgency !== undefined) { if (!ASSIGN_URGENCY[clean_(b.urgency)]) throw bad_('فوریت معتبر نیست.'); patch.urgency = clean_(b.urgency); }
  if (b.due_date !== undefined) patch.due_date = dateText_(b.due_date, 'مهلت انجام', true);
  if (b.status !== undefined) { if (!ASSIGN_STATUS[clean_(b.status)]) throw bad_('وضعیت معتبر نیست.'); patch.status = clean_(b.status); }
  update_('assignments', a, patch);
  audit_(c.user.id, 'ویرایش کار محول‌شده', a.title + (patch.status ? ' | وضعیت: ' + patch.status : ''));
  return { ok: true };
});

// کارشناس: کارهای محول‌شده به خودم
route_('GET', '/api/assignments', ALL, function (c) {
  const names = lookups_().names;
  const order = { new: 0, seen: 1, in_progress: 2, done: 3, cancelled: 4 };
  const urg = { high: 0, medium: 1, low: 2 };
  return all_('assignments').filter(function (a) { return a.user_id === c.user.id && a.status !== 'cancelled'; })
    .map(function (a) { return assignmentRow_(a, names); })
    .sort(function (a, b) {
      return (order[a.status] - order[b.status]) || (urg[a.urgency] - urg[b.urgency]) ||
        ((a.due_date || '9999').localeCompare(b.due_date || '9999')) || (b.id - a.id);
    });
});

// کارشناس: تعداد کارهای تازه و در جریان (برای نشان روی تب)
route_('GET', '/api/assignments/count', ALL, function (c) {
  const open = all_('assignments').filter(function (a) {
    return a.user_id === c.user.id && (a.status === 'new' || a.status === 'seen' || a.status === 'in_progress');
  });
  return { open: open.length, unseen: open.filter(function (a) { return a.status === 'new'; }).length };
});

// کارشناس: پیوست فایل به کار خودش (ذخیره در Drive)
route_('POST', '/api/assignments/:id/file', ALL, function (c) {
  const a = byId_('assignments', int_(c.params.id, 'شناسه'));
  if (!a) throw new HttpError(404, 'کار پیدا نشد.');
  if (a.user_id !== c.user.id) throw new HttpError(403, 'این کار برای شما نیست.');
  const name = text_(c.body.name, 'نام فایل', { max: 150 });
  const b64 = String(c.body.content || '').replace(/\s/g, '');
  if (!b64) throw bad_('فایل خالی است.');
  if (b64.length > 14000000) throw bad_('حجم فایل بیش از حد مجاز است (حداکثر حدود ۱۰ مگابایت).');
  const mime = clean_(c.body.mime) || 'application/octet-stream';
  const files = parseFiles_(a.files);
  if (files.length >= 10) throw bad_('حداکثر ۱۰ فایل برای هر کار مجاز است.');
  const blob = Utilities.newBlob(Utilities.base64Decode(b64), mime, name);
  const file = assignmentsFolder_().createFile(blob);
  try { file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (_) { /* ignore */ }
  files.push({ name: name, url: file.getUrl(), at: nowIso_() });
  update_('assignments', a, { files: JSON.stringify(files) });
  audit_(c.user.id, 'پیوست فایل به کار محول‌شده', a.title + ' | ' + name);
  return { files: files };
});

// کارشناس: تغییر وضعیت کار خودش
route_('POST', '/api/assignments/:id/status', ALL, function (c) {
  const a = byId_('assignments', int_(c.params.id, 'شناسه'));
  if (!a) throw new HttpError(404, 'کار پیدا نشد.');
  if (a.user_id !== c.user.id) throw new HttpError(403, 'این کار برای شما نیست.');
  const st = clean_(c.body.status);
  if (['seen', 'in_progress', 'done'].indexOf(st) < 0) throw bad_('وضعیت معتبر نیست.');
  const patch = { status: st };
  if (st === 'done') { patch.done_note = text_(c.body.note, 'توضیح', { max: 2000, required: false }); patch.done_at = nowIso_(); }
  update_('assignments', a, patch);
  audit_(c.user.id, 'به‌روزرسانی کار محول‌شده', a.title + ' | ' + st);
  return { ok: true };
});

/* ===================== واسطه‌ی GitHub برای مدیر پیگیری ===================== */
/* مدیر پیگیری یوزر/پسورد دارد و توکن GitHub دستش نیست؛ فقط کارهای مجاز از این‌جا رد می‌شود.
   توکن GitHub یک‌بار با تابع setGithubToken (در ویرایشگر) ذخیره می‌شود و کاربر هیچ‌وقت آن را نمی‌بیند. */

function ghFetch_(method, path, body) {
  const token = PROPS.getProperty('GH_PROXY_TOKEN');
  if (!token) return { status: 500, body: JSON.stringify({ message: 'توکن GitHub در سرور تنظیم نشده است؛ تابع setGithubToken را یک‌بار اجرا کنید.' }) };
  const opt = {
    method: method.toLowerCase(), muteHttpExceptions: true, contentType: 'application/json',
    headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'hr-panel-proxy' }
  };
  if (body !== null && body !== undefined && method !== 'GET') opt.payload = JSON.stringify(body);
  const res = UrlFetchApp.fetch('https://api.github.com' + path, opt);
  return { status: res.getResponseCode(), body: res.getContentText() };
}

// فقط این عملیات‌ها مجاز است؛ هر چیز دیگری (ویرایش ساختار، Workflow، فایل‌های .github و .claude و ...) رد می‌شود
function ghAllowed_(method, path) {
  const base = '/repos/' + GH_REPO;
  const clean = path.split('?')[0];
  if (clean !== base && clean.indexOf(base + '/') !== 0) return false;
  const rel = clean.slice(base.length);
  if (method === 'GET') return true; // خواندن امن است و ساختار را تغییر نمی‌دهد
  if (method === 'PUT' && /^\/pulls\/\d+\/merge$/.test(rel)) return true;              // تأیید خروجی
  if (method === 'POST' && /^\/issues\/\d+\/comments$/.test(rel)) return true;         // پاسخ / کامنت
  if (method === 'POST' && rel === '/issues') return true;                              // پروژه یا درخواست جدید
  if (method === 'PATCH' && /^\/issues\/\d+$/.test(rel)) return true;                   // بستن کار / برچسب
  if (method === 'POST' && /^\/actions\/workflows\/(agent|ceo)\.yml\/dispatches$/.test(rel)) return true; // اجرای ایجنت
  if (method === 'PUT' && /^\/contents\/projects\/[^/]+\/inputs\/.+$/.test(rel)) return true; // آپلود فایل فقط در inputs
  return false;
}

route_('POST', '/api/gh', MGMT, function (c) {
  const method = String(c.body.method || 'GET').toUpperCase();
  const path = String(c.body.path || '');
  if (!ghAllowed_(method, path)) throw new HttpError(403, 'این عملیات از این سطح دسترسی مجاز نیست.');
  const r = ghFetch_(method, path, c.body.body);
  if (method !== 'GET') audit_(c.user.id, 'عملیات GitHub', method + ' ' + path.split('?')[0].slice(('/repos/' + GH_REPO).length));
  return { status: r.status, body: r.body };
});

// یک‌بار در ویرایشگر اجرا کنید: توکن را این‌جا بگذارید، Run بزنید، بعد از کد پاکش کنید.
function setGithubToken() {
  const TOKEN = '';
  if (!TOKEN) { console.log('اول در کد، مقدار TOKEN را بگذارید، Run بزنید، بعد پاکش کنید.'); return; }
  PROPS.setProperty('GH_PROXY_TOKEN', TOKEN.trim());
  console.log('✅ توکن GitHub ذخیره شد. حالا TOKEN را از کد پاک کنید.');
}

/* ===================== گزارش به کارفرما (تلگرام) ===================== */

function setTelegramToken() {
  const TOKEN = '';
  if (!TOKEN) { console.log('اول در کد، TOKEN ربات تلگرام را بگذارید، Run بزنید، بعد پاکش کنید.'); return; }
  PROPS.setProperty('TELEGRAM_BOT_TOKEN', TOKEN.trim());
  console.log('✅ توکن ربات تلگرام ذخیره شد. حالا TOKEN را از کد پاک کنید.');
}

function tgToken_() { const t = PROPS.getProperty('TELEGRAM_BOT_TOKEN'); if (!t) throw bad_('توکن ربات تلگرام در سرور تنظیم نشده است؛ تابع setTelegramToken را اجرا کنید.'); return t; }
function tgSend_(chatId, text) {
  const res = UrlFetchApp.fetch('https://api.telegram.org/bot' + tgToken_() + '/sendMessage',
    { method: 'post', muteHttpExceptions: true, payload: { chat_id: String(chatId), text: text.slice(0, 4000), disable_web_page_preview: 'true' } });
  const code = res.getResponseCode();
  if (code >= 300) { let m = ''; try { m = JSON.parse(res.getContentText()).description || ''; } catch (_) { /* ignore */ } throw bad_('ارسال تلگرام ناموفق بود (' + code + '): ' + m); }
}
function tgUpdates_() {
  const res = UrlFetchApp.fetch('https://api.telegram.org/bot' + tgToken_() + '/getUpdates?limit=100', { muteHttpExceptions: true });
  try { return JSON.parse(res.getContentText()).result || []; } catch (_) { return []; }
}

// هر پیام تلگرام این‌جا می‌آید؛ اگر متنش کد یک کارفرما باشد، خودکار وصلش می‌کند
function telegramWebhook_(update) {
  // جلوگیری از پردازش تکراری: تلگرام گاهی یک پیام را چند بار می‌فرستد
  const cache = CacheService.getScriptCache();
  if (update.update_id !== undefined) {
    const uk = 'tgu_' + update.update_id;
    if (cache.get(uk)) return;
    cache.put(uk, '1', 1200);
  }
  const m = update.message || update.edited_message;
  if (!m || !m.chat) return;
  const chat = m.chat.id;
  const raw = m.text ? String(m.text).trim() : '';
  if (!raw) return;
  const text = raw.toUpperCase().replace(/[\u200c\u200f\u200e\s]/g, '');
  const lock = LockService.getScriptLock();
  try { lock.waitLock(20000); } catch (_) { return; }
  try {
    if (/^\/?START$/i.test(raw)) {
      try { tgSend_(chat, 'سلام 👋 کد اختصاصی پروژه‌تان را که از آژانس گرفته‌اید همین‌جا بفرستید.'); } catch (_) { /* ignore */ }
      return;
    }
    const clients = all_('clients');
    let hit = null;
    clients.forEach(function (c) {
      if (!c.link_code) return;
      const code = String(c.link_code).toUpperCase().replace(/\s/g, '');
      if (text === code || text.indexOf(code) >= 0) hit = c;
    });
    if (hit) {
      const already = String(hit.tg_chat_id) === String(chat);
      if (!already) {
        update_('clients', hit, { tg_chat_id: String(chat) });
        audit_(null, 'اتصال خودکار کارفرما', hit.name);
        try { tgSend_(chat, '✅ درست بود. شما به گزارش پروژه‌ی «' + hit.name + '» وصل شدید. از این پس وضعیت پروژه این‌جا برایتان ارسال می‌شود.'); } catch (_) { /* ignore */ }
      }
      // اگر از قبل وصل بوده، دوباره پیام نمی‌دهیم
    } else {
      try { tgSend_(chat, '❌ این کد درست نیست. کد را دوباره بررسی کنید و بفرستید.'); } catch (_) { /* ignore */ }
    }
  } finally { try { lock.releaseLock(); } catch (_) { /* ignore */ } }
}

// یک‌بار در ویرایشگر اجرا کنید تا اتصال خودکار (وبهوک) روشن شود. بعد از هر New deployment دوباره اجرا کنید.
function setTelegramWebhook() {
  const url = ScriptApp.getService().getUrl();
  if (!url) { console.log('اول سامانه را به‌صورت Web app دیپلوی کنید.'); return; }
  const res = UrlFetchApp.fetch('https://api.telegram.org/bot' + tgToken_() + '/setWebhook?url=' + encodeURIComponent(url), { muteHttpExceptions: true });
  console.log('آدرس وبهوک: ' + url);
  console.log(res.getContentText());
}
function deleteTelegramWebhook() {
  const res = UrlFetchApp.fetch('https://api.telegram.org/bot' + tgToken_() + '/deleteWebhook', { muteHttpExceptions: true });
  console.log(res.getContentText());
}

// خواندن متن یک فایل از ریپوی ایجنت‌ها از طریق واسطه‌ی GitHub
function ghFileText_(path) {
  const r = ghFetch_('GET', path, null);
  if (r.status >= 300) return '';
  try { const j = JSON.parse(r.body); if (!j.content) return ''; return Utilities.newBlob(Utilities.base64Decode(j.content.replace(/\s/g, ''))).getDataAsString('UTF-8'); }
  catch (_) { return ''; }
}

// خلاصه‌ی وضعیت پروژه + سؤال‌های علامت‌خورده برای کارفرما (برچسب ask-client)
function projectBrief_(slug) {
  const status = ghFileText_('/repos/' + GH_REPO + '/contents/projects/' + encodeURIComponent(slug) + '/status.md');
  const lines = status.split('\n').map(function (l) { return l.replace(/\r/, ''); });
  const summary = lines.filter(function (l) { return /^\s*-\s*\*\*(وضعیت کلی|پیشرفت|آخرین به‌روزرسانی)/.test(l); })
    .map(function (l) { return l.replace(/^\s*-\s*/, '').replace(/\*\*/g, ''); });
  let questions = [];
  const r = ghFetch_('GET', '/repos/' + GH_REPO + '/issues?state=open&per_page=50&labels=' + encodeURIComponent('p:' + slug + ',ask-client'), null);
  if (r.status < 300) { try { questions = (JSON.parse(r.body) || []).filter(function (i) { return !i.pull_request; }).map(function (i) { return String(i.title).replace(/^\[[^\]]+\]\s*/, ''); }); } catch (_) { /* ignore */ } }
  return { summary: summary, questions: questions, found: !!status };
}

function clientRow_(c) {
  return { id: c.id, name: c.name, phone: c.phone || '', agents_slug: c.agents_slug || '', link_code: c.link_code,
    connected: !!(c.tg_chat_id && String(c.tg_chat_id).trim()), active: c.active };
}

route_('GET', '/api/admin/clients', MGMT, function () {
  return all_('clients').sort(function (a, b) { return (b.active - a.active) || a.name.localeCompare(b.name, 'fa'); }).map(clientRow_);
});

// فهرست پروژه‌های پنل ایجنت‌ها برای انتخاب (slug ها)
route_('GET', '/api/admin/agents-projects', MGMT, function () {
  const r = ghFetch_('GET', '/repos/' + GH_REPO + '/contents/projects', null);
  if (r.status >= 300) return [];
  try { return (JSON.parse(r.body) || []).filter(function (d) { return d.type === 'dir' && d.name.charAt(0) !== '_'; }).map(function (d) { return d.name; }); }
  catch (_) { return []; }
});

route_('POST', '/api/admin/clients', MGMT, function (c) {
  const name = text_(c.body.name, 'نام کارفرما', { max: 120 });
  const code = 'K' + Utilities.getUuid().replace(/[^A-Za-z0-9]/g, '').slice(0, 6).toUpperCase();
  const r = insert_('clients', { name: name, phone: text_(c.body.phone, 'شماره تماس', { max: 40, required: false }),
    agents_slug: text_(c.body.agents_slug, 'پروژه', { max: 80, required: false }), link_code: code, tg_chat_id: '', active: true, created_at: nowIso_() });
  audit_(c.user.id, 'افزودن کارفرما', name);
  return { id: r.id, link_code: code };
});

route_('PUT', '/api/admin/clients/:id', MGMT, function (c) {
  const cl = byId_('clients', int_(c.params.id, 'شناسه'));
  if (!cl) throw new HttpError(404, 'کارفرما پیدا نشد.');
  const b = c.body, patch = {};
  if (b.name !== undefined) patch.name = text_(b.name, 'نام کارفرما', { max: 120 });
  if (b.phone !== undefined) patch.phone = text_(b.phone, 'شماره تماس', { max: 40, required: false });
  if (b.agents_slug !== undefined) patch.agents_slug = text_(b.agents_slug, 'پروژه', { max: 80, required: false });
  if (b.active !== undefined) patch.active = !!b.active;
  update_('clients', cl, patch);
  audit_(c.user.id, 'ویرایش کارفرما', cl.name);
  return { ok: true };
});

// اتصال: در پیام‌های تازه‌ی ربات، پیامی که کد این کارفرما را دارد پیدا و chat_id را ثبت کن
route_('POST', '/api/admin/clients/:id/connect', MGMT, function (c) {
  const cl = byId_('clients', int_(c.params.id, 'شناسه'));
  if (!cl) throw new HttpError(404, 'کارفرما پیدا نشد.');
  // اتصال خودکار با وبهوک انجام می‌شود؛ این‌جا فقط وضعیت فعلی را برمی‌گردانیم
  if (cl.tg_chat_id) return { connected: true };
  // اگر وبهوک روشن نباشد، به‌عنوان پشتیبان از getUpdates استفاده می‌کنیم
  try {
    const code = String(cl.link_code).toUpperCase();
    let chat = null;
    tgUpdates_().forEach(function (u) { const m = u.message || u.edited_message || {}; if (m.text && String(m.text).toUpperCase().indexOf(code) >= 0 && m.chat) chat = m.chat.id; });
    if (chat) { update_('clients', cl, { tg_chat_id: String(chat) }); audit_(c.user.id, 'اتصال کارفرما', cl.name); return { connected: true }; }
  } catch (_) { /* وبهوک روشن است */ }
  return { connected: false };
});

// پیش‌نمایش گزارش (خلاصه‌ی وضعیت + سؤال‌ها) برای ویرایش قبل از ارسال
route_('GET', '/api/admin/clients/:id/preview', MGMT, function (c) {
  const cl = byId_('clients', int_(c.params.id, 'شناسه'));
  if (!cl) throw new HttpError(404, 'کارفرما پیدا نشد.');
  if (!cl.agents_slug) throw bad_('برای این کارفرما پروژه‌ی پنل ایجنت‌ها تعیین نشده است.');
  const b = projectBrief_(cl.agents_slug);
  const t = J.today();
  let msg = 'سلام؛ گزارش پروژه‌ی «' + cl.name + '» — ' + J.key(t.jy, t.jm, t.jd) + '\n';
  if (b.summary.length) msg += '\nوضعیت پروژه:\n' + b.summary.map(function (x) { return '• ' + x; }).join('\n') + '\n';
  if (b.questions.length) msg += '\nنیازمندی‌ها و سؤال‌های ما از شما:\n' + b.questions.map(function (x) { return '• ' + x; }).join('\n') + '\n';
  else msg += '\nنیازمندی‌ها و سؤال‌های ما از شما:\n• (در صورت وجود این‌جا بنویسید)\n';
  msg += '\nبا احترام.';
  return { message: msg, connected: clientRow_(cl).connected, found: b.found };
});

route_('POST', '/api/admin/clients/:id/report', MGMT, function (c) {
  const cl = byId_('clients', int_(c.params.id, 'شناسه'));
  if (!cl) throw new HttpError(404, 'کارفرما پیدا نشد.');
  if (!cl.tg_chat_id) throw bad_('این کارفرما هنوز به تلگرام وصل نشده است.');
  const message = text_(c.body.message, 'متن گزارش', { max: 3800 });
  tgSend_(cl.tg_chat_id, message);
  audit_(c.user.id, 'ارسال گزارش به کارفرما', cl.name);
  return { ok: true };
});

/* ===================== خروجی اکسل (CSV) و پشتیبان ===================== */

function csv_(filename, header, rows) {
  const esc = function (v) { const s = String(v === null || v === undefined ? '' : v); return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  return { filename: filename, csv: '﻿' + [header].concat(rows).map(function (r) { return r.map(esc).join(','); }).join('\r\n') };
}

route_('GET', '/api/admin/export/worklogs.csv', ADMIN, function (c) {
  return csv_('worklogs.csv', ['تاریخ', 'کارشناس', 'عنوان فعالیت', 'کد پروژه', 'پروژه', 'وضعیت', 'ساعت'],
    worklogRows_(c.query).map(function (r) {
      return [J.key(r.jy, r.jm, r.jd), r.full_name, r.activity, r.code, r.title, r.status === 'done' ? 'تکمیل شده' : 'در حال انجام', r.hours];
    }));
});

route_('GET', '/api/admin/export/finance.csv', ADMIN, function (c) {
  const p = readPeriod_(c.query, false), lk = lookups_();
  const rows = all_('expenses').filter(function (r) { return inPeriod_(r, p); }).map(function (r) {
    return ['هزینه', J.key(r.jy, r.jm, r.jd), EXPENSE_KINDS[r.kind], r.category, r.project_id ? lk.titles[r.project_id] || '' : '', r.amount, r.note, lk.names[r.created_by] || '', REC_STATUS[r.status]];
  }).concat(all_('incomes').filter(function (r) { return inPeriod_(r, p); }).map(function (r) {
    return ['درآمد', J.key(r.jy, r.jm, r.jd), INCOME_KINDS[r.kind], '', lk.titles[r.project_id] || '', r.amount, r.note, lk.names[r.created_by] || '', REC_STATUS[r.status]];
  })).sort(function (a, b) { return a[1].localeCompare(b[1]); });
  return csv_('finance.csv', ['نوع رکورد', 'تاریخ', 'نوع', 'دسته', 'پروژه', 'مبلغ (تومان)', 'توضیح', 'ثبت‌کننده', 'وضعیت'], rows);
});

route_('POST', '/api/admin/backup', ADMIN, function (c) {
  const f = makeBackup_();
  audit_(c.user.id, 'پشتیبان دستی', f.getName());
  return { url: f.getUrl(), name: f.getName(), folder: backupFolder_().getUrl(), db: db_().getUrl() };
});

function backupFolder_() {
  const id = PROPS.getProperty('BACKUP_FOLDER_ID');
  if (id) { try { return DriveApp.getFolderById(id); } catch (_) { /* ساخت دوباره */ } }
  const parentId = PROPS.getProperty('FOLDER_ID');
  const parent = parentId ? DriveApp.getFolderById(parentId) : DriveApp.getRootFolder();
  const f = parent.createFolder(CONFIG.backupFolderName);
  PROPS.setProperty('BACKUP_FOLDER_ID', f.getId());
  return f;
}

function makeBackup_() {
  const t = J.today();
  const name = 'HR Backup ' + t.jy + '-' + J.pad(t.jm) + '-' + J.pad(t.jd) + ' ' + Utilities.formatDate(new Date(), 'Asia/Tehran', 'HHmm');
  return DriveApp.getFileById(db_().getId()).makeCopy(name, backupFolder_());
}

// اجرای خودکار روزانه (با تریگر زمانی که setup می‌سازد)
function dailyBackup() {
  makeBackup_();
  const files = [];
  const it = backupFolder_().getFiles();
  while (it.hasNext()) files.push(it.next());
  files.sort(function (a, b) { return b.getDateCreated() - a.getDateCreated(); });
  files.slice(CONFIG.backupKeep).forEach(function (f) { f.setTrashed(true); });
  // پاک‌سازی نشست‌های منقضی
  deleteWhere_('sessions', function (s) { return s.expires_at < Date.now(); });
}

/* ===================== راه‌اندازی (یک بار از ویرایشگر اجرا کنید) ===================== */

function setup() {
  let dbId = PROPS.getProperty('DB_ID');
  if (dbId) {
    try { DriveApp.getFileById(dbId); console.log('سامانه قبلاً راه‌اندازی شده است. پایگاه داده: ' + SpreadsheetApp.openById(dbId).getUrl()); return; }
    catch (_) { dbId = null; }
  }
  let folderId = PROPS.getProperty('FOLDER_ID');
  if (!folderId) { folderId = DriveApp.createFolder(CONFIG.folderName).getId(); PROPS.setProperty('FOLDER_ID', folderId); }
  const ss = SpreadsheetApp.create(CONFIG.dbName);
  DriveApp.getFileById(ss.getId()).moveTo(DriveApp.getFolderById(folderId));
  ss.setSpreadsheetTimeZone('Asia/Tehran');

  const first = ss.getSheets()[0];
  Object.keys(SCHEMA).forEach(function (t, i) {
    const sh = i === 0 ? first.setName(t) : ss.insertSheet(t);
    const cols = SCHEMA[t].cols;
    sh.getRange(1, 1, 1, cols.length).setValues([cols]).setFontWeight('bold').setBackground('#1F4E78').setFontColor('#FFFFFF');
    sh.getRange(1, 1, sh.getMaxRows(), cols.length).setNumberFormat('@');
    sh.setFrozenRows(1);
    if (sh.getMaxColumns() > cols.length) sh.deleteColumns(cols.length + 1, sh.getMaxColumns() - cols.length);
  });
  // هشدار برای کسی که فایل را باز می‌کند
  ss.getSheetByName('users').protect().setWarningOnly(true).setDescription('دستی ویرایش نکنید؛ از طریق سامانه کار کنید.');

  Object.keys(SCHEMA).forEach(function (t) { PROPS.deleteProperty('SEQ_' + t); });
  PROPS.setProperty('DB_ID', ss.getId());
  DB_ = ss;

  DEFAULT_CATEGORIES.forEach(function (c) { insert_('categories', { kind: c[0], name: c[1], active: true }); });
  const password = Utilities.getUuid().replace(/-/g, '').slice(0, 12);
  insert_('users', { username: 'admin', full_name: 'مدیر سیستم', role: 'admin', password_hash: hashPassword_(password), active: true,
    monthly_salary: 0, must_change_password: true, created_at: nowIso_() });
  audit_(null, 'راه‌اندازی سامانه', ss.getUrl());

  ScriptApp.getProjectTriggers().forEach(function (tr) { if (tr.getHandlerFunction() === 'dailyBackup') ScriptApp.deleteTrigger(tr); });
  ScriptApp.newTrigger('dailyBackup').timeBased().everyDays(1).atHour(3).inTimezone('Asia/Tehran').create();

  console.log('✅ راه‌اندازی کامل شد.');
  console.log('پایگاه داده: ' + ss.getUrl());
  console.log('نام کاربری مدیر: admin');
  console.log('رمز اولیه مدیر: ' + password + '   ← یادداشت کنید؛ در اولین ورود باید عوضش کنید.');
}

// اگر رمز مدیر را فراموش کردید: رمز جدید را این‌جا بنویسید، این تابع را اجرا کنید، بعد رمز را از کد پاک کنید.
function resetAdminPassword() {
  const NEW_PASSWORD = '';
  if (NEW_PASSWORD.length < 8) { console.log('ابتدا در کد، NEW_PASSWORD را (حداقل ۸ کاراکتر) بنویسید.'); return; }
  const u = all_('users').filter(function (x) { return x.username === 'admin'; })[0];
  if (!u) {
    insert_('users', { username: 'admin', full_name: 'مدیر سیستم', role: 'admin', password_hash: hashPassword_(NEW_PASSWORD), active: true, monthly_salary: 0, must_change_password: true, created_at: nowIso_() });
  } else {
    update_('users', u, { password_hash: hashPassword_(NEW_PASSWORD), role: 'admin', active: true, must_change_password: true });
    dropSessions_(u.id, null);
  }
  console.log('رمز کاربر admin تغییر کرد. حالا NEW_PASSWORD را در کد پاک کنید.');
}


/* ===================== ورود قراردادها (یک بار اجرا کنید) ===================== */

// قراردادهای فایل «قرارداد_های_طراح_وب.xlsx». اگر پروژه‌ای با همین عنوان وجود داشته باشد به‌روز می‌شود، وگرنه ساخته می‌شود.
// اجرای دوباره مشکلی ندارد (رکورد تکراری نمی‌سازد).
const CONTRACTS_1405 = [
  ['درمانگاه ابن سینا آمل', '1405/06/20', 180000000, 3, 'پرداخت ماهانه در سه قسط؛ واریز در روزهای ۲۰، ۳۰ و ۷ ماه'],
  ['مجموعه هتل های عرفان', '1405/05/01', 111000000, 3, 'پرداخت ماهانه در سه قسط؛ واریز در روزهای ۵، ۱۰ و ۲۰ ماه'],
  ['دماتاپ', '1405/09/18', 44000000, 2, 'دو مرحله: یک قسط هنگام شروع قرارداد، باقی ده روز بعد'],
  ['ابزار سیاح', '1405/08/05', 200000000, 1, 'تمام مبلغ در تاریخ شروع قرارداد واریز شود'],
  ['سون | تولیدی کتونی', '1405/07/14', 85000000, 1, 'تمام مبلغ در تاریخ شروع قرارداد واریز شود'],
  ['نجفی', '1405/09/09', 40000000, 1, 'تمام مبلغ در تاریخ شروع قرارداد واریز شود'],
  ['مهرگان دیوار', '1405/09/09', 18000000, 1, 'تمام مبلغ در تاریخ شروع قرارداد واریز شود'],
  ['افشار', '1405/08/12', 18000000, 1, 'تمام مبلغ در تاریخ شروع قرارداد واریز شود'],
  ['محرابی', '1405/08/02', 18000000, 1, 'تمام مبلغ در تاریخ شروع قرارداد واریز شود'],
  ['مهرگان مشاوره اینستاگرام', '1405/09/11', 32000000, 1, 'تمام مبلغ در تاریخ شروع قرارداد واریز شود']
];

// پیدا کردن پروژه موجود برای یک عنوان: اول تطابق کامل، بعد اگر یکی شامل دیگری باشد (فقط اگر یک گزینه باشد)
function matchProject_(title) {
  const k = normKey_(title);
  const projects = all_('projects');
  const exact = projects.filter(function (p) { return normKey_(p.title) === k; });
  if (exact.length === 1) return { kind: 'exact', project: exact[0] };
  if (exact.length > 1) return { kind: 'ambiguous', candidates: exact };
  const partial = projects.filter(function (p) {
    const pk = normKey_(p.title);
    return pk.length >= 3 && k.length >= 3 && (pk.indexOf(k) >= 0 || k.indexOf(pk) >= 0);
  });
  if (partial.length === 1) return { kind: 'similar', project: partial[0] };
  if (partial.length > 1) return { kind: 'ambiguous', candidates: partial };
  return { kind: 'none' };
}

// پیش‌نمایش: هیچ تغییری نمی‌دهد؛ فقط می‌گوید هر قرارداد با کدام پروژه تطبیق داده می‌شود
function previewContracts() { runContracts_(false); }

// ورود واقعی قراردادها
function importContracts() { runContracts_(true); }

function runContracts_(apply) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const lines = [], created = [], updated = [], skipped = [];
    // اول همه تطبیق‌ها محاسبه می‌شود تا اگر دو قرارداد به یک پروژه برسند، هیچ‌کدام روی دیگری نوشته نشود
    const matches = CONTRACTS_1405.map(function (c) { return matchProject_(clean_(c[0])); });
    const hits = {};
    matches.forEach(function (m) { if (m.project) hits[m.project.id] = (hits[m.project.id] || 0) + 1; });
    matches.forEach(function (m, i) {
      if (m.project && hits[m.project.id] > 1 && m.kind === 'similar') {
        const exactOther = matches.some(function (o, j) { return j !== i && o.project && o.project.id === m.project.id && o.kind === 'exact'; });
        matches[i] = exactOther ? { kind: 'none' } : { kind: 'ambiguous', candidates: [m.project], shared: true };
      }
    });
    CONTRACTS_1405.forEach(function (c, i) {
      const title = clean_(c[0]);
      const fields = { start_date: dateText_(c[1], 'تاریخ'), contract_amount: c[2], installments: c[3], payment_terms: c[4] };
      const m = matches[i];
      if (m.kind === 'ambiguous' && m.shared) {
        skipped.push(title);
        lines.push('⚠️ «' + title + '» و قرارداد دیگری هر دو با پروژه ' + m.candidates[0].code + ' «' + m.candidates[0].title + '» شبیه‌اند' +
          ' ← کاری انجام نشد؛ در پنل عنوان آن پروژه را دقیقاً مثل یکی از قراردادها کنید و دوباره اجرا کنید.');
        return;
      }
      if (m.kind === 'ambiguous') {
        skipped.push(title);
        lines.push('⚠️ «' + title + '» با چند پروژه شبیه است: ' + m.candidates.map(function (p) { return p.code + ' «' + p.title + '»'; }).join('، ') +
          ' ← کاری انجام نشد؛ این قرارداد را دستی در پنل وارد کنید.');
        return;
      }
      if (m.kind === 'exact' || m.kind === 'similar') {
        lines.push((m.kind === 'exact' ? '✔ به‌روزرسانی ' : '≈ به‌روزرسانی (نام مشابه) ') + m.project.code + ' «' + m.project.title + '» ← «' + title + '»');
        if (apply) update_('projects', m.project, fields);
        updated.push(title);
        return;
      }
      const max = all_('projects').reduce(function (mx, r) { const x = String(r.code).match(/^P(\d+)$/i); return x ? Math.max(mx, Number(x[1])) : mx; }, 0);
      const code = 'P' + String(max + 1).padStart(3, '0');
      lines.push('＋ پروژه جدید ' + (apply ? code + ' ' : '') + '«' + title + '»');
      if (apply) insert_('projects', Object.assign({ code: code, title: title, end_date: '', status: 'active', budget_amount: 0, created_at: nowIso_() }, fields));
      created.push(title);
    });
    if (apply) audit_(null, 'ورود قراردادها', 'جدید: ' + created.length + ' | به‌روزشده: ' + updated.length + ' | نیاز به بررسی: ' + skipped.length);
    console.log(apply ? '✅ ورود قراردادها انجام شد.' : '👁 پیش‌نمایش (هیچ تغییری داده نشد):');
    lines.forEach(function (l) { console.log(l); });
    console.log('جمع: جدید ' + created.length + ' | به‌روزرسانی ' + updated.length + ' | نیاز به بررسی ' + skipped.length);
  } finally {
    lock.releaseLock();
  }
}

// یک‌بار در ویرایشگر Run کنید تا اجازه‌ی اتصال به اینترنت (برای واسطه‌ی GitHub) داده شود.
function authorizeExternal() {
  var r = UrlFetchApp.fetch('https://api.github.com', { muteHttpExceptions: true });
  console.log('مجوز اینترنت داده شد: ' + r.getResponseCode());
}
