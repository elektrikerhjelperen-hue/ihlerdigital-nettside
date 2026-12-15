// AI-tolking av tale (jobb 1690) – AV som standard. Slås på i firma.json: tale.ai = true (og på serveren: GRUNNMUR_TALE_AI=pa og nøkkel).
// Bare teksten og prislistens navn sendes til serverfunksjonen grunnmur-tale-ai; ingen kundedata. Svaret er et forslag som
// sjekk-skjermen merker gult. Feiler kallet (av, uten nett, tregt), brukes reglene (tolkTale) som før.
import { FIRMA } from './firma.js';
import { funksjon } from './api.js';

export const aiTolkingPa = () => FIRMA.tale?.ai === true;

/** { kunde, linjer } fra AI, eller null (av, feilet, uten nett). Aldri et unntak. */
export async function aiTolk(tekst, varer) {
  if (!aiTolkingPa()) return null;
  try {
    const r = await funksjon('grunnmur-tale-ai', 'tolk', { tekst, varer: varer.map(({ id, slag, navn, stikkord }) => ({ id, slag, navn, stikkord: stikkord ?? '' })) });
    return r?.kunde && Array.isArray(r.linjer) ? { kunde: r.kunde, linjer: r.linjer } : null;
  } catch { return null; }
}
