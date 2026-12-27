'use strict';
/* Metin, kod, dönüştürücü ve QR araçları */
const TA = (label = 'Metin') => ['text', label, 'textarea', ''];
function textTool(id, cat, t, d, fields, run, go) { T({ id, cat, t, d, fields, run: async (c) => run(c.o, c), go }); }
const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = (s) => Uint8Array.from(atob(s.replace(/\s/g, '')), ch => ch.charCodeAt(0));
const enc = new TextEncoder(), dec = new TextDecoder('utf-8', { fatal: true });

textTool('sayac', 'metin', 'Kelime ve Karakter Sayacı', 'Kelime, karakter, cümle ve okuma süresi', [TA()], (o) => {
  const t = o.text, w = (t.match(/[\p{L}\p{N}]+(?:['’.-][\p{L}\p{N}]+)*/gu) || []).length;
  return { labels: true, text: ['Kelime: ' + w, 'Karakter: ' + [...t].length, 'Boşluksuz karakter: ' + [...t.replace(/\s/g, '')].length, 'Cümle: ' + t.split(/[.!?…]+/).filter(s => s.trim()).length, 'Satır: ' + (t ? t.split('\n').length : 0), 'Paragraf: ' + t.split(/\n\s*\n/).filter(s => s.trim()).length, 'Okuma süresi: yaklaşık ' + Math.ceil(w / 200) + ' dk'].join('\n') };
}, 'Say');

textTool('karsilastir', 'metin', 'Metin Karşılaştır', 'İki metin arasındaki satır farklarını gösterir', [['a', 'Birinci metin', 'textarea'], ['b', 'İkinci metin', 'textarea']], (o) => {
  const A = o.a.split('\n'), B = o.b.split('\n');
  if (A.length * B.length > 4e6) fail('Metinler çok uzun (yaklaşık 2000 satıra kadar)');
  const L = Array.from({ length: A.length + 1 }, () => new Uint16Array(B.length + 1));
  for (let i = A.length - 1; i >= 0; i--) for (let j = B.length - 1; j >= 0; j--) L[i][j] = A[i] === B[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const box = h('pre', { class: 'diff' }); let i = 0, j = 0, add = 0, del = 0;
  while (i < A.length || j < B.length) {
    if (i < A.length && j < B.length && A[i] === B[j]) { box.append(h('div', {}, '  ' + A[i])); i++; j++; }
    else if (j < B.length && (i >= A.length || L[i][j + 1] >= L[i + 1][j])) { box.append(h('div', { class: 'add' }, '+ ' + B[j++])); add++; }
    else { box.append(h('div', { class: 'del' }, '- ' + A[i++])); del++; }
  }
  return { html: box, note: add || del ? add + ' eklenen, ' + del + ' silinen satır' : 'Metinler aynı.' };
}, 'Karşılaştır');

textTool('harf', 'metin', 'Büyük / Küçük Harf', 'Türkçe İ/ı kurallarına uygun dönüştürme', [TA(), ['m', 'Biçim', 'select', 'u', [['u', 'BÜYÜK HARF'], ['l', 'küçük harf'], ['t', 'Her Kelime Büyük'], ['s', 'Cümle düzeni']]]], (o) => {
  const l = o.text.toLocaleLowerCase('tr'), up = (s) => s.toLocaleUpperCase('tr');
  return { text: o.m === 'u' ? up(o.text) : o.m === 'l' ? l : o.m === 't' ? l.replace(/(^|[\s(\["“-])(\p{L})/gu, (_, a, b) => a + up(b)) : l.replace(/(^\s*|[.!?…]\s+|\n\s*)(\p{L})/gu, (_, a, b) => a + up(b)) };
});

textTool('json', 'metin', 'JSON Biçimlendir / Doğrula', 'Düzenler, küçültür ve hataları gösterir', [TA('JSON'), ['m', 'İşlem', 'select', '2', [['2', 'Biçimlendir'], ['0', 'Küçült']]]], (o) => {
  let v; try { v = JSON.parse(o.text); } catch (e) { fail('Geçersiz JSON: ' + e.message); }
  return { text: JSON.stringify(v, null, +o.m), note: '✔ Geçerli JSON', textName: 'veri.json' };
});

textTool('base64', 'metin', 'Base64 Kodla / Çöz', 'UTF-8 uyumlu', [TA(), ['m', 'İşlem', 'select', 'e', [['e', 'Kodla'], ['d', 'Çöz']]]], (o) => {
  try { return { text: o.m === 'e' ? b64(enc.encode(o.text)) : dec.decode(unb64(o.text)) }; } catch { fail('Geçerli bir Base64 metni değil (veya UTF-8 metin içermiyor)'); }
});
textTool('url', 'metin', 'URL Kodla / Çöz', 'Adres parametreleri için', [TA(), ['m', 'İşlem', 'select', 'e', [['e', 'Kodla'], ['d', 'Çöz']]]], (o) => {
  try { return { text: o.m === 'e' ? encodeURIComponent(o.text) : decodeURIComponent(o.text) }; } catch { fail('Geçersiz URL kodlaması'); }
});

textTool('sifrele', 'metin', 'Metin Şifrele', 'AES-256-GCM ile parola korumalı şifreleme', [TA(), ['p', 'Parola', 'password'], ['m', 'İşlem', 'select', 'e', [['e', 'Şifrele'], ['d', 'Şifre çöz']]]], async (o) => {
  if (!o.p) fail('Parola girin');
  const key = async (salt) => crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 310000, hash: 'SHA-256' }, await crypto.subtle.importKey('raw', enc.encode(o.p), 'PBKDF2', false, ['deriveKey']), { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  if (o.m === 'e') {
    const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(salt), enc.encode(o.text)));
    const all = new Uint8Array(28 + ct.length); all.set(salt); all.set(iv, 16); all.set(ct, 28);
    return { text: b64(all) };
  }
  try { const a = unb64(o.text); return { text: dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: a.slice(16, 28) }, await key(a.slice(0, 16)), a.slice(28))) }; }
  catch { fail('Parola yanlış veya şifreli metin bozuk'); }
});

T({ id: 'hash', cat: 'metin', t: 'Hash (Özet) Oluştur', d: 'Metin veya dosyanın SHA-1/256/384/512 özeti', fields: [TA('Metin (dosya seçmezseniz)')],
  extra() { const p = filePicker({}, null); return { el: p.el, update() {}, p }; },
  async run(c) {
    const f = c.extra.p.files[0];
    if (f && f.size > 500e6) fail('Dosya 500 MB’tan büyük olamaz');
    const data = f ? await f.arrayBuffer() : enc.encode(c.o.text), res = [];
    for (const a of ['SHA-1', 'SHA-256', 'SHA-384', 'SHA-512']) res.push(a + ':\n' + [...new Uint8Array(await crypto.subtle.digest(a, data))].map(x => x.toString(16).padStart(2, '0')).join(''));
    return { text: res.join('\n\n') };
  } });

textTool('regex', 'metin', 'Regex Test', 'Düzenli ifade eşleşmelerini listeler', [['re', 'İfade', 'text', '', '\\d+'], ['fl', 'Bayraklar', 'text', 'g'], TA('Test metni')], async (o, c) => {
  // Ayrı iş parçacığında: hatalı ifadeler arayüzü kilitlemesin
  const src = 'onmessage=e=>{try{const[r,f,t]=e.data,x=new RegExp(r,f.includes("g")?f:f+"g");const m=[];for(const a of t.matchAll(x)){m.push([a.index,a[0],a.slice(1)]);if(m.length>=500)break}postMessage({m})}catch(err){postMessage({err:err.message})}}';
  const w = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
  const r = await new Promise((ok, no) => {
    const to = setTimeout(() => { w.terminate(); no(new Error('İfade çok uzun sürdü (olası sonsuz geri izleme)')); }, 3000);
    c.onAbort(() => { clearTimeout(to); w.terminate(); no(new Error('İptal edildi')); });
    w.onmessage = e => { clearTimeout(to); ok(e.data); }; w.postMessage([o.re, o.fl, o.text]);
  });
  w.terminate(); if (r.err) fail(r.err);
  return { text: r.m.map(([i, m, g]) => '@' + i + ': ' + m + (g.length ? '  [' + g.join(' | ') + ']' : '')).join('\n'), note: r.m.length + ' eşleşme' };
}, 'Test et');

textTool('lorem', 'metin', 'Lorem Ipsum', 'Deneme metni üretir', [['n', 'Paragraf sayısı', 'number', 3]], (o) => {
  const w = 'lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua enim ad minim veniam quis nostrud exercitation ullamco laboris nisi aliquip ex ea commodo consequat'.split(' ');
  const r = (n) => Math.floor(Math.random() * n);
  const s = () => { const a = Array.from({ length: 8 + r(9) }, () => w[r(w.length)]).join(' '); return a[0].toUpperCase() + a.slice(1) + '.'; };
  return { text: Array.from({ length: Math.min(50, Math.max(1, o.n)) }, (_, i) => (i ? '' : 'Lorem ipsum dolor sit amet. ') + Array.from({ length: 3 + r(3) }, s).join(' ')).join('\n\n') };
}, 'Üret');

T({ id: 'markdown', cat: 'metin', t: 'Markdown Düzenleyici', d: 'Canlı önizleme, MD ve HTML kaydetme',
  async ui(root) {
    await lib('marked.umd.js', 'purify.min.js');
    const ta = h('textarea', { rows: 10, 'aria-label': 'Markdown' }), pv = h('div', { class: 'preview' });
    ta.value = store.get('md', L('# Başlık\n\n**Kalın** ve *eğik* yazı.\n\n- madde'));
    const html = () => DOMPurify.sanitize(marked.parse(ta.value), { FORBID_TAGS: ['img', 'style', 'form'] });
    const draw = () => { pv.innerHTML = html(); store.set('md', ta.value); };
    ta.addEventListener('input', draw);
    root.append(ta, h('div', { class: 'row' },
      h('button', { onclick: () => saveFile(out('belge.md', ta.value, 'text/markdown')) }, 'MD kaydet'),
      h('button', { class: 'sec', onclick: () => saveFile(out('belge.html', '<!doctype html><meta charset="utf-8">' + html(), 'text/html')) }, 'HTML kaydet')), pv);
    draw();
  } });

/* ---------- Veri dönüştürücüler ---------- */
const FILE_OR_TEXT = () => { const p = filePicker({ accept: '.json,.xml,.yaml,.yml,.csv,.txt,.md,.html,.htm' }, null); return { el: p.el, update() {}, p }; };
async function inputText(c) {
  const f = c.extra.p.files[0];
  if (f && f.size > 20e6) fail('Metin dosyası 20 MB’tan büyük olamaz');
  const t = f ? await f.text() : c.o.text; if (!t.trim()) fail('Metin yazın veya dosya seçin');
  return { t, name: f ? baseName(f.name) : 'donusum' };
}
T({ id: 'veri-donustur', cat: 'donustur', t: 'JSON · XML · YAML · CSV', d: 'Yapılandırılmış verileri birbirine çevirir', extra: FILE_OR_TEXT,
  fields: [TA('Veri (dosya seçmezseniz)'), ['from', 'Kaynak', 'select', 'json', ['json', 'xml', 'yaml', 'csv']], ['to', 'Hedef', 'select', 'yaml', ['json', 'xml', 'yaml', 'csv']]],
  async run(c) {
    await lib('fxp.min.js', 'js-yaml.min.js', 'papaparse.min.js');
    const { t, name } = await inputText(c); let v;
    if (c.o.from === 'json') v = JSON.parse(t);
    else if (c.o.from === 'yaml') v = jsyaml.load(t);
    else if (c.o.from === 'xml') { const ok = fxp.XMLValidator.validate(t); if (ok !== true) fail('Geçersiz XML, satır ' + ok.err.line + ': ' + ok.err.msg); v = new fxp.XMLParser({ ignoreAttributes: false }).parse(t); }
    else { const r = Papa.parse(t.trim(), { header: true, skipEmptyLines: true }); if (r.errors.some(e => e.code !== 'UndetectableDelimiter')) fail('CSV hatası: ' + r.errors[0].message); v = r.data; }
    let s;
    if (c.o.to === 'json') s = JSON.stringify(v, null, 2);
    else if (c.o.to === 'yaml') s = jsyaml.dump(v);
    else if (c.o.to === 'xml') s = '<?xml version="1.0" encoding="UTF-8"?>\n' + new fxp.XMLBuilder({ ignoreAttributes: false, format: true }).build({ root: Array.isArray(v) ? { item: v } : v });
    else { const rows = Array.isArray(v) ? v : [v]; if (!rows.every(r => r && typeof r === 'object')) fail('CSV için kayıt listesi gerekir'); const cols = [...new Set(rows.flatMap(Object.keys))]; s = Papa.unparse({ fields: cols, data: rows.map(r => cols.map(k => r[k] && typeof r[k] === 'object' ? JSON.stringify(r[k]) : r[k])) }); }
    return { text: s, textName: name + '.' + c.o.to };
  } });
T({ id: 'md-html', cat: 'donustur', t: 'Markdown ↔ HTML', d: 'İki yönlü dönüştürme', extra: FILE_OR_TEXT, fields: [TA('İçerik (dosya seçmezseniz)'), ['m', 'Yön', 'select', 'h', [['h', 'Markdown → HTML'], ['m', 'HTML → Markdown']]]],
  async run(c) {
    const { t, name } = await inputText(c);
    if (c.o.m === 'h') { await lib('marked.umd.js'); return { text: marked.parse(t), textName: name + '.html' }; }
    await lib('turndown.js'); return { text: new TurndownService({ headingStyle: 'atx' }).turndown(t), textName: name + '.md' };
  } });

T({ id: 'docx', cat: 'donustur', t: 'Word (DOCX) → Metin / HTML', d: 'Belge içeriğini çıkarır', files: { accept: '.docx' }, fields: [['to', 'Hedef', 'select', 'txt', [['txt', 'TXT'], ['html', 'HTML']]]],
  async run(c) {
    await lib('mammoth.browser.min.js');
    const a = { arrayBuffer: await c.file.arrayBuffer() };
    const r = c.o.to === 'txt' ? await mammoth.extractRawText(a) : await mammoth.convertToHtml(a);
    return { text: r.value, textName: baseName(c.file.name) + '.' + c.o.to };
  } });
/* Basit metin yerleşimli PDF */
async function textToPdf(text, size = 11) {
  await needPdfLib();
  const d = await PDFLib.PDFDocument.create(), f = await uniFont(d), W = 595.28, H = 841.89, m = 50;
  let p = d.addPage([W, H]), y = H - m;
  for (const para of text.replace(/\t/g, '    ').split(/\r?\n/)) {
    let line = '';
    const lines = [];
    for (const word of para.split(' ')) {
      let tryL = line ? line + ' ' + word : word;
      if (f.widthOfTextAtSize(tryL, size) <= W - 2 * m) { line = tryL; continue; }
      if (line) lines.push(line); line = word;
      while (f.widthOfTextAtSize(line, size) > W - 2 * m) { let k = line.length - 1; while (k > 1 && f.widthOfTextAtSize(line.slice(0, k), size) > W - 2 * m) k--; lines.push(line.slice(0, k)); line = line.slice(k); }
    }
    lines.push(line);
    for (const l of lines) { if (y < m) { p = d.addPage([W, H]); y = H - m; } if (l) p.drawText(l, { x: m, y, size, font: f }); y -= size * 1.4; }
    await tick();
  }
  return d.save();
}
T({ id: 'metin-pdf', cat: 'donustur', t: 'TXT / Word → PDF', d: 'Metni PDF yapar. Word’de yalnızca yazı aktarılır; biçim ve görseller aktarılmaz', files: { accept: '.txt,.docx,.md,text/plain' }, fields: [['size', 'Punto', 'number', 11]],
  async run(c) {
    let t;
    if (extOf(c.file.name) === 'docx') { await lib('mammoth.browser.min.js'); t = (await mammoth.extractRawText({ arrayBuffer: await c.file.arrayBuffer() })).value; }
    else t = await c.file.text();
    return { files: [out(baseName(c.file.name) + '.pdf', await textToPdf(t, Math.min(40, Math.max(6, c.o.size))), 'application/pdf')] };
  } });
T({ id: 'excel-csv', cat: 'donustur', t: 'Excel (XLSX) ↔ CSV', d: 'Sayfaları CSV yapar veya CSV’den Excel üretir', files: { accept: '.xlsx,.csv' },
  async run(c) {
    await lib('exceljs.min.js', 'papaparse.min.js');
    const wb = new ExcelJS.Workbook(), b = baseName(c.file.name);
    if (extOf(c.file.name) === 'csv') {
      const ws = wb.addWorksheet('Sayfa1'); Papa.parse(await c.file.text(), { skipEmptyLines: true }).data.forEach(r => ws.addRow(r.map(v => /^-?(0|[1-9]\d{0,14})(\.\d+)?$/.test(v) ? Number(v) : v)));
      return { files: [out(b + '.xlsx', await wb.xlsx.writeBuffer(), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')] };
    }
    if (extOf(c.file.name) !== 'xlsx') fail('XLSX veya CSV dosyası seçin');
    await wb.xlsx.load(await c.file.arrayBuffer());
    const files = wb.worksheets.map(ws => {
      const rows = [];
      ws.eachRow({ includeEmpty: true }, r => { const a = []; for (let i = 1; i <= ws.columnCount; i++) { const cell = r.getCell(i); let v = cell.value; if (v && typeof v === 'object') v = v instanceof Date ? v.toISOString().slice(0, 10) : v.result !== undefined ? v.result : cell.text; a.push(v == null ? '' : v); } rows.push(a); });
      return out(b + '-' + baseName(ws.name) + '.csv', '\ufeff' + Papa.unparse(rows), 'text/csv');
    });
    return { files, note: 'Formüllerin kayıtlı son değerleri aktarılır; biçimlendirme CSV’de yoktur.' };
  } });

T({ id: 'zip', cat: 'donustur', t: 'ZIP Oluştur', d: 'Dosyaları tek arşivde toplar', files: { multi: true },
  async run(c) {
    await lib('fflate.js'); const z = {}; let total = 0;
    for (const f of c.files) { total += f.size; if (total > 300e6) fail('Toplam 300 MB sınırı aşıldı'); let n = f.name, i = 1; while (z[n]) n = baseName(f.name) + '-' + (i++) + '.' + extOf(f.name); z[n] = new Uint8Array(await f.arrayBuffer()); c.check(); }
    return { files: [out('arsiv.zip', fflate.zipSync(z), 'application/zip')] };
  } });
T({ id: 'zip-ac', cat: 'donustur', t: 'ZIP / GZIP Aç', d: 'Arşiv içindeki dosyaları çıkarır', files: { accept: '.zip,.gz' },
  async run(c) {
    await lib('fflate.js');
    if (c.file.size > 200e6) fail('Arşiv 200 MB’tan büyük olamaz');
    const u = new Uint8Array(await c.file.arrayBuffer());
    if (u[0] === 0x1f && u[1] === 0x8b) return { files: [out(c.file.name.replace(/\.gz$/i, '') || 'dosya', fflate.gunzipSync(u))] };
    let total = 0;
    const z = fflate.unzipSync(u, { filter: f => { total += f.originalSize; if (total > 500e6) fail('Arşiv açılınca 500 MB’ı aşıyor'); return !f.name.endsWith('/'); } });
    const MIME = { jpg: 'image/jpeg', png: 'image/png', pdf: 'application/pdf', txt: 'text/plain' };
    return { files: Object.entries(z).map(([n, d]) => out(n.split('/').map(p => p.replace(/[\\:*?"<>|]/g, '_')).filter(p => p && p !== '..').join('_'), d, MIME[extOf(n)])) };
  } });
T({ id: 'gzip', cat: 'donustur', t: 'GZIP Sıkıştır', d: 'Tek dosyayı .gz yapar', files: {},
  async run(c) { await lib('fflate.js'); if (c.file.size > 200e6) fail('En fazla 200 MB'); return { files: [out(c.file.name + '.gz', fflate.gzipSync(new Uint8Array(await c.file.arrayBuffer())), 'application/gzip')] }; } });

/* ---------- QR ve Barkod ---------- */
function qrPng(data, ec = 'M', fg = '#000000') {
  if (!data) fail('İçerik boş');
  qrcode.stringToBytes = qrcode.stringToBytesFuncs['UTF-8'];
  let q; try { q = qrcode(0, ec); q.addData(data, 'Byte'); q.make(); } catch { fail('İçerik QR koda sığmayacak kadar uzun'); }
  const n = q.getModuleCount(), s = Math.max(4, Math.floor(1024 / (n + 8))), cv = h('canvas'); cv.width = cv.height = (n + 8) * s;
  const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.fillStyle = fg;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) g.fillRect((x + 4) * s, (y + 4) * s, s, s);
  return canvasBlob(cv);
}
const wifiEsc = (s) => s.replace(/([\\;,:"])/g, '\\$1');
function qrTool(id, t, d, fields, build) {
  T({ id, cat: 'qr', t, d, go: 'QR oluştur', fields: fields.concat([['ec', 'Hata düzeltme', 'select', 'M', ['L', 'M', 'Q', 'H']], ['fg', 'Renk (koyu seçin)', 'color', '#000000']]),
    async run(c) { await lib('qrcode.js'); return { files: [out(id + '.png', await qrPng(build(c.o), c.o.ec, c.o.fg))] }; } });
}
qrTool('qr-metin', 'QR: Metin', 'Herhangi bir metinden QR kod', [TA()], o => o.text);
qrTool('qr-url', 'QR: Web Adresi', 'Bağlantı QR kodu', [['u', 'Adres', 'url', '', 'https://']], o => o.u.trim());
qrTool('qr-wifi', 'QR: Wi-Fi', 'Misafirler okutup ağa bağlanır', [['s', 'Ağ adı (SSID)'], ['p', 'Parola'], ['a', 'Güvenlik', 'select', 'WPA', [['WPA', 'WPA/WPA2/WPA3'], ['WEP', 'WEP'], ['nopass', 'Parolasız']]]], o => { if (!o.s) fail('Ağ adını yazın'); return 'WIFI:T:' + o.a + ';S:' + wifiEsc(o.s) + ';' + (o.a === 'nopass' ? '' : 'P:' + wifiEsc(o.p) + ';') + ';'; });
qrTool('qr-kisi', 'QR: Kişi Kartı', 'vCard QR kodu', [['n', 'Ad Soyad'], ['tel', 'Telefon', 'tel'], ['mail', 'E-posta', 'email'], ['org', 'Kurum'], ['web', 'Web', 'url']], o => { if (!o.n) fail('Ad yazın'); const e = s => s.replace(/([\\;,])/g, '\\$1'); return ['BEGIN:VCARD', 'VERSION:3.0', 'N:' + e(o.n), 'FN:' + e(o.n), o.tel && 'TEL:' + o.tel, o.mail && 'EMAIL:' + o.mail, o.org && 'ORG:' + e(o.org), o.web && 'URL:' + o.web, 'END:VCARD'].filter(Boolean).join('\n'); });

T({ id: 'barkod', cat: 'qr', t: 'Barkod Oluştur', d: 'CODE128, EAN-13, EAN-8, UPC, CODE39, ITF-14',
  fields: [['v', 'Değer', 'text', '', 'örn. 869000000001'], ['f', 'Tür', 'select', 'CODE128', ['CODE128', 'EAN13', 'EAN8', 'UPC', 'CODE39', 'ITF14']]],
  async run(c) {
    await lib('JsBarcode.all.min.js'); const cv = h('canvas');
    try { JsBarcode(cv, c.o.v, { format: c.o.f, width: 3, height: 140, margin: 20 }); } catch { fail('Bu değer ' + c.o.f + ' türüne uygun değil'); }
    return { files: [out('barkod.png', await canvasBlob(cv))] };
  } });

async function zxingRead(canvas) {
  await lib('zxing.min.js');
  const Z = ZXing, hints = new Map([[Z.DecodeHintType.TRY_HARDER, true]]);
  const r = new Z.MultiFormatReader(); r.setHints(hints);
  try { return r.decodeWithState(new Z.BinaryBitmap(new Z.HybridBinarizer(new Z.HTMLCanvasElementLuminanceSource(canvas)))); } catch { return null; }
}
const codeText = (r) => r.getText() + '\n\nTür: ' + ZXing.BarcodeFormat[r.getBarcodeFormat()];
T({ id: 'qr-oku', takes: { accept: 'image/*' }, cat: 'qr', t: 'QR / Barkod Oku', d: 'Kamera veya görselden okur',
  ui(root) {
    const video = h('video', { playsinline: true, muted: true, class: 'cam', hidden: true }), res = h('div', { 'aria-live': 'polite' });
    let stream = null, timer = 0;
    const stop = () => { clearTimeout(timer); stream && stream.getTracks().forEach(t => t.stop()); stream = null; video.hidden = true; };
    onLeave(stop);
    const show = (r) => { res.textContent = ''; res.append(outputView({ text: codeText(r) })); addHistory({ id: 'qr-oku' }, {}); };
    const start = h('button', { class: 'go', onclick: async () => {
      stop(); res.textContent = '';
      try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } } }); }
      catch { return toast('Kamera açılamadı. İzin verin veya görsel seçin.'); }
      if (!root.isConnected || !location.hash.endsWith('qr-oku')) return stop();
      video.srcObject = stream; video.hidden = false; await video.play();
      const cv = h('canvas');
      const loop = async () => {
        if (!stream) return;
        if (video.videoWidth) { cv.width = video.videoWidth; cv.height = video.videoHeight; cv.getContext('2d').drawImage(video, 0, 0); const r = await zxingRead(cv); if (r) { stop(); return show(r); } }
        timer = setTimeout(loop, 250);
      };
      loop();
    } }, 'Kamerayla tara');
    const pick = filePicker(IMG, async (fl) => {
      if (!fl[0]) return; stop(); res.textContent = '';
      try {
        let r = null;
        for (const max of [1600, 900, 500]) { const b = await createImageBitmap(fl[0]), k = Math.min(1, max / Math.max(b.width, b.height)); b.close(); const bb = await createImageBitmap(fl[0]); const cv = await toCanvas(fl[0], Math.round(bb.width * k), Math.round(bb.height * k), '#fff'); bb.close(); r = await zxingRead(cv); if (r) break; }
        if (r) show(r); else res.append(h('p', { class: 'error' }, 'Görselde kod bulunamadı.'));
      } catch (e) { res.append(h('p', { class: 'error' }, friendly(e))); }
    });
    root.append(start, video, pick.el, res);
  } });
