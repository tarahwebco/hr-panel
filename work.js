'use strict';
/* بخش ایجنت‌ها در سامانه‌ی یکپارچه. همه‌ی ارتباط با GitHub از سرور سامانه رد می‌شود؛ هیچ توکنی در مرورگر نیست.
   app.js این ماژول را با window.Work صدا می‌زند. */
(function () {
  const J = window.Jalali;
  const CFG = { owner: 'tarahwebco', repo: 'agency-os' };
  let CTX = null; // { api, setTitle, route, reload }

  const AGENTS = {
    ceo: { name: 'مدیر مجموعه', short: 'م', color: '#14213d', label: null, desc: 'دریافت پروژه، تقسیم کار، کنترل کیفیت، پیگیری و گزارش روزانه' },
    planner: { name: 'طرح و برنامه', short: 'ط', color: '#6941c6', label: 'planning', desc: 'زمان‌بندی، نفرساعت، هزینه و ترتیب کارها' },
    strategy: { name: 'استراتژی و فروش', short: 'ا', color: '#c4320a', label: 'strategy', desc: 'استراتژی، بازار و رقبا، دیوار، مارکت‌پلیس، نقشه‌ها، CRM' },
    seo: { name: 'سئو', short: 'س', color: '#1d7f4c', label: 'seo', desc: 'کلمات کلیدی، آدیت، معماری سایت، بریف محتوا' },
    wordpress: { name: 'وردپرس', short: 'و', color: '#2459c4', label: 'wordpress', desc: 'نقشه‌ی سایت، مشخصات صفحات، قالب و افزونه، کد' },
    content: { name: 'محتوا', short: 'ح', color: '#dc6803', label: 'content', desc: 'لحن برند، متن صفحات، مقاله، اینستاگرام، متن تبلیغ' }
  };
  const RUNNABLE = ['planner', 'strategy', 'seo', 'wordpress', 'content'];
  const LABEL_TO_AGENT = { planning: 'planner', strategy: 'strategy', seo: 'seo', wordpress: 'wordpress', content: 'content' };
  const TEAM = { 'team:k1': 'کارشناس ۱ — مدیر پروژه', 'team:k2': 'کارشناس ۲ — محتوا و شبکه‌های اجتماعی', 'team:k3': 'کارشناس ۳ — دیجیتال مارکتینگ', 'team:k4': 'کارشناس ۴ — مارکت‌پلیس و فروش' };
  const PR_STATUS = {
    awaiting: ['منتظر تأیید شما', 'b-warn'],
    review: ['در بررسی مدیر', 'b-blue'],
    approved: ['تأییدشده', 'b-ok'],
    rejected: ['بسته‌شده بدون تأیید', 'b-bad']
  };
  /* ===================== ابزارها ===================== */
  const $ = (s, el) => (el || document).querySelector(s);
  const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
  const esc = (s) => String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const toEn = (s) => String(s || '').replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
  const faD = (s) => String(s).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d]);
  const fa = (n) => faD(Math.round(Number(n) || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ','));
  const badge = (cls, t) => '<span class="badge ' + esc(cls) + '">' + esc(t) + '</span>';
  const jkey = (iso) => (iso ? J.formatDateTime(new Date(iso)).slice(0, 10) : '');
  const jdate = (iso) => (iso ? '<span class="num">' + faD(jkey(iso)) + '</span>' : '—');
  const jdt = (iso) => (iso ? '<span class="num">' + faD(J.formatDateTime(new Date(iso))) + '</span>' : '—');
  const todayKey = () => { const t = J.today(); return J.key(t.jy, t.jm, t.jd); };
  function addDaysKey(k, n) { const [y, m, d] = k.split('/').map(Number); const r = J.addDays(y, m, d, n); return J.key(r.jy, r.jm, r.jd); }
  function normKey(s) {
    const m = toEn(s).trim().match(/^(\d{4})[/\-.](\d{1,2})[/\-.](\d{1,2})$/);
    if (!m) return '';
    const y = +m[1], mo = +m[2], d = +m[3];
    return J.isValid(y, mo, d) ? J.key(y, mo, d) : '';
  }
  function ago(iso) {
    if (!iso) return '';
    const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
    if (s < 60) return 'همین الان';
    if (s < 3600) return faD(Math.floor(s / 60)) + ' دقیقه پیش';
    if (s < 86400) return faD(Math.floor(s / 3600)) + ' ساعت پیش';
    return faD(Math.floor(s / 86400)) + ' روز پیش';
  }
  function dlFa(g) {
    const m = String(g || '').match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (!m || +m[1] < 1900) return faD(g || '');
    const j = J.toJalali(+m[1], +m[2], +m[3]);
    return faD(J.key(j.jy, j.jm, j.jd));
  }
  const cleanTitle = (t) => String(t || '').replace(/^\[[^\]]+\]\s*/, '');
  function toast(msg, kind) {
    const el = document.createElement('div');
    el.className = 'toast ' + (kind || '');
    el.textContent = msg;
    $('#toasts').appendChild(el);
    setTimeout(() => el.remove(), kind === 'err' ? 7000 : 4000);
  }
  async function guard(btn, fn) {
    if (btn) btn.disabled = true;
    try { return await fn(); } catch (e) { toast(e.message || String(e), 'err'); } finally { if (btn) btn.disabled = false; }
  }

  /* ===================== ارتباط ===================== */
  const R = (p) => '/repos/' + CFG.owner + '/' + CFG.repo + p;

  const hr = (m, p, b) => CTX.api(m, p, b);
  // پنجره‌ی «سپردن کار به کارشناس»
  async function sendToStaff(preset) {
    let workers;
    try { workers = await hr('GET', '/api/assignable-users'); } catch (e) { toast(e.message, 'err'); return; }
    if (!workers.length) { toast('هنوز کارشناسی تعریف نشده است؛ از بخش «کاربران» اضافه کنید.', 'err'); return; }
    modal('سپردن کار به کارشناس',
      '<div class="form-row"><label>کارشناس</label><select class="input" id="s-user">' + workers.map((u) => '<option value="' + u.id + '">' + esc(u.full_name) + '</option>').join('') + '</select></div>' +
      '<div class="form-row"><label>عنوان کار</label><input class="input" id="s-title" value="' + esc(preset.title || '') + '"></div>' +
      '<div class="form-row"><label>شرح کار و اطلاعات لازم</label><textarea class="input" id="s-desc" rows="5">' + esc(preset.description || '') + '</textarea></div>' +
      '<div class="form-row"><label>فوریت</label><select class="input" id="s-urg"><option value="high">فوری</option><option value="medium" selected>عادی</option><option value="low">کم</option></select></div>' +
      '<div class="form-row"><label>مهلت انجام (شمسی، اختیاری)</label><input class="input date" id="s-due" placeholder="۱۴۰۵/۱۰/۱۵"></div>',
      [['ارسال به کارشناس', 'primary', async () => {
        const title = $('#s-title').value.trim();
        if (!title) throw new Error('عنوان کار لازم است.');
        await hr('POST', '/api/admin/assignments', {
          user_id: $('#s-user').value, title, description: $('#s-desc').value, urgency: $('#s-urg').value,
          due_date: normKey($('#s-due').value), source: preset.source || ''
        });
        toast('کار برای کارشناس فرستاده شد ✔', 'ok');
        return true;
      }]]);
  }

  async function gh(path, opt) {
    opt = opt || {};
    const out = await hr('POST', '/api/gh', { method: opt.method || 'GET', path, body: opt.body });
    const status = out.status, text = out.body || '';
    if (status === 204) return null;
    if (status < 200 || status >= 300) {
      let msg = 'خطای گیت‌هاب (' + status + ')';
      try { const j = JSON.parse(text); if (j.message) msg += ': ' + j.message; } catch (_) { /* ignore */ }
      const err = new Error(msg); err.status = status; throw err;
    }
    return text ? JSON.parse(text) : null;
  }
  const b64utf8 = (b) => new TextDecoder().decode(Uint8Array.from(atob(String(b).replace(/\s/g, '')), (c) => c.charCodeAt(0)));
  async function fileText(path, ref) {
    const q = ref ? '?ref=' + encodeURIComponent(ref) : '';
    const j = await gh(R('/contents/' + path.split('/').map(encodeURIComponent).join('/') + q));
    return j && j.content ? b64utf8(j.content) : '';
  }

  /* ===================== داده ===================== */
  const D = { titles: {}, issues: [], pulls: [], runs: [], projects: [], loadedAt: 0 };

  const labelsOf = (x) => (x.labels || []).map((l) => (typeof l === 'string' ? l : l.name));
  const projectOf = (labels) => { const p = labels.find((l) => l.startsWith('p:')); return p ? p.slice(2) : ''; };
  function agentOfLabels(labels) { for (const l of labels) if (LABEL_TO_AGENT[l]) return LABEL_TO_AGENT[l]; return ''; }

  function normIssue(i) {
    const labels = labelsOf(i);
    const agent = agentOfLabels(labels);
    const team = labels.find((l) => l.startsWith('team:')) || '';
    let kind = 'task';
    if (labels.includes('new-project')) kind = 'project';
    else if (labels.includes('request')) kind = 'request';
    else if (labels.includes('daily-report')) kind = 'report';
    else if (!agent && !labels.includes('human')) kind = 'other';
    const body = i.body || '';
    const dl = body.match(/ددلاین[^0-9۰-۹\n]{0,20}([0-9۰-۹]{4}[-/][0-9۰-۹]{1,2}[-/][0-9۰-۹]{1,2})/);
    const code = body.match(/\bT\d{2,3}\b/);
    return {
      cut: i.cut, n: i.number, title: i.title, body, state: i.state, labels, agent, team, kind,
      human: labels.includes('human'), blocked: labels.includes('blocked'), rework: labels.includes('rework'),
      needsApproval: labels.includes('needs-approval'),
      project: projectOf(labels), created: i.created_at, closed: i.closed_at, updated: i.updated_at,
      url: i.html_url, assignee: (i.assignee && i.assignee.login) || '', comments: i.comments,
      deadline: dl ? toEn(dl[1]) : '', code: code ? code[0] : ''
    };
  }
  function normPull(p) {
    const labels = labelsOf(p);
    const ref = (p.head && p.head.ref) || '';
    const m = ref.match(/^task\/(\d+)-([a-z]+)/);
    let agent = agentOfLabels(labels) || (m && AGENTS[m[2]] ? m[2] : '');
    let status;
    if (p.merged_at) status = 'approved';
    else if (p.state === 'closed') status = 'rejected';
    else if (labels.includes('ready-for-owner')) status = 'awaiting';
    else status = 'review';
    return {
      cut: p.cut, n: p.number, title: p.title, body: p.body || '', labels, agent, status, project: projectOf(labels),
      created: p.created_at, merged: p.merged_at, closed: p.closed_at, updated: p.updated_at,
      issue: m ? +m[1] : 0, url: p.html_url, sha: p.head && p.head.sha, ref, state: p.state
    };
  }
  function normRun(r) {
    const t = r.display_title || r.name || '';
    const m = t.match(/^([a-z]+)\s*←\s*Issue\s*#(\d+)/);
    return {
      id: r.id, name: r.name, title: t, status: r.status, conclusion: r.conclusion, event: r.event,
      agent: m ? m[1] : (r.name === 'مدیر مجموعه' ? 'ceo' : ''), issue: m ? +m[2] : 0,
      started: r.run_started_at || r.created_at, updated: r.updated_at, url: r.html_url, actor: r.actor && r.actor.login
    };
  }

  async function loadAll() {
    const d = await hr('GET', '/api/work/load');
    D.issues = d.issues.map(normIssue);
    D.pulls = d.pulls.map(normPull);
    D.runs = d.runs.map(normRun);
    D.projects = d.projects.filter((p) => p.slug !== 'misc').map((p) => {
      const i = D.issues.find((x) => x.kind === 'project' && x.project === p.slug);
      return Object.assign(p, { issue: i ? i.n : 0 });
    });
    summarize(d.comments || {});
    D.needsSync = d.needsSync;
    D.loadedAt = Date.now();
  }
  // نام پروژه همیشه همان نامی است که در لیست مشترک پروژه‌ها ثبت شده
  const titleOf = (p) => D.titles[p.slug] || p.title;
  const projName = (slug) => { const p = D.projects.find((x) => x.slug === slug); return p ? titleOf(p) : (D.titles[slug] || slug || '—'); };
  const activeProjects = () => D.projects.filter((p) => !p.closed);
  const awaiting = () => D.pulls.filter((p) => p.status === 'awaiting');
  const liveRuns = () => D.runs.filter((r) => r.status === 'in_progress' || r.status === 'queued');
  const agentTag = (a) => (AGENTS[a] ? '<span class="agent-dot" style="background:' + AGENTS[a].color + '"></span>' + esc(AGENTS[a].name) : (a === 'human' ? 'انسانی' : '—'));

  /* ===================== Markdown ===================== */
  function inline(s) {
    s = esc(s);
    s = s.replace(/`([^`]+)`/g, '<code>$1</code>');
    s = s.replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
    s = s.replace(/(^|[^*\w])\*([^*\n]+)\*(?!\w)/g, '$1<i>$2</i>');
    s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
    s = s.replace(/(^|[\s(])#(\d+)\b/g, '$1<a href="#/item/$2">#$2</a>');
    return s;
  }
  function md(src) {
    const lines = String(src || '').replace(/<!--[\s\S]*?-->/g, '').replace(/\r/g, '').split('\n');
    let out = '', i = 0;
    const isTableSep = (l) => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(l);
    const cells = (l) => l.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
    while (i < lines.length) {
      const l = lines[i];
      if (/^\s*```/.test(l)) {
        const buf = []; i++;
        while (i < lines.length && !/^\s*```/.test(lines[i])) buf.push(lines[i++]);
        i++; out += '<pre><code>' + esc(buf.join('\n')) + '</code></pre>'; continue;
      }
      if (/^\s*\|/.test(l) && i + 1 < lines.length && isTableSep(lines[i + 1])) {
        const head = cells(l); i += 2;
        let t = '<table><thead><tr>' + head.map((c) => '<th>' + inline(c) + '</th>').join('') + '</tr></thead><tbody>';
        while (i < lines.length && /^\s*\|/.test(lines[i])) { t += '<tr>' + cells(lines[i]).map((c) => '<td>' + inline(c) + '</td>').join('') + '</tr>'; i++; }
        out += t + '</tbody></table>'; continue;
      }
      let m = l.match(/^(#{1,6})\s+(.*)$/);
      if (m) { const lv = Math.min(4, m[1].length); out += '<h' + lv + '>' + inline(m[2]) + '</h' + lv + '>'; i++; continue; }
      if (/^\s*([-*_])\s*\1\s*\1[\s\-*_]*$/.test(l)) { out += '<hr>'; i++; continue; }
      if (/^\s*>/.test(l)) {
        const buf = [];
        while (i < lines.length && /^\s*>/.test(lines[i])) buf.push(lines[i++].replace(/^\s*>\s?/, ''));
        out += '<blockquote>' + md(buf.join('\n')) + '</blockquote>'; continue;
      }
      if (/^\s*([-*+]|\d+[.)])\s+/.test(l)) {
        const ordered = /^\s*\d+[.)]/.test(l);
        let t = ordered ? '<ol>' : '<ul>';
        while (i < lines.length && /^\s*([-*+]|\d+[.)])\s+/.test(lines[i])) {
          let item = lines[i].replace(/^\s*([-*+]|\d+[.)])\s+/, ''); i++;
          while (i < lines.length && /^\s{2,}\S/.test(lines[i]) && !/^\s*([-*+]|\d+[.)])\s+/.test(lines[i])) item += ' ' + lines[i++].trim();
          const tm = item.match(/^\[([ xX])\]\s*(.*)$/);
          t += tm ? '<li class="task">' + (tm[1] === ' ' ? '☐ ' : '☑ ') + inline(tm[2]) + '</li>' : '<li>' + inline(item) + '</li>';
        }
        out += t + (ordered ? '</ol>' : '</ul>'); continue;
      }
      if (!l.trim()) { i++; continue; }
      const buf = [];
      while (i < lines.length && lines[i].trim() && !/^(#{1,6}\s|\s*```|\s*>|\s*([-*+]|\d+[.)])\s+)/.test(lines[i]) &&
        !(/^\s*\|/.test(lines[i]) && i + 1 < lines.length && isTableSep(lines[i + 1]))) buf.push(lines[i++]);
      out += '<p>' + buf.map(inline).join('<br>') + '</p>';
    }
    return out;
  }

  /* ===================== خلاصه‌سازی (تیتروار) ===================== */
  const BULLET = /^\s*(?:[-*•]|\d+[.)])\s+(?:\[([ xX])\]\s*)?(.+)$/;
  const isHead = (l) => /^\s*#{1,6}\s+/.test(l) || /^\s*\*\*[^*]{2,60}\*\*\s*:?\s*$/.test(l) || /^\s*[^-*•\d\s|<>][^|]{1,50}:\s*$/.test(l);
  const headText = (l) => l.replace(/^\s*#{1,6}\s+/, '').replace(/\*\*/g, '').replace(/:\s*$/, '').trim();
  function stripDetails(t) { return String(t || '').replace(/<details>[\s\S]*?<\/details>/gi, '').replace(/<!--[\s\S]*?-->/g, ''); }
  // نکته‌های فهرستی زیر اولین تیتری که با re جور است
  function bulletsUnder(text, re, max) {
    const lines = stripDetails(text).split('\n');
    let on = false; const out = [];
    for (const l of lines) {
      if (isHead(l)) { if (on && out.length) break; on = re.test(headText(l)); continue; }
      const inl = l.match(/^\s*\*\*([^*]+)\*\*\s*:?\s*(.*)$/);
      if (inl && inl[2] && !BULLET.test(l)) { if (on && out.length) break; on = re.test(inl[1]); if (on) out.push(inl[2].trim()); continue; }
      if (!on) continue;
      const m = l.match(BULLET);
      if (m) out.push(m[2].trim());
      else if (l.trim() && !out.length && !/^\s*\|/.test(l)) out.push(l.trim());
    }
    return out.filter(Boolean).slice(0, max || 99);
  }
  function firstBullets(text, max) {
    return stripDetails(text).split('\n').map((l) => l.match(BULLET)).filter(Boolean).map((m) => m[2].trim()).slice(0, max || 3);
  }
  function parseQC(body) {
    if (!body) return null;
    const b = String(body);
    const verdict = /⚠️|نیاز به نظر/.test(b.slice(0, 120)) ? 'warn' : /✅/.test(b.slice(0, 80)) ? 'ok' : '';
    const sm = b.match(/\*\*خلاصه:?\*\*\s*:?\s*(.+)/);
    let points = bulletsUnder(b, /باید بدانید/, 3);
    let decisions = bulletsUnder(b, /تصمیم شما|تصمیم‌های لازم/, 4);
    if (!points.length) points = bulletsUnder(b, /نکات|نکته/, 3);
    if (!points.length) points = firstBullets(b, 3);
    if (!decisions.length) {
      decisions = points.filter((x) => /تصمیم|با شما|اعلام کنید|لطفاً|تأیید شما/.test(x)).slice(0, 3);
      points = points.filter((x) => !decisions.includes(x));
    }
    const summary = sm ? sm[1].replace(/\*\*/g, '').trim() : (firstBullets(b, 1)[0] || '');
    points = points.filter((x) => x !== summary);
    return { verdict, summary, points, decisions };
  }
  function fileSummary(text) {
    return { points: bulletsUnder(text, /خلاصه برای صاحب شرکت|خلاصه‌ی اجرایی|^خلاصه$/, 5), decisions: bulletsUnder(text, /تصمیم‌های لازم|نیاز به تصمیم/, 5) };
  }
  function reportSummary(body) {
    return {
      summary: bulletsUnder(body, /^خلاصه/, 3),
      todo: bulletsUnder(body, /کارهای امروز شما|نیاز به تصمیم/, 8),
      projects: bulletsUnder(body, /^پروژه‌ها$/, 12)
    };
  }
  const ul = (arr, cls) => arr && arr.length ? '<ul class="tl ' + (cls || '') + '">' + arr.map((x) => '<li>' + inline(x) + '</li>').join('') + '</ul>' : '';
  function summarize(comments) {
    D.pulls.filter((p) => p.state === 'open').forEach((p) => {
      const qc = (comments[p.n] || []).filter((x) => /بررسی مدیر/.test(x.body || '')).pop();
      p.qc = qc ? parseQC(qc.body) : null;
    });
    D.issues.filter((i) => i.state === 'open' && i.blocked).forEach((i) => {
      const last = (comments[i.n] || []).filter((x) => /\[bot\]$/.test(x.user.login) || x.user.type === 'Bot').pop();
      if (last) { const pts = firstBullets(last.body, 2); i.question = pts.length ? pts : [stripDetails(last.body).split('\n').find((l) => l.trim()) || '']; }
    });
  }

  /* ===================== مسیریابی ===================== */
  function parseHash() {
    const h = location.hash.replace(/^#\/?/, '');
    const [path, qs] = h.split('?');
    const parts = (path || 'overview').split('/');
    const q = {};
    new URLSearchParams(qs || '').forEach((v, k) => { q[k] = v; });
    return { view: parts[0] || 'overview', id: parts[1] ? decodeURIComponent(parts[1]) : '', q };
  }
  function setQuery(view, q) {
    const qs = new URLSearchParams(Object.entries(q).filter(([, v]) => v !== '' && v !== undefined && v !== null)).toString();
    history.replaceState(null, '', '#/' + view + (qs ? '?' + qs : ''));
  }

  const setTitle = (t) => CTX.setTitle(t);
  const route = () => CTX.route();

  /* ===================== تکه‌های صفحه‌ی «وضعیت شرکت» ===================== */
  function todoItems() {
    const todo = [];
    D.issues.filter((i) => i.state === 'open' && i.blocked).forEach((i) => todo.push('<div class="todo"><div class="todo-main"><div class="todo-t">' + badge('b-bad', 'جواب لازم') + ' <b>' + esc(cleanTitle(i.title)) + '</b> <span class="muted small">· ' + esc(projName(i.project)) + '</span></div>' +
      (i.question ? '<div class="small">' + i.question.map(inline).join(' · ') + '</div>' : '') + '</div><div class="todo-a"><button class="btn sm primary" data-open="' + i.n + '">جواب</button></div></div>'));
    awaiting().forEach((p) => todo.push('<div class="todo"><div class="todo-main"><div class="todo-t">' + badge('b-warn', 'تأیید') + ' <b>' + esc(cleanTitle(p.title)) + '</b> <span class="muted small">· ' + esc(projName(p.project)) + '</span></div>' +
      (p.qc && p.qc.summary ? '<div class="small">' + inline(p.qc.summary) + '</div>' : '') +
      (p.qc && p.qc.decisions.length && !/^ندارد/.test(p.qc.decisions[0]) ? '<div class="small dec">تصمیم شما: ' + p.qc.decisions.slice(0, 2).map(inline).join(' · ') + '</div>' : '') +
      '</div><div class="todo-a"><button class="btn sm ok" data-approve="' + p.n + '">تأیید</button><button class="btn sm" data-open="' + p.n + '">مشاهده</button></div></div>'));
    const soon = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
    D.issues.filter((i) => i.state === 'open' && i.human && !i.blocked && i.deadline && i.deadline <= soon).sort((a, b) => (a.deadline < b.deadline ? -1 : 1))
      .forEach((i) => todo.push('<div class="todo"><div class="todo-main"><div class="todo-t">' + badge('', 'کار انسانی') + ' <b>' + esc(cleanTitle(i.title)) + '</b> <span class="muted small">· ' + esc(projName(i.project)) + ' · ' + esc(TEAM[i.team] || 'انسانی') + '</span></div>' +
        '<div class="small">ددلاین: <span class="num">' + dlFa(i.deadline) + '</span></div></div><div class="todo-a"><button class="btn sm" data-open="' + i.n + '">باز کردن</button></div></div>'));
    return todo;
  }
  function reportCard() {
    const rep = D.issues.filter((i) => i.kind === 'report').sort((a, b) => b.n - a.n)[0];
    if (!rep) return '<div class="empty">هنوز گزارشی نیست</div>';
    const rs = reportSummary(rep.body);
    return (rs.summary.length ? ul(rs.summary) : '<div class="small muted">' + esc(rep.title) + '</div>') +
      '<details class="more"><summary>نمایش گزارش کامل</summary><div class="md">' + md(rep.body) + '</div></details>';
  }

  function projectStats(slug) {
    const tasks = D.issues.filter((i) => i.kind === 'task' && i.project === slug);
    const done = tasks.filter((i) => i.state === 'closed').length;
    const today = new Date().toISOString().slice(0, 10);
    const overdueTasks = tasks.filter((i) => i.state === 'open' && i.deadline && i.deadline < today);
    let daysBehind = 0;
    overdueTasks.forEach((i) => { const d = Math.floor((Date.parse(today) - Date.parse(i.deadline)) / 86400000); if (d > daysBehind) daysBehind = d; });
    const agentTasks = tasks.filter((i) => i.agent);
    const humanTasks = tasks.filter((i) => i.human);
    return {
      total: tasks.length, done, pct: tasks.length ? Math.round((done / tasks.length) * 100) : 0,
      awaiting: D.pulls.filter((p) => p.project === slug && p.status === 'awaiting').length,
      blocked: tasks.filter((i) => i.state === 'open' && i.blocked).length,
      human: tasks.filter((i) => i.state === 'open' && i.human).length,
      overdue: overdueTasks.length, daysBehind,
      agentTotal: agentTasks.length, agentDone: agentTasks.filter((i) => i.state === 'closed').length,
      humanTotal: humanTasks.length, humanDone: humanTasks.filter((i) => i.state === 'closed').length
    };
  }
  /* ===================== خروجی‌ها ===================== */
  function outputItem(p) {
    const st = PR_STATUS[p.status];
    return '<div class="item" data-open="' + p.n + '"><span class="agent-dot" style="background:' + (AGENTS[p.agent] ? AGENTS[p.agent].color : '#98a2b3') + '"></span>' +
      '<div class="title">' + esc(cleanTitle(p.title)) + '</div><div class="side-r">' + badge(st[1], st[0]) + '</div>' +
      (p.qc && p.qc.summary ? '<div class="sum">' + inline(p.qc.summary) + '</div>' : '') +
      '<div class="meta"><span>' + agentTag(p.agent) + '</span><span>📁 ' + esc(projName(p.project)) + '</span><span class="num">#' + faD(p.n) + '</span>' +
      '<span>تحویل: ' + jdate(p.created) + '</span>' + (p.merged ? '<span>تأیید: ' + jdate(p.merged) + '</span>' : '') + '<span>' + esc(ago(p.updated)) + '</span></div></div>';
  }
  function dateFilterUI(q, fields) {
    const presets = [['', 'همه‌ی زمان‌ها'], ['today', 'امروز'], ['7d', '۷ روز اخیر'], ['30d', '۳۰ روز اخیر'], ['month', 'این ماه'], ['custom', 'بازه‌ی دلخواه']];
    return '<label>تاریخ بر اساس<select data-f="df">' + fields.map(([k, t]) => '<option value="' + k + '"' + (q.df === k ? ' selected' : '') + '>' + t + '</option>').join('') + '</select></label>' +
      '<label>بازه<select data-f="preset">' + presets.map(([k, t]) => '<option value="' + k + '"' + ((q.preset || '') === k ? ' selected' : '') + '>' + t + '</option>').join('') + '</select></label>' +
      '<label class="' + (q.preset === 'custom' ? '' : 'hidden') + '">از (شمسی)<input class="date" data-f="from" placeholder="۱۴۰۵/۱۰/۰۱" value="' + esc(faD(q.from || '')) + '"></label>' +
      '<label class="' + (q.preset === 'custom' ? '' : 'hidden') + '">تا (شمسی)<input class="date" data-f="to" placeholder="۱۴۰۵/۱۰/۳۰" value="' + esc(faD(q.to || '')) + '"></label>';
  }
  function dateRange(q) {
    const t = todayKey();
    switch (q.preset) {
      case 'today': return [t, t];
      case '7d': return [addDaysKey(t, -6), t];
      case '30d': return [addDaysKey(t, -29), t];
      case 'month': return [t.slice(0, 8) + '01', t];
      case 'custom': return [normKey(q.from || '') || '0000/00/00', normKey(q.to || '') || '9999/99/99'];
      default: return null;
    }
  }
  function bindFilters(V, view, q) {
    $$('[data-f]', V).forEach((el) => {
      const ev = el.tagName === 'INPUT' ? 'change' : 'change';
      el.addEventListener(ev, () => {
        const nq = Object.assign({}, q);
        $$('[data-f]', V).forEach((x) => { nq[x.dataset.f] = x.dataset.f === 'from' || x.dataset.f === 'to' ? normKey(x.value) : x.value; });
        setQuery(view, nq);
        route();
      });
    });
    $$('[data-g]', V).forEach((b) => b.addEventListener('click', () => { const nq = Object.assign({}, q, { group: b.dataset.g }); setQuery(view, nq); route(); }));
    const s = $('[data-search]', V);
    if (s) {
      let tmr;
      s.addEventListener('input', () => { clearTimeout(tmr); tmr = setTimeout(() => { setQuery(view, Object.assign({}, q, { s: s.value })); route(); const ns = $('[data-search]'); if (ns) { ns.focus(); ns.setSelectionRange(ns.value.length, ns.value.length); } }, 350); });
    }
  }
  const projectOptions = (sel) => '<option value="">همه‌ی پروژه‌ها</option>' + D.projects.map((p) => '<option value="' + esc(p.slug) + '"' + (sel === p.slug ? ' selected' : '') + '>' + esc(titleOf(p)) + (p.closed ? ' (بسته)' : '') + '</option>').join('');

  function viewOutputs(V, q) {
    setTitle('خروجی ایجنت‌ها');
    q.df = q.df || 'created';
    q.group = q.group || 'project';
    let list = D.pulls.slice();
    if (q.agent) list = list.filter((p) => p.agent === q.agent);
    if (q.project) list = list.filter((p) => p.project === q.project);
    if (q.status) list = list.filter((p) => p.status === q.status);
    const rng = dateRange(q);
    if (rng) list = list.filter((p) => { const k = jkey(q.df === 'merged' ? p.merged : p.created); return k && k >= rng[0] && k <= rng[1]; });
    if (q.s) { const s = q.s.trim(); list = list.filter((p) => (p.title + ' ' + p.body).includes(s) || String(p.n) === toEn(s)); }

    let h = '<div class="card"><div class="filters">' +
      '<label>ایجنت<select data-f="agent"><option value="">همه‌ی ایجنت‌ها</option>' + RUNNABLE.map((a) => '<option value="' + a + '"' + (q.agent === a ? ' selected' : '') + '>' + AGENTS[a].name + '</option>').join('') + '</select></label>' +
      '<label>پروژه<select data-f="project">' + projectOptions(q.project) + '</select></label>' +
      '<label>وضعیت<select data-f="status"><option value="">همه</option>' + Object.entries(PR_STATUS).map(([k, v]) => '<option value="' + k + '"' + (q.status === k ? ' selected' : '') + '>' + v[0] + '</option>').join('') + '</select></label>' +
      dateFilterUI(q, [['created', 'تاریخ تحویل'], ['merged', 'تاریخ تأیید']]) +
      '<label>جستجو<input data-search placeholder="عنوان یا شماره" value="' + esc(q.s || '') + '"></label></div>' +
      '<div style="display:flex;gap:.6rem;align-items:center;margin-top:.75rem;flex-wrap:wrap"><span class="small muted">دسته‌بندی:</span><div class="seg">' +
      [['project', 'پروژه'], ['agent', 'ایجنت'], ['status', 'وضعیت'], ['date', 'تاریخ'], ['none', 'بدون دسته']].map(([k, t]) => '<button data-g="' + k + '" class="' + (q.group === k ? 'on' : '') + '">' + t + '</button>').join('') +
      '</div><span class="spacer" style="flex:1"></span><span class="small muted">' + faD(list.length) + ' خروجی</span></div></div>';

    if (!list.length) h += '<div class="card mt empty">با این فیلترها خروجی‌ای پیدا نشد.</div>';
    else {
      const groups = new Map();
      const keyOf = (p) => q.group === 'project' ? projName(p.project) : q.group === 'agent' ? (AGENTS[p.agent] ? AGENTS[p.agent].name : 'نامشخص') :
        q.group === 'status' ? PR_STATUS[p.status][0] : q.group === 'date' ? faD(jkey(q.df === 'merged' ? (p.merged || p.created) : p.created)) : '';
      list.forEach((p) => { const k = keyOf(p); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(p); });
      for (const [k, items] of groups) {
        if (q.group !== 'none') h += '<div class="group-h">' + esc(k) + ' <span class="n">(' + faD(items.length) + ')</span></div>';
        h += '<div class="list">' + items.map(outputItem).join('') + '</div>';
      }
    }
    V.innerHTML = h;
    bindFilters(V, 'outputs', q);
  }

  /* ===================== کارها ===================== */
  function taskItem(i) {
    const st = i.state === 'closed' ? badge('b-ok', 'انجام‌شده') : i.blocked ? badge('b-bad', 'گیرکرده / منتظر پاسخ') : i.rework ? badge('b-violet', 'در حال اصلاح') : badge('b-blue', 'باز');
    const role = i.agent ? agentTag(i.agent) : i.human ? '👤 ' + esc(TEAM[i.team] || 'انسانی') : esc(i.kind === 'project' ? 'پروژه' : i.kind === 'request' ? 'درخواست' : '—');
    return '<div class="item" data-open="' + i.n + '"><span class="agent-dot" style="background:' + (AGENTS[i.agent] ? AGENTS[i.agent].color : i.human ? '#98a2b3' : '#d0d5dd') + '"></span>' +
      '<div class="title">' + esc(cleanTitle(i.title)) + '</div><div class="side-r">' + st + (i.needsApproval ? ' ' + badge('b-warn', 'نیاز به تأیید هزینه') : '') + '</div>' +
      '<div class="meta"><span>' + role + '</span><span>📁 ' + esc(projName(i.project)) + '</span><span class="num">#' + faD(i.n) + '</span>' + (i.code ? '<span class="num">' + esc(i.code) + '</span>' : '') +
      (i.deadline ? '<span>ددلاین: <span class="num">' + dlFa(i.deadline) + '</span></span>' : '') + '<span>ایجاد: ' + jdate(i.created) + '</span>' + (i.closed ? '<span>پایان: ' + jdate(i.closed) + '</span>' : '') + '</div></div>';
  }
  function viewTasks(V, q) {
    setTitle('کارها');
    q.df = q.df || 'created';
    q.group = q.group || 'project';
    q.state = q.state === undefined ? 'open' : q.state;
    let list = D.issues.filter((i) => i.kind === 'task' || i.kind === 'request');
    if (q.project) list = list.filter((i) => i.project === q.project);
    if (q.role) list = list.filter((i) => q.role === 'human' ? i.human : q.role.startsWith('team:') ? i.team === q.role : i.agent === q.role);
    if (q.state === 'open') list = list.filter((i) => i.state === 'open');
    else if (q.state === 'closed') list = list.filter((i) => i.state === 'closed');
    else if (q.state === 'blocked') list = list.filter((i) => i.state === 'open' && i.blocked);
    else if (q.state === 'overdue') { const t = new Date().toISOString().slice(0, 10); list = list.filter((i) => i.state === 'open' && i.deadline && i.deadline < t); }
    const rng = dateRange(q);
    if (rng) list = list.filter((i) => { const k = jkey(q.df === 'closed' ? i.closed : i.created); return k && k >= rng[0] && k <= rng[1]; });
    if (q.s) { const s = q.s.trim(); list = list.filter((i) => (i.title + ' ' + i.body).includes(s) || String(i.n) === toEn(s)); }
    list.sort((a, b) => (a.deadline || '9') < (b.deadline || '9') ? -1 : (a.deadline || '9') > (b.deadline || '9') ? 1 : a.n - b.n);

    let h = '<div class="card"><div class="filters">' +
      '<label>پروژه<select data-f="project">' + projectOptions(q.project) + '</select></label>' +
      '<label>مسئول<select data-f="role"><option value="">همه</option>' + RUNNABLE.map((a) => '<option value="' + a + '"' + (q.role === a ? ' selected' : '') + '>ایجنت ' + AGENTS[a].name + '</option>').join('') +
      '<option value="human"' + (q.role === 'human' ? ' selected' : '') + '>همه‌ی کارهای انسانی</option>' + Object.entries(TEAM).map(([k, t]) => '<option value="' + k + '"' + (q.role === k ? ' selected' : '') + '>' + t + '</option>').join('') + '</select></label>' +
      '<label>وضعیت<select data-f="state">' + [['open', 'باز'], ['blocked', 'گیرکرده / منتظر پاسخ'], ['overdue', 'عقب‌افتاده'], ['closed', 'انجام‌شده'], ['', 'همه']].map(([k, t]) => '<option value="' + k + '"' + (q.state === k ? ' selected' : '') + '>' + t + '</option>').join('') + '</select></label>' +
      dateFilterUI(q, [['created', 'تاریخ ایجاد'], ['closed', 'تاریخ انجام']]) +
      '<label>جستجو<input data-search placeholder="عنوان یا شماره" value="' + esc(q.s || '') + '"></label></div>' +
      '<div style="display:flex;gap:.6rem;align-items:center;margin-top:.75rem;flex-wrap:wrap"><span class="small muted">دسته‌بندی:</span><div class="seg">' +
      [['project', 'پروژه'], ['role', 'مسئول'], ['none', 'بدون دسته']].map(([k, t]) => '<button data-g="' + k + '" class="' + (q.group === k ? 'on' : '') + '">' + t + '</button>').join('') +
      '</div><span class="spacer" style="flex:1"></span><span class="small muted">' + faD(list.length) + ' کار</span></div></div>';
    if (!list.length) h += '<div class="card mt empty">کاری با این فیلترها نیست.</div>';
    else {
      const groups = new Map();
      const keyOf = (i) => q.group === 'project' ? projName(i.project) : q.group === 'role' ? (i.agent ? 'ایجنت ' + AGENTS[i.agent].name : i.human ? (TEAM[i.team] || 'انسانی') : 'سایر') : '';
      list.forEach((i) => { const k = keyOf(i); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(i); });
      for (const [k, items] of groups) {
        if (q.group !== 'none') h += '<div class="group-h">' + esc(k) + ' <span class="n">(' + faD(items.length) + ')</span></div>';
        h += '<div class="list">' + items.map(taskItem).join('') + '</div>';
      }
    }
    V.innerHTML = h;
    bindFilters(V, 'tasks', q);
  }

  /* ===================== تب‌های ایجنت در صفحه‌ی پروژه ===================== */
  async function projectTab(P, tab, slug, issue) {
    const p = D.projects.find((x) => x.slug === slug);
    try {
      if (tab === 'status') {
        const pi = D.issues.find((i) => i.n === issue);
        P.innerHTML = p ? '<div class="md">' + md(p.status || 'هنوز وضعیتی ثبت نشده.') + '</div>'
          : '<div class="card summary-card"><div class="verdict' + (pi && pi.blocked ? ' warn' : '') + '">' + (pi && pi.blocked ? '❓ ایجنت مدیر برای شروع سؤال دارد' : '⏳ مشخصات برای ایجنت مدیر رفت') + '</div><p>' +
            (pi && pi.blocked ? (pi.question || []).map(inline).join('<br>') : 'مدیر مشخصات را می‌خواند و برنامه‌ریزی را شروع می‌کند. اگر سؤالی داشته باشد همین‌جا و در «وضعیت شرکت» می‌بینید.') + '</p>' +
            '<button class="btn primary" data-open="' + issue + '">' + (pi && pi.blocked ? 'جواب دادن' : 'دیدن درخواست') + '</button></div>';
      } else if (tab === 'plan' || tab === 'brief') {
        const txt = slug ? await fileText('projects/' + slug + '/' + tab + '.md').catch(() => '') : '';
        P.innerHTML = '<div class="md">' + md(txt || (tab === 'plan' ? 'برنامه هنوز تأیید و ثبت نشده است.' : 'مشخصاتی ثبت نشده.')) + '</div>';
      } else if (tab === 'outputs') {
        const l = slug ? D.pulls.filter((x) => x.project === slug) : [];
        P.innerHTML = l.length ? '<div class="list">' + l.map(outputItem).join('') + '</div>' : '<div class="empty">هنوز خروجی‌ای نیست.</div>';
      } else if (tab === 'tasks') {
        const l = (slug ? D.issues.filter((x) => x.project === slug && x.kind === 'task') : []).sort((a, b) => (a.state === b.state ? a.n - b.n : a.state === 'open' ? -1 : 1));
        P.innerHTML = l.length ? '<div class="list">' + l.map(taskItem).join('') + '</div>' : '<div class="empty">کاری ساخته نشده.</div>';
      } else if (tab === 'chat') {
        const n = issue || (p && p.issue);
        if (!n) { P.innerHTML = '<div class="empty">گفتگوی این پروژه پیدا نشد.</div>'; return; }
        const comments = await gh(R('/issues/' + n + '/comments?per_page=100'));
        P.innerHTML = commentsHtml(comments) + composeBox(n, 'پیام به مدیر درباره‌ی این پروژه...');
        bindCompose(P, n, slug);
      }
    } catch (e) { P.innerHTML = '<div class="empty">' + esc(e.message) + '</div>'; }
  }

  /* ===================== ایجنت‌ها ===================== */
  function viewAgents(V) {
    setTitle('ایجنت‌ها');
    const live = liveRuns();
    let h = '<div class="card"><h2>' + '<span class="agent-dot" style="background:' + AGENTS.ceo.color + '"></span>مدیر مجموعه<span class="spacer"></span>' +
      (live.some((r) => r.agent === 'ceo') ? '<span class="live small" style="color:var(--ok)">● در حال کار</span>' : '') + '</h2><div class="small muted">' + esc(AGENTS.ceo.desc) + '</div>' +
      '<div class="form-row mt"><label>دستور مستقیم به مدیر</label><textarea class="input" id="ceo-cmd" rows="3" placeholder="مثلاً: وضعیت همه‌ی پروژه‌ها را بررسی کن و کارهای عقب‌افتاده را دوباره راه بینداز"></textarea></div>' +
      '<button class="btn primary" id="ceo-run">اجرای مدیر با این دستور</button> <span class="small muted">بدون دستور = بررسی روزانه‌ی کامل</span></div>';
    h += '<div class="grid g3 mt">' + RUNNABLE.map((a) => {
      const outs = D.pulls.filter((p) => p.agent === a);
      const tasks = D.issues.filter((i) => i.agent === a && i.kind === 'task');
      const run = live.filter((r) => r.agent === a);
      const last = D.runs.find((r) => r.agent === a);
      return '<div class="card agent-card"><div class="head"><div class="avatar" style="background:' + AGENTS[a].color + '">' + AGENTS[a].short + '</div><div style="flex:1"><div class="name">' + AGENTS[a].name + '</div><div class="small muted">' + esc(AGENTS[a].desc) + '</div></div></div>' +
        (run.length ? '<div class="live">● در حال کار روی ' + run.map((r) => '<a href="#/item/' + r.issue + '">#' + faD(r.issue) + '</a>').join('، ') + '</div>' : '<div class="small muted">آخرین اجرا: ' + (last ? esc(ago(last.started)) + ' ' + (last.conclusion === 'failure' ? badge('b-bad', 'ناموفق') : '') : '—') + '</div>') +
        '<div class="stats"><div><b class="num">' + faD(outs.length) + '</b><span>خروجی</span></div><div><b class="num">' + faD(outs.filter((p) => p.status === 'approved').length) + '</b><span>تأییدشده</span></div><div><b class="num">' + faD(tasks.filter((t) => t.state === 'open').length) + '</b><span>کار باز</span></div></div>' +
        '<div style="display:flex;gap:.4rem;flex-wrap:wrap"><a class="btn sm" href="#/outputs?agent=' + a + '">خروجی‌ها</a><a class="btn sm" href="#/tasks?role=' + a + '">کارها</a><button class="btn sm" data-run="' + a + '">اجرای دستی</button></div></div>';
    }).join('') + '</div>';
    V.innerHTML = h;
    $('#ceo-run').onclick = (e) => guard(e.currentTarget, async () => {
      const txt = $('#ceo-cmd').value.trim();
      await gh(R('/actions/workflows/ceo.yml/dispatches'), { method: 'POST', body: { ref: 'main', inputs: { request: txt } } });
      toast('مدیر اجرا شد. نتیجه چند دقیقه‌ی دیگر در «فعالیت لحظه‌ای» و کامنت‌ها دیده می‌شود.', 'ok');
      $('#ceo-cmd').value = '';
    });
    $$('[data-run]', V).forEach((b) => b.onclick = () => runAgentModal(b.dataset.run));
  }
  function runAgentModal(agent, issueN) {
    const open = D.issues.filter((i) => i.state === 'open' && i.agent === agent);
    modal('اجرای دستی ' + AGENTS[agent].name,
      '<div class="form-row"><label>روی کدام کار؟</label><select class="input" id="run-issue">' +
      (open.length ? open.map((i) => '<option value="' + i.n + '"' + (i.n === issueN ? ' selected' : '') + '>#' + faD(i.n) + ' — ' + esc(cleanTitle(i.title)) + ' (' + esc(projName(i.project)) + ')</option>').join('') : '<option value="">کار بازی برای این ایجنت نیست</option>') +
      '</select></div><label class="small"><input type="checkbox" id="run-skip"> بدون کنترل کیفیت مدیر</label>',
      [['اجرا', 'primary', async (btn) => {
        const n = +$('#run-issue').value;
        if (!n) throw new Error('یک کار انتخاب کنید.');
        await gh(R('/actions/workflows/agent.yml/dispatches'), { method: 'POST', body: { ref: 'main', inputs: { agent, issue: String(n), skip_review: String($('#run-skip').checked) } } });
        toast(AGENTS[agent].name + ' برای کار #' + n + ' اجرا شد.', 'ok');
        return true;
      }]]);
  }

  /* ===================== گزارش‌ها ===================== */
  async function viewReports(V, q) {
    setTitle('گزارش‌های مدیر');
    const reps = D.issues.filter((i) => i.kind === 'report').sort((a, b) => b.n - a.n);
    const sel = q.r ? +q.r : (reps[0] && reps[0].n);
    const cur = reps.find((r) => r.n === sel);
    if (cur && cur.cut) { V.innerHTML = '<div class="card empty">در حال دریافت گزارش...</div>'; await fill(cur, 'issues'); }
    let main = '<div class="empty">گزارشی انتخاب نشده</div>';
    if (cur) {
      const rs = reportSummary(cur.body);
      main = '<h2>' + esc(cur.title) + '<span class="spacer"></span><span class="small muted">' + jdt(cur.created) + '</span></h2>' +
        (rs.summary.length ? '<h3 class="sh">خلاصه</h3>' + ul(rs.summary) : '') +
        (rs.todo.length ? '<h3 class="sh">کارهای شما</h3>' + ul(rs.todo) : '') +
        (rs.projects.length ? '<h3 class="sh">پروژه‌ها</h3>' + ul(rs.projects) : '') +
        '<details class="more"' + (rs.summary.length || rs.todo.length ? '' : ' open') + '><summary>نمایش گزارش کامل</summary><div class="md">' + md(cur.body) + '</div></details>';
    }
    V.innerHTML = '<div class="grid rep-grid"><div class="card rep-list"><h2>همه‌ی گزارش‌ها</h2>' +
      (reps.length ? reps.map((r) => '<a href="#/reports?r=' + r.n + '" class="rep-link' + (r.n === sel ? ' on' : '') + '">' + esc(r.title.replace('گزارش', '').trim() || r.title) + (/هفتگی/.test(r.title + r.body.slice(0, 200)) ? ' ' + badge('b-violet', 'هفتگی') : '') + '</a>').join('') : '<div class="empty">هنوز گزارشی نیست</div>') +
      '</div><div class="card">' + main + '</div></div>';
  }

  /* ===================== درخواست از مدیر ===================== */
  function viewRequest(V, q) {
    setTitle('درخواست از ایجنت مدیر');
    V.innerHTML = '<div class="card"><p class="small muted">برای یک کار موردی. برای پروژه‌ی جدید از <a href="#/new-project">تعریف پروژه</a> استفاده کنید.</p><div id="nform"></div></div>';
    const F = $('#nform');
      // همه‌ی پروژه‌های فعال لیست؛ آن‌هایی که هنوز آماده‌ی ایجنت نیستند با دلیلش دیده می‌شوند
      const all = (D.all || []).filter((p) => p.status === 'active');
      const ready = all.filter((p) => p.agents_slug).map((p) => [p.agents_slug, p.title])
        .concat(activeProjects().filter((p) => !(D.all || []).some((x) => x.agents_slug === p.slug)).map((p) => [p.slug, titleOf(p)]));
      const waiting = all.filter((p) => !p.agents_slug && p.agents_issue), off = all.filter((p) => !p.agents_slug && !p.agents_issue);
      const dis = (l, why) => l.map((p) => '<option disabled>' + esc(p.title) + ' — ' + why + '</option>').join('');
      F.innerHTML = '<div class="form-row"><label>پروژه</label><select class="input" id="r-project"><option value="">— به پروژه‌ی خاصی مربوط نیست —</option>' + ready.map(([v, t]) => '<option value="' + esc(v) + '"' + (q.project === v ? ' selected' : '') + '>' + esc(t) + '</option>').join('') + dis(waiting, 'منتظر ایجنت مدیر') + dis(off, 'وصل نیست') + '</select></div>' +
        (waiting.length ? '<p class="small muted">منتظر ایجنت مدیر (اگر سؤالی پرسیده، جوابش را بدهید): ' + waiting.map((p) => '<a href="#/project/' + p.id + '">' + esc(p.title) + '</a>').join('، ') + '</p>' : '') +
        (off.length ? '<p class="small muted">برای وصل کردن به ایجنت‌ها روی نام پروژه بزنید: ' + off.map((p) => '<a href="#/new-project?connect=' + p.id + '">' + esc(p.title) + '</a>').join('، ') + '</p>' : '') +
        '<div class="form-row"><label>عنوان کوتاه</label><input class="input" id="r-title" placeholder="مثلاً: کپشن کمپین یلدا"></div>' +
        '<div class="form-row"><label>چه می‌خواهی؟</label><textarea class="input" id="r-what" rows="4"></textarea></div>' +
        '<div class="form-row"><label>خروجی مورد انتظار (با تعداد)</label><textarea class="input" id="r-out" rows="2"></textarea></div>' +
        '<div class="form-row"><label>ددلاین (شمسی)</label><input class="input date" id="r-dl" placeholder="۱۴۰۵/۱۰/۱۵" style="max-width:200px"></div>' +
        '<div class="form-row"><label>توضیحات</label><textarea class="input" id="r-notes" rows="2"></textarea></div>' +
        '<div class="form-row">' + fileInput('r-files') + '</div>' +
        '<button class="btn primary" id="r-send">ارسال به مدیر</button>';
      bindFileList(F);
      $('#r-send').onclick = (e) => guard(e.currentTarget, async () => {
        const title = $('#r-title').value.trim(), what = $('#r-what').value.trim();
        if (!title || !what) throw new Error('عنوان و شرح درخواست لازم است.');
        const slug = $('#r-project').value, dl = normKey($('#r-dl').value);
        const body = '## پروژه\n' + (slug || 'جدا') + '\n\n## چه می‌خواهی؟\n' + what + '\n\n## خروجی مورد انتظار\n' + ($('#r-out').value.trim() || '—') +
          '\n\n## ددلاین\n' + (dl ? dl + ' (شمسی)' : '—') + '\n\n## توضیحات و فایل‌ها\n' + ($('#r-notes').value.trim() || '—') + '\n';
        const files = Array.from(($('#r-files') || {}).files || []);
        if (files.length) toast('در حال آپلود ' + faD(files.length) + ' فایل...');
        const up = await uploadFiles(files, slug);
        const r = await gh(R('/issues'), { method: 'POST', body: { title: 'درخواست: ' + title, body: body + filesMd(up), labels: ['request'] } });
        toast('درخواست #' + r.number + ' ثبت شد. مدیر چند دقیقه‌ی دیگر جواب می‌دهد.', 'ok');
        await loadAll(); location.hash = '#/item/' + r.number;
      });
  }

  /* ===================== فعالیت ===================== */
  function viewActivity(V) {
    setTitle('فعالیت لحظه‌ای');
    const st = (r) => r.status !== 'completed' ? badge('b-blue', r.status === 'queued' ? 'در صف' : 'در حال اجرا') : r.conclusion === 'success' ? badge('b-ok', 'موفق') : r.conclusion === 'skipped' ? badge('', 'رد شد') : r.conclusion === 'cancelled' ? badge('', 'لغو') : badge('b-bad', 'ناموفق');
    const evt = { schedule: 'بررسی روزانه', issues: 'Issue جدید', issue_comment: 'کامنت', pull_request: 'Merge', workflow_dispatch: 'اجرای دستی/ارجاع' };
    const runs = D.runs.filter((r) => r.conclusion !== 'skipped');
    V.innerHTML = '<div class="card"><h2>آخرین اجراهای ایجنت‌ها<span class="spacer"></span><span class="small muted">صفحه هر ۲ دقیقه خودکار به‌روز می‌شود</span></h2><div class="table-wrap"><table class="t"><thead><tr><th>ایجنت</th><th>کار</th><th>علت اجرا</th><th>وضعیت</th><th>شروع</th><th></th></tr></thead><tbody>' +
      runs.map((r) => '<tr><td>' + agentTag(r.agent) + '</td><td>' + (r.issue ? '<a href="#/item/' + r.issue + '">#' + faD(r.issue) + '</a> ' + esc(cleanTitle((D.issues.find((i) => i.n === r.issue) || {}).title || '')) : esc(r.agent === 'ceo' ? '' : r.title)) + '</td><td>' + esc(evt[r.event] || r.event) + '</td><td>' + st(r) + '</td><td>' + jdt(r.started) + '<div class="small muted">' + esc(ago(r.started)) + '</div></td><td><a class="small" href="' + esc(r.url) + '" target="_blank" rel="noopener noreferrer">لاگ</a></td></tr>').join('') +
      '</tbody></table></div></div>';
  }

  /* ===================== جزئیات (Drawer) ===================== */
  function closeDrawer(silent) {
    const m = $('#modal-root');
    if (m && m.querySelector('.drawer-bg')) {
      m.innerHTML = '';
      if (!silent) {
        const { view, q } = parseHash();
        if (view === 'item') location.hash = '#/overview';
        else if (q.open) { delete q.open; setQuery(parseHash().view + (parseHash().id ? '/' + encodeURIComponent(parseHash().id) : ''), q); }
      }
    }
  }
  function drawer(headHtml, bodyHtml) {
    $('#modal-root').innerHTML = '<div class="wk"><div class="drawer-bg" id="dbg"><div class="drawer"><div class="d-head">' + headHtml + '</div><div class="d-body" id="dbody">' + bodyHtml + '</div></div></div></div>';
    $('#dbg').addEventListener('click', (e) => { if (e.target.id === 'dbg') closeDrawer(); });
    $$('[data-close]').forEach((b) => b.onclick = () => closeDrawer());
  }
  function commentsHtml(comments) {
    if (!comments || !comments.length) return '<div class="empty">هنوز گفتگویی نیست.</div>';
    return comments.map((c) => {
      const bot = /\[bot\]$/.test(c.user.login) || c.user.type === 'Bot';
      return '<div class="comment' + (bot ? ' ceo' : '') + '"><div class="who"><b>' + (bot ? 'مدیر / ایجنت' : esc(c.user.login)) + '</b><span>' + jdt(c.created_at) + '</span></div><div class="md">' + md(c.body) + '</div></div>';
    }).join('');
  }
  /* ---------- پیوست فایل ---------- */
  const MAX_FILE = 20 * 1024 * 1024;
  const fileInput = (id) => '<label class="attach"><input type="file" multiple data-files' + (id ? ' id="' + id + '"' : '') + '><span>📎 پیوست فایل یا عکس</span></label><div class="small muted files-list" data-flist></div>';
  function bindFileList(root) {
    const fi = $('[data-files]', root), fl = $('[data-flist]', root);
    if (fi && fl) fi.onchange = () => { fl.textContent = Array.from(fi.files).map((f) => f.name + ' (' + Math.ceil(f.size / 1024) + 'KB)').join('، '); };
  }
  const readB64 = (file) => new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1] || ''); fr.onerror = () => rej(new Error('خواندن فایل ناموفق بود: ' + file.name)); fr.readAsDataURL(file); });
  function safeName(name) {
    const m = String(name).match(/^(.*?)(\.[A-Za-z0-9]{1,8})?$/);
    const base = (m[1] || 'file').replace(/[^\w\u0600-\u06FF\-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'file';
    return base + (m[2] || '').toLowerCase();
  }
  // فایل‌ها را در projects/<slug>/inputs/ می‌گذارد و فهرست لینک‌ها را برمی‌گرداند
  async function uploadFiles(files, slug) {
    const out = [];
    const t = new Date(), stamp = t.toISOString().slice(0, 10) + '-' + String(t.getHours()).padStart(2, '0') + String(t.getMinutes()).padStart(2, '0') + String(t.getSeconds()).padStart(2, '0');
    for (const f of files) {
      if (f.size > MAX_FILE) throw new Error('فایل «' + f.name + '» بزرگ‌تر از ۲۰ مگابایت است.');
      const path = 'projects/' + (slug || 'misc') + '/inputs/' + stamp + '-' + safeName(f.name);
      const content = await readB64(f);
      const r = await gh(R('/contents/' + path.split('/').map(encodeURIComponent).join('/')), { method: 'PUT', body: { message: 'Owner upload: ' + path, content, branch: 'main' } });
      out.push({ name: f.name, path, url: r && r.content ? r.content.html_url : '' });
    }
    return out;
  }
  const filesMd = (up) => up.length ? '\n\nفایل‌های پیوست (در ریپو):\n' + up.map((u) => '- [' + u.name + '](' + u.url + ') — `' + u.path + '`').join('\n') : '';

  function composeBox(n, ph) {
    return '<div class="card mt" style="box-shadow:none"><div class="form-row"><label>پیام به مدیر</label><textarea class="input" data-compose rows="3" placeholder="' + esc(ph || 'پیام یا دستور...') + '"></textarea></div>' +
      '<div class="form-row">' + fileInput() + '</div>' +
      '<button class="btn primary" data-send="' + n + '">ارسال به مدیر</button> <span class="small muted">پیام با «@مدیر» فرستاده می‌شود و مدیر خودکار جواب می‌دهد.</span></div>';
  }
  function bindCompose(root, n, slug) {
    const b = $('[data-send]', root);
    if (!b) return;
    bindFileList(root);
    b.onclick = (e) => guard(e.currentTarget, async () => {
      const t = $('[data-compose]', root).value.trim();
      const fi = $('[data-files]', root);
      const files = fi ? Array.from(fi.files) : [];
      if (!t && !files.length) throw new Error('متن پیام یا فایل لازم است.');
      if (files.length) toast('در حال آپلود ' + faD(files.length) + ' فایل...');
      const up = await uploadFiles(files, slug);
      await gh(R('/issues/' + n + '/comments'), { method: 'POST', body: { body: '@مدیر\n' + (t || 'فایل‌های پیوست را ببین و به کارهای مربوط برسان.') + filesMd(up) } });
      toast('پیام' + (up.length ? ' و فایل‌ها' : '') + ' ارسال شد. مدیر چند دقیقه‌ی دیگر جواب می‌دهد.', 'ok');
      $('[data-compose]', root).value = '';
      if (fi) { fi.value = ''; const fl = $('[data-flist]', root); if (fl) fl.textContent = ''; }
    });
  }

  async function openItem(n) {
    if (!n) return;
    const pr = D.pulls.find((p) => p.n === n);
    if (pr) return openOutput(pr);
    let it = D.issues.find((i) => i.n === n);
    if (!it) {
      try { const raw = await gh(R('/issues/' + n)); if (raw.pull_request) { await loadAll(); const p2 = D.pulls.find((p) => p.n === n); if (p2) return openOutput(p2); } it = normIssue(raw); } catch (e) { toast(e.message, 'err'); return; }
    }
    openIssue(it);
  }

  async function fill(x, kind) {
    if (!x.cut) return;
    try { const f = await gh(R('/' + kind + '/' + x.n)); x.body = f.body || ''; x.cut = false; } catch (_) { /* متن کوتاه نمایش داده می‌شود */ }
  }
  async function openOutput(p) {
    const st = PR_STATUS[p.status];
    const head = '<div style="display:flex;gap:.5rem;align-items:flex-start"><div style="flex:1"><h3>' + esc(cleanTitle(p.title)) + '</h3>' +
      '<div class="chips">' + badge(st[1], st[0]) + badge('', AGENTS[p.agent] ? AGENTS[p.agent].name : '—') + badge('', projName(p.project)) + '<span class="small muted num">#' + faD(p.n) + ' · ' + faD(jkey(p.created)) + '</span></div></div>' +
      '<button class="btn sm" data-close>✕</button></div>' +
      '<div class="actions">' + (p.state === 'open' ? '<button class="btn ok" id="a-merge">✔ تأیید</button><button class="btn warn" id="a-fix">✎ درخواست اصلاح</button>' : '') +
      '<a class="btn" href="' + esc(p.url) + '" target="_blank" rel="noopener noreferrer">GitHub</a></div>';
    drawer(head, '<div class="empty">در حال دریافت...</div>');
    const m = $('#a-merge'), f = $('#a-fix');
    if (m) m.onclick = () => approveModal(p);
    if (f) f.onclick = () => fixModal(p);
    try {
      const [files, comments] = await Promise.all([gh(R('/pulls/' + p.n + '/files?per_page=100')), gh(R('/issues/' + p.n + '/comments?per_page=100')), fill(p, 'pulls')]);
      const shown = files.filter((x) => x.status !== 'removed');
      const qcC = comments.filter((c) => /بررسی مدیر/.test(c.body || '')).pop();
      const qc = qcC ? parseQC(qcC.body) : null;
      const mainFile = shown.find((x) => /\.md$/i.test(x.filename));
      let fs = { points: [], decisions: [] };
      if (mainFile) { try { fs = fileSummary(await fileText(mainFile.filename, p.sha).catch(() => fileText(mainFile.filename))); } catch (_) { /* ignore */ } }
      const points = (qc && qc.points.length ? qc.points : fs.points).slice(0, 5);
      const decisions = (qc && qc.decisions.length ? qc.decisions : fs.decisions).filter((x) => !/^ندارد/.test(x));
      let body = '<div class="card summary-card">' +
        (qc ? '<div class="verdict ' + (qc.verdict === 'warn' ? 'warn' : 'ok') + '">' + (qc.verdict === 'warn' ? '⚠️ مدیر: نیاز به نظر شما' : '✅ مدیر بررسی و قبول کرده') + '</div>' : '<div class="verdict">⏳ مدیر هنوز بررسی نکرده</div>') +
        (qc && qc.summary ? '<p class="lead">' + inline(qc.summary) + '</p>' : '') +
        (points.length ? '<h3 class="sh">باید بدانید</h3>' + ul(points) : '') +
        (decisions.length ? '<h3 class="sh">تصمیم شما</h3>' + ul(decisions, 'dec') : '<p class="small muted">تصمیمی از شما لازم نیست؛ اگر موافقید فقط «تأیید» را بزنید.</p>') + '</div>';
      body += '<details class="more card mt" id="full"><summary>نمایش جزئیات کامل خروجی</summary><div class="tabs-in" id="ftabs" style="margin-top:.75rem">' +
        shown.map((x, i) => '<button data-fi="' + i + '" class="' + (i === 0 ? 'on' : '') + '">' + esc(x.filename.split('/').slice(-2).join('/')) + '</button>').join('') +
        '<button data-fi="pr">توضیح تحویل</button><button data-fi="qc">بررسی کامل مدیر</button></div><div id="fview"></div></details>';
      body += '<details class="more card mt" id="chat"><summary>گفتگو و پیام به مدیر (' + faD(comments.length) + ')</summary><div id="chatbox" style="margin-top:.75rem"></div></details>';
      $('#dbody').innerHTML = body;
      const show = async (key) => {
        $$('#ftabs button').forEach((b) => b.classList.toggle('on', b.dataset.fi === String(key)));
        const FV = $('#fview');
        if (key === 'pr') { FV.innerHTML = '<div class="md">' + md(p.body) + '</div>'; return; }
        if (key === 'qc') { FV.innerHTML = qcC ? '<div class="md">' + md(qcC.body) + '</div>' : '<div class="empty">بررسی‌ای ثبت نشده.</div>'; return; }
        const x = shown[+key];
        if (!x) { FV.innerHTML = '<div class="empty">فایلی در این خروجی نیست.</div>'; return; }
        FV.innerHTML = '<div class="empty">در حال دریافت فایل...</div>';
        try {
          const txt = await fileText(x.filename, p.sha).catch(() => fileText(x.filename));
          FV.innerHTML = '<div class="small muted ltr" style="margin-bottom:.5rem">' + esc(x.filename) + '</div>' + (/\.md$/i.test(x.filename) ? '<div class="md">' + md(txt) + '</div>' : '<div class="md"><pre><code>' + esc(txt) + '</code></pre></div>');
        } catch (e) { FV.innerHTML = '<div class="empty">' + esc(e.message) + '</div>'; }
      };
      $$('#ftabs button').forEach((b) => b.onclick = () => show(b.dataset.fi));
      let loaded = false;
      $('#full').addEventListener('toggle', () => { if ($('#full').open && !loaded) { loaded = true; show(shown.length ? 0 : 'pr'); } });
      $('#chat').addEventListener('toggle', () => { const CB = $('#chatbox'); if ($('#chat').open && !CB.innerHTML) { CB.innerHTML = commentsHtml(comments) + composeBox(p.n, 'نظر یا دستور درباره‌ی این خروجی...'); bindCompose(CB, p.n, p.project); } });
    } catch (e) { $('#dbody').innerHTML = '<div class="empty">' + esc(e.message) + '</div>'; }
  }
  function approveModal(p) {
    modal('تأیید خروجی',
      '<p>خروجی <b>«' + esc(cleanTitle(p.title)) + '»</b> تأیید شود؟</p><p class="small muted">بعد از تأیید، مدیر خودکار کارهای بعدی این پروژه را راه می‌اندازد.</p>' +
      (p.status !== 'awaiting' ? '<p class="small" style="color:var(--warn)">⚠️ مدیر هنوز کنترل کیفیت این خروجی را تمام نکرده است.</p>' : ''),
      [['تأیید', 'ok', async () => {
        await gh(R('/pulls/' + p.n + '/merge'), { method: 'PUT', body: { merge_method: 'merge' } });
        toast('خروجی تأیید شد ✔', 'ok');
        await loadAll(); closeDrawer(true); route();
        return true;
      }]]);
  }
  function fixModal(p) {
    modal('درخواست اصلاح',
      '<div class="form-row"><label>چه چیزی باید اصلاح شود؟</label><textarea class="input" id="fix-text" rows="5" placeholder="۱. ...&#10;۲. ..."></textarea></div><p class="small muted">پیام برای مدیر فرستاده می‌شود؛ مدیر کار را با همین توضیحات به ایجنت برمی‌گرداند.</p>',
      [['ارسال', 'primary', async () => {
        const t = $('#fix-text').value.trim();
        if (!t) throw new Error('توضیح اصلاح را بنویسید.');
        await gh(R('/issues/' + p.n + '/comments'), { method: 'POST', body: { body: '@مدیر این خروجی اصلاح شود:\n' + t } });
        toast('درخواست اصلاح برای مدیر فرستاده شد.', 'ok');
        return true;
      }]]);
  }

  async function openIssue(i) {
    const st = i.state === 'closed' ? badge('b-ok', 'انجام‌شده') : i.blocked ? badge('b-bad', 'منتظر پاسخ') : badge('b-blue', 'باز');
    const head = '<div style="display:flex;gap:.5rem;align-items:flex-start"><div style="flex:1"><h3>' + esc(cleanTitle(i.title)) + '</h3><div class="chips">' + st +
      (i.agent ? badge('', 'ایجنت ' + AGENTS[i.agent].name) : i.human ? badge('', TEAM[i.team] || 'انسانی') : '') + (i.project ? badge('', projName(i.project)) : '') +
      (i.deadline ? badge('b-warn', 'ددلاین ' + dlFa(i.deadline)) : '') + '<span class="small muted num">#' + faD(i.n) + ' · ' + faD(jkey(i.created)) + '</span></div></div><button class="btn sm" data-close>✕</button></div>' +
      '<div class="actions">' +
      (i.state === 'open' && i.human ? '<button class="btn ok" id="i-done">✔ ثبت انجام کار</button>' : '') +
      (i.state === 'open' && i.agent && RUNNABLE.includes(i.agent) ? '<button class="btn" id="i-run">▶ اجرای دوباره‌ی ایجنت</button>' : '') +
      '<button class="btn" id="i-staff">👤 ارسال به کارشناس</button>' +
      (i.kind === 'task' || i.kind === 'request' || i.blocked ? '<button class="btn" id="i-askclient">' + (i.labels.includes('ask-client') ? '✓ در گزارش کارفرما' : '🔔 برای کارفرما') + '</button>' : '') +
      '<a class="btn" href="' + esc(i.url) + '" target="_blank" rel="noopener noreferrer">در GitHub</a></div>';
    drawer(head, '<div class="empty">در حال بارگذاری...</div>');
    const d = $('#i-done'), r = $('#i-run');
    if (r) r.onclick = () => runAgentModal(i.agent, i.n);
    const stf = $('#i-staff');
    if (stf) stf.onclick = () => sendToStaff({ title: cleanTitle(i.title), description: 'مربوط به: ' + cleanTitle(i.title) + ' (' + projName(i.project) + ')\n\n', source: 'کار #' + i.n + ' — ' + i.url });
    const ac = $('#i-askclient');
    if (ac) ac.onclick = (e) => guard(e.currentTarget, async () => {
      const has = i.labels.includes('ask-client');
      const labels = has ? i.labels.filter((l) => l !== 'ask-client') : i.labels.concat(['ask-client']);
      await gh(R('/issues/' + i.n), { method: 'PATCH', body: { labels } });
      toast(has ? 'از گزارش کارفرما برداشته شد.' : 'برای گزارش کارفرما نشان‌دار شد.', 'ok');
      await loadAll(); closeDrawer(true); openItem(i.n);
    });
    if (d) d.onclick = () => modal('ثبت انجام کار',
      '<div class="form-row"><label>چه کاری انجام شد؟ (اطلاعات دریافتی را همین‌جا بنویسید؛ رمز و اطلاعات ورود ننویسید)</label><textarea class="input" id="done-text" rows="8"></textarea></div><div class="form-row">' + fileInput('done-files') + '</div><div class="form-row"><label>زمان صرف‌شده (ساعت)</label><input class="input" id="done-h" style="max-width:140px" placeholder="۲"></div>',
      [['ثبت و بستن کار', 'ok', async () => {
        const t = $('#done-text').value.trim(), hrs = toEn($('#done-h').value).replace(/[^\d.]/g, '');
        if (!t) throw new Error('توضیح کار را بنویسید.');
        const files = Array.from(($('#done-files') || {}).files || []);
        if (files.length) toast('در حال آپلود ' + faD(files.length) + ' فایل...');
        const up = await uploadFiles(files, i.project);
        await gh(R('/issues/' + i.n + '/comments'), { method: 'POST', body: { body: '@مدیر این کار انجام شد:\n' + t + (hrs ? '\n\nزمان: ' + hrs + ' ساعت' : '') + filesMd(up) + '\n\nاطلاعات و فایل‌های بالا را در پروژه ثبت کن و کارهایی را که منتظر این کار بودند راه بینداز.' } });
        await gh(R('/issues/' + i.n), { method: 'PATCH', body: { state: 'closed', state_reason: 'completed' } });
        toast('کار ثبت و بسته شد ✔', 'ok');
        await loadAll(); closeDrawer(true); route();
        return true;
      }]]);
    try {
      const [comments] = await Promise.all([gh(R('/issues/' + i.n + '/comments?per_page=100')), fill(i, 'issues')]);
      const prs = D.pulls.filter((p) => p.issue === i.n);
      const lastBot = comments.filter((c) => /\[bot\]$/.test(c.user.login) || c.user.type === 'Bot').pop();
      const q = i.blocked && lastBot ? '<div class="card summary-card"><div class="verdict warn">❓ مدیر منتظر جواب شماست</div><div class="md">' + md(stripDetails(lastBot.body)) + '</div>' + composeBox(i.n, 'جواب شما به مدیر...') + '</div>' : '';
      const fsum = fileSummary(i.body);
      $('#dbody').innerHTML = q + (prs.length ? '<div class="card mt"><h2>خروجی‌های این کار</h2><div class="list">' + prs.map(outputItem).join('') + '</div></div>' : '') +
        (fsum.points.length ? '<div class="card mt">' + ul(fsum.points) + '</div>' : '') +
        '<details class="more card mt"><summary>شرح کامل کار</summary><div class="md">' + md(i.body) + '</div></details>' +
        '<details class="more card mt"' + (q ? '' : ' open') + '><summary>گفتگو (' + faD(comments.length) + ')</summary>' + commentsHtml(comments) + (q ? '' : composeBox(i.n)) + '</details>';
      bindCompose($('#dbody'), i.n, i.project);
      $$('#dbody [data-open]').forEach((el) => el.onclick = () => openItem(+el.dataset.open));
    } catch (e) { $('#dbody').innerHTML = '<div class="empty">' + esc(e.message) + '</div>'; }
  }

  /* ===================== پنجره‌ی تأیید ===================== */
  function modal(title, html, buttons, onCancel) {
    const host = document.createElement('div');
    host.className = 'wk';
    const wrap = document.createElement('div');
    host.appendChild(wrap);
    wrap.className = 'drawer-bg';
    wrap.style.cssText = 'justify-content:center;align-items:center;z-index:60';
    wrap.innerHTML = '<div class="card" style="width:min(560px,92vw);max-height:90vh;overflow:auto"><h2>' + esc(title) + '</h2><div>' + html + '</div><div class="actions" style="display:flex;gap:.5rem;margin-top:1rem;justify-content:flex-end">' +
      buttons.map((b, k) => '<button class="btn ' + b[1] + '" data-mb="' + k + '">' + esc(b[0]) + '</button>').join('') + '<button class="btn" data-mc>انصراف</button></div></div>';
    document.body.appendChild(host);
    bindFileList(wrap);
    const close = (cancelled) => { host.remove(); if (cancelled && onCancel) try { onCancel(); } catch (_) { /* ignore */ } };
    wrap.addEventListener('click', (e) => { if (e.target === wrap) close(true); });
    $('[data-mc]', wrap).onclick = () => close(true);
    $$('[data-mb]', wrap).forEach((el) => el.onclick = () => guard(el, async () => { if (await buttons[+el.dataset.mb][2](el)) close(); }));
  }

  /* ===================== کلیک‌های عمومی ===================== */
  document.addEventListener('click', (e) => {
    const it = e.target.closest('[data-open]');
    if (it && CTX && !e.target.closest('a')) { openItem(+it.dataset.open); }
  });
  document.addEventListener('click', (e) => {
    const b = CTX && e.target.closest('[data-approve]');
    if (b) { const p = D.pulls.find((x) => x.n === +b.dataset.approve); if (p) approveModal(p); }
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && CTX) closeDrawer(); });

  window.Work = {
    init(ctx) { CTX = ctx; }, D, load: loadAll, stats: projectStats, todoItems, reportCard, projectTab, openItem, closeDrawer,
    count: () => awaiting().length,
    views: { outputs: viewOutputs, tasks: viewTasks, agents: viewAgents, reports: viewReports, request: viewRequest, activity: viewActivity }
  };
})();
