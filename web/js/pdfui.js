'use strict';
/* PDF çalışma alanları: sayfa düzenleyici (birleştir/böl/sil/sırala/döndür), metni koruyan sıkıştırma, imzala ve yaz */

const isPdf = (f) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
const resultError = (res, e) => { console.error(e); res.textContent = ''; res.append(h('p', { class: 'error', role: 'alert' }, 'Hata: ' + friendly(e))); };
const showResult = (res, id, r) => { res.textContent = ''; res.append(outputView(r)); addHistory({ id }, r); res.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); };
function dropZone(accept, multi, title, onFiles) {
  const input = h('input', { type: 'file', accept, multiple: multi, 'aria-label': title });
  input.addEventListener('change', () => { const f = [...input.files]; input.value = ''; if (f.length) onFiles(f); });
  const zone = h('label', { class: 'drop' }, h('span', { class: 'drop-ico' }, icon('upload')), h('b', {}, title), h('small', {}, 'veya buraya bırak'), input);
  zone.addEventListener('dragover', e => { e.preventDefault(); zone.classList.add('over'); });
  zone.addEventListener('dragleave', () => zone.classList.remove('over'));
  zone.addEventListener('drop', e => { e.preventDefault(); zone.classList.remove('over'); const f = [...e.dataTransfer.files]; if (f.length) onFiles(multi ? f : f.slice(0, 1)); });
  return zone;
}

/* ---- Sayfa düzenleyici ---- */
function organizer(root, id, merge) {
  let pages = [], undo = [], queue = Promise.resolve();
  const grid = h('div', { class: 'pages' }), res = h('div', { 'aria-live': 'polite' }), info = h('p', { class: 'desc', role: 'status' });
  const accept = merge ? '.pdf,application/pdf,image/*' : PDF.accept;
  const zone = dropZone(accept, true, merge ? 'PDF veya görsel ekle' : 'PDF seç', (f) => add(f));
  const see = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { see.unobserve(e.target); const p = e.target.page; queue = queue.then(() => thumb(p)).catch(err => console.warn(err)); } }), { rootMargin: '400px' });
  onLeave(() => see.disconnect());
  async function thumb(p) {
    if (p.cv.width > 1) return;
    let c;
    if (p.src.doc) { const w = (await p.src.doc.getPage(p.n + 1)).getViewport({ scale: 1 }).width; c = await renderPage(p.src.doc, p.n + 1, 300 / w); }
    else { const b = await createImageBitmap(p.src.file), k = Math.min(1, 300 / Math.max(b.width, b.height)); c = h('canvas'); c.width = Math.round(b.width * k); c.height = Math.round(b.height * k); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); b.close(); }
    p.cv.width = c.width; p.cv.height = c.height; p.cv.getContext('2d').drawImage(c, 0, 0);
  }
  async function add(files) {
    res.textContent = '';
    for (const f of files) {
      try {
        info.textContent = 'Sayfalar yükleniyor…';
        if (isPdf(f)) {
          const src = { file: f, doc: await openPdfJs(f) };
          for (let n = 0; n < src.doc.numPages; n++) pages.push(newPage(src, n));
        } else if (merge && /^image\//.test(f.type)) pages.push(newPage({ file: f }, 0));
        else toast('Desteklenmeyen dosya: ' + f.name);
      } catch (e) { toast(friendly(e)); }
    }
    draw();
  }
  function newPage(src, n) {
    const p = { src, n, rot: 0, sel: false, cv: h('canvas', { width: 1, height: 1 }) };
    const check = h('span', { class: 'pg-check' }, icon('check'));
    const body = h('button', { type: 'button', class: 'pg-body', 'aria-pressed': 'false', onclick: () => { p.sel = !p.sel; draw(); } }, p.cv, check);
    const grip = h('button', { type: 'button', class: 'pg-grip', 'aria-label': 'Sürükleyerek taşı' }, icon('grip'));
    p.num = h('span', {});
    p.el = h('div', { class: 'pg' }, body, h('div', { class: 'pg-foot' }, p.num, grip));
    p.el.page = p;
    grip.addEventListener('pointerdown', e => drag(e, p));
    grip.addEventListener('keydown', e => { const d = e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : 0; if (d) { e.preventDefault(); shift(p, d); grip.focus(); } });
    return p;
  }
  const remember = () => { undo.push(pages.map(p => [p, p.rot])); if (undo.length > 30) undo.shift(); };
  function shift(p, d) { const i = pages.indexOf(p), j = i + d; if (j < 0 || j >= pages.length) return; remember(); [pages[i], pages[j]] = [pages[j], pages[i]]; draw(); }
  function drag(e, p) {
    e.preventDefault(); remember(); p.el.classList.add('moving');
    let y = e.clientY, timer = setInterval(() => { if (y < 100) scrollBy(0, -12); else if (y > innerHeight - 180) scrollBy(0, 12); }, 30);
    const move = (ev) => {
      y = ev.clientY;
      const over = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('.pg');
      if (!over || over === p.el || !grid.contains(over)) return;
      const i = pages.indexOf(p), j = pages.indexOf(over.page); pages.splice(i, 1); pages.splice(j, 0, p); draw();
    };
    const up = () => { clearInterval(timer); p.el.classList.remove('moving'); removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); };
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  }
  const picked = () => { const s = pages.filter(p => p.sel); return s.length ? s : pages; };
  const act = (ic, label, fn) => h('button', { type: 'button', class: 'act', onclick: fn }, icon(ic), h('span', {}, label));
  const count = h('b', {}), selBtn = act('check', 'Tümünü seç', () => { const all = pages.every(p => p.sel); pages.forEach(p => p.sel = !all); draw(); });
  const bar = h('div', { class: 'actbar' }, count,
    selBtn,
    act('rotate', 'Döndür', () => { remember(); picked().forEach(p => p.rot = (p.rot + 90) % 360); draw(); }),
    act('trash', 'Sil', () => { const s = pages.filter(p => p.sel); if (!s.length) return toast('Silmek için sayfalara dokunup seçin'); remember(); pages = pages.filter(p => !p.sel); s.forEach(p => p.sel = false); draw(); }),
    act('undo', 'Geri al', () => { const last = undo.pop(); if (!last) return; pages = last.map(([p, rot]) => { p.rot = rot; return p; }); draw(); }));
  const range = h('input', { type: 'text', inputmode: 'numeric', placeholder: 'örn. 1-3,5,8-', 'aria-label': 'Sayfa numarasıyla seç' });
  range.addEventListener('change', () => { try { const s = range.value.trim() ? new Set(parseRange(range.value, pages.length)) : new Set(); pages.forEach((p, i) => p.sel = s.has(i)); draw(); } catch (e) { toast(friendly(e)); } });

  async function build(list) {
    await needPdfLib();
    const d = await PDFLib.PDFDocument.create(), groups = new Map(), made = new Map();
    for (const p of list) if (p.src.doc) (groups.get(p.src) || groups.set(p.src, []).get(p.src)).push(p);
    for (const [src, ps] of groups) { const s = await loadPdf(src.file); (await d.copyPages(s, ps.map(p => p.n))).forEach((pg, i) => made.set(ps[i], pg)); }
    for (const p of list) {
      let pg = made.get(p);
      if (!pg) {
        const one = await PDFLib.PDFDocument.load(await imagesToPdf([p.src.file], { size: 'a4', margin: 0 }));
        [pg] = await d.copyPages(one, [0]);
      }
      pg.setRotation(PDFLib.degrees((pg.getRotation().angle + p.rot) % 360)); d.addPage(pg);
    }
    return d.save();
  }
  const run = (fn) => async (e) => { const b = e.currentTarget; b.disabled = true; res.textContent = 'Hazırlanıyor…'; try { showResult(res, id, await fn()); } catch (err) { resultError(res, err); } finally { b.disabled = false; } };
  const stem = () => baseName(pages[0].src.file.name);
  const chosen = () => { const s = pages.filter(p => p.sel); if (!s.length) fail('Önce ayırmak istediğiniz sayfalara dokunun'); return s; };
  const go = h('button', { class: 'go stick', onclick: run(async () => ({ files: [pdfOut(merge ? 'birlesik.pdf' : stem() + '-duzenli.pdf', await build(pages))], note: pages.length + ' sayfa' })) }, merge ? 'Birleştir' : 'PDF’yi oluştur');
  const extract = h('button', { class: 'sec', onclick: run(async () => { const s = chosen(); return { files: [pdfOut(stem() + '-secilen.pdf', await build(s))], note: s.length + ' sayfa' }; }) }, 'Seçilenleri ayrı PDF yap');
  const each = h('button', { class: 'sec', onclick: run(async () => {
    const list = picked(), files = [];
    if (list.length > 100) fail('Tek seferde en fazla 100 ayrı dosya');
    for (let i = 0; i < list.length; i++) { res.textContent = 'Hazırlanıyor… ' + (i + 1) + '/' + list.length; files.push(pdfOut(stem() + '-s' + (pages.indexOf(list[i]) + 1) + '.pdf', await build([list[i]]))); await tick(); }
    return { files };
  }) }, 'Her sayfayı ayrı dosya yap');
  const work = h('div', { hidden: true }, bar, h('p', { class: 'desc' }, 'Seçmek için sayfaya dokunun, taşımak için tutamaçtan sürükleyin.'), grid,
    h('label', {}, 'Sayfa numarasıyla seç', range), go, merge ? null : h('div', { class: 'row' }, extract, each));

  function draw() {
    pages.forEach((p, i) => {
      if (grid.children[i] !== p.el) grid.insertBefore(p.el, grid.children[i] || null);
      p.num.textContent = String(i + 1); p.cv.style.transform = 'rotate(' + p.rot + 'deg)' + (p.rot % 180 ? ' scale(.75)' : '');
      p.el.classList.toggle('picked', p.sel); p.el.firstChild.setAttribute('aria-pressed', String(p.sel)); p.el.firstChild.setAttribute('aria-label', 'Sayfa ' + (i + 1));
      if (p.cv.width <= 1) see.observe(p.el);
    });
    while (grid.children.length > pages.length) grid.lastChild.remove();
    const n = pages.filter(p => p.sel).length;
    count.textContent = n ? n + ' seçili' : pages.length + ' sayfa';
    info.textContent = ''; work.hidden = !pages.length && !undo.length; go.disabled = !pages.length;
    zone.querySelector('b').textContent = pages.length && merge ? 'Dosya ekle' : merge ? 'PDF veya görsel ekle' : pages.length ? 'Başka PDF ekle' : 'PDF seç';
    zone.classList.toggle('small', !!pages.length);
  }
  root.append(zone, info, work, res);
  const given = takeHandoff(accept, true);
  if (given) add(given);
}
T({ id: 'pdf-birlestir', takes: { accept: '.pdf,application/pdf,image/*', multi: true }, cat: 'pdf', t: 'PDF Birleştir', d: 'PDF ve görselleri tek PDF yapar, sayfa sırasını siz seçersiniz', ui: (root) => organizer(root, 'pdf-birlestir', true) });
T({ id: 'pdf-duzenle', takes: { accept: '.pdf,application/pdf', multi: true }, cat: 'pdf', t: 'PDF Sayfa Düzenle', d: 'Sayfa sil, sırala, döndür, böl ve ayır', ui: (root) => organizer(root, 'pdf-duzenle', false) });

/* ---- Sıkıştırma: yazıya dokunmadan yalnız görselleri küçültür ---- */
async function shrinkImages(doc, maxSide, quality, onStep) {
  const { PDFName, PDFRawStream } = PDFLib, ctx = doc.context, N = (x) => PDFName.of(x);
  const list = ctx.enumerateIndirectObjects().filter(([, o]) => o instanceof PDFRawStream && o.dict.get(N('Subtype')) === N('Image'));
  let changed = 0;
  for (let i = 0; i < list.length; i++) {
    onStep(i, list.length);
    const [ref, o] = list[i], d = o.dict, num = (k) => d.lookup(N(k))?.asNumber?.();
    const w = num('Width'), hgt = num('Height');
    if (!w || !hgt || o.contents.length < 20000 || d.get(N('ImageMask')) || d.get(N('Decode')) || d.get(N('Mask'))) continue;
    let cs = d.lookup(N('ColorSpace')), comps = cs === N('DeviceRGB') ? 3 : cs === N('DeviceGray') ? 1 : 0;
    if (!comps && cs?.size?.() === 2 && cs.get(0) === N('ICCBased')) comps = cs.lookup(1).dict.lookup(N('N')).asNumber();
    if (comps !== 1 && comps !== 3) continue; // CMYK, paletli vb. olduğu gibi kalır
    let filter = d.lookup(N('Filter')); if (filter?.size?.() === 1) filter = filter.get(0);
    let bmp;
    try {
      if (filter === N('DCTDecode')) bmp = await createImageBitmap(new Blob([o.contents], { type: 'image/jpeg' }));
      else if (filter === N('FlateDecode') && !d.get(N('DecodeParms')) && num('BitsPerComponent') === 8 && w * hgt > 200000) {
        const raw = PDFLib.decodePDFRawStream(o).decode();
        if (raw.length < w * hgt * comps) continue;
        const px = new ImageData(w, hgt);
        for (let p = 0; p < w * hgt; p++) { for (let c = 0; c < 3; c++) px.data[p * 4 + c] = raw[p * comps + (comps === 3 ? c : 0)]; px.data[p * 4 + 3] = 255; }
        bmp = await createImageBitmap(px);
      } else continue;
    } catch { continue; }
    const k = Math.min(1, maxSide / Math.max(bmp.width, bmp.height)), cv = h('canvas');
    cv.width = Math.max(1, Math.round(bmp.width * k)); cv.height = Math.max(1, Math.round(bmp.height * k));
    const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(bmp, 0, 0, cv.width, cv.height); bmp.close();
    const bytes = new Uint8Array(await (await canvasBlob(cv, 'image/jpeg', quality)).arrayBuffer());
    if (bytes.length < o.contents.length * 0.9) {
      const nd = d.clone(ctx);
      nd.set(N('Width'), ctx.obj(cv.width)); nd.set(N('Height'), ctx.obj(cv.height)); nd.set(N('ColorSpace'), N('DeviceRGB')); nd.set(N('BitsPerComponent'), ctx.obj(8));
      nd.set(N('Filter'), N('DCTDecode')); nd.delete(N('DecodeParms')); nd.set(N('Length'), ctx.obj(bytes.length));
      ctx.assign(ref, PDFRawStream.of(nd, bytes)); changed++;
    }
    cv.width = 0;
  }
  return changed;
}
T({ id: 'pdf-sikistir', cat: 'pdf', t: 'PDF Sıkıştır', d: 'Yazıyı bozmadan PDF boyutunu küçültür', files: PDF,
  fields: [['level', 'Düzey', 'select', 'onerilen', [['hafif', 'Kayıpsız (görüntü aynı kalır)'], ['onerilen', 'Önerilen (iyi görüntü, küçük dosya)'], ['guclu', 'Güçlü (en küçük dosya)']]]],
  async run(c) {
    const s = await loadPdf(c.file);
    let n = 0;
    if (c.o.level !== 'hafif') {
      const [side, q] = c.o.level === 'onerilen' ? [1800, 0.68] : [1200, 0.48];
      n = await shrinkImages(s, side, q, (i, all) => { c.check(); c.progress(i / all, 'Görsel ' + (i + 1) + '/' + all); });
    }
    const bytes = await s.save({ useObjectStreams: true });
    if (bytes.length >= c.file.size * 0.98) return { note: 'Bu dosya zaten sıkı: daha fazla küçülmedi. Asıl dosyanızı kullanın.' };
    return { files: [pdfOut(baseName(c.file.name) + '-kucuk.pdf', bytes)], note: fmtSize(c.file.size) + ' → ' + fmtSize(bytes.length) + ' (%' + Math.round(100 - bytes.length * 100 / c.file.size) + ' küçüldü). Yazılar seçilebilir kaldı.' };
  } });

/* ---- İmzala ve yaz ---- */
/** İmza çizme penceresi; boşlukları kırpılmış saydam PNG döndürür. */
function drawSignature() {
  return new Promise(done => {
    const cv = h('canvas', { width: 900, height: 450, class: 'sig', 'aria-label': 'İmza alanı' }), g = cv.getContext('2d');
    let down = false, box = null;
    const at = (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * 900 / r.width, (e.clientY - r.top) * 450 / r.height]; };
    const grow = ([x, y]) => box = box ? [Math.min(box[0], x), Math.min(box[1], y), Math.max(box[2], x), Math.max(box[3], y)] : [x, y, x, y];
    cv.addEventListener('pointerdown', e => { down = true; cv.setPointerCapture(e.pointerId); g.lineWidth = 7; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#0b2a6f'; const p = at(e); g.beginPath(); g.moveTo(...p); grow(p); });
    cv.addEventListener('pointermove', e => { if (down) { const p = at(e); g.lineTo(...p); g.stroke(); grow(p); } });
    cv.addEventListener('pointerup', () => down = false);
    const close = (v) => { dlg.remove(); done(v); };
    const dlg = h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'İmza' }, h('div', { class: 'sheet' }, h('h3', {}, 'İmzanızı çizin'), cv,
      h('div', { class: 'row' }, h('button', { class: 'sec', onclick: () => close(null) }, 'Vazgeç'), h('button', { class: 'sec', onclick: () => { g.clearRect(0, 0, 900, 450); box = null; } }, 'Temizle'),
        h('button', { onclick: () => {
          if (!box) return toast('Önce imzanızı çizin');
          const x = Math.max(0, box[0] - 10), y = Math.max(0, box[1] - 10), w = Math.min(900, box[2] + 10) - x, hh = Math.min(450, box[3] + 10) - y, c = h('canvas'); c.width = w; c.height = hh;
          c.getContext('2d').drawImage(cv, x, y, w, hh, 0, 0, w, hh); close({ url: c.toDataURL('image/png'), ratio: hh / w });
        } }, 'Kullan'))));
    document.body.append(dlg); onLeave(() => dlg.remove());
  });
}
T({ id: 'pdf-imzala', takes: { accept: '.pdf,application/pdf' }, cat: 'pdf', t: 'PDF İmzala ve Yaz', d: 'İmza, yazı, tarih ve onay işareti ekler; sürükleyip boyutlandırın (görsel imza)',
  ui(root) {
    let file = null, items = [], sheets = [], sel = null, seq = 0;
    const list = h('div', { class: 'sheets' }), res = h('div', { 'aria-live': 'polite' }), info = h('p', { class: 'desc', role: 'status' });
    const act = (ic, label, fn) => h('button', { type: 'button', class: 'act', onclick: fn }, icon(ic), h('span', {}, label));
    const text = h('input', { type: 'text', 'aria-label': 'Metin' }), color = h('input', { type: 'color', value: '#111111', 'aria-label': 'Renk' });
    const size = (k) => { if (!sel) return; if (sel.type === 'img') sel.w = Math.min(1, Math.max(0.05, sel.w * k)); else sel.fs = Math.min(96, Math.max(6, sel.fs * k)); place(sel); };
    text.addEventListener('input', () => { if (sel && sel.type === 'text') { sel.text = text.value; place(sel); } });
    color.addEventListener('input', () => { if (sel && sel.type === 'text') { sel.color = color.value; place(sel); } });
    const editor = h('div', { class: 'item-edit', hidden: true }, text, color,
      h('button', { type: 'button', class: 'sec mini', 'aria-label': 'Küçült', onclick: () => size(1 / 1.15) }, '−'),
      h('button', { type: 'button', class: 'sec mini', 'aria-label': 'Büyüt', onclick: () => size(1.15) }, '＋'),
      h('button', { type: 'button', class: 'sec mini', 'aria-label': 'Ögeyi sil', onclick: () => { if (!sel) return; sel.el.remove(); items = items.filter(x => x !== sel); select(null); } }, icon('trash')));
    const select = (it) => {
      sel = it; items.forEach(x => x.el.classList.toggle('picked', x === it));
      editor.hidden = !it; if (!it) return;
      text.hidden = color.hidden = it.type !== 'text'; if (it.type === 'text') { text.value = it.text; color.value = it.color; }
    };
    const place = (it) => {
      const s = sheets[it.page]; it.el.style.left = it.x * 100 + '%'; it.el.style.top = it.y * 100 + '%';
      if (it.type === 'img') it.el.style.width = it.w * 100 + '%';
      else { it.el.firstChild.textContent = it.text || ' '; it.el.style.fontSize = (it.fs * s.box.clientWidth / s.vw) + 'px'; it.el.style.color = it.color; }
    };
    /** Ekranda en çok görünen sayfa */
    const current = () => {
      let best = 0, area = -1;
      sheets.forEach((s, i) => { const r = s.box.getBoundingClientRect(), v = Math.min(r.bottom, innerHeight) - Math.max(r.top, 0); if (v > area) { area = v; best = i; } });
      return best;
    };
    const put = (it) => {
      if (!sheets.length) return toast('Önce PDF seçin');
      const i = current(), s = sheets[i], r = s.box.getBoundingClientRect();
      it.page = i; it.x = 0.3; it.y = Math.min(0.85, Math.max(0.05, ((Math.max(r.top, 0) + Math.min(r.bottom, innerHeight)) / 2 - r.top) / r.height));
      const content = it.type === 'img' ? h('img', { src: it.url, alt: 'İmza', draggable: false }) : h('span', { class: 'noi18n' });
      const knob = h('span', { class: 'knob' });
      it.el = h('div', { class: 'item ' + it.type, tabindex: 0 }, content, knob);
      let from = null;
      it.el.addEventListener('pointerdown', e => { e.preventDefault(); it.el.setPointerCapture(e.pointerId); select(it); from = { x: e.clientX, y: e.clientY, it: { x: it.x, y: it.y, w: it.w, fs: it.fs }, resize: e.target === knob, px: it.el.offsetWidth }; });
      it.el.addEventListener('pointermove', e => {
        if (!from) return;
        const rr = s.box.getBoundingClientRect(), dx = e.clientX - from.x, dy = e.clientY - from.y;
        if (from.resize) { const k = Math.max(0.2, (from.px + dx) / from.px); if (it.type === 'img') it.w = Math.min(1, Math.max(0.05, from.it.w * k)); else it.fs = Math.min(96, Math.max(6, from.it.fs * k)); }
        else { it.x = Math.min(0.97, Math.max(0, from.it.x + dx / rr.width)); it.y = Math.min(0.97, Math.max(0, from.it.y + dy / rr.height)); }
        place(it);
      });
      it.el.addEventListener('pointerup', () => from = null); it.el.addEventListener('pointercancel', () => from = null);
      it.el.addEventListener('keydown', e => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (d) { e.preventDefault(); it.x += d[0] * 0.01; it.y += d[1] * 0.01; place(it); } });
      it.el.addEventListener('focus', () => select(it));
      s.box.append(it.el); items.push(it); place(it); select(it);
      requestAnimationFrame(() => it.el.scrollIntoView({ block: 'center' })); // alt çubuğun altında kalmasın
    };
    const sign = async (fresh) => {
      if (!sheets.length) return toast('Önce PDF seçin');
      let s = !fresh && store.get('signature', null);
      if (!s) { s = await drawSignature(); if (!s) return; store.set('signature', s); }
      put({ type: 'img', url: s.url, ratio: s.ratio, w: 0.3 }); newSig.hidden = false;
    };
    const newSig = h('button', { type: 'button', class: 'sec', hidden: !store.get('signature', null), onclick: () => sign(true) }, 'Yeni imza çiz');
    const addText = (value, fs) => put({ type: 'text', text: value, fs, color: '#111111' });
    const tools = h('div', { class: 'actbar' },
      act('pen', 'İmza', () => sign(false)), act('type', 'Yazı', () => { addText('Metin', 14); text.focus(); text.select(); }),
      act('calendar', 'Tarih', () => addText(new Date().toLocaleDateString(LOCALE), 12)), act('check', 'Onay', () => addText('✓', 18)));
    const save = h('button', { class: 'go', onclick: async (e) => {
      if (!items.length) return toast('Önce imza veya yazı ekleyin');
      const b = e.currentTarget; b.disabled = true; res.textContent = 'Hazırlanıyor…';
      try {
        const doc = await loadPdf(file), font = items.some(i => i.type === 'text') ? await uniFont(doc) : null, images = new Map();
        for (const it of items) {
          const s = sheets[it.page], pg = doc.getPage(it.page), rotate = PDFLib.degrees(pg.getRotation().angle);
          const at = (fx, fy) => s.vp.convertToPdfPoint(fx * s.vp.width, fy * s.vp.height);
          if (it.type === 'img') {
            if (!images.has(it.url)) images.set(it.url, await doc.embedPng(it.url));
            const w = it.w * s.vw, hh = w * it.ratio, [x, y] = at(it.x, it.y + hh / s.vh);
            pg.drawImage(images.get(it.url), { x, y, width: w, height: hh, rotate });
          } else if (it.text) {
            const [x, y] = at(it.x, it.y + it.fs * 0.95 / s.vh);
            pg.drawText(it.text, { x, y, size: it.fs, font, color: hexRgb(it.color), rotate });
          }
        }
        showResult(res, 'pdf-imzala', { files: [pdfOut(baseName(file.name) + '-imzali.pdf', await doc.save())], note: 'Bu görsel bir imzadır; e-imza (nitelikli elektronik sertifika) yerine geçmez.' });
      } catch (err) { resultError(res, err); } finally { b.disabled = false; }
    } }, 'PDF’yi kaydet');
    const work = h('div', { hidden: true }, tools, editor, newSig, list, save);
    async function open(f) {
      const my = ++seq; file = f; items = []; sheets = []; list.textContent = ''; res.textContent = ''; select(null); work.hidden = true;
      try {
        info.textContent = 'Sayfalar yükleniyor…';
        const doc = await openPdfJs(f);
        if (doc.numPages > 60) fail('Bu araç en fazla 60 sayfalık belgeyle çalışır. Önce “PDF Sayfa Düzenle” ile bölün.');
        work.hidden = false;
        for (let n = 1; n <= doc.numPages; n++) {
          const page = await doc.getPage(n), base = page.getViewport({ scale: 1 }), scale = Math.min(2, 800 / base.width);
          const cv = await renderPage(doc, n, scale);
          if (my !== seq) return;
          const box = h('div', { class: 'sheet-page' }, cv);
          box.addEventListener('pointerdown', e => { if (e.target === cv) select(null); });
          sheets.push({ box, vp: page.getViewport({ scale }), vw: base.width, vh: base.height });
          list.append(box);
        }
        info.textContent = '';
      } catch (e) { info.textContent = ''; resultError(res, e); }
    }
    const resize = () => items.forEach(place);
    addEventListener('resize', resize); onLeave(() => removeEventListener('resize', resize));
    root.append(dropZone(PDF.accept, false, 'PDF seç', (f) => open(f[0])), info, work, res);
    const given = takeHandoff(PDF.accept, false);
    if (given) open(given[0]);
  } });
