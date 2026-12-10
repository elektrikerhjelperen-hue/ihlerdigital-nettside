// Felles «noe er ulagret»-vakt (jobb 1405). Alle skjema (tilbud, avvik, avtale, kunde, mal, prisvare, sluttkontroll, notat) og
// alle køer (utboks, notatkø, bildekø) melder seg her. Vakten brukes av:
//  - nettleserens advarsel før siden lastes på nytt / lukkes (beforeunload),
//  - «Ny versjon – trykk for å oppdatere» (spør først, oppdaterer ikke av seg selv),
//  - firmabytte og «Logg ut» (app.js slippUsendte).
// Skjema finnes av seg selv: et <form> eller et element med data-vakt, der brukeren har skrevet noe (input/change). Lagres
// skjemaet og tegnes på nytt, er det gamle elementet borte fra siden og teller ikke lenger. Et skjema i en lukket dialog teller
// ikke. Skjema som vet best selv (tale, beregnet tilstand), setter `element.vaktUlagret = () => true/false`.
// Bare i minnet: ingenting lagres på enheten.

const kilder = new Map(); // navn → { fn: () => tall | boolean, tekst: (n) => «2 lagringer som venter på nett» }
let slipp = false; // satt rett før vi selv laster siden på nytt etter at brukeren har svart

/**
 * En kø eller modul melder seg på: fn() gir antall / true når noe ikke er lagret; tekst(n) beskriver det («1 bilde som ikke er
 * sendt»). Gir en funksjon som melder av.
 */
export function meldPa(navn, fn, tekst = (n) => `${n} ${navn}`) {
  const k = { fn, tekst };
  kilder.set(navn, k);
  return () => { if (kilder.get(navn) === k) kilder.delete(navn); };
}

// Felt som ikke er «arbeid»: søk, filtre, innlogging, koden i varsellinja.
const IKKE = '#innlogging, .laas-dialog, #dialog-bekreft, #dialog-konflikt, #okt-varsel, [data-ingen-vakt]';

function skjemaFor(felt) {
  if (!felt?.closest || felt.closest(IKKE)) return null;
  if (felt.type === 'search' || felt.type === 'file' || felt.hasAttribute?.('data-ingen-vakt')) return null;
  return felt.closest('form, [data-vakt]');
}

function merk(ev) {
  const s = skjemaFor(ev.target);
  if (s) s.dataset.ulagret = '1';
}
globalThis.document?.addEventListener('input', merk, true);
globalThis.document?.addEventListener('change', merk, true);

/** Skjemaet er lagret (og blir stående på siden): ikke lenger ulagret. */
export function lagret(skjema) { if (skjema?.dataset) delete skjema.dataset.ulagret; }

const synlig = (s) => {
  if (!s.isConnected) return false;
  const d = s.closest('dialog');
  if (d && !d.open) return false;
  if (s.closest('[hidden]')) return false;
  // En visning som ikke er aktiv (display: none via klasse), f.eks. «Nytt firma» etter at firmaet er laget: teller ikke.
  return typeof s.getClientRects !== 'function' || s.getClientRects().length > 0;
};

/** Navnet på et skjema i spørsmålet: overskriften (h2/h3) i skjemaet eller dialogen. */
function navnPa(s) {
  if (s.dataset.vaktNavn) return s.dataset.vaktNavn;
  const h = s.querySelector('h2, h3') ?? s.closest('dialog')?.querySelector('h2, h3');
  return (h?.textContent ?? '').trim() || 'skjema';
}

/** Skjemaene på siden (eller bare inne i `rot`, f.eks. en dialog) med noe som ikke er lagret. Gir navnene (overskriftene). */
export function skjemaer(rot = null) {
  const doc = globalThis.document;
  if (!doc) return [];
  const ut = [];
  for (const s of (rot ?? doc).querySelectorAll('form, [data-vakt]')) {
    if (s.closest(IKKE) || !synlig(s)) continue;
    // Et skjema inne i et annet vaktet skjema telles bare én gang (det ytterste).
    if (s.parentElement?.closest('form, [data-vakt]') && !s.vaktUlagret) continue;
    let ja;
    try { ja = typeof s.vaktUlagret === 'function' ? s.vaktUlagret() : s.dataset.ulagret === '1' || !!s.querySelector('[data-ulagret="1"]'); } catch { ja = false; }
    if (ja) ut.push(navnPa(s));
  }
  return [...new Set(ut)];
}

/** Køene/modulene som har noe som ikke er sendt: [{ navn, antall, tekst }]. */
export function koer() {
  const ut = [];
  for (const [navn, { fn, tekst }] of kilder) {
    let n = 0;
    try { n = fn(); } catch { n = 0; }
    if (n === true) n = 1;
    if (n) ut.push({ navn, antall: n, tekst: tekst(n) });
  }
  return ut;
}

/** Noe som går tapt hvis siden lastes på nytt nå? */
export const noeUlagret = () => skjemaer().length > 0 || koer().length > 0;

/** Kort tekst til et spørsmål: «Tilbud og 2 lagringer som venter på nett». */
export function beskriv() {
  const deler = skjemaer().map((n) => `«${n}»`);
  for (const { tekst } of koer()) deler.push(tekst);
  if (!deler.length) return '';
  return deler.length === 1 ? deler[0] : `${deler.slice(0, -1).join(', ')} og ${deler.at(-1)}`;
}

/** Vi laster selv siden på nytt (brukeren har svart ja): ingen ny advarsel fra nettleseren. */
export function slippLukking(pa = true) { slipp = pa; }

globalThis.addEventListener?.('beforeunload', (e) => {
  if (slipp || !noeUlagret()) return;
  e.preventDefault();
  e.returnValue = '';
});
