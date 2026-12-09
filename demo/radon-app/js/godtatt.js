// Godtatte tilbud som ikke er satt opp i kalenderen (jobb 1339): tallet på «Tilbud» i menyen (bunn og topp) og en linje øverst på
// Min dag og Kalender for dem som kan sette opp. Hentes med den vanlige oppfriskingen (hvert 15. sekund) og når appen kommer fram.
// Den som laget tilbudet ser tallet for sine egne også uten planleggertilgang (serveren gir bare det man får se).
import { $, el } from './ui.js';
import { S, kanTilbud, erPlanlegger, hentGodtatte } from './data.js';

let antall = 0;
let firma = null;
let nr = 0;

export const godtattAntall = () => antall;
export const nullstillGodtatt = () => { antall = 0; firma = null; nr++; };

/** Tegner tallet i menyknappene og linja på Min dag/Kalender på nytt (menyen bygges om av og til). aktiv = navnet på visningen. */
export function tegnGodtatt(aktiv) {
  for (const b of document.querySelectorAll('[data-vis="tilbud"]')) {
    b.querySelector('[data-godtatt]')?.remove();
    if (antall > 0) b.append(el('b', { klasse: 'godtatt-tall', 'data-godtatt': '', tekst: String(antall), 'aria-label': `${antall} godtatt${antall === 1 ? '' : 'e'}` }));
  }
  let linje = $('godtatt-linje');
  const vis = antall > 0 && erPlanlegger() && (aktiv === 'mindag' || aktiv === 'kalender');
  if (!vis) { linje?.remove(); return; }
  const tekst = `${antall} tilbud er godtatt – sett opp jobben`;
  if (!linje) {
    linje = el('button', { type: 'button', klasse: 'godtatt-linje', id: 'godtatt-linje', role: 'status', onclick: () => {
      if (location.hash === '#kalender') $('kal-godtatt')?.scrollIntoView({ block: 'center' }); else location.hash = 'kalender';
    } });
    $('hoved').prepend(linje);
  }
  linje.textContent = tekst;
}

/** Henter tallet og tegner. Feil (ingen nett) lar forrige tall stå. */
export async function oppdaterGodtatt(aktiv = location.hash.replace(/^#/, '').split('/')[0]) {
  if (!S.firma || !kanTilbud()) { nr++; antall = 0; tegnGodtatt(aktiv); return; }
  if (firma !== S.firma.firma_id) { firma = S.firma.firma_id; antall = 0; tegnGodtatt(aktiv); }
  const mitt = ++nr;
  let liste;
  try { liste = await hentGodtatte(); } catch { return; }
  if (mitt !== nr) return;
  antall = liste.length;
  tegnGodtatt(aktiv);
}
