// «Vis koder» på kundekortet (jobb 1171, Kristians ja 7.12 til forslaget i jobb 1166).
// Bare installatøren. Kodene hentes først når knappen trykkes (RPC vis_adgangskoder_kunde, migrering 52), og serveren logger
// hver kode som «vist» i samme kall. De ligger bare i denne modulens minne og i kortet, og skjules etter 60 sekunder, når du går
// til en annen side/kunde, når fanen skjules og ved utlogging. Aldri i lager (data.js), PDF, Tripletex eller nettleserens lager.
// All tekst med textContent (el()).
import { rpc } from './api.js';
import { lager, harNivaa } from './data.js';
import { el, gjor, MND_LANG } from './ui.js';

export const SKJUL_MS = 60_000;
export const TYPE_NAVN = { nokkelsafe: 'Nøkkelsafe', portkode: 'Portkode', dorkode: 'Dørkode', alarmkode: 'Alarmkode', annet: 'Annen kode' };

let vist = null;          // { kundeId, koder, til } – bare mens kodene vises
let skjulTimer = null;
let tellTimer = null;
let utilgjengelig = false; // serveren mangler migrering 52 (f.eks. produksjonen før Kristians ja): knappen vises ikke
let henter = false;
let gen = 0;               // økes når kodene glemmes: et svar som kommer etter utlogging/bytte av side, forkastes

/** Bare installatøren med Full på adgangskoder (serveren sjekker det samme). */
export const kanViseKoder = () => !utilgjengelig && lager.erInstallator && harNivaa('adgangskoder', 'full');

/** Glemmer kodene og fjerner dem fra skjermen. */
export function glemKoder() {
  gen++;
  vist = null;
  clearTimeout(skjulTimer); clearInterval(tellTimer);
  skjulTimer = null; tellTimer = null;
  for (const n of document.querySelectorAll('[data-test="koder-boks"]')) n.replaceWith(knappEl(n.dataset.kodeKunde));
}

/** Ny innlogging/bedrift: start på nytt (også sjekken av om serveren har funksjonen). */
export function tomKoder() { glemKoder(); utilgjengelig = false; }

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => { if (document.hidden && vist) glemKoder(); });
  // Ut av siden / tilbake fra nettleserens hurtigbuffer: aldri koder igjen.
  window.addEventListener('pagehide', () => glemKoder());
  window.addEventListener('pageshow', (e) => { if (e.persisted) glemKoder(); });
}

const sekIgjen = () => Math.max(0, Math.ceil(((vist?.til ?? 0) - Date.now()) / 1000));

function knappEl(kundeId) {
  if (!kanViseKoder()) return el('span', { hidden: true });
  return el('button', {
    type: 'button', klasse: 'knapp', 'data-test': 'vis-koder', 'data-kode-kunde': kundeId, tekst: 'Vis koder',
    title: 'Viser nøkkelsafe, portkode o.l. i 60 sekunder. Hver visning logges.',
    onclick: (e) => hent(kundeId, e.currentTarget),
  });
}

async function hent(kundeId, knapp) {
  if (henter) return;
  henter = true;
  const min = gen;
  knapp.disabled = true;
  try {
    await gjor(async () => {
      let svar;
      try {
        svar = await rpc('vis_adgangskoder_kunde', { p_kunde: kundeId });
      } catch (e) {
        if (e.kode === 'PGRST202') { // funksjonen finnes ikke på serveren (migrering 52 mangler)
          utilgjengelig = true;
          if (knapp.isConnected) knapp.replaceWith(el('span', { hidden: true }));
          throw new Error('Serveren kan ikke vise koder ennå. Se kodene i appen.');
        }
        if (e.kode === 'P0002') throw new Error('Fant ikke kunden. Den kan være slettet.');
        throw e;
      }
      // Logget ut, byttet side/kunde eller skjult fanen mens vi ventet: forkast svaret (ingenting huskes).
      const her = knapp.isConnected ? knapp : document.querySelector(`#kundekort:not([hidden]) [data-test="vis-koder"][data-kode-kunde="${kundeId}"]`);
      if (gen !== min || !her || document.hidden) return;
      glemKoder();
      vist = { kundeId, koder: Array.isArray(svar?.koder) ? svar.koder : [], til: Date.now() + SKJUL_MS };
      skjulTimer = setTimeout(glemKoder, SKJUL_MS);
      tellTimer = setInterval(() => {
        if (!vist || Date.now() >= vist.til) { glemKoder(); return; } // klokka (dvale) – ikke bare tidtakeren
        for (const n of document.querySelectorAll('[data-test="koder-igjen"]')) n.textContent = igjenTekst();
      }, 1000);
      her.replaceWith(boksEl(kundeId));
    });
  } finally {
    henter = false;
    if (knapp.isConnected) knapp.disabled = false;
  }
}

const igjenTekst = () => `Skjules om ${sekIgjen()} s`;

function utloperTekst(k) {
  if (k.fast) return 'Fast kode';
  const d = k.utloper ? new Date(k.utloper) : null;
  return d && !Number.isNaN(d.getTime()) ? `Koden gjelder til ${d.getDate()}. ${MND_LANG[d.getMonth()]} ${d.getFullYear()}` : '';
}

function boksEl(kundeId) {
  const koder = vist?.koder ?? [];
  return el('div', { klasse: 'koder-boks', 'data-test': 'koder-boks', 'data-kode-kunde': kundeId, role: 'region', 'aria-label': 'Adgangskoder' },
    el('div', { klasse: 'koder-topp' },
      el('strong', { tekst: 'Adgangskoder' }),
      el('span', { klasse: 'liten', 'data-test': 'koder-igjen', 'aria-live': 'off', tekst: igjenTekst() }),
      el('span', { klasse: 'fyll' }),
      el('button', { type: 'button', klasse: 'knapp', 'data-test': 'skjul-koder', tekst: 'Skjul nå', onclick: glemKoder })),
    koder.length
      ? el('ul', { klasse: 'koder-liste' }, ...koder.map((k) => el('li', { 'data-test': 'kode' },
        el('span', { klasse: 'kode-type', tekst: TYPE_NAVN[k.type] ?? 'Kode' }),
        el('span', { klasse: 'kode-verdi', tekst: String(k.kode ?? '') }),
        k.hvor ? el('span', { klasse: 'kode-hvor', tekst: String(k.hvor) }) : null,
        el('span', { klasse: 'liten', tekst: utloperTekst(k) }))))
      : el('p', { klasse: 'liten', 'data-test': 'ingen-koder', tekst: 'Ingen gyldige koder på denne kunden. Koder legges inn i appen.' }),
    el('p', { klasse: 'liten', tekst: 'Visningen er logget. Kodene skjules etter 60 sekunder.' }));
}

/** Til kundekortet: knappen, eller kodene hvis de vises for denne kunden nå. Bytter kunde → glemmes. */
export function koderEl(kundeId) {
  if (vist && (vist.kundeId !== kundeId || Date.now() >= vist.til)) glemKoder();
  if (vist && kanViseKoder()) return boksEl(kundeId);
  if (vist) glemKoder();
  return knappEl(kundeId);
}
