/* تقویم شمسی — الگوریتم jalaali-js. هم در سرور (Node) و هم در مرورگر استفاده می‌شود. */
(function (root) {
  'use strict';
  const div = (a, b) => ~~(a / b);
  const mod = (a, b) => a - ~~(a / b) * b;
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
    return { leap, gy, march };
  }

  function g2d(gy, gm, gd) {
    let d = div((gy + div(gm - 8, 6) + 100100) * 1461, 4) + div(153 * mod(gm + 9, 12) + 2, 5) + gd - 34840408;
    d = d - div(div(gy + 100100 + div(gm - 8, 6), 100) * 3, 4) + 752;
    return d;
  }

  function d2g(jdn) {
    let j = 4 * jdn + 139361631;
    j = j + div(div(4 * jdn + 183187720, 146097) * 3, 4) * 4 - 3908;
    const i = div(mod(j, 1461), 4) * 5 + 308;
    const gd = div(mod(i, 153), 5) + 1;
    const gm = mod(div(i, 153), 12) + 1;
    const gy = div(j, 1461) - 100100 + div(8 - gm, 6);
    return { gy, gm, gd };
  }

  function j2d(jy, jm, jd) {
    const r = jalCal(jy);
    return g2d(r.gy, 3, r.march) + (jm - 1) * 31 - div(jm, 7) * (jm - 7) + jd - 1;
  }

  function d2j(jdn) {
    const gy = d2g(jdn).gy;
    let jy = gy - 621;
    const r = jalCal(jy);
    let k = jdn - g2d(gy, 3, r.march);
    if (k >= 0) {
      if (k <= 185) return { jy, jm: 1 + div(k, 31), jd: mod(k, 31) + 1 };
      k -= 186;
    } else {
      jy -= 1; k += 179;
      if (r.leap === 1) k += 1;
    }
    return { jy, jm: 7 + div(k, 30), jd: mod(k, 30) + 1 };
  }

  const toJalali = (gy, gm, gd) => d2j(g2d(gy, gm, gd));
  const isLeap = (jy) => jalCal(jy).leap === 0;
  const monthLength = (jy, jm) => (jm <= 6 ? 31 : jm <= 11 ? 30 : (isLeap(jy) ? 30 : 29));
  const isValid = (jy, jm, jd) => Number.isInteger(jy) && Number.isInteger(jm) && Number.isInteger(jd) &&
    jy >= 1300 && jy <= 1500 && jm >= 1 && jm <= 12 && jd >= 1 && jd <= monthLength(jy, jm);
  const pad = (n) => String(n).padStart(2, '0');
  const key = (jy, jm, jd) => jy + '/' + pad(jm) + '/' + pad(jd);
  const addDays = (jy, jm, jd, n) => d2j(j2d(jy, jm, jd) + n);
  const MONTHS = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'];

  // ایران از ۱۴۰۱ ساعت تابستانی ندارد: همیشه UTC+03:30
  function tehranParts(date) {
    const d = new Date((date ? date.getTime() : Date.now()) + 210 * 60000);
    return { gy: d.getUTCFullYear(), gm: d.getUTCMonth() + 1, gd: d.getUTCDate(), hh: d.getUTCHours(), mi: d.getUTCMinutes() };
  }
  function today() { const p = tehranParts(); return toJalali(p.gy, p.gm, p.gd); }
  function formatDateTime(date) {
    const p = tehranParts(date);
    const j = toJalali(p.gy, p.gm, p.gd);
    return key(j.jy, j.jm, j.jd) + ' ' + pad(p.hh) + ':' + pad(p.mi);
  }

  const api = { toJalali, j2d, d2j, isLeap, monthLength, isValid, key, addDays, today, formatDateTime, MONTHS, pad };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Jalali = api;
})(typeof self !== 'undefined' ? self : this);
