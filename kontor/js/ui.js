// Felles hjelpere for skjermen (jobb 1135: delt mellom app.js og kundeside.js). All tekst med textContent.
import { dagStart } from './flett.js';

export const $ = (id) => document.getElementById(id);

export function el(tag, attr = {}, ...barn) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attr)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'klasse') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'tekst') e.textContent = v;
    // CSP (style-src 'self') stopper style-attributter: sett egenskapene én og én via CSSOM.
    else if (k === 'style') for (const d of String(v).split(';')) { const i = d.indexOf(':'); if (i > 0) e.style.setProperty(d.slice(0, i).trim(), d.slice(i + 1).trim()); }
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const b of barn.flat()) if (b != null && b !== false) e.append(b instanceof Node ? b : document.createTextNode(String(b)));
  return e;
}

// ---------------------------------------------------------------- dato og tekst

export const DAG = ['søn', 'man', 'tir', 'ons', 'tor', 'fre', 'lør'];
export const DAG_LANG = ['søndag', 'mandag', 'tirsdag', 'onsdag', 'torsdag', 'fredag', 'lørdag'];
export const MND = ['jan', 'feb', 'mar', 'apr', 'mai', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'des'];
export const MND_LANG = ['januar', 'februar', 'mars', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'desember'];
export const idag = () => dagStart(new Date());
export const pluss = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
export const sammeDag = (a, b) => a && b && dagStart(a).getTime() === dagStart(b).getTime();
export const p2 = (n) => String(n).padStart(2, '0');
export const klokke = (d) => `${p2(d.getHours())}:${p2(d.getMinutes())}`;

export function datoKort(d) {
  const i = idag();
  const dd = dagStart(d);
  const diff = Math.round((dd - i) / 864e5);
  if (diff === 0) return 'i dag';
  if (diff === 1) return 'i morgen';
  if (diff === -1) return 'i går';
  const s = `${DAG[d.getDay()]} ${d.getDate()}. ${MND[d.getMonth()]}`;
  return d.getFullYear() === i.getFullYear() ? s : `${s} ${d.getFullYear()}`;
}
export const datoLang = (d) => `${DAG_LANG[d.getDay()]} ${d.getDate()}. ${MND_LANG[d.getMonth()]}`;
export function tidKort(d) {
  if (!d) return '';
  return sammeDag(d, new Date()) ? klokke(d) : `${d.getDate()}.${d.getMonth() + 1}. ${klokke(d)}`;
}
export const isoDag = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
export const fraIsoDag = (s) => { if (!s) return null; const [a, m, d] = s.split('-').map(Number); return new Date(a, m - 1, d); };

// ---------------------------------------------------------------- melding (toast)

let meldingTimer = null;
export function vis(tekst, { angre = null, feil = false, ms = angre ? 15_000 : 10_000 } = {}) {
  const m = $('melding');
  m.replaceChildren(el('span', { tekst }));
  m.classList.toggle('feil', feil);
  if (angre) {
    m.append(el('button', {
      type: 'button',
      tekst: 'Angre',
      onclick: async () => { m.hidden = true; await gjor(angre); },
    }));
  }
  m.hidden = false;
  clearTimeout(meldingTimer);
  meldingTimer = setTimeout(() => { m.hidden = true; }, ms);
}

export function feiltekst(e) {
  if (e?.status === 429 || /over_(request|email|sms)_rate_limit|rate limit|request limit/i.test(`${e?.kode} ${e?.message}`)) return 'For mange innlogginger akkurat nå. Prøv igjen om noen minutter.';
  if (e?.status === 403 || e?.kode === '42501') return 'Du har ikke lov til dette.';
  if (e?.status === 402) return 'Bedriften trenger Prosjekt eller Firma for dette.';
  return e?.message || 'Noe gikk galt.';
}

export async function gjor(fn) {
  try { return await fn(); } catch (e) { console.error(e); vis(feiltekst(e), { feil: true }); return undefined; }
}

export function bekreft(tittel, tekst, ja = 'OK', nei = 'Avbryt', { standardNei = false } = {}) {
  return new Promise((svar) => {
    // Egen dialog, så et spørsmål over bildevisningen ikke lukker den.
    const d = $('dialog-bekreft');
    const lukk = (v) => { d.close(); svar(v); };
    d.replaceChildren(el('h2', { tekst: tittel }), tekst ? el('p', { tekst }) : '',
      el('div', { klasse: 'knapper' },
        el('button', { type: 'button', klasse: standardNei ? 'knapp' : 'hoved', 'data-ja': '1', tekst: ja, onclick: () => lukk(true) }),
        el('button', { type: 'button', klasse: standardNei ? 'hoved' : 'knapp', tekst: nei, onclick: () => lukk(false) })));
    d.addEventListener('cancel', () => svar(false), { once: true });
    d.showModal();
    d.querySelector(standardNei ? 'button:not([data-ja])' : '[data-ja]').focus();
  });
}


// ---------------------------------------------------------------- ulagret tekst (B2, jobb 1355)
// Hvert sted med tekst som ikke er lagret, melder seg her: hent() gir det som står i feltene (eller null når alt er lagret),
// lagre() lagrer det, gjenopprett(data) legger det tilbake. Alt ligger bare i minnet.
const bevarere = new Map();
export function registrerUlagret(navn, { hent, lagre = null, gjenopprett = null }) { bevarere.set(navn, { hent, lagre, gjenopprett }); }
/** { navn: data } for alt som er skrevet og ikke lagret. */
export function samleUlagret() {
  const ut = {};
  for (const [navn, b] of bevarere) { try { const d = b.hent(); if (d != null) ut[navn] = d; } catch { /* */ } }
  return ut;
}
export const harUlagretTekst = () => Object.keys(samleUlagret()).length > 0;
/** Lagrer alt ulagret. Gir antall som feilet. */
export async function lagreAltUlagret() {
  let feilet = 0;
  for (const [navn, d] of Object.entries(samleUlagret())) {
    const b = bevarere.get(navn);
    if (!b.lagre) continue;
    try { await b.lagre(d); } catch (e) { console.error(e); feilet++; }
  }
  return feilet;
}
export async function gjenopprettUlagret(data) {
  for (const [navn, d] of Object.entries(data ?? {})) {
    try { await bevarere.get(navn)?.gjenopprett?.(d); } catch (e) { console.error(e); }
  }
}
