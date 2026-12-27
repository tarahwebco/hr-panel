'use strict';
/* این پنل در سامانه‌ی یکپارچه ادغام شده است. وقتی سرور به‌روز شد (version ≥ 2)، این آدرس خودکار به سامانه‌ی جدید می‌رود.
   تا آن موقع پنل قبلی کار می‌کند. */
(function () {
  const go = () => {
    const map = { dashboard: 'overview', new: 'request' };
    const m = location.hash.replace(/^#\/?/, '').match(/^([a-z-]*)(.*)$/);
    location.replace('../#/' + (map[m[1]] || m[1] || 'overview') + (m[1] === 'new' && /kind=project/.test(m[2]) ? '' : m[2]));
  };
  let known = false;
  try { known = localStorage.getItem('unified') === '1'; } catch (_) { /* ignore */ }
  if (known) { go(); return; }
  fetch(window.APP_CONFIG.API_URL).then((r) => r.json()).then((d) => {
    if (d && d.data && d.data.version >= 2) { try { localStorage.setItem('unified', '1'); localStorage.removeItem('agents_gh_token'); localStorage.removeItem('agents_vault_v1'); } catch (_) { /* ignore */ } go(); }
  }).catch(() => {});
})();
