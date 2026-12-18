// Felles hjelpere for skjermen. All tekst fra data settes med textContent (aldri innerHTML).
import { typeIkon } from './typer.js';
import { feiltekst } from './feillogikk.js';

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
    else if (k === 'fritt') continue;
    else if ((k === 'onsubmit' && tag === 'form') || (k === 'onclick' && (tag === 'button' || tag === 'a') && !attr.fritt)) e.addEventListener(k.slice(2), vakt(e, v));
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const b of barn.flat()) if (b != null && b !== false) e.append(b instanceof Node ? b : document.createTextNode(String(b)));
  return e;
}

/**
 * Ett trykk om gangen (jobb 1403): gir handleren et løfte (lagring, sending), teller ikke nye trykk/Enter før løftet er
 * ferdig, og knappen – for et skjema alle send-knappene i det – vises som opptatt (aria-busy, stil.css: grå, kan ikke
 * trykkes). `disabled` røres ikke, så handlere som selv slår av knappen (og lar den stå av etter «Sendt»), styrer den selv.
 * `fritt: true` på knappen = ingen vakt (knapper som skal kunne trykkes igjen mens noe pågår, f.eks. stopp).
 */
export function vakt(mal, fn) {
  let pagar = false;
  return function vaktet(ev) {
    if (pagar) { ev?.preventDefault?.(); ev?.stopImmediatePropagation?.(); return undefined; }
    const r = fn.call(this, ev);
    if (!r || typeof r.then !== 'function') return r;
    pagar = true;
    const knapper = mal.tagName === 'FORM'
      ? [...mal.querySelectorAll('button[type=submit], button:not([type]), input[type=submit]'), ...(mal.id ? document.querySelectorAll(`button[form="${mal.id}"]`) : [])]
      : [mal];
    const merket = knapper.filter((b) => !b.hasAttribute('aria-busy'));
    for (const b of merket) { b.setAttribute('aria-busy', 'true'); b.setAttribute('aria-disabled', 'true'); }
    const slipp = () => { pagar = false; for (const b of merket) { b.removeAttribute('aria-busy'); b.removeAttribute('aria-disabled'); } };
    r.finally(slipp); // finally: en feil når fortsatt den felles feilfangeren (unhandledrejection i app.js)
    return r;
  };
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
  pensel: ['M20 4l-8.5 8.5', 'M10 11l3 3', 'M10.5 14c-3 0-4 2-4 4 0 1.5-1 2.5-2.5 3 4 1 8-.5 8-4.5'],
  ror: ['M3 8h11a6 6 0 0 1 6 6v7h-5v-7a1 1 0 0 0-1-1H3z', 'M6 8v5'],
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

export { feiltekst } from './feillogikk.js';

export async function gjor(fn) {
  try { return await fn(); } catch (e) { console.error(e); vis(feiltekst(e), { feil: true }); return undefined; }
}

/** Ja/nei-dialog. Gir true/false. */
let bekreftApen = null; // den åpne bekreft-dialogens lukk (én #dialog-bekreft)
export function bekreft(tittel, tekst, ja = 'OK', nei = 'Avbryt', { fare = false, avkryss = '', lukket = false } = {}) {
  // En ny bekreft mens en er åpen: den gamle svarer «nei», så løftet (og knappen bak, ui.js vakt) aldri blir hengende.
  bekreftApen?.(false);
  return new Promise((svar) => {
    const d = $('dialog-bekreft');
    let ferdig = false;
    const lukk = (v) => { if (ferdig) return; ferdig = true; if (bekreftApen === lukk) bekreftApen = null; d.close(); svar(v); };
    bekreftApen = lukk;
    // avkryss: en setning kunden må krysse av («Jeg har lest vilkårene») før ja-knappen virker.
    const kryss = avkryss ? el('input', { type: 'checkbox', id: 'bekreft-avkryss' }) : null;
    const jaKnapp = el('button', { type: 'button', klasse: `knapp ${fare ? 'fare' : 'gul'} hoved`, tekst: ja, onclick: () => lukk(true) });
    if (kryss) { jaKnapp.disabled = true; kryss.addEventListener('change', () => { jaKnapp.disabled = !kryss.checked; }); }
    d.replaceChildren(el('h2', { tekst: tittel }), tekst ? el('p', { tekst }) : '',
      kryss ? el('label', { klasse: 'avkryss', for: 'bekreft-avkryss' }, kryss, el('span', { tekst: avkryss })) : '',
      el('div', { klasse: 'knapper' },
        el('button', { type: 'button', klasse: 'knapp lys', tekst: nei, onclick: () => lukk(false) }),
        jaKnapp));
    // lukket: svaret når dialogen lukkes med Esc uten å velge (standard: som «nei»). Brukes når «nei» også gjør noe (jobb 1775).
    d.addEventListener('cancel', () => lukk(lukket), { once: true });
    d.showModal();
    (kryss ?? d.querySelector('.hoved')).focus();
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

export const erAndroid = () => /Android/i.test(navigator.userAgent);
/** Mac (ikke iPad): Apple Kart åpner også der. */
export const erMac = () => /Mac/.test(navigator.platform ?? '') && !(navigator.maxTouchPoints > 1);
export const erIos = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export function debounce(fn, ms = 250) {
  let t = null;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}

// ---------------------------------------------------------------- to har rettet det samme (jobb 1404, funn M2)
const FELTNAVN = { notat: 'Notat', punkter: 'Punkt i sjekklisten', felt: 'Felt i sjekklisten', linjer: 'Linje i tilbudet', 'innhold.blokker': 'Del av tilbudsteksten' };
/** «Behold Marit sin» – eller «den andres» når navnet ikke er kjent. */
export const deresTekst = (navn) => (/^En kollega$/.test(navn) ? 'den andres' : /^Du \(/.test(navn) ? 'den som ble lagret først' : `${navn} sin`);

/**
 * Spør om det begge har endret, ett felt om gangen: begge tekstene vises, og valgene er «Behold min», «Behold <navn> sin» og
 * (for tekst) «Behold begge» (under hverandre). Gir ['min'|'deres'|'begge', …]. Lukkes dialogen uten valg: feil «Ikke lagret»,
 * og det som er skrevet, står i skjemaet.
 */
let konfliktKo = Promise.resolve(); // ett spørsmål om gangen (to lagringer kan treffe 409 samtidig, f.eks. et gjentak i bakgrunnen)
export function velgKonflikt(konflikter, navn) {
  const svar = konfliktKo.then(() => spor(konflikter, navn));
  konfliktKo = svar.catch(() => {});
  return svar;
}
async function spor(konflikter, navn) {
  let d = $('dialog-konflikt');
  if (!d) { d = el('dialog', { id: 'dialog-konflikt', klasse: 'dialog konfliktdialog', 'aria-labelledby': 'konflikt-tittel' }); document.body.append(d); }
  const valg = [];
  for (const [i, k] of konflikter.entries()) {
    // eslint-disable-next-line no-await-in-loop
    const v = await new Promise((svar) => {
      let ferdig = false;
      const stopp = new AbortController(); // Esc-lytteren fjernes når spørsmålet er besvart (dialogen brukes igjen)
      const lukk = (x) => { if (ferdig) return; ferdig = true; stopp.abort(); d.close(); svar(x); };
      const boks = (tittel, tekst, klasse) => el('div', { klasse: `konfliktboks ${klasse}` },
        el('h3', { tekst: tittel }), el('p', { klasse: 'konflikttekst', tekst: tekst || '(tomt)' }));
      const forLang = k.slag === 'tekst' && k.maks && k.begge.length > k.maks;
      const begge = (k.slag === 'tekst' && !forLang) || (k.slag === 'element' && k.begge !== false);
      const knapp = (tekst, x, hoved = false) => el('button', { type: 'button', klasse: `knapp ${hoved ? 'gul' : 'lys'} stor-knapp`, 'data-konflikt': x, tekst, onclick: () => lukk(x) });
      d.replaceChildren(
        el('h2', { id: 'konflikt-tittel', tekst: /^Du \(/.test(navn) ? 'Dette ble endret mens du skrev' : `${navn} endret dette mens du skrev` }),
        el('p', { klasse: 'muted', tekst: `${FELTNAVN[k.sti] ?? 'Feltet'}${konflikter.length > 1 ? ` (${i + 1} av ${konflikter.length})` : ''} – velg hva som skal stå.` }),
        el('div', { klasse: 'konfliktboksene' },
          boks('Din', k.visMin ?? k.min, 'min'),
          boks(`${navn === 'En kollega' ? 'Kollegaens' : /^Du \(/.test(navn) ? 'Lagret først' : `${navn} sin`}`, k.visDeres ?? k.deres, 'deres')),
        forLang ? el('p', { klasse: 'muted liten', tekst: `Begge sammen blir for langt (over ${k.maks} tegn). Velg én, og legg til resten etterpå.` }) : '',
        // «Behold begge» er hovedvalget når det finnes (ingenting går tapt); ellers «Behold min».
        el('div', { klasse: 'konfliktknapper' },
          knapp('Behold min', 'min', !begge),
          knapp(`Behold ${deresTekst(navn)}`, 'deres'),
          begge ? knapp('Behold begge', 'begge', true) : '',
          // Vei ut uten å lagre noe: tilbake til skjemaet (det som er skrevet, står), og Lagre spør igjen.
          el('button', { type: 'button', klasse: 'knapp lys tilbake', 'data-konflikt': 'tilbake', tekst: 'Tilbake uten å lagre', onclick: () => lukk(null) })),
        begge && k.slag === 'tekst' ? el('p', { klasse: 'muted liten', tekst: `«Behold begge»: ${navn === 'En kollega' ? 'den andres' : /^Du \(/.test(navn) ? 'den som ble lagret først' : `${navn} sin`} står først, din under.` }) : '');
      d.addEventListener('cancel', (ev) => { ev.preventDefault(); lukk(null); }, { signal: stopp.signal });
      d.showModal();
      d.querySelector('.konfliktknapper .gul')?.focus();
    });
    if (!v) throw new Error('Ikke lagret – trykk Lagre igjen og velg hva som skal stå.');
    valg.push(v);
  }
  return valg;
}
