// Kundenotater (jobb 1285): «Snakk inn notat» på kundekortet og i bil-modus. Trykk → snakk → teksten vises → Lagre (eller Avbryt).
// Samme talebit som tilbud (SpeechRecognition + talestopp.js: stopper selv etter stillhet). Uten talegjenkjenning brukes
// tastaturets diktering i feltet. Nyeste øverst, hvem og når. Den som skrev det og lederen kan rette og slette.
// Uten nett: notatet ligger i minnet (aldri i localStorage/IndexedDB: ingen kundedata på enheten) og sendes på nytt med samme
// id når nettet er tilbake, så lenge siden er åpen. Appen (Swift) har en fil-kø som overlever at appen lukkes.
import { el, vis as melding, feiltekst, bekreft, ikon, lastNedFil } from './ui.js';
import { meldPa, lagret as vaktLagret } from './ulagret.js';
import { S, hentKundenotater, lagreKundenotat, slettKundenotat, hentKunde } from './data.js';
import { ApiFeil } from './api.js';
import { stillhetsvakt } from './talestopp.js';
import { venterPaInnlogging } from './oktlogikk.js';
import { rensTekst, sjekkNotat, medVentende, erNettfeil, notatHode, kundekortData, MAKS_TEKST } from './notatlogikk.js';
import { kundekortPdf } from './pdf.js';
import { pdfUtseende } from './tema.js';

const SR = globalThis.SpeechRecognition ?? globalThis.webkitSpeechRecognition ?? null;

// ---------------------------------------------------------------- lagring med kø (bare i minnet)

/** { id, kunde, tekst, tid, navn, firma, avtale, avtaleType } som ikke er sendt ennå. */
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
      try { await lagreKundenotat({ id: v.id, kunde: v.kunde, tekst: v.tekst, tid: v.tid, avtale: v.avtale }); } catch (e) {
        if (erNettfeil(e) || venterPaInnlogging(e)) return; // 401: venter på ny innlogging (samme bruker)
        v.avvist = feiltekst(e); // serveren sa nei: notatet blir stående i lista med grunn og «Forkast», ikke borte
        continue;
      }
      const i = ventende.indexOf(v);
      if (i >= 0) ventende.splice(i, 1);
    }
  } finally { tomKoPagar = false; }
  varsle();
}
const varsle = () => { for (const f of [...lyttere]) f(); };
/** Forkaster et notat som serveren avviste. */
export function forkastVentende(id) {
  const i = ventende.findIndex((v) => v.id === id);
  if (i >= 0) ventende.splice(i, 1);
  varsle();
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

/**
 * Lagrer et nytt notat. Gir { venter: true } når nettet er borte (sendes av seg selv senere), ellers { rad }. Andre feil kastes.
 * avtale/avtaleType: notatet er skrevet på jobben (Min dag, avtalen, bil-modus) – kundekortet viser «Fra <navn> … <type>».
 */
export async function lagreNytt({ kunde, tekst, id = crypto.randomUUID(), avtale = null, avtaleType = null }) {
  const t = rensTekst(tekst);
  const m = sjekkNotat(t);
  if (m) throw new Error(m);
  const tid = new Date().toISOString();
  try {
    const rad = await lagreKundenotat({ id, kunde, tekst: t, tid, avtale });
    varsle(); // andre notatbokser for samme kunde (jobbkortet og avtalen) henter på nytt
    return { rad };
  } catch (e) {
    if (!erNettfeil(e) && !venterPaInnlogging(e)) throw e;
    if (!ventende.some((v) => v.id === id)) ventende.push({ id, kunde, tekst: t, tid, navn: S.firma?.navn ?? '', firma: S.firma?.firma_id, avtale, avtaleType });
    startProving();
    varsle();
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
const boksPerJobb = new Map();
/**
 * Notat på jobben (jobb 1406): samme boks, knyttet til avtalen. Brukes på jobbkortet i Min dag (gjenbrukes når kortene tegnes på
 * nytt, så det som er skrevet står) og i avtalen (ny = egen boks i dialogen). Lister alle notatene på kunden (montøren ser dem når
 * han har jobben), lagrer med avtale_id, og venter i køen uten nett som kundenotatene.
 */
export function jobbNotatBoks(a, typeNavn, { ny = false } = {}) {
  const kunde = { id: a.kunde_id, navn: a.kunde_navn ?? '' };
  const avtale = { id: a.id, type: typeNavn ?? a.type ?? '' };
  if (ny) return lagBoks(kunde, { avtale });
  const gammel = boksPerJobb.get(a.id);
  if (gammel && gammel.kundeId === a.kunde_id) return gammel;
  const boks = lagBoks(kunde, { avtale, utsett: true });
  boksPerJobb.set(a.id, boks);
  return boks;
}
/** Ved utlogging/skifte av firma: ingen notater eller kø blir igjen til neste bruker. */
export function glemNotater() { boksPerKunde.clear(); boksPerJobb.clear(); lyttere.clear(); ventende.length = 0; clearInterval(proverTimer); proverTimer = null; }

/** utsett = hent notatene først når boksen vises (jobbkortene: ikke ett kall per jobb når Min dag tegnes). */
function lagBoks(kunde, { avtale = null, utsett = false } = {}) {
  const medId = !avtale; // kundekortet har faste id-er (e2e); jobbkortene kan være mange på siden
  const id = (x) => (medId ? x : undefined);
  let server = [];
  let redigerer = null; // notatet som rettes (rad fra serveren) eller null = nytt
  let lytting = null;
  let laster = false;
  const liste = el('div', { klasse: 'notatliste', id: id('notat-liste'), 'data-notatliste': '' });
  const status = el('p', { klasse: 'muted', role: 'status', id: id('notat-status'), 'data-notatstatus': '', hidden: true });
  const feilTekst = el('p', { klasse: 'feiltekst', role: 'alert', id: id('notat-feil'), hidden: true });
  const felt = el('textarea', { id: id('notat-tekst'), 'data-notattekst': '', rows: 4, maxlength: MAKS_TEKST, 'aria-label': avtale ? `Notat til ${kunde.navn || 'kunden'}` : 'Notat', placeholder: 'Snakk, eller skriv her' });
  const mik = el('button', { type: 'button', klasse: 'knapp gul mik', id: id('snakk-notat'), 'data-snakk-notat': '' }, ikon('mikrofon'), el('span', { tekst: 'Snakk inn notat' }));
  // Skrive i stedet for å snakke (hansker av, støy, eller ingen talegjenkjenning): åpner feltet med tastaturet.
  const skriv = el('button', { type: 'button', klasse: 'knapp lys', id: id('skriv-notat'), 'data-skriv-notat': '' }, ikon('blyant'), el('span', { tekst: 'Skriv' }));
  const lagre = el('button', { type: 'button', klasse: 'knapp gul', id: id('notat-lagre'), 'data-notat-lagre': '', tekst: 'Lagre' });
  const avbryt = el('button', { type: 'button', klasse: 'knapp lys', id: id('notat-avbryt'), 'data-notat-avbryt': '', tekst: 'Avbryt' });
  const igjen = el('button', { type: 'button', klasse: 'knapp lys', id: id('notat-igjen') }, ikon('mikrofon'), el('span', { tekst: 'Legg til mer' }));
  const sjekkTekst = el('p', { klasse: 'sjekktale', id: id('notat-sjekk'), tekst: 'Sjekk at dette stemmer' });
  // Lagre over feltet (jobb 1406): synlig også med skjermtastaturet oppe, som «Send» i Meld avvik.
  const panel = el('div', { klasse: 'notatpanel', id: id('notat-panel'), hidden: true, 'data-vakt': true, 'data-vakt-navn': 'Notat' },
    sjekkTekst, el('div', { klasse: 'handlinger' }, lagre, igjen, avbryt), felt, feilTekst);
  const boks = el('section', { klasse: `notatboks${avtale ? ' jobbnotat' : ''}`, id: id('kunde-notater'), 'data-notat-jobb': avtale?.id },
    el(avtale ? 'h3' : 'h2', { tekst: 'Notater' }),
    avtale ? el('p', { klasse: 'muted liten', tekst: `Kontoret ser notatet på kunden, merket ${avtale.type || 'jobben'}.` }) : '',
    el('div', { klasse: 'notatstart' }, mik, skriv), panel, status, liste);
  boks.kundeId = kunde.id;

  panel.vaktUlagret = () => !panel.hidden && felt.value.trim() !== ''; // skrevet eller snakket inn, ikke lagret (jobb 1405)
  const settMik = (pa) => { mik.classList.toggle('lytter', pa); igjen.classList.toggle('lytter', pa); mik.querySelector('span').textContent = pa ? 'Ferdig – trykk her' : 'Snakk inn notat'; };
  const stoppLytting = () => { lytting?.stopp(); lytting = null; settMik(false); };
  const start = () => {
    if (lytting) { stoppLytting(); return; }
    lytting = lyttInn(felt, { vedStart: () => settMik(true), vedSlutt: () => { lytting = null; settMik(false); } });
  };
  const apne = (rad, { skrevet = false } = {}) => {
    redigerer = rad; felt.value = rad?.tekst ?? ''; feilTekst.hidden = true;
    panel.hidden = false;
    sjekkTekst.hidden = !!rad || skrevet;
    lagre.disabled = false;
  };
  const lukk = () => { stoppLytting(); redigerer = null; felt.value = ''; panel.hidden = true; feilTekst.hidden = true; vaktLagret(panel); }; // lagret/avbrutt: ikke ulagret lenger (heller ikke for skjemaet rundt, f.eks. avtalen)
  mik.addEventListener('click', () => {
    if (!panel.hidden && !lytting) { start(); return; } // panelet er åpent: «Snakk inn» igjen = legg til
    if (!panel.hidden) { stoppLytting(); return; }
    apne(null); start();
  });
  skriv.addEventListener('click', () => {
    if (panel.hidden) apne(null, { skrevet: true });
    else stoppLytting();
    felt.focus();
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
        const r = await lagreNytt({ kunde: kunde.id, tekst, avtale: avtale?.id ?? null, avtaleType: avtale?.type ?? null });
        melding(r.venter ? 'Ingen nett. Notatet sendes av seg selv når du får nett – ikke lukk appen.' : 'Notatet er lagret.', { ms: r.venter ? 4000 : 6000 });
      }
      lukk();
      await oppdater();
    } catch (e) {
      if (e instanceof ApiFeil && e.kode === 'PT409') { visFeil('Notatet er endret av en annen. Det nye vises under; rett på nytt.'); await oppdater(); lukk(); return; }
      visFeil(feiltekst(e));
    } finally { lagre.disabled = false; }
  });

  const tegn = () => {
    const rader = medVentende(server, ventende, kunde.id);
    liste.replaceChildren(...(rader.length ? rader.map(rad) : (!laster && kunde.notat ? [] : [el('p', { klasse: 'muted', id: id('notat-tom'), 'data-notat-tom': '', tekst: laster ? 'Henter …' : 'Ingen notater ennå.' })])));
    const n = ventende.filter((v) => v.kunde === kunde.id && !v.avvist).length;
    status.hidden = !n;
    if (n) status.textContent = `${n} notat venter på nett og sendes når nettet er tilbake.`;
  };
  const rad = (n) => { const h = notatHode(n); return el('article', { klasse: 'notat', 'data-notat': n.id, ...(n.venter ? { 'data-venter': '1' } : {}) },
    el('div', { klasse: 'notathode' },
      el('b', { tekst: h.navn }),
      el('span', { klasse: 'muted', tekst: h.tid }),
      h.type ? el('span', { klasse: 'chip', 'data-notat-type': '', tekst: h.type }) : '',
      n.venter ? el('span', { klasse: 'chip', tekst: n.avvist ? 'ikke sendt' : 'venter på nett' }) : ''),
    el('p', { klasse: 'notattekst', tekst: n.tekst }),
    // «Venter på nett» skal ikke bare være en liten brikke (jobb 1500): en tydelig linje, så ingen tror notatet er lagret.
    n.venter && !n.avvist ? el('p', { klasse: 'sjekktale venterlinje', role: 'status', tekst: 'Ikke lagret ennå – venter på nett og sendes av seg selv. Ikke lukk siden.' }) : '',
    n.venter && n.avvist ? el('p', { klasse: 'feiltekst', tekst: `Kunne ikke sendes: ${n.avvist}` }) : '',
    n.venter && n.avvist ? el('div', { klasse: 'notathandling' }, el('button', { type: 'button', klasse: 'knapp lys liten', 'data-forkast': n.id, tekst: 'Forkast', onclick: () => forkastVentende(n.id) })) : '',
    n.kan_endre && !n.venter ? el('div', { klasse: 'notathandling' },
      el('button', { type: 'button', klasse: 'knapp lys liten', 'data-rett': n.id, tekst: 'Rett', onclick: () => { apne(n); felt.focus(); } }),
      el('button', {
        type: 'button', klasse: 'knapp lys liten slett-knapp', 'data-slett': n.id, tekst: 'Slett',
        onclick: async () => {
          if (!await bekreft('Slette notatet?', n.tekst.length > 80 ? `${n.tekst.slice(0, 80)} …` : n.tekst, 'Slett', 'Avbryt', { fare: true })) return;
          try { await slettKundenotat(n.id); if (redigerer?.id === n.id) lukk(); melding('Notatet er slettet.'); await oppdater(); } catch (e) { melding(feiltekst(e), { feil: true }); }
        },
      })) : ''); };

  async function oppdater() {
    laster = true; if (!server.length) tegn();
    try { server = await hentKundenotater(kunde.id); } catch (e) { if (!erNettfeil(e)) melding(feiltekst(e), { feil: true }); }
    laster = false;
    tegn();
  }
  boks.oppdater = oppdater;
  let hentet = false;
  /** Jobbkortet: hent notatene første gang boksen vises. */
  boks.vis = () => { if (!hentet) { hentet = true; oppdater().catch(() => {}); } else tegn(); };
  // Lytteren tas bort når boksen ikke lenger finnes (avtalen lukket, ny tegning); jobbkortenes bokser gjenbrukes og blir stående.
  const av = vedKoSendt(() => {
    if (boks.isConnected) { if (hentet) oppdater().catch(() => {}); return; }
    if (!utsett && boksPerKunde.get(kunde.id) !== boks) av();
  });
  if (!utsett) boks.vis();
  else tegn();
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
