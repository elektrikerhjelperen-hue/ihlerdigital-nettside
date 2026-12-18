// Fravær og fridager (jobb 1596): ren logikk uten DOM (prøves i test/fravaer.test.mjs). Datoene er lokal tid i nettleseren
// (norsk tid hos firmaene); serveren regner hele dager i Europe/Oslo.
import { dagStart, pluss, isoDag, fraIsoDag, klokke, tilMin, vedMin, DAG, MND } from './tid.js';

/** Rad fra serveren med start/slutt som Date. */
export const medTider = (f) => ({ ...f, start: new Date(f.start), slutt: new Date(f.slutt) });

/** Navnet som vises: typen for meg selv og lederen, ellers bare «Borte» (serveren sender ikke typen til andre). */
export function typeNavn(f, typer = []) {
  if (!f?.full || !f.type) return 'Borte';
  return typer.find((t) => t.nokkel === f.type)?.navn ?? f.type;
}

/** Overlapper fraværet tidsrommet [start, slutt)? */
export const overlapper = (f, start, slutt) => f.start < slutt && f.slutt > start;

/** Fraværet til en person som berører dagen d (hele eller deler av den). */
export const paDag = (liste, medlemId, d) => {
  const s = dagStart(d); const e = pluss(s, 1);
  return liste.filter((f) => f.medlem_id === medlemId && overlapper(f, s, e));
};

/** Dekker fraværet hele dagen d? (hele dager, eller klokkeslett som går over hele dagen) */
export const heleDagen = (f, d) => { const s = dagStart(d); return f.start <= s && f.slutt >= pluss(s, 1); };

const kort = (d) => `${d.getDate()}. ${MND[d.getMonth()]}`;
/** «21.–31. des», «28. des – 2. jan», «tir 8. des» eller «tir 8. des 08:00–12:00». */
export function periodeTekst(f) {
  if (f.hele_dag) {
    const a = fraIsoDag(f.fra); const b = fraIsoDag(f.til);
    if (!a || !b) return '';
    if (a.getTime() === b.getTime()) return `${DAG[a.getDay()]} ${kort(a)}`;
    if (a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear()) return `${a.getDate()}.–${kort(b)}`;
    return `${kort(a)} – ${kort(b)}`;
  }
  const s = new Date(f.start); const e = new Date(f.slutt);
  if (dagStart(s).getTime() === dagStart(e).getTime()) return `${DAG[s.getDay()]} ${kort(s)} ${klokke(s)}–${klokke(e)}`;
  return `${DAG[s.getDay()]} ${kort(s)} ${klokke(s)} – ${DAG[e.getDay()]} ${kort(e)} ${klokke(e)}`;
}

/** Kort tekst i kalenderruta for én dag: «Ferie» (hele dagen) eller «Borte 08–12». */
export function dagTekst(f, d, typer = []) {
  const navn = typeNavn(f, typer);
  if (heleDagen(f, d)) return navn;
  const s = dagStart(d);
  const fra = f.start > s ? klokke(f.start) : '00:00';
  const til = f.slutt < pluss(s, 1) ? klokke(f.slutt) : '24:00';
  return `${navn} ${fra}–${til}`;
}

/**
 * Feltene til serveren fra skjemaet. v = { hele_dag, fraDato, tilDato, dato, fraKl, tilKl }.
 * Hele dager: fra/til er datoene (til = siste dag). Ellers én dag med klokkeslett, som tidspunkt (toISOString).
 * Gir { hele_dag, fra, til } eller { feil: '…' }.
 */
export function tidFraSkjema(v) {
  if (v.hele_dag) {
    const a = fraIsoDag(v.fraDato); const b = fraIsoDag(v.tilDato || v.fraDato);
    if (!a) return { feil: 'Velg første dag.' };
    if (!b || b < a) return { feil: 'Siste dag kan ikke være før første dag.' };
    if ((b - a) / 86_400_000 > 365) return { feil: 'Høyst ett år om gangen.' };
    return { hele_dag: true, fra: isoDag(a), til: isoDag(b) };
  }
  const d = fraIsoDag(v.dato); const fm = tilMin(v.fraKl); const tm = tilMin(v.tilKl);
  if (!d || fm == null || tm == null) return { feil: 'Velg dag og klokkeslett.' };
  if (tm <= fm) return { feil: 'Til må være etter fra.' };
  return { hele_dag: false, fra: vedMin(d, fm).toISOString(), til: vedMin(d, tm).toISOString() };
}

/** Det som er endret fra gammel rad (null = ny: alt). Tiden (hele_dag, fra, til) sendes alltid samlet. */
export function endredeFelt(gammel, ny) {
  if (!gammel) return { ...ny };
  const ut = {};
  if (ny.medlem_id !== undefined && ny.medlem_id !== gammel.medlem_id) ut.medlem_id = ny.medlem_id;
  if (ny.type !== undefined && ny.type !== gammel.type) ut.type = ny.type;
  if (ny.merknad !== undefined && ny.merknad.trim() !== (gammel.merknad ?? '')) ut.merknad = ny.merknad.trim();
  if (ny.hele_dag !== gammel.hele_dag || ny.fra !== gammel.fra || ny.til !== gammel.til) Object.assign(ut, { hele_dag: ny.hele_dag, fra: ny.fra, til: ny.til });
  return ut;
}

/**
 * Advarsel når en jobb legges der den ansatte er borte (ikke sperre): fraværet som overlapper jobben, eller null.
 */
export function borteVed(liste, medlemId, start, slutt) {
  return liste.find((f) => f.medlem_id === medlemId && overlapper(f, start, slutt)) ?? null;
}
