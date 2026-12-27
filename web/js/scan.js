'use strict';
/* Belge tarayıcı: kenar algılama, perspektif düzeltme, filtre, çok sayfa, arşiv */
function autoCorners(src) {
  const k = 320 / Math.max(src.width, src.height), W = Math.max(2, Math.round(src.width * k)), H = Math.max(2, Math.round(src.height * k));
  const c = h('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); g.filter = 'blur(1px)'; g.drawImage(src, 0, 0, W, H);
  const d = g.getImageData(0, 0, W, H).data, lum = new Uint8Array(W * H), hist = new Array(256).fill(0);
  for (let i = 0; i < W * H; i++) { lum[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]; hist[lum[i]]++; }
  // Otsu eşiği
  let sum = 0; hist.forEach((n, i) => sum += n * i);
  let wB = 0, sB = 0, best = 0, th = 127;
  for (let i = 0; i < 256; i++) { wB += hist[i]; if (!wB || wB === W * H) continue; sB += i * hist[i]; const wF = W * H - wB, v = wB * wF * (sB / wB - (sum - sB) / wF) ** 2; if (v > best) { best = v; th = i; } }
  // En büyük aydınlık bölge = kağıt
  const seen = new Uint8Array(W * H), st = new Int32Array(W * H); let top = null;
  for (let s = 0; s < W * H; s++) {
    if (seen[s] || lum[s] <= th) continue;
    let n = 0, size = 0, ex = [1e9, -1e9, -1e9, 1e9], pts = [];
    st[n++] = s; seen[s] = 1;
    while (n) {
      const p = st[--n], x = p % W, y = p / W | 0; size++;
      const a = x + y, b = x - y;
      if (a < ex[0]) { ex[0] = a; pts[0] = [x, y]; } if (b > ex[1]) { ex[1] = b; pts[1] = [x, y]; }
      if (a > ex[2]) { ex[2] = a; pts[2] = [x, y]; } if (b < ex[3]) { ex[3] = b; pts[3] = [x, y]; }
      for (const q of [x ? p - 1 : -1, x < W - 1 ? p + 1 : -1, p - W, p + W]) if (q >= 0 && q < W * H && !seen[q] && lum[q] > th) { seen[q] = 1; st[n++] = q; }
    }
    if (!top || size > top.size) top = { size, pts };
  }
  if (!top || top.size < W * H * 0.15) return [[0.03, 0.03], [0.97, 0.03], [0.97, 0.97], [0.03, 0.97]];
  return top.pts.map(([x, y]) => [x / (W - 1), y / (H - 1)]); // sol-üst, sağ-üst, sağ-alt, sol-alt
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
function scanFilter(cv, mode) {
  if (mode === 'orig') return cv;
  const g = cv.getContext('2d'), W = cv.width, H = cv.height, img = g.getImageData(0, 0, W, H), d = img.data;
  if (mode === 'color') { for (let i = 0; i < d.length; i += 4) for (let c = 0; c < 3; c++) d[i + c] = (d[i + c] - 128) * 1.35 + 145; }
  else {
    const l = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) l[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
    if (mode === 'gray') { for (let i = 0; i < W * H; i++) d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = (l[i] - 128) * 1.25 + 140; }
    else { // uyarlamalı eşik: gölgeli fotoğraflarda da okunur
      const I = new Float64Array((W + 1) * (H + 1));
      for (let y = 0; y < H; y++) { let row = 0; for (let x = 0; x < W; x++) { row += l[y * W + x]; I[(y + 1) * (W + 1) + x + 1] = I[y * (W + 1) + x + 1] + row; } }
      const r = Math.max(8, Math.round(W / 40));
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const x0 = Math.max(0, x - r), x1 = Math.min(W, x + r + 1), y0 = Math.max(0, y - r), y1 = Math.min(H, y + r + 1);
        const avg = (I[y1 * (W + 1) + x1] - I[y0 * (W + 1) + x1] - I[y1 * (W + 1) + x0] + I[y0 * (W + 1) + x0]) / ((x1 - x0) * (y1 - y0));
        const i = (y * W + x) * 4; d[i] = d[i + 1] = d[i + 2] = l[y * W + x] < avg * 0.88 ? 0 : 255;
      }
    }
  }
  g.putImageData(img, 0, 0); return cv;
}

T({ id: 'tara', takes: { accept: 'image/*', multi: true }, cat: 'tarama', t: 'Belge Tara', d: 'Kamera veya fotoğraftan düzgün, çok sayfalı PDF',
  ui(root) {
    const pages = [];
    const video = h('video', { playsinline: true, muted: true, class: 'cam', hidden: true });
    const editor = h('div'), strip = h('div', { class: 'strip' }), actions = h('div'), res = h('div', { 'aria-live': 'polite' });
    let stream = null, queue = [];
    const stopCam = () => { stream && stream.getTracks().forEach(t => t.stop()); stream = null; video.hidden = true; shot.hidden = true; };
    onLeave(stopCam);
    const drawPages = () => {
      strip.textContent = ''; actions.textContent = '';
      pages.forEach((p, i) => strip.append(h('div', { class: 'thumb' }, h('img', { src: objUrl(p), alt: 'Sayfa ' + (i + 1) }),
        h('button', { class: 'mini', 'aria-label': 'Sayfayı sil', onclick: () => { pages.splice(i, 1); drawPages(); } }, icon('x')),
        h('button', { class: 'mini', 'aria-label': 'Sola taşı', onclick: () => { if (i) { [pages[i - 1], pages[i]] = [pages[i], pages[i - 1]]; drawPages(); } } }, '←'))));
      if (!pages.length) return;
      const name = h('input', { type: 'text', value: 'Tarama ' + new Date().toLocaleDateString(LOCALE), 'aria-label': 'Belge adı' });
      const folder = h('input', { type: 'text', value: store.get('folder', 'Genel'), 'aria-label': 'Klasör' });
      const make = async () => out(baseName(name.value + '.pdf') + '.pdf', await imagesToPdf(pages, { size: 'a4', margin: 0 }), 'application/pdf');
      const busy = (btnFn) => async (e) => { const b = e.target; b.disabled = true; res.textContent = 'Hazırlanıyor…'; try { await btnFn(); } catch (err) { res.textContent = 'Hata: ' + friendly(err); } finally { b.disabled = false; } };
      actions.append(h('p', {}, pages.length + ' sayfa'), h('label', {}, 'Belge adı', name), h('label', {}, 'Klasör', folder),
        h('button', { class: 'go', onclick: busy(async () => {
          const f = await make(), dir = folder.value.trim() || 'Genel'; store.set('folder', dir);
          const id = 'doc-' + Date.now(), list = (await idb.get('docs')) || [];
          await idb.set(id, f.blob); list.unshift({ id, name: f.name, dir, size: f.blob.size, at: Date.now() }); await idb.set('docs', list);
          res.textContent = ''; res.append(outputView({ files: [f], note: '“' + dir + '” klasörüne de arşivlendi.' })); addHistory({ id: 'tara' }, { files: [f] });
        }) }, 'PDF oluştur'),
        h('button', { class: 'sec', onclick: busy(async () => {
          const c = { progress: (p, m) => res.textContent = m || 'Tanınıyor…', check() {}, onAbort() {} };
          const t = await ocr(pages, 'tur+eng', c); res.textContent = ''; res.append(outputView({ text: t.join('\n\n') || '(metin bulunamadı)' }));
        }) }, 'Metni tanı (OCR)'));
    };
    const edit = async (blob) => {
      editor.textContent = ''; res.textContent = '';
      let cv;
      try {
        const b = await createImageBitmap(blob), k = Math.min(1, 2600 / Math.max(b.width, b.height));
        cv = h('canvas', { class: 'full' }); cv.width = Math.round(b.width * k); cv.height = Math.round(b.height * k); cv.getContext('2d').drawImage(b, 0, 0, cv.width, cv.height); b.close();
      } catch (e) { toast(friendly(e)); return next(); }
      const q = autoCorners(cv), NS = 'http://www.w3.org/2000/svg';
      const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', '0 0 100 100'); svg.setAttribute('preserveAspectRatio', 'none');
      const poly = document.createElementNS(NS, 'polygon'); svg.append(poly);
      const wrap = h('div', { class: 'quad' }, cv, svg);
      const dots = q.map((_, i) => {
        const dot = h('span', { class: 'dot' });
        dot.addEventListener('pointerdown', e => { e.preventDefault(); dot.setPointerCapture(e.pointerId); });
        dot.addEventListener('pointermove', e => { if (!dot.hasPointerCapture(e.pointerId)) return; const r = cv.getBoundingClientRect(); q[i] = [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))]; place(); });
        wrap.append(dot); return dot;
      });
      const place = () => { q.forEach(([x, y], i) => { dots[i].style.left = x * 100 + '%'; dots[i].style.top = y * 100 + '%'; }); poly.setAttribute('points', q.map(([x, y]) => x * 100 + ',' + y * 100).join(' ')); };
      place();
      const mode = h('select', { 'aria-label': 'Filtre' }, [['color', 'Canlı renk'], ['bw', 'Siyah-beyaz'], ['gray', 'Gri'], ['orig', 'Orijinal']].map(([v, l]) => h('option', { value: v }, l)));
      editor.append(h('p', { class: 'desc' }, 'Köşeleri belgenin köşelerine sürükleyin.'), wrap, mode,
        h('button', { class: 'go', onclick: async (e) => {
          e.target.disabled = true; await tick();
          try { const o = scanFilter(warp(cv, q), mode.value); pages.push(await canvasBlob(o, 'image/jpeg', 0.9)); editor.textContent = ''; drawPages(); next(); }
          catch (err) { toast(friendly(err)); e.target.disabled = false; }
        } }, 'Sayfayı ekle'),
        h('button', { class: 'sec', onclick: () => { editor.textContent = ''; next(); } }, 'Vazgeç'));
    };
    const next = () => { const f = queue.shift(); if (f) edit(f); };
    const shot = h('button', { class: 'go', hidden: true, onclick: async () => {
      if (!video.videoWidth) return;
      const c = h('canvas'); c.width = video.videoWidth; c.height = video.videoHeight; c.getContext('2d').drawImage(video, 0, 0);
      stopCam(); edit(await canvasBlob(c, 'image/jpeg', 0.95));
    } }, icon('camera'), ' Çek');
    const cam = h('button', { class: 'go', onclick: async () => {
      stopCam(); editor.textContent = '';
      try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 2560 }, height: { ideal: 1440 } } }); }
      catch { return toast('Kamera açılamadı. İzin verin veya fotoğraf seçin.'); }
      if (!root.isConnected || !location.hash.endsWith('tara')) return stopCam();
      video.srcObject = stream; video.hidden = false; shot.hidden = false; video.play();
    } }, 'Kamerayı aç');
    const input = h('input', { type: 'file', accept: 'image/*', multiple: true, 'aria-label': 'Fotoğraf seç' });
    input.addEventListener('change', () => { stopCam(); queue = [...input.files]; input.value = ''; next(); });
    root.append(cam, h('label', { class: 'drop' }, h('span', { class: 'drop-ico' }, icon('upload')), h('b', {}, 'Galeriden fotoğraf seç'), input), video, shot, editor, strip, actions, res,
      h('p', {}, h('a', { class: 'btn tonal', href: '#/a/belgeler' }, icon('start'), ' Kayıtlı belgelerim')));
    const given = takeHandoff('image/*', true);
    if (given) { queue = given; next(); }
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
