// Rene regler for feilmeldinger (ingen DOM; prøves i test/feiltekst.test.mjs). B3, jobb 1519.
export const UTDATERT_TEKST = 'Siden er utdatert – last inn på nytt (F5).';

/** Databasen er nyere enn siden (manglende funksjon eller kolonne): PGRST202/204/200, 42703/42883/42P01. */
export function erUtdatert(e) {
  return ['PGRST202', 'PGRST204', 'PGRST200', '42703', '42883', '42P01'].includes(e?.kode)
    || /schema cache|column .* does not exist|function .* does not exist/i.test(String(e?.message ?? ''));
}

// Jobb 1732: serveren krever totrinnsinnlogging (migrering 068, bryteren «Krev totrinn for installatører»). Meldingen fra
// serveren er «Bedriften krever totrinnsinnlogging» (42501). Kommer aldri når bryteren er av.
export const TOTRINN_TEKST = 'Bedriften krever totrinnsinnlogging for dette. Sett det opp under Montører → Totrinnsinnlogging, '
  + 'eller logg ut og inn igjen med koden fra autentiseringsappen.';
export const erTotrinnFeil = (e) => /totrinn/i.test(String(e?.message ?? '')) || e?.hint === 'totrinn';
