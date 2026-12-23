// Avvik og skader (jobb 1451, kontrakt ~/Apper-filer/Elektrikerhjelpen/avvik/FORMAT.md): de rene reglene – tekster, typer, validering,
// innsendingens form, feilkoder og sortering. Ingen DOM, ingen nett (testet i test/avvik.test.mjs). Modul i grunnmuren: prefiks avvik,
// ingen firmanavn. Tekstene er de samme som i appene (FORMAT §1): endres de der, endres de her.
import { erTotrinnFeil, TOTRINN_TEKST } from './feilregler.js';

export const MAKS_TEKST = 1000;
export const FAST_LINJE = 'Bare intern registrering i firmaet. Ingenting sendes til myndigheter.';
export const VARSEL_TEKST = 'Nytt avvik registrert';

export const TYPER = [
  { kode: 'anlegg', navn: 'Avvik i anlegget' },
  { kode: 'materiell', navn: 'Feil på materiell eller utstyr' },
  { kode: 'eiendom', navn: 'Skade på kundens eiendom' },
  { kode: 'person', navn: 'Hendelse med person (nestenulykke eller skade)' },
  { kode: 'selv', navn: 'Skade på deg selv' },
];
export const typeNavn = (kode) => TYPER.find((t) => t.kode === kode)?.navn ?? 'Avvik';
/** «Hendelse med person» og «Skade på deg selv» har aldri tekstfelt, heller ikke notater (K4; helseopplysning, jobb 1672). */
export const harTekst = (type) => type !== 'person' && type !== 'selv';

export const STATUS = {
  ny: 'Ny',
  lukket: 'Lukket internt',
  venter_nett: 'Venter på nett',
  kunne_ikke: 'Kunne ikke sendes',
};
export const statusTekst = (a) => STATUS[a?.status] ?? '';

export const FEIL_TEKST = {
  ikke_tilgang: 'Du har ikke tilgang til dette avviket',
  totrinn: TOTRINN_TEKST,
  av: 'Avvik er slått av i bedriften',
  ugyldig: 'Noe i avviket er ugyldig',
  person_uten_tekst: 'Hendelse med person og skade på deg selv kan ikke ha tekst',
  ukjent_kunde: 'Fant ikke kunden',
  ukjent_jobb: 'Fant ikke jobben',
  endret_av_andre: 'Avviket er endret et annet sted – last inn på nytt',
  feil_status: 'Avviket er lukket og kan ikke endres',
  ingen_nett: 'Venter på nett',
};

/** Feilkoden fra et ApiFeil: RPC-ene gir den i `message` (raise exception '<kode>'); nettfeil (status 0) = ingen_nett. */
export function feilKode(e) {
  if (!e) return null;
  if (e.status === 0) return 'ingen_nett';
  for (const k of [e.message, e.kode]) if (typeof k === 'string' && FEIL_TEKST[k]) return k;
  if (erTotrinnFeil(e)) return 'totrinn'; // jobb 1732
  if (e.kode === '42501') return 'ikke_tilgang'; // «Ikke lov» fra serveren (rolle/RLS), jobb 1674
  return null;
}
export function feilTekst(e) {
  const k = feilKode(e);
  if (k) return FEIL_TEKST[k];
  // Jobb 1674 (sikkerhet 11): ukjent feil = rå servertekst. Den vises ikke, bare i konsollen.
  if (e) console.warn('Ukjent serverfeil (avvik):', e?.kode ?? '', e?.message ?? e);
  return 'Noe gikk galt på serveren – prøv igjen';
}
/** Feil som betyr at serveren ikke fikk saken (nett/5xx): avviket ligger i køen og prøves igjen med samme id. */
export const erMidlertidig = (e) => e?.status === 0 || e?.status === 408 || e?.status === 429 || e?.status >= 500 || feilKode(e) === 'ingen_nett';

export const rens = (s) => String(s ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim();

/** Feilmelding for et nytt avvik, eller null når det kan sendes. */
export function valider({ type, hvaGalt = '', hvaGjort = '', kundeId = null, oppgaveId = null } = {}) {
  if (!TYPER.some((t) => t.kode === type)) return 'Velg hva slags avvik det er.';
  if (!kundeId && !oppgaveId) return 'Velg kunde eller jobb.';
  if (!harTekst(type)) return null;
  const g = rens(hvaGalt);
  if (!g) return 'Skriv hva som er galt.';
  if (g.length > MAKS_TEKST) return `«Hva er galt?» kan være maks ${MAKS_TEKST} tegn.`;
  if (rens(hvaGjort).length > MAKS_TEKST) return `«Hva er gjort?» kan være maks ${MAKS_TEKST} tegn.`;
  return null;
}

/**
 * Det som sendes til `avvik_registrer`. Fast id fra start (idempotens). `person` får aldri tekstfelt – heller ikke tomme
 * (serveren godtar tom tekst, men det er ikke noe å sende). `tid` = tidspunktet for «Send» på PC-en.
 */
export function innsending({ id, bedriftId, type, kundeId = null, oppgaveId = null, hvaGalt = '', hvaGjort = '', tid = new Date() }) {
  const ut = { id, bedrift_id: bedriftId, type, registrert_tid: new Date(tid).toISOString() };
  if (kundeId) ut.kunde_id = kundeId;
  if (oppgaveId) ut.oppgave_id = oppgaveId;
  if (harTekst(type)) {
    ut.hva_galt = rens(hvaGalt);
    const g = rens(hvaGjort);
    if (g) ut.hva_gjort = g;
  }
  return ut;
}

export const erApent = (a) => a?.status === 'ny';
export const antallApne = (liste) => liste.filter(erApent).length;
export const filtrer = (liste, bareApne) => (bareApne ? liste.filter(erApent) : liste);

/** Nyeste først (registrert_tid), så id for fast rekkefølge. */
export function sorter(liste) {
  return [...liste].sort((a, b) => String(b.registrert_tid).localeCompare(String(a.registrert_tid)) || String(a.id).localeCompare(String(b.id)));
}

/** Hvilken utgave er nyest? `siste_endring` (følger også notater), ellers versjon. Brukes så et gammelt svar aldri overstyrer et nytt. */
export function nyest(a, b) {
  if (!a) return b;
  if (!b) return a;
  const ta = String(a.siste_endring ?? a.endret_tid ?? '');
  const tb = String(b.siste_endring ?? b.endret_tid ?? '');
  if (ta !== tb) return ta > tb ? a : b;
  return (b.versjon ?? 0) >= (a.versjon ?? 0) ? b : a;
}

/** Flett et nytt svar fra serveren inn i det vi har (id → avvik). Raden går aldri tilbake i tid. */
export function flettInn(kart, rader) {
  const ut = new Map(kart);
  for (const r of rader) ut.set(r.id, nyest(ut.get(r.id), r));
  return ut;
}

/**
 * Navnet på den som registrerte/skrev/lukket. Jobb 1773 (AV2): et aktivt medlem uten navn vises med e-postnavnet
 * (`epostNavn`: bruker_id → delen før @, bare aktive medlemmer, som ellers på siden). «Tidligere ansatt» bare for fjernede.
 */
export const navnEllerTidligere = (navn, brukerId = null, epostNavn = null) =>
  navn || (brukerId && epostNavn?.get?.(brukerId)) || 'Tidligere ansatt';

/** Notat kan skrives av installatør/faglig ansvarlig, aldri på person. */
export const kanNotat = (a, oppsett) => !!oppsett?.ser_alle && harTekst(a?.type);
export const kanLukke = (a, oppsett) => !!oppsett?.ser_alle && erApent(a);

/** Første linje i lista: «Avvik i anlegget». Under: kunde, registrert av og tid settes sammen i visningen. */
export function stedTekst(a, kundeNavn) {
  if (a.kunde_id) return a.kunde_fjernet ? 'Kunde fjernet' : (kundeNavn || 'Ukjent kunde');
  if (a.oppgave_id) return a.oppgave_fjernet ? 'Jobb fjernet' : 'Jobb';
  return '';
}

/** Valgene til «Faglig ansvarlig for avvik»: bare aktive installatører og montører (FORMAT §2). */
export function kandidater(medlemmer) {
  return (medlemmer ?? []).filter((m) => m.bruker_id && m.status === 'aktiv' && (m.rolle === 'installator' || m.rolle === 'montor'))
    .map((m) => ({ bruker_id: m.bruker_id, navn: m.navn || String(m.epost ?? '').split('@')[0] || 'Uten navn', rolle: m.rolle }))
    .sort((a, b) => a.navn.localeCompare(b.navn, 'nb'));
}

/** Hjelpeteksten under valget (FORMAT §1). */
export const ANSVARLIG_HJELP = 'Ingen valgt: alle installatører får varselet.';

/**
 * Jobb 2370 (likt i appene): avvik kan ikke slås på i ekte drift før det juridiske er klart. Testbasen: som før. Den ekte serveren:
 * alt er av og bryteren vises ikke, til serveren svarer `kan_slas_paa: true` (feltet finnes ikke ennå).
 */
export const medSperre = (o, testbase) => (testbase === true || o?.kan_slas_paa === true ? o
  : { paa: false, kan_registrere: false, ser_alle: false, er_sjef: false, faglig_ansvarlige: [] });
