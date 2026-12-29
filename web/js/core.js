'use strict';
/* Kitbag çekirdeği: araç kaydı, arayüz, çıktı yönetimi. GPL-3.0-or-later */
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

/* ---------- Dosya aktarımı: “Dosyayla başla”, “Devam et”, Android paylaşımı ---------- */
let basket = [];   // kullanıcının elindeki dosyalar
let handoff = null; // bir sonraki araç sayfasına verilecek dosyalar
let running = 0;    // süren işlem sayısı
const MIME = { pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', bmp: 'image/bmp', heic: 'image/heic', mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', mkv: 'video/x-matroska', mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', m4a: 'audio/mp4', txt: 'text/plain', csv: 'text/csv', md: 'text/markdown', zip: 'application/zip', gz: 'application/gzip' };
const toFile = (name, blob) => new File([blob], name, { type: blob.type && blob.type !== 'application/octet-stream' ? blob.type : MIME[extOf(name)] || blob.type });
function matches(accept, f) {
  if (!accept || accept === '*') return true;
  const type = f.type || MIME[extOf(f.name)] || '';
  return accept.split(',').some(a => { a = a.trim(); return a[0] === '.' ? '.' + extOf(f.name) === a : a.endsWith('/*') ? type.startsWith(a.slice(0, -1)) : type === a; });
}
/** Sayfa kurulurken, uygun aktarılmış dosyaları bir kez alır. */
function takeHandoff(accept, multi) {
  if (!handoff) return null;
  const m = handoff.filter(f => matches(accept, f));
  if (!m.length) return null;
  handoff = null;
  return multi ? m : m.slice(0, 1);
}
const inputOf = (t) => t.files ? { accept: t.files.accept || '', multi: !!t.files.multi, min: t.files.min || 1 } : t.takes ? { min: 1, ...t.takes } : null;
function toolsFor(files) {
  return TOOLS.filter(t => {
    const i = inputOf(t);
    return i && files.length >= i.min && (i.multi || files.length === 1) && files.every(f => matches(i.accept, f));
  });
}
function startWith(files) {
  basket = [...files];
  if (location.hash === '#/dosya') route(); else location.hash = '#/dosya';
}
async function receiveShared() {
  if (!window.Android || !window.Android.sharedList) return;
  const list = JSON.parse(window.Android.sharedList() || '[]');
  if (!list.length) return;
  try {
    const files = [];
    for (const s of list) {
      const r = await fetch('shared/' + s.id);
      if (!r.ok) fail('Paylaşılan dosya açılamadı');
      const b = await r.blob();
      files.push(new File([b], s.name, { type: s.type || MIME[extOf(s.name)] || '' }));
    }
    if (running) { basket = files; toast('Dosya alındı. İşlem bitince “Dosyayla başla” ekranından açın.'); }
    else startWith(files);
  } catch (e) { toast(friendly(e)); }
}
let wakeLock = null;
async function keepAwake(on) {
  if (window.Android) { if (window.Android.keepAwake) window.Android.keepAwake(on); return; }
  try {
    if (on && navigator.wakeLock) wakeLock = await navigator.wakeLock.request('screen');
    else if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; }
  } catch {}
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
    const ta = h('textarea', { rows: Math.min(12, Math.max(3, String(res.text).split('\n').length + 1)), readonly: true, 'aria-label': 'Sonuç' }); ta.value = res.labels ? L(res.text) : res.text; // etiketli sonuçlar çevrilir, kullanıcı metni çevrilmez
    const shown = ta.value;
    box.append(ta, h('div', { class: 'row' },
      h('button', { onclick: () => copyText(shown) }, 'Kopyala'),
      h('button', { class: 'sec', onclick: () => saveFile(out(res.textName || 'sonuc.txt', shown, 'text/plain')) }, 'Dosya olarak kaydet')));
  }
  const files = res.files || [];
  if (files.length > 1) box.append(h('button', { onclick: async () => {
    await lib('fflate.js'); const z = {};
    for (const f of files) z[f.name] = new Uint8Array(await f.blob.arrayBuffer());
    saveFile(out('sonuclar.zip', fflate.zipSync(z, { level: 0 }), 'application/zip'));
  } }, 'Tümünü ZIP olarak kaydet (' + files.length + ')'),
    h('button', { class: 'sec', onclick: () => startWith(files.map(f => toFile(f.name, f.blob))) }, 'Hepsiyle devam et'));
  files.slice(0, 40).forEach(f => {
    const ty = f.blob.type, card = h('div', { class: 'file' });
    if (ty.startsWith('image/')) card.append(h('img', { src: objUrl(f.blob), alt: f.name }));
    if (ty.startsWith('audio/')) card.append(h('audio', { src: objUrl(f.blob), controls: true }));
    if (ty.startsWith('video/')) card.append(h('video', { src: objUrl(f.blob), controls: true, playsinline: true }));
    card.append(h('div', { class: 'fname noi18n' }, f.name, h('small', {}, ' · ' + fmtSize(f.blob.size))),
      h('div', { class: 'row actions' },
        h('button', { onclick: () => saveFile(f) }, 'Kaydet'),
        h('button', { class: 'sec', onclick: () => saveFile(f, true) }, 'Paylaş'),
        h('button', { class: 'sec', onclick: () => startWith([toFile(f.name, f.blob)]) }, 'Devam et')));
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
  } else if (type === 'textarea') { input = h('textarea', { rows: 6, placeholder: extra || '' }); input.value = L(def); }
  else if (type === 'checkbox') { input = h('input', { type: 'checkbox', checked: !!def }); }
  else { input = h('input', Object.assign({ type }, type === 'range' || type === 'number' ? extra || {} : { placeholder: extra || '' })); input.value = type === 'text' ? L(def) : def; }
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
  const zone = h('label', { class: 'drop' }, h('span', { class: 'drop-ico' }, icon('upload')), h('b', {}, spec.multi ? 'Dosyaları seç' : 'Dosya seç'), h('small', {}, 'veya buraya bırak'), input);
  const draw = () => {
    list.textContent = '';
    files.forEach((f, i) => list.append(h('li', {},
      h('span', { class: 'name noi18n' }, f.name, h('small', {}, fmtSize(f.size))),
      spec.multi && files.length > 1 && h('button', { type: 'button', class: 'sec mini', 'aria-label': 'Yukarı', onclick: () => { if (i) { [files[i - 1], files[i]] = [files[i], files[i - 1]]; draw(); } } }, icon('up')),
      h('button', { type: 'button', class: 'sec mini', 'aria-label': 'Kaldır', onclick: () => { files.splice(i, 1); draw(); } }, icon('x')))));
    onChange && onChange(files);
  };
  const add = (l) => { files = spec.multi ? files.concat([...l]) : [...l].slice(0, 1); draw(); };
  input.addEventListener('change', () => { add(input.files); input.value = ''; });
  zone.addEventListener('dragover', e => { e.preventDefault(); zone.classList.add('over'); });
  zone.addEventListener('dragleave', () => zone.classList.remove('over'));
  zone.addEventListener('drop', e => { e.preventDefault(); zone.classList.remove('over'); add(e.dataTransfer.files); });
  const given = takeHandoff(spec.accept, spec.multi);
  if (given) queueMicrotask(() => add(given));
  return { el: h('div', {}, zone, list), add, get files() { return files; } };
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
  // Yalnızca dosya araçlarında: metin dönüştürücülerde seçim içeriğe bağlıdır, hatırlanmamalı
  const kept = () => !tool.files ? [] : [...form.querySelectorAll('select[data-key], input[type=range][data-key], input[type=checkbox][data-key]')];
  const saved = store.get('opt.' + tool.id, {});
  kept().forEach(i => {
    const v = saved[i.dataset.key];
    if (v === undefined) return;
    if (i.type === 'checkbox') i.checked = !!v;
    else if (i.tagName !== 'SELECT' || [...i.options].some(o => o.value === v)) { i.value = v; i.dispatchEvent(new Event('input')); }
  });
  if (tool.extra) { extra = tool.extra(); root.append(extra.el); }
  const bar = h('progress', { max: 1, value: 0 }), status = h('span', {});
  let job = null;
  const cancel = h('button', { class: 'sec', onclick: () => { if (job) { job.cancelled = true; job.aborters.forEach(a => a()); status.textContent = 'İptal ediliyor…'; } } }, 'İptal');
  const prog = h('div', { class: 'prog', hidden: true }, bar, status, cancel);
  const go = h('button', { class: 'go', onclick: async () => {
    const files = picker ? picker.files : [];
    if (picker && files.length < (tool.files.min || 1)) return toast((tool.files.min || 1) > 1 ? 'En az ' + tool.files.min + ' dosya seçin' : 'Önce dosya seçin');
    result.textContent = ''; freeUrls(); go.disabled = true; prog.hidden = false; bar.removeAttribute('value'); status.textContent = 'Çalışıyor…';
    store.set('opt.' + tool.id, Object.fromEntries(kept().map(i => [i.dataset.key, i.type === 'checkbox' ? i.checked : i.value])));
    running++; keepAwake(true);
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
    } finally {
      go.disabled = false; prog.hidden = true;
      if (!--running) keepAwake(false);
      if (result.isConnected && result.firstChild) result.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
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
const SYN = { resim: ['gorsel'], foto: ['gorsel'], fotograf: ['gorsel'], kucult: ['sikistir', 'boyutlandir'], buyut: ['boyutlandir'], sifre: ['parola', 'kilit', 'sifre'], kes: ['kirp', 'bol'], cevir: ['donustur', 'dondur'], muzik: ['ses'], karekod: ['qr'], tara: ['tara', 'ocr'], okut: ['oku'], ekle: ['birlestir', 'ekle'], sil: ['sil', 'metadata'], gizle: ['karart'], word: ['docx'], excel: ['xlsx', 'excel'], belge: ['belge', 'pdf'], yaziya: ['ocr', 'metin'] };
function search(q) {
  const words = tr(q).split(/\s+/).filter(Boolean);
  const hit = (s) => words.every(w => [w, ...(SYN[w] || [])].some(x => s.includes(x)));
  const all = TOOLS.filter(t => hit(tr([t.t, t.d, L(t.t), L(t.d), t.id].join(' '))));
  // adında geçenler önce
  return all.sort((a, b) => hit(tr(L(b.t))) - hit(tr(L(a.t))));
}
function toolItem(t, onPick) {
  const fav = store.get('fav', []).includes(t.id);
  return h('li', {},
    h('a', { href: '#/a/' + t.id, onclick: typeof onPick === 'function' ? onPick : null }, h('span', { class: 'ico c-' + t.cat }, icon(t.id)), h('span', {}, h('b', {}, t.t), h('small', {}, t.d))),
    h('button', { class: 'star' + (fav ? ' on' : ''), 'aria-label': 'Favori', 'aria-pressed': String(fav), onclick: (e) => {
      let f = store.get('fav', []); f = f.includes(t.id) ? f.filter(x => x !== t.id) : f.concat(t.id); store.set('fav', f);
      const on = f.includes(t.id), b = e.currentTarget; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on));
    } }, icon('star')));
}
const toolList = (l, onPick) => h('ul', { class: 'tools' }, l.map(t => toolItem(t, onPick)));
/** Birleştirilen araçların eski adresleri (favoriler, geçmiş, yer imleri çalışmaya devam eder) */
const MOVED = { 'pdf-bol': 'pdf-duzenle', 'pdf-sil': 'pdf-duzenle', 'pdf-sirala': 'pdf-duzenle', 'pdf-dondur': 'pdf-duzenle', 'pdf-yazi': 'pdf-imzala' };
const byId = (ids) => [...new Set(ids.map(i => MOVED[i] || i))].map(i => TOOLS.find(t => t.id === i)).filter(Boolean);
const catChips = () => h('nav', { class: 'cats' }, CATS.map(([id, n]) => h('a', { href: '#/k/' + id }, h('span', { class: 'ico c-' + id }, icon('c-' + id)), h('b', {}, n), h('small', {}, TOOLS.filter(t => t.cat === id).length + ' araç'))));

function pageHome(root) {
  const q = h('input', { type: 'search', placeholder: TOOLS.length + ' araç içinde ara…', 'aria-label': 'Araç ara', class: 'search' });
  const body = h('div');
  const draw = () => {
    body.textContent = '';
    const s = q.value.trim();
    if (s) {
      const m = search(s);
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
  const any = h('input', { type: 'file', multiple: true, 'aria-label': 'Dosyayla başla' });
  any.addEventListener('change', () => { if (any.files.length) startWith(any.files); });
  q.addEventListener('input', draw); root.append(h('section', { class: 'hero' }, h('h1', {}, 'Tüm araçlar tek çantada'), h('p', {}, icon('shield'), ' Ücretsiz. Reklamsız. Dosyalarınız cihazınızdan çıkmaz.'), q,
    h('label', { class: 'start' }, h('b', {}, icon('start'), ' Dosyayla başla'), h('small', {}, 'Dosyayı seçin, uygun araçları gösterelim'), any)), body); draw();
}
function pageFile(root) {
  const list = h('div');
  const pick = filePicker({ multi: true }, (files) => {
    basket = [...files]; list.textContent = '';
    if (!files.length) return;
    const found = toolsFor(files);
    const generic = (t) => ['', '*'].includes(inputOf(t).accept);
    const use = () => { handoff = [...basket]; };
    const often = ['pdf-sikistir', 'pdf-duzenle', 'pdf-birlestir', 'gorsel-sikistir', 'gorsel-pdf', 'tara', 'ocr', 'video-sikistir'];
    const rank = (t) => { const i = often.indexOf(t.id); return i < 0 ? often.length : i; };
    const main = found.filter(t => !generic(t)).sort((a, b) => rank(a) - rank(b)), other = found.filter(generic);
    if (main.length) list.append(h('h3', {}, 'Bu ' + (files.length > 1 ? 'dosyalarla' : 'dosyayla') + ' yapabilecekleriniz'), toolList(main, use));
    if (other.length) list.append(h('h3', {}, 'Her dosya için'), toolList(other, use));
    if (!found.length) list.append(h('p', {}, 'Bu dosyaları birlikte işleyen bir araç yok. Aynı türden dosyalar seçin.'));
  });
  appBar('Dosyayla başla', true);
  root.append(pick.el, list);
  if (basket.length) pick.add(basket);
}
const empty = (ic, title, text) => h('div', { class: 'empty' }, h('span', { class: 'drop-ico' }, icon(ic)), h('b', {}, title), h('p', {}, text), h('a', { class: 'btn', href: '#/' }, 'Araçlara göz at'));
/** Üst çubuk: ana sayfada marka; diğer sayfalarda başlık (alt sayfalarda geri düğmesiyle). */
function appBar(title, back) {
  const bar = $('#bar'); bar.textContent = '';
  $('header').classList.toggle('sub', !!title);
  if (!title) return;
  bar.append(h('div', { class: 'toolhead' }, back && h('button', { type: 'button', class: 'iconbtn', 'aria-label': 'Geri', onclick: () => history.length > 1 ? history.back() : location.hash = '#/' }, icon('back')), h('h2', {}, title)));
}
function pageSettings(root) {
  const sel = h('select', {}, [['auto', 'Sistem'], ['light', 'Açık'], ['dark', 'Koyu']].map(([v, l]) => h('option', { value: v }, l)));
  sel.value = store.get('theme', 'auto');
  sel.addEventListener('change', () => { store.set('theme', sel.value); applyTheme(); });
  const lang = h('select', { class: 'noi18n' }, [['tr', 'Türkçe'], ['en', 'English']].map(([v, l]) => h('option', { value: v }, l)));
  lang.value = UI_LANG; lang.addEventListener('change', () => setLang(lang.value));
  const card = (...k) => h('section', { class: 'card' }, ...k);
  appBar('Ayarlar');
  root.append(
    card(h('h3', {}, 'Görünüm'), h('label', {}, 'Dil / Language', lang), h('label', {}, 'Tema', sel)),
    card(h('h3', {}, 'Gizlilik'), h('p', {}, 'Dosyalarınız cihazınızda işlenir, hiçbir sunucuya gönderilmez. Hesap, reklam ve filigran yoktur. Android uygulamasının internet izni bile yoktur.'),
      h('button', { class: 'sec', onclick: () => { store.set('history', []); toast('Geçmiş silindi'); } }, 'Geçmişi temizle')),
    card(h('h3', {}, 'Lisans'), h('p', {}, 'Kitbag GPL-3.0 lisanslıdır. Açık kaynak bileşenler: pdf-lib, pdf.js, Tesseract, FFmpeg, ZXing, JsBarcode, ExcelJS, Mammoth, Scanic (belge köşesi bulma) ve diğerleri.')));
}
function setLang(l) {
  if (running && !confirm(L('Süren işlem iptal edilecek. Devam edilsin mi?'))) return;
  store.set('lang', l); location.reload();
}
function applyTheme() {
  const t = store.get('theme', 'auto');
  if (t === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = t;
}
function route() {
  cleanup.forEach(f => { try { f(); } catch {} }); cleanup = []; freeUrls();
  const main = $('#main'); main.textContent = '';
  appBar();
  const moved = location.hash.match(/^#\/a\/([\w-]+)$/);
  if (moved && MOVED[moved[1]]) return location.replace('#/a/' + MOVED[moved[1]]);
  const [, page = '', arg = ''] = location.hash.split('/');
  document.querySelectorAll('#tabs a').forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#/' + (page === 'k' ? 'kategoriler' : page === 'a' ? '' : page)));
  if (page === 'a') {
    const t = TOOLS.find(x => x.id === arg);
    if (!t) return pageHome(main);
    appBar(t.t, true);
    main.append(h('div', { class: 'intro' }, h('span', { class: 'ico c-' + t.cat }, icon(t.id)), h('p', {}, t.d)));
    if (t.ui) t.ui(main); else standardTool(t, main);
    handoff = null;
  } else if (page === 'k') {
    const c = CATS.find(x => x[0] === arg) || CATS[0];
    appBar(c[1], true);
    main.append(toolList(TOOLS.filter(t => t.cat === c[0])));
  } else if (page === 'kategoriler') { appBar('Kategoriler'); main.append(catChips()); }
  else if (page === 'favoriler') {
    const f = byId(store.get('fav', []));
    appBar('Favoriler');
    main.append(f.length ? toolList(f) : empty('star', 'Henüz favori yok', 'Bir aracın yanındaki yıldıza dokunarak favorilere ekleyin.'));
  } else if (page === 'gecmis') {
    const hist = store.get('history', []);
    appBar('Geçmiş');
    main.append(hist.length ? h('ul', { class: 'tools' }, hist.map(x => { const t = TOOLS.find(y => y.id === x.id); return t && h('li', {}, h('a', { href: '#/a/' + t.id }, h('span', {}, h('b', {}, t.t), h('small', {}, new Date(x.at).toLocaleString(LOCALE) + (x.names.length ? ' · ' + x.names.join(', ') : ''))))); })) : empty('n-hist', 'Henüz işlem yok', 'Yaptığınız işlemler burada listelenir.'));
  } else if (page === 'ayarlar') pageSettings(main);
  else if (page === 'dosya') pageFile(main);
  else pageHome(main);
  handoff = null;
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', route);
window.addEventListener('DOMContentLoaded', () => {
  applyTheme();
  $('header > a').prepend(icon('logo'));
  document.querySelectorAll('#tabs a span').forEach(s => s.append(icon(s.dataset.i)));
  const other = UI_LANG === 'tr' ? 'en' : 'tr';
  const lb = $('#lang'); lb.classList.add('noi18n'); lb.textContent = other.toUpperCase();
  lb.setAttribute('aria-label', other === 'en' ? 'Switch to English' : 'Türkçeye geç');
  lb.addEventListener('click', () => setLang(other));
  if (window.Android && window.Android.setLang) window.Android.setLang(UI_LANG);
  route();
  receiveShared();
  // Sayfaya yapıştırılan veya boş alana bırakılan dosyalar
  document.addEventListener('paste', (e) => { if (e.clipboardData && e.clipboardData.files.length && !running) { e.preventDefault(); startWith(e.clipboardData.files); } });
  document.addEventListener('dragover', (e) => e.preventDefault());
  document.addEventListener('drop', (e) => { if (e.defaultPrevented) return; e.preventDefault(); if (e.dataTransfer.files.length && !running) startWith(e.dataTransfer.files); });
  if ('serviceWorker' in navigator && !window.Android && location.protocol === 'https:' && location.hostname !== 'appassets.androidplatform.net') navigator.serviceWorker.register('sw.js').catch(() => {});
});
