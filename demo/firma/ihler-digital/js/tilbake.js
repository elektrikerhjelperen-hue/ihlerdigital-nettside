// Tilbake-knappen (jobb 1406, funn M6): én felles løsning for alle dialoger og bil-modus.
//  - Mens en dialog (eller et steg i bil-modus) er åpen, ligger det én ekstra oppføring i nettleserens historikk. Tilbake (Android-
//    knappen, sveip i nettleseren, Alt+← på PC) tar den bort, og vi lukker den øverste dialogen i stedet for å forlate siden eller
//    bytte fane bak dialogen. Lukkes dialogen med en knapp (eller Esc), tas oppføringen bort igjen, så historikken er som før.
//  - Er noe skrevet og ikke lagret i dialogen, spør vi først: «Forkaste endringene?» (felles vakt, ulagret.js). Dialoger som spør
//    selv (tilbudet, skjema) har data-tilbake="selv" og får bare sitt eget spørsmål. Samme spørsmål når Esc eller Androids egen
//    tilbake-håndtering (CloseWatcher i Chrome) vil lukke en dialog med ulagret tekst.
//  - På første skjerm i appen (ingen fane å gå tilbake til): er noe ulagret eller ikke sendt, ligger det også en oppføring, og
//    tilbake spør «Noe er ikke lagret» før appen forlates. Ellers går tilbake ut som vanlig.
// Bare historikken i minnet (history.state): ingenting lagres på enheten.
import { skjemaer, noeUlagret, beskriv, slippLukking } from './ulagret.js';
import { bekreft } from './ui.js';

const ID = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`; // våre oppføringer i denne sideinnlastingen
const lag = []; // steg som ikke er dialoger (bil-modus): { navn, lukk, ulagret, nr }
const apnet = new Map(); // åpen dialog → nr (rekkefølgen de ble åpnet i; øverst = høyest)
let teller = 0;
let egne = 0; // våre egne history.back() som ikke har kommet fram ennå
let sporPagar = false; // «Noe er ikke lagret – gå ut?» står: ingen ny oppføring imens
let slippSide = false; // svart «Gå ut likevel»: neste tilbake går ut (til noe nytt skrives)
let iEgenAvbryt = false;
let forrige = null; // tilstanden til oppføringen vi står på
let startet = false;

const var_ = (s) => (s && typeof s === 'object' && s.gm === ID ? s : null);

/** Et steg som ikke er en dialog (bil-modus): tilbake kaller lukk() (etter spørsmål hvis ulagret()). Gir en funksjon som tar det bort. */
export function leggTilLag({ navn = '', lukk, ulagret = () => false, tekst = null }) {
  const l = { navn, lukk, ulagret, tekst, nr: ++teller };
  lag.push(l);
  planlegg();
  return () => { const i = lag.indexOf(l); if (i >= 0) { lag.splice(i, 1); planlegg(); } };
}

/** Det øverste som er åpent: { d } (dialog) eller et lag, eller null. */
function topp() {
  const doc = globalThis.document;
  if (!doc) return null;
  for (const d of [...apnet.keys()]) if (!d.open || !d.isConnected) apnet.delete(d);
  for (const d of doc.querySelectorAll('dialog[open]')) if (!apnet.has(d)) apnet.set(d, ++teller);
  let best = null;
  for (const [d, nr] of apnet) if (!best || nr > best.nr) best = { d, nr };
  for (const l of lag) if (!best || l.nr > best.nr) best = l;
  return best;
}

let planlagt = false;
function planlegg() {
  if (planlagt || !startet) return;
  planlagt = true;
  Promise.resolve().then(synk);
}

/** Holder historikken i takt: én vakt-oppføring når noe er åpent (eller ulagret på første skjerm), ellers ingen. */
function synk() {
  planlagt = false;
  if (!startet || egne || sporPagar) return;
  let s = var_(history.state);
  if (!s) { // noen har byttet ut tilstanden (replaceState) på oppføringen vi står på: samme dybde som før
    // Ny adresse (location.hash satt rett etter at en dialog ble lukket, før popstate har kommet): en ny oppføring, ikke vakten.
    if (forrige && forrige.url !== location.href) merkNy();
    else history.replaceState({ gm: ID, dybde: forrige?.dybde ?? 0, vakt: forrige?.vakt ?? false, url: location.href }, '');
    s = var_(history.state); forrige = s;
  }
  const forste = (s?.dybde ?? 0) === 0;
  const trenger = !!topp() || (forste && !slippSide && noeUlagret());
  if (trenger && !s.vakt) {
    history.pushState({ gm: ID, dybde: s.dybde, vakt: true, url: location.href }, '', location.href);
    forrige = var_(history.state);
  } else if (!trenger && s.vakt) {
    egne++;
    history.back();
  }
}

/** En oppføring vi ikke har sett (location.hash = … la den til): ett steg dypere enn den forrige. */
function merkNy() {
  const dybde = forrige ? forrige.dybde + 1 : 0;
  history.replaceState({ gm: ID, dybde, vakt: false, url: location.href }, '');
  forrige = var_(history.state);
}

function vedPopstate(e) {
  const s = var_(e.state);
  if (egne) { egne--; if (s) forrige = s; else merkNy(); planlegg(); return; }
  const fra = forrige;
  if (!s) { merkNy(); planlegg(); return; } // ny fane (location.hash): ikke et trykk på tilbake
  forrige = s;
  // Tilbake fra vakt-oppføringen til siden under (samme dybde): lukk det øverste i stedet.
  if (fra?.vakt && !s.vakt && s.dybde === fra.dybde) { tilbake().catch((x) => console.error(x)); return; }
  planlegg();
}

const forkast = (navn, tekst = null) => bekreft('Forkaste endringene?', tekst ?? `Det du har skrevet${navn ? ` i ${navn}` : ''}, blir borte.`, 'Forkast', 'Fortsett å skrive', { fare: true });
const navnI = (d) => skjemaer(d).map((n) => `«${n}»`).join(' og ');
const sporSelv = (d) => d.dataset?.tilbake === 'selv';

/** Lukker dialogen slik Esc gjør (cancel → dialogens egen lukking), uten nytt spørsmål fra oss. */
function avbryt(d) {
  iEgenAvbryt = true;
  let ok;
  try { ok = d.dispatchEvent(new Event('cancel', { cancelable: true })); } finally { iEgenAvbryt = false; }
  if (ok && d.open) d.close();
}

async function lukkOverst(t) {
  if (t.d) {
    const d = t.d;
    if (!sporSelv(d) && skjemaer(d).length && !await forkast(navnI(d))) return;
    if (d.open) avbryt(d);
    return;
  }
  if (t.ulagret?.() && !await forkast(t.navn ? `«${t.navn}»` : '', typeof t.tekst === 'function' ? t.tekst() : t.tekst)) return;
  t.lukk();
}

async function tilbake() {
  const t = topp();
  if (t) { try { await lukkOverst(t); } finally { planlegg(); } return; }
  if (!slippSide && noeUlagret()) {
    sporPagar = true;
    let ja = false;
    try { ja = await bekreft('Noe er ikke lagret', `${beskriv()} blir borte hvis du går ut av appen nå.`, 'Gå ut likevel', 'Bli her', { fare: true }); } finally { sporPagar = false; }
    if (ja) {
      slippSide = true;
      slippLukking(); // nettleseren skal ikke spørre en gang til
      setTimeout(() => slippLukking(false), 3000); // vi er fortsatt her (ingenting å gå tilbake til): vakten på igjen
      history.back();
      return;
    }
    planlegg();
    return;
  }
  history.back(); // ingenting å lukke eller ta vare på: tilbake som vanlig
}

/** Esc / Androids tilbake-håndtering vil lukke en dialog med ulagret tekst: spør først. */
function vedCancel(ev) {
  const d = ev.target;
  if (iEgenAvbryt || !(d instanceof HTMLDialogElement) || sporSelv(d) || !ev.cancelable) return;
  const navn = navnI(d);
  if (!navn) return;
  ev.preventDefault();
  ev.stopImmediatePropagation();
  forkast(navn).then((ja) => { if (ja && d.open) avbryt(d); });
}

/** app.js kaller denne én gang. */
export function startTilbake() {
  if (startet || !globalThis.history || !globalThis.document) return;
  startet = true;
  const s = var_(history.state);
  if (!s) history.replaceState({ gm: ID, dybde: 0, vakt: false, url: location.href }, '');
  forrige = var_(history.state);
  addEventListener('popstate', vedPopstate);
  addEventListener('hashchange', () => { if (!var_(history.state)) merkNy(); planlegg(); });
  document.addEventListener('cancel', vedCancel, true);
  document.addEventListener('input', () => { slippSide = false; planlegg(); }, true);
  document.addEventListener('change', planlegg, true);
  new MutationObserver(planlegg).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['open', 'hidden'] });
  setInterval(() => { if (!document.hidden) planlegg(); }, 4000); // køer (notat/bilder/lagringer uten nett) gir ingen hendelse når de tømmes
  planlegg();
}
