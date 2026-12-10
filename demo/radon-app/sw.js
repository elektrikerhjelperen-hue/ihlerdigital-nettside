// Gjør appen installerbar (hjemskjermen) og leverer alltid ETT HELT SETT filer (jobb 1405). Bare appens egne filer lagres –
// aldri svar fra serveren (kundedata går rett til Supabase, forbi denne).
//  - Ved installering hentes hele settet for versjonen (lista under, med hash av hver fil). Mangler én fil, eller er en fil fra
//    en annen versjon (utlegging som pågår), avbrytes installeringen: den forrige versjonen blir stående, hel.
//  - Siden får filene fra lageret for versjonen (lager først), så ny app.js aldri blandes med gammel data.js.
//  - En ny versjon tas i bruk når siden ber om det («Ny versjon – trykk for å oppdatere», js/oppdatering.js), eller når
//    ingen fane bruker appen lenger. versjon.json hentes alltid fra nettet.
// Versjonen og fillista settes inn ved bygging/servering (verktoy/stempel.mjs).
const VERSJON = '2f97c08a99a7';
const FILER = Object.assign(Object.create(null), {"firma/radoninspektoren/logo-hvit.png":"971339d2ff1123d1","firma/radoninspektoren/logo.png":"4ee8921ee2ef4935","ikoner/apple-touch-icon.png":"ad1b43318818b28c","ikoner/ikon-192.png":"e901849a6e2969f7","ikoner/ikon-512.png":"3f08a458393a0ca7","ikoner/ikon-maskable-512.png":"9728fa2ac44e54cb","index.html":"580502670810cb20","js/adresselogikk.js":"4da793ae72bebd0d","js/adresseoppslag.js":"b376d2a8af35c455","js/ansatte.js":"829c0993bbafa806","js/api.js":"a4533719f514bba4","js/app.js":"daf3c2152715551e","js/avtaledialog.js":"684ddc04b4017a99","js/avvik.js":"97474c83c7baf6e7","js/bil.js":"d559bf4b49f10dca","js/bildefil.js":"f5255c825dbb96bb","js/bildeko.js":"53a06d6da7367e7b","js/bildelogikk.js":"d360ab3763a0f390","js/bilder.js":"47892a6c5de28b36","js/billogikk.js":"a590851c4fddc9b1","js/claude.js":"ca634d54f3002e03","js/config.js":"f2f4549a23fd0caf","js/data.js":"74acb12c117913bf","js/eksportlogikk.js":"453ee5df4120a317","js/feillogikk.js":"29af9df1c678f98d","js/firma.js":"325e34d1a79e995b","js/flett.js":"d550bb711572d831","js/godtatt.js":"2552a6c3ef8af6bd","js/importer.js":"04a2aee6a674b3a3","js/kalender.js":"183846c37184f1ed","js/kunder.js":"9368a45e0fd5736b","js/kundeside.js":"bd188f0f7ff35c65","js/maler.js":"b4fd892a347b0efd","js/mindag.js":"1576484fefd17fef","js/notat.js":"d756152489c8dbb7","js/notatlogikk.js":"282445f0902c7b4a","js/oktlogikk.js":"95864516e05fe77f","js/oppdatering.js":"ac43ca182d66747b","js/oversikt.js":"6a859623d63b3adb","js/pdf.js":"bf8c396cea874098","js/regnskap.js":"37218bec0b8352fb","js/sjekkliste.js":"7de174661658e726","js/sjekklogikk.js":"c891a6d9514b1901","js/skjema.js":"1209d107eafd5c1f","js/start.js":"825f19899dc0eb1b","js/taleretting.js":"07d5327080473946","js/talestopp.js":"9d20e163c300c430","js/tema.js":"8aa2b7b3409ad560","js/temalogikk.js":"03bc06b8083479d9","js/tid.js":"ad78086cd83afa62","js/tilbake.js":"9b878581fbe8abf9","js/tilbud.js":"4b02b94072855057","js/tilbudlogikk.js":"0201deae7fc66917","js/tilbudskjema.js":"265a6f3669ac7d28","js/tilbudvis.js":"bd346d7981e7384e","js/tus.js":"29ea75b5baca11e4","js/typer.js":"795e9381767ded18","js/ui.js":"a400718144bb1122","js/ulagret.js":"6eeb65545c2ae824","js/utboks.js":"6fdd38af4e2d73f5","js/xlsx.js":"63d49ed2b1752ae3","js/zip.js":"dac676a5fb8b2464","manifest.webmanifest":"6cc85ade5107602b","stil.css":"7b6311e5e7c08ae7","t.html":"88e014c4a67e0a78","js/versjon.js":"5124fcf8ff3b215c"});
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
