'use strict';
/* Basit katmanlı tasarım editörü */
const txt = (text, x, y, size, color, extra) => Object.assign({ type: 'text', text, x, y, size, color, font: 'sans-serif', bold: true, align: 'center' }, extra);
const box = (x, y, w, hh, color, type = 'rect') => ({ type, x, y, w, h: hh, color });
const TEMPLATES = {
  bos: ['Boş (kare)', 1080, 1080, '#ffffff', []],
  gonderi: ['Sosyal medya gönderisi', 1080, 1080, '#1f2a5a', [box(90, 90, 900, 900, '#ffffff'), txt('BÜYÜK DUYURU', 540, 420, 96, '#1f2a5a'), txt('Detayları buraya yazın', 540, 580, 48, '#555555', { bold: false }), box(390, 720, 300, 16, '#ff7a45')]],
  hikaye: ['Instagram hikâyesi', 1080, 1920, '#ff7a45', [box(240, 260, 600, 600, '#ffd9c4', 'ellipse'), txt('BUGÜN', 540, 1080, 180, '#ffffff'), txt('yukarı kaydır', 540, 1700, 56, '#ffffff', { bold: false })]],
  poster: ['Poster', 1240, 1754, '#101418', [box(0, 0, 1240, 80, '#ffd166'), txt('KONSER', 620, 600, 220, '#ffd166'), txt('15 Mayıs · 20.00', 620, 820, 70, '#ffffff'), txt('Şehir Kültür Merkezi', 620, 940, 56, '#cccccc', { bold: false }), box(0, 1674, 1240, 80, '#ffd166')]],
  afis: ['Kampanya afişi', 1240, 1754, '#ffffff', [box(0, 0, 1240, 620, '#d7263d'), txt('%50', 620, 420, 320, '#ffffff'), txt('İNDİRİM', 620, 900, 190, '#d7263d'), txt('Yalnızca bu hafta sonu', 620, 1100, 64, '#333333', { bold: false })]],
  davetiye: ['Davetiye', 1200, 1680, '#fbf6ee', [box(60, 60, 1080, 1560, '#c9a66b'), box(72, 72, 1056, 1536, '#fbf6ee'), txt('Davetlisiniz', 600, 420, 120, '#7a5c2e', { font: 'serif', bold: false }), txt('Ayşe & Mehmet', 600, 750, 110, '#333333', { font: 'serif' }), txt('12 Haziran · Saat 19.00', 600, 1000, 56, '#555555', { bold: false }), txt('Adres bilgisi', 600, 1110, 48, '#777777', { bold: false })]],
  kartvizit: ['Kartvizit (9×5 cm)', 1063, 591, '#ffffff', [box(0, 0, 36, 591, '#2f6fed'), txt('Ad Soyad', 100, 200, 68, '#111111', { align: 'left' }), txt('Unvan', 100, 260, 34, '#2f6fed', { align: 'left', bold: false }), txt('0500 000 00 00', 100, 420, 34, '#444444', { align: 'left', bold: false }), txt('ad@ornek.com', 100, 475, 34, '#444444', { align: 'left', bold: false })]],
  logo: ['Logo', 1000, 1000, '#ffffff', [box(250, 130, 500, 500, '#2f6fed', 'ellipse'), txt('M', 500, 480, 300, '#ffffff'), txt('MARKA', 500, 820, 140, '#111111')]],
  cv: ['CV', 1240, 1754, '#ffffff', [box(0, 0, 400, 1754, '#23395d'), txt('AD SOYAD', 440, 160, 76, '#23395d', { align: 'left' }), txt('Meslek unvanı', 440, 230, 40, '#666666', { align: 'left', bold: false }), txt('İLETİŞİM', 50, 420, 40, '#ffffff', { align: 'left' }), txt('0500 000 00 00\nad@ornek.com\nŞehir', 50, 490, 30, '#ffffff', { align: 'left', bold: false }), txt('DENEYİM', 440, 400, 44, '#23395d', { align: 'left' }), txt('2023–2026 · Şirket adı\nGörev ve başarılarınız', 440, 470, 32, '#222222', { align: 'left', bold: false }), txt('EĞİTİM', 440, 750, 44, '#23395d', { align: 'left' }), txt('2019–2023 · Üniversite, Bölüm', 440, 820, 32, '#222222', { align: 'left', bold: false }), txt('BECERİLER', 440, 1050, 44, '#23395d', { align: 'left' }), txt('Beceri 1 · Beceri 2 · Beceri 3', 440, 1120, 32, '#222222', { align: 'left', bold: false })]]
};
T({ id: 'tasarim', cat: 'tasarim', t: 'Tasarım Editörü', d: 'Poster, logo, gönderi, hikâye, kartvizit, davetiye, CV',
  ui(root) {
    let doc = store.get('design', null), sel = -1, drag = null;
    const cv = h('canvas', { class: 'design', 'aria-label': 'Tasarım tuvali' }), g = cv.getContext('2d'), props = h('div', { class: 'form' });
    const images = new Map();
    const past = [];
    const snap = () => { const j = JSON.stringify(doc); if (past[past.length - 1] !== j) { past.push(j); if (past.length > 30) past.shift(); } };
    const undo = () => { if (!past.length) return toast('Geri alınacak işlem yok'); doc = JSON.parse(past.pop()); sel = -1; refresh(); };
    const img = (src) => { let i = images.get(src); if (!i) { i = new Image(); i.onload = () => draw(); i.src = src; images.set(src, i); } return i; };
    const load = (k) => { if (doc) snap(); const [, w, hh, bg, items] = TEMPLATES[k]; doc = { w, h: hh, bg, items: structuredCloneSafe(items).map(o => o.type === 'text' ? { ...o, text: L(o.text) } : o) }; sel = -1; refresh(); };
    const fontOf = (o) => (o.bold ? 'bold ' : '') + o.size + 'px ' + o.font;
    const bounds = (o) => {
      if (o.type !== 'text') return [o.x, o.y, o.w, o.h];
      g.font = fontOf(o); const lines = o.text.split('\n'), w = Math.max(20, ...lines.map(l => g.measureText(l).width));
      return [o.x - (o.align === 'center' ? w / 2 : o.align === 'right' ? w : 0), o.y - o.size, w, o.size * 1.25 * lines.length];
    };
    function draw(clean) {
      cv.width = doc.w; cv.height = doc.h; g.fillStyle = doc.bg; g.fillRect(0, 0, doc.w, doc.h);
      for (const o of doc.items) {
        g.fillStyle = o.color;
        if (o.type === 'rect') g.fillRect(o.x, o.y, o.w, o.h);
        else if (o.type === 'ellipse') { g.beginPath(); g.ellipse(o.x + o.w / 2, o.y + o.h / 2, o.w / 2, o.h / 2, 0, 0, 7); g.fill(); }
        else if (o.type === 'image') { const i = img(o.src); if (i.complete && i.naturalWidth) g.drawImage(i, o.x, o.y, o.w, o.h); }
        else { g.font = fontOf(o); g.textAlign = o.align; o.text.split('\n').forEach((l, i) => g.fillText(l, o.x, o.y + i * o.size * 1.25)); g.textAlign = 'left'; }
      }
      if (!clean && doc.items[sel]) {
        const [x, y, w, hh] = bounds(doc.items[sel]), k = doc.w / 360;
        g.strokeStyle = '#2f6fed'; g.lineWidth = 2 * k; g.setLineDash([8 * k, 5 * k]); g.strokeRect(x, y, w, hh); g.setLineDash([]);
        g.fillStyle = '#2f6fed'; g.beginPath(); g.arc(x + w, y + hh, 9 * k, 0, 7); g.fill();
      }
    }
    const save = () => { try { localStorage.setItem('ac.design', JSON.stringify(doc)); } catch { toast('Tasarım büyük olduğu için otomatik kaydedilemedi.'); } };
    const pos = (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * doc.w / r.width, (e.clientY - r.top) * doc.h / r.height]; };
    cv.addEventListener('pointerdown', e => {
      const [x, y] = pos(e), k = doc.w / 360, cur = doc.items[sel];
      cv.setPointerCapture(e.pointerId);
      if (cur) { const [bx, by, bw, bh] = bounds(cur); if (Math.hypot(x - bx - bw, y - by - bh) < 24 * k) { snap(); drag = { mode: 'size', x, y, o: { ...cur }, bw, bh }; return; } }
      sel = -1;
      for (let i = doc.items.length - 1; i >= 0; i--) { const [bx, by, bw, bh] = bounds(doc.items[i]); if (x >= bx && x <= bx + bw && y >= by && y <= by + bh) { sel = i; break; } }
      if (sel >= 0) snap();
      drag = sel >= 0 ? { mode: 'move', x, y, o: { ...doc.items[sel] } } : null; refresh();
    });
    cv.addEventListener('pointermove', e => {
      if (!drag) return; const [x, y] = pos(e), o = doc.items[sel], dx = x - drag.x, dy = y - drag.y;
      if (drag.mode === 'move') { o.x = drag.o.x + dx; o.y = drag.o.y + dy; }
      else if (o.type === 'text') o.size = Math.max(10, Math.round(drag.o.size * Math.max(0.1, (drag.bh + dy) / drag.bh)));
      else { o.w = Math.max(10, drag.o.w + dx); o.h = o.type === 'image' ? o.w * drag.o.h / drag.o.w : Math.max(4, drag.o.h + dy); }
      draw();
    });
    const end = () => { if (drag) { drag = null; save(); } };
    cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
    const ctl = (label, el, apply) => { el.addEventListener('focus', snap); el.addEventListener('input', () => { apply(el.value); draw(); save(); }); return h('label', {}, label, el); };
    const color = (label, value, apply) => { const p = colorPicker(value); let first = true; p.input.addEventListener('input', () => { if (!/^#[0-9a-f]{6}$/i.test(p.input.value)) return; if (first) { snap(); first = false; } apply(p.input.value); draw(); save(); }); return h('div', { class: 'field' }, h('span', {}, label), p.el); };
    const inp = (type, value) => { const e = h('input', { type }); e.value = value; return e; };
    const opts = (list, value) => { const e = h('select', {}, list.map(([v, l]) => h('option', { value: v }, l))); e.value = value; return e; };
    function refresh() {
      draw(); save(); props.textContent = '';
      const o = doc.items[sel];
      if (!o) { props.append(color('Arka plan rengi', doc.bg, v => doc.bg = v)); return; }
      if (o.type === 'text') {
        const ta = h('textarea', { rows: 3 }); ta.value = o.text;
        props.append(ctl('Metin', ta, v => o.text = v), ctl('Yazı boyutu', inp('number', o.size), v => o.size = Math.max(10, +v || 10)),
          ctl('Yazı tipi', opts([['sans-serif', 'Düz'], ['serif', 'Tırnaklı'], ['monospace', 'Daktilo'], ['cursive', 'El yazısı']], o.font), v => o.font = v),
          ctl('Hizalama', opts([['left', 'Sol'], ['center', 'Orta'], ['right', 'Sağ']], o.align), v => o.align = v),
          ctl('Kalınlık', opts([['1', 'Kalın'], ['', 'Normal']], o.bold ? '1' : ''), v => o.bold = !!v));
      }
      if (o.type !== 'image') props.append(color('Renk', o.color, v => o.color = v));
      const move = (to) => { snap(); const [it] = doc.items.splice(sel, 1); sel = Math.max(0, Math.min(doc.items.length, to)); doc.items.splice(sel, 0, it); refresh(); };
      props.append(h('div', { class: 'row' },
        h('button', { class: 'sec', onclick: () => move(sel + 1) }, 'Öne al'), h('button', { class: 'sec', onclick: () => move(sel - 1) }, 'Arkaya al'),
        h('button', { class: 'sec', onclick: () => { snap(); doc.items.push({ ...o, x: o.x + 30, y: o.y + 30 }); sel = doc.items.length - 1; refresh(); } }, 'Çoğalt'),
        h('button', { class: 'sec', onclick: () => { snap(); doc.items.splice(sel, 1); sel = -1; refresh(); } }, 'Sil')));
    }
    const add = (o) => { snap(); doc.items.push(o); sel = doc.items.length - 1; refresh(); };
    const tpl = h('select', { 'aria-label': 'Şablon' }, h('option', { value: '' }, 'Şablon seç…'), Object.entries(TEMPLATES).map(([k, v]) => h('option', { value: k }, v[0])));
    tpl.addEventListener('change', () => { if (tpl.value && (!doc.items.length || confirm(L('Mevcut tasarım silinsin mi?')))) load(tpl.value); tpl.value = ''; });
    const file = h('input', { type: 'file', accept: 'image/*', hidden: true });
    file.addEventListener('change', async () => {
      if (!file.files[0]) return;
      try {
        const b = await createImageBitmap(file.files[0]), k = Math.min(1, 1400 / Math.max(b.width, b.height)), c = h('canvas');
        c.width = Math.round(b.width * k); c.height = Math.round(b.height * k); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); b.close();
        const png = file.files[0].type === 'image/png', s = Math.min(doc.w * 0.6 / c.width, doc.h * 0.6 / c.height);
        add({ type: 'image', src: c.toDataURL(png ? 'image/png' : 'image/jpeg', 0.9), x: doc.w * 0.2, y: doc.h * 0.2, w: c.width * s, h: c.height * s });
      } catch (e) { toast(friendly(e)); }
      file.value = '';
    });
    const res = h('div');
    const exportAs = async (kind) => {
      draw(true);
      let f;
      if (kind === 'jpg') f = out('tasarim.jpg', await canvasBlob(cv, 'image/jpeg', 0.95));
      else {
        f = out('tasarim.png', await canvasBlob(cv));
        if (kind === 'pdf') f = out('tasarim.pdf', await imagesToPdf([f.blob], { size: 'img' }), 'application/pdf');
      }
      draw(); res.textContent = ''; res.append(outputView({ files: [f] })); addHistory({ id: 'tasarim' }, { files: [f] });
    };
    root.append(tpl, h('div', { class: 'row' },
      h('button', { class: 'tonal', onclick: () => add(txt('Yeni metin', doc.w / 2, doc.h / 2, Math.round(doc.w / 14), '#222222')) }, '+ Metin'),
      h('button', { class: 'tonal', onclick: () => add(box(doc.w * 0.3, doc.h * 0.3, doc.w * 0.4, doc.h * 0.2, '#2f6fed')) }, '+ Kutu'),
      h('button', { class: 'tonal', onclick: () => add(box(doc.w * 0.35, doc.h * 0.35, doc.w * 0.3, doc.w * 0.3, '#ff7a45', 'ellipse')) }, '+ Daire'),
      h('button', { class: 'tonal', onclick: () => file.click() }, '+ Görsel'), h('button', { class: 'sec', onclick: undo }, 'Geri al')), file, cv, props,
      h('div', { class: 'row' }, ['png', 'jpg', 'pdf'].map(k => h('button', { class: 'go', onclick: () => exportAs(k) }, k.toUpperCase() + ' olarak al'))), res);
    if (doc && Array.isArray(doc.items)) refresh(); else load('gonderi');
  } });
function structuredCloneSafe(x) { return JSON.parse(JSON.stringify(x)); }
