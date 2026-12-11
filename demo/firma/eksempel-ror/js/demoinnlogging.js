// Demo-innlogging (jobb 1395): én knapp per rolle på innloggingssiden, bare i et demofirma på TESTBASEN.
// Rollene og adressene kommer fra firma.json via js/firma.js (FIRMA.demo, laget ved bygging) – ingenting er hardkodet her.
// Den faste koden virker bare på testbasen (den faste testkoden i basen), aldri mot et firmas egen server.
export const DEMO_KODE = '123456';
export const DEMO_FEIL = 'Dette er en demo. Trykk på en av knappene under for å prøve.';
const DEMO_ADRESSE = /^gm-demo-[a-z0-9-]+--[a-z0-9-]+@example\.com$/;

/** Knappene som skal vises: [{ navn, epost }]. Tom liste utenfor testbasen og for firma uten demokontoer. */
export function demoRoller(firma, server) {
  if (!server?.test) return [];
  const r = firma?.demo?.roller;
  if (!Array.isArray(r)) return [];
  return r.filter((x) => typeof x?.navn === 'string' && x.navn && typeof x?.epost === 'string' && DEMO_ADRESSE.test(x.epost));
}

/** «Prøv som Daglig leder» (firmaets egen skrivemåte på rollen). */
export const knappTekst = (navn) => `Prøv som ${navn}`;
