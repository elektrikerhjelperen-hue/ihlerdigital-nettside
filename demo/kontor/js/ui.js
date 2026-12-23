// Felles hjelpere for skjermen (jobb 1135: delt mellom app.js og kundeside.js). All tekst med textContent.
import { dagStart } from './flett.js';
import { erUtdatert, UTDATERT_TEKST, erTotrinnFeil, TOTRINN_TEKST } from './feilregler.js';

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
  if (sammeDag(d, new Date())) return klokke(d);
  // K4: året med når det ikke er i år (ellers ser fjorårets bilder og jobber ut som årets).
  const aar = d.getFullYear() === new Date().getFullYear() ? '' : d.getFullYear();
  return `${d.getDate()}.${d.getMonth() + 1}.${aar} ${klokke(d)}`;
}
/** Ferdig skrevet årstall (2000–2099). Mens man taster står det 0002, 0020 og 0202 i feltet. */
export const gyldigDato = (s) => /^20\d\d-\d\d-\d\d$/.test(s);

/**
 * Dato- og klokkeslettfelt: nettleseren melder `change` for hvert siffer, med halvferdige verdier. Alle slike felt som
 * lagrer eller bytter side, går gjennom denne (test/hverdagsfeil.test.mjs): `ferdig` kalles ved Enter eller når man går
 * ut av feltet. Valg i datovelgeren (ingen taster) virker straks.
 */
export function naarFerdigSkrevet(felt, ferdig) {
  let tastet = false;
  const fullfor = () => { if (tastet) { tastet = false; ferdig(); } };
  felt.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') fullfor();
    else if (/^(\d|ArrowUp|ArrowDown|Backspace|Delete)$/.test(e.key)) tastet = true;
  });
  felt.addEventListener('change', () => { if (!tastet) ferdig(); });
  felt.addEventListener('blur', fullfor);
  return felt;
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
  if (erTotrinnFeil(e)) return TOTRINN_TEKST; // jobb 1732: før «ikke lov» (samme kode 42501)
  if (e?.status === 403 || e?.kode === '42501') return 'Du har ikke lov til dette.';
  if (e?.status === 402) return 'Bedriften trenger Prosjekt eller Firma for dette.';
  // B3 (jobb 1519): databasen er nyere enn siden (manglende funksjon/kolonne): norsk tekst, den tekniske står bare i konsollen.
  if (erUtdatert(e)) return UTDATERT_TEKST;
  if (e?.status >= 500 && /^Serveren svarte \d+$/.test(String(e?.message ?? ''))) return 'Noe gikk galt på serveren – prøv igjen om litt.';
  return e?.message || 'Noe gikk galt.';
}

/** K9 (jobb 1519): en fane som står oppe og møter en nyere database, får en fast linje øverst (ikke bare en melding som forsvinner). */
export function visUtdatert() {
  if (document.getElementById('ny-versjon')) return;
  const b = el('div', { id: 'ny-versjon', klasse: 'ny-versjon', role: 'alert', 'data-test': 'ny-versjon' },
    el('span', { tekst: 'Det finnes en ny versjon av siden. Last inn på nytt for at alt skal virke.' }),
    el('button', { type: 'button', klasse: 'hoved', tekst: 'Last inn på nytt', onclick: () => location.reload() }));
  document.body.prepend(b);
}

export async function gjor(fn) {
  try { return await fn(); } catch (e) {
    console.error(e);
    if (erUtdatert(e)) visUtdatert();
    if (!e?.stille) vis(feiltekst(e), { feil: true });
    return undefined;
  }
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

// ---------------------------------------------------------------- lagringer som feilet (M4, jobb 1517)
// En lagring som feilet (nett borte, server nede), regnes fortsatt som ulagret: den står i denne køen (bare i minnet),
// vises som «Ikke lagret» ved feltet, og prøves igjen når nettet er tilbake (online-hendelsen og hver henting).
// Alle lagringer av samme type går etter hverandre (lagreMedKo), og det som venter på raden, tas med i neste lagring
// (slaa), så en eldre tekst aldri lagres oppå en nyere. Data er rene verdier (kan bevares ved utlogging).
const koTyper = new Map(); // type → { send(id, data), slaa(gammel, ny), rekke }
const ko = new Map(); // `${type}:${id}` → { type, id, data, stopp, feil, sender }
let generasjon = 0; // økes av tomKo (utlogging, bedriftsbytte): en sending som feiler etterpå, legges ikke tilbake
const koLyttere = new Set();
export function registrerKoType(type, { send, slaa = (_g, ny) => ny }) { koTyper.set(type, { send, slaa, rekke: Promise.resolve() }); }
export function vedKoEndring(fn) { koLyttere.add(fn); }
const varsleKo = () => { for (const fn of koLyttere) { try { fn(); } catch (e) { console.error(e); } } };
/** Det som venter på raden (data, også mens det sendes), eller null. */
export const iKo = (type, id) => ko.get(`${type}:${id}`)?.data ?? null;
/** Står raden i køen fordi en lagring feilet (ikke bare fordi den sendes nå)? */
export const ikkeLagret = (type, id) => { const x = ko.get(`${type}:${id}`); return !!x && !x.sender; };
export const antallIKo = () => ko.size;
/** Feilen når lagringen ikke prøves igjen av seg selv (f.eks. raden er slettet), ellers null. */
export const koStoppet = (type, id) => { const x = ko.get(`${type}:${id}`); return x?.stopp ? (x.feil || 'Noe gikk galt.') : null; };
/** Brukeren velger å forkaste det som ikke ble lagret. */
export function forkastKo(type, id) { if (ko.delete(`${type}:${id}`)) varsleKo(); }
export function tomKo() { generasjon++; ko.clear(); varsleKo(); }
// Nett-/serverfeil prøves igjen av seg selv. Andre feil (f.eks. raden finnes ikke): står i køen, men prøves først ved neste endring.
const provesIgjen = (e) => e?.kode === 'nett' || e?.status === 408 || e?.status === 429 || e?.status >= 500;
function leggTilbake(type, id, data, stopp, feil = null) {
  ko.set(`${type}:${id}`, { type, id, data, stopp, feil, sender: false });
  varsleKo();
}
/**
 * Lagre `nyData` (eller bare det som venter, når nyData er null) for raden. Det som venter i køen, tas med.
 * Feiler det, legges alt tilbake i køen og feilen kastes videre. Gir send()-svaret (undefined når ingenting ventet).
 */
export function lagreMedKo(type, id, nyData) {
  const t = koTyper.get(type);
  const gen = generasjon; // når lagringen ble bestilt (en utlogging kan komme før den er sendt)
  // Logget ut / byttet bedrift før eller mens den sendes: ingen melding (teksten er tatt vare på av utloggingen) og ingen ny kø.
  const utlogget = () => { const f = new Error('Logget ut under lagringen'); f.stille = true; return f; };
  const p = t.rekke.then(async () => {
    if (gen !== generasjon) throw utlogget();
    const n = `${type}:${id}`; const g = ko.get(n);
    const data = g && nyData ? t.slaa(g.data, nyData) : (nyData ?? g?.data);
    if (!data) return undefined;
    // Raden står i køen mens den sendes (så den regnes som ulagret og bevares ved utlogging midt i sendingen).
    const x = { type, id, data, stopp: false, feil: null, sender: true };
    ko.set(n, x);
    try {
      const r = await t.send(id, data);
      if (gen !== generasjon) throw utlogget();
      if (ko.get(n) === x) { ko.delete(n); varsleKo(); }
      return r;
    } catch (e) {
      if (e?.stille) throw e;
      if (gen !== generasjon) throw utlogget();
      if (ko.get(n) === x) leggTilbake(type, id, data, !provesIgjen(e), feiltekst(e));
      throw e;
    }
  });
  t.rekke = p.catch(() => {});
  return p;
}
let prover = null;
/** Prøv alt i køen på nytt. Gir antall som ble lagret. */
export function provKoIgjen({ ogsaStoppet = false } = {}) {
  if (prover) return prover;
  prover = (async () => {
    let lagret = 0;
    for (const x of [...ko.values()]) {
      if (x.stopp && !ogsaStoppet) continue;
      if (x.sender) continue;
      try { if ((await lagreMedKo(x.type, x.id, null)) !== undefined) lagret++; } catch (e) { console.error(e); }
    }
    return lagret;
  })().finally(() => { prover = null; });
  return prover;
}
if (typeof window !== 'undefined') window.addEventListener('online', () => {
  provKoIgjen().then((n) => { if (n) vis(n === 1 ? 'Nettet er tilbake: endringen er lagret nå.' : `Nettet er tilbake: ${n} endringer er lagret nå.`, { ms: 5000 }); });
});
registrerUlagret('ko', {
  hent: () => (ko.size ? [...ko.values()].map((x) => ({ type: x.type, id: x.id, data: x.data })) : null),
  lagre: async () => { await provKoIgjen({ ogsaStoppet: true }); if (ko.size) throw new Error('Ikke lagret'); },
  gjenopprett: async (liste) => { for (const x of liste) if (koTyper.has(x.type)) leggTilbake(x.type, x.id, x.data, false); await provKoIgjen({ ogsaStoppet: true }); },
});
/** Lite merke «Ikke lagret» (vises ved feltet). Prøves det ikke igjen av seg selv (feilen står i tittelen), kan det forkastes. */
export function ikkeLagretMerke(type = null, id = null) {
  const stopp = type ? koStoppet(type, id) : null;
  const merke = el('span', { klasse: 'liten ulagret', 'data-test': 'ikke-lagret', title: stopp ? `Ikke lagret: ${stopp}` : 'Ikke lagret – prøves igjen når nettet er tilbake', tekst: 'Ikke lagret' });
  if (!stopp) return merke;
  return el('span', {}, merke, ' ', el('button', { type: 'button', klasse: 'lenke liten', 'data-test': 'forkast-ulagret', tekst: 'Forkast',
    onclick: async () => { if (await bekreft('Forkaste det som ikke ble lagret?', stopp, 'Forkast', 'Behold', { standardNei: true })) forkastKo(type, id); } }));
}

// ---------------------------------------------------------------- Esc i en dialog med skrevet tekst (B1, jobb 1517)
// Hoveddialogen (#dialog) brukes av «Ny kunde», kalenderens «Ny jobb», «Ny liste» m.fl. Et tekstfelt der brukeren har skrevet
// (input-hendelse, eller lagt tilbake etter innlogging), regnes som skrevet. Esc da: spør før det forkastes. Dialogen meldes
// også som ulagret (F5/Tilbake/lukk spør), og skjemaer med en åpner (registrerDialog) legges tilbake etter ny innlogging.
const TEKSTTYPER = new Set(['', 'text', 'email', 'tel', 'search', 'url', 'number']);
const tekstfelt = (d) => [...d.querySelectorAll('input, textarea')].filter((x) => x.tagName === 'TEXTAREA' || TEKSTTYPER.has(x.getAttribute('type') ?? ''));
const verdier = (d) => Object.fromEntries([...d.querySelectorAll('input, textarea, select')].filter((x) => x.id && !['checkbox', 'radio', 'file', 'password', 'hidden'].includes(x.type)).map((x) => [x.id, x.value]));
const dialogApnere = new Map();
/** navn = data-skjema på skjemaet i dialogen; apne() åpner det tomt igjen (feltene fylles etterpå). */
export function registrerDialog(navn, apne) { dialogApnere.set(navn, apne); }
/** Feltet regnes som skrevet i (f.eks. når teksten er lagt tilbake etter innlogging). */
export function merkSkrevet(inp) { if (inp) inp._skrevet = true; }
// Bare skjemaer merket data-skjema (ikke søkefelt i Tripletex-dialogene o.l.).
const skrevetI = (d) => !!d?.querySelector('[data-skjema]') && tekstfelt(d).some((x) => x._skrevet && x.value.trim());
export const dialogSkrevet = (d) => !!d?.open && skrevetI(d);
export function vaktDialog(d) {
  if (d._vakt) return;
  d._vakt = true;
  let tillatt = false; let spor = false; let escSkrevet = false;
  d.addEventListener('input', (e) => { e.target._skrevet = true; });
  const sporForkast = async () => {
    if (spor) return; spor = true;
    const ja = await bekreft('Forkaste det du har skrevet?', 'Det er ikke lagret.', 'Forkast', 'Fortsett å skrive', { standardNei: true });
    spor = false;
    if (!ja || !d.open) return;
    tillatt = true;
    const ev = new Event('cancel', { cancelable: true });
    d.dispatchEvent(ev);
    tillatt = false;
    if (!ev.defaultPrevented && d.open) d.close();
  };
  // Flagget gjelder bare like etter Esc (Esc som en datovelger/liste tar, gir ingen cancel og skal ikke henge igjen).
  let escTimer = null;
  d.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    escSkrevet = dialogSkrevet(d);
    clearTimeout(escTimer); escTimer = setTimeout(() => { escSkrevet = false; }, 500);
  }, true);
  d.addEventListener('cancel', (e) => {
    if (tillatt || !dialogSkrevet(d)) return;
    e.stopImmediatePropagation(); // skjemaets egen «avbrutt» skal ikke kjøre
    if (e.cancelable) { e.preventDefault(); escSkrevet = false; sporForkast(); }
  });
  // Nettleseren lar ikke Esc stoppes to ganger på rad uten annen bruk: lukkes den likevel med tekst i, åpnes den igjen og spør.
  d.addEventListener('close', () => {
    if (tillatt || !escSkrevet) return;
    escSkrevet = false;
    if (!skrevetI(d)) return; // innholdet er tømt (f.eks. utlogging)
    d.showModal(); sporForkast();
  });
  registrerUlagret(`dialog-${d.id}`, {
    hent: () => (dialogSkrevet(d) ? { skjema: d.querySelector('[data-skjema]')?.dataset.skjema ?? null, felt: verdier(d) } : null),
    gjenopprett: async (x) => {
      const apne = x.skjema && dialogApnere.get(x.skjema);
      if (!apne) return;
      await apne();
      for (const [id, v] of Object.entries(x.felt)) { const inp = d.querySelector(`#${CSS.escape(id)}`); if (inp && inp.value !== v) { inp.value = v; merkSkrevet(inp); } }
    },
  });
}
