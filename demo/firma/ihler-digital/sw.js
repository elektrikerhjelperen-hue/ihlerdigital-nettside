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
const VERSJON = 'b711d0bf75ee';
const FILER = Object.assign(Object.create(null), {"firma/ihler-digital/logo-mork.svg":"37731b9a997e37c3","firma/ihler-digital/logo.svg":"1ef659ad7b5223c7","firma/ihler-digital/skrift/schibsted-kursiv.woff2":"48affeb942c8bf33","firma/ihler-digital/skrift/schibsted.woff2":"bc9f31212248e1a6","ikoner/apple-touch-icon.png":"1ea420b7fdaaa337","ikoner/ikon-192.png":"66a47cd132df9821","ikoner/ikon-512.png":"d05fcfc518757128","ikoner/ikon-maskable-512.png":"35cc15b374546e87","index.html":"7089837f86605155","js/adresselogikk.js":"a285191ead03ff24","js/adresseoppslag.js":"a62eeb240a68cd3a","js/ansatte.js":"b42d70bd63312920","js/api.js":"e803b6431c796cfe","js/app.js":"0aaf6398b9eefebb","js/avtaledialog.js":"7c33a724b8ba07ec","js/avvik.js":"9b0f4d5918f2f8d8","js/basekrav.js":"c522e636b8a3073e","js/baselogikk.js":"90c0f20bb12e3990","js/bil.js":"a668b34205363825","js/bildefil.js":"f5255c825dbb96bb","js/bildeko.js":"f1ce82323bc40389","js/bildelogikk.js":"d360ab3763a0f390","js/bildepdf.js":"2341a54d12411ebe","js/bilder.js":"d2d97449f1bd4b1a","js/billogikk.js":"86dc89735b5ff92a","js/byttfirma.js":"05a6946d54d10b79","js/byttfirmalogikk.js":"d38ed722048bce5f","js/claude.js":"ca634d54f3002e03","js/config.js":"48d95c799968a4a4","js/data.js":"c1fd9330cc1d0aa0","js/demo.js":"b74b4e7f23448a9a","js/demoinnlogging.js":"35e611e28c6432cb","js/demologikk.js":"8424f9a7c2433d97","js/dokdel.js":"0596f207325b5d2b","js/dokside.js":"24dceb37d5be7bf2","js/dokumentlogikk.js":"58bc906addb85062","js/eksportlogikk.js":"e9fdaa283da11d07","js/feillogikk.js":"391b27d0b8a95e84","js/firma.js":"99d8a0c1617dfd72","js/flett.js":"0f9f358d49e30c7e","js/forside.js":"6277e2c0738af1d0","js/forsidelogikk.js":"ae19da4ad53af299","js/fravaer.js":"f43dc683e9209815","js/fravaerlogikk.js":"7ecb758cba8ee0a4","js/godtatt.js":"2552a6c3ef8af6bd","js/henvendelselogikk.js":"9298279c170b44c6","js/henvendelser.js":"380438922268746e","js/henvendelseside.js":"f3fb122e463918cf","js/importer.js":"64d9615d09d6ff04","js/kalender.js":"0e68fd2ab25fe234","js/kalenderlenke.js":"6d8c29b954939856","js/kunder.js":"943ab23f5f9f6881","js/kundeside.js":"99a313c10b3fba2d","js/maler.js":"d1b8e577df629ece","js/mindag.js":"d28628738254ba51","js/notat.js":"25dc7f302f731502","js/notatlogikk.js":"282445f0902c7b4a","js/oktlogikk.js":"6ae94801911a6cd8","js/oppdatering.js":"ac43ca182d66747b","js/oversikt.js":"38d1469ff9731e8d","js/paaminnelselogikk.js":"2d389c4b0c68152d","js/paaminnelser.js":"c0524db14b21eae0","js/pdf.js":"2afb3fa3fb68a003","js/regnskap.js":"096e7fab4d897306","js/sjekkliste.js":"ea5d43d5a5c56b94","js/sjekklogikk.js":"06a253a04fec2f7b","js/skjema.js":"f625ebae9e3b5737","js/start.js":"825f19899dc0eb1b","js/supportlogikk.js":"cecfc4819c4cc9f9","js/taleai.js":"cdfbceef5de96dd7","js/taleretting.js":"166d8c31a7ac5774","js/talesjekk.js":"7643187844b670ab","js/talestopp.js":"9d20e163c300c430","js/talestt.js":"d5aa2544a7aab078","js/tema.js":"d15f8c8039669666","js/temalogikk.js":"64c1d7681f706219","js/tid.js":"32e338036bad091f","js/tilbake.js":"9b878581fbe8abf9","js/tilbud.js":"d2ae8510f4f6f75a","js/tilbuddok.js":"f1bd667acc8ccdc9","js/tilbudlogikk.js":"a81a111efa702e0e","js/tilbudmal.js":"379d8ce97a2c71be","js/tilbudpdf.js":"bfdc2d209396df92","js/tilbudskjema.js":"9b1a2a41dff5de19","js/tilbudvis.js":"4298fd8f91cf15a0","js/tus.js":"29ea75b5baca11e4","js/typer.js":"8805a625c05300a8","js/ui.js":"37ba0d227fc83cd9","js/ulagret.js":"6eeb65545c2ae824","js/utboks.js":"6fdd38af4e2d73f5","js/xlsx.js":"63d49ed2b1752ae3","js/zip.js":"dac676a5fb8b2464","manifest.webmanifest":"a26d93db2ec303e2","stil.css":"60db0f37d153afae","t.html":"fcf41abe9b1368a8","js/versjon.js":"51e97fe370a1ac97"});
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
