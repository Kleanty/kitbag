'use strict';
/* Video ve ses araçları (FFmpeg WebAssembly, cihazda) */
const VID = { accept: 'video/*' };
const AUD = { accept: 'audio/*,video/*' };
const MIMES = { mp4: 'video/mp4', webm: 'video/webm', gif: 'image/gif', mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', m4a: 'audio/mp4' };
const MEDIA_MAX = 300e6;

async function ffRun(c, inputs, build, outName) {
  if (inputs.reduce((s, f) => s + f.size, 0) > MEDIA_MAX) fail('Toplam dosya boyutu 300 MB’ı aşamaz (telefon belleği sınırı)');
  await lib('ffmpeg/ffmpeg.js');
  c.progress(null, 'Video/ses motoru yükleniyor…');
  const ff = new FFmpegWASM.FFmpeg(), log = [];
  c.onAbort(() => ff.terminate());
  ff.on('log', ({ message }) => { log.push(message); if (log.length > 300) log.shift(); });
  ff.on('progress', ({ progress }) => { if (progress > 0 && progress <= 1) c.progress(progress, 'İşleniyor %' + Math.round(progress * 100)); });
  try {
    await ff.load({ coreURL: abs('vendor/ffmpeg/ffmpeg-core.js'), wasmURL: abs('vendor/ffmpeg/ffmpeg-core.wasm') });
    const names = [];
    for (let i = 0; i < inputs.length; i++) {
      const n = 'in' + i + '.' + (extOf(inputs[i].name).replace(/[^a-z0-9]/g, '') || 'bin');
      await ff.writeFile(n, new Uint8Array(await inputs[i].arrayBuffer())); names.push(n);
    }
    c.progress(null, 'İşleniyor…');
    const code = await ff.exec(build(names, outName));
    c.check();
    if (outName == null) return log;
    if (code !== 0) fail('İşlem başarısız. Dosya bozuk ya da bu biçim desteklenmiyor olabilir.\n' + log.filter(l => /error|invalid|not found|does not/i.test(l)).slice(-3).join('\n'));
    const data = await ff.readFile(outName);
    if (!data.length) fail('Çıktı boş üretildi. Zaman aralığını kontrol edin.');
    return data;
  } finally { try { ff.terminate(); } catch {} }
}
const media = async (c, inputs, args, ext, suffix) => {
  const d = await ffRun(c, inputs, args, 'out.' + ext);
  return { files: [out(baseName(inputs[0].name) + suffix + '.' + ext, d, MIMES[ext])], note: fmtSize(inputs.reduce((s, f) => s + f.size, 0)) + ' → ' + fmtSize(d.length) };
};
function seconds(s, name) {
  s = String(s).trim().replace(',', '.'); if (!s) return null;
  if (!/^(\d+:){0,2}\d+(\.\d+)?$/.test(s)) fail(name + ' geçersiz. Örnek: 90 veya 1:30');
  return s.split(':').reduce((a, b) => a * 60 + +b, 0);
}
const trimFields = [['a', 'Başlangıç (sn veya dk:sn)', 'text', '0'], ['b', 'Bitiş (boş = sona kadar)', 'text', '']];
function trimArgs(o) {
  const a = seconds(o.a, 'Başlangıç') || 0, b = seconds(o.b, 'Bitiş');
  if (b != null && b <= a) fail('Bitiş, başlangıçtan büyük olmalı');
  return ['-ss', String(a)].concat(b != null ? ['-t', String(b - a)] : []);
}
const H264 = ['-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p'];
const EVEN = 'scale=trunc(iw/2)*2:trunc(ih/2)*2';
const VENC = { mp4: [...H264, '-c:a', 'aac'], webm: ['-c:v', 'libvpx', '-deadline', 'realtime', '-cpu-used', '5', '-b:v', '1M', '-c:a', 'libvorbis'] };
const AENC = { mp3: ['-c:a', 'libmp3lame', '-b:a', '192k'], wav: ['-c:a', 'pcm_s16le'], ogg: ['-c:a', 'libvorbis', '-q:a', '5'], m4a: ['-c:a', 'aac', '-b:a', '160k'] };
const VNOTE = 'Video işleme telefonda yavaştır; kısa videolarla başlayın.';
function M(cat, id, t, d, files, fields, run) { T({ id, cat, t, d: d, files, fields, run }); }

M('video', 'video-kirp', 'Video Kırp', 'Seçtiğiniz zaman aralığını alır. ' + VNOTE, VID, trimFields, (c) => { const t = trimArgs(c.o); return media(c, [c.file], (n, o) => [...t.slice(0, 2), '-i', n[0], ...t.slice(2), '-vf', EVEN, ...VENC.mp4, o], 'mp4', '-kirpik'); });
M('video', 'video-birlestir', 'Video Birleştir', 'Videoları sırayla ekler (720p tuvale sığdırılır)', { accept: 'video/*', multi: true, min: 2 }, [['dir', 'Yön', 'select', 'h', [['h', 'Yatay 1280×720'], ['v', 'Dikey 720×1280']]], ['audio', 'Sesleri koru (tüm videolarda ses olmalı)', 'checkbox', true]],
  (c) => media(c, c.files, (n, o) => {
    const [W, H] = c.o.dir === 'h' ? [1280, 720] : [720, 1280], a = c.o.audio;
    const fc = n.map((_, i) => `[${i}:v]scale=${W}:${H}:force_original_aspect_ratio=decrease,pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=30[v${i}];` + (a ? `[${i}:a]aresample=44100,aformat=channel_layouts=stereo[a${i}];` : '')).join('') + n.map((_, i) => `[v${i}]` + (a ? `[a${i}]` : '')).join('') + `concat=n=${n.length}:v=1:a=${a ? 1 : 0}[v]` + (a ? '[a]' : '');
    return [...n.flatMap(x => ['-i', x]), '-filter_complex', fc, '-map', '[v]', ...(a ? ['-map', '[a]'] : []), ...H264, o];
  }, 'mp4', '-birlesik'));
M('video', 'video-sikistir', 'Video Sıkıştır', 'Boyutu küçültür. ' + VNOTE, VID, [['crf', 'Sıkıştırma (yüksek = küçük dosya)', 'range', 30, { min: 22, max: 40 }], ['h', 'En fazla yükseklik', 'select', '720', ['1080', '720', '480', '360']]],
  (c) => media(c, [c.file], (n, o) => ['-i', n[0], '-vf', `scale=-2:'trunc(min(${+c.o.h},ih)/2)*2'`, ...H264, '-crf', String(c.o.crf), '-c:a', 'aac', '-b:a', '96k', o], 'mp4', '-kucuk'));
M('video', 'video-donustur', 'Video Dönüştür', 'MP4 ↔ WEBM (MOV, MKV, AVI girdisi de olur)', VID, [['to', 'Hedef', 'select', 'mp4', ['mp4', 'webm']]],
  (c) => media(c, [c.file], (n, o) => ['-i', n[0], '-vf', EVEN, ...VENC[c.o.to], o], c.o.to, ''));
M('video', 'video-cozunurluk', 'Video Çözünürlüğü', 'Yüksekliği 1080/720/480/360 yapar', VID, [['h', 'Yükseklik', 'select', '480', ['1080', '720', '480', '360', '240']]],
  (c) => media(c, [c.file], (n, o) => ['-i', n[0], '-vf', 'scale=-2:' + +c.o.h, ...VENC.mp4, o], 'mp4', '-' + c.o.h + 'p'));
M('video', 'video-gif', 'Videodan GIF', 'Kısa bölümü hareketli GIF yapar', VID, [['a', 'Başlangıç (sn)', 'text', '0'], ['d', 'Süre (sn, en fazla 20)', 'number', 4], ['fps', 'Kare/sn', 'number', 10], ['w', 'Genişlik px', 'number', 480]],
  (c) => media(c, [c.file], (n, o) => ['-ss', String(seconds(c.o.a, 'Başlangıç') || 0), '-t', String(Math.min(20, Math.max(0.5, c.o.d))), '-i', n[0], '-vf', `fps=${Math.min(25, Math.max(2, c.o.fps | 0))},scale=${Math.min(960, Math.max(64, c.o.w | 0))}:-2:flags=lanczos,split[a][b];[a]palettegen[p];[b][p]paletteuse`, '-loop', '0', o], 'gif', ''));
M('video', 'video-ses', 'Videodan Ses Çıkar', 'Videonun sesini MP3/WAV/M4A yapar', VID, [['to', 'Biçim', 'select', 'mp3', ['mp3', 'wav', 'm4a', 'ogg']]],
  (c) => media(c, [c.file], (n, o) => ['-i', n[0], '-vn', ...AENC[c.o.to], o], c.o.to, '-ses'));
M('video', 'video-bilgi', 'Video / Ses Bilgisi', 'Süre, codec, çözünürlük', AUD, [],
  async (c) => {
    const log = await ffRun(c, [c.file], n => ['-hide_banner', '-i', n[0]], null);
    const lines = log.filter(l => /Duration|Stream|title|creation_time|location|encoder/i.test(l));
    if (!lines.length) fail('Medya bilgisi okunamadı');
    return { labels: true, text: 'Boyut: ' + fmtSize(c.file.size) + '\n' + lines.map(l => l.trim()).join('\n') };
  });

M('ses', 'ses-kirp', 'Ses Kırp', 'Zaman aralığını alır (zil sesi için de)', AUD, trimFields.concat([['to', 'Biçim', 'select', 'mp3', ['mp3', 'wav', 'm4a', 'ogg']]]),
  (c) => { const t = trimArgs(c.o); return media(c, [c.file], (n, o) => [...t.slice(0, 2), '-i', n[0], ...t.slice(2), '-vn', ...AENC[c.o.to], o], c.o.to, '-kirpik'); });
M('ses', 'ses-birlestir', 'Ses Birleştir', 'Ses dosyalarını sırayla ekler', { accept: 'audio/*', multi: true, min: 2 }, [],
  (c) => media(c, c.files, (n, o) => [...n.flatMap(x => ['-i', x]), '-filter_complex', n.map((_, i) => `[${i}:a]aresample=44100,aformat=channel_layouts=stereo[a${i}];`).join('') + n.map((_, i) => `[a${i}]`).join('') + `concat=n=${n.length}:v=0:a=1[a]`, '-map', '[a]', ...AENC.mp3, o], 'mp3', '-birlesik'));
M('ses', 'ses-donustur', 'Ses Dönüştür', 'MP3, WAV, OGG, M4A', AUD, [['to', 'Hedef', 'select', 'mp3', ['mp3', 'wav', 'ogg', 'm4a']]],
  (c) => media(c, [c.file], (n, o) => ['-i', n[0], '-vn', ...AENC[c.o.to], o], c.o.to, ''));
M('ses', 'ses-sikistir', 'Ses Sıkıştır', 'Bit hızını düşürür', AUD, [['br', 'Bit hızı', 'select', '96k', ['32k', '64k', '96k', '128k']]],
  (c) => media(c, [c.file], (n, o) => ['-i', n[0], '-vn', '-c:a', 'libmp3lame', '-b:a', c.o.br, o], 'mp3', '-kucuk'));
M('ses', 'ses-seviye', 'Ses Seviyesi', 'Sesi yükseltir, kısar veya dengeler', AUD, [['mode', 'Yöntem', 'select', 'vol', [['vol', 'Yüzde ayarla'], ['norm', 'Otomatik dengele']]], ['v', 'Seviye %', 'range', 150, { min: 10, max: 400 }]],
  (c) => media(c, [c.file], (n, o) => ['-i', n[0], '-vn', '-af', c.o.mode === 'norm' ? 'loudnorm,aresample=44100' : 'volume=' + c.o.v / 100, ...AENC.mp3, o], 'mp3', '-seviye'));
M('ses', 'gurultu', 'Gürültü Azalt', 'Sabit uğultu ve hışırtıyı azaltır', AUD, [['nr', 'Güç (dB)', 'range', 12, { min: 6, max: 30 }]],
  (c) => media(c, [c.file], (n, o) => ['-i', n[0], '-vn', '-af', 'highpass=f=80,afftdn=nr=' + c.o.nr + ':nf=-40', ...AENC.mp3, o], 'mp3', '-temiz'));

T({ id: 'ses-kaydet', cat: 'ses', t: 'Ses Kaydet', d: 'Mikrofondan kayıt',
  ui(root) {
    const res = h('div'), time = h('p', { class: 'big' }, '0:00');
    let rec = null, stream = null, iv = 0;
    const stop = () => { clearInterval(iv); if (rec && rec.state !== 'inactive') rec.stop(); stream && stream.getTracks().forEach(t => t.stop()); btn.textContent = '● Kayda başla'; };
    const btn = h('button', { class: 'go', onclick: async () => {
      if (rec && rec.state === 'recording') return stop();
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { return toast('Mikrofon açılamadı. İzin verin.'); }
      const chunks = []; rec = new MediaRecorder(stream); const t0 = Date.now();
      rec.ondataavailable = e => chunks.push(e.data);
      rec.onstop = () => { const ty = rec.mimeType.split(';')[0] || 'audio/webm'; res.textContent = ''; res.append(outputView({ files: [out('kayit-' + Date.now() + (ty.includes('mp4') ? '.m4a' : ty.includes('ogg') ? '.ogg' : '.webm'), new Blob(chunks, { type: ty }))], note: 'MP3 gerekirse “Ses Dönüştür” aracını kullanın.' })); addHistory({ id: 'ses-kaydet' }, {}); };
      rec.start(); btn.textContent = '■ Kaydı bitir';
      iv = setInterval(() => { const s = (Date.now() - t0) / 1000 | 0; time.textContent = (s / 60 | 0) + ':' + String(s % 60).padStart(2, '0'); }, 250);
    } }, '● Kayda başla');
    onLeave(stop); root.append(time, btn, res);
  } });

T({ id: 'seslendir', cat: 'ses', t: 'Metinden Sese', d: 'Cihazın ses motoruyla metni okur',
  ui(root) {
    const ta = h('textarea', { rows: 6, placeholder: 'Okunacak metin', 'aria-label': 'Metin' }), lang = h('select', { 'aria-label': 'Dil' }, h('option', { value: 'tr-TR' }, 'Türkçe'), h('option', { value: 'en-US' }, 'İngilizce'));
    if (UI_LANG === 'en') lang.value = 'en-US';
    const stop = () => window.Android ? window.Android.stopSpeaking() : window.speechSynthesis && speechSynthesis.cancel();
    onLeave(stop);
    root.append(ta, lang, h('button', { class: 'go', onclick: () => {
      if (!ta.value.trim()) return toast('Metin yazın');
      stop();
      if (window.Android) { if (!window.Android.speak(ta.value.slice(0, 3900), lang.value)) toast('Ses motoru hazır değil veya bu dil yüklü değil.'); return; }
      if (!window.speechSynthesis) return toast('Bu tarayıcı seslendirmeyi desteklemiyor.');
      const u = new SpeechSynthesisUtterance(ta.value); u.lang = lang.value; speechSynthesis.speak(u);
    } }, 'Oku'), h('button', { class: 'sec', onclick: stop }, 'Durdur'));
  } });
