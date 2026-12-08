// Firmatema på siden (jobb 1217): farger, knappestil, overskrifter og logo fra firmaoppsettet.
// Logoen er en fil i appen (web/firma/<navn>/…) som temaet peker på – aldri HTML eller SVG fra basen.
import { el } from './ui.js';
import { temaVariabler } from './temalogikk.js';
import { FIRMA } from './firma.js';

let satt = [];

/** Setter temaet på <html>. Uten tema (eller ugyldig) gjelder appens egne farger i stil.css. */
export function brukTema(t) {
  const r = document.documentElement;
  for (const k of satt) r.style.removeProperty(k);
  const { vars, data, navn } = temaVariabler(t);
  for (const [k, v] of Object.entries(vars)) r.style.setProperty(k, v);
  satt = Object.keys(vars);
  for (const [k, v] of Object.entries(data)) { if (v) r.dataset[k] = v; else delete r.dataset[k]; }
  return navn;
}

/**
 * Merket (logo eller bokstav + navn). `bakgrunn`: 'mork' (sort topp) eller 'side' (følger lys/mørk modus).
 * `under`: liten tekst under (firmanavn). Logoen har firmanavnet i seg, så navnet blir alt-teksten.
 */
export function merke(t, { bakgrunn = 'side', reserveNavn = FIRMA.navn, under = null, underId = null } = {}) {
  const { navn, logo, logoMork } = temaVariabler(t);
  const tittel = navn ?? reserveNavn;
  const deler = [];
  if (logo) {
    if (bakgrunn === 'mork') deler.push(el('img', { klasse: 'logo', src: logoMork, alt: tittel }));
    else {
      deler.push(el('img', { klasse: 'logo logo-lys', src: logo, alt: tittel }));
      deler.push(el('img', { klasse: 'logo logo-mork', src: logoMork, alt: tittel }));
    }
    if (under != null) deler.push(el('small', { klasse: 'logo-under', id: underId, tekst: under }));
  } else {
    deler.push(el('span', { klasse: 'prikk', tekst: tittel[0] }));
    deler.push(el('span', {}, tittel, ...(under != null ? [el('small', { id: underId, tekst: under })] : [])));
  }
  return deler;
}
