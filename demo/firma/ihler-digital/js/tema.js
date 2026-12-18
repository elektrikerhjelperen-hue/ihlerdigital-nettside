// Firmatema på siden (jobb 1217): farger, knappestil, overskrifter og logo fra firmaoppsettet.
// Logoen er en fil i appen (web/firma/<navn>/…) som temaet peker på – aldri HTML eller SVG fra basen.
import { el } from './ui.js';
import { temaVariabler, visUnder } from './temalogikk.js';
import { FIRMA } from './firma.js';

let satt = [];

/**
 * Lys/mørk etter systemet (kundens tilbudsside, jobb 1275): ingenting lagres, siden følger telefonens valg også når det endres.
 * Appen selv har i tillegg et manuelt valg (app.js).
 */
export function folgSystemetsModus() {
  const mq = globalThis.matchMedia?.('(prefers-color-scheme: dark)');
  const sett = () => { document.documentElement.dataset.tema = mq?.matches ? 'mork' : 'lys'; };
  sett();
  mq?.addEventListener?.('change', sett);
}

/** Setter temaet på <html>. Uten tema (eller ugyldig) gjelder appens egne farger i stil.css. */
export function brukTema(t) {
  const r = document.documentElement;
  for (const k of satt) r.style.removeProperty(k);
  const { vars, data, navn } = temaVariabler(t);
  for (const [k, v] of Object.entries(vars)) r.style.setProperty(k, v);
  satt = Object.keys(vars);
  for (const [k, v] of Object.entries(data)) { if (v) r.dataset[k] = v; else delete r.dataset[k]; }
  forberedPdf(t); // etter at forrige temas variabler er fjernet (reserven leses fra stilarket)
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
  // Samme navn som merket: teksten står ikke to ganger (jobb 1638). Elementet med id beholdes, skjult, så koden som leser det virker.
  const skjul = under != null && !visUnder(tittel, under);
  if (skjul && !underId) under = null;
  if (logo) {
    if (bakgrunn === 'mork') deler.push(el('img', { klasse: 'logo', src: logoMork, alt: tittel }));
    else {
      deler.push(el('img', { klasse: 'logo logo-lys', src: logo, alt: tittel }));
      deler.push(el('img', { klasse: 'logo logo-mork', src: logoMork, alt: tittel }));
    }
    if (under != null) deler.push(el('small', { klasse: 'logo-under', id: underId, tekst: under, hidden: skjul }));
  } else {
    deler.push(el('span', { klasse: 'prikk', tekst: tittel[0] }));
    deler.push(el('span', {}, tittel, ...(under != null ? [el('small', { id: underId, tekst: under, hidden: skjul })] : [])));
  }
  return deler;
}

// ---------------------------------------------------------------- PDF (jobb 1275)
// Tilbud- og sluttkontroll-PDF-en får firmafargen og logoen (den lyse, på hvitt papir). Logoen gjøres om til JPEG med
// hvit bakgrunn i en canvas, på forhånd, så nedlastingen kan skje rett i trykket (iPhone blokkerer ellers nye faner).
let pdfNa = {};
let pdfFor = undefined;
function forberedPdf(t) {
  if (t === pdfFor) return;
  pdfFor = t;
  const { vars, logo } = temaVariabler(t);
  pdfNa = { hoved: vars['--gul'] ?? (getComputedStyle(document.documentElement).getPropertyValue('--gul').trim() || null) };
  if (!logo || typeof Image === 'undefined') return;
  const img = new Image();
  img.onload = () => {
    if (pdfFor !== t || !img.naturalWidth) return;
    try {
    const bredde = Math.min(600, img.naturalWidth * 2); const hoyde = Math.round((bredde * img.naturalHeight) / img.naturalWidth);
    const c = document.createElement('canvas'); c.width = bredde; c.height = hoyde;
    const g = c.getContext('2d'); g.fillStyle = '#ffffff'; g.fillRect(0, 0, bredde, hoyde); g.drawImage(img, 0, 0, bredde, hoyde);
    c.toBlob((b) => b?.arrayBuffer().then((buf) => { if (pdfFor === t) pdfNa = { ...pdfNa, logo: { data: new Uint8Array(buf), bredde, hoyde } }; }), 'image/jpeg', 0.92);
    } catch { /* logoen kan ikke tegnes: PDF-en får firmanavnet */ }
  };
  img.src = logo;
}
/** Firmafargen og logoen til PDF-en, slik de er nå ({} før temaet er lest). */
export function pdfUtseende() {
  if (pdfFor === undefined) forberedPdf(null);
  return pdfNa;
}
