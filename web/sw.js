// Çevrimdışı önbellek: kabuk baştan, kütüphaneler ilk kullanımda
const V='alet-v10', F=["./", "index.html", "style.css", "icon.png", "vendor/fonts/archivo-latin-wdth-normal.woff2", "vendor/fonts/archivo-latin-ext-wdth-normal.woff2", "manifest.webmanifest", "js/icons.js", "js/i18n.js", "js/core.js", "js/more.js", "js/pdf.js", "js/pdfui.js", "js/image.js", "js/scan.js", "js/design.js", "js/media.js", "js/text.js", "js/extra.js"];
self.addEventListener('install',e=>e.waitUntil(caches.open(V).then(c=>c.addAll(F)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n!==V).map(n=>caches.delete(n)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{if(e.request.method==='GET')e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(r=>r||fetch(e.request).then(n=>{if(n.ok){const k=n.clone();caches.open(V).then(c=>c.put(e.request,k))}return n})))});
