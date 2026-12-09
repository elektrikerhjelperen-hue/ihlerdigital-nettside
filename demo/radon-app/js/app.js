// Appen: innlogging, firma, meny og visningene. Ren JavaScript, ingen rammeverk.
import { SERVER } from './config.js';
import { FIRMA } from './firma.js';
import { hentOkt, sendKode, bekreftKode, loggUtServer, vedUtlogget, ApiFeil, rpcUtenInnlogging } from './api.js';
import { brukTema, merke } from './tema.js';
import { regnskapDialog, visTilbakemelding } from './regnskap.js';
import { claudeDialog, visForesporsel, claudePa, antallVenter, vedEndring as claudeVedEndring } from './claude.js';
import { S, hentRegnskap, hentOppsett, hentMedlemmer, lagFirma, kanSe, kanSkrive, kanTilbud, erLeder, erMontor, visningsnavn, medlem } from './data.js';
import { $, el, ikon, vis, feiltekst, gjor, bekreft } from './ui.js';
import * as kalender from './kalender.js';
import * as kunder from './kunder.js';
import * as mindag from './mindag.js';
import * as ansatte from './ansatte.js';
import * as tilbud from './tilbud.js';
import * as bil from './bil.js';
import * as maler from './maler.js';
import * as oversikt from './oversikt.js';
import * as avvik from './avvik.js';
import { glemBilder } from './bilder.js';
import { glemMaler } from './data.js';
import { glemUtboks } from './utboks.js';
import { glemSjekklister } from './sjekkliste.js';
import { glemBildeko, antallUsendte, antallAvvist, settEier } from './bildeko.js';

// Alle har «Min dag» og «Kalender» (kalenderen viser seg selv + dem admin har gitt innsyn i).
const VISNINGER = {
  mindag: { navn: 'Min dag', ikon: 'mindag', modul: mindag, synlig: () => kanSe('kalender') },
  kalender: { navn: 'Kalender', ikon: 'kalender', modul: kalender, synlig: () => kanSe('kalender') },
  tilbud: { navn: 'Tilbud', ikon: 'tilbud', modul: tilbud, synlig: () => kanTilbud() },
  kunder: { navn: 'Kunder', ikon: 'kunder', modul: kunder, synlig: () => kanSe('kunder') },
  ansatte: { navn: 'Ansatte', ikon: 'ansatte', modul: ansatte, synlig: () => kanSkrive('ansatte') },
  oversikt: { navn: 'Oversikt', ikon: 'oversikt', modul: oversikt, synlig: () => kanSe('oversikt') },
  // Avvik: admin ser alle (fra Oversikt), andre sine egne (fra «Meld avvik»). Ingen egen fane.
  avvik: { navn: 'Avvik', ikon: 'avvik', modul: avvik, synlig: () => kanSe('avvik'), skjult: true },
  // Bil-modus: ikke i menyen; slås på i Min dag eller menyen oppe til høyre, og huskes på enheten.
  bil: { navn: 'Bil-modus', ikon: 'bil', modul: bil, synlig: () => true, skjult: true },
  // Sjekklister (admin): i menyen oppe til høyre.
  maler: { navn: 'Sjekklister', ikon: 'sjekk', modul: maler, synlig: () => erLeder() && kanSe('sjekkliste'), skjult: true },
};
let aktiv = null;
let pollTimer = null;
let oppsettTimer = null;

// ---------------------------------------------------------------- tema

function settTema(t) {
  const mork = t === 'mork' || (t !== 'lys' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.tema = mork ? 'mork' : 'lys';
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', '#111111');
}
function byttTema() {
  const ny = document.documentElement.dataset.tema === 'mork' ? 'lys' : 'mork';
  try { localStorage.setItem('ri-tema', ny); } catch { /* */ }
  settTema(ny);
}

// ---------------------------------------------------------------- innlogging

let innEpost = '';
let standardtema; // <rpc>utseende (før innlogging): hentes én gang
async function visStandardtema() {
  if (standardtema === undefined) {
    try { standardtema = await rpcUtenInnlogging('utseende'); } catch { standardtema = undefined; }
  }
  if ($('innlogging').hidden) return; // logget inn i mellomtiden: firmaets tema gjelder
  const navn = brukTema(standardtema);
  $('merke-inn').replaceChildren(...merke(standardtema));
  document.title = navn ?? FIRMA.navn;
}
function visInnlogging(melding = '') {
  stoppTimere();
  for (const id of ['topp', 'hoved', 'bunnmeny']) $(id).hidden = true;
  $('innlogging').hidden = false;
  $('testmerke').hidden = !SERVER.test;
  visStandardtema();
  $('ut-melding').hidden = !melding;
  $('ut-melding').textContent = melding;
  $('skjema-epost').hidden = false;
  $('skjema-kode').hidden = true;
  $('inn-feil').hidden = true;
  $('epost').focus();
}

function innFeil(e) {
  $('inn-feil').textContent = e instanceof ApiFeil && e.status === 429 ? 'For mange forsøk. Vent litt og prøv igjen.' : feiltekst(e);
  $('inn-feil').hidden = false;
}

function kobleInnlogging() {
  $('skjema-epost').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const knapp = ev.submitter;
    knapp.disabled = true;
    $('inn-feil').hidden = true;
    try {
      innEpost = $('epost').value.trim().toLowerCase();
      await sendKode(innEpost);
      $('skjema-epost').hidden = true;
      $('skjema-kode').hidden = false;
      $('kode').value = '';
      $('kode').focus();
    } catch (e) { innFeil(e); } finally { knapp.disabled = false; }
  });
  $('skjema-kode').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const knapp = ev.submitter;
    knapp.disabled = true;
    $('inn-feil').hidden = true;
    try {
      await bekreftKode(innEpost, $('kode').value);
      await start();
    } catch (e) {
      innFeil(e instanceof ApiFeil && (e.status === 400 || e.status === 403) ? new Error('Feil eller utløpt kode.') : e);
    } finally { knapp.disabled = false; }
  });
  $('ny-epost').addEventListener('click', () => visInnlogging());
}

/** Bilder som ikke er sendt (jobb 1335): spør før de forkastes. Gir true = gå videre. */
async function slippUsendte(hva) {
  const n = antallUsendte();
  if (!n) return true;
  const avvist = antallAvvist();
  const naa = hva === 'Logge ut' ? 'Logger du ut nå' : 'Bytter du firma nå';
  const forklaring = avvist === n ? `Serveren tok ikke imot bildene. Blir du på siden, kan du prøve igjen. ${naa}, går de tapt.`
    : `Blir du på siden, sendes bildene når du får nett. ${naa}, går de tapt.`;
  return bekreft(`${n === 1 ? '1 bilde er' : `${n} bilder er`} ikke sendt. ${hva} likevel?`, forklaring, hva, 'Avbryt', { fare: true });
}
/** Logg ut-knappene: spør først hvis noe ikke er sendt. */
async function loggUtKnapp() { if (await slippUsendte('Logge ut')) await loggUt('', { valgt: true }); }

/** valgt = brukeren trykket Logg ut (og har svart på spørsmålet om bilder). Ellers (12 timer, 401): bildene som ikke er sendt,
 * blir liggende i minnet og sendes når samme bruker logger inn igjen (bildeko.settEier). */
async function loggUt(melding = '', { valgt = false } = {}) {
  await loggUtServer();
  const igjen = valgt ? 0 : antallUsendte();
  if (igjen) melding = `${melding ? `${melding} ` : ''}${igjen === 1 ? '1 bilde er' : `${igjen} bilder er`} ikke sendt – logg inn igjen, så sendes ${igjen === 1 ? 'det' : 'de'}. Ikke lukk siden.`;
  S.firma = null; S.oppsett = null; S.medlemmer = [];
  aktiv = null;
  document.body.classList.remove('bilmodus');
  bil.settPa(false); // neste som logger inn på samme telefon starter i vanlig visning
  glemBilder(); glemMaler(); glemUtboks(); glemSjekklister(); if (valgt || !igjen) glemBildeko();
  for (const v of Object.values(VISNINGER)) v.modul.nullstill?.();
  visInnlogging(melding);
}

// ---------------------------------------------------------------- meny

function byggMeny() {
  const synlige = Object.entries(VISNINGER).filter(([, v]) => !v.skjult && v.synlig());
  const knapp = (navn, v) => el('button', { type: 'button', 'data-vis': navn, onclick: () => { location.hash = navn; } }, ikon(v.ikon), el('span', { tekst: v.navn }));
  $('faner').replaceChildren(...synlige.map(([n, v]) => knapp(n, v)));
  $('bunnmeny').replaceChildren(...synlige.map(([n, v]) => knapp(n, v)));
  $('bunnmeny').hidden = synlige.length < 2;
  // Firmaets tema (farger, knapper, logo) fra firmaoppsettet; byttes når man bytter firma.
  const navn = brukTema(S.firma.tema);
  $('merke-topp').replaceChildren(...merke(S.firma.tema, { bakgrunn: 'mork', under: S.firma.firma_navn, underId: 'firmanavn' }));
  document.title = navn ?? FIRMA.navn;
  const meg = medlem(S.firma.medlem_id);
  $('meny-hvem').textContent = `${visningsnavn(meg ?? { navn: S.firma.navn, epost: S.oppsett.epost })} · ${S.oppsett.epost}`;
  const liste = S.oppsett.medlemskap;
  $('meny-maler').hidden = !VISNINGER.maler.synlig();
  $('meny-avvik').hidden = !kanSe('avvik');
  const bk = document.getElementById('bil-knapp');
  if (bk) bk.hidden = !VISNINGER.mindag.synlig();
  const mr = document.getElementById('meny-regnskap'); // Tripletex: bare når delen er på (G4)
  if (mr) mr.hidden = !S.regnskap?.pa;
  oppdaterClaudeMeny();
  $('meny-firma').hidden = liste.length < 2;
  $('meny-firma').replaceChildren(...liste.map((m) => el('option', { value: m.firma_id, tekst: m.firma_navn, selected: m.firma_id === S.firma.firma_id })));
}

/** «Claude (n)» i menyen: bare når delen er på for rollen; n = utkast som venter (jobb 1277). */
async function oppdaterClaudeMeny() {
  const mc = document.getElementById('meny-claude');
  if (!mc) return;
  mc.hidden = !claudePa();
  if (mc.hidden) return;
  const n = await antallVenter();
  mc.textContent = n ? `Claude (${n} utkast)` : 'Claude';
}

function lukkMeny() { $('meny').hidden = true; $('meny-knapp').setAttribute('aria-expanded', 'false'); }

function kobleMeny() {
  $('meny-knapp').append(ikon('meny'));
  $('meny-knapp').addEventListener('click', (e) => {
    e.stopPropagation();
    $('meny').hidden = !$('meny').hidden;
    $('meny-knapp').setAttribute('aria-expanded', String(!$('meny').hidden));
  });
  document.addEventListener('click', (e) => { if (!$('meny').contains(e.target)) lukkMeny(); });
  $('logg-ut').addEventListener('click', () => { lukkMeny(); loggUtKnapp(); });
  $('meny-bil').addEventListener('click', () => { lukkMeny(); bilModus(true); });
  const bk = document.getElementById('bil-knapp'); // fast Bil-knapp i toppen (mobil, de som har Min dag)
  if (bk) { bk.append(ikon('bil'), el('span', { tekst: 'Bil' })); bk.addEventListener('click', () => bilModus(true)); }
  $('meny-maler').addEventListener('click', () => { lukkMeny(); location.hash = 'maler'; });
  document.getElementById('meny-regnskap')?.addEventListener('click', () => { lukkMeny(); gjor(regnskapDialog); });
  document.getElementById('meny-claude')?.addEventListener('click', () => { lukkMeny(); gjor(claudeDialog); });
  document.getElementById('dialog-claude')?.addEventListener('close', () => { oppdaterClaudeMeny(); });
  claudeVedEndring(async () => { aktiv && await VISNINGER[aktiv].modul.oppfrisk?.(); });
  $('meny-avvik').addEventListener('click', () => { lukkMeny(); gjor(async () => { if (await avvik.meldAvvikDialog() && aktiv === 'avvik') await oppfrisk(); }); });
  for (const b of document.querySelectorAll('[data-tema-knapp]')) b.addEventListener('click', () => { byttTema(); lukkMeny(); });
  $('meny-firma').addEventListener('change', async (e) => {
    lukkMeny();
    if (!await slippUsendte('Bytte firma')) { e.target.value = S.firma.firma_id; return; } // bildene hører til dette firmaet
    S.firma = S.oppsett.medlemskap.find((m) => m.firma_id === e.target.value) ?? S.firma;
    for (const v of Object.values(VISNINGER)) v.modul.nullstill?.();
    glemBilder(); glemMaler(); glemUtboks(); glemSjekklister(); glemBildeko();
    await gjor(async () => { await hentMedlemmer(); await hentRegnskap(); byggMeny(); aktiv = null; await visRute(); });
  });
}

// ---------------------------------------------------------------- visninger og ruter

function standardVisning({ medBil = true } = {}) {
  if (medBil && bil.erPa()) return 'bil';
  if (kanSe('kalender')) return erMontor() ? 'mindag' : 'kalender';
  // Firmaet uten kalender: første del i menyen rollen får se.
  return Object.entries(VISNINGER).find(([, v]) => !v.skjult && v.synlig())?.[0] ?? null;
}

/** Bil-modus på (huskes) / av (tilbake til vanlig visning). */
export function bilModus(pa) {
  bil.settPa(pa);
  location.hash = pa ? 'bil' : standardVisning({ medBil: false });
}

async function visRute() {
  if (!S.firma) return;
  const [navn, ...rest] = location.hash.replace(/^#/, '').split('/');
  let valgt = VISNINGER[navn]?.synlig() ? navn : standardVisning();
  if (!valgt) { visSeksjon('ingen'); visIngenTilgang(); return; }
  if (valgt !== navn) { history.replaceState(null, '', `#${valgt}`); }
  const ny = valgt !== aktiv;
  aktiv = valgt;
  visSeksjon(valgt);
  document.body.classList.toggle('bilmodus', valgt === 'bil');
  for (const b of document.querySelectorAll('[data-vis]')) b.classList.toggle('aktiv', b.dataset.vis === valgt);
  await gjor(() => VISNINGER[valgt].modul.vis($(`vis-${valgt}`), { param: valgt === navn ? rest : [], ny }));
}

function visSeksjon(navn) {
  for (const s of document.querySelectorAll('.visning')) s.classList.toggle('aktiv', s.id === `vis-${navn}`);
}

function visIngenTilgang() {
  $('vis-ingen').replaceChildren(el('div', { klasse: 'kort midtboks' },
    el('h1', { tekst: 'Ingen tilgang' }),
    el('p', { klasse: 'muted', tekst: `Innlogget som ${S.oppsett?.epost ?? ''}.` }),
    el('button', { type: 'button', klasse: 'knapp lys', tekst: 'Logg ut', onclick: () => loggUtKnapp() })));
}

function visFirmaskjema() {
  const sek = $('vis-firma');
  const feil = el('p', { klasse: 'feiltekst', hidden: true });
  const skjema = el('form', {
    klasse: 'kort midtboks',
    onsubmit: async (ev) => {
      ev.preventDefault();
      const knapp = ev.submitter; knapp.disabled = true; feil.hidden = true;
      try {
        await lagFirma(skjema.querySelector('#firma-navn').value.trim(), skjema.querySelector('#mitt-navn').value.trim());
        await start();
        location.hash = 'ansatte';
      } catch (e) { feil.textContent = feiltekst(e); feil.hidden = false; } finally { knapp.disabled = false; }
    },
  },
  el('h1', { tekst: 'Nytt firma' }),
  el('label', { for: 'firma-navn', tekst: 'Firmanavn' }), el('input', { id: 'firma-navn', required: true, maxlength: 120, autocomplete: 'organization' }),
  el('label', { for: 'mitt-navn', tekst: 'Ditt navn' }), el('input', { id: 'mitt-navn', required: true, maxlength: 80, autocomplete: 'name' }),
  feil,
  el('button', { type: 'submit', klasse: 'knapp gul stor-knapp', tekst: 'Lag firma' }),
  el('button', { type: 'button', klasse: 'lenke', tekst: 'Logg ut', onclick: () => loggUtKnapp() }));
  sek.replaceChildren(skjema);
  visSeksjon('firma');
  skjema.querySelector('#firma-navn').focus();
}

// ---------------------------------------------------------------- oppfrisking

function stoppTimere() {
  clearInterval(pollTimer); clearInterval(oppsettTimer);
  pollTimer = null; oppsettTimer = null;
}

/** Ny henting av det som vises (andres endringer) hvert 15. sekund og når appen kommer fram igjen. */
async function oppfrisk() {
  if (!aktiv || document.hidden) return;
  if (document.querySelector('dialog[open]') || document.body.classList.contains('drar-pagar')) return;
  try { await VISNINGER[aktiv].modul.oppfrisk?.(); } catch (e) { if (!(e instanceof ApiFeil && e.status === 0)) console.error(e); }
}

/** Tilgangen sjekkes igjen hvert minutt (fjernet ansatt / endret tilgang slår inn uten ny innlogging). */
async function sjekkTilgang() {
  const for_ = JSON.stringify(S.firma);
  try {
    await hentOppsett();
  } catch (e) { if (!(e instanceof ApiFeil && e.status === 0)) console.error(e); return; }
  if (!S.firma) {
    stoppTimere();
    $('bunnmeny').hidden = true;
    $('faner').replaceChildren();
    aktiv = null;
    visSeksjon('ingen');
    visIngenTilgang();
    return;
  }
  if (JSON.stringify(S.firma) !== for_) { await hentMedlemmer(); await hentRegnskap(); byggMeny(); aktiv = null; await visRute(); }
}

// ---------------------------------------------------------------- start

async function start() {
  $('innlogging').hidden = true;
  $('hoved').hidden = false;
  try {
    await hentOppsett();
  } catch (e) {
    if (e instanceof ApiFeil && e.status === 401) { await loggUt('Logg inn igjen.'); return; }
    $('vis-ingen').replaceChildren(el('div', { klasse: 'kort midtboks' }, el('h1', { tekst: 'Får ikke kontakt' }), el('p', { tekst: feiltekst(e) }),
      el('button', { type: 'button', klasse: 'knapp gul', tekst: 'Prøv igjen', onclick: () => location.reload() })));
    visSeksjon('ingen');
    return;
  }
  $('testmerke-topp').hidden = !SERVER.test;
  settEier(S.oppsett.epost); // bilder fra før en automatisk utlogging: sendes bare hvis det er samme bruker
  if (!S.firma) {
    $('topp').hidden = true; $('bunnmeny').hidden = true;
    if (S.oppsett.nye_firma) visFirmaskjema(); else { visSeksjon('ingen'); visIngenTilgang(); }
    return;
  }
  $('topp').hidden = false;
  await hentMedlemmer();
  await hentRegnskap();
  visTilbakemelding(); // tilbake fra Tripletex-innloggingen (#regnskap=…)
  const claudeSpor = location.hash.startsWith('#claude-tilgang=') ? location.hash : null; // Claude ber om tilgang (jobb 1277): samtykket over startvisningen
  byggMeny();
  aktiv = null;
  await visRute();
  if (claudeSpor) await gjor(() => visForesporsel(claudeSpor));
  stoppTimere();
  pollTimer = setInterval(oppfrisk, 15_000);
  oppsettTimer = setInterval(sjekkTilgang, 60_000);
}

function init() {
  let tema = null;
  try { tema = localStorage.getItem('ri-tema'); } catch { /* */ }
  settTema(tema);
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { let t = null; try { t = localStorage.getItem('ri-tema'); } catch { /* */ } settTema(t); });
  kobleInnlogging();
  kobleMeny();
  bil.vedVanlig(() => bilModus(false));
  mindag.vedBil(() => bilModus(true));
  mindag.vedAvvik((v) => avvik.meldAvvikDialog(v));
  vedUtlogget((grunn) => loggUt(grunn === 'tid' ? 'Du er logget ut etter 12 timer.' : 'Logg inn igjen.'));
  addEventListener('hashchange', () => { if (S.firma) visRute(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && S.firma) oppfrisk(); });
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
  if (hentOkt()) start(); else visInnlogging();
}

window.addEventListener('error', (e) => console.error(e.error ?? e.message));
// Felles feilfanger (jobb 1336): et løfte som feiler uten at noen fanger det (f.eks. en knapp uten nett), gir en melding –
// aldri en knapp som ser død ut. «Avbrutt» (utlogget, lukket) er ikke en feil.
window.addEventListener('unhandledrejection', (e) => {
  const f = e.reason;
  if (f?.avbrutt || f?.name === 'AbortError') return;
  console.error(f);
  // Bare våre egne feil (ApiFeil, nett, Error fra koden) – ikke strenger/undefined fra nettleseren.
  if (f instanceof Error || f?.status != null || f?.kode) vis(feiltekst(f), { feil: true });
});
init();
