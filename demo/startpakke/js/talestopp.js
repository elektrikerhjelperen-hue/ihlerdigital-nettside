// Felles for tale (jobb 1254): stopp lyttingen av seg selv etter litt stillhet, så man slipper å trykke på stopp.
export const STILLHET_MS = 2000;

/**
 * Kobler stillhetsvakt til en SpeechRecognition. Kall `puls()` hver gang noe er hørt (onresult);
 * etter STILLHET_MS uten mer, eller når nettleseren melder `speechend`, stoppes lyttingen (da kommer `end`).
 */
export function stillhetsvakt(r, ms = STILLHET_MS) {
  let t = null;
  const slutt = () => { clearTimeout(t); t = null; };
  const puls = () => { clearTimeout(t); t = setTimeout(() => { t = null; try { r.stop(); } catch { /* */ } }, ms); };
  r.onspeechend = puls;
  return { puls, slutt };
}
