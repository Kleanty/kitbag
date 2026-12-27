'use strict';
/* Hesaplayıcılar ve yardımcı araçlar */
function calc(expr) {
  const s = expr.replace(/\s/g, '').replace(/,/g, '.').replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-');
  let i = 0;
  const bad = () => fail('Geçersiz ifade');
  const sum = () => { let v = term(); while (s[i] === '+' || s[i] === '-') { const op = s[i++]; const st = i; let r = term(); if (s[i - 1] === '%' && i > st) r = v * r; v = op === '+' ? v + r : v - r; } return v; };
  const term = () => { let v = pow(); while (s[i] === '*' || s[i] === '/') { const op = s[i++]; const r = pow(); v = op === '*' ? v * r : v / r; } return v; };
  const pow = () => { const v = unary(); if (s[i] === '^') { i++; return v ** pow(); } return v; };
  const unary = () => { if (s[i] === '-') { i++; return -unary(); } if (s[i] === '+') { i++; return unary(); } return atom(); };
  const atom = () => {
    let v;
    if (s[i] === '(') { i++; v = sum(); if (s[i++] !== ')') bad(); }
    else if (s[i] === '√') { i++; v = Math.sqrt(atom()); }
    else { const m = /^(\d+\.?\d*|\.\d+)/.exec(s.slice(i)); if (!m) bad(); i += m[0].length; v = +m[0]; }
    if (s[i] === '%') { i++; v /= 100; }
    return v;
  };
  if (!s) bad();
  const v = sum(); if (i !== s.length) bad();
  if (!Number.isFinite(v)) fail('Tanımsız (sıfıra bölme?)');
  return Math.round(v * 1e12) / 1e12;
}
T({ id: 'hesap', cat: 'ek', t: 'Hesap Makinesi', d: 'Parantez, yüzde, üs, karekök',
  ui(root) {
    const d = h('input', { type: 'text', class: 'calc', inputmode: 'none', 'aria-label': 'İfade' }), r = h('p', { class: 'big', 'aria-live': 'polite' }, ' ');
    const eq = () => { try { r.textContent = '= ' + calc(d.value).toLocaleString(LOCALE, { maximumFractionDigits: 10 }); } catch (e) { r.textContent = e.message; } };
    d.addEventListener('keydown', e => e.key === 'Enter' && eq());
    const keys = ['C', '(', ')', '⌫', '√', '^', '%', '÷', '7', '8', '9', '×', '4', '5', '6', '−', '1', '2', '3', '+', '0', ',', '='];
    root.append(d, r, h('div', { class: 'keys' }, keys.map(k => h('button', { class: k === '=' ? 'go wide' : /\d|,/.test(k) ? 'sec' : 'tonal', onclick: () => { if (k === 'C') { d.value = ''; r.textContent = ' '; } else if (k === '⌫') d.value = d.value.slice(0, -1); else if (k === '=') eq(); else d.value += k; } }, k))));
  } });

const UNITS = {
  'Uzunluk': { mm: 0.001, cm: 0.01, m: 1, km: 1000, inç: 0.0254, fit: 0.3048, yard: 0.9144, mil: 1609.344, 'deniz mili': 1852 },
  'Ağırlık': { mg: 1e-6, g: 0.001, kg: 1, ton: 1000, ons: 0.028349523125, libre: 0.45359237 },
  'Alan': { 'cm²': 1e-4, 'm²': 1, 'dönüm (1000 m²)': 1000, hektar: 10000, 'km²': 1e6, 'acre': 4046.8564224 },
  'Hacim': { ml: 0.001, litre: 1, 'm³': 1000, 'ABD galonu': 3.785411784, 'su bardağı (200 ml)': 0.2 },
  'Hız': { 'm/sn': 1, 'km/sa': 1 / 3.6, 'mil/sa': 0.44704, knot: 0.514444 },
  'Veri': { bayt: 1, KB: 1024, MB: 1048576, GB: 1073741824, TB: 1099511627776 },
  'Zaman': { saniye: 1, dakika: 60, saat: 3600, gün: 86400, hafta: 604800 },
  'Basınç': { Pa: 1, kPa: 1000, bar: 100000, atm: 101325, psi: 6894.757293 },
  'Enerji': { J: 1, kJ: 1000, cal: 4.184, kcal: 4184, kWh: 3600000 },
  'Sıcaklık': { '°C': 0, '°F': 0, K: 0 }
};
T({ id: 'birim', cat: 'ek', t: 'Birim Dönüştürücü', d: 'Uzunluk, ağırlık, alan, hacim, sıcaklık ve dahası',
  ui(root) {
    const cat = h('select', { 'aria-label': 'Tür' }, Object.keys(UNITS).map(k => h('option', { value: k }, k))), a = h('select', { 'aria-label': 'Kaynak birim' }), b = h('select', { 'aria-label': 'Hedef birim' });
    const v = h('input', { type: 'number', value: 1, 'aria-label': 'Değer' }), r = h('p', { class: 'big', 'aria-live': 'polite' });
    const go = () => {
      const x = parseFloat(v.value); if (isNaN(x)) return r.textContent = '';
      let y;
      if (cat.value === 'Sıcaklık') { const c = a.value === '°C' ? x : a.value === '°F' ? (x - 32) * 5 / 9 : x - 273.15; y = b.value === '°C' ? c : b.value === '°F' ? c * 9 / 5 + 32 : c + 273.15; }
      else y = x * UNITS[cat.value][a.value] / UNITS[cat.value][b.value];
      r.textContent = y.toLocaleString(LOCALE, { maximumSignificantDigits: 10 }) + ' ' + L(b.value);
    };
    const fill = () => { for (const s of [a, b]) { s.textContent = ''; Object.keys(UNITS[cat.value]).forEach(k => s.append(h('option', { value: k }, k))); } if (cat.value === 'Uzunluk') { a.value = 'm'; b.value = 'cm'; } else b.selectedIndex = 1; go(); };
    cat.addEventListener('change', fill); [a, b, v].forEach(e => e.addEventListener('input', go));
    root.append(h('label', {}, 'Tür', cat), h('label', {}, 'Değer', v), h('label', {}, 'Şu birimden', a), h('label', {}, 'Şu birime', b), r); fill();
  } });

const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
T({ id: 'tarih', cat: 'ek', t: 'Tarih ve Yaş Hesaplama', d: 'İki tarih arası fark veya tarihe gün ekleme',
  fields: [['a', 'Başlangıç tarihi', 'date', today()], ['b', 'Bitiş tarihi', 'date', today()], ['n', 'veya başlangıca eklenecek gün', 'number', 0]], go: 'Hesapla',
  run(c) {
    if (!c.o.a) fail('Başlangıç tarihi seçin');
    const A = new Date(c.o.a + 'T12:00'), long = { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' };
    if (c.o.n) { const d = new Date(A); d.setDate(d.getDate() + c.o.n); return { text: d.toLocaleDateString(LOCALE, long) }; }
    if (!c.o.b) fail('Bitiş tarihi seçin');
    let x = A, y = new Date(c.o.b + 'T12:00'); if (x > y) [x, y] = [y, x];
    const days = Math.round((y - x) / 864e5);
    const addM = (n) => { const d = new Date(x); d.setDate(1); d.setMonth(d.getMonth() + n); d.setDate(Math.min(x.getDate(), new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); return d; };
    let m = (y.getFullYear() - x.getFullYear()) * 12 + y.getMonth() - x.getMonth(); if (addM(m) > y) m--;
    let work = 0; for (let d = new Date(x); d < y; d.setDate(d.getDate() + 1)) if (d.getDay() % 6) work++;
    return { labels: true, text: [days + ' gün', Math.floor(m / 12) + ' yıl ' + (m % 12) + ' ay ' + Math.round((y - addM(m)) / 864e5) + ' gün', Math.floor(days / 7) + ' hafta ' + (days % 7) + ' gün', 'Hafta içi: ' + work + ' gün (resmî tatiller düşülmedi)'].join('\n') };
  } });

function randInt(n) { const a = new Uint32Array(1), lim = 4294967296 - (4294967296 % n); do crypto.getRandomValues(a); while (a[0] >= lim); return a[0] % n; }
T({ id: 'parola', cat: 'ek', t: 'Şifre Üretici', d: 'Güçlü, rastgele parolalar', go: 'Üret',
  fields: [['n', 'Uzunluk (karakter)', 'range', 16, { min: 8, max: 64 }], ['up', 'Büyük harf', 'checkbox', true], ['num', 'Rakam', 'checkbox', true], ['sym', 'Simge', 'checkbox', true], ['amb', 'Karışan karakterleri çıkar (0 O l 1 I)', 'checkbox', true]],
  run(c) {
    let sets = ['abcdefghijklmnopqrstuvwxyz', c.o.up && 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', c.o.num && '0123456789', c.o.sym && '!@#$%^&*()-_=+[]{};:,.?'].filter(Boolean);
    if (c.o.amb) sets = sets.map(s => s.replace(/[0Ol1I]/g, ''));
    const all = sets.join('');
    const one = () => { const p = sets.map(s => s[randInt(s.length)]); while (p.length < c.o.n) p.push(all[randInt(all.length)]); for (let i = p.length - 1; i > 0; i--) { const j = randInt(i + 1); [p[i], p[j]] = [p[j], p[i]]; } return p.join(''); };
    return { text: Array.from({ length: 5 }, one).join('\n'), note: 'Yaklaşık ' + Math.round(c.o.n * Math.log2(all.length)) + ' bit güç' };
  } });

T({ id: 'renk', takes: { accept: 'image/*' }, cat: 'ek', t: 'Renk Kodu Seçici', d: 'HEX, RGB, HSL; görselden renk alma',
  ui(root) {
    const info = h('div'), pick = colorPicker('#2f6fed');
    const show = (v) => {
      const [r, g, b] = [1, 3, 5].map(i => parseInt(v.slice(i, i + 2), 16)), mx = Math.max(r, g, b) / 255, mn = Math.min(r, g, b) / 255, l = (mx + mn) / 2, d = mx - mn;
      const s = d ? d / (1 - Math.abs(2 * l - 1)) : 0, hu = !d ? 0 : mx === r / 255 ? ((g - b) / 255 / d + 6) % 6 : mx === g / 255 ? (b - r) / 255 / d + 2 : (r - g) / 255 / d + 4;
      info.textContent = ''; info.append(outputView({ text: [v.toUpperCase(), `rgb(${r}, ${g}, ${b})`, `hsl(${Math.round(hu * 60)}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%)`].join('\n') }));
    };
    pick.input.addEventListener('input', () => { const m = /^#?([0-9a-f]{6})$/i.exec(pick.input.value.trim()); if (m) show('#' + m[1].toLowerCase()); });
    const area = h('div');
    const file = filePicker({ accept: 'image/*' }, async (fl) => {
      area.textContent = ''; if (!fl[0]) return;
      try {
        const b = await createImageBitmap(fl[0]), k = Math.min(1, 800 / b.width), c = h('canvas', { class: 'full' }); c.width = b.width * k; c.height = b.height * k;
        const g = c.getContext('2d'); g.drawImage(b, 0, 0, c.width, c.height); b.close();
        c.addEventListener('click', e => { const r = c.getBoundingClientRect(), p = g.getImageData((e.clientX - r.left) * c.width / r.width, (e.clientY - r.top) * c.height / r.height, 1, 1).data; pick.set('#' + [p[0], p[1], p[2]].map(x => x.toString(16).padStart(2, '0')).join('')); });
        area.append(h('p', { class: 'desc' }, 'Rengini almak için görsele dokunun.'), c);
      } catch (e) { toast(friendly(e)); }
    });
    root.append(pick.el, info, file.el, area); show('#2f6fed');
  } });

T({ id: 'dosya-boyutu', cat: 'ek', t: 'Dosya Boyutu Hesaplama', d: 'Seçilen dosyaların toplam boyutu', files: { multi: true }, go: 'Hesapla',
  run: (c) => { const t = c.files.reduce((s, f) => s + f.size, 0); return { labels: true, text: c.files.map(f => f.name + ': ' + fmtSize(f.size)).join('\n') + '\n\nToplam: ' + fmtSize(t) + ' (' + t.toLocaleString(LOCALE) + ' bayt)' }; } });

T({ id: 'notlar', cat: 'ek', t: 'Not Defteri', d: 'Cihazda saklanan basit notlar',
  ui(root) {
    let notes = store.get('notes', []), cur = null;
    const list = h('ul', { class: 'tools' }), edit = h('div');
    const persist = () => store.set('notes', notes);
    const draw = () => {
      list.textContent = '';
      notes.forEach(n => list.append(h('li', {}, h('a', { href: '#/a/notlar', onclick: (e) => { e.preventDefault(); open(n); } }, h('span', {}, h('b', {}, n.text.split('\n')[0].slice(0, 60) || 'Boş not'), h('small', {}, new Date(n.at).toLocaleString(LOCALE)))))));
    };
    const open = (n) => {
      cur = n; edit.textContent = '';
      const ta = h('textarea', { rows: 12, 'aria-label': 'Not' }); ta.value = n.text;
      ta.addEventListener('input', () => { n.text = ta.value; n.at = Date.now(); persist(); draw(); });
      edit.append(ta, h('div', { class: 'row' },
        h('button', { onclick: () => saveFile(out(baseName((n.text.split('\n')[0] || 'not') + '.txt') + '.txt', n.text, 'text/plain')) }, 'TXT kaydet'),
        h('button', { class: 'sec', onclick: () => { if (!confirm(L('Not silinsin mi?'))) return; notes = notes.filter(x => x !== n); persist(); edit.textContent = ''; draw(); } }, 'Sil')));
    };
    root.append(h('button', { class: 'go', onclick: () => { const n = { text: '', at: Date.now() }; notes.unshift(n); persist(); draw(); open(n); } }, '+ Yeni not'), edit, list); draw();
  } });
