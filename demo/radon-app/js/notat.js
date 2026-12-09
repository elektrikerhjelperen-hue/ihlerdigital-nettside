// Kundenotater (jobb 1285): «Snakk inn notat» på kundekortet og i bil-modus. Trykk → snakk → teksten vises → Lagre (eller Avbryt).
// Samme talebit som tilbud (SpeechRecognition + talestopp.js: stopper selv etter stillhet). Uten talegjenkjenning brukes
// tastaturets diktering i feltet. Nyeste øverst, hvem og når. Den som skrev det og lederen kan rette og slette.
// Uten nett: notatet ligger i minnet (aldri i localStorage/IndexedDB: ingen kundedata på enheten) og sendes på nytt med samme
// id når nettet er tilbake, så lenge siden er åpen. Appen (Swift) har en fil-kø som overlever at appen lukkes.
import { el, vis as melding, feiltekst, bekreft, ikon, lastNedFil } from './ui.js';
import { meldPa } from './ulagret.js';
import { S, hentKundenotater, lagreKundenotat, slettKundenotat, hentKunde } from './data.js';
import { ApiFeil } from './api.js';
import { stillhetsvakt } from './talestopp.js';
import { venterPaInnlogging } from './oktlogikk.js';
import { rensTekst, sjekkNotat, medVentende, erNettfeil, notatTid, kundekortData, MAKS_TEKST } from './notatlogikk.js';
import { kundekortPdf } from './pdf.js';
import { pdfUtseende } from './tema.js';

const SR = globalThis.SpeechRecognition ?? globalThis.webkitSpeechRecognition ?? null;

// ---------------------------------------------------------------- lagring med kø (bare i minnet)

/** { id, kunde, tekst, tid, navn, firma } som ikke er sendt ennå. */
const ventende = [];
let proverTimer = null;
const lyttere = new Set();
/** Kall når køen har sendt noe (kundekortet tegner lista på nytt). */
export const vedKoSendt = (fn) => { lyttere.add(fn); return () => lyttere.delete(fn); };

let tomKoPagar = false;
async function tomKo() {
  if (tomKoPagar) return; // timeren og «online» samtidig: bare én runde om gangen
  tomKoPagar = true;
  try {
    for (const v of [...ventende]) {
      if (v.firma !== S.firma?.firma_id || v.avvist) continue;
      try { await lagreKundenotat({ id: v.id, kunde: v.kunde, tekst: v.tekst, tid: v.tid }); } catch (e) {
        if (erNettfeil(e) || venterPaInnlogging(e)) return; // 401: venter på ny innlogging (samme bruker)
        v.avvist = feiltekst(e); // serveren sa nei: notatet blir stående i lista med grunn og «Forkast», ikke borte
        continue;
      }
      const i = ventende.indexOf(v);
      if (i >= 0) ventende.splice(i, 1);
    }
  } finally { tomKoPagar = false; }
  for (const f of lyttere) f();
}
/** Forkaster et notat som serveren avviste. */
export function forkastVentende(id) {
  const i = ventende.findIndex((v) => v.id === id);
  if (i >= 0) ventende.splice(i, 1);
  for (const f of lyttere) f();
}
// Mens noe ikke er sendt: nettleseren advarer før fanen lukkes (køen ligger bare i minnet).
meldPa('notatkø', () => ventende.length, (n) => (n === 1 ? '1 notat som venter på nett' : `${n} notater som venter på nett`)); // felles vakt (jobb 1405)
let onlineSatt = false;
function startProving() {
  if (!onlineSatt) { onlineSatt = true; globalThis.addEventListener?.('online', () => { tomKo().catch(() => {}); }); }
  if (proverTimer) return;
  proverTimer = setInterval(() => { tomKo().catch(() => {}); if (!ventende.length) { clearInterval(proverTimer); proverTimer = null; } }, 15_000);
}
export const antallVentende = () => ventende.length;

/** Lagrer et nytt notat. Gir { venter: true } når nettet er borte (sendes av seg selv senere), ellers { rad }. Andre feil kastes. */
export async function lagreNytt({ kunde, tekst, id = crypto.randomUUID() }) {
  const t = rensTekst(tekst);
  const m = sjekkNotat(t);
  if (m) throw new Error(m);
  const tid = new Date().toISOString();
  try {
    return { rad: await lagreKundenotat({ id, kunde, tekst: t, tid }) };
  } catch (e) {
    if (!erNettfeil(e) && !venterPaInnlogging(e)) throw e;
    if (!ventende.some((v) => v.id === id)) ventende.push({ id, kunde, tekst: t, tid, navn: S.firma?.navn ?? '', firma: S.firma?.firma_id });
    startProving();
    return { venter: true, id };
  }
}

// ---------------------------------------------------------------- tale

/**
 * Starter talegjenkjenning som skriver inn i `felt` (legger til etter det som står der). Gir { stopp }. Uten SR gjør den ingenting
 * (brukeren bruker tastaturets diktering i feltet). vedSlutt() kalles når lyttingen er over (stillhet, feil eller stopp).
 */
export function lyttInn(felt, { vedStart, vedSlutt }) {
  if (!SR) { felt.focus(); return null; }
  const r = new SR();
  r.lang = 'nb-NO'; r.interimResults = true; r.continuous = true; r.maxAlternatives = 1;
  const for_ = felt.value.trim();
  const vakt = stillhetsvakt(r);
  r.onresult = (e) => {
    vakt.puls();
    let s = '';
    for (const res of e.results) s += res[0].transcript;
    felt.value = [for_, s].filter((x) => x.trim()).join(' ').replace(/ +/g, ' ').slice(0, MAKS_TEKST);
    felt.dispatchEvent(new Event('input'));
  };
  r.onerror = (e) => {
    if (e.error !== 'no-speech' && e.error !== 'aborted') melding(e.error === 'not-allowed' ? 'Mikrofonen er ikke tillatt. Skriv i feltet i stedet.' : 'Fikk ikke tak i talen. Skriv i feltet i stedet.', { feil: true });
  };
  r.onend = () => { vakt.slutt(); vedSlutt(); };
  try { r.start(); vedStart(); } catch (e) { console.error(e); felt.focus(); return null; }
  return { stopp: () => { try { r.stop(); } catch { /* */ } } };
}

// ---------------------------------------------------------------- kundekortet

const boksPerKunde = new Map();

/** Notatboksen for kundekortet. Samme element gjenbrukes når kundekortet tegnes på nytt (en åpen tekst mistes ikke). */
export function notatBoks(kunde) {
  const gammel = boksPerKunde.get(kunde.id);
  if (gammel) { gammel.oppdater(); return gammel; }
  const boks = lagBoks(kunde);
  boksPerKunde.clear();
  boksPerKunde.set(kunde.id, boks);
  return boks;
}
/** Ved utlogging/skifte av firma: ingen notater eller kø blir igjen til neste bruker. */
export function glemNotater() { boksPerKunde.clear(); ventende.length = 0; clearInterval(proverTimer); proverTimer = null; }

function lagBoks(kunde) {
  let server = [];
  let redigerer = null; // notatet som rettes (rad fra serveren) eller null = nytt
  let lytting = null;
  let laster = false;
  const liste = el('div', { klasse: 'notatliste', id: 'notat-liste' });
  const status = el('p', { klasse: 'muted', role: 'status', id: 'notat-status', hidden: true });
  const feilTekst = el('p', { klasse: 'feiltekst', role: 'alert', id: 'notat-feil', hidden: true });
  const felt = el('textarea', { id: 'notat-tekst', rows: 4, maxlength: MAKS_TEKST, 'aria-label': 'Notat', placeholder: 'Snakk, eller skriv her' });
  const mik = el('button', { type: 'button', klasse: 'knapp gul mik', id: 'snakk-notat' }, ikon('mikrofon'), el('span', { tekst: 'Snakk inn notat' }));
  const lagre = el('button', { type: 'button', klasse: 'knapp gul', id: 'notat-lagre', tekst: 'Lagre' });
  const avbryt = el('button', { type: 'button', klasse: 'knapp lys', id: 'notat-avbryt', tekst: 'Avbryt' });
  const igjen = el('button', { type: 'button', klasse: 'knapp lys', id: 'notat-igjen' }, ikon('mikrofon'), el('span', { tekst: 'Snakk mer' }));
  const panel = el('div', { klasse: 'notatpanel', id: 'notat-panel', hidden: true, 'data-vakt': true, 'data-vakt-navn': 'Notat' },
    el('p', { klasse: 'sjekktale', id: 'notat-sjekk', tekst: 'Sjekk at dette stemmer' }), felt, feilTekst,
    el('div', { klasse: 'handlinger' }, lagre, igjen, avbryt));
  const boks = el('section', { klasse: 'notatboks', id: 'kunde-notater' }, el('h2', { tekst: 'Notater' }), mik, panel, status, liste);

  panel.vaktUlagret = () => !panel.hidden && felt.value.trim() !== ''; // skrevet eller snakket inn, ikke lagret (jobb 1405)
  const settMik = (pa) => { mik.classList.toggle('lytter', pa); igjen.classList.toggle('lytter', pa); mik.querySelector('span').textContent = pa ? 'Ferdig – trykk her' : 'Snakk inn notat'; };
  const stoppLytting = () => { lytting?.stopp(); lytting = null; settMik(false); };
  const start = () => {
    if (lytting) { stoppLytting(); return; }
    lytting = lyttInn(felt, { vedStart: () => settMik(true), vedSlutt: () => { lytting = null; settMik(false); } });
  };
  const apne = (rad) => {
    redigerer = rad; felt.value = rad?.tekst ?? ''; feilTekst.hidden = true;
    panel.hidden = false;
    boks.querySelector('#notat-sjekk').hidden = !!rad;
    lagre.disabled = false;
  };
  const lukk = () => { stoppLytting(); redigerer = null; felt.value = ''; panel.hidden = true; feilTekst.hidden = true; };
  mik.addEventListener('click', () => {
    if (!panel.hidden && !lytting) { start(); return; } // panelet er åpent: «Snakk inn» igjen = legg til
    if (!panel.hidden) { stoppLytting(); return; }
    apne(null); start();
  });
  igjen.addEventListener('click', start);
  avbryt.addEventListener('click', lukk);
  const visFeil = (t) => { feilTekst.textContent = t; feilTekst.hidden = false; };

  lagre.addEventListener('click', async () => {
    stoppLytting();
    const tekst = rensTekst(felt.value);
    const m = sjekkNotat(tekst);
    if (m) { visFeil(m); return; }
    lagre.disabled = true; feilTekst.hidden = true;
    try {
      if (redigerer) {
        await lagreKundenotat({ id: redigerer.id, kunde: kunde.id, tekst, versjon: redigerer.versjon });
        melding('Notatet er rettet.');
      } else {
        const r = await lagreNytt({ kunde: kunde.id, tekst });
        melding(r.venter ? 'Ingen nett. Notatet sendes når nettet er tilbake (ikke lukk siden).' : 'Notatet er lagret.');
        if (r.venter) ventendeId.add(r.id);
      }
      lukk();
      await oppdater();
    } catch (e) {
      if (e instanceof ApiFeil && e.kode === 'PT409') { visFeil('Notatet er endret av en annen. Det nye vises under; rett på nytt.'); await oppdater(); lukk(); return; }
      visFeil(feiltekst(e));
    } finally { lagre.disabled = false; }
  });
  const ventendeId = new Set();

  const tegn = () => {
    const rader = medVentende(server, ventende, kunde.id);
    liste.replaceChildren(...(rader.length ? rader.map(rad) : [el('p', { klasse: 'muted', id: 'notat-tom', tekst: laster ? 'Henter …' : 'Ingen notater ennå.' })]));
    const n = ventende.filter((v) => v.kunde === kunde.id && !v.avvist).length;
    status.hidden = !n;
    if (n) status.textContent = `${n} notat venter på nett og sendes når nettet er tilbake.`;
  };
  const rad = (n) => el('article', { klasse: 'notat', 'data-notat': n.id, ...(n.venter ? { 'data-venter': '1' } : {}) },
    el('div', { klasse: 'notathode' },
      el('b', { tekst: n.navn || 'Ukjent' }),
      el('span', { klasse: 'muted', tekst: notatTid(n.opprettet) }),
      n.venter ? el('span', { klasse: 'chip', tekst: n.avvist ? 'ikke sendt' : 'venter på nett' }) : ''),
    el('p', { klasse: 'notattekst', tekst: n.tekst }),
    n.venter && n.avvist ? el('p', { klasse: 'feiltekst', tekst: `Kunne ikke sendes: ${n.avvist}` }) : '',
    n.venter && n.avvist ? el('div', { klasse: 'notathandling' }, el('button', { type: 'button', klasse: 'knapp lys liten', 'data-forkast': n.id, tekst: 'Forkast', onclick: () => forkastVentende(n.id) })) : '',
    n.kan_endre && !n.venter ? el('div', { klasse: 'notathandling' },
      el('button', { type: 'button', klasse: 'knapp lys liten', 'data-rett': n.id, tekst: 'Rett', onclick: () => { apne(n); felt.focus(); } }),
      el('button', {
        type: 'button', klasse: 'knapp lys liten', 'data-slett': n.id, tekst: 'Slett',
        onclick: async () => {
          if (!await bekreft('Slette notatet?', n.tekst.length > 80 ? `${n.tekst.slice(0, 80)} …` : n.tekst, 'Slett', 'Avbryt', { fare: true })) return;
          try { await slettKundenotat(n.id); if (redigerer?.id === n.id) lukk(); melding('Notatet er slettet.'); await oppdater(); } catch (e) { melding(feiltekst(e), { feil: true }); }
        },
      })) : '');

  async function oppdater() {
    laster = true; if (!server.length) tegn();
    try { server = await hentKundenotater(kunde.id); } catch (e) { if (!erNettfeil(e)) melding(feiltekst(e), { feil: true }); }
    laster = false;
    tegn();
  }
  boks.oppdater = oppdater;
  vedKoSendt(() => { if (boks.isConnected) oppdater().catch(() => {}); });
  oppdater().catch(() => {});
  return boks;
}

// ---------------------------------------------------------------- kundekortet som PDF

export async function lastNedKundekort(kunde) {
  try {
    const fersk = (await hentKunde(kunde.id)) ?? kunde; // feil (nett) vises: aldri et kundekort uten notatene
    const notater = await hentKundenotater(kunde.id);
    const data = kundekortData(fersk, notater, S.firma.firma_navn);
    const navn = `kundekort-${(fersk.navn || 'kunde').toLowerCase().replace(/[^a-z0-9æøå]+/g, '-').replace(/^-|-$/g, '')}-${data.dato.slice(0, 10)}.pdf`;
    lastNedFil(kundekortPdf(data, pdfUtseende()), navn);
  } catch (e) { melding(feiltekst(e), { feil: true }); }
}
