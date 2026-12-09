// Gjør appen installerbar (hjemskjermen) og leverer alltid ETT HELT SETT filer (jobb 1405). Bare appens egne filer lagres –
// aldri svar fra serveren (kundedata går rett til Supabase, forbi denne).
//  - Ved installering hentes hele settet for versjonen (lista under, med hash av hver fil). Mangler én fil, eller er en fil fra
//    en annen versjon (utlegging som pågår), avbrytes installeringen: den forrige versjonen blir stående, hel.
//  - Siden får filene fra lageret for versjonen (lager først), så ny app.js aldri blandes med gammel data.js.
//  - En ny versjon tas i bruk når siden ber om det («Ny versjon – trykk for å oppdatere», js/oppdatering.js), eller når
//    ingen fane bruker appen lenger. versjon.json hentes alltid fra nettet.
// Versjonen og fillista settes inn ved bygging/servering (verktoy/stempel.mjs).
const VERSJON = 'f31227772c97';
const FILER = Object.assign(Object.create(null), {"firma/radoninspektoren/logo-hvit.png":"971339d2ff1123d1","firma/radoninspektoren/logo.png":"4ee8921ee2ef4935","ikoner/apple-touch-icon.png":"ad1b43318818b28c","ikoner/ikon-192.png":"e901849a6e2969f7","ikoner/ikon-512.png":"3f08a458393a0ca7","ikoner/ikon-maskable-512.png":"9728fa2ac44e54cb","index.html":"7bd8f8803f7850a9","js/ansatte.js":"8bab65f83d9e7c5c","js/api.js":"a4533719f514bba4","js/app.js":"c0a0437deabc2877","js/avtaledialog.js":"8ca8a3adc129aece","js/avvik.js":"97474c83c7baf6e7","js/bil.js":"8b0913204adc6acf","js/bildefil.js":"f5255c825dbb96bb","js/bildeko.js":"53a06d6da7367e7b","js/bildelogikk.js":"d360ab3763a0f390","js/bilder.js":"de56855b3970e77a","js/billogikk.js":"dba958eceff2ed08","js/claude.js":"619bc672474f2dc4","js/config.js":"f2f4549a23fd0caf","js/data.js":"8581e86da7bbdb23","js/eksportlogikk.js":"e3a63ac9429e7f55","js/feillogikk.js":"29af9df1c678f98d","js/firma.js":"92a3ada8372497ba","js/flett.js":"d550bb711572d831","js/godtatt.js":"2552a6c3ef8af6bd","js/importer.js":"04a2aee6a674b3a3","js/kalender.js":"886bfa030e3fdfe2","js/kunder.js":"465b4685c0db713d","js/kundeside.js":"73fa15c3ee878299","js/maler.js":"b4fd892a347b0efd","js/mindag.js":"3631e3ac24eb1334","js/notat.js":"a299c21f9de3a7e2","js/notatlogikk.js":"8554e9f6e99d8894","js/oktlogikk.js":"95864516e05fe77f","js/oppdatering.js":"ac43ca182d66747b","js/oversikt.js":"3091eb3907ce15da","js/pdf.js":"461ce1e605886e11","js/regnskap.js":"998585166b87ce4e","js/sjekkliste.js":"89944292b1cf4932","js/sjekklogikk.js":"1105a5542840f5b8","js/skjema.js":"20e33d5714acd16b","js/start.js":"825f19899dc0eb1b","js/talestopp.js":"9d20e163c300c430","js/tema.js":"8aa2b7b3409ad560","js/temalogikk.js":"03bc06b8083479d9","js/tid.js":"f18a64b6e24af3a1","js/tilbud.js":"a97719f2614b1445","js/tilbudlogikk.js":"d4aec507d53a901a","js/tilbudskjema.js":"d633b48ce81389c2","js/tilbudvis.js":"f637733d4b46cd29","js/tus.js":"29ea75b5baca11e4","js/typer.js":"795e9381767ded18","js/ui.js":"bdd2859e09bed34d","js/ulagret.js":"9af490e327a17339","js/utboks.js":"6fdd38af4e2d73f5","js/xlsx.js":"63d49ed2b1752ae3","js/zip.js":"dac676a5fb8b2464","manifest.webmanifest":"6cc85ade5107602b","stil.css":"563d7d98b265a759","t.html":"88e014c4a67e0a78","js/versjon.js":"e3348c34679ad6d9"});
const LAGER = `skall-${VERSJON}`;
const KOMPLETT = '__komplett'; // står i lageret bare når hele settet er hentet og sjekket

const rot = new URL('./', self.location).href;
const relFor = (url) => {
  const u = new URL(url);
  if (u.origin !== self.location.origin || !u.href.startsWith(rot)) return null;
  const rel = decodeURIComponent(u.pathname.slice(new URL(rot).pathname.length));
  return rel === '' ? 'index.html' : rel;
};

async function hash(buf) {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', buf));
  return [...d].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 16);
}

async function hentEn(rel) {
  for (let forsok = 0; ; forsok++) {
    try {
      // Tidsgrense per fil: på dårlig nett skal installeringen gi opp (og prøves igjen senere), ikke henge.
      const stopp = new AbortController();
      const tid = setTimeout(() => stopp.abort(), 15_000);
      let data; let svar;
      try {
        svar = await fetch(new URL(rel, rot), { cache: 'no-store', credentials: 'same-origin', signal: stopp.signal });
        if (!svar.ok) throw new Error(`${rel}: ${svar.status}`);
        data = await svar.arrayBuffer();
      } finally { clearTimeout(tid); }
      if (await hash(data) !== FILER[rel]) throw new Error(`${rel}: annen versjon`);
      return [rel, data, svar.headers.get('Content-Type') ?? 'application/octet-stream'];
    } catch (e) {
      if (forsok >= 2) throw e;
      await new Promise((r) => setTimeout(r, 800 * (forsok + 1)));
    }
  }
}

async function hentAlt() {
  const lager = await caches.open(LAGER);
  if (await lager.match(KOMPLETT)) return;
  const rels = Object.keys(FILER);
  const hentet = [];
  // Seks om gangen; alt hentes og sjekkes FØR noe legges i lageret.
  for (let i = 0; i < rels.length; i += 6) hentet.push(...await Promise.all(rels.slice(i, i + 6).map(hentEn)));
  for (const [rel, data, type] of hentet) await lager.put(new URL(rel, rot).href, new Response(data, { headers: { 'Content-Type': type } }));
  await lager.put(KOMPLETT, new Response(VERSJON));
}

self.addEventListener('install', (e) => {
  e.waitUntil(hentAlt().catch(async (feil) => { await caches.delete(LAGER); throw feil; }));
});

self.addEventListener('message', (e) => {
  if (e.data === 'aktiver') self.skipWaiting();
  else if (e.data === 'versjon') e.ports[0]?.postMessage(VERSJON);
});

self.addEventListener('activate', (e) => {
  // Eldre versjoner (og lageret fra før jobb 1405) tas bort. Fanene som var åpne, har alt lastet modulene sine.
  e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n !== LAGER && /^(skall-|ri-skall-)/.test(n)).map((n) => caches.delete(n)))));
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const rel = relFor(e.request.url);
  if (rel == null) return; // Supabase o.l.: rett til nettet, aldri lagret
  if (rel === 'versjon.json') { e.respondWith(fetch(e.request, { cache: 'no-store' })); return; }
  const navigering = e.request.mode === 'navigate';
  const nokkel = FILER[rel] ? rel : navigering ? 'index.html' : null;
  if (!nokkel) return; // ikke en del av appen: vanlig nett
  e.respondWith((async () => {
    const lager = await caches.open(LAGER);
    if (await lager.match(KOMPLETT)) {
      const m = await lager.match(new URL(nokkel, rot).href);
      if (m && !(navigering && !FILER[rel])) return m;
      if (m && navigering) return fetch(e.request).catch(() => m); // ukjent side i appen: nettet først, ellers appen
    }
    return fetch(e.request);
  })());
});
