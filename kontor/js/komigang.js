// Jobb 1773 (E1/E2 fra «Karls første dag»): starten for en ny bedrift og for en konto uten bedrift. Rene regler (ingen DOM),
// prøvd i test/komigang.test.mjs.

/** «Ingen tilgang» for en konto som ikke er med i noen bedrift: si hva man gjør. */
export const INGEN_BEDRIFT_TEKST = 'Kontoen er ikke med i en bedrift med Elektrikerhjelpen Kontor. '
  + 'Er du installatør og skal ta i bruk Kontor: ring Kristian, så lages bedriften. Er du montør: bruk appen.';

/**
 * De tre første stegene på «I dag» for en ny bedrift. null = ikke vis (det finnes en jobb, eller man kan ikke endre).
 * `jobber` teller alle jobber som ikke er slettet (også ferdige). Steg som er gjort, står med «gjort: true».
 */
export function forsteSteg({ jobber, kunder, medlemmer, invitasjoner = 0, kanEndre, kanInvitere }) {
  if (!kanEndre || jobber > 0) return null;
  const steg = [];
  if (kanInvitere) steg.push({ id: 'montorer', tekst: 'Inviter montørene', gjort: medlemmer > 1 || invitasjoner > 0 });
  steg.push({ id: 'kunde', tekst: 'Legg inn første kunde', gjort: kunder > 0 });
  steg.push({ id: 'jobb', tekst: 'Lag første jobb', gjort: false });
  return steg;
}

/** Sider der hurtiglinja («Ny jobb …») ikke hører hjemme. Gjelder også etter tilgangssjekken hvert minutt. */
export const UTEN_HURTIG = ['skjemaer', 'dokumenter', 'kunder', 'kalender', 'medlemmer', 'slettet', 'materiell', 'ml', 'avvik'];
export const visHurtigPaa = (type, kanEndre) => !!kanEndre && !UTEN_HURTIG.includes(type);
