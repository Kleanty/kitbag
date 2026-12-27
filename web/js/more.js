'use strict';
/* Görsel PDF sayfa düzenleyici, görsel işaretleme, yüzde/KDV ve kredi hesapları */
T({ id: 'pdf-duzenle', takes: { accept: '.pdf,application/pdf' }, cat: 'pdf', t: 'PDF Sayfa Düzenleyici', d: 'Sayfaları görerek sıralayın, döndürün, silin',
  ui(root) {
    let items = [], file = null, seq = 0;
    const grid = h('div', { class: 'pages' }), res = h('div', { 'aria-live': 'polite' }), info = h('p', { class: 'desc' });
    const go = h('button', { class: 'go', hidden: true, onclick: async () => {
      const keep = items.filter(p => !p.off);
      if (!keep.length) return toast('En az bir sayfa kalmalı');
      go.disabled = true; res.textContent = 'Hazırlanıyor…';
      try {
        const src = await loadPdf(file), d = await PDFLib.PDFDocument.create();
        const pages = await d.copyPages(src, keep.map(p => p.n));
        pages.forEach((p, i) => { p.setRotation(PDFLib.degrees((p.getRotation().angle + keep[i].rot) % 360)); d.addPage(p); });
        const f = out(baseName(file.name) + '-duzenli.pdf', await d.save(), 'application/pdf');
        res.textContent = ''; res.append(outputView({ files: [f], note: keep.length + ' sayfa' })); addHistory({ id: 'pdf-duzenle' }, { files: [f] });
      } catch (e) { res.textContent = ''; res.append(h('p', { class: 'error' }, friendly(e))); }
      go.disabled = false;
    } }, 'PDF’yi kaydetmeye hazırla');
    const draw = () => {
      grid.textContent = '';
      items.forEach((p, i) => {
        const move = (d) => { const j = i + d; if (j < 0 || j >= items.length) return; [items[i], items[j]] = [items[j], items[i]]; draw(); };
        p.cv.style.transform = 'rotate(' + p.rot + 'deg)';
        const b = (label, aria, fn) => h('button', { class: 'sec mini', 'aria-label': aria, onclick: fn }, label);
        grid.append(h('div', { class: 'pg' + (p.off ? ' off' : '') }, h('div', { class: 'box' }, p.cv), h('small', {}, 'Sayfa ' + (p.n + 1)),
          h('div', { class: 'row' }, b('←', 'Öne taşı', () => move(-1)), b('↻', 'Döndür', () => { p.rot = (p.rot + 90) % 360; draw(); }), b(p.off ? '＋' : '✕', p.off ? 'Geri getir' : 'Sil', () => { p.off = !p.off; draw(); }), b('→', 'Arkaya taşı', () => move(1)))));
      });
    };
    const pick = filePicker(PDF, async (fl) => {
      if (fl[0] === file) return;
      file = fl[0] || null; const my = ++seq; items = []; grid.textContent = ''; res.textContent = ''; info.textContent = ''; go.hidden = true;
      if (!file) return;
      try {
        const doc = await openPdfJs(file);
        if (doc.numPages > 200) fail('Bu araç en fazla 200 sayfa gösterir. “PDF Böl” aracını kullanın.');
        for (let n = 1; n <= doc.numPages; n++) {
          info.textContent = 'Sayfalar yükleniyor ' + n + '/' + doc.numPages;
          const w = (await doc.getPage(n)).getViewport({ scale: 1 }).width;
          const cv = await renderPage(doc, n, 220 / w);
          if (my !== seq) return;
          items.push({ n: n - 1, rot: 0, off: false, cv }); draw();
        }
        info.textContent = ''; go.hidden = false;
      } catch (e) { info.textContent = friendly(e); }
    });
    onLeave(() => seq++);
    root.append(pick.el, info, grid, go, res);
  } });

T({ id: 'gorsel-isaretle', takes: { accept: 'image/*' }, cat: 'gorsel', t: 'İşaretle ve Karart', d: 'Ekran görüntüsünde ok, kutu, yazı; gizli bilgiyi kapatın',
  ui(root) {
    const cv = h('canvas', { class: 'markup', hidden: true, 'aria-label': 'Düzenlenen görsel' }), g = cv.getContext('2d');
    const base = h('canvas'); let ops = [], cur = null, name = 'gorsel';
    const tool = h('select', {}, [['arrow', 'Ok'], ['pen', 'Kalem'], ['box', 'Çerçeve'], ['black', 'Karart (kapat)'], ['pixel', 'Mozaik'], ['text', 'Yazı']].map(([v, l]) => h('option', { value: v }, l)));
    const color = colorPicker('#d7263d'), text = h('input', { type: 'text', placeholder: 'Yazı aracı için metin', 'aria-label': 'Yazı aracı için metin' }), res = h('div');
    const tools = h('div', { hidden: true });
    const paint = (o) => {
      const k = Math.max(3, base.width / 200), [a, b] = [o.pts[0], o.pts[o.pts.length - 1]];
      const x = Math.min(a[0], b[0]), y = Math.min(a[1], b[1]), w = Math.abs(b[0] - a[0]), hh = Math.abs(b[1] - a[1]);
      g.strokeStyle = g.fillStyle = o.color; g.lineWidth = k; g.lineCap = g.lineJoin = 'round';
      if (o.tool === 'pen') { g.beginPath(); o.pts.forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); g.stroke(); }
      else if (o.tool === 'box') g.strokeRect(x, y, w, hh);
      else if (o.tool === 'black') { g.fillStyle = '#000'; g.fillRect(x, y, w, hh); }
      else if (o.tool === 'pixel' && w >= 1 && hh >= 1) {
        const size = Math.max(12, base.width / 40), s = h('canvas'); s.width = Math.max(1, Math.ceil(w / size)); s.height = Math.max(1, Math.ceil(hh / size));
        s.getContext('2d').drawImage(cv, x, y, w, hh, 0, 0, s.width, s.height);
        g.imageSmoothingEnabled = false; g.drawImage(s, x, y, w, hh); g.imageSmoothingEnabled = true;
      } else if (o.tool === 'arrow') {
        const an = Math.atan2(b[1] - a[1], b[0] - a[0]), l = k * 5;
        g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.moveTo(b[0] - l * Math.cos(an - .5), b[1] - l * Math.sin(an - .5)); g.lineTo(...b); g.lineTo(b[0] - l * Math.cos(an + .5), b[1] - l * Math.sin(an + .5)); g.stroke();
      } else if (o.tool === 'text') { g.font = 'bold ' + Math.max(18, base.width / 22) + 'px sans-serif'; g.fillText(o.text, ...b); }
    };
    const draw = () => { g.drawImage(base, 0, 0); ops.forEach(paint); if (cur) paint(cur); };
    const at = (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * cv.width / r.width, (e.clientY - r.top) * cv.height / r.height]; };
    cv.addEventListener('pointerdown', e => {
      if (tool.value === 'text' && !text.value) return toast('Önce yazılacak metni girin');
      cv.setPointerCapture(e.pointerId); cur = { tool: tool.value, color: color.input.value, text: text.value, pts: [at(e)] }; draw();
    });
    cv.addEventListener('pointermove', e => { if (!cur) return; if (cur.tool === 'pen') cur.pts.push(at(e)); else cur.pts[1] = at(e); draw(); });
    const end = () => { if (cur) { ops.push(cur); cur = null; draw(); } };
    cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
    const pick = filePicker({ accept: 'image/*' }, async (fl) => {
      if (!fl[0]) return;
      try {
        const c = await toCanvas(fl[0]); base.width = cv.width = c.width; base.height = cv.height = c.height; base.getContext('2d').drawImage(c, 0, 0);
        name = baseName(fl[0].name); ops = []; res.textContent = ''; cv.hidden = tools.hidden = false; draw();
      } catch (e) { toast(friendly(e)); }
    });
    tools.append(h('label', {}, 'Araç', tool), h('div', { class: 'field' }, color.el), text,
      h('div', { class: 'row' }, h('button', { class: 'sec', onclick: () => { ops.pop(); draw(); } }, 'Geri al'),
        h('button', { onclick: async () => { const f = out(name + '-isaretli.png', await canvasBlob(cv)); res.textContent = ''; res.append(outputView({ files: [f] })); addHistory({ id: 'gorsel-isaretle' }, { files: [f] }); } }, 'Görseli hazırla')));
    root.append(pick.el, cv, tools, res);
  } });

const tl = (n) => n.toLocaleString(LOCALE, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
T({ id: 'yuzde', cat: 'ek', t: 'Yüzde ve KDV', d: 'KDV ekle / ayır, indirim ve yüzde hesabı', go: 'Hesapla',
  fields: [['m', 'İşlem', 'select', 'ekle', [['ekle', 'KDV ekle'], ['ayir', 'KDV dahil fiyattan ayır'], ['indirim', 'İndirim uygula'], ['oran', 'A, B’nin yüzde kaçı?']]], ['a', 'Tutar (A)', 'number', 1000], ['b', 'Oran % (veya B)', 'number', 20]],
  run(c) {
    const { m, a, b } = c.o;
    if (m === 'oran') { if (!b) fail('B sıfır olamaz'); return { text: '%' + tl(a / b * 100) }; }
    if (m === 'ekle') return { labels: true, text: 'KDV: ' + tl(a * b / 100) + '\nKDV dahil: ' + tl(a * (1 + b / 100)) };
    if (m === 'ayir') { if (b <= -100) fail('Geçersiz oran'); const net = a / (1 + b / 100); return { labels: true, text: 'KDV hariç: ' + tl(net) + '\nKDV: ' + tl(a - net) }; }
    return { labels: true, text: 'İndirim: ' + tl(a * b / 100) + '\nÖdenecek: ' + tl(a * (1 - b / 100)) };
  } });
T({ id: 'kredi', cat: 'ek', t: 'Kredi Taksit Hesabı', d: 'Aylık taksit ve toplam ödeme (vergi ve masraf hariç)', go: 'Hesapla',
  fields: [['p', 'Kredi tutarı', 'number', 100000], ['r', 'Aylık faiz %', 'number', 3], ['n', 'Vade (ay)', 'number', 12]],
  run(c) {
    const { p, n } = c.o, r = c.o.r / 100;
    if (!(p > 0) || !(n >= 1) || n > 600 || r < 0) fail('Değerleri kontrol edin');
    const m = r ? p * r / (1 - (1 + r) ** -n) : p / n;
    return { labels: true, text: 'Aylık taksit: ' + tl(m) + '\nToplam ödeme: ' + tl(m * n) + '\nToplam faiz: ' + tl(m * n - p), note: 'Banka tekliflerindeki KKDF, BSMV ve masraflar dahil değildir.' };
  } });
