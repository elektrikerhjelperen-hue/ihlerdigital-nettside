// Rene funksjoner for sjekklistene (sluttkontroll, befaring): svar som felt-stier, endringer og fletting, sjekk av
// tall og begrunnelse, og maler. Ingen DOM, ingen nett – testet i test/sjekkliste.test.mjs.
import { brukEndringer, flettKonflikt, klone } from './flett.js';
import { TYPER } from './typer.js';

// Sjekklistene. Hvilken type som har hvilken liste, står på typen i firmaoppsettet (TYPER[t].sjekkliste).
export const SLAG = {
  sluttkontroll: { navn: 'Sluttkontroll' },
  befaring: { navn: 'Befaringssjekkliste' },
};
export const MIN_BEGRUNNELSE = 10;

/** Hvilken sjekkliste hører til avtaletypen (når malen er på)? */
export function slagFor(type, maler, typer = TYPER) {
  const slag = typer[type]?.sjekkliste;
  return slag && SLAG[slag] && maler?.[slag]?.aktiv ? slag : null;
}

/** En liste som ikke er lagret ennå (fra malen). */
export function tomListe(mal, slag, avtaleId) {
  return { id: null, avtale_id: avtaleId, slag, punkter: klone(mal.punkter), felt: klone(mal.felt), svar: {}, verdier: {}, notat: '', hoppet_over: false, begrunnelse: '', ferdig_tid: null, versjon: null };
}

/** Skjemaets verdier som stier: { 'svar.vifte': true, 'verdier.vegg': '30', notat: '' }. */
export function somStier(liste, { svar = {}, verdier = {}, notat = '' } = {}) {
  const ut = { notat };
  for (const p of liste.punkter) ut[`svar.${p.id}`] = !!svar[p.id];
  for (const f of liste.felt) ut[`verdier.${f.id}`] = String(verdier[f.id] ?? '').trim();
  return ut;
}

/** Normaliser grunnlaget så ubesvarte punkter (mangler) regnes som false og tomme felt som ''. */
export function normaliser(liste) {
  const n = klone(liste);
  n.svar = { ...Object.fromEntries(liste.punkter.map((p) => [p.id, false])), ...(liste.svar ?? {}) };
  n.verdier = { ...Object.fromEntries(liste.felt.map((f) => [f.id, ''])), ...(liste.verdier ?? {}) };
  n.notat = liste.notat ?? '';
  return n;
}

/** Bare det som er endret fra grunnlaget. Gir { ny, stier, kropp } der kropp = p_felt til serveren. */
export function endringer(grunnlag, stier) {
  const g = normaliser(grunnlag);
  const { ny, felt } = brukEndringer(g, stier);
  return { ny, stier: felt, kropp: kropp(ny, felt) };
}

/** p_felt: { svar: {id: bool}, verdier: {id: tekst}, notat } med bare stiene som er endret. */
export function kropp(rad, stier) {
  const ut = {};
  for (const sti of stier) {
    const [a, b] = sti.split('.');
    if (b === undefined) ut[a] = rad[a];
    else (ut[a] ??= {})[b] = rad[a][b];
  }
  return ut;
}

/** 409: legg våre endrede stier oppå serverens ferske rad (ingenting annet fra serveren går tapt). */
export function flett(grunnlag, ny, fersk, stier) {
  const { rad } = flettKonflikt(normaliser(grunnlag), ny, normaliser(fersk), stier);
  return { rad, kropp: kropp(rad, stier) };
}

/** Punktene som ikke er krysset av. */
export const ikkeKrysset = (liste, svar) => liste.punkter.filter((p) => !svar[p.id]);

/** Tallfelt: tomt, eller et tall (komma eller punktum). */
export const gyldigTall = (t) => /^\s*-?\d{1,7}([.,]\d{1,3})?\s*$/.test(String(t ?? '')) || String(t ?? '').trim() === '';

/** Feil i feltene (tekst) eller ''. */
export function sjekkVerdier(liste, verdier) {
  for (const f of liste.felt) {
    if (f.type === 'tall' && !gyldigTall(verdier[f.id])) return `${f.navn}: skriv et tall.`;
  }
  return '';
}

export const gyldigBegrunnelse = (t) => String(t ?? '').trim().length >= MIN_BEGRUNNELSE;

/** Kort status til lister: «Utfylt», «Hoppet over», «Påbegynt» eller «Ikke startet». */
export function status(liste) {
  if (!liste?.id) return 'Ikke startet';
  if (liste.ferdig_tid) {
    if (!liste.hoppet_over) return 'Utfylt';
    return Object.values(liste.svar ?? {}).some(Boolean) ? 'Med avvik' : 'Hoppet over';
  }
  return 'Påbegynt';
}

// ---------------------------------------------------------------- maler (admin)

/** Ny fast id for et punkt/felt i malen ut fra teksten (unik i lista). */
export function nyId(tekst, brukt) {
  const base = String(tekst ?? '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/æ/g, 'ae').replace(/ø/g, 'o').replace(/å/g, 'a').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30) || 'punkt';
  const har = new Set(brukt);
  if (!har.has(base)) return base;
  for (let i = 2; ; i++) if (!har.has(`${base}-${i}`)) return `${base}-${i}`;
}

/** Sjekk av malen før lagring (samme regler som gyldig_mal i firmaskjemaet på serveren). Gir feiltekst eller ''. */
export function sjekkMal(mal) {
  if (!mal.punkter.length) return 'Malen må ha minst ett punkt.';
  if (mal.punkter.length > 40) return 'Høyst 40 punkter.';
  if (mal.felt.length > 20) return 'Høyst 20 felt.';
  for (const p of mal.punkter) if (!p.tekst.trim()) return 'Et punkt mangler tekst.';
  for (const p of mal.punkter) if (p.tekst.trim().length > 200) return 'Et punkt er for langt (høyst 200 tegn).';
  for (const f of mal.felt) if (!f.navn.trim()) return 'Et felt mangler navn.';
  for (const f of mal.felt) if (f.navn.trim().length > 60) return 'Et feltnavn er for langt (høyst 60 tegn).';
  for (const f of mal.felt) if ((f.enhet ?? '').length > 12) return 'Enheten er for lang (høyst 12 tegn).';
  return '';
}

/** Dagen (YYYY-MM-DD) i norsk tid. */
export const osloDag = (t) => (t ? new Date(t).toLocaleDateString('sv-SE', { timeZone: 'Europe/Oslo' }) : '');

/**
 * Data til PDF-en (pdf.sjekklistePdf). liste = rad fra serveren, kunde = { navn, adresse, postnr, poststed },
 * montor = navn, firma = firmanavn.
 */
export function pdfData(liste, kunde, montor, firma) {
  return {
    firma_navn: firma, tittel: SLAG[liste.slag]?.navn ?? 'Sjekkliste',
    kunde_navn: kunde?.navn ?? '', kunde_adresse: kunde?.adresse ?? '', kunde_postnr: kunde?.postnr ?? '', kunde_poststed: kunde?.poststed ?? '',
    dato: osloDag(liste.avtale_start), utfylt: osloDag(liste.ferdig_tid), montor,
    punkter: liste.punkter.map((p) => ({ tekst: p.tekst, ok: !!liste.svar?.[p.id] })),
    felt: liste.felt.map((f) => ({ navn: f.navn, verdi: String(liste.verdier?.[f.id] ?? '').trim(), enhet: f.enhet ?? '' })),
    notat: liste.notat ?? '', hoppet_over: !!liste.hoppet_over, begrunnelse: liste.begrunnelse ?? '',
  };
}
