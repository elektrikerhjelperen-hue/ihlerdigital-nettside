// Materialliste til Tripletex på kontorsiden (jobb 1292, kontrakt ~/Apper-filer/Elektrikerhjelpen/materialliste/FORMAT.md §4).
// Installatøren («sjefen») slår funksjonen på/av, lager firmaets favoritter, ser, endrer og godkjenner lister og sender dem til
// Tripletex («Godkjenn og send», Edge Function tripletex-materialliste). Kontor ser listene (bare lesing). Montørene bruker appen.
// Av (eller ukjent) = ingenting nytt vises noe sted, bortsett fra bryteren for installatøren på Montører-siden («Bedriften»).
// Alt ligger bare i minnet: aldri kundedata i nettleserens lager. Ulagrede endringer varsles før siden lukkes.
// All tekst settes med textContent (el()).
import { lager, synlig } from './data.js';
import { rpc, sendPush, tripletexMaterialliste, tripletexNyVare, tripletexFunksjon } from './api.js';
import { tripletexKoblet, kundeITripletex, navnPaa, tt } from './dok.js';
import { el, vis, bekreft, tidKort, registrerUlagret } from './ui.js';
import { ikon } from './ikoner.js';
import * as R from './mlregler.js';

let kontekst = { tegn: () => {}, gaaTil: () => {}, romkart: async () => [] };
export function settOppMl(k) { kontekst = { ...kontekst, ...k }; }

const ml = {
  finnes: null, // false = migrering 55 mangler på serveren (da vises ingenting)
  oppsett: null, // { paa, er_sjef }
  lister: new Map(), // id → rad (fra materialliste_liste)
  hentet: false,
  sett: new Set(), // id-er som ventet på godkjenning ved forrige henting (for meldingen om nye)
  varer: null, varerTid: 0, varerFeil: null,
  fav: { mine: [], firma: [] }, favHentet: false,
  ofte: { mine: [], firma: [] }, ofteTid: 0,
  bytter: false,
};
// Åpne lister med endringer som ikke er lagret (id → redigering). Bare i minnet.
const red = new Map();

export function tomMl() {
  ml.finnes = null; ml.oppsett = null; ml.lister.clear(); ml.hentet = false; ml.sett.clear();
  ml.varer = null; ml.varerTid = 0; ml.varerFeil = null; ml.fav = { mine: [], firma: [] }; ml.favHentet = false;
  ml.ofte = { mine: [], firma: [] }; ml.ofteTid = 0;
  red.clear();
}

export const mlPaa = () => ml.finnes === true && ml.oppsett?.paa === true;
const erSjef = () => ml.oppsett?.er_sjef === true;
const ulagret = () => [...red.values()].some((r) => r.ny || r.endret());
// B2 (jobb 1517): lister med endringer som ikke er sendt, legges tilbake etter utlogging på tid / dvale (samme bruker).
registrerUlagret('materialliste', {
  hent: () => {
    const l = [...red.values()].filter((r) => r.endret()).map((r) => ({ id: r.id, kundeId: r.kundeId, ny: r.ny, base: r.base, linjer: r.linjer.map((x) => ({ ...x })), merknad: r.merknad }));
    return l.length ? l : null;
  },
  gjenopprett: (l) => {
    for (const d of l) {
      const r = nyRedigering({ id: d.id, kundeId: d.kundeId });
      Object.assign(r, { ny: d.ny, base: d.base, linjer: d.linjer, merknad: d.merknad });
      red.set(d.id, r);
    }
    if (l.length) kontekst.gaaTil({ type: 'ml', id: l[0].id });
  },
});
export function harUlagret() { return ulagret(); }

const tid = (iso) => (iso ? tidKort(new Date(iso)) : '');
const kundeNavn = (id) => lager.kunder.get(id)?.navn ?? 'Ukjent kunde';
const iMinne = (rad) => rad && ml.lister.set(rad.id, rad);

// ---------------------------------------------------------------- henting

/** Av/på (hver gang bedriften åpnes og hvert minutt) og, når på, listene. Kaster ikke nettfeil videre. */
export async function hentMl({ lister = true } = {}) {
  if (ml.finnes === false || !lager.bedrift) return;
  try {
    ml.oppsett = await rpc('materialliste_oppsett', { p_bedrift: lager.bedrift.id });
    ml.finnes = true;
  } catch (e) {
    if (e.kode === 'PGRST202') { ml.finnes = false; ml.oppsett = null; return; } // migrering 55 mangler
    throw e;
  }
  if (!mlPaa()) return;
  if (lister) await hentLister();
  // Innsending fra PC-en som ventet på nett: prøv igjen (samme id = aldri dobbel).
  for (const r of red.values()) if (r.ny && r.venterNett && !r.opptatt) sendInn(r, { stille: true });
}

async function hentLister() {
  const svar = (await rpc('materialliste_liste', { p_bedrift: lager.bedrift.id })) ?? [];
  const nye = new Map(svar.map((r) => [r.id, r]));
  // Et svar som startet før en lagring/sending her, kan være eldre enn det vi har: aldri gå tilbake i versjon.
  // Rader vi har som ikke kom med (eldre enn de 200 nyeste), beholdes.
  for (const [id, gammel] of ml.lister) {
    const ny = nye.get(id);
    if (!ny || ny.versjon < gammel.versjon) nye.set(id, gammel);
  }
  ml.lister = nye;
  const ventende = svar.filter((r) => r.status === 'sendt').map((r) => r.id);
  if (ml.hentet && erSjef()) {
    const ny = ventende.filter((id) => !ml.sett.has(id) && !red.has(id));
    // Varselet på kontorsiden (K5): samme tekst som push-varselet, aldri kundenavn eller adresse.
    if (ny.length) vis(ny.length === 1 ? 'Materialliste venter på godkjenning' : `${ny.length} materiallister venter på godkjenning`, { ms: 8000 });
  }
  ml.sett = new Set(ventende);
  ml.hentet = true;
  // Åpne lister uten ulagrede endringer følger serveren.
  for (const r of red.values()) {
    const s = ml.lister.get(r.id);
    if (!r.ny && s && !r.opptatt && !r.endret() && s.versjon > r.base.versjon) r.lastFra(s);
  }
}

async function hentVarer() {
  if (ml.varer && Date.now() - ml.varerTid < 5 * 60_000) return;
  if (!tripletexKoblet()) { ml.varer = []; ml.varerTid = Date.now(); return; }
  try {
    const les = async () => { const v = (await rpc('tripletex_varer', { p_bedrift: lager.bedrift.id })) ?? []; return Array.isArray(v) ? v : []; };
    let v = await les();
    // Jobb 1773 (ML1): tom eller gammel kopi → be serveren hente fra Tripletex først. «For ofte» (en annen hentet nettopp)
    // og andre feil stopper ikke: da brukes det serveren har, og fritekst virker uansett.
    if (R.trengerVareHenting({ varer: v, varerHentet: tt.status?.varer_hentet })) {
      try { await tripletexFunksjon('tripletex-hent', { bedrift_id: lager.bedrift.id, hva: 'varer' }); } catch (e) {
        if (e.status === 401) throw e;
        if (!(e.kode === 'for_ofte' || e.status === 429)) console.warn('Varene ble ikke hentet fra Tripletex', e.status ?? '', e.kode ?? '');
      }
      v = await les();
    }
    ml.varer = v; ml.varerTid = Date.now(); ml.varerFeil = null;
  } catch (e) { ml.varer = ml.varer ?? []; ml.varerTid = Date.now() - 4 * 60_000; ml.varerFeil = 'Fikk ikke hentet varene fra Tripletex – fritekst virker.'; }
}

async function hentFavoritter() {
  try { ml.fav = (await rpc('materiell_favoritter', { p_bedrift: lager.bedrift.id })) ?? { mine: [], firma: [] }; ml.favHentet = true; } catch { /* vises tomt */ }
}

async function hentOfte() {
  if (Date.now() - ml.ofteTid < 60_000) return;
  try { ml.ofte = (await rpc('materiell_ofte_brukt', { p_bedrift: lager.bedrift.id })) ?? { mine: [], firma: [] }; ml.ofteTid = Date.now(); } catch { /* */ }
}

// ---------------------------------------------------------------- tall til menyen og fanene

export const ventende = () => (mlPaa() ? [...ml.lister.values()].filter(R.erVentende) : []);
export const antallVentende = () => (erSjef() ? ventende().length : ventende().filter((r) => r.status === 'sendt').length);
export const antallVentendeKunde = (kundeId) => ventende().filter((r) => r.kunde_id === kundeId).length;
const listerForKunde = (kundeId) => [...ml.lister.values()].filter((r) => r.kunde_id === kundeId);

// ---------------------------------------------------------------- en åpen liste (redigering i minnet)

function nyRedigering({ id, kundeId, rad = null }) {
  const r = {
    id, kundeId, ny: !rad, base: null, linjer: [], merknad: '', sok: '', melding: null, opptatt: false, venterNett: false,
    feilFelt: new Set(), konflikt: false,
    endret() { return this.ny ? this.linjer.length > 0 || !!this.merknad.trim() : R.erEndret(this.base, this.linjer, this.merknad); },
    lastFra(s) {
      this.base = { linjer: s.linjer.map((l) => ({ ...l })), merknad: s.merknad ?? '', versjon: s.versjon };
      this.linjer = s.linjer.map((l) => ({ ...l }));
      this.merknad = s.merknad ?? '';
      this.feilFelt.clear();
      this.konflikt = false;
    },
  };
  if (rad) r.lastFra(rad);
  return r;
}

function redigering(id) {
  let r = red.get(id);
  if (!r) {
    const rad = ml.lister.get(id);
    if (!rad) return null;
    r = nyRedigering({ id, kundeId: rad.kunde_id, rad });
    red.set(id, r);
  }
  return r;
}

/** Ny liste fra PC-en (installatøren), med fast id fra start. */
export function nyListe(kundeId) {
  const id = crypto.randomUUID();
  red.set(id, nyRedigering({ id, kundeId }));
  kontekst.gaaTil({ type: 'ml', id });
}

/** Glem en åpen liste som ikke har ulagrede endringer (når man går videre). */
export function slippUendret() {
  for (const [id, r] of red) if (!r.ny && !r.endret() && !r.opptatt) red.delete(id);
}

const melding = (r, tekst, type = 'info', knapp = null) => { r.melding = tekst ? { tekst, type, knapp } : null; };

// ---------------------------------------------------------------- handlinger

async function sendInn(r, { stille = false } = {}) {
  if (r.opptatt) return;
  if (!r.linjer.length) { melding(r, 'Legg til minst én vare.', 'feil'); kontekst.tegn(); return; }
  if (r.feilFelt.size) { melding(r, 'Rett antallet som er merket rødt først.', 'feil'); kontekst.tegn(); return; }
  r.opptatt = true; if (!stille) kontekst.tegn();
  try {
    const rad = await rpc('materialliste_send_inn', { p_liste: R.innsending({ id: r.id, bedriftId: lager.bedrift.id, kundeId: r.kundeId, linjer: r.linjer, merknad: r.merknad }) });
    iMinne(rad);
    ml.sett.add(rad.id);
    r.ny = false; r.venterNett = false;
    r.lastFra(rad);
    melding(r, 'Lista er sendt inn.', 'ok');
    sendPush({ hvem: 'installatørene' }); // varselet til de andre installatørene (FORMAT Endringer 1); feil her stopper ingenting
  } catch (e) {
    const k = R.feilKode(e);
    if (k === 'ingen_nett' || e.status >= 500) { r.venterNett = true; melding(r, 'Venter på nett – lista sendes av seg selv når nettet er tilbake (la siden stå åpen).', 'vent'); }
    else if (k === 'ikke_paa' || k === 'ikke_tilgang') melding(r, `Kunne ikke sendes inn: ${R.FEIL_TEKST[k]}. Lista er beholdt her.`, 'feil');
    else melding(r, R.feilTekst(e), 'feil');
  } finally { r.opptatt = false; kontekst.tegn(); }
}

/** Lagrer endringene (materialliste_endre). Gir den nye raden, eller null ved feil (meldingen står på skjermen). */
async function lagre(r) {
  const sendt = { linjer: r.linjer.map((l) => ({ ...l })), merknad: r.merknad.trim() };
  try {
    // Alle felt på linjene (også ukjente) sendes tilbake.
    const rad = await rpc('materialliste_endre', { p_id: r.id, p_versjon: r.base.versjon, p_linjer: sendt.linjer, p_merknad: sendt.merknad });
    iMinne(rad);
    r.lastFra(rad);
    return rad;
  } catch (e) {
    // B6 (jobb 1519): svaret kom ikke fram – men lagringen kan ha gått gjennom. Sjekk raden før vi sier noe.
    if (ubesvart(e)) {
      const na = await hentRadNaa(r);
      if (na && na.versjon > r.base.versjon && !R.erEndret({ linjer: na.linjer, merknad: na.merknad ?? '' }, sendt.linjer, sendt.merknad)) {
        iMinne(na); r.lastFra(na); // vår egen lagring: ikke en konflikt
        return na;
      }
      if (na && na.versjon === r.base.versjon) { melding(r, 'Får ikke kontakt med serveren. Endringene dine er ikke lagret – de står her, prøv igjen når nettet er tilbake.', 'feil'); return null; }
      if (na && na.versjon > r.base.versjon) { melding(r, 'Lista er endret på serveren (kanskje av deg selv). Trykk «Last inn på nytt» – endringene dine ligger oppå, så ingenting går tapt.', 'vent', { tekst: 'Last inn på nytt', fn: () => lastInnPaaNytt(r) }); return null; }
      if (!na) { melding(r, 'Får ikke kontakt med serveren, og vi vet ikke om endringene ble lagret. Vent litt og trykk «Last inn på nytt» – endringene dine ligger oppå.', 'feil', { tekst: 'Last inn på nytt', fn: () => lastInnPaaNytt(r) }); return null; }
    }
    haandterFeil(r, e); return null;
  }
}

const ubesvart = (e) => R.feilKode(e) === 'ingen_nett' || e?.status >= 500;

/** Raden slik serveren har den nå, eller null når den ikke lar seg hente. */
async function hentRadNaa(r) {
  try {
    const svar = (await rpc('materialliste_liste', { p_bedrift: lager.bedrift.id, p_kunde: r.kundeId })) ?? [];
    return svar.find((x) => x.id === r.id) ?? null;
  } catch { return null; }
}

function haandterFeil(r, e) {
  const k = R.feilKode(e);
  if (k === 'endret_av_andre') {
    // Sjefens endringer blir stående på skjermen; ingenting lagres over (FORMAT §2 materialliste_endre).
    r.konflikt = true;
    melding(r, R.FEIL_TEKST.endret_av_andre, 'vent', { tekst: 'Last inn på nytt', fn: () => lastInnPaaNytt(r) });
  } else if (k === 'kunde_ikke_koblet') {
    r.kundeIkkeKoblet = true; // vises i den faste boksen over lista (ikke to ganger)
    melding(r, R.FEIL_TEKST.kunde_ikke_koblet, 'feil', { tekst: 'Koble kunden til Tripletex', fn: () => kontekst.gaaTil({ type: 'kunde', id: r.kundeId }) });
  } else if (k === 'ingen_nett') melding(r, 'Får ikke kontakt med serveren. Sjekk nettet og prøv igjen – endringene dine står her.', 'feil');
  else melding(r, R.feilTekst(e), 'feil');
}

/** Henter den nye utgaven og legger sjefens endringer oppå (ingenting tapt). */
async function lastInnPaaNytt(r) {
  r.opptatt = true; kontekst.tegn();
  try {
    const svar = (await rpc('materialliste_liste', { p_bedrift: lager.bedrift.id, p_kunde: r.kundeId })) ?? [];
    const s = svar.find((x) => x.id === r.id);
    if (!s) { melding(r, R.FEIL_TEKST.ikke_tilgang, 'feil'); return; }
    iMinne(s);
    const hadde = r.endret();
    const mine = { linjer: r.linjer, merknad: r.merknad };
    const base = r.base;
    r.lastFra(s);
    if (hadde && R.kanEndres(s)) {
      const f = R.flettEndringer(base, mine, s);
      r.linjer = f.linjer.map((l) => ({ ...l })); r.merknad = f.merknad;
      const kutt = f.kuttet ? ` OBS: lista ble over ${R.MAKS_LINJER} linjer, ${f.kuttet} kom ikke med.` : '';
      const ekstra = kutt + (f.tilbake.length ? ` ${f.tilbake.length === 1 ? '1 linje' : `${f.tilbake.length} linjer`} du endret var fjernet et annet sted og er tatt med igjen: ${f.tilbake.join(', ')}.` : '');
      melding(r, `Lista er lastet inn på nytt. Endringene dine er lagt oppå – se over og lagre.${ekstra}`, 'vent');
    } else if (hadde) {
      melding(r, `Lista er lastet inn på nytt (${R.statusTekst(s, { koblet: tripletexKoblet() })}). Den kan ikke endres nå, så endringene dine ble ikke lagt på.`, 'vent');
    } else melding(r, 'Lista er lastet inn på nytt.', 'info');
  } catch (e) { melding(r, R.feilTekst(e), 'feil'); } finally { r.opptatt = false; kontekst.tegn(); }
}

async function lagreKnapp(r) {
  if (r.feilFelt.size) { melding(r, 'Rett antallet som er merket rødt først.', 'feil'); kontekst.tegn(); return; }
  if (!r.linjer.length) { melding(r, 'Lista må ha minst én linje.', 'feil'); kontekst.tegn(); return; }
  r.opptatt = true; kontekst.tegn();
  try { if (await lagre(r)) melding(r, 'Endringene er lagret.', 'ok'); } finally { r.opptatt = false; kontekst.tegn(); }
}

/** «Godkjenn og send» / «Send på nytt» / «Godkjenn» (ikke koblet) / «Jeg har sjekket i Tripletex – send på nytt». */
async function godkjennOgSend(r, { bekreftet = false } = {}) {
  if (r.opptatt) return;
  if (r.feilFelt.size) { melding(r, 'Rett antallet som er merket rødt først.', 'feil'); kontekst.tegn(); return; }
  if (!r.linjer.length) { melding(r, 'Lista må ha minst én linje.', 'feil'); kontekst.tegn(); return; }
  r.opptatt = true; melding(r, tripletexKoblet() ? 'Sender til Tripletex …' : 'Godkjenner …', 'vent'); kontekst.tegn();
  try {
    let rad = ml.lister.get(r.id);
    if (r.endret()) { rad = await lagre(r); if (!rad) return; }
    if (!tripletexKoblet()) {
      const fra = r.base.versjon;
      try { rad = await rpc('materialliste_godkjenn', { p_id: r.id, p_versjon: fra }); } catch (e) {
        // B6: svaret borte, men godkjenningen kan ha gått gjennom.
        const na = ubesvart(e) ? await hentRadNaa(r) : null;
        if (!na || na.versjon <= fra || na.status !== 'godkjent') throw e;
        rad = na;
      }
      iMinne(rad); r.lastFra(rad);
      melding(r, 'Lista er godkjent. Den er ikke sendt til Tripletex (bedriften er ikke koblet).', 'ok');
      return;
    }
    const svar = await tripletexMaterialliste({ id: r.id, versjon: r.base.versjon, bekreftet_sjekket: bekreftet });
    rad = svar?.rad;
    if (rad) { iMinne(rad); r.lastFra(rad); }
    const s = rad?.status ?? svar?.status;
    if (s === 'tripletex') melding(r, 'Lista er sendt til Tripletex.', 'ok');
    else if ((s === 'feil' || s === 'uviss') && rad?.feil_tekst) melding(r, null); // grunnen står i boksen over (bare én melding)
    else if (s === 'feil') melding(r, R.STATUS.feil, 'feil');
    else if (s === 'uviss') melding(r, R.STATUS.uviss, 'feil');
    else melding(r, R.statusTekst(rad ?? { status: s }), 'info');
  } catch (e) {
    const k = R.feilKode(e);
    // 5xx (også «serverfeil»): funksjonen kan ha sendt før den feilet. Bare «ikke_satt_opp» (503) betyr sikkert at ingenting gikk.
    if (k === 'ingen_nett' || (e.status >= 500 && k !== 'ikke_satt_opp')) {
      // Svaret kom ikke fram: lista kan likevel ha kommet til Tripletex. Aldri «ingenting er sendt» her (FORMAT §2, uviss).
      melding(r, 'Fikk ikke svar fra serveren – lista kan ha kommet fram. Sjekk statusen (den oppdateres av seg selv) før du sender igjen.', 'feil');
    } else haandterFeil(r, e);
    // Status kan ha endret seg (en annen fane sendte imens): hent raden, men behold det som står på skjermen.
    hentLister().then(() => { const s = ml.lister.get(r.id); if (s && !r.endret() && s.versjon > r.base.versjon) r.lastFra(s); kontekst.tegn(); }).catch(() => {});
  } finally { r.opptatt = false; kontekst.tegn(); }
}

async function komFram(r) {
  if (!(await bekreft('Kom lista fram i Tripletex?', 'Trykk bare «Den kom fram» når du har sett varene i Tripletex. Lista sendes ikke på nytt.', 'Den kom fram'))) return;
  r.opptatt = true; kontekst.tegn();
  try {
    const rad = await rpc('materialliste_kom_fram', { p_id: r.id, p_versjon: r.base.versjon });
    iMinne(rad); r.lastFra(rad);
    melding(r, 'Merket som sendt til Tripletex.', 'ok');
  } catch (e) { haandterFeil(r, e); } finally { r.opptatt = false; kontekst.tegn(); }
}

async function sjekketSendIgjen(r) {
  if (!(await bekreft('Har du sjekket i Tripletex?', 'Send bare på nytt hvis varene IKKE står i Tripletex. Ellers blir de dobbelt.', 'Jeg har sjekket – send på nytt'))) return;
  await godkjennOgSend(r, { bekreftet: true });
}

async function settFavoritt(v, paa) {
  try {
    ml.fav = await rpc('materiell_favoritt_sett', { p_bedrift: lager.bedrift.id, p_firma: true, p_linje: { tripletex_id: v.tripletex_id ?? null, varenr: v.varenr ?? '', elnr: v.elnr ?? '', navn: v.navn, enhet: v.enhet || 'stk' }, p_paa: paa });
    vis(paa ? `«${v.navn}» er lagt til i firmaets favoritter.` : `«${v.navn}» er fjernet fra firmaets favoritter.`, { ms: 3000 });
  } catch (e) { vis(R.feilTekst(e), { feil: true }); }
  kontekst.tegn();
}

async function settPaa(paa) {
  if (ml.bytter) return;
  if (!paa && !(await bekreft('Slå av Materialliste til Tripletex?', 'Knappene forsvinner for alle i bedriften. Ingenting slettes – listene kommer tilbake når den slås på igjen.', 'Slå av'))) { kontekst.tegn(); return; }
  ml.bytter = true; kontekst.tegn();
  try {
    ml.oppsett = await rpc('materialliste_sett_paa', { p_bedrift: lager.bedrift.id, p_paa: paa });
    if (mlPaa()) { await hentLister().catch(() => {}); }
    vis(paa ? 'Materialliste til Tripletex er slått på for alle i bedriften.' : 'Materialliste til Tripletex er slått av.', { ms: 5000 });
  } catch (e) { vis(R.feilTekst(e), { feil: true }); } finally { ml.bytter = false; kontekst.tegn(); }
}


// ---------------------------------------------------------------- ny vare fra fritekst (jobb 1448, FORMAT §7)
// Installatør og kontor: «Lag som vare i Tripletex» på en fritekstlinje. Skjemaet og forsøket ligger bare i minnet (aldri i nettleserens lager):
// samme foresporsel_id ved hvert forsøk med samme innhold, så serveren aldri lager to (søker først). Lukkes siden midt i, finner
// neste forsøk varen ved søk («Bruk varen som finnes?»). Av (bryteren) eller montør/lærling: ingenting vises.

function aapneVare(r, l) {
  r.vare = { linjeId: l.id, navn: R.varenavnFra(l.navn), varenr: '', enhet: l.enhet || 'stk', fid: crypto.randomUUID(), last: null, likevel: false,
    fase: 'skjema', tekst: '', varer: [], kanLikevel: false, sender: false };
  melding(r, null); kontekst.tegn();
  setTimeout(() => document.querySelector('[data-test="ml-vare-navn"]')?.focus(), 0);
}

function lukkVare(r) { r.vare = null; kontekst.tegn(); }

async function sendVare(r, likevel = false) {
  const v = r.vare;
  if (!v || v.sender || r.opptatt) return; // dobbelttrykk: ett kall om gangen
  if (!r.linjer.some((x) => x.id === v.linjeId && x.tripletex_id == null)) { r.vare = null; kontekst.tegn(); return; } // linja er fjernet eller er alt en vare
  const f = R.vareFelter(v);
  if (f.feil) { v.fase = 'feil'; v.tekst = f.feil; kontekst.tegn(); return; }
  if (r.feilFelt.size) { v.fase = 'feil'; v.tekst = 'Rett antallet som er merket rødt først.'; kontekst.tegn(); return; }
  // Nytt innhold (eller «lag likevel») = ny forespørsel; samme innhold = samme id (serveren lager aldri to).
  if (v.last && likevel && (v.last.navn !== f.navn || v.last.varenr !== f.varenr || v.last.enhet !== f.enhet)) likevel = false; // nytt innhold er ikke sjekket ennå
  if (v.last && (v.last.navn !== f.navn || v.last.varenr !== f.varenr || v.last.enhet !== f.enhet || v.last.likevel !== likevel)) v.fid = crypto.randomUUID();
  v.sender = true; v.fase = 'sender'; v.tekst = ''; v.likevel = likevel; r.opptatt = true; kontekst.tegn();
  try {
    // Linja må finnes på serveren: endringer som ikke er lagret (bare installatøren kan ha slike) lagres først.
    if (r.endret()) { const rad = await lagre(r); if (!rad) { v.fase = 'feil'; v.tekst = 'Lista kunne ikke lagres først. Se meldingen over lista og prøv igjen.'; return; } }
    v.last = { ...f, likevel };
    let res;
    try { res = R.tolkVareSvar(await tripletexNyVare(R.nyVareKropp({ foresporselId: v.fid, listeId: r.id, linjeId: v.linjeId, ...f, likevel }))); }
    catch (e) { res = R.tolkVareSvar(null, e); }
    if (res.type === 'laget') {
      if (res.rad) { iMinne(res.rad); r.lastFra(res.rad); } else { await hentLister().catch(() => {}); const ny = ml.lister.get(r.id); if (ny) r.lastFra(ny); }
      ml.varerTid = 0; // varen finnes i varesøket (hurtigkopien er oppdatert på serveren)
      r.vare = null;
      const ekstra = res.enhetUkjent ? ` ${R.VARE_TEKST.enhet_ukjent}.` : '';
      melding(r, res.linjeOppdatert || !res.rad ? `«${f.navn}» er laget som vare i Tripletex.${ekstra}` : R.VARE_TEKST.linje_ikke_oppdatert, res.linjeOppdatert ? 'ok' : 'vent');
    } else if (res.type === 'finnes') {
      v.fase = 'finnes'; v.varer = res.varer; v.tekst = res.tekst; v.kanLikevel = res.kanLageLikevel;
    } else { v.fase = res.type === 'feil' ? 'feil' : res.type; v.tekst = res.tekst; }
  } finally { v.sender = false; r.opptatt = false; kontekst.tegn(); }
}

/** «Bruk varen som finnes»: linja blir varelinje (samme antall) via vanlig lagring. Bare installatøren kan endre lista. */
async function brukFinnesVare(r, vare) {
  const v = r.vare;
  if (!v || r.opptatt || !erSjef() || vare?.tripletex_id == null) return;
  const for_ = r.linjer;
  r.linjer = r.linjer.map((l) => (l.id === v.linjeId ? R.linjeMedVare(l, vare) : l));
  r.opptatt = true; kontekst.tegn();
  try {
    if (await lagre(r)) { r.vare = null; melding(r, `Linja bruker nå varen «${vare.navn}» fra Tripletex.`, 'ok'); }
    else r.linjer = for_; // lagringen feilet: linja står som før (meldingen står over)
  } finally { r.opptatt = false; kontekst.tegn(); }
}

function vareRad(r) {
  const v = r.vare;
  const felt = (id, etikett, verdi, attr = {}) => el('label', { klasse: 'ml-vare-felt' }, el('span', { klasse: 'liten', tekst: etikett }),
    el('input', { type: 'text', 'data-test': id, value: verdi, disabled: v.sender, autocomplete: 'off', ...attr,
      oninput: (e) => { v[id.replace('ml-vare-', '')] = e.target.value; },
      onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); sendVare(r, v.likevel); } } }));
  const enheter = [...new Set([...R.VARE_ENHETER, v.enhet])];
  const boks = el('div', { klasse: 'ml-vare', 'data-test': 'ml-vare', 'data-fase': v.fase });
  boks.append(el('strong', { tekst: 'Lag som vare i Tripletex' }));
  if (v.fase === 'finnes') {
    boks.append(el('p', { klasse: 'ml-melding vent', 'data-test': 'ml-vare-tekst', tekst: v.tekst }));
    for (const x of v.varer) {
      const bruk = erSjef() && !x.inaktiv && x.tripletex_id != null;
      boks.append(el('div', { klasse: 'ml-vare-treff', 'data-test': 'ml-vare-treff' },
        el('span', { klasse: 'tekst', tekst: `${x.navn}${x.varenr ? ` · varenr. ${x.varenr}` : ''} · ${x.enhet || 'stk'}${x.inaktiv ? ' · inaktiv i Tripletex' : ''}` }),
        bruk ? el('button', { type: 'button', klasse: 'hoved', 'data-test': 'ml-vare-bruk', disabled: r.opptatt, tekst: 'Bruk denne varen', onclick: () => brukFinnesVare(r, x) }) : null));
    }
    if (!erSjef()) boks.append(el('p', { klasse: 'liten', tekst: 'Varen ligger i varesøket. Installatøren kan velge den på linja.' }));
    const kn = el('div', { klasse: 'knapper' });
    if (v.kanLikevel) kn.append(el('button', { type: 'button', klasse: 'knapp', 'data-test': 'ml-vare-likevel', disabled: r.opptatt, tekst: 'Lag ny vare likevel', onclick: () => sendVare(r, true) }));
    kn.append(el('button', { type: 'button', klasse: 'knapp', 'data-test': 'ml-vare-endre', disabled: r.opptatt, tekst: 'Endre navn eller varenummer', onclick: () => { v.fase = 'skjema'; v.tekst = ''; v.likevel = false; kontekst.tegn(); } }),
      el('button', { type: 'button', klasse: 'knapp', 'data-test': 'ml-vare-avbryt', disabled: r.opptatt, tekst: 'Avbryt', onclick: () => lukkVare(r) }));
    boks.append(kn);
    return boks;
  }
  if (v.tekst) boks.append(el('p', { klasse: `ml-melding ${v.fase === 'feil' ? 'feil' : 'vent'}`, role: 'status', 'data-test': 'ml-vare-tekst', tekst: v.tekst }));
  boks.append(el('div', { klasse: 'ml-vare-felter' },
    felt('ml-vare-navn', 'Navn', v.navn, { maxlength: String(R.MAKS_VARENAVN) }),
    felt('ml-vare-varenr', 'Varenummer (valgfritt)', v.varenr, { maxlength: String(R.MAKS_VARENR) }),
    el('label', { klasse: 'ml-vare-felt' }, el('span', { klasse: 'liten', tekst: 'Enhet' }),
      el('select', { 'data-test': 'ml-vare-enhet', disabled: v.sender, onchange: (e) => { v.enhet = e.target.value; } },
        ...enheter.map((e) => el('option', { value: e, tekst: e, selected: e === v.enhet }))))));
  const ugjort = v.fase === 'uviss' || v.fase === 'vent' || v.fase === 'feil';
  boks.append(el('div', { klasse: 'knapper' },
    el('button', { type: 'button', klasse: 'hoved', 'data-test': 'ml-vare-lag', disabled: v.sender || r.opptatt, tekst: v.sender ? 'Lager varen …' : (ugjort && v.last ? 'Prøv igjen' : 'Lag vare'), onclick: () => sendVare(r, v.likevel) }),
    el('button', { type: 'button', klasse: 'knapp', 'data-test': 'ml-vare-avbryt', disabled: v.sender, tekst: 'Avbryt', onclick: () => lukkVare(r) })));
  return boks;
}

// ---------------------------------------------------------------- byggeklosser

const statusBrikke = (rad) => el('span', { klasse: `brikke ml-status ml-${R.statusKlasse(rad.status)}`, 'data-test': 'ml-status', tekst: R.statusTekst(rad, { koblet: tripletexKoblet() }) });

function listeRad(rad, { visKunde = true } = {}) {
  const r = red.get(rad.id);
  const under = [visKunde ? `# ${kundeNavn(rad.kunde_id)}` : null, rad.laget_av ? `fra ${navnPaa(rad.laget_av)}` : null,
    `sendt inn ${tid(rad.sendt_tid ?? rad.mottatt_tid)}`, R.linjeSammendrag(rad.linjer ?? [])].filter(Boolean).join(' · ');
  return el('div', { klasse: 'rad', 'data-ml': rad.id, 'data-test': 'ml-rad', onclick: () => kontekst.gaaTil({ type: 'ml', id: rad.id }) },
    ikon('materiell'),
    el('div', { klasse: 'midt' }, el('div', { klasse: 'tekst', tekst: `Materialliste ${kundeNavn(rad.kunde_id)}` }), el('div', { klasse: 'under', tekst: under })),
    el('div', { klasse: 'hoyre' }, r?.endret() ? el('span', { klasse: 'brikke ml-vent', tekst: 'Ulagret' }) : null, statusBrikke(rad)));
}

function varePris(v) {
  return typeof v.utpris === 'number' ? `${v.utpris.toLocaleString('nb-NO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} kr` : '';
}

// ---------------------------------------------------------------- «Bedriften»-kortet på Montører-siden (bare installatøren)

export function bedriftKort({ iMateriell = false } = {}) {
  if (ml.finnes !== true || !erSjef()) return null;
  const paa = mlPaa();
  const bryter = el('input', { type: 'checkbox', id: 'ml-bryter', role: 'switch', 'data-test': 'ml-bryter', checked: paa, disabled: ml.bytter, onchange: (e) => settPaa(e.target.checked) });
  return el('section', { klasse: 'kort ml-bedrift', 'data-test': 'ml-bedrift' },
    el('h2', { tekst: 'Bedriften' }),
    el('label', { klasse: 'ml-bryter', for: 'ml-bryter' }, bryter, el('span', { tekst: 'Materialliste til Tripletex' })),
    el('p', { klasse: 'liten', tekst: paa
      ? 'På: montørene lager materiallister på kunden i appen og sender dem inn. Du godkjenner og sender til Tripletex under Materiallister.'
      : 'Av: ingen nye knapper i appen eller her. Slå på for at montørene skal kunne sende materiallister til godkjenning.' }),
    paa && !iMateriell ? el('button', { type: 'button', klasse: 'knapp liten-knapp', tekst: 'Åpne Materiallister og firmaets favoritter', onclick: () => kontekst.gaaTil({ type: 'materiell' }) }) : null);
}

// ---------------------------------------------------------------- «Materiallister» i menyen

export function materiellTittel() { return { tittel: 'Materiallister', under: 'Til godkjenning og sendt til Tripletex' }; }

let favSok = '';
let favForslag = null;
export function materiellVisning() {
  if (!mlPaa()) return [el('div', { klasse: 'tom', tekst: 'Materialliste til Tripletex er slått av.' })];
  const deler = [];
  if (!ml.hentet) hentLister().then(kontekst.tegn).catch(() => {});
  if (!ml.favHentet) { ml.favHentet = true; hentFavoritter().then(kontekst.tegn); }
  const alle = [...ml.lister.values()];
  const vent = alle.filter(R.erVentende);
  deler.push(el('section', { klasse: 'kort godkjenning', 'data-test': 'ml-til-godkjenning' },
    el('h2', { tekst: `Til godkjenning (${vent.length})` }),
    vent.length ? el('p', { klasse: 'liten', tekst: erSjef() ? 'Sendt inn av montørene. Åpne lista for å endre antall, legge til eller fjerne, og trykk «Godkjenn og send».' : 'Bare installatøren kan endre og godkjenne.' }) : null,
    ...vent.map((r) => listeRad(r)),
    vent.length ? null : el('div', { klasse: 'tom', tekst: ml.hentet ? 'Ingen materiallister venter.' : 'Henter …' })));
  const andre = alle.filter((r) => !R.erVentende(r));
  if (andre.length) deler.push(el('section', { klasse: 'kort', 'data-test': 'ml-andre' }, el('h2', { tekst: 'Godkjent og sendt' }), ...andre.slice(0, 100).map((r) => listeRad(r))));
  deler.push(favorittKort());
  if (erSjef()) deler.push(bedriftKort({ iMateriell: true }));
  return deler;
}

function favorittKort() {
  const firma = ml.fav.firma ?? [];
  const k = el('section', { klasse: 'kort ml-fav', 'data-test': 'ml-firma-fav' }, el('h2', { tekst: `Firmaets favoritter (${firma.length})` }),
    el('p', { klasse: 'liten', tekst: erSjef() ? 'Vises med stjerne øverst for alle i bedriften når de lager en materialliste.' : 'Installatøren lager firmaets favoritter.' }));
  for (const f of firma) {
    k.append(el('div', { klasse: 'rad ml-favrad', 'data-test': 'ml-fav' }, el('span', { klasse: 'ml-stjerne', 'aria-hidden': 'true', tekst: '★' }),
      el('div', { klasse: 'midt' }, el('div', { klasse: 'tekst', tekst: f.navn }), el('div', { klasse: 'under', tekst: [f.tripletex_id == null ? 'Fritekst' : (f.varenr ? `Varenr. ${f.varenr}` : 'Tripletex-vare'), f.enhet].filter(Boolean).join(' · ') })),
      erSjef() ? el('div', { klasse: 'hoyre' }, el('button', { type: 'button', klasse: 'knapp liten-knapp', 'data-test': 'ml-fav-fjern', 'aria-label': `Fjern ${f.navn} fra firmaets favoritter`, tekst: 'Fjern', onclick: () => settFavoritt(f, false) })) : null));
  }
  if (!firma.length) k.append(el('div', { klasse: 'tom', tekst: 'Ingen favoritter ennå.' }));
  if (erSjef()) {
    // Varene kommer etter at feltet er tegnet: oppdater forslagene direkte (hovedfeltet tegnes ikke mens man skriver).
    if (!ml.varer) hentVarer().then(() => { kontekst.tegn(); favForslag?.(); });
    const felt = el('input', { type: 'search', id: 'ml-fav-sok', 'data-test': 'ml-fav-sok', placeholder: 'Legg til: søk i Tripletex-varene eller skriv fritekst', value: favSok, autocomplete: 'off',
      oninput: (e) => { favSok = e.target.value; tegnFavForslag(); } });
    const forslag = el('div', { klasse: 'ml-forslag', id: 'ml-fav-forslag' });
    const tegnFavForslag = () => {
      const t = R.sokVarer(ml.varer ?? [], favSok, 8);
      forslag.replaceChildren(...t.map((v) => el('button', { type: 'button', klasse: 'ml-forslagrad', 'data-test': 'ml-fav-forslag', onclick: () => { favSok = ''; document.activeElement?.blur(); settFavoritt(v, true); } },
        el('span', { klasse: 'tekst', tekst: v.navn }), el('span', { klasse: 'liten', tekst: [v.varenr, varePris(v)].filter(Boolean).join(' · ') }))),
      favSok.trim() ? el('button', { type: 'button', klasse: 'ml-forslagrad fritekst', 'data-test': 'ml-fav-fritekst', onclick: () => { const n = favSok; favSok = ''; document.activeElement?.blur(); settFavoritt({ navn: R.rensNavn(n), enhet: 'stk' }, true); } },
        el('span', { klasse: 'tekst', tekst: `Legg til som fritekst: «${R.rensNavn(favSok)}»` })) : '');
    };
    favForslag = () => { if (forslag.isConnected) tegnFavForslag(); };
    tegnFavForslag();
    k.append(el('label', { for: 'ml-fav-sok', klasse: 'liten', tekst: 'Ny favoritt' }), felt, forslag);
    if (ml.varerFeil) k.append(el('p', { klasse: 'liten', tekst: ml.varerFeil }));
  }
  return k;
}

/** Kort øverst i Skjemaer («Til godkjenning» – der skjemaer til godkjenning vises i dag). */
export function skjemaKort() {
  const vent = ventende();
  if (!vent.length) return null;
  return el('section', { klasse: 'kort godkjenning', 'data-test': 'ml-skjema-kort' },
    el('h2', { tekst: `Materiallister til godkjenning (${vent.length})` }), ...vent.map((r) => listeRad(r)));
}

// ---------------------------------------------------------------- kundens Materialliste-fane: «Til Tripletex»

export function kundeSeksjon(k) {
  if (!mlPaa()) return [];
  const lister = listerForKunde(k.id);
  const nyeHer = [...red.values()].filter((r) => r.ny && r.kundeId === k.id);
  const s = el('section', { klasse: 'kort ml-kunde', 'data-test': 'ml-kunde' },
    el('h2', { tekst: 'Til Tripletex' }),
    erSjef() && synlig(k) ? el('div', { klasse: 'knapper' }, el('button', { type: 'button', klasse: 'hoved', 'data-test': 'ml-ny', tekst: '+ Ny materialliste', onclick: () => nyListe(k.id) })) : null,
    ...nyeHer.map((r) => el('div', { klasse: 'rad', 'data-test': 'ml-kladd', onclick: () => kontekst.gaaTil({ type: 'ml', id: r.id }) }, ikon('materiell'),
      el('div', { klasse: 'midt' }, el('div', { klasse: 'tekst', tekst: 'Ny materialliste (ikke sendt inn)' }), el('div', { klasse: 'under', tekst: R.linjeSammendrag(r.linjer) })),
      el('div', { klasse: 'hoyre' }, el('span', { klasse: 'brikke ml-vent', tekst: r.venterNett ? R.STATUS.venter_nett : R.STATUS.kladd })))),
    ...lister.map((r) => listeRad(r, { visKunde: false })));
  if (!lister.length && !nyeHer.length) s.append(el('div', { klasse: 'tom', tekst: ml.hentet ? 'Ingen materiallister på kunden ennå. Montørene lager dem i appen: Kunde → Materialliste.' : 'Henter …' }));
  return [s];
}

// ---------------------------------------------------------------- én liste

export function mlTittel(id) {
  const r = red.get(id) ?? (ml.lister.get(id) ? { kundeId: ml.lister.get(id).kunde_id } : null);
  return { tittel: r ? `Materialliste ${kundeNavn(r.kundeId)}` : 'Materialliste', under: 'Til Tripletex' };
}

export function mlVisning(id) {
  const r = redigering(id);
  if (!r) {
    if (!ml.hentet) { hentLister().then(kontekst.tegn).catch(() => {}); return [el('div', { klasse: 'tom', tekst: 'Henter …' })]; }
    return [el('div', { klasse: 'tom', tekst: 'Fant ikke lista. Den kan være borte eller du har ikke tilgang.' })];
  }
  const rad = r.ny ? null : ml.lister.get(id);
  const sjef = erSjef();
  const kanRedigere = r.ny || (sjef && rad && R.kanEndres(rad) && !r.opptatt);
  if (kanRedigere) { hentVarer().then(() => tegnForslag()); hentOfte().then(() => tegnForslag()); if (!ml.favHentet) { ml.favHentet = true; hentFavoritter().then(() => tegnForslag()); } }
  const k = lager.kunder.get(r.kundeId);
  const ut = [];
  ut.push(el('div', { klasse: 'ml-topp' }, el('button', { type: 'button', klasse: 'knapp', 'data-test': 'ml-tilbake', tekst: '← Tilbake', onclick: () => kontekst.gaaTil(k && synlig(k) ? { type: 'kunde', id: k.id, fane: 'materiell' } : { type: 'materiell' }) }),
    rad ? statusBrikke(rad) : el('span', { klasse: 'brikke ml-vent', tekst: r.venterNett ? R.STATUS.venter_nett : R.STATUS.kladd })));
  const info = [['Kunde', k ? [k.navn, k.adresse].filter(Boolean).join(', ') : 'Ukjent kunde'],
    ['Fra', rad?.laget_av ? navnPaa(rad.laget_av) : null],
    ['Sendt inn', rad ? tid(rad.sendt_tid ?? rad.mottatt_tid) : null],
    ['Godkjent', rad?.godkjent_tid ? `${tid(rad.godkjent_tid)}${rad.godkjent_av ? ` av ${navnPaa(rad.godkjent_av)}` : ''}` : null],
    ['Tripletex', rad?.tripletex_tid ? `Sendt ${tid(rad.tripletex_tid)}` : null]].filter(([, v]) => v);
  const kort = el('section', { klasse: 'kort ml-detalj', 'data-test': 'ml-detalj' },
    el('dl', {}, ...info.flatMap(([n, v]) => [el('dt', { tekst: n }), el('dd', { tekst: v })])));
  if (rad && sjef && (rad.status === 'feil' || rad.status === 'uviss') && rad.feil_tekst) {
    kort.append(el('div', { klasse: 'ml-melding feil', 'data-test': 'ml-feilgrunn' }, el('strong', { tekst: `${R.statusTekst(rad)}: ` }), rad.feil_tekst));
  }
  const visIkkeKoblet = tripletexKoblet() && sjef && !kundeITripletex(r.kundeId) && (r.ny || (rad && rad.status !== 'tripletex'));
  if (visIkkeKoblet) {
    kort.append(el('div', { klasse: 'ml-melding vent', 'data-test': 'ml-kunde-ikke-koblet' }, el('span', { tekst: `${R.FEIL_TEKST.kunde_ikke_koblet}. ` }),
      el('button', { type: 'button', klasse: 'knapp liten-knapp', tekst: 'Koble kunden til Tripletex', onclick: () => kontekst.gaaTil({ type: 'kunde', id: r.kundeId }) })));
  }
  if (r.melding && !(visIkkeKoblet && r.kundeIkkeKoblet && r.melding.knapp)) {
    kort.append(el('div', { klasse: `ml-melding ${r.melding.type}`, role: 'status', 'data-test': 'ml-melding' }, el('span', { tekst: r.melding.tekst }),
      r.melding.knapp ? el('button', { type: 'button', klasse: 'knapp liten-knapp', 'data-test': 'ml-melding-knapp', tekst: r.melding.knapp.tekst, onclick: r.melding.knapp.fn }) : null));
  }
  kort.append(linjeTabell(r, kanRedigere));
  if (kanRedigere) kort.append(leggTilBoks(r));
  if (kanRedigere) {
    kort.append(el('label', { for: 'ml-merknad', klasse: 'liten', tekst: 'Merknad (valgfritt)' }),
      el('textarea', { id: 'ml-merknad', 'data-test': 'ml-merknad', maxlength: String(R.MAKS_MERKNAD), rows: '2', tekst: r.merknad,
        oninput: (e) => { r.merknad = e.target.value; tegnKnapper(); } }));
  } else if (rad?.merknad) kort.append(el('dl', {}, el('dt', { tekst: 'Merknad' }), el('dd', { tekst: rad.merknad })));
  const knapper = el('div', { klasse: 'knapper ml-knapper', id: 'ml-knapper' });
  kort.append(knapper);
  ut.push(kort);
  aktiv = { r, rad, knapper, sjef };
  tegnKnapper();
  return ut;
}

let aktiv = null; // { r, rad, knapper, sjef } – lista som vises nå (for å tegne knappene uten å tegne hele siden)

function tegnKnapper() {
  if (!aktiv) return;
  const { r, rad, knapper, sjef } = aktiv;
  const b = [];
  const dis = r.opptatt;
  const sendDis = dis || r.konflikt; // først «Last inn på nytt» – ellers er det uklart hva som sendes
  if (r.ny) {
    b.push(el('button', { type: 'button', klasse: 'hoved', 'data-test': 'ml-send-inn', disabled: dis || !r.linjer.length, tekst: 'Send inn', onclick: () => sendInn(r) }));
    b.push(el('button', { type: 'button', klasse: 'knapp fare', 'data-test': 'ml-forkast', disabled: dis, tekst: 'Forkast', onclick: async () => {
      if (r.endret() && !(await bekreft('Forkaste lista?', 'Lista er ikke sendt inn. Det du har lagt til, blir borte.', 'Forkast'))) return;
      red.delete(r.id); kontekst.gaaTil({ type: 'kunde', id: r.kundeId, fane: 'materiell' });
    } }));
  } else if (sjef && rad) {
    const endret = r.endret();
    if (R.kanEndres(rad) && endret) b.push(el('button', { type: 'button', klasse: 'knapp', 'data-test': 'ml-lagre', disabled: dis, tekst: 'Lagre endringer', onclick: () => lagreKnapp(r) }));
    if (R.kanEndres(rad) && endret) b.push(el('button', { type: 'button', klasse: 'knapp', 'data-test': 'ml-angre', disabled: dis, tekst: 'Angre endringene', onclick: () => { const s = ml.lister.get(r.id); if (s) r.lastFra(s); melding(r, null); kontekst.tegn(); } }));
    if (tripletexKoblet()) {
      if (rad.status === 'sendt' || rad.status === 'godkjent') b.push(el('button', { type: 'button', klasse: 'hoved', 'data-test': 'ml-godkjenn-send', disabled: sendDis, tekst: 'Godkjenn og send', onclick: () => godkjennOgSend(r) }));
      if (rad.status === 'feil') b.push(el('button', { type: 'button', klasse: 'hoved', 'data-test': 'ml-send-paa-nytt', disabled: sendDis, tekst: 'Send på nytt', onclick: () => godkjennOgSend(r) }));
      if (rad.status === 'uviss') {
        b.push(el('button', { type: 'button', klasse: 'hoved', 'data-test': 'ml-sjekket', disabled: sendDis, tekst: 'Jeg har sjekket i Tripletex – send på nytt', onclick: () => sjekketSendIgjen(r) }));
        b.push(el('button', { type: 'button', klasse: 'knapp', 'data-test': 'ml-kom-fram', disabled: dis, tekst: 'Den kom fram', onclick: () => komFram(r) }));
      }
    } else if (rad.status === 'sendt' || rad.status === 'feil') {
      b.push(el('button', { type: 'button', klasse: 'hoved', 'data-test': 'ml-godkjenn', disabled: sendDis, tekst: r.opptatt ? 'Lagrer …' : 'Godkjenn', onclick: () => godkjennOgSend(r) }));
    }
    if (rad.status === 'sender') b.push(el('span', { klasse: 'liten', tekst: 'Lista sendes nå. Vent litt, så oppdateres den.' }));
  } else if (!sjef) {
    b.push(el('p', { klasse: 'liten', tekst: 'Bare installatøren kan endre, godkjenne og sende til Tripletex.' }));
  }
  if (r.opptatt) b.push(el('span', { klasse: 'liten', 'data-test': 'ml-opptatt', tekst: 'Vent …' }));
  knapper.replaceChildren(...b);
}

/** Knappen «Lag som vare i Tripletex»: installatør og kontor, bare på fritekstlinjer, bare når funksjonen er på (ellers som før). */
const kanVare = (r, l) => !r.ny && R.kanLageVare({ paa: mlPaa(), koblet: tripletexKoblet(), rad: ml.lister.get(r.id), linje: l });

function linjeTabell(r, kanRedigere) {
  const t = el('table', { klasse: 'ml-linjer', 'data-test': 'ml-linjer' },
    el('thead', {}, el('tr', {}, el('th', { tekst: 'Vare' }), el('th', { tekst: 'Varenr.' }), el('th', { klasse: 'tall', tekst: 'Antall' }), el('th', { tekst: 'Enhet' }), kanRedigere ? el('th', {}, el('span', { klasse: 'skjult-tekst', tekst: 'Fjern' })) : null)));
  const tb = el('tbody');
  r.linjer.forEach((l) => {
    const fri = l.tripletex_id == null;
    const antall = kanRedigere
      ? el('input', { type: 'text', inputmode: 'decimal', klasse: `ml-antall${r.feilFelt.has(l.id) ? ' ugyldig' : ''}`, 'data-test': 'ml-antall', 'aria-label': `Antall ${l.navn}`, value: R.antallTekst(l.antall),
        oninput: (e) => {
          const n = R.tolkAntall(e.target.value);
          if (n == null) { r.feilFelt.add(l.id); e.target.classList.add('ugyldig'); } else { r.feilFelt.delete(l.id); e.target.classList.remove('ugyldig'); l.antall = n; }
          tegnKnapper();
        },
        onkeydown: (e) => { if (e.key === 'Enter') e.target.blur(); } })
      : el('span', { tekst: R.antallTekst(l.antall) });
    tb.append(el('tr', { 'data-test': 'ml-linje', 'data-linje': l.id },
      el('td', {}, el('span', { tekst: l.navn }), fri ? el('span', { klasse: 'brikke ml-fri', tekst: l.kilde === 'romkart' ? 'fritekst (romkart)' : 'fritekst' }) : null,
        kanVare(r, l) && r.vare?.linjeId !== l.id ? el('button', { type: 'button', klasse: 'knapp liten-knapp ml-lag-vare', 'data-test': 'ml-lag-vare', disabled: r.opptatt, tekst: 'Lag som vare i Tripletex', onclick: () => aapneVare(r, l) }) : null),
      el('td', { tekst: l.varenr || '' }),
      el('td', { klasse: 'tall' }, antall),
      el('td', { tekst: l.enhet || 'stk' }),
      kanRedigere ? el('td', {}, el('button', { type: 'button', klasse: 'knapp liten-knapp', 'data-test': 'ml-fjern', 'aria-label': `Fjern ${l.navn}`, tekst: 'Fjern', onclick: () => {
        r.linjer = r.linjer.filter((x) => x.id !== l.id); r.feilFelt.delete(l.id); if (r.vare?.linjeId === l.id) r.vare = null; kontekst.tegn();
      } })) : null));
    if (r.vare?.linjeId === l.id) tb.append(el('tr', { 'data-test': 'ml-vare-rad' }, el('td', { colspan: '5' }, vareRad(r))));
  });
  if (!r.linjer.length) tb.append(el('tr', {}, el('td', { colspan: '5', klasse: 'tom', tekst: kanRedigere ? 'Ingen varer ennå. Søk under, eller hent forslag fra romkart.' : 'Ingen linjer.' })));
  t.append(tb);
  return t;
}

let forslagBoks = null; let forslagR = null;

function leggTil(r, v, kilde) {
  const for_ = r.linjer;
  r.linjer = R.leggTilVare(r.linjer, v, kilde);
  r.sok = '';
  if (r.linjer === for_) melding(r, r.linjer.length >= R.MAKS_LINJER ? `Lista kan ha høyst ${R.MAKS_LINJER} linjer.` : 'Skriv et navn på varen.', 'feil');
  else melding(r, r.linjer.length > for_.length ? null : `«${R.rensNavn(v.navn)}»: antallet er økt med 1.`, 'info');
  document.activeElement?.blur(); // hovedfeltet tegnes ikke mens et felt har fokus (app.js)
  kontekst.tegn();
  setTimeout(() => document.getElementById('ml-sok')?.focus(), 0);
}

function leggTilBoks(r) {
  const felt = el('input', { type: 'search', id: 'ml-sok', 'data-test': 'ml-sok', autocomplete: 'off', value: r.sok,
    placeholder: 'Søk i varene (navn eller varenummer) eller skriv fritekst',
    oninput: (e) => { r.sok = e.target.value; tegnForslag(); },
    onkeydown: (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      const t = R.sokVarer(ml.varer ?? [], r.sok, 1);
      if (t.length) leggTil(r, t[0], 'register'); else if (r.sok.trim()) leggTil(r, { navn: r.sok }, 'fritekst');
    } });
  forslagBoks = el('div', { klasse: 'ml-forslag', 'data-test': 'ml-forslag' });
  forslagR = r;
  tegnForslag();
  return el('div', { klasse: 'ml-legg-til' },
    el('label', { for: 'ml-sok', klasse: 'liten', tekst: 'Legg til vare' }), felt, forslagBoks,
    el('div', { klasse: 'knapper' }, el('button', { type: 'button', klasse: 'knapp', 'data-test': 'ml-romkart', tekst: 'Hent forslag fra romkart', onclick: () => romkart(r) })),
    ml.varerFeil ? el('p', { klasse: 'liten', tekst: ml.varerFeil }) : null);
}

function tegnForslag() {
  const r = forslagR;
  if (!forslagBoks || !r || !forslagBoks.isConnected) return;
  const sok = r.sok.trim();
  const ut = [];
  const rad = (v, kilde, merke = null) => el('button', { type: 'button', klasse: 'ml-forslagrad', 'data-test': `ml-forslag-${kilde}`, onclick: () => leggTil(r, v, kilde) },
    merke ? el('span', { klasse: 'ml-stjerne', 'aria-hidden': 'true', tekst: merke }) : null,
    el('span', { klasse: 'tekst', tekst: v.navn }),
    el('span', { klasse: 'liten', tekst: [v.varenr ? `Varenr. ${v.varenr}` : (v.tripletex_id == null ? 'Fritekst' : ''), varePris(v)].filter(Boolean).join(' · ') }));
  if (!sok) {
    // Før man skriver: «Ofte brukt» (to lister) og favoritter (★) øverst (FORMAT §3).
    if (ml.fav.firma?.length) ut.push(el('div', { klasse: 'ml-forslag-tittel', tekst: 'Firmaets favoritter' }), ...ml.fav.firma.slice(0, 20).map((v) => rad(v, 'favoritt', '★')));
    if (ml.fav.mine?.length) ut.push(el('div', { klasse: 'ml-forslag-tittel', tekst: 'Mine favoritter' }), ...ml.fav.mine.slice(0, 20).map((v) => rad(v, 'favoritt', '★')));
    if (ml.ofte.firma?.length) ut.push(el('div', { klasse: 'ml-forslag-tittel', tekst: 'Ofte brukt i firmaet' }), ...ml.ofte.firma.map((v) => rad(v, 'ofte')));
    if (ml.ofte.mine?.length) ut.push(el('div', { klasse: 'ml-forslag-tittel', tekst: 'Ofte brukt av deg' }), ...ml.ofte.mine.map((v) => rad(v, 'ofte')));
  } else {
    const t = R.sokVarer(ml.varer ?? [], sok, 8);
    ut.push(...t.map((v) => rad(v, 'register')));
    ut.push(el('button', { type: 'button', klasse: 'ml-forslagrad fritekst', 'data-test': 'ml-fritekst', onclick: () => leggTil(r, { navn: sok }, 'fritekst') },
      el('span', { klasse: 'tekst', tekst: `Legg til som fritekst: «${R.rensNavn(sok)}»` })));
  }
  forslagBoks.replaceChildren(...ut);
}

async function romkart(r) {
  try {
    const forslag = await kontekst.romkart(r.kundeId);
    const f = R.leggTilRomkart(r.linjer, forslag);
    r.linjer = f.linjer;
    melding(r, !forslag.length ? 'Ingenting tegnet inn i romkartet på kunden.'
      : `${f.lagtTil} ${f.lagtTil === 1 ? 'linje' : 'linjer'} lagt til fra romkart${f.hoppetOver ? ` (${f.hoppetOver} sto der fra før og ble hoppet over)` : ''}.`, 'info');
  } catch (e) { melding(r, `Kunne ikke hente romkart: ${R.feilTekst(e)}`, 'feil'); }
  kontekst.tegn();
}
