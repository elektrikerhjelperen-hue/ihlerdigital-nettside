// Gjør appen installerbar (hjemskjermen). Bare appens egne filer mellomlagres – aldri svar fra serveren (kundedata).
// Nett først: nyeste versjon når det er nett, mellomlagret skall når det ikke er det.
const LAGER = 'ri-skall-v3';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n !== LAGER).map((n) => caches.delete(n)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return; // Supabase o.l.: rett til nettet, aldri lagret
  e.respondWith(fetch(e.request).then((svar) => {
    if (svar.ok) { const kopi = svar.clone(); caches.open(LAGER).then((c) => c.put(e.request, kopi)); }
    return svar;
  }).catch(() => caches.match(e.request).then((m) => m ?? caches.match('./index.html'))));
});
