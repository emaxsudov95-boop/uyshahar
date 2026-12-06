// Sensey City — ilovani kompyuter/telefonga o'rnatish uchun minimal service worker.
// Fayllar keshlanmaydi (har doim eng yangi versiya ochiladi); internet bo'lmasa — tushunarli xabar.
const OFFLINE = `<!doctype html><html lang="uz"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Sensey City</title><body style="margin:0;height:100vh;display:flex;align-items:center;justify-content:center;background:#191B1F;color:#f1efe8;font-family:system-ui,sans-serif;text-align:center">
<div><img src="icons/icon-192.png" width="96" height="96" style="border-radius:22px" alt=""><h1 style="font-weight:600;margin:18px 0 6px">Internet yo'q</h1>
<p style="color:#9a988f;margin:0 0 18px">Sensey City onlayn ishlaydi — internetga ulanib, qayta urinib ko'ring.</p>
<button onclick="location.reload()" style="background:#e83e8c;color:#fff;border:0;border-radius:999px;padding:10px 22px;font-size:15px;cursor:pointer">Qayta urinish</button></div></body></html>`;

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open('sc-offline-v1').then((c) => c.add('icons/icon-192.png')).catch(() => {}));
});
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  // faqat sahifa ochilishini kuzatamiz; qolgan so'rovlar (3D modellar, API) to'g'ridan-to'g'ri ketadi
  if (e.request.mode !== 'navigate') {
    if (e.request.url.endsWith('icons/icon-192.png')) e.respondWith(caches.match(e.request).then((r) => r || fetch(e.request)));
    return;
  }
  e.respondWith(fetch(e.request).catch(() => new Response(OFFLINE, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })));
});
