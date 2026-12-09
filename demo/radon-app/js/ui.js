// Felles hjelpere for skjermen. All tekst fra data settes med textContent (aldri innerHTML).
import { typeIkon } from './typer.js';

export const $ = (id) => document.getElementById(id);

/** el('div', { klasse, tekst, onclick, stil: { '--c': '#fff' } }, ...barn) */
export function el(tag, attr = {}, ...barn) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attr)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'klasse') e.className = v;
    else if (k === 'tekst') e.textContent = v;
    else if (k === 'stil') for (const [p, s] of Object.entries(v)) e.style.setProperty(p, s); // CSSOM (CSP tillater ikke style-attributt)
    else if (k === 'verdi') e.value = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const b of barn.flat()) if (b != null && b !== false) e.append(b instanceof Node ? b : document.createTextNode(String(b)));
  return e;
}

const SVG = 'http://www.w3.org/2000/svg';
/** Enkle strek-ikoner (24×24). */
const IKONER = {
  kalender: ['M4 6h16v14H4z', 'M4 10h16', 'M8 3v4', 'M16 3v4'],
  kunder: ['M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', 'M2 21c0-4 3-6 7-6s7 2 7 6', 'M16 4a4 4 0 0 1 0 7', 'M18 15c2.5.6 4 2.6 4 6'],
  mindag: ['M7 2h10v20H7z', 'M11 18h2'],
  ansatte: ['M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', 'M4 21c0-4 4-6 8-6s8 2 8 6', 'M19 8v6', 'M16 11h6'],
  meny: ['M4 7h16', 'M4 12h16', 'M4 17h16'],
  pin: ['M12 22s7-6.2 7-12a7 7 0 0 0-14 0c0 5.8 7 12 7 12z', 'M12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z'],
  tlf: ['M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A17 17 0 0 1 3 5a2 2 0 0 1 2-2z'],
  naviger: ['M3 11l18-8-8 18-2-8z'],
  hake: ['M5 12l5 5L20 7'],
  // Ikoner for avtaletypene (firmaoppsettet velger ikon per type: typer.js)
  befaring: ['M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z', 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z'],
  maling: ['M4 17a8 8 0 1 1 16 0', 'M12 17l4-5', 'M3 21h18'],
  montering: ['M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z'],
  kontroll: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', 'M8 12l3 3 5-6'],
  service: ['M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z', 'M12 2v3', 'M12 19v3', 'M2 12h3', 'M19 12h3', 'M4.9 4.9L7 7', 'M17 17l2.1 2.1', 'M4.9 19.1L7 17', 'M17 7l2.1-2.1'],
  tilbud: ['M6 2h9l5 5v15H6z', 'M14 2v6h6', 'M9 13h6', 'M9 17h6'],
  mikrofon: ['M12 15a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3z', 'M5 11a7 7 0 0 0 14 0', 'M12 18v4'],
  pluss: ['M12 5v14', 'M5 12h14'],
  minus: ['M5 12h14'],
  bil: ['M3 13l2.2-6h13.6l2.2 6v5H3z', 'M3 13h18', 'M6 18v2.5', 'M18 18v2.5', 'M7 15.5h1', 'M16 15.5h1'],
  send: ['M3 6h18v12H3z', 'M3 7l9 6 9-6'],
  melding: ['M4 5h16v11H10l-5 4v-4H4z'],
  blyant: ['M4 20h4L19 9l-4-4L4 16z', 'M13 7l4 4'],
  lenke: ['M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1', 'M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1'],
  kamera: ['M3 8h4l2-3h6l2 3h4v12H3z', 'M12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z'],
  opplasting: ['M12 16V4', 'M7 9l5-5 5 5', 'M4 20h16'],
  nedlasting: ['M12 4v12', 'M7 11l5 5 5-5', 'M4 20h16'],
  avvik: ['M12 3l10 18H2z', 'M12 10v5', 'M12 18v.01'],
  oversikt: ['M4 4h7v7H4z', 'M13 4h7v7h-7z', 'M4 13h7v7H4z', 'M13 13h7v7h-7z'],
  sjekk: ['M9 4h6v3H9z', 'M6 5h3', 'M15 5h3v16H6V5', 'M9 12l2 2 4-4', 'M9 17h6'],
};
export function ikon(navn) {
  const s = document.createElementNS(SVG, 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('aria-hidden', 'true');
  s.setAttribute('class', 'ikon');
  for (const d of IKONER[navn] ?? []) {
    const p = document.createElementNS(SVG, 'path');
    p.setAttribute('d', d);
    s.append(p);
  }
  return s;
}

/** Typen (befaring, montering …) som ikon + navn. */
export const typeMerke = (type, navn) => el('span', { klasse: 'chip typemerke' }, ikon(typeIkon(type)), navn);

// ---------------------------------------------------------------- melding (toast)

let meldingTimer = null;
export function vis(tekst, { feil = false, ms = 6000 } = {}) {
  const m = $('melding');
  m.replaceChildren(el('span', { tekst }));
  m.classList.toggle('feil', feil);
  m.hidden = false;
  clearTimeout(meldingTimer);
  meldingTimer = setTimeout(() => { m.hidden = true; }, ms);
}

export function feiltekst(e) {
  if (e?.kode === '42501' || e?.status === 403) {
    if (/^(bare admin|ingen tilgang)$/.test(e?.message ?? '')) return 'Du har ikke lov til dette.';
    const t = e?.message || 'Du har ikke lov til dette.';
    return t[0].toUpperCase() + t.slice(1) + (/[.!?]$/.test(t) ? '' : '.');
  }
  if (e?.kode === 'PT409' && e?.message === 'versjon') return 'En annen har endret dette samtidig. Lukk og prøv igjen.';
  if (e?.kode === 'PT409' && e?.message === 'dobbeltbooking') return 'Montøren er opptatt da.';
  if (e?.kode === 'P0002') return 'Finnes ikke lenger (slettet av en annen?).';
  if (e?.kode === '23505') return 'Finnes allerede.';
  // Våre egne meldinger (norske) vises; Postgres sine egne (engelske) blir «Sjekk feltene».
  if (e?.kode === '23514') return !e?.message || /violates|new row|check constraint/i.test(e.message) ? 'Sjekk feltene.' : e.message + (/[.!?»]$/.test(e.message) ? '' : '.');
  const t = e?.message || 'Noe gikk galt.';
  return t[0].toUpperCase() + t.slice(1);
}

export async function gjor(fn) {
  try { return await fn(); } catch (e) { console.error(e); vis(feiltekst(e), { feil: true }); return undefined; }
}

/** Ja/nei-dialog. Gir true/false. */
export function bekreft(tittel, tekst, ja = 'OK', nei = 'Avbryt', { fare = false } = {}) {
  return new Promise((svar) => {
    const d = $('dialog-bekreft');
    let ferdig = false;
    const lukk = (v) => { if (ferdig) return; ferdig = true; d.close(); svar(v); };
    d.replaceChildren(el('h2', { tekst: tittel }), tekst ? el('p', { tekst }) : '',
      el('div', { klasse: 'knapper' },
        el('button', { type: 'button', klasse: 'knapp lys', tekst: nei, onclick: () => lukk(false) }),
        el('button', { type: 'button', klasse: `knapp ${fare ? 'fare' : 'gul'} hoved`, tekst: ja, onclick: () => lukk(true) })));
    d.addEventListener('cancel', () => lukk(false), { once: true });
    d.showModal();
    d.querySelector('.hoved').focus();
  });
}

/** Laster ned / åpner en fil laget i nettleseren (PDF). Lenken lever bare i minnet et minutt. */
export function lastNedFil(bytes, navn, type = 'application/pdf') {
  const url = URL.createObjectURL(new Blob([bytes], { type }));
  const a = el('a', { href: url, download: navn, target: '_blank', rel: 'noopener' });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export const erIos = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export function debounce(fn, ms = 250) {
  let t = null;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}
