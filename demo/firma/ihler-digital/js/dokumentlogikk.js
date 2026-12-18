// Dokumentasjon til kunden (jobb 2022): ren logikk uten skjerm – lenka, PDF-dataene og bildevalget. Prøvd i test/dokumentasjon.test.mjs.
import { osloDag } from './sjekklogikk.js';

/** Høyst så mange bilder på én lenke (samme grense som serveren). */
export const MAKS_BILDER = 12;

/** Kundens lenke: d.html#<nøkkel> ved siden av appen (som t.html for tilbud). */
export const dokLenke = (token, href = globalThis.location?.href ?? '') => {
  const u = new URL(href);
  return `${u.origin}${u.pathname.replace(/[^/]*$/, '')}d.html#${token}`;
};

/** Nøkkelen fra adressen (etter #). Bare 64 heks-tegn godtas; ellers null. */
export const nokkelFra = (hash) => {
  const t = String(hash ?? '').replace(/^#/, '').trim().toLowerCase();
  return /^[0-9a-f]{64}$/.test(t) ? t : null;
};

/** Svaret fra <rpc>kundedokumentasjon gjort om til dataene sjekklistePdf trenger. bilder = [{ data, bredde, hoyde, tekst }]. */
export function dokPdfData(d, bilder = []) {
  return {
    firma_navn: d.firma_navn ?? '', firma_kontakt: d.firma_kontakt ?? {}, tittel: d.tittel || 'Sluttkontroll',
    kunde_navn: d.kunde_navn ?? '', kunde_adresse: d.kunde_adresse ?? '', kunde_postnr: d.kunde_postnr ?? '', kunde_poststed: d.kunde_poststed ?? '',
    dato: osloDag(d.dato), utfylt: osloDag(d.utfylt), montor: d.utforer ?? '',
    punkter: (d.punkter ?? []).map((p) => ({ tekst: p.tekst ?? '', ok: p.ok === true })),
    felt: (d.felt ?? []).map((f) => ({ navn: f.navn ?? '', verdi: String(f.verdi ?? '').trim(), enhet: f.enhet ?? '' })),
    notat: d.notat ?? '', hoppet_over: d.hoppet_over === true, begrunnelse: d.begrunnelse ?? '',
    bilder, maks_bilder: MAKS_BILDER,
  };
}

/** Filnavnet på PDF-en: «sluttkontroll-<kunde>-<dato>.pdf». */
export function dokFilnavn(d) {
  const ren = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9æøå]+/g, '-').replace(/^-|-$/g, '');
  return `${ren(d.tittel || 'sluttkontroll') || 'sluttkontroll'}-${ren(d.kunde_navn) || 'kunde'}-${osloDag(d.utfylt) || osloDag(d.dato) || 'dato'}.pdf`;
}

/** Bildevalget etter et trykk: legg til eller ta bort id-en, aldri over MAKS_BILDER. Gir { valgt, fullt }. */
export function vekslBilde(valgt, id, pa) {
  const s = new Set(valgt);
  if (!pa) { s.delete(id); return { valgt: [...s], fullt: false }; }
  if (s.has(id)) return { valgt: [...s], fullt: false };
  if (s.size >= MAKS_BILDER) return { valgt: [...s], fullt: true };
  s.add(id);
  return { valgt: [...s], fullt: false };
}
