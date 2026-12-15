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
const VERSJON = '0c23a5c4d478';
const FILER = Object.assign(Object.create(null), {"firma/radon/tilbud/godkjent-ansvarsrett-e4fbd669.png":"e4fbd669cf639f51","firma/radon/tilbud/grunn-gode-d105cda4.jpg":"d105cda4ea7eb795","firma/radon/tilbud/grunn-krevende-a39222e3.jpg":"a39222e3535c7b9d","firma/radon/tilbud/logo-117994d5.png":"117994d514b5c943","firma/radon/tilbud/logo-airbuzz-7f5ecc30.png":"7f5ecc30069ccafc","firma/radon/tilbud/logo-mountain-air-af565c31.png":"af565c3182ff8150","firma/radon/tilbud/logo-sunnere-inneklima-6a5c0d2a.png":"6a5c0d2a9e15dd55","firma/radon/tilbud/luftveksler-0e2b3d0a.jpg":"0e2b3d0adc54a70b","firma/radon/tilbud/lunger-065d9aa8.png":"065d9aa812b83d21","firma/radon/tilbud/resultat-maling-d07055f9.jpg":"d07055f90716b399","firma/radon/tilbud/sentralt-godkjent-c2b2199e.png":"c2b2199e7ee41b03","firma/radon/tilbud/servicebiler-0639c5fd.jpg":"0639c5fd2f39891b","firma/radon/tilbud/steg-avkast-09f804c4.jpg":"09f804c44900117d","firma/radon/tilbud/steg-ferdig-0a03c7a0.jpg":"0a03c7a02befa6b4","firma/radon/tilbud/steg-kjerneboring-a14aad2c.jpg":"a14aad2cdeabe9da","firma/radon/tilbud/steg-varmekamera-c2bf7b71.jpg":"c2bf7b71a5f12234","firma/radon/tilbud/teamet-95385b80.jpg":"95385b804d080b80","firma/radoninspektoren/logo-hvit.png":"971339d2ff1123d1","firma/radoninspektoren/logo.png":"4ee8921ee2ef4935","h.html":"aeb90a31f805e6dc","ikoner/apple-touch-icon.png":"ad1b43318818b28c","ikoner/ikon-192.png":"e901849a6e2969f7","ikoner/ikon-512.png":"3f08a458393a0ca7","ikoner/ikon-maskable-512.png":"9728fa2ac44e54cb","index.html":"aedc4ed8b9d9d6d1","js/adresselogikk.js":"eb5f4549beae2f94","js/adresseoppslag.js":"b376d2a8af35c455","js/ansatte.js":"07a4dc8f9e0ac5df","js/api.js":"ec6f1b393faacb6e","js/app.js":"c6d37c5748d5d4e6","js/avtaledialog.js":"2bdc9d262ba67281","js/avvik.js":"9b0f4d5918f2f8d8","js/basekrav.js":"2670a70a1622adbc","js/baselogikk.js":"90c0f20bb12e3990","js/bil.js":"368f5af8e57aed0e","js/bildefil.js":"f5255c825dbb96bb","js/bildeko.js":"53a06d6da7367e7b","js/bildelogikk.js":"d360ab3763a0f390","js/bilder.js":"47892a6c5de28b36","js/billogikk.js":"a590851c4fddc9b1","js/byttfirma.js":"05a6946d54d10b79","js/byttfirmalogikk.js":"d38ed722048bce5f","js/claude.js":"ca634d54f3002e03","js/config.js":"292559cf2e07dcff","js/data.js":"c4aa6d0048249d5f","js/demo.js":"b74b4e7f23448a9a","js/demoinnlogging.js":"35e611e28c6432cb","js/demologikk.js":"8424f9a7c2433d97","js/eksportlogikk.js":"e9fdaa283da11d07","js/feillogikk.js":"391b27d0b8a95e84","js/firma.js":"c056e83048379689","js/flett.js":"0f9f358d49e30c7e","js/fravaer.js":"f43dc683e9209815","js/fravaerlogikk.js":"7ecb758cba8ee0a4","js/godtatt.js":"2552a6c3ef8af6bd","js/henvendelselogikk.js":"99591bf2701c9b76","js/henvendelser.js":"739950e6676473dc","js/henvendelseside.js":"3dbf960728589b5b","js/importer.js":"04a2aee6a674b3a3","js/kalender.js":"fce10d2bee7e281b","js/kalenderlenke.js":"6d8c29b954939856","js/kunder.js":"47740c83b265523b","js/kundeside.js":"fc62de1198e35db9","js/maler.js":"d1b8e577df629ece","js/mindag.js":"bdef4d295268a692","js/notat.js":"25dc7f302f731502","js/notatlogikk.js":"282445f0902c7b4a","js/oktlogikk.js":"95864516e05fe77f","js/oppdatering.js":"ac43ca182d66747b","js/oversikt.js":"4765168bd3e76960","js/paaminnelselogikk.js":"2d389c4b0c68152d","js/paaminnelser.js":"c0524db14b21eae0","js/pdf.js":"6273eb9efecec834","js/regnskap.js":"37218bec0b8352fb","js/sjekkliste.js":"537978db11f8c5f4","js/sjekklogikk.js":"1fa59b7a583d589c","js/skjema.js":"55914f7f8189b97d","js/start.js":"825f19899dc0eb1b","js/taleai.js":"cdfbceef5de96dd7","js/taleretting.js":"07d5327080473946","js/talesjekk.js":"c719c5afc7eb29dd","js/talestopp.js":"9d20e163c300c430","js/talestt.js":"d5aa2544a7aab078","js/tema.js":"d15f8c8039669666","js/temalogikk.js":"64c1d7681f706219","js/tid.js":"32e338036bad091f","js/tilbake.js":"9b878581fbe8abf9","js/tilbud.js":"17ad5aa0f4a2b6d4","js/tilbuddok.js":"3ded58d0c2ee2d7e","js/tilbudlogikk.js":"30de252428fc7c42","js/tilbudmal.js":"10bbc6e0a8de16fa","js/tilbudpdf.js":"bfdc2d209396df92","js/tilbudskjema.js":"0941856e093a5f05","js/tilbudvis.js":"4298fd8f91cf15a0","js/tus.js":"29ea75b5baca11e4","js/typer.js":"8805a625c05300a8","js/ui.js":"37ba0d227fc83cd9","js/ulagret.js":"6eeb65545c2ae824","js/utboks.js":"6fdd38af4e2d73f5","js/xlsx.js":"63d49ed2b1752ae3","js/zip.js":"dac676a5fb8b2464","manifest.webmanifest":"6cc85ade5107602b","stil.css":"835f074c0c5bed97","t.html":"88e014c4a67e0a78","js/versjon.js":"37b999c6e0514200"});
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
