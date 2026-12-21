// Tripletex: kunder og prosjekter fra PC-en (jobb 1445, kontrakt FORMAT.md «Prosjekter og kundeendringer»). Modul «ttp», av som
// standard (bryteren «Kunder og prosjekter til Tripletex» under Bedriften, bare installatøren). Av = ingenting nytt vises og ingen
// nye kall går til serveren utover å lese bryteren.
// • Fanen «Prosjekter» på kunden: kundens prosjekter fra serverens hurtigkopi (lesing uten kall til Tripletex, hvert 60. sekund),
//   «Nytt prosjekt» (fast foresporsel_id per forsøk, kø i minnet til serveren har svart, «Usikker – sjekk i Tripletex») og
//   «Send til Tripletex» for navn/adresse/telefon/e-post (bare ved trykk; konflikt: «Endret begge steder»).
// • Regler: ttpregler.js (testet). Ingenting slettes eller tømmes i Tripletex. Alt som er skrevet står bare i minnet (ingen lager).
import { rpc, tripletexFunksjon, ApiFeil } from './api.js';
import { lager, harNivaa, endreKunde } from './data.js';
import { $, el, vis, bekreft, registrerUlagret } from './ui.js';
import { tt, tripletexKoblet, kundeITripletex, hentTripletex } from './dok.js';
import { trim } from './ttfletting.js';
import { erTotrinnFeil, TOTRINN_TEKST } from './feilregler.js';
import {
  FELT_NAVN, endredeFelt, konflikter, prosjektStatus, sorterProsjekter, prosjektTekst,
  feilTekst, forsokStatus, likNavn, nyttForsok, navnFeil, slaaSammen, tolkNyttSvar, tolkNyttFeil, MAKS_NAVN, TEKST,
} from './ttpregler.js';

let kontekst = { tegn: () => {}, gaaTil: () => {} };
export function settOpp(k) { kontekst = { ...kontekst, ...k }; }

export const ttp = {
  finnes: null, oppsett: null, prosjekter: [], foresp: [], hentet: null,
  ko: [], // forsøk som serveren ikke har svart på (bare i minnet): { foresporsel_id, kunde_id, navn, status, opptatt, bekreftet }
  kladd: new Map(), // kunde_id → navn som er skrevet, ikke sendt
  formFeil: new Map(), // kunde_id → feil under skjemaet
  konflikt: new Map(), // kunde_id → { versjon, felt: [{felt, app, tripletex}] }
  arbeider: new Set(), // kunde_id med «Send til Tripletex» på vei
  bytter: false, pingTid: 0, nr: 0,
};
let ansatteDialog = null;
/** Øker bare ved utlogging/bytte (tomTtp): svar som kommer etter det, hører til en annen økt og skal ikke vises (jobb 1552). */
let generasjon = 0;

export function tomTtp() {
  ttp.finnes = null; ttp.oppsett = null; ttp.prosjekter = []; ttp.foresp = []; ttp.hentet = null; ttp.ko = [];
  ttp.kladd.clear(); ttp.formFeil.clear(); ttp.konflikt.clear(); ttp.arbeider.clear(); ttp.bytter = false; ttp.pingTid = 0; ttp.nr++; generasjon++;
}

export const ttpPaa = () => ttp.finnes === true && ttp.oppsett?.paa === true;
const erSjef = () => ttp.oppsett?.kan_endre_oppsett === true;
export const kanLage = () => ttpPaa() && ttp.oppsett?.kan_lage === true;
const kundeRad = (kundeId) => tt.rader.find((r) => r.kunde_id === kundeId && ['ny', 'koblet'].includes(r.valg)) ?? null;

// ---------------------------------------------------------------- henting (ingen kall til Tripletex)

/** Bryteren og lederen (hver gang bedriften åpnes og hvert minutt) og, når på, prosjektene. Kaster ikke nettfeil videre til menyen. */
export async function hentTtp() {
  if (ttp.finnes === false || !lager.bedrift) return;
  const nr = ++ttp.nr; const gen = generasjon;
  let oppsett;
  try {
    oppsett = await rpc('tripletex_prosjekt_oppsett', { p_bedrift: lager.bedrift.id });
  } catch (e) {
    if (e.kode === 'PGRST202') { if (gen !== generasjon) return; ttp.finnes = false; ttp.oppsett = null; return; } // migrering 61 mangler: ingenting vises
    throw e;
  }
  if (nr !== ttp.nr) return;
  ttp.finnes = true; ttp.oppsett = oppsett;
  if (!ttpPaa() || !harNivaa('kunder', 'se')) { ttp.prosjekter = []; ttp.foresp = []; return; }
  const svar = await rpc('tripletex_prosjekter', { p_bedrift: lager.bedrift.id, p_kunde: null });
  if (nr !== ttp.nr) return; // et nyere svar (eller utlogging) har tatt over
  ttp.prosjekter = Array.isArray(svar?.prosjekter) ? svar.prosjekter : [];
  ttp.foresp = Array.isArray(svar?.foresporsler) ? svar.foresporsler : [];
  ttp.hentet = svar?.hentet ?? null;
  // Forsøk serveren har besvart, trenger ikke sendes mer.
  const igjen = new Set(slaaSammen(ttp.ko, ttp.foresp).lokaleIgjen);
  ttp.ko = ttp.ko.filter((l) => igjen.has(l) || l.opptatt); // et forsøk som er på vei akkurat nå, blir i køen
}

/** Ber serveren hente prosjektene fra Tripletex når kundesiden åpnes (høyst én gang i minuttet; «for ofte» er greit). */
export async function pingHent() {
  if (!ttpPaa() || !tripletexKoblet() || Date.now() - ttp.pingTid < 60_000) return;
  ttp.pingTid = Date.now();
  try { await tripletexFunksjon('tripletex-hent', { bedrift_id: lager.bedrift.id, hva: 'prosjekter' }); } catch { /* for_ofte, nett: bruk det serveren har */ }
  await hentTtp().catch(() => {});
}

// ---------------------------------------------------------------- små byggeklosser

const forKunde = (kundeId) => sorterProsjekter(ttp.prosjekter.filter((p) => p.kunde_id === kundeId));
let valgtKart = { liste: null, kart: new Map() };
/** Kundens valgte prosjekt som tekst til kundelista (oppslag bygges én gang per henting). */
export function valgtLinje(kundeId) {
  if (!ttpPaa() || !tripletexKoblet()) return null;
  if (valgtKart.liste !== ttp.prosjekter) valgtKart = { liste: ttp.prosjekter, kart: new Map(ttp.prosjekter.filter((p) => p.valgt && p.kunde_id).map((p) => [p.kunde_id, prosjektTekst(p)])) };
  return valgtKart.kart.get(kundeId) ?? null;
}
const brikke = (kode, tekst) => el('span', { klasse: `brikke ${{ aapent: 'aapen', avsluttet: 'ingen', fjernet: 'ingen', laget: 'ferdig', sender: 'tatt', venter_nett: 'ml-vent', uviss: 'ingen', feil: 'ingen', avbrutt: 'ingen', valgt: 'ferdig' }[kode] ?? ''}`, 'data-status': kode, tekst });

/** Fanen «Prosjekter» på kunden (bare med bryteren på og bedriften koblet). */
export function ttpFaner(k) {
  if (!ttpPaa() || !tripletexKoblet() || !harNivaa('kunder', 'se')) return [];
  return [{ kode: 'prosjekter', tekst: 'Prosjekter', antall: forKunde(k.id).filter((p) => !p.avsluttet && !p.fjernet).length, varsel: false }];
}

function rad(tekst, under, hoyre = []) {
  return el('div', { klasse: 'rad ttp-rad', 'data-test': 'ttp-prosjekt' },
    el('div', { klasse: 'midt' }, el('div', { klasse: 'tekst', tekst }), under ? el('div', { klasse: 'under', tekst: under }) : null),
    el('div', { klasse: 'hoyre' }, ...hoyre));
}

// ---------------------------------------------------------------- fanen

export function prosjektFane(k) {
  const kt = kundeITripletex(k.id);
  const deler = [];
  const fjernet = !!kt?.fjernet;
  if (!kt) {
    deler.push(el('section', { klasse: 'kort ttp-kort', 'data-test': 'ttp-ikke-koblet' },
      el('p', { tekst: TEKST.kunde_ikke_koblet }),
      el('p', { klasse: 'liten', tekst: 'Koble kunden med «Koble til Tripletex» på kundekortet.' })));
  } else if (fjernet) {
    deler.push(el('section', { klasse: 'kort ttp-kort', 'data-test': 'ttp-kunde-fjernet' },
      el('p', {}, brikke('fjernet', 'Fjernet i Tripletex'), ` ${TEKST.kunde_fjernet}. Kunden og prosjektene står igjen her; ingenting er slettet.`)));
  }
  deler.push(prosjektListe(k));
  if (kt && !fjernet) {
    if (kanLage()) deler.push(nyttProsjektKort(k));
    deler.push(endringKort(k, kt));
  }
  if (!kanLage()) deler.push(el('p', { klasse: 'liten', 'data-test': 'ttp-les', tekst: 'Du ser prosjektene. Bare installatør og kontor kan lage prosjekter og sende endringer til Tripletex.' }));
  return deler;
}

function prosjektListe(k) {
  const liste = forKunde(k.id);
  const { rader: f } = slaaSammen(ttp.ko.filter((x) => x.kunde_id === k.id), ttp.foresp.filter((x) => x.kunde_id === k.id));
  const iListe = new Set(liste.map((p) => p.tripletex_id));
  const forsok = f.filter((x) => !(['laget', 'avbrutt'].includes(x.status) && (x.prosjekt?.tripletex_id == null || iListe.has(x.prosjekt.tripletex_id))));
  const kort = el('section', { klasse: 'kort ttp-kort', 'data-test': 'ttp-liste' }, el('h2', { tekst: 'Prosjekter' }));
  for (const x of forsok) kort.append(forsokRad(k, x));
  for (const p of liste) {
    const s = prosjektStatus(p);
    kort.append(rad(prosjektTekst(p) || 'Uten navn', p.laget_her ? 'Laget fra Elektrikerhjelpen' : null,
      [brikke(s.kode, s.tekst), p.valgt ? brikke('valgt', 'valgt') : null]));
  }
  if (!liste.length && !forsok.length) {
    kort.append(el('div', { klasse: 'tom', 'data-test': 'ttp-ingen', tekst: ttp.hentet ? 'Ingen prosjekter på kunden i Tripletex.' : 'Prosjektene hentes fra Tripletex …' }));
  }
  if (ttp.hentet) kort.append(el('p', { klasse: 'liten', 'data-test': 'ttp-hentet', tekst: `Sist hentet fra Tripletex ${new Date(ttp.hentet).toLocaleTimeString('nb', { hour: '2-digit', minute: '2-digit' })}` }));
  return kort;
}

function forsokRad(k, x) {
  const finnes = ttp.ko.find((q) => q.foresporsel_id === x.foresporsel_id);
  const opptatt = !!(x.opptatt || finnes?.opptatt);
  const s = opptatt ? { kode: 'sender', tekst: 'Sender …' } : forsokStatus(x);
  const knapper = [];
  if (x.status === 'uviss' && kanLage()) {
    knapper.push(el('button', { type: 'button', klasse: 'knapp liten-knapp', 'data-test': 'ttp-prov-igjen', disabled: opptatt, tekst: 'Prøv igjen', onclick: () => provIgjen(k, x, false) }));
    if (x.feil_kode !== 'sok_feilet') knapper.push(el('button', { type: 'button', klasse: 'knapp fare liten-knapp', 'data-test': 'ttp-lag-likevel', disabled: opptatt, tekst: 'Jeg har sjekket – lag likevel', onclick: () => provIgjen(k, x, true) }));
    knapper.push(el('button', { type: 'button', klasse: 'knapp liten-knapp', 'data-test': 'ttp-avslutt', disabled: opptatt, tekst: 'Den finnes – avslutt', onclick: () => avslutt(k, x) }));
  } else if (x.status === 'feil' && kanLage()) {
    knapper.push(el('button', { type: 'button', klasse: 'knapp liten-knapp', 'data-test': 'ttp-prov-igjen', disabled: opptatt, tekst: 'Prøv igjen', onclick: () => provIgjen(k, x, false) }));
  }
  const under = x.status === 'uviss' ? 'Sjekk i Tripletex om prosjektet ble laget før du prøver igjen. Det lages aldri to av seg selv.'
    : x.status === 'feil' ? 'Prosjektet ble ikke laget.' : finnes?.status === 'venter_nett' ? 'Sendes av seg selv når nettet er tilbake. Det lages bare ett.' : null;
  const r = rad(x.navn, under, [brikke(s.kode, s.tekst), ...knapper]);
  r.dataset.status = s.kode; r.dataset.test = 'ttp-forsok';
  return r;
}

// ---------------------------------------------------------------- nytt prosjekt

function nyttProsjektKort(k) {
  const navn = el('input', { type: 'text', id: 'ttp-navn', maxlength: String(MAKS_NAVN), value: ttp.kladd.get(k.id) ?? '', placeholder: 'F.eks. Bad 2. etg', autocomplete: 'off', 'data-test': 'ttp-navn', 'aria-label': 'Prosjektets navn', enterkeyhint: 'done' });
  navn.addEventListener('input', () => { ttp.kladd.set(k.id, navn.value); ttp.formFeil.delete(k.id); });
  const leder = ttp.oppsett?.prosjektleder;
  const mangler = !leder;
  const lag = () => lagProsjekt(k, navn);
  const knapp = el('button', { type: 'button', klasse: 'hoved', 'data-test': 'ttp-lag', tekst: 'Lag prosjekt', disabled: mangler, onclick: lag });
  navn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); lag(); } });
  const feil = ttp.formFeil.get(k.id);
  return el('section', { klasse: 'kort ttp-kort', 'data-test': 'ttp-nytt' },
    el('h2', { tekst: 'Nytt prosjekt' }),
    el('div', { klasse: 'kk-felt' }, el('label', { for: 'ttp-navn', tekst: 'Navn' }), navn),
    el('p', { klasse: 'liten', 'data-test': 'ttp-leder', tekst: leder ? `Prosjektleder ${leder.navn} (standard)` : TEKST.mangler_prosjektleder }),
    feil ? el('p', { klasse: 'feil', role: 'alert', 'data-test': 'ttp-feil', tekst: feil }) : null,
    el('div', { klasse: 'knapper' }, knapp),
    el('p', { klasse: 'liten', tekst: 'Prosjektet lages i Tripletex og blir kundens valgte prosjekt. Navnet kan senere bare endres i Tripletex.' }));
}

function lagProsjekt(k, navnEl) {
  const feil = navnFeil(navnEl.value);
  if (feil) { ttp.formFeil.set(k.id, feil); kontekst.tegn(); return; }
  if (!ttp.oppsett?.prosjektleder) { ttp.formFeil.set(k.id, TEKST.mangler_prosjektleder); kontekst.tegn(); return; }
  // Dobbelttrykk: er samme navn allerede på vei for kunden, brukes det forsøket (samme id), aldri et nytt.
  let f = ttp.ko.find((q) => q.kunde_id === k.id && likNavn(q.navn) === likNavn(navnEl.value));
  if (!f) { f = nyttForsok({ kundeId: k.id, navn: navnEl.value }); ttp.ko.push(f); }
  ttp.kladd.delete(k.id); ttp.formFeil.delete(k.id);
  navnEl.blur(); // ellers venter hovedfeltet med å tegnes på nytt mens markøren står i feltet
  kontekst.tegn();
  sendNytt(f);
}

/** Sender forsøket (samme foresporsel_id hver gang). Nett borte/5xx: blir stående i køen og prøves igjen med samme id. */
async function sendNytt(f, { sjekket = false } = {}) {
  if (f.opptatt) return;
  f.opptatt = true;
  const bedrift = lager.bedrift?.id;
  const gen = generasjon;
  // Svaret kan komme etter at bedriften er byttet eller noen har logget ut (og en annen inn i samme bedrift): da vises ingenting.
  const sammeBedrift = () => gen === generasjon && lager.bedrift?.id === bedrift;
  if (sjekket) f.bekreftet = true;
  if (f.status !== 'venter_nett') f.status = 'sender';
  kontekst.tegn();
  try {
    const svar = await tripletexFunksjon('tripletex-kunde', {
      bedrift_id: lager.bedrift.id, kunde_id: f.kunde_id, hva: 'nytt_prosjekt', foresporsel_id: f.foresporsel_id, navn: f.navn,
      ...(f.bekreftet ? { bekreftet_sjekket: true } : {}),
    });
    ttp.ko = ttp.ko.filter((q) => q !== f); // serveren har svart: den eier forsøket nå
    if (!sammeBedrift()) return;
    const t = tolkNyttSvar(svar, f.navn);
    vis(t.melding, { feil: t.feil, ms: 10_000 });
    await hentTtp().catch(() => {});
  } catch (e) {
    const t = e instanceof ApiFeil ? tolkNyttFeil(e) : { type: 'nett' };
    if (!sammeBedrift()) { ttp.ko = ttp.ko.filter((q) => q !== f); return; }
    if (t.type === 'nett' || ['opptatt', 'for_ofte'].includes(t.kode)) {
      f.status = 'venter_nett'; // samme id prøves igjen (opptatt: et forsøk kan være i gang; ingenting er avvist for godt)
      vis('Fikk ikke kontakt. Prosjektet sendes av seg selv når nettet er tilbake, og lages bare én gang.', { ms: 8000 });
    } else {
      // Avvist før noe ble laget (rolle, bryter, kobling …): ut av køen, navnet tilbake i feltet, teksten under skjemaet.
      ttp.ko = ttp.ko.filter((q) => q !== f);
      if (!trim(ttp.kladd.get(f.kunde_id))) ttp.kladd.set(f.kunde_id, f.navn);
      ttp.formFeil.set(f.kunde_id, t.tekst);
      vis(t.tekst, { feil: true });
      await hentTtp().catch(() => {});
    }
  } finally {
    f.opptatt = false;
    kontekst.tegn();
  }
}

/** Fra tikken (30 s) og når nettet kommer tilbake: forsøk som ikke er besvart, prøves igjen med samme id. */
export function proevKoe() {
  if (!ttpPaa()) return; // av = ingen nye kall; forsøket blir liggende til bryteren slås på igjen
  for (const f of ttp.ko) if (f.status === 'venter_nett' && !f.opptatt) sendNytt(f);
}
if (typeof window !== 'undefined') window.addEventListener('online', () => proevKoe());

async function provIgjen(k, x, sjekket) {
  if (sjekket && !(await bekreft('Lage prosjektet likevel?', `Gjør dette bare hvis du har sett etter i Tripletex og «${x.navn}» ikke finnes der. Ellers kan det bli to.`, 'Lag likevel', 'Avbryt', { standardNei: true }))) return;
  let f = ttp.ko.find((q) => q.foresporsel_id === x.foresporsel_id);
  if (!f) { f = nyttForsok({ kundeId: k.id, navn: x.navn, id: x.foresporsel_id }); ttp.ko.push(f); }
  sendNytt(f, { sjekket });
}

async function avslutt(k, x) {
  if (!(await bekreft('Avslutte forsøket?', `Bruk dette når du har sett at «${x.navn}» finnes i Tripletex. Ingenting lages eller slettes.`, 'Avslutt forsøket'))) return;
  try {
    const svar = await tripletexFunksjon('tripletex-kunde', { bedrift_id: lager.bedrift.id, kunde_id: k.id, hva: 'avbryt_prosjekt', foresporsel_id: x.foresporsel_id });
    vis(tolkNyttSvar(svar, x.navn).melding, { ms: 6000 });
  } catch (e) { vis(e instanceof ApiFeil ? feilTekst(e.kode, e.message) : e.message, { feil: true }); }
  await hentTtp().catch(() => {});
  kontekst.tegn();
}

// ---------------------------------------------------------------- «Send til Tripletex» (endret kunde) og konflikt

function endringKort(k, kt) {
  const rad0 = kundeRad(k.id);
  const endret = rad0 ? endredeFelt(k, rad0) : {};
  const navn = Object.keys(endret).map((f) => FELT_NAVN[f]);
  const konf = ttp.konflikt.get(k.id);
  const arbeider = ttp.arbeider.has(k.id);
  const kort = el('section', { klasse: 'kort ttp-kort', 'data-test': 'ttp-endring' }, el('h2', { tekst: 'Kunden i Tripletex' }));
  if (konf?.felt.length) {
    kort.append(el('p', { klasse: 'ttp-konflikt-tittel', 'data-test': 'ttp-konflikt', tekst: 'Endret begge steder' }),
      el('p', { klasse: 'liten', tekst: 'Ingenting er sendt. Velg hvilken verdi som gjelder.' }));
    for (const c of konf.felt) kort.append(konfliktRad(k, kt, c, arbeider));
  }
  if (!navn.length) {
    kort.append(el('p', { klasse: 'liten', 'data-test': 'ttp-ingen-endring', tekst: konf?.felt.length ? '' : 'Ingen endringer å sende. Navn, adresse, telefon og e-post er likt i Tripletex.' }));
  } else if (!konf?.felt.length) {
    kort.append(el('p', { 'data-test': 'ttp-endret', tekst: `Endret her, ikke sendt: ${navn.join(', ')}.` }));
  }
  if (kanLage()) {
    kort.append(el('div', { klasse: 'knapper' }, el('button', {
      type: 'button', klasse: 'hoved', 'data-test': 'ttp-send-endring', disabled: !navn.length || arbeider,
      tekst: arbeider ? 'Sender …' : 'Send til Tripletex', onclick: () => sendEndring(k),
    })),
    el('p', { klasse: 'liten', tekst: 'Bare det som er endret her sendes, og bare når du trykker. Tomme felt sendes aldri, og ingenting slettes i Tripletex.' }));
  }
  return kort;
}

function konfliktRad(k, kt, c, arbeider) {
  return el('div', { klasse: 'ttp-konflikt-rad', 'data-test': 'ttp-konflikt-felt', 'data-felt': c.felt },
    el('strong', { tekst: FELT_NAVN[c.felt] }),
    el('div', {}, el('span', { klasse: 'liten', tekst: 'Her: ' }), el('span', { 'data-test': 'ttp-min', tekst: c.app })),
    el('div', {}, el('span', { klasse: 'liten', tekst: 'Tripletex: ' }), el('span', { 'data-test': 'ttp-trip', tekst: c.tripletex || '(tomt)' })),
    el('div', { klasse: 'knapper' },
      c.tripletex ? el('button', { type: 'button', klasse: 'knapp', 'data-test': 'ttp-bruk-tripletex', disabled: arbeider, tekst: 'Bruk Tripletex', onclick: () => brukTripletex(k, kt, c) }) : null,
      el('button', { type: 'button', klasse: 'knapp', 'data-test': 'ttp-send-min', disabled: arbeider, tekst: 'Send min', onclick: () => sendMin(k, c) })));
}

const fjernKonflikt = (kundeId, felt) => {
  const s = ttp.konflikt.get(kundeId);
  if (!s) return;
  s.felt = s.felt.filter((c) => c.felt !== felt);
  if (!s.felt.length) ttp.konflikt.delete(kundeId);
};

/** «Bruk Tripletex»: kunden her får Tripletex' verdi, og grunnlaget (forrige) settes til den. Ingenting sendes. */
async function brukTripletex(k, kt, c) {
  if (ttp.arbeider.has(k.id)) return;
  ttp.arbeider.add(k.id); kontekst.tegn();
  try {
    await endreKunde(k.id, { [c.felt]: c.tripletex });
    await rpc('tripletex_kunde_forrige', { p_bedrift: lager.bedrift.id, p_tripletex_id: kt.tripletexId, p_felt: c.felt, p_verdi: c.tripletex });
    fjernKonflikt(k.id, c.felt);
    await hentTripletex().catch(() => {});
    vis(`${FELT_NAVN[c.felt]} er satt til verdien i Tripletex.`, { ms: 5000 });
  } catch (e) { vis(e.message || 'Kunne ikke lagre.', { feil: true }); }
  ttp.arbeider.delete(k.id); kontekst.tegn();
}

/** «Send min»: sender bare dette feltet, med versjonen fra konflikten (stemmer den ikke lenger, kommer konflikten på nytt). */
async function sendMin(k, c) {
  const naa = trim(lager.kunder.get(k.id)?.[c.felt]);
  if (!naa) { fjernKonflikt(k.id, c.felt); kontekst.tegn(); vis('Feltet er tomt her nå, så ingenting sendes.', { feil: true }); return; }
  if (naa !== c.app) { ttp.konflikt.delete(k.id); return sendEndring(k); } // endret her siden konflikten: sjekk på nytt
  return sendEndring(k, { felt: { [c.felt]: naa }, velg: { [c.felt]: 'min' } });
}

export async function sendEndring(k, { felt = null, velg = null } = {}) {
  if (ttp.arbeider.has(k.id)) return;
  const rad0 = kundeRad(k.id);
  const send = felt ?? (rad0 ? endredeFelt(lager.kunder.get(k.id) ?? k, rad0) : {});
  if (!Object.keys(send).length) { vis('Ingen endringer å sende.', { ms: 4000 }); return; }
  if (velg && ttp.konflikt.get(k.id)?.versjon == null) { ttp.konflikt.delete(k.id); return sendEndring(k); } // uten versjon ingen «Send min»
  if (!velg) {
    const tekst = Object.entries(send).map(([f, v]) => `${FELT_NAVN[f]}: ${v}`).join('\n');
    if (!(await bekreft('Sende til Tripletex?', `${tekst}\n\nTripletex sjekkes først. Er noe endret der også, sendes ingenting og du velger.`, 'Send til Tripletex'))) return;
  }
  ttp.arbeider.add(k.id); ttp.formFeil.delete(k.id); kontekst.tegn();
  try {
    const versjon = velg ? ttp.konflikt.get(k.id)?.versjon : undefined;
    const svar = await tripletexFunksjon('tripletex-kunde', {
      bedrift_id: lager.bedrift.id, kunde_id: k.id, hva: 'send_endring', felt: send, ...(velg ? { velg, ...(versjon != null ? { versjon } : {}) } : {}),
    });
    if (svar?.status === 'sendt') {
      for (const f of svar.sendt ?? Object.keys(send)) fjernKonflikt(k.id, f);
      vis(`Sendt til Tripletex: ${(svar.sendt ?? Object.keys(send)).map((f) => FELT_NAVN[f] ?? f).join(', ')}.`, { ms: 6000 });
    } else if (svar?.status === 'endret_begge') {
      const felt2 = konflikter(svar);
      ttp.konflikt.set(k.id, { versjon: svar.versjon, felt: felt2 });
    } else if (svar?.status === 'ingen_endring') {
      ttp.konflikt.delete(k.id);
      vis('Ingen endringer å sende. Tripletex har det samme.', { ms: 5000 });
    } else {
      vis('Uventet svar fra serveren.', { feil: true });
    }
  } catch (e) {
    const t = e instanceof ApiFeil
      ? (e.kode === 'tidsavbrudd' ? 'Fikk ikke svar fra Tripletex i tide. Det er uvisst om endringen kom fram. Trykk «Send til Tripletex» igjen: Tripletex sjekkes først, så ingenting blir sendt dobbelt.'
        : e.status === 0 ? 'Får ikke kontakt med Tripletex. Ingenting er sendt – prøv igjen.' : feilTekst(e.kode, e.message))
      : e.message;
    ttp.formFeil.set(k.id, t);
    vis(t, { feil: true, ms: 12_000 });
  }
  // «Sender …» tas bort med en gang svaret (eller feilen) er der; oppfriskingen under skal ikke holde knappen låst.
  ttp.arbeider.delete(k.id); kontekst.tegn();
  await hentTripletex().catch(() => {});
  kontekst.tegn();
}

// ---------------------------------------------------------------- Bedriften: bryter og prosjektleder (bare installatøren)

export function ttpBedriftKort() {
  if (ttp.finnes !== true || !erSjef()) return null;
  const paa = ttpPaa();
  const kobl = tripletexKoblet();
  const bryter = el('input', { type: 'checkbox', id: 'ttp-bryter', role: 'switch', 'data-test': 'ttp-bryter', checked: paa, disabled: ttp.bytter || (!paa && !kobl), onchange: (e) => { const p2 = e.target.checked; e.target.blur(); settPaa(p2); } });
  const leder = ttp.oppsett?.prosjektleder;
  return el('section', { klasse: 'kort ttp-bedrift', 'data-test': 'ttp-bedrift' },
    el('h2', { tekst: 'Kunder og prosjekter til Tripletex' }),
    el('label', { klasse: 'ml-bryter', for: 'ttp-bryter' }, bryter, el('span', { tekst: 'Kunder og prosjekter til Tripletex' })),
    el('p', { klasse: 'liten', tekst: paa
      ? 'På: alle ser kundenes prosjekter fra Tripletex. Du og kontoret kan lage prosjekter og sende endret navn, adresse, telefon og e-post til Tripletex – bare når dere trykker.'
      : kobl ? 'Av: alt som før. Ingenting sendes til Tripletex, og endringer her blir liggende.' : 'Koble bedriften til Tripletex først: i appen under Konto → Sikkerhetskopi og synk → Tripletex.' }),
    paa ? el('div', { klasse: 'ttp-leder' },
      el('span', { 'data-test': 'ttp-leder-valgt', tekst: leder ? `Standard prosjektleder: ${leder.navn}` : 'Standard prosjektleder er ikke valgt.' }),
      el('button', { type: 'button', klasse: 'knapp liten-knapp', 'data-test': 'ttp-velg-leder', tekst: leder ? 'Bytt' : 'Velg prosjektleder', onclick: () => velgLeder() })) : null);
}

async function settPaa(paa) {
  if (ttp.bytter) return;
  ttp.bytter = true; kontekst.tegn();
  try {
    ttp.oppsett = await rpc('tripletex_prosjekt_sett_paa', { p_bedrift: lager.bedrift.id, p_paa: paa });
    await hentTtp().catch(() => {});
    vis(paa ? 'Kunder og prosjekter til Tripletex er slått på. Velg standard prosjektleder.' : 'Kunder og prosjekter til Tripletex er slått av. Usendte endringer blir liggende.', { ms: 6000 });
  } catch (e) { vis(erTotrinnFeil(e) ? TOTRINN_TEKST : (e.message || 'Kunne ikke endre.'), { feil: true }); }
  ttp.bytter = false; kontekst.tegn();
}

async function velgLeder() {
  const d = $('dialog');
  d.classList.remove('stor');
  ansatteDialog = { henter: true, feil: null, ansatte: [], sok: '' };
  const min = ansatteDialog;
  const lukk = () => { if (d.open) return; d.removeEventListener('close', lukk); if (ansatteDialog === min) ansatteDialog = null; };
  d.addEventListener('close', lukk);
  tegnAnsatte();
  if (!d.open) d.showModal();
  try {
    const svar = await tripletexFunksjon('tripletex-kunde', { bedrift_id: lager.bedrift.id, hva: 'ansatte' });
    min.ansatte = Array.isArray(svar?.ansatte) ? svar.ansatte : [];
  } catch (e) { min.feil = e instanceof ApiFeil && e.status !== 0 ? feilTekst(e.kode, e.message) : 'Fikk ikke kontakt med Tripletex. Prøv igjen.'; }
  min.henter = false;
  if (ansatteDialog === min) tegnAnsatte();
}

function tegnAnsatte() {
  const s = ansatteDialog; const d = $('dialog');
  if (!s) return;
  const naa = ttp.oppsett?.prosjektleder?.id;
  d.replaceChildren(...[
    el('div', { klasse: 'dialog-topp' }, el('h2', { tekst: 'Standard prosjektleder' }), el('button', { type: 'button', klasse: 'knapp', tekst: 'Avbryt', 'data-test': 'ttp-lukk', onclick: () => d.close() })),
    el('p', { klasse: 'liten', tekst: 'Prosjektene som lages herfra og fra appene får denne prosjektlederen i Tripletex. Du kan bytte når som helst; prosjekter som er laget, endres ikke.' }),
    s.feil ? el('p', { klasse: 'feil', role: 'alert', 'data-test': 'ttp-feil', tekst: s.feil }) : null,
    s.henter ? el('div', { klasse: 'tom', tekst: 'Henter ansatte fra Tripletex …' }) : null,
    !s.henter && !s.feil && !s.ansatte.length ? el('div', { klasse: 'tom', tekst: 'Fant ingen ansatte som kan være prosjektleder.' }) : null,
    el('div', { klasse: 'tt-liste' }, ...s.ansatte.map((a) => el('button', {
      type: 'button', klasse: 'tt-valg', 'data-test': 'ttp-ansatt', 'data-id': String(a.id), onclick: () => lagreLeder(a),
    }, el('span', { klasse: 'tt-navn', tekst: `${a.navn}${a.id === naa ? ' ✓' : ''}` }), a.nr ? el('span', { klasse: 'liten', tekst: `Ansattnr. ${a.nr}` }) : null)))].filter(Boolean));
}

async function lagreLeder(a) {
  try {
    ttp.oppsett = await rpc('tripletex_prosjekt_sett_leder', { p_bedrift: lager.bedrift.id, p_ansatt_id: a.id, p_navn: a.navn });
    $('dialog').close();
    vis(`Standard prosjektleder er ${a.navn}.`, { ms: 5000 });
  } catch (e) { if (ansatteDialog) { ansatteDialog.feil = erTotrinnFeil(e) ? TOTRINN_TEKST : (e.message || 'Kunne ikke lagre.'); tegnAnsatte(); } }
  kontekst.tegn();
}

// ---------------------------------------------------------------- ulagret (bare i minnet, som resten av nettsiden)

export const harUlagretTtp = () => ttp.ko.length > 0 || [...ttp.kladd.values()].some((v) => trim(v));

/** Navn som er skrevet og forsøk som ikke er besvart: advares om før fanen lukkes, og tas med tilbake etter «Logg inn igjen». */
export function registrerTtpUlagret() {
  registrerUlagret('ttp', {
    hent: () => {
      const kladd = [...ttp.kladd].filter(([, v]) => trim(v));
      const ko = ttp.ko.map(({ foresporsel_id, kunde_id, navn, bekreftet }) => ({ foresporsel_id, kunde_id, navn, bekreftet }));
      return kladd.length || ko.length ? { kladd, ko } : null;
    },
    lagre: async (d) => { for (const f of ttp.ko.filter((q) => d.ko.some((x) => x.foresporsel_id === q.foresporsel_id))) await sendNytt(f); },
    gjenopprett: (d) => {
      for (const [id, v] of d.kladd ?? []) if (!ttp.kladd.has(id)) ttp.kladd.set(id, v);
      for (const x of d.ko ?? []) {
        if (ttp.ko.some((q) => q.foresporsel_id === x.foresporsel_id)) continue;
        ttp.ko.push({ ...nyttForsok({ kundeId: x.kunde_id, navn: x.navn, id: x.foresporsel_id }), status: 'venter_nett', bekreftet: !!x.bekreftet });
      }
      proevKoe(); kontekst.tegn();
    },
  });
}
