// Jobb 1997 (E2-12): tom liste før første henting er ferdig. «Henter …» til hentingen har feilet eller tatt for lang tid.
export const HENTER_TEKST = 'Henter …';
export const IKKE_HENTET = 'Fikk ikke hentet oppgavene ennå. Prøver igjen av seg selv – eller last siden på nytt (F5).';
export const FOR_LANG_MS = 15_000;

/**
 * Teksten i en tom liste. `lager`: { sistHentet, hentFeilet, hentStart }. `tomTekst`: teksten når hentingen har lykkes.
 * Aldri «tom» før en henting har lykkes (B3); feilmeldingen bare ved feil eller etter FOR_LANG_MS.
 */
export function tomListeTekst(lager, tomTekst, naa = Date.now()) {
  if (lager.sistHentet) return tomTekst;
  if (lager.hentFeilet) return IKKE_HENTET;
  if (lager.hentStart && naa - lager.hentStart > FOR_LANG_MS) return IKKE_HENTET;
  return HENTER_TEKST;
}
