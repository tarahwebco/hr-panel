/* متن قرارداد: فرم مشخصات و ساخت فایل Word. متن خود قرارداد از سرور می‌آید. */
(function () {
  'use strict';

  const FONT = 'Doran';
  const fa = (s) => String(s).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d]);
  const xml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  // تاریخ‌ها درون متن راست‌به‌چپ به‌هم نریزند
  const text = (s) => xml(fa(String(s).replace(/\d{4}\/\d{2}\/\d{2}/g, '\u2066$&\u2069')));
  const tw = (cm) => Math.round(cm * 567);
  const emu = (cm) => Math.round(cm * 360000);

  /* ---------- اجزای Word ---------- */
  function run(t, o) {
    const sz = Math.round((o.size || 11.5) * 2);
    return '<w:r><w:rPr><w:rFonts w:ascii="' + FONT + '" w:hAnsi="' + FONT + '" w:eastAsia="' + FONT + '" w:cs="' + FONT + '"/>' +
      (o.bold ? '<w:b/><w:bCs/>' : '') + (o.color ? '<w:color w:val="' + o.color + '"/>' : '') +
      '<w:sz w:val="' + sz + '"/><w:szCs w:val="' + sz + '"/><w:rtl/><w:lang w:bidi="fa-IR"/></w:rPr><w:t xml:space="preserve">' + text(t) + '</w:t></w:r>';
  }
  function para(content, o) {
    o = o || {};
    const before = Math.round((o.before || 0) * 20), after = Math.round((o.after === undefined ? 4 : o.after) * 20);
    return '<w:p><w:pPr>' + (o.keep ? '<w:keepNext/>' : '') + '<w:bidi/><w:spacing w:before="' + before + '" w:after="' + after + '" w:line="276" w:lineRule="auto"/>' +
      (o.align === 'center' ? '<w:jc w:val="center"/>' : '') + '</w:pPr>' + content + '</w:p>';
  }
  const textPara = (t, o) => para(run(t, o || {}), o);
  function table(rows, widths, o) {
    const line = (n) => '<w:' + n + ' w:val="' + (o.border ? 'single' : 'nil') + '" w:sz="4" w:space="0" w:color="808080"/>';
    return '<w:tbl><w:tblPr><w:bidiVisual/><w:tblW w:w="' + tw(widths.reduce((a, b) => a + b, 0)) + '" w:type="dxa"/><w:jc w:val="center"/><w:tblBorders>' +
      ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(line).join('') + '</w:tblBorders><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>' +
      widths.map((w) => '<w:gridCol w:w="' + tw(w) + '"/>').join('') + '</w:tblGrid>' +
      rows.map((r, i) => '<w:tr><w:trPr><w:cantSplit/>' + (o.head && !i ? '<w:tblHeader/>' : '') + '</w:trPr>' + r.map((v, j) =>
        '<w:tc><w:tcPr><w:tcW w:w="' + tw(widths[j]) + '" w:type="dxa"/>' + (o.head && !i ? '<w:shd w:val="clear" w:color="auto" w:fill="F2F2F2"/>' : '') + '</w:tcPr>' +
        String(v).split('\n').map((l) => textPara(l, { size: o.size || 10.5, bold: o.head && !i, before: 1, after: 1 })).join('') + '</w:tc>').join('') + '</w:tr>').join('') + '</w:tbl>';
  }
  function image(rid, id, wcm, hcm) {
    return '<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="' + emu(wcm) + '" cy="' + emu(hcm) + '"/><wp:docPr id="' + id + '" name="img' + id + '"/>' +
      '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="' + id + '" name="img' + id + '.png"/><pic:cNvPicPr/></pic:nvPicPr>' +
      '<pic:blipFill><a:blip r:embed="' + rid + '"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' + emu(wcm) + '" cy="' + emu(hcm) + '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>';
  }

  /* ---------- فشرده‌ساز ساده‌ی ZIP (بدون فشرده‌سازی) ---------- */
  const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  const crc32 = (b) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  function zip(files) {
    const enc = new TextEncoder(), parts = [], central = [];
    let offset = 0;
    const header = (values) => { const out = []; values.forEach(([v, n]) => { for (let i = 0; i < n; i++) out.push((v >>> (8 * i)) & 255); }); return new Uint8Array(out); };
    files.forEach(([name, content]) => {
      const n = enc.encode(name), d = typeof content === 'string' ? enc.encode(content) : content, crc = crc32(d);
      const common = [[20, 2], [0x800, 2], [0, 2], [0, 2], [0x21, 2], [crc, 4], [d.length, 4], [d.length, 4], [n.length, 2], [0, 2]];
      parts.push(header([[0x04034b50, 4]].concat(common)), n, d);
      central.push(header([[0x02014b50, 4], [20, 2]].concat(common, [[0, 2], [0, 2], [0, 2], [0, 4], [offset, 4]])), n);
      offset += 30 + n.length + d.length;
    });
    const size = central.reduce((s, x) => s + x.length, 0);
    return new Blob(parts.concat(central, [header([[0x06054b50, 4], [0, 2], [0, 2], [files.length, 2], [files.length, 2], [size, 4], [offset, 4], [0, 2]])]),
      { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
  }

  const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ' +
    'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
  const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/';
  const rels = (list) => HEAD + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    list.map(([id, type, target]) => '<Relationship Id="' + id + '" Type="' + REL + type + '" Target="' + target + '"/>').join('') + '</Relationships>';

  function buildDocx(doc, logo, foot) {
    const body = doc.blocks.map((b) => b.t === 'table' ? table(b.rows, b.widths, { head: b.head, border: true }) + para('', { after: 2 }) : textPara(b.text, b)).join('');
    const document = HEAD + '<w:document ' + NS + '><w:body>' + body + '<w:sectPr><w:headerReference w:type="default" r:id="rId2"/><w:footerReference w:type="default" r:id="rId3"/>' +
      '<w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="' + tw(2.6) + '" w:right="' + tw(2.2) + '" w:bottom="' + tw(3.9) + '" w:left="' + tw(2.2) + '" w:header="' + tw(0.8) + '" w:footer="' + tw(0.7) + '" w:gutter="0"/><w:bidi/></w:sectPr></w:body></w:document>';
    const header = HEAD + '<w:hdr ' + NS + '>' + para(image('rId1', 1, 1.58, 1.35), { align: 'center', after: 0 }) + '</w:hdr>';
    const page = '<w:fldSimple w:instr="PAGE">' + run('1', { size: 8.5, color: '777777' }) + '</w:fldSimple>';
    const footer = HEAD + '<w:ftr ' + NS + '>' + table([[doc.sign[0], doc.sign[1]], ['امضا و تاریخ:', 'امضا و تاریخ:']], [8.2, 8.2], { size: 9 }) +
      para(image('rId1', 2, 1.94, 0.95), { align: 'center', before: 3, after: 0 }) + para(run('صفحه‌ی ', { size: 8.5, color: '777777' }) + page, { align: 'center', after: 0 }) + '</w:ftr>';
    const styles = HEAD + '<w:styles ' + NS + '><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="' + FONT + '" w:hAnsi="' + FONT + '" w:eastAsia="' + FONT + '" w:cs="' + FONT + '"/><w:sz w:val="23"/><w:szCs w:val="23"/><w:lang w:bidi="fa-IR"/></w:rPr></w:rPrDefault></w:docDefaults></w:styles>';
    const types = HEAD + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/>' +
      [['document', 'document.main'], ['styles', 'styles'], ['header1', 'header'], ['footer1', 'footer']].map(([f, t]) => '<Override PartName="/word/' + f + '.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.' + t + '+xml"/>').join('') + '</Types>';
    return zip([
      ['[Content_Types].xml', types],
      ['_rels/.rels', rels([['rId1', 'officeDocument', 'word/document.xml']])],
      ['word/document.xml', document], ['word/styles.xml', styles], ['word/header1.xml', header], ['word/footer1.xml', footer],
      ['word/_rels/document.xml.rels', rels([['rId1', 'styles', 'styles.xml'], ['rId2', 'header', 'header1.xml'], ['rId3', 'footer', 'footer1.xml']])],
      ['word/_rels/header1.xml.rels', rels([['rId1', 'image', 'media/logo.png']])],
      ['word/_rels/footer1.xml.rels', rels([['rId1', 'image', 'media/footer.png']])],
      ['word/media/logo.png', logo], ['word/media/footer.png', foot]
    ]);
  }

  async function download(doc) {
    const get = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error('فایل لوگو بارگذاری نشد.'); return new Uint8Array(await r.arrayBuffer()); };
    const [logo, foot] = await Promise.all([get('assets/contract-logo.png'), get('assets/contract-footer.png')]);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(buildDocx(doc, logo, foot));
    a.download = doc.filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }

  /* ---------- فرم ---------- */
  const COMPANY = [['name', 'نام مشاور (طرف قرارداد)'], ['brand', 'نام مجموعه'], ['national_id', 'کد / شناسه‌ی ملی'], ['phone', 'تلفن'], ['address', 'نشانی'], ['iban', 'شماره‌ی شبا'], ['iban_owner', 'صاحب حساب'], ['bank', 'بانک']];

  /* مشخصات قرارداد؛ داخل فرم تعریف و ویرایش پروژه قرار می‌گیرد */
  const TEXTS = ['client_title', 'client_name', 'client_national_id', 'client_phone', 'client_address', 'business', 'contract_no', 'contract_date', 'gift_title', 'outputs', 'timeline', 'extra'];

  // ماه بعد در تقویم شمسی
  function addMonths(key, n) {
    const m = key.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/);
    if (!m) return '';
    const i = +m[1] * 12 + (+m[2] - 1) + n, jy = Math.floor(i / 12), jm = i % 12 + 1;
    const jd = Math.min(+m[3], jm <= 6 ? 31 : jm <= 11 ? 30 : 29);
    return jy + '/' + String(jm).padStart(2, '0') + '/' + String(jd).padStart(2, '0');
  }
  // یک قسط نقد (تاریخ شروع) و باقی‌مانده در چند چک ماهانه
  function splitPayments(total, cash, count, start, firstCheck) {
    const list = [];
    cash = Math.min(cash, total);
    if (cash) list.push({ method: 'نقد', date: start, amount: cash, check_no: '' });
    const rest = total - cash, n = Math.min(count, 60);
    if (!rest || !n) return list;
    const part = Math.floor(rest / n), first = firstCheck || addMonths(start, 1);
    for (let i = 0; i < n; i++) list.push({ method: 'چک', date: addMonths(first, i), amount: i === n - 1 ? rest - part * (n - 1) : part, check_no: '' });
    return list;
  }

  const num = (v) => v ? Number(v).toLocaleString('en-US') : '';

  function fields(d, services, h) {
    const { esc } = h;
    const input = (name, label, value, cls, ph) => '<label class="field"><span>' + label + '</span><input data-c="' + name + '" value="' + esc(value || '') + '"' + (cls ? ' class="' + cls + '"' : '') + (ph ? ' placeholder="' + ph + '"' : '') + '></label>';
    const area = (name, label, value, rows, ph) => '<label class="field"><span>' + label + '</span><textarea data-c="' + name + '" rows="' + rows + '"' + (ph ? ' placeholder="' + ph + '"' : '') + '>' + esc(value || '') + '</textarea></label>';
    return '<div class="form contract" data-contract><h3>مشخصات قرارداد</h3><p class="hint">مواردِ ستاره‌دار تا کامل نشوند، فایل قرارداد دانلود نمی‌شود. خودِ پروژه را می‌شود ناقص ثبت کرد و بعداً کامل کرد.</p>' +
      '<div class="row"><label class="field"><span>عنوان کارفرما *</span><select data-c="client_title">' + ['آقای', 'خانم', 'شرکت'].map((t) => '<option' + (t === d.client_title ? ' selected' : '') + '>' + t + '</option>').join('') + '</select></label>' +
      input('client_name', 'نام کامل در قرارداد *', d.client_name, '', 'خالی = نام کارفرمای بالا') + input('client_national_id', 'کد ملی / شناسه‌ی ملی *', d.client_national_id, 'ltr') + input('client_phone', 'تلفن *', d.client_phone, 'ltr', 'خالی = تلفن کارفرما') + '</div>' +
      '<div class="row">' + input('client_address', 'نشانی کارفرما *', d.client_address) + input('business', 'نام کسب‌وکار *', d.business, '', 'مثلاً: مجموعه‌ی یراق کابینت البرز') + '</div>' +
      '<div class="row">' + input('contract_no', 'شماره‌ی قرارداد', d.contract_no, 'ltr', 'خالی = خودکار') + input('contract_date', 'تاریخ قرارداد', d.contract_date, 'ltr', 'خالی = تاریخ شروع') + '</div>' +
      '<div class="field"><span class="flabel">خدمات این قرارداد *</span><div class="row">' + services.map(([k, t]) => '<label class="check"><input type="checkbox" data-svc value="' + k + '"' + (d.services.indexOf(k) >= 0 ? ' checked' : '') + '> ' + esc(t) + '</label>').join('') + '</div></div>' +
      '<div class="field"><span class="flabel">اقساط پرداخت * — بخشی نقد و بخشی چک</span><div class="row">' + input('split_cash', 'مبلغ نقد (تومان)', '', 'ltr') + input('split_count', 'تعداد چک', '', 'ltr') + input('split_first', 'سررسید اولین چک', '', 'ltr', 'خالی = یک ماه بعد از شروع') + '</div><p class="hint">با پر کردن این سه مورد، جدول زیر ساخته می‌شود. هر ردیف را می‌توانید دستی تغییر دهید. هزینه‌ی تبلیغات ماهانه جزو این مبلغ نیست.</p><div class="table-wrap"><table><thead><tr><th>روش</th><th>سررسید</th><th>مبلغ (تومان)</th><th>شماره‌ی چک</th><th></th></tr></thead><tbody data-pays></tbody></table></div>' +
      '<div class="actions"><button type="button" class="btn light sm" data-add>+ قسط</button><span class="small" data-sum></span></div></div>' +
      '<div class="row">' + area('outputs', 'خروجی‌ها و تعداد * — هر خط: عنوان | تعداد', d.outputs, 5, 'ریلز اینستاگرام | 8 در ماه') + area('timeline', 'زمان‌بندی * — هر خط: مرحله | زمان', d.timeline, 5) + '</div>' +
      '<div class="row">' + input('gift_title', 'خدمت هدیه (اختیاری)', d.gift_title) + input('gift_amount', 'ارزش هدیه (تومان)', num(d.gift_amount), 'ltr') + '</div>' +
      area('extra', 'شرایط اختصاصی (اختیاری) — هر خط یک بند', d.extra, 3) + '</div>';
  }

  // form: فرم پروژه (برای خواندن مبلغ، تاریخ‌ها و تعداد اقساط)
  function bind(form, d, h) {
    const { esc, toEn } = h;
    const root = form.querySelector('[data-contract]'), body = root.querySelector('[data-pays]');
    const amount = (s) => Number(toEn(s).replace(/[^\d]/g, '')) || 0;
    const val = (n) => form.elements[n] ? toEn(form.elements[n].value).trim() : '';
    const total = () => amount(val('contract_amount'));
    const payRow = (x) => '<tr><td><select data-f="method"><option' + (x.method !== 'چک' ? ' selected' : '') + '>نقد</option><option' + (x.method === 'چک' ? ' selected' : '') + '>چک</option></select></td>' +
      '<td><input data-f="date" class="ltr" value="' + esc(x.date || '') + '" placeholder="1405/10/05"></td><td><input data-f="amount" class="ltr" inputmode="numeric" value="' + num(x.amount) + '"></td>' +
      '<td><input data-f="check_no" class="ltr" value="' + esc(x.check_no || '') + '"></td><td><button type="button" class="btn light sm" data-del aria-label="حذف قسط">✕</button></td></tr>';
    const part = (n) => root.querySelector('[data-c=' + n + ']');
    // مقدارهای تقسیم از روی اقساط ذخیره‌شده
    const cashSaved = d.payments.filter((x) => x.method !== 'چک').reduce((a, x) => a + x.amount, 0);
    const checksSaved = d.payments.filter((x) => x.method === 'چک');
    part('split_cash').value = num(cashSaved);
    part('split_count').value = checksSaved.length || '';
    part('split_first').value = checksSaved.length ? checksSaved[0].date : '';
    const sum = () => {
      const s = [...body.querySelectorAll('[data-f=amount]')].reduce((a, x) => a + amount(x.value), 0), diff = total() - s;
      const el = root.querySelector('[data-sum]');
      el.textContent = !total() ? 'مبلغ کل قرارداد را بالا وارد کنید.' : 'جمع اقساط: ' + fa(num(s) || '0') + (diff ? ' — ' + fa(num(Math.abs(diff))) + (diff > 0 ? ' تومان کمتر از مبلغ قرارداد' : ' تومان بیشتر از مبلغ قرارداد') : ' ✓');
      el.classList.toggle('neg', !!diff && !!total());
    };
    const fill = (list) => { body.innerHTML = list.map(payRow).join(''); sum(); };
    const redo = () => {
      const cash = amount(part('split_cash').value), count = amount(part('split_count').value);
      if (total() && (cash || count) && val('start_date')) fill(splitPayments(total(), cash, count, val('start_date'), toEn(part('split_first').value).trim()));
      else sum();
    };
    fill(d.payments);
    form.addEventListener('input', (e) => {
      const t = e.target;
      if (t.matches('[data-f=amount], [data-c=gift_amount], [data-c=split_cash]')) t.value = num(amount(t.value));
      if (t.matches('[data-c^=split_]')) redo(); else sum();
    });
    root.querySelector('[data-add]').onclick = () => { body.insertAdjacentHTML('beforeend', payRow({})); sum(); };
    body.onclick = (e) => { const b = e.target.closest('[data-del]'); if (b) { b.closest('tr').remove(); sum(); } };
    // مقادیر فرم برای ذخیره
    return () => {
      const v = {};
      TEXTS.forEach((n) => { v[n] = root.querySelector('[data-c=' + n + ']').value; });
      v.gift_amount = amount(root.querySelector('[data-c=gift_amount]').value);
      v.services = [...root.querySelectorAll('[data-svc]:checked')].map((x) => x.value);
      v.payments = [...body.rows].map((tr) => ({ method: tr.querySelector('[data-f=method]').value, date: tr.querySelector('[data-f=date]').value, amount: amount(tr.querySelector('[data-f=amount]').value), check_no: tr.querySelector('[data-f=check_no]').value }));
      return v;
    };
  }

  const blank = () => ({ client_title: 'آقای', services: [], payments: [], timeline: 'برنامه‌ی اولیه‌ی مورد تأیید کارفرما | 7 روز کاری از شروع قرارداد\nگزارش ماهانه | پایان هر ماه' });

  window.Contract = {
    fields, bind, blank,
    // برگه‌ی «قرارداد»: وضعیت کامل بودن و دانلود
    async tab(P, id, h, edit) {
      const { api, esc, guard, toast } = h;
      const r = await api('GET', '/api/admin/projects/' + id + '/contract');
      const ok = !r.missing.length;
      P.innerHTML = (ok ? '<div class="status-line ok">مشخصات قرارداد کامل است.</div>' :
        '<div class="status-line warn"><b>برای دانلود، این موارد باید کامل شوند:</b></div><ul>' + r.missing.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul>') +
        '<div class="actions mt1"><button type="button" class="btn" data-dl' + (ok ? '' : ' disabled') + '>⬇ دریافت فایل Word قرارداد</button><button type="button" class="btn light" data-fill>' + (ok ? 'ویرایش مشخصات' : 'تکمیل مشخصات') + '</button></div>' +
        '<p class="hint">فایل با فونت دوران ساخته می‌شود. برای PDF، در Word «Save as PDF» بزنید.</p>';
      const b = P.querySelector('[data-fill]'); b.onclick = () => guard(b, edit);
      const dl = P.querySelector('[data-dl]');
      if (ok) dl.onclick = () => guard(dl, async () => { await download(await api('POST', '/api/admin/projects/' + id + '/contract', {})); toast('فایل قرارداد دانلود شد ✓', 'ok'); });
    },

    async companyCard(box, h) {
      const { api, esc, guard, toast } = h;
      const co = await api('GET', '/api/system/contract-company');
      box.innerHTML = '<h2>مشخصات ما در قرارداد</h2><p class="small muted">این مشخصات و شماره‌ی شبا در همه‌ی قراردادها می‌آید. فقط صاحب شرکت می‌تواند تغییرشان دهد.</p><form class="form">' +
        COMPANY.map(([k, t]) => '<label class="field"><span>' + t + '</span><input name="' + k + '" required value="' + esc(co[k] || '') + '"></label>').join('') + '<button class="btn" type="submit">ذخیره</button></form>';
      const f = box.querySelector('form');
      f.onsubmit = (e) => { e.preventDefault(); guard(f.querySelector('button'), async () => {
        await api('POST', '/api/system/contract-company', Object.fromEntries(COMPANY.map(([k]) => [k, f.elements[k].value])));
        toast('ذخیره شد ✓', 'ok');
      }); };
    },

    buildDocx
  };
})();
