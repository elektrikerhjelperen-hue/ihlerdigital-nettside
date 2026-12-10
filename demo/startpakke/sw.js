// Gjør appen installerbar (hjemskjermen) og leverer alltid ETT HELT SETT filer (jobb 1405). Bare appens egne filer lagres –
// aldri svar fra serveren (kundedata går rett til Supabase, forbi denne).
//  - Ved installering hentes hele settet for versjonen (lista under, med hash av hver fil). Mangler én fil, eller er en fil fra
//    en annen versjon (utlegging som pågår), avbrytes installeringen: den forrige versjonen blir stående, hel.
//  - Siden får filene fra lageret for versjonen (lager først), så ny app.js aldri blandes med gammel data.js.
//  - En ny versjon tas i bruk når siden ber om det («Ny versjon – trykk for å oppdatere», js/oppdatering.js), eller når
//    ingen fane bruker appen lenger. versjon.json hentes alltid fra nettet.
// Lagernavnet «skall-<versjon>» er likt for alle firma, men Cache Storage er per opphav og sti-scope (hver app har egen scope): to firma
// på samme vert i ulike mapper får hvert sitt lager og kolliderer ikke på innhold. (localStorage-nøklene har firmaets `lager`, B7.)
// Versjonen og fillista settes inn ved bygging/servering (verktoy/stempel.mjs).
const VERSJON = '966788dc8fd1';
const FILER = Object.assign(Object.create(null), {"firma/ihler-startpakke/ihler-digital-logo-lys.svg":"1ef659ad7b5223c7","firma/ihler-startpakke/ihler-digital-logo-mork.svg":"37731b9a997e37c3","firma/ihler-startpakke/logo-mork.svg":"839c1b6ebabc9c40","firma/ihler-startpakke/logo.svg":"782c7647b350f5d1","firma/ihler-startpakke/skrift/bigshoulders.woff2":"043eb3be4c96c91d","firma/ihler-startpakke/skrift/martianmono.woff2":"447be01c1ba99c08","firma/ihler-startpakke/skrift/schibsted-kursiv.woff2":"48affeb942c8bf33","firma/ihler-startpakke/skrift/schibsted.woff2":"bc9f31212248e1a6","firma/ihler-startpakke/standard-logo-mork.svg":"26be46d7ba0d75b6","firma/ihler-startpakke/standard-logo.svg":"60b3f323b69f6c84","ikoner/apple-touch-icon.png":"87bc4f88c237a0ce","ikoner/ikon-192.png":"51858e3448069072","ikoner/ikon-512.png":"80e0397f5e0e0a4b","ikoner/ikon-maskable-512.png":"bdf69e5f376b53e9","index.html":"c2f6ccfbb39c7691","js/adresselogikk.js":"4da793ae72bebd0d","js/adresseoppslag.js":"b376d2a8af35c455","js/ansatte.js":"829c0993bbafa806","js/api.js":"ec6f1b393faacb6e","js/app.js":"59bb4d9abd1a9ffb","js/avtaledialog.js":"224aa9f5c049ec42","js/avvik.js":"97474c83c7baf6e7","js/basekrav.js":"e266234f3d51a278","js/baselogikk.js":"90c0f20bb12e3990","js/bil.js":"4fe317be883fdb21","js/bildefil.js":"f5255c825dbb96bb","js/bildeko.js":"53a06d6da7367e7b","js/bildelogikk.js":"d360ab3763a0f390","js/bilder.js":"47892a6c5de28b36","js/billogikk.js":"a590851c4fddc9b1","js/claude.js":"ca634d54f3002e03","js/config.js":"48d95c799968a4a4","js/data.js":"503ec133a1d124af","js/demo.js":"5e3f1b37bfb78348","js/demologikk.js":"8424f9a7c2433d97","js/eksportlogikk.js":"e9fdaa283da11d07","js/feillogikk.js":"391b27d0b8a95e84","js/firma.js":"e84c754677d6a173","js/flett.js":"d550bb711572d831","js/godtatt.js":"2552a6c3ef8af6bd","js/importer.js":"04a2aee6a674b3a3","js/kalender.js":"d51782e057c64eb9","js/kunder.js":"9368a45e0fd5736b","js/kundeside.js":"bd188f0f7ff35c65","js/maler.js":"b4fd892a347b0efd","js/mindag.js":"1576484fefd17fef","js/notat.js":"d756152489c8dbb7","js/notatlogikk.js":"282445f0902c7b4a","js/oktlogikk.js":"95864516e05fe77f","js/oppdatering.js":"ac43ca182d66747b","js/oversikt.js":"6a859623d63b3adb","js/pdf.js":"e8269a79c527e250","js/regnskap.js":"37218bec0b8352fb","js/sjekkliste.js":"7de174661658e726","js/sjekklogikk.js":"c891a6d9514b1901","js/skjema.js":"1209d107eafd5c1f","js/start.js":"825f19899dc0eb1b","js/taleretting.js":"07d5327080473946","js/talestopp.js":"9d20e163c300c430","js/tema.js":"8aa2b7b3409ad560","js/temalogikk.js":"fe9847d25251f494","js/tid.js":"ad78086cd83afa62","js/tilbake.js":"9b878581fbe8abf9","js/tilbud.js":"4b02b94072855057","js/tilbudlogikk.js":"1d088e457b649522","js/tilbudskjema.js":"51fc43c08b50101c","js/tilbudvis.js":"bd346d7981e7384e","js/tus.js":"29ea75b5baca11e4","js/typer.js":"8805a625c05300a8","js/ui.js":"a400718144bb1122","js/ulagret.js":"6eeb65545c2ae824","js/utboks.js":"6fdd38af4e2d73f5","js/xlsx.js":"63d49ed2b1752ae3","js/zip.js":"dac676a5fb8b2464","manifest.webmanifest":"37ef2048f37ee2e0","stil.css":"3c29844a5d08ed3d","t.html":"b63e5f76a2d25497","js/versjon.js":"addbbb78fa02cad9"});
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
