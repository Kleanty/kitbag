'use strict';
/* Alet Çantası çekirdeği: araç kaydı, arayüz, çıktı yönetimi. GPL-3.0-or-later */
const CATS = [
  ['pdf','PDF','📄'],['gorsel','Görsel','🖼️'],['tarama','Tarama ve OCR','📷'],['tasarim','Tasarım','🎨'],
  ['video','Video','🎬'],['ses','Ses','🎧'],['donustur','Dönüştürücü','🔁'],['metin','Metin ve Kod','🔤'],
  ['qr','QR ve Barkod','🔳'],['ek','Ek Araçlar','🧰']
];
const TOOLS = [];
const T = (o) => TOOLS.push(o);

const $ = (s, r = document) => r.querySelector(s);
function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v === true) e.setAttribute(k, '');
    else if (v !== false && v != null) e.setAttribute(k, v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : String(c));
  return e;
}
const store = {
  get(k, d) { try { const v = localStorage.getItem('ac.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('ac.' + k, JSON.stringify(v)); } catch {} }
};
const idb = {
  db: null,
  open() {
    return this.db || (this.db = new Promise((ok, no) => {
      const r = indexedDB.open('aletcantasi', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
    }));
  },
  async tx(mode, fn) {
    const db = await this.open();
    return new Promise((ok, no) => {
      const t = db.transaction('kv', mode); const rq = fn(t.objectStore('kv'));
      t.oncomplete = () => ok(rq.result); t.onerror = () => no(t.error);
    });
  },
  get(k) { return this.tx('readonly', s => s.get(k)); },
  set(k, v) { return this.tx('readwrite', s => s.put(v, k)); },
  del(k) { return this.tx('readwrite', s => s.delete(k)); }
};

const scripts = {};
function lib(...paths) {
  return paths.reduce((p, src) => p.then(() => scripts[src] || (scripts[src] = new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = 'vendor/' + src; s.onload = ok;
    s.onerror = () => { delete scripts[src]; no(new Error('Kütüphane yüklenemedi: ' + src)); };
    document.head.append(s);
  }))), Promise.resolve());
}
const abs = (p) => new URL(p, location.href).href;

const fmtSize = (n) => n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : (n / 1048576).toFixed(2) + ' MB';
const baseName = (n) => (n || 'dosya').replace(/\.[^.]*$/, '').replace(/[\\/:*?"<>|]+/g, '_').slice(0, 80) || 'dosya';
const extOf = (n) => (/\.([^.]+)$/.exec(n || '') || [, ''])[1].toLowerCase();
const out = (name, data, type) => ({ name, blob: data instanceof Blob ? data : new Blob([data], { type: type || 'application/octet-stream' }) });
const cap = (s) => { s = String(s); return /^(mp3|wav|ogg|m4a|mp4|webm|json|xml|yaml|csv)$/.test(s) ? s.toUpperCase() : s.charAt(0).toLocaleUpperCase('tr') + s.slice(1); };
const tick = () => new Promise(r => setTimeout(r, 0));
function fail(msg) { throw new Error(msg); }

function toast(msg) {
  const t = h('div', { class: 'toast', role: 'status' }, msg);
  document.body.append(t); setTimeout(() => t.remove(), 3500);
}

/* ---------- Kaydet / paylaş ---------- */
let saving = false;
async function saveFile(file, share) {
  if (window.Android) {
    if (saving) return toast('Önceki kayıt sürüyor…');
    saving = true;
    try {
    const buf = file.blob;
    window.Android.saveBegin(file.name, buf.type || 'application/octet-stream');
    const step = 384 * 1024; // 3'ün katı: base64 parçaları bağımsız çözülür
    for (let i = 0; i < buf.size; i += step) {
      const url = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(buf.slice(i, i + step)); });
      if (!window.Android.saveChunk(url.slice(url.indexOf(',') + 1))) fail('Dosya yazılamadı. Cihazda yer olmayabilir.');
    }
    window.Android.saveEnd(!!share);
    } catch (e) { toast(friendly(e)); } finally { saving = false; }
    return;
  }
  if (share) {
    const f = new File([file.blob], file.name, { type: file.blob.type });
    if (navigator.canShare && navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f] }); } catch {} return; }
    toast('Bu tarayıcı dosya paylaşımını desteklemiyor; indiriliyor.');
  }
  const a = h('a', { href: URL.createObjectURL(file.blob), download: file.name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
let urls = [];
const objUrl = (b) => { const u = URL.createObjectURL(b); urls.push(u); return u; };
function freeUrls() { urls.forEach(URL.revokeObjectURL); urls = []; }

function outputView(res) {
  const box = h('div', { class: 'results' });
  if (res.note) box.append(h('p', { class: 'note' }, res.note));
  if (res.html) box.append(res.html);
  if (res.text != null) {
    const ta = h('textarea', { rows: Math.min(12, Math.max(3, String(res.text).split('\n').length + 1)), readonly: true, 'aria-label': 'Sonuç' }); ta.value = res.text;
    box.append(ta, h('div', { class: 'row' },
      h('button', { onclick: () => copyText(res.text) }, 'Kopyala'),
      h('button', { class: 'sec', onclick: () => saveFile(out(res.textName || 'sonuc.txt', res.text, 'text/plain')) }, 'Dosya olarak kaydet')));
  }
  const files = res.files || [];
  if (files.length > 1) box.append(h('button', { onclick: async () => {
    await lib('fflate.js'); const z = {};
    for (const f of files) z[f.name] = new Uint8Array(await f.blob.arrayBuffer());
    saveFile(out('sonuclar.zip', fflate.zipSync(z, { level: 0 }), 'application/zip'));
  } }, 'Tümünü ZIP olarak kaydet (' + files.length + ')'));
  files.slice(0, 40).forEach(f => {
    const ty = f.blob.type, card = h('div', { class: 'file' });
    if (ty.startsWith('image/')) card.append(h('img', { src: objUrl(f.blob), alt: f.name }));
    if (ty.startsWith('audio/')) card.append(h('audio', { src: objUrl(f.blob), controls: true }));
    if (ty.startsWith('video/')) card.append(h('video', { src: objUrl(f.blob), controls: true, playsinline: true }));
    card.append(h('div', { class: 'fname' }, f.name, h('small', {}, ' · ' + fmtSize(f.blob.size))),
      h('div', { class: 'row' },
        h('button', { onclick: () => saveFile(f) }, 'Kaydet'),
        h('button', { class: 'sec', onclick: () => saveFile(f, true) }, 'Paylaş')));
    box.append(card);
  });
  if (files.length > 40) box.append(h('p', { class: 'note' }, 'Kalan dosyalar ZIP içinde.'));
  return box;
}
async function copyText(t) {
  try { await navigator.clipboard.writeText(t); toast('Kopyalandı'); }
  catch {
    const ta = h('textarea'); ta.value = t; document.body.append(ta); ta.select();
    document.execCommand('copy'); ta.remove(); toast('Kopyalandı');
  }
}

/* ---------- Renk seçici (Android WebView <input type=color> açmadığı için) ---------- */
const SWATCHES = ['#000000', '#ffffff', '#888888', '#d7263d', '#ff7a45', '#ffd166', '#2e9e5b', '#14b8a6', '#2f6fed', '#1f2a5a', '#7c4dff', '#e0468c'];
function hslHex(hu, s, l) {
  const f = (n) => { const k = (n + hu / 30) % 12, a = s * Math.min(l, 1 - l); return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); };
  return '#' + f(0) + f(8) + f(4);
}
function colorPicker(value, key) {
  const input = h('input', { type: 'text', class: 'hex', maxlength: 7, 'aria-label': 'HEX renk kodu', spellcheck: 'false' });
  if (key) input.dataset.key = key;
  const chip = h('span', { class: 'chip', 'aria-hidden': 'true' }), sliders = h('div', { hidden: true });
  const paint = () => { if (/^#[0-9a-f]{6}$/i.test(input.value)) chip.style.background = input.value; };
  const set = (v) => { input.value = v; input.dispatchEvent(new Event('input', { bubbles: true })); };
  input.value = value; paint(); input.addEventListener('input', paint);
  const range = (label, max, val) => h('input', { type: 'range', min: 0, max, value: val, 'aria-label': label });
  const hu = range('Renk tonu', 359, 210), sa = range('Doygunluk', 100, 80), li = range('Açıklık', 100, 50);
  hu.classList.add('hue');
  [hu, sa, li].forEach(r => r.addEventListener('input', (e) => { e.stopPropagation(); set(hslHex(+hu.value, sa.value / 100, li.value / 100)); }));
  sliders.append(h('small', {}, 'Ton'), hu, h('small', {}, 'Doygunluk'), sa, h('small', {}, 'Açıklık'), li);
  const el = h('div', { class: 'color' },
    h('div', { class: 'swatches' }, SWATCHES.map(c => h('button', { type: 'button', class: 'sw', style: 'background:' + c, 'aria-label': 'Renk ' + c, onclick: () => set(c) }))),
    h('div', { class: 'hexrow' }, chip, input, h('button', { type: 'button', class: 'sec', onclick: () => sliders.hidden = !sliders.hidden }, 'Karıştır')), sliders);
  return { el, input, set };
}

/* ---------- Form alanları ---------- */
function field(f) {
  const [key, label, type = 'text', def = '', extra] = f;
  if (type === 'color') return h('div', { class: 'field' }, h('span', {}, label), colorPicker(def, key).el);
  let input;
  if (type === 'select') {
    input = h('select', {}, extra.map(o => { const [v, l] = Array.isArray(o) ? o : [o, o]; return h('option', { value: v }, cap(l)); }));
    if (def !== '') input.value = def;
  } else if (type === 'textarea') { input = h('textarea', { rows: 6, placeholder: extra || '' }); input.value = def; }
  else if (type === 'checkbox') { input = h('input', { type: 'checkbox', checked: !!def }); }
  else { input = h('input', Object.assign({ type }, type === 'range' || type === 'number' ? extra || {} : { placeholder: extra || '' })); input.value = def; }
  input.dataset.key = key;
  if (type === 'checkbox') return h('label', { class: 'check' }, input, ' ' + label);
  if (type === 'range') {
    const v = h('b', {}, String(def)); input.addEventListener('input', () => v.textContent = input.value);
    return h('label', {}, label + ': ', v, input);
  }
  return h('label', {}, label, input);
}
function readFields(root) {
  const o = {};
  root.querySelectorAll('[data-key]').forEach(i => o[i.dataset.key] = i.type === 'checkbox' ? i.checked : (i.type === 'number' || i.type === 'range') ? Number(i.value) : i.value);
  return o;
}

/* ---------- Dosya seçici ---------- */
function filePicker(spec, onChange) {
  let files = [];
  const list = h('ol', { class: 'filelist' });
  const input = h('input', { type: 'file', accept: spec.accept || '', multiple: !!spec.multi, 'aria-label': 'Dosya seç' });
  const zone = h('label', { class: 'drop' }, h('span', {}, spec.multi ? '＋ Dosyaları seç veya buraya bırak' : '＋ Dosya seç veya buraya bırak'), input);
  const draw = () => {
    list.textContent = '';
    files.forEach((f, i) => list.append(h('li', {},
      h('span', {}, f.name + ' · ' + fmtSize(f.size)),
      spec.multi && h('button', { type: 'button', class: 'sec mini', 'aria-label': 'Yukarı', onclick: () => { if (i) { [files[i - 1], files[i]] = [files[i], files[i - 1]]; draw(); } } }, '↑'),
      h('button', { type: 'button', class: 'sec mini', 'aria-label': 'Kaldır', onclick: () => { files.splice(i, 1); draw(); } }, '✕'))));
    onChange && onChange(files);
  };
  const add = (l) => { files = spec.multi ? files.concat([...l]) : [...l].slice(0, 1); draw(); };
  input.addEventListener('change', () => { add(input.files); input.value = ''; });
  zone.addEventListener('dragover', e => { e.preventDefault(); zone.classList.add('over'); });
  zone.addEventListener('dragleave', () => zone.classList.remove('over'));
  zone.addEventListener('drop', e => { e.preventDefault(); zone.classList.remove('over'); add(e.dataTransfer.files); });
  return { el: h('div', {}, zone, list), get files() { return files; } };
}

/* ---------- Standart araç sayfası ---------- */
let cleanup = [];
const onLeave = (fn) => cleanup.push(fn);
function standardTool(tool, root) {
  const form = h('div', { class: 'form' }), result = h('div', { 'aria-live': 'polite' });
  let extra = null;
  const picker = tool.files && filePicker(tool.files, (fl) => { extra && extra.update(fl); });
  if (picker) root.append(picker.el);
  (tool.fields || []).forEach(f => form.append(field(f)));
  root.append(form);
  if (tool.extra) { extra = tool.extra(); root.append(extra.el); }
  const bar = h('progress', { max: 1, value: 0 }), status = h('span', {});
  let job = null;
  const cancel = h('button', { class: 'sec', onclick: () => { if (job) { job.cancelled = true; job.aborters.forEach(a => a()); status.textContent = 'İptal ediliyor…'; } } }, 'İptal');
  const prog = h('div', { class: 'prog', hidden: true }, bar, status, cancel);
  const go = h('button', { class: 'go', onclick: async () => {
    const files = picker ? picker.files : [];
    if (picker && files.length < (tool.files.min || 1)) return toast((tool.files.min || 1) > 1 ? 'En az ' + tool.files.min + ' dosya seçin' : 'Önce dosya seçin');
    result.textContent = ''; freeUrls(); go.disabled = true; prog.hidden = false; bar.removeAttribute('value'); status.textContent = 'Çalışıyor…';
    const me = job = { cancelled: false, aborters: [] };
    const ctx = {
      files, file: files[0], o: readFields(form), extra,
      progress(p, msg) { if (p == null) bar.removeAttribute('value'); else bar.value = p; if (msg) status.textContent = msg; },
      check() { if (me.cancelled) fail('İptal edildi'); },
      onAbort(fn) { me.aborters.push(fn); }
    };
    try {
      await tick();
      const res = await tool.run(ctx); ctx.check();
      result.append(outputView(res));
      addHistory(tool, res);
    } catch (e) {
      console.error(e);
      result.append(h('p', { class: 'error', role: 'alert' }, me.cancelled ? 'İşlem iptal edildi.' : 'Hata: ' + friendly(e)));
    } finally { go.disabled = false; prog.hidden = true; }
  } }, tool.go || 'Başlat');
  root.append(go, prog, result);
  onLeave(() => { if (job) { job.cancelled = true; job.aborters.forEach(a => a()); } });
}
function friendly(e) {
  const m = String((e && e.message) || e);
  if (/password|encrypted/i.test(m)) return 'PDF şifreli veya parola yanlış. Önce “PDF Şifre Kaldır” aracını kullanın.';
  if (/Invalid PDF|No PDF header|Failed to parse PDF/i.test(m)) return 'Bu dosya geçerli bir PDF değil veya bozuk.';
  if (/could not be decoded|source image/i.test(m)) return 'Görsel okunamadı; dosya bozuk veya desteklenmiyor.';
  if (/memory|allocation/i.test(m)) return 'Bellek yetmedi. Daha küçük bir dosya deneyin.';
  return m;
}
function addHistory(tool, res) {
  const hist = store.get('history', []);
  hist.unshift({ id: tool.id, at: Date.now(), names: (res.files || []).slice(0, 3).map(f => f.name) });
  store.set('history', hist.slice(0, 100));
}

/* ---------- Sayfalar ---------- */
const tr = (s) => s.toLocaleLowerCase('tr').replace(/ı/g, 'i').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
function toolItem(t) {
  const fav = store.get('fav', []).includes(t.id);
  return h('li', {},
    h('a', { href: '#/a/' + t.id }, h('span', { class: 'ico c-' + t.cat }, icon(t.id)), h('span', {}, h('b', {}, t.t), h('small', {}, t.d))),
    h('button', { class: 'star' + (fav ? ' on' : ''), 'aria-label': 'Favori', 'aria-pressed': String(fav), onclick: (e) => {
      let f = store.get('fav', []); f = f.includes(t.id) ? f.filter(x => x !== t.id) : f.concat(t.id); store.set('fav', f);
      const on = f.includes(t.id); e.target.classList.toggle('on', on); e.target.textContent = on ? '★' : '☆'; e.target.setAttribute('aria-pressed', String(on));
    } }, fav ? '★' : '☆'));
}
const toolList = (l) => h('ul', { class: 'tools' }, l.map(toolItem));
const byId = (ids) => ids.map(i => TOOLS.find(t => t.id === i)).filter(Boolean);
const catChips = () => h('nav', { class: 'cats' }, CATS.map(([id, n]) => h('a', { href: '#/k/' + id }, h('span', { class: 'ico c-' + id }, icon('c-' + id)), h('b', {}, n), h('small', {}, TOOLS.filter(t => t.cat === id).length + ' araç'))));

function pageHome(root) {
  const q = h('input', { type: 'search', placeholder: TOOLS.length + ' araç içinde ara…', 'aria-label': 'Araç ara', class: 'search' });
  const body = h('div');
  const draw = () => {
    body.textContent = '';
    const s = tr(q.value.trim());
    if (s) {
      const m = TOOLS.filter(t => tr(t.t + ' ' + t.d + ' ' + t.id).includes(s));
      body.append(m.length ? toolList(m) : h('p', {}, 'Araç bulunamadı.'));
      return;
    }
    const recent = byId([...new Set(store.get('history', []).map(x => x.id))].slice(0, 5));
    const fav = byId(store.get('fav', []));
    body.append(h('h2', {}, 'Kategoriler'), catChips());
    if (fav.length) body.append(h('h2', {}, 'Favoriler'), toolList(fav));
    if (recent.length) body.append(h('h2', {}, 'Son kullanılan'), toolList(recent));
    body.append(h('h2', {}, 'Sık kullanılan'), toolList(byId(['tara', 'pdf-birlestir', 'gorsel-pdf', 'pdf-sikistir', 'gorsel-sikistir', 'ocr', 'qr-oku', 'video-sikistir'])));
  };
  q.addEventListener('input', draw); root.append(h('section', { class: 'hero' }, h('h1', {}, 'Tüm araçlar tek çantada'), h('p', {}, icon('shield'), ' Ücretsiz. Reklamsız. Dosyalarınız cihazınızdan çıkmaz.'), q), body); draw();
}
function pageSettings(root) {
  const sel = h('select', {}, [['auto', 'Sistem'], ['light', 'Açık'], ['dark', 'Koyu']].map(([v, l]) => h('option', { value: v }, l)));
  sel.value = store.get('theme', 'auto');
  sel.addEventListener('change', () => { store.set('theme', sel.value); applyTheme(); });
  root.append(h('h2', {}, 'Ayarlar'), h('label', {}, 'Tema', sel),
    h('button', { class: 'sec', onclick: () => { store.set('history', []); toast('Geçmiş silindi'); } }, 'Geçmişi temizle'),
    h('h3', {}, 'Gizlilik'), h('p', {}, 'Dosyalarınız cihazınızda işlenir, hiçbir sunucuya gönderilmez. Hesap, reklam ve filigran yoktur. Android uygulamasının internet izni bile yoktur.'),
    h('h3', {}, 'Lisans'), h('p', {}, 'Alet Çantası GPL-3.0 lisanslıdır. Açık kaynak bileşenler: pdf-lib, pdf.js, Tesseract, FFmpeg, ZXing, JsBarcode, ExcelJS, Mammoth ve diğerleri.'));
}
function applyTheme() {
  const t = store.get('theme', 'auto');
  if (t === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = t;
}
function route() {
  cleanup.forEach(f => { try { f(); } catch {} }); cleanup = []; freeUrls();
  const main = $('#main'); main.textContent = '';
  const [, page = '', arg = ''] = location.hash.split('/');
  document.querySelectorAll('#tabs a').forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#/' + (page === 'k' ? 'kategoriler' : page === 'a' ? '' : page)));
  if (page === 'a') {
    const t = TOOLS.find(x => x.id === arg);
    if (!t) return pageHome(main);
    main.append(h('div', { class: 'toolhead' }, h('button', { class: 'sec mini', 'aria-label': 'Geri', onclick: () => history.length > 1 ? history.back() : location.hash = '#/' }, icon('back')), h('span', { class: 'ico c-' + t.cat }, icon(t.id)), h('h2', {}, t.t)), h('p', { class: 'desc' }, t.d));
    if (t.ui) t.ui(main); else standardTool(t, main);
  } else if (page === 'k') {
    const c = CATS.find(x => x[0] === arg) || CATS[0];
    main.append(h('h2', {}, c[1]), toolList(TOOLS.filter(t => t.cat === c[0])));
  } else if (page === 'kategoriler') main.append(h('h2', {}, 'Kategoriler'), catChips());
  else if (page === 'favoriler') {
    const f = byId(store.get('fav', []));
    main.append(h('h2', {}, 'Favoriler'), f.length ? toolList(f) : h('p', {}, 'Bir aracın yanındaki ☆ işaretine dokunarak favorilere ekleyin.'));
  } else if (page === 'gecmis') {
    const hist = store.get('history', []);
    main.append(h('h2', {}, 'Geçmiş'), hist.length ? h('ul', { class: 'tools' }, hist.map(x => { const t = TOOLS.find(y => y.id === x.id); return t && h('li', {}, h('a', { href: '#/a/' + t.id }, h('span', {}, h('b', {}, t.t), h('small', {}, new Date(x.at).toLocaleString('tr-TR') + (x.names.length ? ' · ' + x.names.join(', ') : ''))))); })) : h('p', {}, 'Henüz işlem yok.'));
  } else if (page === 'ayarlar') pageSettings(main);
  else pageHome(main);
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', route);
window.addEventListener('DOMContentLoaded', () => {
  applyTheme();
  $('header a').prepend(icon('logo'));
  document.querySelectorAll('#tabs a span').forEach(s => s.append(icon(s.dataset.i)));
  route();
  if ('serviceWorker' in navigator && !window.Android && location.protocol === 'https:' && location.hostname !== 'appassets.androidplatform.net') navigator.serviceWorker.register('sw.js').catch(() => {});
});
