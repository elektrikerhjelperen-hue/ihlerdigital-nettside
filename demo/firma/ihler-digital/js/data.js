// Data fra serveren (firmaets funksjoner i public, FIRMA.rpc + navn; tabellene i firmaets skjema). Bare i minnet.
import { rpc, ApiFeil, lastOppFil, lastOppIDelerTil, funksjon, baseVersjon, sperrBase } from './api.js';
import { KREVER_MIGRERING } from './basekrav.js';
import { baseForGammel } from './baselogikk.js';
import { klargjor, DEL_GRENSE } from './bildefil.js';
import { FIRMA } from './firma.js';
import { brukEndringer, flettFelt, brukValg, sammeSomServer, hentSti, utdragForskjell } from './flett.js';
import { medDatoer } from './tid.js';
import { linjeForm, linjeBeskrivelse } from './tilbudlogikk.js';
import { fyllInn, plassVerdier } from './tilbudmal.js';
import { medTider } from './fravaerlogikk.js';
import { settTyper, settRoller } from './typer.js';
import { settSlagNavn } from './sjekklogikk.js';

export const S = {
  oppsett: null, // svaret fra <rpc>mitt_oppsett
  baseGammel: false, // basen mangler migreringen nettsiden krever (jobb 1351)
  // medlemskapet som er valgt: { firma_id, firma_navn, medlem_id, navn, rolle, kalender (= ser alle), ser, leder, eier,
  //   niva: { del: 0 av | 1 se | 2 endre } (regnet ut på serveren), oppsett: { moduler, roller, typer } }
  firma: null,
  medlemmer: [], // alle i firmaet
};

/** Ute av firmaet (fjernet mens noe var åpent, jobb 1404 B6): en forståelig feil, aldri «Cannot read properties of null». */
export class UtenFirma extends Error {
  constructor() { super('Du er ikke lenger med i firmaet (fjernet av lederen?). Det du har skrevet, står her til du lukker – kopier det om du trenger det.'); this.utenFirma = true; }
}
const F = () => { if (!S.firma) throw new UtenFirma(); return S.firma.firma_id; };

// ---------------------------------------------------------------- samtidige endringer (jobb 1404, funn M2 og B6)
const HVA = { avtale: 'Avtalen', kunde: 'Kunden', tilbud: 'Tilbudet', fravaer: 'Fraværet' };
/** Raden er slettet av en annen mens vi skrev: «Avtalen er slettet av Marit.» Det som er skrevet, står (dialogen lukkes ikke). */
export class Slettet extends Error {
  constructor(hva, navn) {
    super(`${HVA[hva] ?? 'Dette'} er slettet av ${navn || 'en kollega'}. Det du har skrevet, står her – kopier det om du trenger det.`);
    this.slettet = true; this.hva = hva; this.navn = navn;
  }
}
/** { navn, meg, slettet, endret } for siste endring (serveren), eller null (ukjent / eldre server uten funksjonen). */
export async function endretInfo(hva, id) {
  if (!S.firma || !id) return null;
  try { return await rpc('endret_info', { p_firma: F(), p_hva: hva, p_id: String(id) }); } catch { return null; }
}
const hvem = (info) => (!info ? '' : info.meg ? 'deg' : info.navn || '');
/** Feilen forklart: er raden (eller kunden) slettet, Slettet i stedet for «Du har ikke lov» / «Finnes ikke lenger». */
async function forklar(e, ...rader) {
  if (!(e instanceof ApiFeil) || !['P0002', '42501', 'PT409'].includes(e.kode)) return e;
  if (e.kode === 'PT409' && e.message !== 'versjon') return e;
  for (const [hva, id] of rader) {
    const info = id ? await endretInfo(hva, id) : null;
    if (info?.slettet) return new Slettet(hva, hvem(info));
  }
  if (e.kode === '42501' && S.firma) {
    // Fjernet fra firmaet eller ny rolle mens noe var åpent (B6): si det, i stedet for bare «Du har ikke lov til dette».
    const n = await rpc('mitt_oppsett').then((o) => (o.medlemskap ?? []).find((m) => m.firma_id === S.firma?.firma_id) ?? null, () => undefined);
    if (n === null) return new UtenFirma();
    if (n && n.rolle !== S.firma.rolle) {
      return Object.assign(new Error(`Rollen din er endret til ${rolleNavn(n.rolle)}, og den kan ikke lagre dette. Det du har skrevet, står her – kopier det om du trenger det.`), { tilgang: true });
    }
  }
  return e;
}

/**
 * Hvem som velger når to har endret det samme (ui.js: konfliktdialogen). velger(konflikter, navn) → ['min'|'deres'|'begge', …].
 * Uten velger (f.eks. i tester): «begge» – ingenting forsvinner.
 */
let velger = null;
export const settKonfliktVelger = (fn) => { velger = fn; };
/**
 * 409: legg våre endrede felt (`felt`, fra `grunnlag`) oppå serverens ferske rad. Det begge har endret ulikt, spørres brukeren om.
 * Gir feltene som skal sendes (null = ingenting igjen å sende).
 */
async function flettMedSporsmal(hva, id, grunnlag, felt, fersk, regler) {
  const { felt: f, konflikter } = flettFelt(grunnlag, felt, fersk, regler);
  let ut = f;
  if (konflikter.length) {
    const info = await endretInfo(hva, id);
    for (const k of konflikter) {
      k.maks = regler.maks?.[k.sti] ?? null;
      const { vis, visPar } = regler.lister?.[k.sti] ?? {};
      if (visPar) [k.visMin, k.visDeres] = visPar(k.min, k.deres, fersk);
      else if (vis) { k.visMin = vis(k.min, fersk); k.visDeres = vis(k.deres, fersk); }
      if (k.slag === 'element' && !regler.lister?.[k.sti]?.nyId) k.begge = false; // f.eks. én linje per vare
    }
    const navn = info?.meg ? 'Du (et tidligere lagringsforsøk)' : info?.navn || 'En kollega'; // navn kan mangle (eldre server / uten nett)
    const firma = S.firma?.firma_id;
    const valg = velger ? await velger(konflikter, navn, hva) : konflikter.map(() => 'begge');
    if (S.firma?.firma_id !== firma) throw new UtenFirma(); // firma byttet/fjernet mens spørsmålet sto: ikke send til et annet firma
    // «Begge» som blir for langt (også uten dialog): ikke lagre i stillhet med noe kuttet bort.
    const forLang = konflikter.find((k, i) => (valg[i] ?? 'begge') === 'begge' && k.slag === 'tekst' && k.maks && k.begge.length > k.maks);
    if (forLang) throw new Error(`Ikke lagret – ${navn === 'En kollega' ? 'en kollega' : navn} endret teksten samtidig, og begge sammen blir for langt. Det du har skrevet, står her.`);
    ut = brukValg(f, konflikter, valg, regler);
  }
  // Lister sammenlignes i samme form som de sendes (tilbudslinjer: vare og antall, ikke serverens navn og pris).
  const form = (sti, v) => (regler.lister?.[sti]?.form && Array.isArray(v) ? v.map(regler.lister[sti].form) : v);
  const ferskForm = Object.fromEntries(Object.keys(ut).map((sti) => [sti, form(sti, hentSti(fersk, sti))]));
  return sammeSomServer(Object.fromEntries(Object.entries(ut).map(([sti, v]) => [sti, form(sti, v)])), ferskForm) ? null : ut;
}
// Formen er den samme som tilbudskjemaet sender: vare og antall, og egen pris / rabatt / tilvalg når linja har det (jobb 1644).
const LINJER = {
  nokkel: (l) => l.vare_id, form: linjeForm,
  vis: (l, fersk) => linjeBeskrivelse(l, fersk.linjer?.find((x) => x.vare_id === l?.vare_id)?.navn ?? 'vare'),
};

// Delene i et tilbud etter mal (jobb 1644): nøkkel = blokkens id. I spørsmålet vises teksten slik kunden leser den ({fornavn} → navnet),
// og er den lang, vises begge fra der de begynner å bli ulike (jobb 1655), så forskjellen synes.
const blokkTekst = (b, fersk) => {
  if (!b) return '(tatt bort)';
  const selger = medlem(fersk?.laget_av);
  const v = plassVerdier({ ...fersk, selger_navn: selger ? visningsnavn(selger) : '' });
  const tekst = [b.tittel, b.hilsen, ...(b.avsnitt ?? []), ...(b.punkter ?? []).map((p) => (typeof p === 'string' ? p : p.tittel))]
    .filter((x) => typeof x === 'string' && x.trim()).map((x) => fyllInn(x, v, fersk?.linjer ?? [])).join(' – ').replace(/\*\*|==/g, '');
  return tekst || b.type;
};
const BLOKKER = {
  nokkel: (b) => b.id,
  visPar: (min, deres, fersk) => {
    const [a, b] = utdragForskjell(blokkTekst(min, fersk), blokkTekst(deres, fersk), 300);
    return [`${min?.av ? '(skjult) ' : ''}${a}`, `${deres?.av ? '(skjult) ' : ''}${b}`];
  },
};

// Tilgangen følger firmaoppsettet (roller, deler av/på) og er regnet ut på serveren (niva i firmaskjemaet). Serveren
// sjekker det samme ved hvert kall; her styrer det bare hva som vises.
/** 0 = av, 1 = se, 2 = endre. */
export const niva = (del) => S.firma?.niva?.[del] ?? 0;
export const kanSe = (del) => niva(del) >= 1;
/** Endre i delen. For 'kalender': hele firmaets kalender (kan(…, 'kalender', true) på serveren). */
export const kanSkrive = (del) => niva(del) === 2 && (del !== 'kalender' || !!S.firma?.kalender);
/** Leder (eier og lederroller): prisliste, sjekklistemaler, firmatema. */
export const erLeder = () => !!S.firma?.leder;
/** Setter opp avtaler (for dem de ser). Samme regel som kan_planlegge på serveren. */
export const erPlanlegger = () => niva('kalender') === 2;
/** Utfører jobbene: Min dag er startsiden. */
export const erMontor = () => kanSe('kalender') && !erPlanlegger();
export const kanTilbud = () => niva('tilbud') === 2;
/** Ser jeg kalenderen til denne personen? (ser i firmaskjemaet på serveren) */
export const ser = (id) => !!S.firma && (!!S.firma.kalender || id === S.firma.medlem_id || (S.firma.ser ?? []).includes(id));
/** Firmaets roller (nøkkel, navn, leder, rettigheter, valgfrie, innsyn, standard, skjult). */
export const roller = () => S.firma?.oppsett?.roller ?? [];
export const rolle = (nokkel) => roller().find((r) => r.nokkel === nokkel) ?? null;
export const rolleNavn = (nokkel) => rolle(nokkel)?.navn ?? nokkel ?? '';
/** En ansatt som utfører jobbene (rollen planlegger ikke) – står først i kalenderen og får forslag først. */
export const erUtforer = (m) => { const r = rolle(m?.rolle); return !!r && !r.leder && r.rettigheter?.kalender !== 'endre'; };
export const kanPlanlegge = (id) => erPlanlegger() && ser(id);

// ---------------------------------------------------------------- oppsett og firma

/**
 * Har basen migreringen nettsiden krever (js/basekrav.js)? Nei (eller funksjonen finnes ikke ennå) → S.baseGammel og sperre
 * i api.js: ingenting lagres, og appen viser «Systemet oppdateres – prøv igjen om litt» (jobb 1351).
 */
export async function sjekkBase() {
  let har = null;
  if (KREVER_MIGRERING) {
    try { har = await baseVersjon(); } catch (e) {
      // Bare «funksjonen finnes ikke» betyr at basen er eldre. Andre feil (nett, 500 …) gir ingen sperre: mitt_oppsett avgjør.
      if (!(e instanceof ApiFeil && (e.kode === 'PGRST202' || e.kode === '42883'))) { S.baseGammel = false; sperrBase(false); return false; }
    }
  }
  S.baseGammel = baseForGammel(KREVER_MIGRERING, har);
  sperrBase(S.baseGammel);
  return S.baseGammel;
}

export async function hentOppsett() {
  if (await sjekkBase()) return S.oppsett; // basen er eldre enn nettsiden: ikke noe mer før den er oppdatert
  S.oppsett = await rpc('mitt_oppsett');
  const liste = S.oppsett.medlemskap ?? [];
  const valgt = liste.find((m) => m.firma_id === S.firma?.firma_id) ?? liste[0] ?? null;
  S.firma = valgt;
  settTyper(valgt?.oppsett?.typer ?? []);
  settRoller(valgt?.oppsett?.roller ?? []);
  return S.oppsett;
}

export const lagFirma = (navn, mittNavn) => rpc('lag_firma', { p_navn: navn, p_mitt_navn: mittNavn });
/** Den inviterte godtar en invitasjon fra <rpc>mitt_oppsett.invitasjoner (jobb 1981: blir ikke med i et firma uten å ha sagt ja). */
export const godtaInvitasjon = (medlem) => rpc('godta_invitasjon', { p_medlem: medlem });

export async function hentMedlemmer() {
  const firma = F();
  const m = await rpc('medlemmer', { p_firma: firma });
  if (S.firma?.firma_id === firma) S.medlemmer = m; // byttet firma mens svaret var på vei: det hører ikke hjemme her
  return S.medlemmer;
}

/** Personene i kalenderen: alle i firmaet (ikke fjernet) som jeg ser. Montører først, så etter navn. */
export const personer = () => S.medlemmer
  .filter((m) => m.status !== 'fjernet' && !m.support && ser(m.id)) // leverandørens support (jobb 1845) er ikke i kalenderen
  .sort((a, b) => (erUtforer(a) ? 0 : 1) - (erUtforer(b) ? 0 : 1) || visningsnavn(a).localeCompare(visningsnavn(b), 'nb'));
/** Dem jeg kan sette opp avtaler for. */
export const planbare = () => personer().filter((m) => kanPlanlegge(m.id));
export const medlem = (id) => S.medlemmer.find((m) => m.id === id) ?? null;
/** Personens farge i kalenderen. */
export const farge = (id) => medlem(id)?.farge ?? '#676767';
export const visningsnavn = (m) => (m ? (m.navn || m.epost.split('@')[0]) : 'Ukjent');

/** v = { epost, navn, rolle, kalender (= ser alle), tilgang: [valgfrie deler den ansatte får] } */
export const inviter = (v) => rpc('inviter', {
  p_firma: F(), p_epost: v.epost, p_navn: v.navn, p_rolle: v.rolle, p_kalender: !!v.kalender, p_tilgang: v.tilgang ?? [],
});
/** Lagrer bare feltene i `felt` (navn, rolle, kalender = ser alle, ser, tilgang, farge). */
export const endreMedlem = (id, felt) => rpc('endre_medlem', { p_firma: F(), p_medlem: id, p_felt: felt });
export const fjernMedlem = (id) => rpc('fjern_medlem', { p_firma: F(), p_medlem: id });
/** Leverandørens supportlogg for firmaet (jobb 1845, bare ledere): nyeste først. */
export const hentSupportLogg = () => rpc('support_logg', { p_firma: F() });
/** Logg ut på alle enheter (jobb 1778): null = meg selv (alle kan), ellers en ansatt (leder). Gir { okter, meg }. */
export const loggUtAlleEnheter = (id) => rpc('logg_ut_alle_enheter', { p_firma: id ? F() : (S.firma?.firma_id ?? null), p_medlem: id });

// ---------------------------------------------------------------- kunder

export const KUNDEFELT = ['navn', 'adresse', 'postnr', 'poststed', 'telefon', 'epost', 'notat'];

export const hentKunder = (sok = '', grense = 500) => rpc('kunder', { p_firma: F(), p_sok: sok || null, p_grense: grense });
export async function hentKunde(id) {
  const [k] = await rpc('kunde', { p_firma: F(), p_id: id });
  return k ?? null;
}

/**
 * Ny kunde (grunnlag null) eller lagre bare feltene som er endret fra `grunnlag`.
 * Har en annen endret kunden i mellomtiden (409), flettes det per felt: andres endringer i andre felt beholdes,
 * notatet endret av begge gir spørsmål (velger), ellers vinner våre endringer i felt begge har endret. Gir { rad, flettet }.
 */
export async function lagreKunde(grunnlag, verdier, { id = null, forsok = 0 } = {}) {
  if (!grunnlag) {
    // id = fast id for nytt forsøk etter nettbrudd (utboks.js): kom forrige forsøk fram selv om svaret ble borte, er kunden der alt.
    try {
      const [rad] = await rpc('lagre_kunde', { p_firma: F(), p_id: id ?? crypto.randomUUID(), p_felt: verdier, p_versjon: null });
      return { rad, flettet: false };
    } catch (e) {
      const fins = id && !(e instanceof ApiFeil && e.kode === 'nett') ? await hentKunde(id).catch(() => null) : null;
      // Det som er rettet i feltene siden forrige forsøk, lagres på kunden som alt finnes (ikke stille borte, jobb 1337).
      if (fins) return lagreKunde(fins, verdier);
      throw e;
    }
  }
  const { ny, felt } = brukEndringer(grunnlag, verdier);
  if (!felt.length) return { rad: grunnlag, flettet: false };
  const send = (rad, versjon) => rpc('lagre_kunde', {
    p_firma: F(), p_id: grunnlag.id, p_felt: Object.fromEntries(felt.map((f) => [f, rad[f]])), p_versjon: versjon,
  });
  try {
    const [rad] = await send(ny, grunnlag.versjon);
    return { rad, flettet: false };
  } catch (e) {
    if (!(e instanceof ApiFeil && e.kode === 'PT409' && e.message === 'versjon') || forsok >= 3) throw await forklar(e, ['kunde', grunnlag.id]);
    const fersk = await hentKunde(grunnlag.id);
    if (!fersk || fersk.slettet_tid) throw await forklar(new ApiFeil(409, 'P0002', 'fant ikke kunden'), ['kunde', grunnlag.id]);
    // Notatet endret av begge: spørsmål (jobb 1404). Andre felt: våre endringer oppå serverens, som før.
    const ut = await flettMedSporsmal('kunde', grunnlag.id, grunnlag, Object.fromEntries(felt.map((f) => [f, ny[f]])), fersk, { tekst: ['notat'], maks: { notat: 4000 } });
    if (!ut) return { rad: fersk, flettet: true };
    return { ...(await lagreKunde(fersk, ut, { forsok: forsok + 1 })), flettet: true };
  }
}

export const slettKunde = (id) => rpc('slett_kunde', { p_firma: F(), p_id: id });

// ---------------------------------------------------------------- kundenotater (jobb 1285)
/** Notatene til kunden, nyeste først: { id, tekst, navn (hvem), opprettet, versjon, egen, kan_endre }. */
export const hentKundenotater = (kunde) => rpc('kundenotater', { p_firma: F(), p_kunde: kunde });
/**
 * Nytt notat (versjon null; samme id to ganger gir ett notat) eller retting. tid = når det ble sagt (kø uten nett).
 * avtale = jobben notatet er skrevet på (jobb 1406: Min dag / avtalen); sendes bare når den er satt (eldre server uten p_avtale).
 */
export async function lagreKundenotat({ id = crypto.randomUUID(), kunde, tekst, versjon = null, tid = null, avtale = null }) {
  const p = { p_firma: F(), p_id: id, p_kunde: kunde, p_tekst: tekst, p_versjon: versjon, p_tid: tid };
  if (!avtale) return rpc('lagre_kundenotat', p);
  try { return await rpc('lagre_kundenotat', { ...p, p_avtale: avtale }); } catch (e) {
    if (e?.kode !== 'PGRST202') throw e;
    return rpc('lagre_kundenotat', p); // basen har ikke fått 0017 ennå: notatet lagres på kunden uten koblingen (aldri «ikke sendt»)
  }
}
export const slettKundenotat = (id) => rpc('slett_kundenotat', { p_firma: F(), p_id: id });

// ---------------------------------------------------------------- avtaler

export async function hentAvtaler(fra, til, { kunde = null, bareMine = false } = {}) {
  const rader = await rpc('avtaler', {
    p_firma: F(), p_fra: fra.toISOString(), p_til: til.toISOString(), p_kunde: kunde, p_bare_mine: bareMine,
  });
  return rader.map(medDatoer);
}

/** Feil når avtalen overlapper en annen for samme montør. `annen` = den andre avtalen. */
export class Dobbeltbooking extends Error {
  constructor(annen) { super('dobbeltbooking'); this.annen = annen; }
}

const tilServer = (felt) => {
  const ut = { ...felt };
  for (const k of ['start', 'slutt']) if (ut[k] instanceof Date) ut[k] = ut[k].toISOString();
  return ut;
};

/**
 * Ny avtale (gammel null) eller endring. Kaster Dobbeltbooking når serveren finner overlapp og tillat er false.
 * Ved 409 versjon (en annen har endret avtalen): hent fersk og flett (notat endret av begge → spørsmål).
 */
export async function hentAvtale(id) {
  const [a] = await rpc('avtale', { p_firma: F(), p_id: id });
  return a ? medDatoer(a) : null;
}

export async function lagreAvtale(gammel, felt, { tillat = false, forsok = 0, id = null } = {}) {
  // id = fast id for ny avtale som prøves på nytt etter nettbrudd (utboks.js), så den ikke lages to ganger.
  const send = (versjon) => rpc('lagre_avtale', {
    p_firma: F(), p_id: gammel?.id ?? id ?? crypto.randomUUID(), p_felt: tilServer(felt), p_versjon: versjon, p_tillat_konflikt: tillat,
  });
  try {
    const [rad] = await send(gammel?.versjon ?? null);
    return medDatoer(rad);
  } catch (e) {
    if (e instanceof ApiFeil && e.kode === 'PT409' && e.message === 'dobbeltbooking') {
      const d = e.detaljer ?? {};
      throw new Dobbeltbooking({ ...d, start: new Date(d.start), slutt: new Date(d.slutt) });
    }
    if (gammel && forsok < 3 && e instanceof ApiFeil && e.kode === 'PT409' && e.message === 'versjon') {
      const fersk = await hentAvtale(gammel.id);
      if (!fersk) throw await forklar(new ApiFeil(409, 'P0002', 'fant ikke avtalen'), ['avtale', gammel.id]);
      // Notatet endret av begge: spørsmål (jobb 1404). Andre felt: våre oppå serverens (andres endringer i andre felt står).
      const ut = await flettMedSporsmal('avtale', gammel.id, gammel, felt, fersk, { tekst: ['notat'], maks: { notat: 2000 } });
      return ut ? lagreAvtale(fersk, ut, { tillat, forsok: forsok + 1 }) : fersk;
    }
    if (!gammel && id && !(e instanceof ApiFeil && e.kode === 'nett')) {
      const fins = await hentAvtale(id).catch(() => null);
      if (fins) return fins; // forrige forsøk kom fram, bare svaret ble borte
    }
    throw await forklar(e, ['avtale', gammel?.id], ['kunde', felt.kunde_id ?? gammel?.kunde_id]);
  }
}

export const slettAvtale = (a) => rpc('slett_avtale', { p_firma: F(), p_id: a.id, p_versjon: a.versjon });
export const merkFerdig = (a, ferdig) => rpc('merk_ferdig', { p_firma: F(), p_id: a.id, p_ferdig: ferdig });

// ---------------------------------------------------------------- prisliste og tilbud

export const hentPrisliste = () => rpc('prisliste', { p_firma: F() });
export const eksempelPrisliste = () => rpc('eksempel_prisliste', { p_firma: F() });
/** Ny vare (gammel null) eller endring. { id } = fast id for ny vare: nytt forsøk etter at svaret ble borte gir aldri to varer. */
export async function lagrePrisvare(gammel, felt, { id = null } = {}) {
  try {
    const [rad] = await rpc('lagre_prisvare', { p_firma: F(), p_id: gammel?.id ?? id ?? crypto.randomUUID(), p_felt: felt, p_versjon: gammel?.versjon ?? null });
    return rad;
  } catch (e) {
    if (!gammel && id && e instanceof ApiFeil && e.kode === '23505') {
      // Forrige forsøk kom fram (samme id finnes): varen er der. Det som er rettet siden, lagres på den.
      const fins = (await hentPrisliste().catch(() => [])).find((v) => v.id === id);
      if (fins) {
        const norm = (k, v) => { const t = String(v ?? '').trim(); return k === 'stikkord' ? t.toLowerCase() : t; }; // serveren: stikkord små bokstaver
        const endret = Object.fromEntries(Object.entries(felt).filter(([k, v]) => k !== 'slag' && norm(k, fins[k]) !== norm(k, v)));
        return Object.keys(endret).length ? lagrePrisvare(fins, endret) : fins;
      }
    }
    throw e;
  }
}

/** Kalenderabonnement (jobb 1593): min lenke (status, aldri nøkkelen), ny lenke (nøkkelen gis bare nå), slå av, lederens valg av innhold. */
// ---------------------------------------------------------------- fravær (jobb 1596)
// Den ansatte styrer sitt eget, lederen alles; andre får bare «borte» (uten type og merknad) fra serveren.

/** Er delen «fravaer» på for firmaet (av som standard)? */
export const fravaerPa = () => S.firma?.oppsett?.moduler?.fravaer === true;
let fravaerOppsettNa = { firma: null, o: null };
/** { pa, typer: [{ nokkel, navn }], leder, medlem_id } – hentes én gang per firma. */
export async function hentFravaerOppsett() {
  if (fravaerOppsettNa.firma === F() && fravaerOppsettNa.o) return fravaerOppsettNa.o;
  const o = await rpc('fravaer_oppsett', { p_firma: F() });
  fravaerOppsettNa = { firma: S.firma?.firma_id, o };
  return o;
}
export const fravaerTyper = () => (fravaerOppsettNa.firma === S.firma?.firma_id ? fravaerOppsettNa.o?.typer ?? [] : []);
/** Kan jeg endre dette fraværet? (eget, eller lederen) – serveren sjekker det samme. */
export const kanEndreFravaer = (f) => !!S.firma && !!f && (f.medlem_id === S.firma.medlem_id || erLeder());

export async function hentFravaer(fra, til) {
  if (!fravaerPa()) return [];
  return (await rpc('fravaer', { p_firma: F(), p_fra: fra.toISOString(), p_til: til.toISOString() })).map(medTider);
}
export async function hentFravaerEn(id) {
  const f = await rpc('fravaer_en', { p_firma: F(), p_id: id });
  return f ? medTider(f) : null;
}
/**
 * Nytt fravær (gammel null, fast id så et nytt forsøk etter nettbrudd ikke lager to) eller endring av feltene i `felt`.
 * Ved 409 (endret av en annen/fra en annen enhet): hent fersk og flett – merknaden endret av begge gir spørsmål.
 */
export async function lagreFravaer(gammel, felt, { id = null, forsok = 0 } = {}) {
  const pid = gammel?.id ?? id ?? crypto.randomUUID();
  try {
    return medTider(await rpc('lagre_fravaer', { p_firma: F(), p_id: pid, p_felt: felt, p_versjon: gammel?.versjon ?? null }));
  } catch (e) {
    if (gammel && forsok < 3 && e instanceof ApiFeil && e.kode === 'PT409' && e.message === 'versjon') {
      const fersk = await hentFravaerEn(gammel.id);
      if (!fersk) throw new Error('Fraværet er slettet av en annen. Det du har skrevet, står her – kopier det om du trenger det.');
      const ut = await flettMedSporsmal('fravaer', gammel.id, gammel, felt, fersk, { tekst: ['merknad'], maks: { merknad: 300 } });
      return ut ? lagreFravaer(fersk, ut, { forsok: forsok + 1 }) : fersk;
    }
    if (!gammel && !(e instanceof ApiFeil && e.kode === 'nett')) {
      const fins = await hentFravaerEn(pid).catch(() => null);
      // forrige forsøk kom fram, bare svaret ble borte (samme person og type – ellers er det ikke vårt)
      if (fins && fins.medlem_id === (felt.medlem_id ?? S.firma?.medlem_id) && (!fins.full || fins.type === felt.type)) return fins;
    }
    throw await forklar(e);
  }
}
export async function slettFravaer(f) {
  try { await rpc('slett_fravaer', { p_firma: F(), p_id: f.id, p_versjon: f.versjon }); } catch (e) {
    if (e instanceof ApiFeil && e.kode === 'PT409') throw new Error('Fraværet er endret av en annen i mellomtiden. Lukk og åpne det på nytt.');
    if (e instanceof ApiFeil && e.kode === 'P0002') return; // allerede slettet
    throw await forklar(e);
  }
}

export const hentKalenderlenke = () => rpc('kalenderlenke', { p_firma: F() });
export const nyKalenderlenke = () => rpc('ny_kalenderlenke', { p_firma: F() });
export const stoppKalenderlenke = () => rpc('stopp_kalenderlenke', { p_firma: F() });
export const lagreKalenderabo = (innhold) => rpc('lagre_kalenderabo', { p_firma: F(), p_innhold: innhold });
/** Firmaets vilkårstekst for tilbud (tom = ingen). Lederen retter den; «Send» kopierer den til tilbudet. */
export const hentVilkar = () => rpc('vilkar', { p_firma: F() });
export const lagreVilkar = (tekst) => rpc('lagre_vilkar', { p_firma: F(), p_tekst: tekst });
/**
 * Firmaets kontaktinfo (jobb 1408: telefon, epost, orgnr, adresse – alle valgfrie). Vises nederst på tilbudet, kundesiden og
 * PDF-ene. Lederen retter den samme sted som vilkårene. Huskes for firmaet til den hentes på nytt (bare firmaets egne
 * opplysninger, ingen kundedata). En eldre server uten funksjonen gir {} (ingenting vises).
 */
let kontaktNa = { firma: null, k: {} };
export const firmaKontakt = () => (kontaktNa.firma === F() ? kontaktNa.k : {});
export async function hentKontakt() {
  const firma = F();
  const k = await rpc('kontakt', { p_firma: firma }).catch((e) => { if (e?.status === 404) return {}; throw e; });
  if (firma === F()) kontaktNa = { firma, k: k ?? {} };
  return k ?? {};
}
export async function lagreKontakt(k) {
  const firma = F();
  const r = await rpc('lagre_kontakt', { p_firma: firma, p_kontakt: k });
  if (firma === F()) kontaktNa = { firma, k: r ?? {} };
  return r ?? {};
}
export const hentTilbudListe = () => rpc('tilbud_liste', { p_firma: F() });
/** Godtatte tilbud som ikke er satt opp i kalenderen ennå. */
export const hentGodtatte = () => rpc('godtatte_tilbud', { p_firma: F() });
export async function hentTilbud(id) {
  const [t] = await rpc('tilbud', { p_firma: F(), p_id: id });
  return t ?? null;
}

/**
 * Nytt tilbud (gammel null) eller lagre bare feltene som er endret (kunde_id, linjer, notat, gyldig_til).
 * 409 (en annen har endret utkastet): hent fersk og flett – linjer per vare, merknaden endret av begge gir spørsmål.
 * { id } = fast id for et nytt tilbud (samme id ved nytt forsøk: aldri to tilbud om svaret ble borte).
 */
export async function lagreTilbud(gammel, felt, forsok = 0, { id = null } = {}) {
  try {
    const [rad] = await rpc('lagre_tilbud', { p_firma: F(), p_id: gammel?.id ?? id ?? crypto.randomUUID(), p_felt: felt, p_versjon: gammel?.versjon ?? null });
    return rad;
  } catch (e) {
    // id = fast id for nytt forsøk (som lagreKunde): kom forrige forsøk fram selv om svaret ble borte, er tilbudet der alt.
    if (!gammel && id && !(e instanceof ApiFeil && e.kode === 'nett')) {
      const fins = await hentTilbud(id).catch(() => null);
      // Endret siden forrige forsøk (linjer, kunde …): oppdater utkastet som alt finnes, så ingenting går tapt.
      if (fins) return fins.status === 'utkast' && forsok < 2 ? lagreTilbud(fins, felt, forsok + 1) : fins;
    }
    if (gammel && forsok < 3 && e instanceof ApiFeil && e.kode === 'PT409' && e.message === 'versjon') {
      const fersk = await hentTilbud(gammel.id);
      if (!fersk) throw await forklar(new ApiFeil(409, 'P0002', 'fant ikke tilbudet'), ['tilbud', gammel.id]);
      // Linjene flettes per vare (begge la til hver sin: begge står), merknaden endret av begge gir spørsmål (jobb 1404).
      // Tilbudets tekst etter malen (jobb 1644) flettes per del (blokk-id): to som endrer hver sin del, får begge med; samme del gir
      // spørsmål. Har malen byttet (eller er tatt bort) på den ene siden, er det hele innholdet ett felt som før.
      const perDel = felt.innhold && gammel.innhold && fersk.innhold && felt.innhold.mal === gammel.innhold.mal && fersk.innhold.mal === gammel.innhold.mal;
      const { innhold: _inn, ...uten } = felt;
      const fFelt = perDel ? { ...uten, 'innhold.blokker': felt.innhold.blokker } : felt;
      const ut = await flettMedSporsmal('tilbud', gammel.id, gammel, fFelt, fersk, { tekst: ['notat'], lister: { linjer: LINJER, 'innhold.blokker': BLOKKER }, maks: { notat: 2000 } });
      if (ut && 'innhold.blokker' in ut) { ut.innhold = { ...fersk.innhold, blokker: ut['innhold.blokker'] }; delete ut['innhold.blokker']; }
      return ut ? lagreTilbud(fersk, ut, forsok + 1) : fersk;
    }
    throw await forklar(e, ['tilbud', gammel?.id], ['kunde', felt.kunde_id ?? gammel?.kunde_id]);
  }
}

export async function sendTilbud(t) {
  const [rad] = await rpc('send_tilbud', { p_firma: F(), p_id: t.id, p_versjon: t.versjon });
  return rad;
}
/** En sendeknapp er brukt (SMS, e-post, del, kopier; jobb 1783): tilbudet går fra «Lenke laget – ikke sendt» til «Sendt». Gir tiden. */
export const merkTilbudDelt = (t) => rpc('merk_tilbud_delt', { p_firma: F(), p_id: t.id });
export const forkastTilbud = (t) => rpc('forkast_tilbud', { p_firma: F(), p_id: t.id, p_versjon: t.versjon });
/** Trekk tilbake et sendt (ikke godtatt) tilbud: lenken sier at det er trukket, og kunden kan ikke godta det. */
export async function trekkTilbud(t) {
  const [rad] = await rpc('trekk_tilbud', { p_firma: F(), p_id: t.id, p_versjon: t.versjon });
  return rad;
}
export async function tilbudIKalender(t, avtaleId) {
  const [rad] = await rpc('tilbud_i_kalender', { p_firma: F(), p_id: t.id, p_avtale: avtaleId });
  return rad;
}

// ---------------------------------------------------------------- arkiv, sjekklister og bilder (etappe 3)

/** Kundelista med søk (også i notat), antall bilder og sluttkontroller, evt. bare kunder med ferdige jobber. */
export const hentArkiv = (sok = '', ferdige = false) => rpc('arkiv', { p_firma: F(), p_sok: sok || null, p_ferdige: ferdige, p_grense: 500 });

/** Firmaets maler { sluttkontroll: {aktiv, punkter, felt, versjon}, befaring: … }. Hentes på nytt hvert 5. minutt. */
let maler = null; let malerTid = 0;
export async function hentMaler({ fersk = false } = {}) {
  if (fersk || !maler || Date.now() - malerTid > 300_000 || maler.firma !== F()) {
    maler = { firma: F(), ...(await rpc('sjekkmaler', { p_firma: F() })) };
    malerTid = Date.now();
    // Malenes navn fra firmaoppsettet («Overlevering» …); feiler det, brukes standardnavnene.
    try { settSlagNavn(await hentSkjemamaler()); } catch { settSlagNavn([]); }
  }
  return maler;
}
export const glemMaler = () => { maler = null; };
/** Malene som alt er hentet (uansett alder) – til å åpne sluttkontrollen uten nett (jobb 1336). null = ingen. */
export const malerIMinnet = () => (maler && maler.firma === F() ? maler : null);

/** Ny id for et punkt/felt som er omskrevet av to («Behold begge» gir to punkter). */
// Serveren godtar id-er på høyst 40 tegn (a–z, 0–9, _ og -): basen kuttes, og en tidligere kopi-hale byttes ut (vokser ikke).
const kopiId = (x) => ({ ...x, id: `${String(x.id).replace(/-k[0-9a-f]{6}$/, '').slice(0, 32)}-k${crypto.randomUUID().slice(0, 6)}` });
const MALLISTER = {
  punkter: { nyId: kopiId, vis: (p) => p?.tekst ?? '(tatt bort)' },
  felt: { nyId: kopiId, vis: (f) => (f ? `${f.navn}${f.enhet ? ` (${f.enhet})` : ''} – ${f.type === 'tekst' ? 'tekst' : 'tall'}` : '(tatt bort)') },
};
/**
 * Admin lagrer felt i malen (aktiv, punkter, felt). 409: hent fersk og flett per punkt/felt (begge la til hvert sitt: begge står;
 * samme punkt omskrevet ulikt: spørsmål).
 */
export async function lagreMal(slag, gammel, felt, forsok = 0) {
  try {
    const rad = await rpc('lagre_sjekkmal', { p_firma: F(), p_slag: slag, p_felt: felt, p_versjon: gammel?.versjon ?? null });
    maler = null;
    return rad;
  } catch (e) {
    if (forsok < 3 && e instanceof ApiFeil && e.kode === 'PT409' && e.message === 'versjon') {
      const fersk = (await hentMaler({ fersk: true }))[slag];
      if (!fersk) throw await forklar(e);
      const ut = await flettMedSporsmal('sjekkmal', slag, gammel ?? {}, felt, fersk, { lister: MALLISTER });
      return ut ? lagreMal(slag, fersk, ut, forsok + 1) : fersk;
    }
    throw await forklar(e);
  }
}

export const hentSjekklister = ({ avtale = null, kunde = null }) => rpc('sjekklister', { p_firma: F(), p_avtale: avtale, p_kunde: kunde });

/**
 * Lagrer bare det som er endret (kropp fra sjekklogikk.endringer). 409 (en annen har lagret samtidig): hent fersk,
 * legg våre endringer oppå og send på nytt (flett(...) gir ny kropp). Gir { rad, flettet }.
 */
export async function lagreSjekkliste(grunnlag, kropp, flett, forsok = 0) {
  try {
    const [rad] = await rpc('lagre_sjekkliste', { p_firma: F(), p_avtale: grunnlag.avtale_id, p_slag: grunnlag.slag, p_felt: kropp, p_versjon: grunnlag.versjon ?? null });
    return { rad, flettet: forsok > 0 };
  } catch (e) {
    if (forsok < 2 && e instanceof ApiFeil && e.kode === 'PT409' && e.message === 'versjon') {
      const [fersk] = (await hentSjekklister({ avtale: grunnlag.avtale_id })).filter((s) => s.slag === grunnlag.slag);
      if (!fersk) throw await forklar(e, ['avtale', grunnlag.avtale_id]);
      return lagreSjekkliste(fersk, flett(fersk), flett, forsok + 1);
    }
    throw await forklar(e, ['avtale', grunnlag.avtale_id]); // avtalen slettet mens den ble fylt ut (B6)
  }
}

/** Fullfør (begrunnelse null) eller hopp over med begrunnelse. Sluttkontroll: avtalen blir ferdig samtidig. */
export async function fullforSjekkliste(avtaleId, slag, begrunnelse = null) {
  try {
    const [rad] = await rpc('fullfor_sjekkliste', { p_firma: F(), p_avtale: avtaleId, p_slag: slag, p_begrunnelse: begrunnelse });
    return rad;
  } catch (e) { throw await forklar(e, ['avtale', avtaleId]); }
}

export const hentBilder = ({ kunde = null, avtale = null }) => rpc('bilder', { p_firma: F(), p_kunde: kunde, p_avtale: avtale });
export const skjulBilde = (id) => rpc('skjul_bilde', { p_firma: F(), p_id: id });

/** Nytt bilde: raden først, så fila, så «klar». blob = ferdig nedskalert JPEG uten EXIF. */
export async function leggInnBilde({ kunde, avtale = null, blob, bredde, hoyde }) {
  const id = crypto.randomUUID();
  const sti = await rpc('nytt_bilde', { p_firma: F(), p_id: id, p_kunde: kunde, p_avtale: avtale, p_bredde: bredde, p_hoyde: hoyde, p_bytes: blob.size });
  // Dårlig dekning (kjeller): prøv opplasting og «klar» én gang til med samme id. Fila kan ha kommet fram selv om
  // svaret ble borte – da avvises ny opplasting (finnes), og «klar» avgjør.
  try { await lastOppFil(sti, blob); } catch (e) {
    try { await lastOppFil(sti, blob); } catch { /* finnes kanskje allerede: «klar» sjekker */ }
    try { await rpc('bilde_klar', { p_firma: F(), p_id: id }); return { id, sti }; } catch { throw e; }
  }
  try { await rpc('bilde_klar', { p_firma: F(), p_id: id }); } catch { await rpc('bilde_klar', { p_firma: F(), p_id: id }); }
  return { id, sti };
}

// ---------------------------------------------------------------- oversikt (admin), avvik og eksport (etappe 4)

const tidsrom_ = (fra, til) => ({ p_fra: fra.toISOString(), p_til: til.toISOString() });
export const hentOversikt = (fra, til) => rpc('oversikt', { p_firma: F(), ...tidsrom_(fra, til) });
export const hentOversiktListe = (fra, til, del, type = null, status = null) => rpc('oversikt_liste', {
  p_firma: F(), ...tidsrom_(fra, til), p_del: del, p_type: type, p_status: status,
});

export const hentAvvik = (status = null) => rpc('avvik_liste', { p_firma: F(), p_status: status });
export const lukkAvvik = (v, tiltak) => rpc('lukk_avvik', { p_firma: F(), p_id: v.id, p_tiltak: tiltak, p_versjon: v.versjon }).then((r) => r[0]);

/**
 * Meld avvik. forsok = { id } lages av den som kaller og brukes igjen ved nytt trykk (nettbrudd): samme id gir samme
 * avvik på serveren, og bare bildet prøves på nytt. bilde = { blob } (ferdig nedskalert JPEG uten EXIF) eller null.
 */
export async function meldAvvik(forsok, { tekst, kunde = null, avtale = null, bilde = null }) {
  const [v] = await rpc('meld_avvik', {
    p_firma: F(), p_id: forsok.id, p_tekst: tekst, p_kunde: kunde, p_avtale: avtale, p_bilde_bytes: bilde ? bilde.blob.size : null,
  });
  forsok.meldt = true;
  if (bilde && !v.bilde_sti) {
    const sti = `${F()}/avvik/${forsok.id}.jpg`;
    try { await lastOppFil(sti, bilde.blob); } catch (e) {
      if (e?.status !== 409) throw e; // finnes allerede (forrige forsøk kom fram): «klar» avgjør
    }
    await rpc('avvik_bilde_klar', { p_firma: F(), p_id: forsok.id });
  }
  return v;
}

/** Hele eksporten. Serveren skriver hver eksport i loggen (hvem og når), i samme kall. */
export async function hentEksport() {
  const data = await rpc('eksport', { p_firma: F() });
  // Format 2 (jobb 1308) har kundenotatene med; en eldre server (format 1) har dem i en egen funksjon (jobb 1285).
  if (!Array.isArray(data.kundenotater)) data.kundenotater = await rpc('eksport_kundenotater', { p_firma: F() }).catch(() => []);
  return data;
}
/** De siste eksportene: [{ tid, navn }] (nyeste først). Bare lederen. null = en eldre server uten loggen (ingenting vises). */
export const hentEksportLogg = () => rpc('eksport_logg', { p_firma: F() }).catch((e) => { if (e?.status === 404) return null; throw e; });

// ---------------------------------------------------------------- bilder (G4): originalen uten metadata, sha256, deler
/**
 * Legger inn et bilde (bytes = JPEG/PNG; HEIC o.l. er gjort om i bilder.js). Samme bilde på samme sted to ganger gir samme
 * rad, og en fil som alt finnes lastes ikke opp på nytt. Gir { id, sti }.
 */
export async function leggInnFoto({ id = crypto.randomUUID(), firma = F(), kunde, avtale = null, skjema = null, punkt = null, bytes, tekst = '', vedFramdrift }) {
  // id og firma: bildekøen (bildeko.js) sender samme id ved hvert forsøk, og alltid til firmaet bildet ble tatt i.
  const k = await klargjor(bytes);
  const r = await rpc('ny_foto', { p_firma: firma, p_id: id, p_kunde: kunde, p_avtale: avtale, p_skjema: skjema, p_punkt: punkt,
    p_sha256: k.sha256, p_type: k.type, p_bredde: k.bredde, p_hoyde: k.hoyde, p_bytes: k.bytes.length, p_tekst: tekst });
  if (r.klar) return r;
  const klar = () => rpc('foto_klar', { p_firma: firma, p_id: r.id });
  try {
    if (k.bytes.length > DEL_GRENSE) await lastOppIDelerTil(r.sti, k.bytes, k.type, vedFramdrift);
    else await lastOppFil(r.sti, new Blob([k.bytes], { type: k.type }));
  } catch (e) {
    // Fila kan ha kommet fram selv om svaret ble borte (eller lå der fra før): «klar» sjekker størrelsen.
    try { await klar(); return r; } catch { throw e; }
  }
  try { await klar(); } catch { await klar(); }
  return r;
}
// Dokumentasjon til kunden (jobb 2022): lenka til en ferdig sluttkontroll med valgte bilder. Nøkkelen ligger bare på serveren og i minnet.
export const dokumentasjonPa = () => niva('dokumentasjon') >= 2;
export const hentDokLenke = (skjema) => rpc('dok_lenke', { p_firma: F(), p_skjema: skjema });
export const delDokumentasjon = (skjema, bilder, ny = false) => rpc('del_dokumentasjon', { p_firma: F(), p_skjema: skjema, p_bilder: bilder, p_ny: ny });
export const trekkDokumentasjon = (skjema) => rpc('trekk_dokumentasjon', { p_firma: F(), p_skjema: skjema });
export const hentFotoer = ({ kunde = null, avtale = null, skjema = null }) => rpc('fotoer', { p_firma: F(), p_kunde: kunde, p_avtale: avtale, p_skjema: skjema });
export const skjulFoto = (id) => rpc('skjul_foto', { p_firma: F(), p_id: id });

// ---------------------------------------------------------------- skjema (G4): maler, utfylling, levert, godkjent
export const hentSkjemamaler = ({ alle = false } = {}) => rpc('skjemamaler', { p_firma: F(), p_alle: alle });
/**
 * Skjemamal (jobb 1500). { id } = fast id for en ny mal: samme id ved nytt trykk (aldri to like maler om svaret ble borte).
 * 409 (en annen har endret malen): hent fersk og flett per punkt/felt, navnet endret av begge gir spørsmål.
 */
export async function lagreSkjemamal(gammel, felt, { id = null, forsok = 0 } = {}) {
  try {
    return await rpc('lagre_skjemamal', { p_firma: F(), p_id: gammel?.id ?? id ?? crypto.randomUUID(), p_felt: felt, p_versjon: gammel?.versjon ?? null });
  } catch (e) {
    if (e instanceof ApiFeil && e.kode === 'PT409' && e.message === 'versjon') {
      if (!gammel) {
        // Ny mal med fast id: finnes den alt, kom forrige forsøk fram (bare svaret ble borte).
        const fins = id ? (await hentSkjemamaler({ alle: true }).catch(() => [])).find((m) => m.id === id) : null;
        if (fins) return fins;
        throw e;
      }
      if (forsok < 3) {
        const fersk = (await hentSkjemamaler({ alle: true })).find((m) => m.id === gammel.id);
        if (!fersk) throw await forklar(new ApiFeil(409, 'P0002', 'fant ikke skjemaet'));
        const ut = await flettMedSporsmal('skjemamal', gammel.id, gammel, felt, fersk, { tekst: ['navn'], lister: MALLISTER, maks: { navn: 60 } });
        return ut ? lagreSkjemamal(fersk, ut, { forsok: forsok + 1 }) : fersk;
      }
    }
    throw await forklar(e);
  }
}
export const hentSkjemaer = ({ avtale = null, kunde = null, status = null }) => rpc('skjemaer', { p_firma: F(), p_avtale: avtale, p_kunde: kunde, p_status: status });
export const hentSkjema = (id) => rpc('skjema', { p_firma: F(), p_id: id });
/** { id } = fast id (samme id ved nytt trykk: serveren gir da det samme skjemaet, aldri to – jobb 1500). */
export const nyttSkjema = (avtale, mal, { id = crypto.randomUUID() } = {}) => rpc('nytt_skjema', { p_firma: F(), p_id: id, p_avtale: avtale, p_mal: mal });
/** Lagrer svarene (bare nøklene som sendes). Endret av en annen samtidig: hent fersk og send de samme endringene igjen. */
export async function lagreSkjema(s, felt, forsok = 0) {
  try {
    return await rpc('lagre_skjema', { p_firma: F(), p_id: s.id, p_felt: felt, p_versjon: s.versjon });
  } catch (e) {
    if (!(e instanceof ApiFeil) || e.kode !== 'PT409' || e.message !== 'versjon' || forsok >= 3) throw await forklar(e, ['skjema', s.id]);
    const fersk = await hentSkjema(s.id);
    if (!fersk) throw await forklar(new ApiFeil(409, 'P0002', 'fant ikke skjemaet'), ['skjema', s.id]);
    // Svar og verdier flettes per nøkkel (hver sin avkrysning/verdi står); samme verdi eller merknad endret ulikt av begge: spørsmål (jobb 1500).
    const flatt = {}; const tekstStier = ['notat'];
    for (const [k, v] of Object.entries(felt)) {
      if (k === 'svar' || k === 'verdier') for (const [n, x] of Object.entries(v)) { flatt[`${k}.${n}`] = x; if (k === 'verdier') tekstStier.push(`${k}.${n}`); }
      else flatt[k] = v;
    }
    const f = await flettMedSporsmal('skjema', s.id, s, flatt, fersk, { tekst: tekstStier, maks: { notat: 2000 } });
    if (!f) return fersk;
    const ut = {};
    for (const [sti, v] of Object.entries(f)) { const [a, b] = sti.split('.'); if (b === undefined) ut[a] = v; else (ut[a] ??= {})[b] = v; }
    return lagreSkjema(fersk, ut, forsok + 1);
  }
}
export const leverSkjema = (id) => rpc('lever_skjema', { p_firma: F(), p_id: id });
export const godkjennSkjema = (id) => rpc('godkjenn_skjema', { p_firma: F(), p_id: id });
export const sendTilbakeSkjema = (id, grunn) => rpc('send_tilbake_skjema', { p_firma: F(), p_id: id, p_grunn: grunn });

// ---------------------------------------------------------------- regnskap (G4): Tripletex, bare når delen er på
const ttFunksjon = () => `${FIRMA.rpc.replace(/_$/, '')}-tripletex`;
/** { pa, kan_koble, kan_sende, koblet, selskap } – { pa: false } når delen er av (eller firmaet ikke har den). */
export async function hentRegnskap() {
  // Firma uten delen på serveren (eget skjema uten regnskap) eller uten tilgang: ikke spør (ingen 404 i konsollen).
  if (!(niva('regnskap') >= 1)) { S.regnskap = { pa: false }; return S.regnskap; }
  try { S.regnskap = (await rpc('regnskap_status', { p_firma: F() })) ?? { pa: false }; } catch { S.regnskap = { pa: false }; }
  return S.regnskap;
}
export const regnskapSendinger = (avtale) => rpc('regnskap_sendinger', { p_firma: F(), p_avtale: avtale });
export const kobleTilTripletex = () => funksjon(ttFunksjon(), 'start', { firma: F() });
export const fullforTripletex = (state, code) => funksjon(ttFunksjon(), 'fullfor', { state, code }); // bare den som startet; firmaet står i state (jobb 1968)
export const kobleFraTripletex = () => rpc('regnskap_koble_fra', { p_firma: F() });
export const sendTilTripletex = (avtale) => funksjon(ttFunksjon(), 'send', { firma: F(), avtale });

// ---------------------------------------------------------------- Claude-connectoren (jobb 1277): bare når delen «claude» er på
export const claudeForesporsel = (id) => rpc('claude_foresporsel', { p_id: id });
export const claudeGodkjenn = (id) => rpc('claude_godkjenn', { p_id: id, p_firma: F() });
export const claudeAvvis = (id) => rpc('claude_avvis', { p_id: id });
export const claudeUtkast = (status = 'venter') => rpc('claude_utkast', { p_firma: F(), p_status: status });
export const claudeBekreft = (u, tillat = false) => rpc('claude_bekreft', { p_firma: F(), p_id: u.id, p_versjon: u.versjon, p_tillat_konflikt: tillat });
export const claudeForkast = (u) => rpc('claude_forkast', { p_firma: F(), p_id: u.id, p_versjon: u.versjon });
export const claudeKoblinger = () => rpc('claude_koblinger', { p_firma: F() });
export const claudeKobleFra = (id) => rpc('claude_koble_fra', { p_firma: F(), p_id: id });

// ---------------------------------------------------------------- henvendelser fra skjemaet (jobb 1657)
/** Er delen på og ser rollen henvendelsene? (serveren regner nivået ut) */
export const henvendelsePa = () => niva('henvendelse') >= 1;
export const hentHenvendelser = () => rpc('henvendelser', { p_firma: F() });
export const hentHenvendelserNye = () => rpc('henvendelser_nye', { p_firma: F() });
export const henvendelseFerdig = (id, ferdig = true) => rpc('henvendelse_ferdig', { p_firma: F(), p_id: id, p_ferdig: ferdig });
/** Legg i kunden: kunde = id til en kjent kunde, eller null for ny kunde. */
export const henvendelseTilKunde = (id, kunde = null) => rpc('henvendelse_til_kunde', { p_firma: F(), p_id: id, p_kunde: kunde });
export const henvendelseNyLenke = () => rpc('henvendelse_ny_lenke', { p_firma: F() });

// ---------------------------------------------------------------- påminnelser og oppfølging (jobb 1688, modul 28)
/** Er delen «paaminnelser» på og ser rollen den? (serveren regner nivået ut) */
export const paaminnelserPa = () => niva('paaminnelser') >= 1;
export const paaminnelserKanAlle = () => niva('paaminnelser') >= 2;
export const hentPaaminnelseOppsett = () => rpc('paaminnelser_oppsett', { p_firma: F() });
/** hvem = 'mine' (egne) eller 'alle' (nivå endre: alle jeg ser). */
export const hentPaaminnelser = (hvem = 'mine') => rpc('paaminnelser', { p_firma: F(), p_hvem: hvem });
export const hentPaaminnelseAntall = () => rpc('paaminnelser_antall', { p_firma: F() });
/** Ny (gammel = null, fast id fra skjemaet så nytt forsøk ikke lager to) eller endring med versjon. */
export const lagrePaaminnelse = (gammel, felt, { id = crypto.randomUUID() } = {}) =>
  rpc('lagre_paaminnelse', { p_firma: F(), p_id: gammel?.id ?? id, p_felt: felt, p_versjon: gammel?.versjon ?? null });
export const utforPaaminnelse = (p) => rpc('paaminnelse_utfor', { p_firma: F(), p_id: p.id, p_versjon: p.versjon });
export const utsettPaaminnelse = (p, til) => rpc('paaminnelse_utsett', { p_firma: F(), p_id: p.id, p_til: til, p_versjon: p.versjon });
export const slettPaaminnelse = (p) => rpc('slett_paaminnelse', { p_firma: F(), p_id: p.id, p_versjon: p.versjon });
