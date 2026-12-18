// «Ny versjon – trykk for å oppdatere» (jobb 1405).
//  - versjon.json på tjeneren sjekkes ved den vanlige oppfriskingen (høyst hvert 30. sekund) og når appen kommer fram igjen.
//    Er den en annen enn versjonen siden kjører (js/versjon.js), står en linje øverst, og service workeren henter hele det
//    nye settet i bakgrunnen (sw.js – hel versjon eller ingen).
//  - Trykk på linja: spør først hvis noe ikke er lagret (ulagret.js), så tas den nye versjonen i bruk og siden lastes på nytt.
//  - Er ingenting ulagret og ingen dialog åpen, oppdateres det av seg selv ved neste sidebytte (når det nye settet er klart).
//  - En serverfunksjon som mangler (PGRST202: appen er eldre enn databasen) gir «Appen er utdatert – trykk for å oppdatere».
import { VERSJON } from './versjon.js';
import { noeUlagret, beskriv, slippLukking } from './ulagret.js';

let nett = null; // nyeste versjon på tjeneren, når den er en annen enn denne
let utdatert = false;
let sist = 0;
let bekreftFn = null; // ui.bekreft (settes av app.js, så denne fila ikke trenger ui.js)
let pagar = false;
let lastetPaNytt = false;
let sistHenting = 0;
let mislykket = 0; // trykk som ikke fikk tatt i bruk den nye versjonen (ustabilt nett, eller webhotellet endrer filene)

const harSw = () => 'serviceWorker' in navigator && location.protocol !== 'file:';
const registrering = async () => (harSw() ? navigator.serviceWorker.getRegistration() : null);

/** Kjører siden en versjon fra bygget (ikke rett fra kildene uten stempel)? */
const stemplet = () => !VERSJON.startsWith('@@');

export function settBekreft(fn) { bekreftFn = fn; }
export const nyVersjonFinnes = () => !!nett || utdatert;

/** Henter versjon.json. force = sjekk nå (appen kom fram igjen), ellers høyst hvert 30. sekund. */
export async function sjekk({ force = false } = {}) {
  if (!stemplet()) return;
  if (!force && Date.now() - sist < 30_000) return;
  sist = Date.now();
  let v = null;
  try {
    const r = await fetch(`versjon.json?t=${Date.now()}`, { cache: 'no-store' });
    if (r.ok) v = (await r.json())?.versjon ?? null;
  } catch { return; } // uten nett: prøv igjen neste gang
  if (!v) return;
  if (v === VERSJON) { // tilbake til versjonen som kjører (angret utlegging): linja bort
    nett = null;
    if (!utdatert) document.getElementById('ny-versjon')?.setAttribute('hidden', '');
    return;
  }
  nett = v;
  visLinje();
  // Hent hele det nye settet nå (så trykket går fort). Feilet et forsøk (ustabilt nett), prøves det igjen – høyst hvert 2. minutt,
  // så en fil som aldri kommer, ikke henter hele settet om og om igjen på mobildata.
  const reg = await registrering();
  if (reg && !reg.waiting && !reg.installing && Date.now() - sistHenting > 120_000) { sistHenting = Date.now(); reg.update().catch(() => {}); }
}

/** Serveren mangler en funksjon appen bruker (PGRST202): appen er eldre (eller nyere) enn databasen. */
export function vedUtdatert() {
  utdatert = true;
  visLinje();
  sjekk({ force: true });
}

function visLinje() {
  let linje = document.getElementById('ny-versjon');
  const tekst = utdatert && !nett ? 'Appen er utdatert – trykk for å oppdatere' : 'Ny versjon – trykk for å oppdatere';
  if (!linje) {
    linje = document.createElement('button');
    linje.type = 'button';
    linje.id = 'ny-versjon';
    linje.className = 'ny-versjon';
    linje.setAttribute('role', 'status');
    linje.addEventListener('click', () => { oppdater(); });
    document.body.prepend(linje);
  }
  linje.textContent = tekst;
  linje.hidden = false;
}

function meldFeil(tekst) {
  const linje = document.getElementById('ny-versjon');
  if (linje) linje.textContent = tekst;
}

/** Venter til service workeren har en versjon klar (ventende eller aktiv og ny), eller til den ga opp. Gir worker | 'aktiv' | null. */
async function klarVersjon(reg, ms) {
  const slutt = Date.now() + ms;
  let forsok = 0;
  for (;;) {
    if (reg.waiting) return reg.waiting;
    if (!reg.installing) {
      // Ingen ny worker: kanskje den aktive allerede er den nye (en annen fane tok den i bruk).
      const aktiv = await versjonTil(reg.active);
      if (aktiv && aktiv !== VERSJON) return 'aktiv';
      // Ellers: be om en ny henting. Et kall som slo seg sammen med en henting som feilet, gir ingenting – prøv igjen.
      if (forsok++ >= 3 || Date.now() > slutt) return null;
      try { await reg.update(); } catch { /* uten nett */ }
      if (!reg.waiting && !reg.installing) await new Promise((r) => setTimeout(r, 500));
      continue;
    }
    if (Date.now() > slutt) return null;
    await new Promise((r) => setTimeout(r, 300));
  }
}

function versjonTil(worker) {
  if (!worker) return Promise.resolve(null);
  return new Promise((ok) => {
    const k = new MessageChannel();
    const t = setTimeout(() => ok(null), 2000);
    k.port1.onmessage = (e) => { clearTimeout(t); ok(e.data); };
    worker.postMessage('versjon', [k.port2]);
  });
}

function lastPaNytt() {
  if (lastetPaNytt) return;
  lastetPaNytt = true;
  slippLukking();
  location.reload();
}

/** Tar den nye versjonen i bruk. stille = av seg selv ved sidebytte: bare når det nye settet alt er hentet, ingen meldinger. */
export async function oppdater({ stille = false } = {}) {
  if (pagar) return;
  let hva = '';
  if (!stille && noeUlagret()) {
    hva = beskriv();
    const ja = await bekreftFn?.('Noe er ikke lagret', `Oppdaterer du nå, blir det du har skrevet borte: ${hva}. Lagre først, eller oppdater senere.`, 'Oppdater likevel', 'Avbryt', { fare: true });
    if (!ja) return;
  }
  pagar = true;
  // Stille: sjekk igjen rett før innlastingen (noe kan være skrevet mens vi ventet på service workeren).
  const last = () => { if (stille && (noeUlagret() || document.querySelector('dialog[open]'))) return false; lastPaNytt(); return true; };
  try {
    const reg = await registrering();
    if (!reg?.active) { last(); return; } // uten service worker: rett fra nettet
    // Har det feilet to ganger (fil som aldri kommer, eller webhotellet endrer filene): last alt helt på nytt fra nettet.
    if (!stille && mislykket >= 2) { await nullstill(); return; }
    if (!stille) meldFeil('Henter ny versjon …');
    const klar = stille ? (reg.waiting ?? null) : await klarVersjon(reg, 60_000);
    if (!klar) {
      if (!stille) {
        mislykket++;
        meldFeil(mislykket >= 2 ? 'Oppdateringen ble ikke ferdig. Trykk for å laste appen helt på nytt.' : 'Oppdateringen ble ikke ferdig. Trykk for å prøve igjen.');
      }
      return;
    }
    if (klar === 'aktiv') { last(); return; }
    if (stille && (noeUlagret() || document.querySelector('dialog[open]'))) return;
    // Skrevet noe nytt mens det nye settet ble hentet: spør på nytt.
    if (!stille && noeUlagret() && beskriv() !== hva) {
      const ja = await bekreftFn?.('Noe er ikke lagret', `Oppdaterer du nå, blir det du har skrevet borte: ${beskriv()}.`, 'Oppdater likevel', 'Avbryt', { fare: true });
      if (!ja) { meldFeil('Ny versjon – trykk for å oppdatere'); return; }
    }
    navigator.serviceWorker.addEventListener('controllerchange', lastPaNytt, { once: true });
    klar.postMessage('aktiver');
    setTimeout(() => { if (!lastetPaNytt && !stille) { mislykket++; meldFeil('Oppdateringen ble ikke ferdig. Trykk for å prøve igjen.'); } }, 10_000);
  } finally {
    pagar = false;
  }
}

/** Siste utvei: ta bort service workeren og appens lagrede filer (aldri kundedata) og hent alt fra nettet. */
async function nullstill() {
  meldFeil('Laster appen på nytt …');
  try {
    (await registrering())?.unregister();
    for (const n of await caches.keys()) if (/^(skall-|ri-skall-)/.test(n)) await caches.delete(n);
  } catch { /* last på nytt uansett */ }
  lastPaNytt();
}

/** Sidebytte (hashchange): ny versjon klar, ingenting ulagret og ingen dialog åpen → oppdater av seg selv. */
export function vedSidebytte() {
  if (!nett || noeUlagret() || document.querySelector('dialog[open]')) return;
  oppdater({ stille: true });
  registrering().then((reg) => { if (reg && !reg.waiting && !reg.installing) reg.update().catch(() => {}); }, () => {}); // klar til neste sidebytte
}

/**
 * Ved oppstart: står en ny versjon klar i service workeren (lagt ut mens appen var lukket, eller siden ble lastet på nytt),
 * tas den i bruk med en gang – ingenting er skrevet ennå. Siden lastes da på nytt én gang.
 */
export async function vedStart() {
  if (!harSw()) return;
  try {
    await navigator.serviceWorker.register('sw.js');
    const reg = await registrering();
    // En annen fane tok i bruk en ny versjon: denne fanen kjører fortsatt den gamle → linja (ikke last på nytt midt i arbeidet).
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (!lastetPaNytt) sjekk({ force: true }); });
    if (reg?.waiting && navigator.serviceWorker.controller && stemplet()) {
      navigator.serviceWorker.addEventListener('controllerchange', lastPaNytt, { once: true });
      reg.waiting.postMessage('aktiver');
    }
  } catch { /* service worker er ikke nødvendig for å bruke appen */ }
}
