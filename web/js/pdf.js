'use strict';
/* PDF araçları */
const PDF = { accept: '.pdf,application/pdf' };
const PDFS = { accept: PDF.accept, multi: true };
const pdfOut = (name, bytes) => out(name, bytes, 'application/pdf');

async function needPdfLib() { await lib('pdf-lib.min.js', 'fontkit.umd.min.js'); }
async function needPdfJs() { await lib('pdf.min.js'); pdfjsLib.GlobalWorkerOptions.workerSrc = abs('vendor/pdf.worker.min.js'); }
async function loadPdf(file, password) {
  await needPdfLib();
  return PDFLib.PDFDocument.load(await file.arrayBuffer(), password != null ? { password } : {});
}
async function openPdfJs(file, password) {
  await needPdfJs();
  return pdfjsLib.getDocument({ data: new Uint8Array(await file.arrayBuffer()), password, standardFontDataUrl: abs('vendor/standard_fonts/') }).promise;
}
async function renderPage(doc, n, scale) {
  const page = await doc.getPage(n);
  let vp = page.getViewport({ scale });
  const max = 12e6; // bellek taşmasını önle
  if (vp.width * vp.height > max) vp = page.getViewport({ scale: scale * Math.sqrt(max / (vp.width * vp.height)) });
  const c = h('canvas'); c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  await page.render({ canvasContext: g, viewport: vp }).promise;
  page.cleanup();
  return c;
}
/* "1-3,5,8-" → [0,1,2,4,7,…]  Boşsa tüm sayfalar */
function parseRange(s, n) {
  s = (s || '').replace(/\s/g, '');
  if (!s) return [...Array(n).keys()];
  const res = [];
  for (const part of s.split(',').filter(Boolean)) {
    const m = /^(\d*)(-?)(\d*)$/.exec(part);
    if (!m || (!m[1] && !m[3])) fail('Geçersiz sayfa aralığı: ' + part);
    const a = m[1] ? +m[1] : 1, b = m[2] ? (m[3] ? +m[3] : n) : a;
    if (a < 1 || b < 1 || a > n || b > n) fail('Sayfa aralık dışında: ' + part + ' (belge ' + n + ' sayfa)');
    const step = a <= b ? 1 : -1;
    for (let i = a; ; i += step) { res.push(i - 1); if (i === b) break; }
  }
  return res;
}
async function copyPages(src, idx) {
  const d = await PDFLib.PDFDocument.create();
  (await d.copyPages(src, idx)).forEach(p => d.addPage(p));
  return d.save();
}
async function uniFont(doc) {
  doc.registerFontkit(fontkit);
  const b = await (await fetch('vendor/fonts/DejaVuSans.ttf')).arrayBuffer();
  return doc.embedFont(b); // alt kümeleme fontkit hatası nedeniyle kapalı
}
const hexRgb = (x) => PDFLib.rgb(parseInt(x.slice(1, 3), 16) / 255, parseInt(x.slice(3, 5), 16) / 255, parseInt(x.slice(5, 7), 16) / 255);
const rangeField = ['range', 'Sayfalar (boş = tümü)', 'text', '', 'örn. 1-3,5,8-'];
const canvasBlob = (c, type = 'image/png', q) => new Promise((ok, no) => c.toBlob(b => b && b.type === type ? ok(b) : no(new Error('Bu cihaz ' + type + ' çıktısını desteklemiyor ya da görsel çok büyük')), type, q));

T({ id: 'pdf-birlestir', cat: 'pdf', t: 'PDF Birleştir', d: 'Birden çok PDF’yi sırayla tek dosya yapar', files: { ...PDFS, min: 2 },
  async run(c) {
    await needPdfLib();
    const d = await PDFLib.PDFDocument.create();
    for (let i = 0; i < c.files.length; i++) {
      c.check(); c.progress(i / c.files.length, c.files[i].name);
      const s = await loadPdf(c.files[i]);
      (await d.copyPages(s, s.getPageIndices())).forEach(p => d.addPage(p));
    }
    return { files: [pdfOut('birlesik.pdf', await d.save())], note: d.getPageCount() + ' sayfa' };
  } });

T({ id: 'pdf-bol', cat: 'pdf', t: 'PDF Böl / Sayfa Ayır', d: 'Seçilen sayfaları ayırır veya her sayfayı ayrı PDF yapar', files: PDF,
  fields: [rangeField, ['each', 'Her sayfayı ayrı dosya yap', 'checkbox']],
  async run(c) {
    const s = await loadPdf(c.file), idx = parseRange(c.o.range, s.getPageCount()), b = baseName(c.file.name);
    if (!c.o.each) return { files: [pdfOut(b + '-secilen.pdf', await copyPages(s, idx))], note: idx.length + ' sayfa' };
    const files = [];
    for (let i = 0; i < idx.length; i++) { c.check(); c.progress(i / idx.length); files.push(pdfOut(b + '-s' + (idx[i] + 1) + '.pdf', await copyPages(s, [idx[i]]))); await tick(); }
    return { files };
  } });

T({ id: 'pdf-sil', cat: 'pdf', t: 'PDF Sayfa Sil', d: 'İstenmeyen sayfaları kaldırır', files: PDF, fields: [['range', 'Silinecek sayfalar', 'text', '', 'örn. 2,4-6']],
  async run(c) {
    if (!c.o.range.trim()) fail('Silinecek sayfaları yazın');
    const s = await loadPdf(c.file), del = new Set(parseRange(c.o.range, s.getPageCount()));
    const keep = s.getPageIndices().filter(i => !del.has(i));
    if (!keep.length) fail('Tüm sayfalar silinemez');
    return { files: [pdfOut(baseName(c.file.name) + '-silinmis.pdf', await copyPages(s, keep))], note: keep.length + ' sayfa kaldı' };
  } });

T({ id: 'pdf-sirala', cat: 'pdf', t: 'PDF Sayfa Sırala', d: 'Sayfaları yazdığınız sıraya dizer', files: PDF, fields: [['order', 'Yeni sıra', 'text', '', 'örn. 3,1,2  veya  10-1']],
  async run(c) {
    const s = await loadPdf(c.file), n = s.getPageCount();
    if (!c.o.order.trim()) fail('Yeni sırayı yazın');
    const idx = parseRange(c.o.order, n), rest = s.getPageIndices().filter(i => !idx.includes(i));
    return { files: [pdfOut(baseName(c.file.name) + '-sirali.pdf', await copyPages(s, idx.concat(rest)))], note: rest.length ? 'Yazılmayan sayfalar sona eklendi.' : '' };
  } });

T({ id: 'pdf-dondur', cat: 'pdf', t: 'PDF Döndür', d: 'Sayfaları 90/180/270 derece döndürür', files: PDF,
  fields: [['deg', 'Açı (saat yönü)', 'select', '90', ['90', '180', '270']], rangeField],
  async run(c) {
    const s = await loadPdf(c.file);
    for (const i of parseRange(c.o.range, s.getPageCount())) { const p = s.getPage(i); p.setRotation(PDFLib.degrees((p.getRotation().angle + +c.o.deg) % 360)); }
    return { files: [pdfOut(baseName(c.file.name) + '-donuk.pdf', await s.save())] };
  } });

T({ id: 'pdf-kirp', cat: 'pdf', t: 'PDF Kırp', d: 'Kenar boşluklarını yüzde olarak kırpar (görünür alanı daraltır)', files: PDF,
  fields: [['ust', 'Üst %', 'number', 5], ['alt', 'Alt %', 'number', 5], ['sol', 'Sol %', 'number', 5], ['sag', 'Sağ %', 'number', 5], rangeField],
  async run(c) {
    const s = await loadPdf(c.file), o = c.o;
    if ([o.ust, o.alt, o.sol, o.sag].some(v => v < 0) || o.ust + o.alt >= 100 || o.sol + o.sag >= 100) fail('Kırpma oranları geçersiz');
    for (const i of parseRange(o.range, s.getPageCount())) {
      const p = s.getPage(i), b = p.getCropBox();
      let m = [o.ust, o.sag, o.alt, o.sol];
      const k = ((p.getRotation().angle / 90) % 4 + 4) % 4; // görünen kenarı sayfa kenarına eşle
      m = m.map((_, j) => m[(j + k) % 4]);
      const [t, r, bt, l] = m.map(v => v / 100);
      p.setCropBox(b.x + b.width * l, b.y + b.height * bt, b.width * (1 - l - r), b.height * (1 - t - bt));
    }
    return { files: [pdfOut(baseName(c.file.name) + '-kirpik.pdf', await s.save())], note: 'Kırpılan içerik dosyadan silinmez, yalnızca gizlenir.' };
  } });

T({ id: 'pdf-sikistir', cat: 'pdf', t: 'PDF Sıkıştır', d: 'Taranmış/görsel ağırlıklı PDF’leri küçültür', files: PDF,
  fields: [['level', 'Düzey', 'select', 'orta', [['hafif', 'Kayıpsız (metin korunur, az küçülür)'], ['orta', 'Orta (sayfalar görsele çevrilir)'], ['guclu', 'Güçlü (sayfalar görsele çevrilir)']]]],
  async run(c) {
    await needPdfLib();
    let bytes, note;
    if (c.o.level === 'hafif') { bytes = await (await loadPdf(c.file)).save({ useObjectStreams: true }); note = 'Metin seçilebilir kaldı.'; }
    else {
      const [scale, q] = c.o.level === 'orta' ? [1.6, 0.7] : [1.1, 0.5];
      const src = await openPdfJs(c.file), d = await PDFLib.PDFDocument.create();
      for (let n = 1; n <= src.numPages; n++) {
        c.check(); c.progress((n - 1) / src.numPages, 'Sayfa ' + n + '/' + src.numPages);
        const vp = (await src.getPage(n)).getViewport({ scale: 1 });
        const cv = await renderPage(src, n, scale);
        const img = await d.embedJpg(await (await canvasBlob(cv, 'image/jpeg', q)).arrayBuffer());
        d.addPage([vp.width, vp.height]).drawImage(img, { x: 0, y: 0, width: vp.width, height: vp.height });
        cv.width = 0;
      }
      bytes = await d.save(); note = 'Sayfalar görsele çevrildi: metin artık seçilemez.';
    }
    if (bytes.length >= c.file.size) return { note: 'Bu dosya bu düzeyde küçülmedi (sonuç ' + fmtSize(bytes.length) + ', asıl ' + fmtSize(c.file.size) + '). Asıl dosyanız en iyisi.' };
    return { files: [pdfOut(baseName(c.file.name) + '-kucuk.pdf', bytes)], note: fmtSize(c.file.size) + ' → ' + fmtSize(bytes.length) + '. ' + note };
  } });

T({ id: 'pdf-kilitle', cat: 'pdf', t: 'PDF Şifrele', d: 'PDF’ye açma parolası koyar', files: PDF, fields: [['p', 'Parola', 'password'], ['p2', 'Parola (tekrar)', 'password']],
  async run(c) {
    if (c.o.p.length < 4) fail('Parola en az 4 karakter olmalı');
    if (c.o.p !== c.o.p2) fail('Parolalar aynı değil');
    const s = await loadPdf(c.file);
    s.encrypt({ userPassword: c.o.p, ownerPassword: c.o.p, permissions: { printing: 'highResolution', copying: true, modifying: true } });
    return { files: [pdfOut(baseName(c.file.name) + '-sifreli.pdf', await s.save())], note: 'Parolayı unutursanız dosya geri açılamaz.' };
  } });

T({ id: 'pdf-sifre-kaldir', cat: 'pdf', t: 'PDF Şifre Kaldır', d: 'Parolasını bildiğiniz PDF’nin kilidini açar', files: PDF, fields: [['p', 'Mevcut parola', 'password'], ['ok', 'Bu dosyayı açmaya yetkiliyim', 'checkbox']],
  async run(c) {
    if (!c.o.ok) fail('Yetki onay kutusunu işaretleyin');
    await needPdfLib();
    let s;
    try { s = await loadPdf(c.file, c.o.p); } catch (e) { fail('Parola yanlış veya bu şifreleme türü desteklenmiyor'); }
    const d = await PDFLib.PDFDocument.create();
    (await d.copyPages(s, s.getPageIndices())).forEach(p => d.addPage(p));
    return { files: [pdfOut(baseName(c.file.name) + '-acik.pdf', await d.save())] };
  } });

T({ id: 'pdf-gorsel', cat: 'pdf', t: 'PDF → JPG / PNG', d: 'Her sayfayı görsel olarak çıkarır', files: PDF,
  fields: [['type', 'Biçim', 'select', 'image/jpeg', [['image/jpeg', 'JPG'], ['image/png', 'PNG']]], ['scale', 'Çözünürlük', 'select', '2', [['1', 'Ekran'], ['2', 'İyi'], ['3', 'Baskı']]], rangeField],
  async run(c) {
    const d = await openPdfJs(c.file), idx = parseRange(c.o.range, d.numPages), files = [];
    for (let i = 0; i < idx.length; i++) {
      c.check(); c.progress(i / idx.length, 'Sayfa ' + (idx[i] + 1));
      const cv = await renderPage(d, idx[i] + 1, +c.o.scale);
      files.push(out(baseName(c.file.name) + '-s' + (idx[i] + 1) + (c.o.type === 'image/png' ? '.png' : '.jpg'), await canvasBlob(cv, c.o.type, 0.92)));
      cv.width = 0;
    }
    return { files };
  } });

async function imagesToPdf(blobs, opts, c) {
  await needPdfLib();
  const d = await PDFLib.PDFDocument.create();
  for (let i = 0; i < blobs.length; i++) {
    c && c.check(); c && c.progress(i / blobs.length);
    const b = blobs[i];
    let data, png = b.type === 'image/png';
    const bmp = await createImageBitmap(b);
    const cv = h('canvas'); cv.width = bmp.width; cv.height = bmp.height;
    const g = cv.getContext('2d'); if (!png) { g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); }
    g.drawImage(bmp, 0, 0); bmp.close();
    data = await (await canvasBlob(cv, png ? 'image/png' : 'image/jpeg', 0.92)).arrayBuffer();
    const img = png ? await d.embedPng(data) : await d.embedJpg(data);
    if (opts.size === 'a4') {
      const land = img.width > img.height, W = land ? 841.89 : 595.28, H = land ? 595.28 : 841.89, m = opts.margin || 0;
      const k = Math.min((W - 2 * m) / img.width, (H - 2 * m) / img.height);
      d.addPage([W, H]).drawImage(img, { x: (W - img.width * k) / 2, y: (H - img.height * k) / 2, width: img.width * k, height: img.height * k });
    } else d.addPage([img.width * 0.75, img.height * 0.75]).drawImage(img, { x: 0, y: 0, width: img.width * 0.75, height: img.height * 0.75 });
    cv.width = 0;
  }
  return d.save();
}
T({ id: 'gorsel-pdf', cat: 'pdf', t: 'Görsel → PDF', d: 'JPG, PNG, WEBP görsellerden PDF oluşturur', files: { accept: 'image/*', multi: true },
  fields: [['size', 'Sayfa boyutu', 'select', 'a4', [['a4', 'A4'], ['img', 'Görsel boyutu']]], ['margin', 'Kenar boşluğu (A4)', 'number', 20]],
  async run(c) { return { files: [pdfOut(baseName(c.file.name) + '.pdf', await imagesToPdf(c.files, c.o, c))], note: c.files.length + ' sayfa' }; } });

async function pdfText(file, c) {
  const d = await openPdfJs(file), pages = [];
  for (let n = 1; n <= d.numPages; n++) {
    c.check(); c.progress((n - 1) / d.numPages);
    const tc = await (await d.getPage(n)).getTextContent();
    let s = ''; for (const it of tc.items) s += it.str + (it.hasEOL ? '\n' : '');
    pages.push(s.trim());
  }
  return pages;
}
T({ id: 'pdf-metin', cat: 'pdf', t: 'PDF → Metin', d: 'PDF içindeki yazıyı TXT olarak çıkarır', files: PDF,
  async run(c) {
    const p = await pdfText(c.file, c);
    if (!p.join('')) return { note: 'Bu PDF’de seçilebilir metin yok (büyük olasılıkla tarama). “PDF OCR” aracını deneyin.' };
    return { text: p.join('\n\n'), textName: baseName(c.file.name) + '.txt' };
  } });

/* Sayfa önizlemesinde konum seçimi */
function posPicker(hint) {
  const wrap = h('div', { class: 'pos' }), pageNo = h('input', { type: 'number', min: 1, value: 1 });
  let file = null, doc = null, vp = null, pt = null, mark = null, seq = 0;
  async function draw() {
    const my = ++seq; wrap.textContent = ''; pt = null;
    if (!doc) return;
    const n = Math.min(Math.max(1, +pageNo.value || 1), doc.numPages);
    const page = await doc.getPage(n), base = page.getViewport({ scale: 1 });
    const scale = Math.min(2, 700 / base.width), cv = await renderPage(doc, n, scale);
    if (my !== seq) return;
    vp = page.getViewport({ scale });
    mark = h('div', { class: 'mark', hidden: true });
    cv.addEventListener('click', (e) => {
      const r = cv.getBoundingClientRect(), x = (e.clientX - r.left) * cv.width / r.width, y = (e.clientY - r.top) * cv.height / r.height;
      const [px, py] = vp.convertToPdfPoint(x, y);
      pt = { x: px, y: py, page: n - 1 };
      mark.hidden = false; mark.style.left = (100 * x / cv.width) + '%'; mark.style.top = (100 * y / cv.height) + '%';
    });
    wrap.append(cv, mark);
  }
  pageNo.addEventListener('change', draw);
  return {
    el: h('div', {}, h('label', {}, 'Sayfa', pageNo), h('p', { class: 'desc' }, hint), wrap),
    async update(files) {
      if (files[0] === file) return; file = files[0] || null; doc = null; wrap.textContent = ''; pt = null;
      if (file) { try { doc = await openPdfJs(file); await draw(); } catch (e) { wrap.textContent = friendly(e); } }
    },
    get point() { return pt; }
  };
}
function signaturePad() {
  const cv = h('canvas', { width: 600, height: 220, class: 'sig', 'aria-label': 'İmza alanı' }), g = cv.getContext('2d');
  let down = false, dirty = false;
  const at = (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * 600 / r.width, (e.clientY - r.top) * 220 / r.height]; };
  cv.addEventListener('pointerdown', e => { down = true; cv.setPointerCapture(e.pointerId); g.lineWidth = 4; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#0b2a6f'; g.beginPath(); g.moveTo(...at(e)); });
  cv.addEventListener('pointermove', e => { if (down) { g.lineTo(...at(e)); g.stroke(); dirty = true; } });
  cv.addEventListener('pointerup', () => down = false);
  return { el: h('div', {}, h('p', {}, 'İmzanızı çizin:'), cv, h('button', { class: 'sec', onclick: () => { g.clearRect(0, 0, 600, 220); dirty = false; } }, 'İmzayı sil')), canvas: cv, get dirty() { return dirty; } };
}
T({ id: 'pdf-imzala', cat: 'pdf', t: 'PDF İmzala', d: 'Parmağınızla çizdiğiniz imzayı sayfaya yerleştirir (görsel imza)', files: PDF, fields: [['w', 'İmza genişliği (punto)', 'range', 150, { min: 50, max: 400 }]],
  extra() {
    const s = signaturePad(), p = posPicker('İmzanın sol alt köşesinin geleceği yere dokunun.');
    return { el: h('div', {}, s.el, p.el), update: (f) => p.update(f), sig: s, pos: p };
  },
  async run(c) {
    const { sig, pos } = c.extra;
    if (!sig.dirty) fail('Önce imzanızı çizin');
    if (!pos.point) fail('Sayfada imza konumuna dokunun');
    const s = await loadPdf(c.file), pg = s.getPage(pos.point.page);
    const img = await s.embedPng(await (await canvasBlob(sig.canvas)).arrayBuffer());
    pg.drawImage(img, { x: pos.point.x, y: pos.point.y, width: c.o.w, height: c.o.w * 220 / 600, rotate: PDFLib.degrees(pg.getRotation().angle) });
    return { files: [pdfOut(baseName(c.file.name) + '-imzali.pdf', await s.save())], note: 'Bu görsel bir imzadır; e-imza (nitelikli elektronik sertifika) yerine geçmez.' };
  } });

T({ id: 'pdf-yazi', cat: 'pdf', t: 'PDF Üzerine Yazı', d: 'Sayfada dokunduğunuz yere metin ekler', files: PDF, fields: [['text', 'Metin', 'text'], ['size', 'Punto', 'number', 14], ['color', 'Renk', 'color', '#000000']],
  extra() { const p = posPicker('Yazının başlayacağı yere dokunun.'); return { el: p.el, update: (f) => p.update(f), pos: p }; },
  async run(c) {
    if (!c.o.text) fail('Metni yazın');
    const pt = c.extra.pos.point; if (!pt) fail('Sayfada konuma dokunun');
    const s = await loadPdf(c.file), pg = s.getPage(pt.page);
    pg.drawText(c.o.text, { x: pt.x, y: pt.y, size: c.o.size, color: hexRgb(c.o.color), font: await uniFont(s), rotate: PDFLib.degrees(pg.getRotation().angle) });
    return { files: [pdfOut(baseName(c.file.name) + '-yazili.pdf', await s.save())] };
  } });

T({ id: 'pdf-filigran', cat: 'pdf', t: 'PDF Filigran', d: 'Tüm sayfalara çapraz yazı filigranı ekler', files: PDF,
  fields: [['text', 'Filigran metni', 'text', 'TASLAK'], ['op', 'Saydamlık %', 'range', 25, { min: 5, max: 100 }], ['color', 'Renk', 'color', '#888888'], rangeField],
  async run(c) {
    if (!c.o.text) fail('Metni yazın');
    const s = await loadPdf(c.file), font = await uniFont(s);
    for (const i of parseRange(c.o.range, s.getPageCount())) {
      const p = s.getPage(i), { x, y, width, height } = p.getCropBox();
      const a = Math.atan2(height, width), size = Math.min(150, Math.hypot(width, height) * 0.7 / font.widthOfTextAtSize(c.o.text, 1));
      const w = font.widthOfTextAtSize(c.o.text, size);
      p.drawText(c.o.text, { x: x + width / 2 - Math.cos(a) * w / 2 + Math.sin(a) * size / 3, y: y + height / 2 - Math.sin(a) * w / 2 - Math.cos(a) * size / 3, size, font, color: hexRgb(c.o.color), opacity: c.o.op / 100, rotate: PDFLib.degrees(a * 180 / Math.PI) });
    }
    return { files: [pdfOut(baseName(c.file.name) + '-filigranli.pdf', await s.save())] };
  } });

T({ id: 'pdf-numara', cat: 'pdf', t: 'PDF Sayfa Numarası', d: 'Sayfaların altına numara ekler', files: PDF,
  fields: [['fmt', 'Biçim', 'select', 'n', [['n', '1'], ['nt', '1 / 10']]], ['align', 'Hizalama', 'select', 'orta', ['sol', 'orta', 'sağ']], ['start', 'Başlangıç numarası', 'number', 1]],
  async run(c) {
    const s = await loadPdf(c.file), font = await uniFont(s), n = s.getPageCount();
    s.getPages().forEach((p, i) => {
      const b = p.getCropBox(), rot = ((p.getRotation().angle % 360) + 360) % 360;
      const t = c.o.fmt === 'nt' ? (c.o.start + i) + ' / ' + (c.o.start + n - 1) : String(c.o.start + i), w = font.widthOfTextAtSize(t, 11);
      const vw = rot % 180 ? b.height : b.width, u = c.o.align === 'sol' ? 36 : c.o.align === 'sağ' ? vw - 36 - w : (vw - w) / 2, v = 22;
      const pos = { 0: [b.x + u, b.y + v], 90: [b.x + b.width - v, b.y + u], 180: [b.x + b.width - u, b.y + b.height - v], 270: [b.x + v, b.y + b.height - u] }[rot];
      p.drawText(t, { x: pos[0], y: pos[1], size: 11, font, rotate: PDFLib.degrees(rot) });
    });
    return { files: [pdfOut(baseName(c.file.name) + '-numarali.pdf', await s.save())] };
  } });

T({ id: 'pdf-bilgi', cat: 'pdf', t: 'PDF Bilgi / Metadata', d: 'Başlık, yazar gibi bilgileri görür, değiştirir veya temizler', files: PDF,
  fields: [['mode', 'İşlem', 'select', 'view', [['view', 'Yalnızca görüntüle'], ['set', 'Aşağıdakileri yaz'], ['clear', 'Tümünü temizle']]], ['title', 'Başlık'], ['author', 'Yazar'], ['subject', 'Konu']],
  async run(c) {
    await needPdfLib();
    const s = await PDFLib.PDFDocument.load(await c.file.arrayBuffer(), { updateMetadata: false });
    if (c.o.mode === 'view') return { labels: true, text: ['Sayfa: ' + s.getPageCount(), 'Başlık: ' + (s.getTitle() || ''), 'Yazar: ' + (s.getAuthor() || ''), 'Konu: ' + (s.getSubject() || ''), 'Oluşturan: ' + (s.getCreator() || ''), 'Üretici: ' + (s.getProducer() || ''), 'Boyut: ' + fmtSize(c.file.size)].join('\n') };
    if (c.o.mode === 'set') { s.setTitle(c.o.title); s.setAuthor(c.o.author); s.setSubject(c.o.subject); }
    else {
      s.context.trailerInfo.Info = undefined;
      s.catalog.delete(PDFLib.PDFName.of('Metadata'));
      const info = s.context.obj({}); s.context.trailerInfo.Info = s.context.register(info);
    }
    // Temizlemede eski nesneler dosyada kalmasın diye sayfalar yeni belgeye kopyalanır
    let doc = s;
    if (c.o.mode === 'clear') {
      doc = await PDFLib.PDFDocument.create({ updateMetadata: false });
      (await doc.copyPages(s, s.getPageIndices())).forEach(p => doc.addPage(p));
    }
    return { files: [pdfOut(baseName(c.file.name) + '-bilgi.pdf', await doc.save())] };
  } });
