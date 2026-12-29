'use strict';
/* Belge tarayıcı: otomatik köşe bulma, tam ekran kamera, perspektif düzeltme, filtre, çok sayfa, arşiv */
const FULL = () => [[0, 0], [1, 0], [1, 1], [0, 1]];
const assetUrl = (p) => new URL(p, document.baseURI).href;
let detector = null;
/** Belgenin dört köşesini bulur (cihazda çalışan sinir ağı: scanic / DocCornerNet, MIT). Emin değilse null. */
async function findCorners(src) {
  detector = detector || import(assetUrl('vendor/scanic/scanic-mlDetector.js'));
  const m = await detector;
  const r = await m.detectDocumentMl(src, { modelUrl: assetUrl('vendor/scanic/doccornernet_lean.bin') });
  if (!r.success) return null;
  const p = ['topLeft', 'topRight', 'bottomRight', 'bottomLeft'].map(k => [r.corners[k].x / src.width, r.corners[k].y / src.height]);
  let area = 0, turns = 0;
  for (let i = 0; i < 4; i++) {
    const a = p[i], b = p[(i + 1) % 4], c = p[(i + 2) % 4];
    area += a[0] * b[1] - b[0] * a[1];
    if ((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) > 0) turns++;
  }
  if (Math.abs(area) / 2 < 0.08 || turns !== 4) return null;
  // kenardaki yazılar kesilmesin diye çok az dışa taşır
  const cx = (p[0][0] + p[1][0] + p[2][0] + p[3][0]) / 4, cy = (p[0][1] + p[1][1] + p[2][1] + p[3][1]) / 4;
  return p.map(([x, y]) => [Math.min(1, Math.max(0, cx + (x - cx) * 1.006)), Math.min(1, Math.max(0, cy + (y - cy) * 1.006))]);
}
function solve(A, b) {
  const n = b.length;
  for (let i = 0; i < n; i++) {
    let m = i; for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[m][i])) m = r;
    [A[i], A[m]] = [A[m], A[i]]; [b[i], b[m]] = [b[m], b[i]];
    if (Math.abs(A[i][i]) < 1e-12) fail('Köşeler geçersiz');
    for (let r = i + 1; r < n; r++) { const f = A[r][i] / A[i][i]; for (let c = i; c < n; c++) A[r][c] -= f * A[i][c]; b[r] -= f * b[i]; }
  }
  const x = new Array(n);
  for (let i = n - 1; i >= 0; i--) { let s = b[i]; for (let c = i + 1; c < n; c++) s -= A[i][c] * x[c]; x[i] = s / A[i][i]; }
  return x;
}
function warp(src, q) {
  const p = q.map(([x, y]) => [x * (src.width - 1), y * (src.height - 1)]), dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  let W = Math.round(Math.max(dist(p[0], p[1]), dist(p[3], p[2]))), H = Math.round(Math.max(dist(p[0], p[3]), dist(p[1], p[2])));
  const k = Math.min(1, 2200 / Math.max(W, H)); W = Math.max(8, Math.round(W * k)); H = Math.max(8, Math.round(H * k));
  const dst = [[0, 0], [W - 1, 0], [W - 1, H - 1], [0, H - 1]], A = [], b = [];
  dst.forEach(([u, v], i) => { const [x, y] = p[i]; A.push([u, v, 1, 0, 0, 0, -u * x, -v * x]); b.push(x); A.push([0, 0, 0, u, v, 1, -u * y, -v * y]); b.push(y); });
  const m = solve(A, b);
  const s = src.getContext('2d').getImageData(0, 0, src.width, src.height).data, o = h('canvas'); o.width = W; o.height = H;
  const g = o.getContext('2d'), img = g.createImageData(W, H), d = img.data, sw = src.width, sh = src.height;
  for (let v = 0; v < H; v++) for (let u = 0; u < W; u++) {
    const z = m[6] * u + m[7] * v + 1;
    const x = Math.min(sw - 1.001, Math.max(0, (m[0] * u + m[1] * v + m[2]) / z)), y = Math.min(sh - 1.001, Math.max(0, (m[3] * u + m[4] * v + m[5]) / z));
    const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0, i = (y0 * sw + x0) * 4, j = (v * W + u) * 4;
    for (let c = 0; c < 3; c++) d[j + c] = (s[i + c] * (1 - fx) + s[i + 4 + c] * fx) * (1 - fy) + (s[i + sw * 4 + c] * (1 - fx) + s[i + sw * 4 + 4 + c] * fx) * fy;
    d[j + 3] = 255;
  }
  g.putImageData(img, 0, 0); return o;
}
/** Kâğıdın rengini/aydınlığını küçük karelerle tahmin eder; gölge ve sarı ışık buna bölünerek giderilir. */
function paperMap(d, W, H) {
  const cs = Math.max(8, Math.round(Math.max(W, H) / 90)), gw = Math.ceil(W / cs), gh = Math.ceil(H / cs), n = gw * gh;
  const bg = [new Float32Array(n), new Float32Array(n), new Float32Array(n)], lum = new Float32Array(n), hist = new Int32Array(64);
  for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) {
    const x1 = Math.min(W, (gx + 1) * cs), y1 = Math.min(H, (gy + 1) * cs), k = gy * gw + gx;
    hist.fill(0); let total = 0;
    for (let y = gy * cs; y < y1; y += 2) for (let x = gx * cs; x < x1; x += 2) { const i = (y * W + x) * 4; hist[(d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 10]++; total++; }
    let bin = 63, seen = 0; while (bin > 0 && (seen += hist[bin]) < total * 0.15) bin--;
    let r = 0, g = 0, b = 0, c = 0;
    for (let y = gy * cs; y < y1; y += 2) for (let x = gx * cs; x < x1; x += 2) { const i = (y * W + x) * 4; if ((d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 10 >= bin) { r += d[i]; g += d[i + 1]; b += d[i + 2]; c++; } }
    bg[0][k] = r / c; bg[1][k] = g / c; bg[2][k] = b / c; lum[k] = (r * 77 + g * 150 + b * 29) / (256 * c);
  }
  // Koyu dolgular ve fotoğraflar kâğıt sayılmaz: yoksa beyaza boyanıp kaybolurlardı.
  const R = 8, rowMax = new Float32Array(n), valid = new Uint8Array(n);
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { let m = 0; for (let i = Math.max(0, x - R); i <= Math.min(gw - 1, x + R); i++) m = Math.max(m, lum[y * gw + i]); rowMax[y * gw + x] = m; }
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { let m = 0; for (let j = Math.max(0, y - R); j <= Math.min(gh - 1, y + R); j++) m = Math.max(m, rowMax[j * gw + x]); valid[y * gw + x] = lum[y * gw + x] >= m * 0.62 ? 1 : 0; }
  for (let left = true; left;) {
    left = false; const add = [];
    for (let k = 0; k < n; k++) {
      if (valid[k]) continue;
      const x = k % gw, near = [x ? k - 1 : -1, x < gw - 1 ? k + 1 : -1, k - gw, k + gw].filter(q => q >= 0 && q < n && valid[q]);
      if (!near.length) { left = true; continue; }
      for (const c of bg) c[k] = near.reduce((a, q) => a + c[q], 0) / near.length;
      add.push(k);
    }
    if (!add.length) break;
    add.forEach(k => valid[k] = 1);
  }
  for (const c of bg) for (let pass = 0; pass < 2; pass++) {
    const from = c.slice();
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
      let s = 0, m = 0;
      for (let j = Math.max(0, y - 1); j <= Math.min(gh - 1, y + 1); j++) for (let i = Math.max(0, x - 1); i <= Math.min(gw - 1, x + 1); i++) { s += from[j * gw + i]; m++; }
      c[y * gw + x] = s / m;
    }
  }
  return { bg, cs, gw, gh };
}
/** auto: gölgesiz renkli; gray: gölgesiz gri; bw: siyah-beyaz (soluk yazılar gri kalır, silinmez). */
function scanFilter(cv, mode) {
  if (mode === 'orig') return cv;
  const g = cv.getContext('2d'), W = cv.width, H = cv.height, img = g.getImageData(0, 0, W, H), d = img.data;
  const { bg, cs, gw, gh } = paperMap(d, W, H);
  const lut = new Uint8ClampedArray(1025);
  for (let i = 0; i <= 1024; i++) { const r = i / 640; lut[i] = 255 * (mode === 'bw' ? Math.min(1, Math.max(0, (r - 0.7) / 0.22)) : Math.min(1, Math.max(0, (r - 0.05) / 0.88)) ** 1.8); }
  const v = [0, 0, 0];
  for (let y = 0; y < H; y++) {
    const fy = Math.min(gh - 1, Math.max(0, y / cs - 0.5)), y0 = fy | 0, y1 = Math.min(gh - 1, y0 + 1), ty = fy - y0;
    for (let x = 0; x < W; x++) {
      const fx = Math.min(gw - 1, Math.max(0, x / cs - 0.5)), x0 = fx | 0, x1 = Math.min(gw - 1, x0 + 1), tx = fx - x0, i = (y * W + x) * 4;
      const a = y0 * gw + x0, b = y0 * gw + x1, c = y1 * gw + x0, e = y1 * gw + x1;
      for (let k = 0; k < 3; k++) {
        const m = bg[k], paper = (m[a] * (1 - tx) + m[b] * tx) * (1 - ty) + (m[c] * (1 - tx) + m[e] * tx) * ty;
        v[k] = d[i + k] * 640 / Math.max(90, paper); // 640 = kâğıt rengi
      }
      if (mode === 'auto') { d[i] = lut[Math.min(1024, v[0] | 0)]; d[i + 1] = lut[Math.min(1024, v[1] | 0)]; d[i + 2] = lut[Math.min(1024, v[2] | 0)]; }
      else d[i] = d[i + 1] = d[i + 2] = lut[Math.min(1024, (v[0] * 77 + v[1] * 150 + v[2] * 29) >> 8)];
    }
  }
  g.putImageData(img, 0, 0); return cv;
}

/* ---- sayfa işleme ---- */
function scanCanvas(src, w, hgt, max) {
  const k = Math.min(1, max / Math.max(w, hgt)), c = h('canvas'); c.width = Math.round(w * k); c.height = Math.round(hgt * k);
  c.getContext('2d', { willReadFrequently: true }).drawImage(src, 0, 0, c.width, c.height); return c;
}
async function blobCanvas(blob, max = 3000) { const b = await createImageBitmap(blob), c = scanCanvas(b, b.width, b.height, max); b.close(); return c; }
function rotateCanvas(cv, turns) {
  if (!turns) return cv;
  const c = h('canvas'), side = turns % 2; c.width = side ? cv.height : cv.width; c.height = side ? cv.width : cv.height;
  const g = c.getContext('2d'); g.translate(c.width / 2, c.height / 2); g.rotate(turns * Math.PI / 2); g.drawImage(cv, -cv.width / 2, -cv.height / 2); return c;
}
async function renderScan(p, src) {
  src = src || await blobCanvas(p.src);
  p.out = await canvasBlob(rotateCanvas(scanFilter(warp(src, p.q), p.filter), p.rot), 'image/jpeg', 0.92);
}
async function makePage(canvas) {
  let q = null; try { q = await findCorners(canvas); } catch (e) { console.warn(e); }
  const p = { src: await canvasBlob(canvas, 'image/jpeg', 0.95), q: q || FULL(), found: !!q, filter: store.get('scanFilter', 'auto'), rot: 0 };
  await renderScan(p, canvas); return p;
}

T({ id: 'tara', takes: { accept: 'image/*', multi: true }, cat: 'tarama', t: 'Belge Tara', d: 'Kamera veya fotoğraftan düzgün, çok sayfalı PDF',
  ui(root) {
    const pages = [], list = h('div'), res = h('div', { 'aria-live': 'polite' });
    let ov = null, stream = null, back = null, work = Promise.resolve();
    const stopCam = () => { stream && stream.getTracks().forEach(t => t.stop()); stream = null; };
    const drop = () => { stopCam(); ov && ov.remove(); ov = null; back = null; document.body.classList.remove('scanning'); };
    const close = () => { const had = !!ov; drop(); if (had && history.state && history.state.scan) history.back(); drawPages(); };
    const onPop = () => { if (ov && back) back(); };
    addEventListener('popstate', onPop);
    onLeave(() => { removeEventListener('popstate', onPop); drop(); });
    /** Tam ekran katman: üst çubuk, orta alan, alt denetimler; sayfa kaydırılmaz. */
    const screen = (cls, onBack, ...parts) => {
      stopCam();
      if (!ov) { history.pushState({ scan: 1 }, ''); document.body.classList.add('scanning'); } else ov.remove();
      back = onBack || (() => { drop(); drawPages(); });
      ov = h('div', { class: 'scr ' + cls, role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Belge Tara' }, ...parts);
      document.body.append(ov); return ov;
    };
    const barBtn = (label, onclick, ...kids) => h('button', { type: 'button', class: 'scr-btn', 'aria-label': label, onclick }, ...kids);
    const toolBtn = (ic, label, onclick) => h('button', { type: 'button', class: 'scr-tool', onclick }, icon(ic), h('span', {}, label));

    const addFiles = async (files) => {
      if (!files.length) return;
      const first = pages.length;
      const wait = screen('busy', null, h('p', { role: 'status' }, 'Belge hazırlanıyor…'));
      for (const f of files) {
        try { pages.push(await makePage(await blobCanvas(f))); } catch (e) { toast(friendly(e)); }
        if (ov !== wait) return;
      }
      if (pages.length === first) return close();
      if (pages.slice(first).some(p => !p.found)) toast('Kenar bulunamadı, fotoğrafın tamamı alındı. “Köşeler” ile düzeltebilirsiniz.');
      review(first);
    };
    const gallery = () => {
      const input = h('input', { type: 'file', accept: 'image/*', multiple: true, 'aria-label': 'Fotoğraf seç' });
      input.addEventListener('change', () => { const f = [...input.files]; input.value = ''; addFiles(f); });
      return input;
    };

    /* ---- kamera ---- */
    const camera = async () => {
      const video = h('video', { playsinline: true, muted: true }), NS = 'http://www.w3.org/2000/svg';
      const svg = document.createElementNS(NS, 'svg'), poly = document.createElementNS(NS, 'polygon'); svg.append(poly);
      const hint = h('p', { class: 'scr-hint', role: 'status' }, 'Kamera açılıyor…'), count = h('b', { class: 'noi18n' }), thumb = h('img', { alt: '' });
      const done = h('button', { type: 'button', class: 'scr-done', 'aria-label': 'Bitti', hidden: true, onclick: async () => { await work; review(pages.length - 1); } }, thumb, count, h('span', {}, 'Bitti'));
      let auto = store.get('scanAuto', true), armed = true, busy = false, quad = null, since = 0, prevSig = null, photo = null;
      const autoBtn = h('button', { type: 'button', class: 'scr-chip', onclick: () => { auto = !auto; store.set('scanAuto', auto); paintAuto(); } });
      const paintAuto = () => { autoBtn.textContent = auto ? 'Otomatik çekim: açık' : 'Otomatik çekim: kapalı'; autoBtn.setAttribute('aria-pressed', String(auto)); };
      paintAuto();
      const torch = barBtn('Flaş', async () => { const on = torch.getAttribute('aria-pressed') !== 'true'; try { await stream.getVideoTracks()[0].applyConstraints({ advanced: [{ torch: on }] }); torch.setAttribute('aria-pressed', String(on)); } catch {} }, icon('flash'));
      torch.hidden = true; torch.setAttribute('aria-pressed', 'false');
      const shutter = h('button', { type: 'button', class: 'shutter', 'aria-label': 'Çek', onclick: () => shoot() });
      const showCount = () => { done.hidden = !pages.length; if (pages.length) { thumb.src = objUrl(pages[pages.length - 1].out); count.textContent = String(pages.length); } };
      const me = screen('cam-screen', null,
        h('div', { class: 'scr-top' }, barBtn('Kapat', close, icon('x')), autoBtn, torch),
        h('div', { class: 'scr-view' }, video, svg, hint),
        h('div', { class: 'scr-bottom' }, h('label', { class: 'scr-tool' }, icon('image'), h('span', {}, 'Galeri'), gallery()), shutter, h('div', { class: 'scr-slot' }, done)));
      showCount();
      const sig = () => { const c = scanCanvas(video, video.videoWidth, video.videoHeight, 12), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, a = []; for (let i = 0; i < d.length; i += 4) a.push(d[i] + d[i + 1] + d[i + 2]); return a; };
      const differs = (a, b) => a.reduce((s, x, i) => s + Math.abs(x - b[i]), 0) / a.length > 36;
      const shoot = async () => {
        if (busy || !video.videoWidth) return;
        busy = true; armed = false; shutter.disabled = true;
        me.classList.add('flash'); setTimeout(() => me.classList.remove('flash'), 180);
        try {
          let cv = null;
          if (photo) try { const b = await Promise.race([photo.takePhoto(), new Promise((_, no) => setTimeout(no, 4000))]); cv = await blobCanvas(b); } catch { photo = null; }
          cv = cv || scanCanvas(video, video.videoWidth, video.videoHeight, 3000);
          hint.textContent = 'İşleniyor…';
          work = makePage(cv).then(p => { pages.push(p); showCount(); }).catch(e => toast(friendly(e)));
          await work;
          hint.textContent = 'Sayfa eklendi. Sıradaki sayfayı koyun veya “Bitti”ye dokunun.';
          await new Promise(ok => setTimeout(ok, 900));
        } finally { busy = false; shutter.disabled = false; }
      };
      const loop = async () => {
        if (ov !== me) return;
        if (!busy && video.videoWidth) {
          let q = null;
          try { q = await findCorners(scanCanvas(video, video.videoWidth, video.videoHeight, 448)); } catch (e) { console.warn(e); hint.textContent = 'Kenar bulma çalışmadı. Elle çekebilirsiniz.'; return; }
          if (ov !== me) return;
          if (!busy) {
            const moved = q && quad ? Math.max(...q.map((p, i) => Math.hypot(p[0] - quad[i][0], p[1] - quad[i][1]))) : 1;
            if (moved > 0.02) since = performance.now();
            quad = q;
            svg.setAttribute('viewBox', '0 0 ' + video.videoWidth + ' ' + video.videoHeight);
            poly.setAttribute('points', q ? q.map(([x, y]) => x * video.videoWidth + ',' + y * video.videoHeight).join(' ') : '');
            // yeni sayfa: belge kadrajdan çıktı ya da iki kare arasında büyük hareket oldu (sayfa değişti)
            const now = sig();
            if (!armed && (!q || (prevSig && differs(now, prevSig)))) armed = true;
            prevSig = now;
            const held = q && performance.now() - since;
            hint.textContent = !q ? 'Belgeyi düz bir zemine koyup tamamını kadraja alın' : !armed ? 'Sayfa eklendi. Sıradaki sayfayı koyun veya “Bitti”ye dokunun.' : auto ? 'Sabit tutun, otomatik çekilecek' : 'Belge bulundu';
            svg.classList.toggle('ready', !!q && armed && held > 500);
            if (auto && armed && held > 1100) shoot();
          }
        }
        setTimeout(loop, 150);
      };
      try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 2560 }, height: { ideal: 1920 } } }); }
      catch { if (ov === me) { close(); toast('Kamera açılamadı. İzin verin veya fotoğraf seçin.'); } return; }
      if (ov !== me) return stopCam();
      video.srcObject = stream; video.play().catch(() => {});
      const track = stream.getVideoTracks()[0];
      try { if (window.ImageCapture) photo = new ImageCapture(track); torch.hidden = !(track.getCapabilities && track.getCapabilities().torch); } catch {}
      hint.textContent = 'Belgeyi düz bir zemine koyup tamamını kadraja alın';
      loop();
    };

    /* ---- önizleme ---- */
    const review = (i) => {
      if (!pages.length) return close();
      i = Math.min(pages.length - 1, Math.max(0, i));
      const p = pages[i], img = h('img', { src: objUrl(p.out), alt: 'Sayfa ' + (i + 1) });
      let x0 = null;
      const view = h('div', { class: 'scr-view' }, img);
      view.addEventListener('pointerdown', e => x0 = e.clientX);
      view.addEventListener('pointerup', e => { const dx = e.clientX - x0; if (x0 !== null && Math.abs(dx) > 60) review(i + (dx < 0 ? 1 : -1)); x0 = null; });
      const apply = async (change) => {
        me.classList.add('working'); Object.assign(p, change); await tick();
        try { await renderScan(p); } catch (e) { toast(friendly(e)); }
        if (ov === me) review(i);
      };
      const chips = h('div', { class: 'scr-filters', role: 'group', 'aria-label': 'Filtre' }, [['auto', 'Otomatik'], ['orig', 'Orijinal'], ['gray', 'Gri'], ['bw', 'Siyah-beyaz']].map(([v, l]) =>
        h('button', { type: 'button', class: 'scr-chip', 'aria-pressed': String(p.filter === v), onclick: () => { store.set('scanFilter', v); apply({ filter: v }); } }, l)));
      const nav = (d, label, ic) => h('button', { type: 'button', class: 'scr-btn', 'aria-label': label, disabled: !pages[i + d], onclick: () => review(i + d) }, icon(ic));
      const me = screen('review', null,
        h('div', { class: 'scr-top' }, barBtn('Geri', close, icon('back')), h('div', { class: 'scr-pager' }, nav(-1, 'Önceki sayfa', 'back'), h('b', { class: 'noi18n' }, (i + 1) + ' / ' + pages.length), nav(1, 'Sonraki sayfa', 'next')),
          h('button', { type: 'button', class: 'scr-ok', onclick: close }, 'Bitti')),
        view, chips,
        h('div', { class: 'scr-tools' }, toolBtn('camera', 'Sayfa ekle', camera), toolBtn('crop', 'Köşeler', () => crop(i)), toolBtn('rotate', 'Döndür', () => apply({ rot: (p.rot + 1) % 4 })),
          toolBtn('trash', 'Sil', () => { pages.splice(i, 1); review(i); })));
    };

    /* ---- köşe düzeltme ---- */
    const crop = async (i) => {
      const p = pages[i], cv = await blobCanvas(p.src, 2000), NS = 'http://www.w3.org/2000/svg';
      let q = p.q.map(c => c.slice());
      const svg = document.createElementNS(NS, 'svg'), poly = document.createElementNS(NS, 'polygon'); svg.setAttribute('viewBox', '0 0 100 100'); svg.setAttribute('preserveAspectRatio', 'none'); svg.append(poly);
      const loupe = h('canvas', { class: 'loupe', hidden: true, width: 260, height: 260 });
      const quadBox = h('div', { class: 'quad' }, cv, svg);
      const handles = [];
      const place = () => {
        handles.forEach(({ el, ids }) => { el.style.left = (q[ids[0]][0] + q[ids[ids.length - 1]][0]) * 50 + '%'; el.style.top = (q[ids[0]][1] + q[ids[ids.length - 1]][1]) * 50 + '%'; });
        poly.setAttribute('points', q.map(([x, y]) => x * 100 + ',' + y * 100).join(' '));
      };
      const zoom = (x, y) => {
        const g = loupe.getContext('2d'), s = Math.max(cv.width, cv.height) / 8;
        g.fillStyle = '#000'; g.fillRect(0, 0, 260, 260); g.drawImage(cv, x * cv.width - s / 2, y * cv.height - s / 2, s, s, 0, 0, 260, 260);
        g.strokeStyle = '#f2b705'; g.lineWidth = 3; g.beginPath(); g.moveTo(130, 96); g.lineTo(130, 164); g.moveTo(96, 130); g.lineTo(164, 130); g.stroke();
        loupe.hidden = false; loupe.classList.toggle('right', x < 0.5);
      };
      const handle = (ids, cls) => {
        const el = h('span', { class: cls }); let at = null;
        el.addEventListener('pointerdown', e => { e.preventDefault(); el.setPointerCapture(e.pointerId); at = [e.clientX, e.clientY, q.map(c => c.slice())]; });
        el.addEventListener('pointermove', e => {
          if (!at || !el.hasPointerCapture(e.pointerId)) return;
          const r = cv.getBoundingClientRect(), dx = (e.clientX - at[0]) / r.width, dy = (e.clientY - at[1]) / r.height;
          ids.forEach(k => q[k] = [Math.min(1, Math.max(0, at[2][k][0] + dx)), Math.min(1, Math.max(0, at[2][k][1] + dy))]);
          place(); zoom((q[ids[0]][0] + q[ids[ids.length - 1]][0]) / 2, (q[ids[0]][1] + q[ids[ids.length - 1]][1]) / 2);
        });
        const up = () => { at = null; loupe.hidden = true; };
        el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
        handles.push({ el, ids }); quadBox.append(el);
      };
      [[0, 1], [1, 2], [2, 3], [3, 0]].forEach(ids => handle(ids, 'dot mid'));
      [[0], [1], [2], [3]].forEach(ids => handle(ids, 'dot'));
      place();
      screen('cropper', () => { history.pushState({ scan: 1 }, ''); review(i); },
        h('div', { class: 'scr-top' }, barBtn('Vazgeç', () => review(i), icon('x')), h('b', {}, 'Köşeleri ayarlayın'), h('span', { class: 'scr-btn' })),
        h('div', { class: 'scr-view' }, quadBox, loupe),
        h('div', { class: 'scr-tools' },
          toolBtn('expand', 'Tümü', () => { q = FULL(); place(); }),
          toolBtn('wand', 'Otomatik', async () => { const f = await findCorners(cv).catch(() => null); if (f) { q = f; place(); } else toast('Kenar bulunamadı'); }),
          h('button', { type: 'button', class: 'scr-ok wide', onclick: async (e) => {
            e.currentTarget.disabled = true; await tick();
            try { const keep = p.q; p.q = q; try { await renderScan(p, cv.width >= 2000 ? await blobCanvas(p.src) : cv); } catch (err) { p.q = keep; throw err; } review(i); }
            catch (err) { toast(friendly(err)); review(i); }
          } }, 'Uygula')));
    };

    /* ---- araç sayfası ---- */
    const drawPages = () => {
      list.textContent = '';
      if (!pages.length) return;
      const grid = h('div', { class: 'scan-grid' }, pages.map((p, i) => h('button', { type: 'button', class: 'thumb', 'aria-label': 'Sayfa ' + (i + 1), onclick: () => review(i) }, h('img', { src: objUrl(p.out), alt: '' }), h('span', { class: 'noi18n' }, String(i + 1)))));
      const name = h('input', { type: 'text', value: 'Tarama ' + new Date().toLocaleDateString(LOCALE), 'aria-label': 'Belge adı' });
      const folder = h('input', { type: 'text', value: store.get('folder', 'Genel'), 'aria-label': 'Klasör' });
      const blobs = () => pages.map(p => p.out);
      const make = async () => out(baseName(name.value + '.pdf') + '.pdf', await imagesToPdf(blobs(), { size: 'a4', margin: 0 }), 'application/pdf');
      const busy = (btnFn) => async (e) => { const b = e.currentTarget; b.disabled = true; res.textContent = 'Hazırlanıyor…'; try { await btnFn(); } catch (err) { res.textContent = 'Hata: ' + friendly(err); } finally { b.disabled = false; } };
      list.append(h('p', {}, pages.length + ' sayfa'), grid, h('label', {}, 'Belge adı', name), h('label', {}, 'Klasör', folder),
        h('button', { class: 'go', onclick: busy(async () => {
          const f = await make(), dir = folder.value.trim() || 'Genel'; store.set('folder', dir);
          const id = 'doc-' + Date.now(), docs = (await idb.get('docs')) || [];
          await idb.set(id, f.blob); docs.unshift({ id, name: f.name, dir, size: f.blob.size, at: Date.now() }); await idb.set('docs', docs);
          res.textContent = ''; res.append(outputView({ files: [f], note: '“' + dir + '” klasörüne de arşivlendi.' })); addHistory({ id: 'tara' }, { files: [f] });
        }) }, 'PDF oluştur'),
        h('button', { class: 'sec', onclick: busy(async () => {
          const c = { progress: (p, m) => res.textContent = m || 'Tanınıyor…', check() {}, onAbort() {} };
          const t = await ocr(blobs(), 'tur+eng', c); res.textContent = ''; res.append(outputView({ text: t.join('\n\n') || '(metin bulunamadı)' }));
        }) }, 'Metni tanı (OCR)'));
    };
    root.append(h('button', { class: 'go scan-start', onclick: camera }, icon('camera'), ' Kamerayla tara'),
      h('label', { class: 'drop' }, h('span', { class: 'drop-ico' }, icon('upload')), h('b', {}, 'Galeriden fotoğraf seç'), gallery()), list, res,
      h('p', {}, h('a', { class: 'btn tonal', href: '#/a/belgeler' }, icon('start'), ' Kayıtlı belgelerim')));
    detector = detector || import(assetUrl('vendor/scanic/scanic-mlDetector.js'));
    const given = takeHandoff('image/*', true);
    if (given) addFiles(given);
  } });

T({ id: 'belgeler', cat: 'tarama', t: 'Belgelerim', d: 'Taranan belgeler, klasörlere göre',
  async ui(root) {
    const box = h('div'); root.append(box);
    const draw = async () => {
      const list = (await idb.get('docs')) || []; box.textContent = '';
      if (!list.length) return box.append(h('p', {}, 'Henüz kayıtlı belge yok.'));
      for (const dir of [...new Set(list.map(d => d.dir))].sort((a, b) => a.localeCompare(b, 'tr'))) {
        box.append(h('h3', {}, icon('start'), ' ' + dir));
        for (const d of list.filter(x => x.dir === dir)) {
          const get = async () => out(d.name, await idb.get(d.id));
          box.append(h('div', { class: 'file' }, h('div', { class: 'fname' }, d.name, h('small', {}, ' · ' + fmtSize(d.size) + ' · ' + new Date(d.at).toLocaleDateString(LOCALE))),
            h('div', { class: 'row' }, h('button', { onclick: async () => saveFile(await get()) }, 'Kaydet'), h('button', { class: 'sec', onclick: async () => saveFile(await get(), true) }, 'Paylaş'),
              h('button', { class: 'sec', onclick: async () => { if (!confirm(L(d.name + ' silinsin mi?'))) return; await idb.del(d.id); await idb.set('docs', list.filter(x => x.id !== d.id)); draw(); } }, 'Sil'))));
        }
      }
    };
    await draw();
  } });
