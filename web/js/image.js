'use strict';
/* Görsel araçları */
const IMG = { accept: 'image/*' };
const IMGS = { accept: 'image/*', multi: true };
const FORMATS = [['image/jpeg', 'JPG'], ['image/png', 'PNG'], ['image/webp', 'WEBP']];
const EXT = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' };
const sameType = (f) => EXT[f.type] ? f.type : 'image/png';

async function toCanvas(file, w, hh, bg) {
  const b = await createImageBitmap(file);
  let W = w || b.width, H = hh || b.height;
  if (W * H > 40e6) { b.close(); fail('Görsel çok büyük (40 megapikselden fazla). Önce küçültün.'); }
  const c = h('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  if (bg) { g.fillStyle = bg; g.fillRect(0, 0, W, H); }
  g.imageSmoothingQuality = 'high'; g.drawImage(b, 0, 0, W, H); b.close();
  return c;
}
async function each(c, suffix, fn) {
  const files = [];
  for (let i = 0; i < c.files.length; i++) {
    c.check(); c.progress(i / c.files.length, c.files[i].name);
    const f = c.files[i], r = await fn(f, i);
    files.push(out(baseName(f.name) + suffix + EXT[r.blob.type], r.blob));
    await tick();
  }
  return { files };
}
const encode = async (cv, type, q) => { const blob = await canvasBlob(cv, type, q); cv.width = 0; return { blob }; };

T({ id: 'gorsel-donustur', cat: 'gorsel', t: 'Görsel Dönüştür', d: 'JPG, PNG, WEBP arasında toplu dönüştürme (GIF/BMP girdisi ilk kare)', files: IMGS,
  fields: [['type', 'Hedef biçim', 'select', 'image/jpeg', FORMATS], ['q', 'Kalite (JPG/WEBP)', 'range', 92, { min: 10, max: 100 }]],
  run: (c) => each(c, '', async f => encode(await toCanvas(f, 0, 0, c.o.type === 'image/jpeg' ? '#fff' : null), c.o.type, c.o.q / 100)) });

T({ id: 'gorsel-sikistir', cat: 'gorsel', t: 'Görsel Sıkıştır', d: 'Dosya boyutunu küçültür (toplu)', files: IMGS,
  fields: [['q', 'Kalite', 'range', 70, { min: 10, max: 95 }], ['type', 'Biçim', 'select', 'image/jpeg', [['image/jpeg', 'JPG'], ['image/webp', 'WEBP (daha küçük, saydamlık korunur)']]], ['maxw', 'En fazla genişlik (0 = değiştirme)', 'number', 0], ['maxkb', 'En fazla boyut KB (0 = sınır yok)', 'number', 0]],
  async run(c) {
    let before = 0, after = 0; const missed = [];
    const limit = c.o.maxkb > 0 ? c.o.maxkb * 1024 : 0;
    const res = await each(c, '-kucuk', async f => {
      const b = await createImageBitmap(f), k = c.o.maxw > 0 ? Math.min(1, c.o.maxw / b.width) : 1, W = Math.round(b.width * k), H = Math.round(b.height * k); b.close();
      const bg = c.o.type === 'image/jpeg' ? '#fff' : null, cv = await toCanvas(f, W, H, bg);
      const pack = async (x, q) => ({ blob: await canvasBlob(x, c.o.type, q) });
      let r = await pack(cv, c.o.q / 100);
      // Sınır aşılıyorsa önce kaliteyi, yetmezse boyutu düşür (başvuru sitelerindeki “en fazla 200 KB” gibi)
      if (limit && r.blob.size > limit) {
        let scale = 1;
        for (let step = 0; step < 8 && r.blob.size > limit; step++) {
          const small = scale === 1 ? cv : await toCanvas(f, Math.max(1, Math.round(W * scale)), Math.max(1, Math.round(H * scale)), bg);
          let lo = 0.3, hi = c.o.q / 100, fit = null;
          for (let i = 0; i < 5; i++) {
            const mid = (lo + hi) / 2, t = await pack(small, mid);
            if (t.blob.size <= limit) { fit = t; lo = mid; } else { r = t; hi = mid; }
          }
          if (small !== cv) small.width = 0;
          if (fit) r = fit; else scale *= 0.75;
          c.check();
        }
        if (r.blob.size > limit) missed.push(f.name);
      }
      cv.width = 0;
      before += f.size; after += r.blob.size; return r;
    });
    res.note = fmtSize(before) + ' → ' + fmtSize(after) + (after >= before ? ' (küçülmedi, asıl dosyayı kullanın veya kaliteyi düşürün)' : '');
    if (missed.length) res.note += '\n' + missed.join(', ') + ' hedef boyuta indirilemedi; en küçük hali verildi.';
    return res;
  } });

T({ id: 'gorsel-boyutlandir', cat: 'gorsel', t: 'Görsel Boyutlandır', d: 'Piksel veya yüzdeyle boyut değiştirir (toplu)', files: IMGS,
  fields: [['mode', 'Yöntem', 'select', 'pct', [['pct', 'Yüzde'], ['px', 'Piksel']]], ['pct', 'Yüzde', 'number', 50], ['w', 'Genişlik px (0 = orana göre)', 'number', 0], ['hh', 'Yükseklik px (0 = orana göre)', 'number', 0]],
  run: (c) => each(c, '-boyut', async f => {
    const b = await createImageBitmap(f); let W, H;
    if (c.o.mode === 'pct') { W = b.width * c.o.pct / 100; H = b.height * c.o.pct / 100; }
    else { W = c.o.w; H = c.o.hh; if (!W && !H) fail('Genişlik veya yükseklik girin'); W = W || b.width * H / b.height; H = H || b.height * W / b.width; }
    b.close(); W = Math.round(W); H = Math.round(H); if (W < 1 || H < 1) fail('Geçersiz boyut');
    return encode(await toCanvas(f, W, H), sameType(f), 0.92);
  }) });

T({ id: 'gorsel-dondur', cat: 'gorsel', t: 'Görsel Döndür / Çevir', d: '90° döndürme ve aynalama (toplu)', files: IMGS,
  fields: [['op', 'İşlem', 'select', '90', [['90', '90° sağa'], ['180', '180°'], ['270', '90° sola'], ['fh', 'Yatay aynala'], ['fv', 'Dikey aynala']]]],
  run: (c) => each(c, '-donuk', async f => {
    const src = await toCanvas(f), o = c.o.op, side = o === '90' || o === '270';
    const cv = h('canvas'); cv.width = side ? src.height : src.width; cv.height = side ? src.width : src.height;
    const g = cv.getContext('2d'); g.translate(cv.width / 2, cv.height / 2);
    if (o === 'fh') g.scale(-1, 1); else if (o === 'fv') g.scale(1, -1); else g.rotate(+o * Math.PI / 180);
    g.drawImage(src, -src.width / 2, -src.height / 2);
    return encode(cv, sameType(f), 0.95);
  }) });

/* Kırpma: görsel üzerinde sürükleyerek alan seçimi */
function cropBox() {
  const wrap = h('div', { class: 'pos crop' }), sel = h('div', { class: 'sel', hidden: true });
  let file, rect = null, start = null;
  const rel = (e, el) => { const r = el.getBoundingClientRect(); return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))]; };
  return {
    el: h('div', {}, h('p', { class: 'desc' }, 'Kırpılacak alanı parmağınızla sürükleyerek seçin.'), wrap),
    update(files) {
      if (files[0] === file) return; file = files[0]; wrap.textContent = ''; rect = null; sel.hidden = true;
      if (!file) return;
      const img = h('img', { src: objUrl(file), alt: 'Önizleme', draggable: 'false' });
      img.addEventListener('pointerdown', e => { e.preventDefault(); img.setPointerCapture(e.pointerId); start = rel(e, img); });
      img.addEventListener('pointermove', e => {
        if (!start) return; const p = rel(e, img);
        rect = [Math.min(p[0], start[0]), Math.min(p[1], start[1]), Math.abs(p[0] - start[0]), Math.abs(p[1] - start[1])];
        sel.hidden = false; Object.assign(sel.style, { left: rect[0] * 100 + '%', top: rect[1] * 100 + '%', width: rect[2] * 100 + '%', height: rect[3] * 100 + '%' });
      });
      img.addEventListener('pointerup', () => start = null);
      wrap.append(img, sel);
    },
    get rect() { return rect; }
  };
}
T({ id: 'gorsel-kirp', cat: 'gorsel', t: 'Görsel Kırp', d: 'Seçtiğiniz alanı kırpar; ekran görüntüsü düzenlemek için de uygun', files: IMG,
  extra: cropBox,
  async run(c) {
    const r = c.extra.rect; if (!r || r[2] < 0.01 || r[3] < 0.01) fail('Önce görselde bir alan seçin');
    const src = await toCanvas(c.file), cv = h('canvas');
    cv.width = Math.round(r[2] * src.width); cv.height = Math.round(r[3] * src.height);
    cv.getContext('2d').drawImage(src, r[0] * src.width, r[1] * src.height, cv.width, cv.height, 0, 0, cv.width, cv.height);
    const t = sameType(c.file), note = cv.width + '×' + cv.height + ' px';
    return { files: [out(baseName(c.file.name) + '-kirpik' + EXT[t], (await encode(cv, t, 0.95)).blob)], note };
  } });

T({ id: 'gorsel-birlestir', cat: 'gorsel', t: 'Görsel Birleştir', d: 'Görselleri yan yana veya alt alta ekler', files: { ...IMGS, min: 2 },
  fields: [['dir', 'Yön', 'select', 'v', [['v', 'Alt alta'], ['h', 'Yan yana']]], ['gap', 'Aralık px', 'number', 0], ['bg', 'Arka plan', 'color', '#ffffff']],
  async run(c) {
    const v = c.o.dir === 'v', bm = [];
    for (const f of c.files) bm.push(await createImageBitmap(f));
    const side = Math.min(...bm.map(b => v ? b.width : b.height));
    const sizes = bm.map(b => v ? [side, Math.round(b.height * side / b.width)] : [Math.round(b.width * side / b.height), side]);
    const total = sizes.reduce((s, z) => s + z[v ? 1 : 0], 0) + c.o.gap * (bm.length - 1);
    if (side * total > 40e6 || total > 30000) fail('Sonuç çok büyük olur. Daha az ya da küçük görsel seçin.');
    const cv = h('canvas'); cv.width = v ? side : total; cv.height = v ? total : side;
    const g = cv.getContext('2d'); g.fillStyle = c.o.bg; g.fillRect(0, 0, cv.width, cv.height);
    let p = 0; bm.forEach((b, i) => { g.drawImage(b, v ? 0 : p, v ? p : 0, ...sizes[i]); p += sizes[i][v ? 1 : 0] + c.o.gap; b.close(); });
    return { files: [out('birlesik.png', (await encode(cv, 'image/png')).blob)] };
  } });

T({ id: 'gorsel-filigran', cat: 'gorsel', t: 'Görsele Filigran', d: 'Kendi yazınızı filigran olarak ekler (toplu)', files: IMGS,
  fields: [['text', 'Metin', 'text', '© Adım'], ['pos', 'Konum', 'select', 'br', [['br', 'Sağ alt'], ['bl', 'Sol alt'], ['tr', 'Sağ üst'], ['tl', 'Sol üst'], ['c', 'Orta'], ['tile', 'Döşeli']]], ['size', 'Boyut (genişliğin %’si)', 'range', 5, { min: 1, max: 20 }], ['op', 'Saydamlık %', 'range', 60, { min: 5, max: 100 }], ['color', 'Renk', 'color', '#ffffff']],
  run: (c) => each(c, '-filigranli', async f => {
    const cv = await toCanvas(f), g = cv.getContext('2d'), s = Math.max(10, cv.width * c.o.size / 100), m = s * 0.6;
    g.font = 'bold ' + s + 'px sans-serif'; g.fillStyle = c.o.color; g.globalAlpha = c.o.op / 100; g.shadowColor = '#0008'; g.shadowBlur = s / 8;
    const w = g.measureText(c.o.text).width, p = c.o.pos;
    if (p === 'tile') { g.translate(cv.width / 2, cv.height / 2); g.rotate(-Math.PI / 6); const R = Math.hypot(cv.width, cv.height) / 2; for (let y = -R; y < R; y += s * 4) for (let x = -R; x < R; x += w + s * 3) g.fillText(c.o.text, x, y); }
    else if (p === 'c') g.fillText(c.o.text, (cv.width - w) / 2, cv.height / 2);
    else g.fillText(c.o.text, p[1] === 'r' ? cv.width - w - m : m, p[0] === 'b' ? cv.height - m : s + m);
    return encode(cv, sameType(f), 0.92);
  }) });

T({ id: 'gorsel-renk', cat: 'gorsel', t: 'Renk Düzenle', d: 'Parlaklık, kontrast, doygunluk, siyah-beyaz', files: IMG,
  fields: [['b', 'Parlaklık %', 'range', 100, { min: 20, max: 200 }], ['k', 'Kontrast %', 'range', 100, { min: 20, max: 200 }], ['s', 'Doygunluk %', 'range', 100, { min: 0, max: 200 }], ['gray', 'Siyah-beyaz', 'checkbox'], ['sepia', 'Sepya', 'checkbox']],
  run: (c) => each(c, '-duzenli', async f => {
    const cv = await toCanvas(f), g = cv.getContext('2d'), img = g.getImageData(0, 0, cv.width, cv.height), d = img.data;
    const b = c.o.b / 100, k = c.o.k / 100, s = c.o.gray ? 0 : c.o.s / 100;
    for (let i = 0; i < d.length; i += 4) {
      let r = d[i] * b, gg = d[i + 1] * b, bl = d[i + 2] * b;
      r = (r - 128) * k + 128; gg = (gg - 128) * k + 128; bl = (bl - 128) * k + 128;
      const l = 0.2126 * r + 0.7152 * gg + 0.0722 * bl;
      r = l + (r - l) * s; gg = l + (gg - l) * s; bl = l + (bl - l) * s;
      if (c.o.sepia) { const x = 0.2126 * r + 0.7152 * gg + 0.0722 * bl; r = x * 1.07 + 20; gg = x * 0.95 + 8; bl = x * 0.75; }
      d[i] = r; d[i + 1] = gg; d[i + 2] = bl;
    }
    g.putImageData(img, 0, 0); return encode(cv, sameType(f), 0.95);
  }) });

T({ id: 'arka-plan', cat: 'gorsel', t: 'Düz Arka Plan Sil', d: 'Beyaz/tek renk fonu saydam yapar (yapay zekâ değil; karmaşık fonlarda çalışmaz)', files: IMG,
  fields: [['tol', 'Tolerans', 'range', 40, { min: 5, max: 150 }]],
  run: (c) => each(c, '-saydam', async f => {
    const cv = await toCanvas(f), g = cv.getContext('2d'), W = cv.width, H = cv.height, img = g.getImageData(0, 0, W, H), d = img.data;
    const ref = [d[0], d[1], d[2]], seen = new Uint8Array(W * H), st = new Int32Array(W * H); let n = 0;
    const push = (p) => { if (!seen[p]) { seen[p] = 1; const i = p * 4; if (Math.hypot(d[i] - ref[0], d[i + 1] - ref[1], d[i + 2] - ref[2]) <= c.o.tol) st[n++] = p; } };
    for (let x = 0; x < W; x++) { push(x); push((H - 1) * W + x); }
    for (let y = 0; y < H; y++) { push(y * W); push(y * W + W - 1); }
    while (n) { const p = st[--n], x = p % W; d[p * 4 + 3] = 0; if (x) push(p - 1); if (x < W - 1) push(p + 1); if (p >= W) push(p - W); if (p < W * (H - 1)) push(p + W); }
    g.putImageData(img, 0, 0); return encode(cv, 'image/png');
  }) });

T({ id: 'exif', cat: 'gorsel', t: 'EXIF Görüntüle / Sil', d: 'Konum ve kamera bilgilerini gösterir, temiz kopya üretir', files: IMG,
  fields: [['mode', 'İşlem', 'select', 'view', [['view', 'Görüntüle'], ['strip', 'Bilgileri sil']]]],
  async run(c) {
    if (c.o.mode === 'strip') { const t = sameType(c.file); return { files: [out(baseName(c.file.name) + '-temiz' + EXT[t], (await encode(await toCanvas(c.file), t, 0.95)).blob)], note: 'Görsel yeniden kaydedildi; EXIF/GPS bilgisi taşınmadı.' }; }
    await lib('exifr.js');
    const d = await exifr.parse(await c.file.arrayBuffer(), true).catch(() => null);
    if (!d) return { note: 'Bu dosyada EXIF bilgisi bulunamadı.' };
    return { labels: true, text: Object.entries(d).map(([k, v]) => k + ': ' + (v instanceof Date ? v.toLocaleString(LOCALE) : typeof v === 'object' ? JSON.stringify(v).slice(0, 120) : v)).join('\n') };
  } });

T({ id: 'gorsel-analiz', cat: 'gorsel', t: 'Görsel Bilgisi', d: 'Biçim, boyut, piksel ve oran analizi', files: IMG,
  async run(c) {
    const b = await createImageBitmap(c.file), g = (a, x) => x ? g(x, a % x) : a, k = g(b.width, b.height);
    return { labels: true, text: ['Ad: ' + c.file.name, 'Tür: ' + (c.file.type || 'bilinmiyor'), 'Boyut: ' + fmtSize(c.file.size), 'Piksel: ' + b.width + ' × ' + b.height, 'Megapiksel: ' + (b.width * b.height / 1e6).toFixed(2), 'En-boy oranı: ' + b.width / k + ':' + b.height / k].join('\n') };
  } });

/* OCR (Tesseract, tamamen cihazda) */
async function ocr(images, lang, c) {
  await lib('tess/tesseract.min.js');
  c.progress(null, 'OCR motoru yükleniyor…');
  let page = 0;
  const w = await Tesseract.createWorker(lang.split('+'), 1, {
    workerPath: abs('vendor/tess/worker.min.js'), corePath: abs('vendor/tess'), langPath: abs('vendor/tess/lang'),
    workerBlobURL: false, gzip: true,
    logger: m => { if (m.status === 'recognizing text') c.progress((page + m.progress) / images.length, 'Metin tanınıyor ' + (page + 1) + '/' + images.length); }
  });
  let stop; const aborted = new Promise((_, no) => stop = () => { w.terminate(); no(new Error('İptal edildi')); });
  c.onAbort(stop);
  const res = [];
  try {
    for (; page < images.length; page++) {
      c.check();
      const im = typeof images[page] === 'function' ? await images[page]() : images[page];
      res.push((await Promise.race([w.recognize(im), aborted])).data.text.trim());
    }
  } finally { w.terminate(); }
  return res;
}
const LANG = ['lang', 'Dil', 'select', 'tur', [['tur', 'Türkçe'], ['eng', 'İngilizce'], ['tur+eng', 'Türkçe + İngilizce']]];
T({ id: 'ocr', cat: 'tarama', t: 'Görselden Metin (OCR)', d: 'Fotoğraftaki yazıyı tanır; internet gerekmez', files: IMGS, fields: [LANG],
  async run(c) {
    const r = await ocr(c.files, c.o.lang, c);
    return r.join('') ? { text: r.join('\n\n'), note: 'Sonucu kontrol edin; bulanık veya el yazısı metinde hata olur.' } : { note: 'Metin bulunamadı.' };
  } });
T({ id: 'pdf-ocr', cat: 'pdf', t: 'PDF OCR', d: 'Taranmış PDF’den metin çıkarır', files: PDF, fields: [LANG, rangeField],
  async run(c) {
    const d = await openPdfJs(c.file), idx = parseRange(c.o.range, d.numPages);
    const r = await ocr(idx.map(i => () => renderPage(d, i + 1, 2.5)), c.o.lang, c);
    return r.join('') ? { text: r.join('\n\n'), textName: baseName(c.file.name) + '.txt' } : { note: 'Metin bulunamadı.' };
  } });
