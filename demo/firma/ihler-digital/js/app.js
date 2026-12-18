// Appen: innlogging, firma, meny og visningene. Ren JavaScript, ingen rammeverk.
import { SERVER } from './config.js';
import { FIRMA } from './firma.js';
import { rpc, hentOkt, oktInfo, utloptGrunn, sendKode, bekreftKode, erTestEpost, loggUtServer, vedUtlogget, ApiFeil, rpcUtenInnlogging, vedUtdatert, vedInnloggetAnnenFane, brukLagretOkt, forrigeBruker } from './api.js';
import * as oppdatering from './oppdatering.js';
import { BASE_GAMMEL } from './baselogikk.js';
import { skjemaer as ulagredeSkjema } from './ulagret.js';
import { varsel as oktVarsel, sammeBruker, LAAS_MAKS_MS } from './oktlogikk.js';
import { brukTema, merke } from './tema.js';
import { demoRoller, knappTekst, DEMO_KODE, DEMO_FEIL } from './demoinnlogging.js';
import { regnskapDialog, visTilbakemelding } from './regnskap.js';
import { kalenderlenkeDialog, kalenderlenkePa } from './kalenderlenke.js';
import { fravaerListe, fravaerPa } from './fravaer.js';
import { claudeDialog, visForesporsel, claudePa, antallVenter, vedEndring as claudeVedEndring } from './claude.js';
import { S, hentMaler, hentRegnskap, hentOppsett, hentMedlemmer, lagFirma, godtaInvitasjon, kanSe, kanSkrive, kanTilbud, erLeder, erMontor, visningsnavn, medlem, settKonfliktVelger, rolleNavn, loggUtAlleEnheter } from './data.js';
import { $, el, ikon, vis, feiltekst, gjor, bekreft, velgKonflikt } from './ui.js';
import { merkeTekst } from './supportlogikk.js';
import { oppdaterGodtatt, tegnGodtatt, nullstillGodtatt } from './godtatt.js';
import { oppdaterPaaminnelser, tegnPaaminnelser, nullstillPaaminnelser, paaminnelserDialog } from './paaminnelser.js';
import { oppdaterHenvendelser, tegnHenvendelser, nullstillHenvendelser, henvendelserDialog } from './henvendelser.js';
import * as kalender from './kalender.js';
import * as kunder from './kunder.js';
import * as mindag from './mindag.js';
import * as ansatte from './ansatte.js';
import * as tilbud from './tilbud.js';
import * as bil from './bil.js';
import { startTilbake } from './tilbake.js';
import * as demo from './demo.js';
import * as bytt from './byttfirma.js';
import { glemVarer } from './tilbudskjema.js';
import * as maler from './maler.js';
import * as oversikt from './oversikt.js';
import * as forside from './forside.js';
import { forsideForst } from './forsidelogikk.js';
import { nyttTilbud } from './tilbudskjema.js';
import { apneAvtale } from './avtaledialog.js';
import * as avvik from './avvik.js';
import { glemBilder } from './bilder.js';
import { glemMaler } from './data.js';
import { glemUtboks, antallVentende as antallLagringer } from './utboks.js';
import { antallVentende as antallNotater } from './notat.js';
import { glemSjekklister } from './sjekkliste.js';

settKonfliktVelger(velgKonflikt); // to har rettet det samme: spør (jobb 1404)
import { glemBildeko, antallUsendte, antallAvvist, settEier } from './bildeko.js';

// Alle har «Min dag» og «Kalender» (kalenderen viser seg selv + dem admin har gitt innsyn i).
const VISNINGER = {
  // Kontorets forside (jobb 1795): bare når firmaet har slått den på, for dem som planlegger. Da er den «Oversikt», og den gamle
  // oversikten (tall for en periode og eksport) heter «Rapport» og nås fra forsiden og menyen oppe til høyre.
  forside: { navn: 'Oversikt', ikon: 'oversikt', modul: forside, synlig: () => forside.forsidePa() },
  mindag: { navn: 'Min dag', ikon: 'mindag', modul: mindag, synlig: () => kanSe('kalender') },
  kalender: { navn: 'Kalender', ikon: 'kalender', modul: kalender, synlig: () => kanSe('kalender') },
  tilbud: { navn: 'Tilbud', ikon: 'tilbud', modul: tilbud, synlig: () => kanTilbud() },
  kunder: { navn: 'Kunder', ikon: 'kunder', modul: kunder, synlig: () => kanSe('kunder') },
  ansatte: { navn: 'Ansatte', ikon: 'ansatte', modul: ansatte, synlig: () => kanSkrive('ansatte') },
  oversikt: { navn: 'Oversikt', ikon: 'oversikt', modul: oversikt, synlig: () => kanSe('oversikt'), skjult: () => forside.forsidePa() },
  // Avvik: admin ser alle (fra Oversikt), andre sine egne (fra «Meld avvik»). Ingen egen fane.
  avvik: { navn: 'Avvik', ikon: 'avvik', modul: avvik, synlig: () => kanSe('avvik'), skjult: true },
  // Bil-modus: ikke i menyen; slås på i Min dag eller menyen oppe til høyre, og huskes på enheten.
  bil: { navn: 'Bil-modus', ikon: 'bil', modul: bil, synlig: () => true, skjult: true },
  // Sjekklister (admin): i menyen oppe til høyre.
  maler: { navn: 'Sjekklister', ikon: 'sjekk', modul: maler, synlig: () => erLeder() && kanSe('sjekkliste'), skjult: true },
};
const erSkjult = (v) => (typeof v.skjult === 'function' ? v.skjult() : !!v.skjult);
let aktiv = null;
let pollTimer = null;
let oppsettTimer = null;

// ---------------------------------------------------------------- tema
const TEMA_NOKKEL = `${FIRMA.lager}-tema`;

function settTema(t) {
  const mork = t === 'mork' || (t !== 'lys' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.tema = mork ? 'mork' : 'lys';
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', '#111111');
}
function byttTema() {
  const ny = document.documentElement.dataset.tema === 'mork' ? 'lys' : 'mork';
  try { localStorage.setItem(TEMA_NOKKEL, ny); } catch { /* */ }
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
  // Uten standardtema i installasjonen (den delte testbasen): firmaets eget tema fra firma.json (bygget inn i js/firma.js).
  // I demoen på testbasen deles <rpc>utseende av flere firma (ett tema i basen): firmaets eget tema fra bygget gjelder da først, så
  // innloggingen viser dette firmaets logo og farge (jobb 1395).
  const t = (demoRoller(FIRMA, SERVER).length ? FIRMA.tema ?? standardtema : standardtema ?? FIRMA.tema) ?? null;
  const navn = brukTema(t);
  $('merke-inn').replaceChildren(...merke(t));
  document.title = navn ?? FIRMA.navn;
}
/** «Test»-merkene: på testbasen, men «Demo» i et demofirma (kunden skal ikke tro at verktøyet er et prøveprosjekt). */
function visTestmerke() {
  const demoFirma = demoRoller(FIRMA, SERVER).length > 0;
  const m = $('testmerke'); const t = $('testmerke-topp');
  m.hidden = !SERVER.test; t.hidden = !SERVER.test;
  m.textContent = demoFirma ? 'Demo – bare eksempeldata' : 'Testbasen – bare oppdiktede data';
  t.textContent = demoFirma ? 'Demo' : 'Test';
}
function visInnlogging(melding = '') {
  stoppTimere();
  for (const id of ['topp', 'hoved', 'bunnmeny']) $(id).hidden = true;
  $('innlogging').hidden = false;
  visTestmerke();
  visStandardtema();
  $('ut-melding').hidden = !melding;
  $('ut-melding').textContent = melding;
  $('skjema-epost').hidden = false;
  $('skjema-kode').hidden = true;
  $('inn-feil').hidden = true;
  visDemoknapper();
  $('epost').focus();
}

/** Demoen på testbasen (jobb 1395): én knapp per rolle under e-postfeltet. Utenfor demoen lages ingenting (ikke i DOM-en). */
function visDemoknapper() {
  $('demo-roller')?.remove();
  const roller = demoRoller(FIRMA, SERVER);
  if (!roller.length) return;
  const boks = el('div', { id: 'demo-roller', klasse: 'demo-roller' }, el('p', { klasse: 'demo-ledetekst', tekst: 'Prøv demoen uten å skrive noe:' }),
    ...roller.map((r) => el('button', { type: 'button', klasse: 'knapp lys', 'data-demo-epost': r.epost, tekst: knappTekst(r.navn), onclick: (ev) => loggInnSom(r.epost, ev.currentTarget) })));
  $('inn-feil').after(boks); // under feilmeldingen: «trykk på en av knappene under» stemmer
}
async function loggInnSom(epost, knapp) {
  const alle = [...document.querySelectorAll('#demo-roller button, #skjema-epost [type=submit]')];
  for (const b of alle) b.disabled = true;
  $('inn-feil').hidden = true;
  try {
    innEpost = epost;
    await sendKode(epost);
    if (laast) laast.verifiserer = true;
    await bekreftKode(epost, DEMO_KODE);
    if (laast) { await igjenInnlogget(); return; }
    await start();
  } catch (e) { innFeil(e); } finally { if (laast) laast.verifiserer = false; for (const b of alle) b.disabled = false; }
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
      if (demoRoller(FIRMA, SERVER).length && !erTestEpost(innEpost)) throw new Error(DEMO_FEIL); // ekte adresse i demoen (jobb 1395)
      await sendKode(innEpost);
      $('skjema-epost').hidden = true;
      $('demo-roller')?.remove();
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
      if (laast) laast.verifiserer = true;
      await bekreftKode(innEpost, $('kode').value);
      if (laast) { await igjenInnlogget(); return; }
      await start();
    } catch (e) {
      innFeil(e instanceof ApiFeil && (e.status === 400 || e.status === 403) ? new Error('Feil eller utløpt kode.') : e);
    } finally { if (laast) laast.verifiserer = false; knapp.disabled = false; }
  });
  $('ny-epost').addEventListener('click', () => { if (laast) loggUtKnapp(); else visInnlogging(); });
}

/** Det som venter på å bli sendt (bilder, lagringer, notater): spør før det forkastes (Logg ut, bytt firma). Gir true = gå videre. */
async function slippUsendte(hva) {
  const n = antallUsendte();
  const lagringer = antallLagringer() + antallNotater();
  const skjema = ulagredeSkjema(); // skrevet i et skjema, ikke lagret (jobb 1405)
  const naa = hva === 'Logge ut' ? 'Logger du ut nå' : hva === 'Slette kontoen' ? 'Sletter du kontoen nå' : 'Bytter du firma nå';
  if (skjema.length && !n && !lagringer) {
    return bekreft(`Noe er ikke lagret. ${hva} likevel?`, `${naa}, går det du har skrevet i ${skjema.map((s) => `«${s}»`).join(' og ')} tapt.`, hva, 'Avbryt', { fare: true });
  }
  if (!n && !lagringer) return true;
  if (!n) {
    return bekreft(`${lagringer === 1 ? '1 lagring er' : `${lagringer} lagringer er`} ikke sendt. ${hva} likevel?`,
      `Blir du på siden, sendes ${lagringer === 1 ? 'den' : 'de'} når du får nett. ${naa}, går ${lagringer === 1 ? 'den' : 'de'} tapt.`, hva, 'Avbryt', { fare: true });
  }
  const avvist = antallAvvist();
  const forklaring = lagringer ? `Blir du på siden, sendes det når du får nett. ${naa}, går det tapt (også ${lagringer === 1 ? '1 lagring' : `${lagringer} lagringer`}).`
    : avvist === n ? `Serveren tok ikke imot bildene. Blir du på siden, kan du prøve igjen. ${naa}, går de tapt.`
      : `Blir du på siden, sendes bildene når du får nett. ${naa}, går de tapt.`;
  return bekreft(`${n === 1 ? '1 bilde er' : `${n} bilder er`} ikke sendt. ${hva} likevel?`, forklaring, hva, 'Avbryt', { fare: true });
}
/** Logg ut-knappene: spør først hvis noe ikke er sendt. */
async function loggUtKnapp() { if (await slippUsendte('Logge ut')) await loggUt('', { valgt: true }); }

/** «Logg ut på alle enheter» (jobb 1778): innloggingen varer til man logger ut, så den som har mistet telefonen (eller vil være sikker)
 * logger ut alle steder – også her. Serveren tar bort alle øktene; de andre enhetene får innloggingen ved neste fornying. */
async function loggUtAlleKnapp() {
  if (!await slippUsendte('Logge ut')) return;
  if (!await bekreft('Logge ut på alle enheter?', 'Du logges ut her og på alle andre telefoner og PC-er der du er innlogget. Du logger inn igjen med en ny kode på e-post.', 'Logg ut overalt', 'Avbryt')) return;
  try { await loggUtAlleEnheter(null); } catch (e) {
    if (!(e instanceof ApiFeil && e.status === 401)) { vis(feiltekst(e), { feil: true, ms: 12000 }); return; }
  }
  await loggUt('Du er logget ut på alle enheter.', { valgt: true });
}

/** «Slett kontoen min» (Apple 5.1.1(v)): samme serverfunksjon for alle firma (<forstavelse>slett_min_konto). Eier av et firma stoppes av serveren (PT409).
 * «Kontoen finnes ikke» = allerede slettet (svaret kan ha gått tapt) og regnes som slettet. */
async function slettKonto() {
  if (!await slippUsendte('Slette kontoen')) return;
  if (!await bekreft('Slette kontoen din?', `Innloggingen ${S.oppsett?.epost ?? ''} slettes for godt. Firmaets kunder, avtaler og avvik blir hos firmaet, men uten navnet ditt. Logger du inn igjen med samme e-post, får du en ny, tom konto. Dette kan ikke angres.`, 'Slett kontoen', 'Avbryt', { fare: true })) return;
  try { await rpc('slett_min_konto'); } catch (e) {
    if (!(e instanceof ApiFeil && /Kontoen finnes ikke/.test(e.message))) { vis(feiltekst(e), { feil: true, ms: 12000 }); return; }
  }
  await loggUt('Kontoen er slettet.', { valgt: true });
}

/** valgt = brukeren trykket Logg ut (og har svart på spørsmålet om bilder). Ellers (401 utenfor appen): bildene som ikke er sendt,
 * blir liggende i minnet og sendes når samme bruker logger inn igjen (bildeko.settEier). */
async function loggUt(melding = '', { valgt = false } = {}) {
  const server = loggUtServer(); // tømmer økta med en gang; svaret fra serveren kan ta tid (uten nett) og skal ikke holde igjen skjermbildet
  const igjen = valgt ? 0 : antallUsendte();
  if (igjen) melding = `${melding ? `${melding} ` : ''}${igjen === 1 ? '1 bilde er' : `${igjen} bilder er`} ikke sendt – logg inn igjen, så sendes ${igjen === 1 ? 'det' : 'de'}. Ikke lukk siden.`;
  rivLaas();
  tomTilstand({ behold: !valgt && igjen > 0 });
  visInnlogging(melding);
  await server;
}

/** Alt som ligger i minnet etter en bruker: firma, visninger, køer og åpne dialoger. */
function tomTilstand({ behold = false } = {}) {
  S.firma = null; S.oppsett = null; S.medlemmer = [];
  aktiv = null;
  stoppTimere();
  skjulVarsel();
  document.getElementById('support-merke')?.remove(); // jobb 1845: neste som logger inn er ikke support
  document.getElementById('invitasjon-linje')?.remove(); // jobb 1981
  for (const d of document.querySelectorAll('dialog[open]')) d.close();
  document.body.classList.remove('bilmodus');
  bil.settPa(false); // neste som logger inn på samme telefon starter i vanlig visning
  glemBilder(); glemMaler(); glemUtboks(); glemSjekklister(); glemVarer(); if (!behold) glemBildeko();
  for (const v of Object.values(VISNINGER)) v.modul.nullstill?.();
  demo.glem(); // startpakke-demoen og forhåndsvisningen (bare i minnet)
  bytt.glem(); bytt.tegnDemoMerke(false);
  nullstillGodtatt(); $('godtatt-linje')?.remove(); nullstillHenvendelser(); nullstillPaaminnelser();
  for (const sek of document.querySelectorAll('main .visning')) sek.replaceChildren(); // ingen kundedata igjen i siden (heller ikke skjult)
  $('faner').replaceChildren(); $('meny-hvem').replaceChildren();
}

// ---------------------------------------------------------------- økta går ut (jobb 1338)
// Går økta ut (tid eller nektet fornying), kastes ikke arbeidet: innloggingen vises oppå (et eget modalt vindu som dekker alt og
// holder resten av siden stengt), med e-posten ferdig utfylt. Samme bruker logger inn igjen → alt ligger der (åpne dialoger, utboks,
// køer) og det som ventet sendes. En annen bruker, «Logg ut» eller 15 minutter uten innlogging → alt tømmes som før.
// Det som ligger bak, er bare i minnet (ingenting i nettleserens lager) og dekkes helt av innloggingsvinduet.
let laast = null; // { bruker: { start, bruker, epost }, timer, vindu, hjem, neste }

function laas(grunn) {
  if (laast) return;
  if (!S.firma || !S.oppsett) { // ikke inne i appen ennå: ingenting å ta vare på
    loggUt(grunn === 'tid' ? 'Du er logget ut.' : 'Logg inn igjen.');
    return;
  }
  const info = oktInfo() ?? forrigeBruker() ?? {}; // logget ut i en annen fane: hvem som var her
  const bruker = { ...info, epost: info.epost ?? S.oppsett.epost };
  const sek = $('innlogging');
  const vindu = el('dialog', { klasse: 'laas-dialog', 'aria-label': 'Logg inn igjen' });
  vindu.addEventListener('cancel', (ev) => ev.preventDefault()); // Esc skal ikke slippe løs det som ligger bak
  // Chrome kan lukke en dialog på Esc nummer to uansett: åpnes den igjen med en gang.
  vindu.addEventListener('close', () => { if (laast?.vindu === vindu && !laast.heverer) vindu.showModal(); });
  // En annen dialog som åpnes mens låsen står (sen lagring, forespørsel) skal ikke ligge over den: løft låsen øverst igjen.
  const vakt = new MutationObserver((rader) => {
    // «Logge ut likevel?» (dialog-bekreft) skal ligge over låsen, de andre under.
    if (!laast || laast.heverer || !rader.some((r) => r.target !== vindu && r.target.id !== 'dialog-bekreft' && r.target.open)) return;
    laast.heverer = true; vindu.close(); vindu.showModal(); laast.heverer = false;
  });
  vakt.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['open'] });
  const tomMaks = () => {
    if (!laast) return;
    if (laast.verifiserer) { laast.timer = setTimeout(tomMaks, 30_000); return; } // koden sjekkes nå: ikke tøm midt i det
    loggUt('Du ble logget ut etter 15 minutter uten innlogging.');
  };
  laast = { bruker, timer: setTimeout(tomMaks, LAAS_MAKS_MS), vakt, vindu, hjem: sek.parentNode, neste: sek.nextSibling };
  stoppTimere();
  skjulVarsel();
  // Dialoger som var åpne (kundens navn og adresse), skjules helt bak innloggingen og kan ikke nås (jobb 1405, B5). De står
  // urørt og vises igjen når samme bruker logger inn.
  document.body.classList.add('laast');
  for (const id of ['topp', 'hoved', 'bunnmeny', 'melding']) document.getElementById(id)?.setAttribute('inert', '');
  document.body.append(vindu);
  vindu.append(sek);
  vindu.showModal();
  sek.classList.add('laas');
  sek.hidden = false;
  visTestmerke();
  $('demo-roller')?.remove(); // rolleknappene hører til forsiden, ikke til låsen (der er det samme bruker som skal inn igjen)
  $('ut-melding').textContent = grunn === 'tid' ? 'Logg inn igjen for å fortsette. Det du holder på med, ligger klart.'
    : 'Du er logget ut. Logg inn igjen for å fortsette – det du holder på med, ligger klart.';
  $('ut-melding').hidden = false;
  $('skjema-epost').hidden = false;
  $('skjema-kode').hidden = true;
  $('inn-feil').hidden = true;
  $('epost').value = bruker.epost ?? '';
  $('ny-epost').textContent = 'Annen bruker (logger ut)';
  let ut = $('laas-logg-ut');
  if (!ut) { ut = el('button', { type: 'button', id: 'laas-logg-ut', klasse: 'lenke', tekst: 'Logg ut og forkast det som ikke er lagret', onclick: () => loggUtKnapp() }); $('inn-feil').after(ut); }
  ut.hidden = false;
  $('epost').focus();
}

/** Setter innloggingsseksjonen tilbake på plass og lukker låsevinduet. */
function rivLaas() {
  if (!laast) return;
  const { timer, vakt, vindu, hjem, neste } = laast;
  laast = null;
  clearTimeout(timer);
  vakt.disconnect();
  document.body.classList.remove('laast');
  for (const id of ['topp', 'hoved', 'bunnmeny', 'melding']) document.getElementById(id)?.removeAttribute('inert');
  const sek = $('innlogging');
  sek.classList.remove('laas');
  hjem.insertBefore(sek, neste && neste.parentNode === hjem ? neste : null);
  if (vindu.open) vindu.close();
  vindu.remove();
  $('ny-epost').textContent = 'Annen e-post';
  const ut = $('laas-logg-ut'); if (ut) ut.hidden = true;
  $('ut-melding').hidden = true;
  sek.hidden = true;
}

/** Koden stemte mens økta var ute. Samme bruker: fortsett der det var. Annen bruker: tøm alt og start på nytt som den personen. */
async function igjenInnlogget() {
  const samme = sammeBruker(laast.bruker, oktInfo());
  rivLaas();
  if (!samme) { // en annen enn den som jobbet: ingenting av det forrige blir med (utboks, køer, dialoger, bilder)
    tomTilstand();
    await start();
    return;
  }
  startTimere();
  globalThis.dispatchEvent(new Event('online')); // utboks, notatkø og bildekø prøver det som ventet med en gang
  await sjekkTilgang();
}

// Varsel før utlogging: fra 30 min før grensen står en linje øverst med knapp som sender ny kode uten å forlate skjermen.
let vaktTimer = null;
function skjulVarsel() { document.getElementById('okt-varsel')?.remove(); }
function vaktOkt() {
  if (laast || !S.firma) return;
  if (!oktInfo()) return;
  if (utloptGrunn()) { laas('tid'); return; }
  const v = oktVarsel(oktInfo(), Date.now(), FIRMA.oktTimer);
  if (!v) { skjulVarsel(); return; }
  let rad = document.getElementById('okt-varsel');
  if (!rad) {
    const tekst = el('span', { id: 'okt-varsel-tekst' });
    const feil = el('span', { klasse: 'feiltekst', id: 'okt-varsel-feil', hidden: true, role: 'alert' });
    const send = el('button', { type: 'button', id: 'okt-send-kode', klasse: 'knapp gul', tekst: 'Send ny kode' });
    const kode = el('input', { id: 'okt-kode', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 10, 'aria-label': 'Kode fra e-posten', placeholder: 'Kode fra e-posten' });
    const inn = el('button', { type: 'submit', id: 'okt-logg-inn', klasse: 'knapp gul', tekst: 'Logg inn' });
    const skjema = el('form', { klasse: 'okt-kode', hidden: true }, kode, inn);
    skjema.addEventListener('submit', async (ev) => {
      ev.preventDefault(); inn.disabled = true; feil.hidden = true;
      try {
        await bekreftKode(oktInfo()?.epost ?? S.oppsett.epost, kode.value);
        skjulVarsel();
        if (!sammeBruker({ epost: S.oppsett.epost }, oktInfo())) await loggUt('Logg inn igjen.');
      } catch (e) {
        feil.textContent = e instanceof ApiFeil && (e.status === 400 || e.status === 403) ? 'Feil eller utløpt kode.' : feiltekst(e); feil.hidden = false;
      } finally { inn.disabled = false; }
    });
    send.addEventListener('click', async () => {
      send.disabled = true; feil.hidden = true;
      try { await sendKode(oktInfo()?.epost ?? S.oppsett.epost); skjema.hidden = false; send.hidden = true; kode.value = ''; kode.focus(); } catch (e) { feil.textContent = feiltekst(e); feil.hidden = false; } finally { send.disabled = false; }
    });
    rad = el('div', { id: 'okt-varsel', klasse: 'okt-varsel', role: 'status' }, tekst, send, skjema, feil);
    rad.style.setProperty('top', `${$('topp').offsetHeight}px`); // under den faste toppen, så linja ikke scroller bort
    $('hoved').before(rad);
  }
  $('okt-varsel-tekst').textContent = `Du logges ut kl. ${v.kl} – logg inn på nytt når det passer`;
}

function startTimere() {
  stoppTimere();
  pollTimer = setInterval(oppfrisk, 15_000);
  oppsettTimer = setInterval(sjekkTilgang, 60_000);
  vaktTimer = setInterval(vaktOkt, 20_000);
  vaktOkt();
}

// ---------------------------------------------------------------- meny

function byggMeny() {
  const synlige = Object.entries(VISNINGER).filter(([, v]) => !erSkjult(v) && v.synlig());
  const knapp = (navn, v) => el('button', { type: 'button', 'data-vis': navn, onclick: () => { location.hash = navn; } }, ikon(v.ikon), el('span', { tekst: v.navn }));
  $('faner').replaceChildren(...synlige.map(([n, v]) => knapp(n, v)));
  $('bunnmeny').replaceChildren(...synlige.map(([n, v]) => knapp(n, v)));
  $('bunnmeny').hidden = synlige.length < 2;
  // Firmaets tema (farger, knapper, logo) fra firmaoppsettet; byttes når man bytter firma. Startpakke-demoen (jobb 1374) kan vise
  // utgavens navn eller «Slik blir det hos dere» i stedet (bare i minnet).
  const tema = demo.tema(S.firma.tema);
  const navn = brukTema(tema);
  $('merke-topp').replaceChildren(...merke(tema, { bakgrunn: 'mork', under: demo.firmanavn(S.firma.firma_navn), underId: 'firmanavn' }));
  demo.tegn();
  document.title = navn ?? FIRMA.navn;
  const meg = medlem(S.firma.medlem_id);
  // Navn og rolle først; adressen på én linje (med «…» når den er lang), hele adressen som tittel.
  hentMaler().catch(() => {}); // henter malnavnene fra firmaoppsettet (Oversikt og Kunder bruker dem)
  const hvemNavn = visningsnavn(meg ?? { navn: S.firma.navn, epost: S.oppsett.epost });
  const hvemRolle = meg?.rolle ? rolleNavn(meg.rolle) : '';
  $('meny-hvem').replaceChildren(el('b', { tekst: hvemRolle ? `${hvemNavn} · ${hvemRolle}` : hvemNavn }), el('span', { klasse: 'meny-epost', title: S.oppsett.epost, tekst: S.oppsett.epost }));
  const liste = S.oppsett.medlemskap;
  $('meny-maler').hidden = !VISNINGER.maler.synlig();
  $('meny-avvik').hidden = !kanSe('avvik');
  const bk = document.getElementById('bil-knapp');
  if (bk) bk.hidden = !VISNINGER.mindag.synlig();
  const mr = document.getElementById('meny-regnskap'); // Tripletex: bare når delen er på (G4)
  if (mr) { mr.hidden = !S.regnskap?.pa; mr.textContent = mr.hidden ? '' : 'Tripletex'; } // ingen tekst i DOM-en når delen er av
  oppdaterClaudeMeny();
  const mk = document.getElementById('meny-kalenderlenke'); // kalenderabonnement (jobb 1593): bare når delen er på
  if (mk) { mk.hidden = !kalenderlenkePa(); mk.textContent = mk.hidden ? '' : 'Jobbene i min kalender'; }
  const mf = document.getElementById('meny-fravaer'); // fravær (jobb 1596): bare når delen er på
  if (mf) { mf.hidden = !fravaerPa(); mf.textContent = mf.hidden ? '' : 'Fravær og fri'; }
  byggNy();
  tegnGodtatt(aktiv);
  tegnPaaminnelser(); // påminnelser (jobb 1688): bare når delen er på
  tegnHenvendelser(aktiv); // henvendelser fra skjemaet (jobb 1657): bare når delen er på
  bytt.tegnMenyknapp($('meny-firma'), liste);
  bytt.tegnDemoMerke(demo.erDemo()); // «Demo» øverst så ingen legger ekte data i et demofirma (eller omvendt)
  bytt.markerLastet(S.firma.firma_id);
  tegnSupportMerke();
}

/** Leverandørens support (jobb 1845): et fast merke under toppen så det aldri er tvil om hvem som er inne og at det logges. */
function tegnSupportMerke() {
  let m = document.getElementById('support-merke');
  if (!S.firma?.support) { m?.remove(); return; }
  if (!m) { m = el('div', { id: 'support-merke', klasse: 'support-merke', role: 'status' }); $('hoved').before(m); }
  m.textContent = merkeTekst(S.firma.navn, S.firma.firma_navn);
}

/**
 * Invitasjoner som venter på ja (jobb 1981, funn S1): den som alt er med i et firma (eller har flere invitasjoner), blir ikke med i et
 * nytt før hen trykker «Bli med». Uten firma: egen side. Med firma: en linje over innholdet.
 */
function invitasjonKnapper(liste) {
  return liste.map((x) => el('p', { klasse: 'invitasjon' },
    el('span', { tekst: `${x.firma_navn} har invitert deg som ${x.rolle}. ` }),
    el('button', { type: 'button', klasse: 'knapp gul', tekst: `Bli med i ${x.firma_navn}`, onclick: async () => { // vakt (ui.js) holder knappen opptatt til løftet er ferdig
      await gjor(() => godtaInvitasjon(x.medlem_id)); // feil (trukket, godtatt i en annen fane): vises, og lista hentes på nytt under
      document.getElementById('invitasjon-linje')?.remove();
      await gjor(start);
    } })));
}
function visInvitasjoner() {
  $('vis-ingen').replaceChildren(el('div', { klasse: 'kort midtboks', id: 'invitasjoner' },
    el('h1', { tekst: 'Du er invitert' }),
    el('p', { klasse: 'muted', tekst: `Innlogget som ${S.oppsett?.epost ?? ''}. Du blir med i et firma først når du trykker «Bli med».` }),
    ...invitasjonKnapper(S.oppsett.invitasjoner),
    el('button', { type: 'button', klasse: 'knapp lys', tekst: 'Logg ut', onclick: () => loggUtKnapp() })));
}
function visInvitasjonLinje() {
  const liste = S.oppsett?.invitasjoner ?? [];
  const gml = document.getElementById('invitasjon-linje');
  const noekkel = liste.map((x) => x.medlem_id).join(',');
  if (gml && gml.dataset.liste === noekkel) return; // uendret (sjekkTilgang hvert minutt): ikke tegn knappene på nytt under fingeren
  gml?.remove();
  if (!liste.length) return;
  $('hoved').before(el('div', { id: 'invitasjon-linje', klasse: 'support-merke', role: 'status', 'data-liste': noekkel }, ...invitasjonKnapper(liste)));
}

/** Support som har logget inn før kundens firma er laget: tilgangen kommer av seg selv når firmaet lages. */
function visSupportVenter() {
  $('vis-ingen').replaceChildren(el('div', { klasse: 'kort midtboks' },
    el('h1', { tekst: 'Firmaet er ikke laget ennå' }),
    el('p', { klasse: 'muted', tekst: `Innlogget som ${S.oppsett?.epost ?? ''}.` }),
    el('p', { id: 'support-venter', tekst: 'Du står som support fra leverandøren. Når eieren lager firmaet, får du tilgang av deg selv. Prøv igjen senere.' }),
    el('div', { klasse: 'knapper' },
      el('button', { type: 'button', klasse: 'knapp gul', tekst: 'Prøv igjen', onclick: () => location.reload() }),
      el('button', { type: 'button', klasse: 'knapp lys', tekst: 'Logg ut', onclick: () => loggUtKnapp() }))));
}

/** Det som nettopp ble laget skal synes der brukeren står. */
async function friskOppAktiv() {
  if (!aktiv) return;
  if (aktiv === 'forside') await forside.lastPaNytt(); else await VISNINGER[aktiv].modul.oppfrisk?.();
}
/**
 * «Ny» i toppen (jobb 1795): ny jobb, nytt tilbud og ny kunde fra alle skjermer. Bare med forsiden på, og bare valgene rollen har.
 * «Rapport og eksport» (den gamle oversikten) får samtidig en linje i menyen oppe til høyre.
 */
function byggNy() {
  document.getElementById('ny-boks')?.remove();
  document.getElementById('meny-rapport')?.remove();
  if (!forside.forsidePa()) return;
  if (kanSe('oversikt')) $('meny-maler').after(el('button', { type: 'button', id: 'meny-rapport', tekst: 'Rapport og eksport', onclick: () => { lukkMeny(); location.hash = 'oversikt'; } }));
  const valg = [
    kanSkrive('kalender') ? ['ny-jobb', 'kalender', 'Ny jobb', async () => { if (await apneAvtale({})) await friskOppAktiv(); }] : null,
    kanTilbud() ? ['ny-tilbud', 'tilbud', 'Nytt tilbud', async () => { await nyttTilbud({}); await friskOppAktiv(); }] : null,
    kanSkrive('kunder') ? ['ny-kunde-topp', 'kunder', 'Ny kunde', () => kunder.nyKunde()] : null,
  ].filter(Boolean);
  if (!valg.length) return;
  const liste = el('div', { klasse: 'meny', id: 'ny-meny', hidden: true },
    ...valg.map(([id, ik, tekst, fn]) => el('button', { type: 'button', id, onclick: () => { lukk(); gjor(fn); } }, ikon(ik), tekst)));
  const knapp = el('button', { type: 'button', klasse: 'nyknapp', id: 'ny-knapp', 'aria-haspopup': 'true', 'aria-expanded': 'false', 'aria-label': 'Ny jobb, nytt tilbud eller ny kunde',
    onclick: (e) => { e.stopPropagation(); lukkMeny(); liste.hidden = !liste.hidden; knapp.setAttribute('aria-expanded', String(!liste.hidden)); } }, ikon('pluss'), el('span', { tekst: 'Ny' }));
  function lukk() { liste.hidden = true; knapp.setAttribute('aria-expanded', 'false'); }
  const boks = el('div', { klasse: 'nyboks', id: 'ny-boks' }, knapp, liste);
  boks.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !liste.hidden) { lukk(); knapp.focus(); } });
  boks.lukk = lukk;
  (document.getElementById('bil-knapp') ?? document.querySelector('.brukermeny')).before(boks);
}

/** «Claude (n)» i menyen: bare når delen er på for rollen; n = utkast som venter (jobb 1277). */
async function oppdaterClaudeMeny() {
  const mc = document.getElementById('meny-claude');
  if (!mc) return;
  mc.hidden = !claudePa();
  if (mc.hidden) { mc.textContent = ''; return; } // ingen tekst i DOM-en når delen er av
  mc.textContent = 'AI';
  const n = await antallVenter();
  mc.textContent = n ? `AI (${n} utkast)` : 'AI';
}

function lukkMeny() { $('meny').hidden = true; $('meny-knapp').setAttribute('aria-expanded', 'false'); }

function kobleMeny() {
  $('meny-knapp').append(ikon('meny'));
  $('meny-knapp').addEventListener('click', (e) => {
    e.stopPropagation();
    document.getElementById('ny-boks')?.lukk?.();
    $('meny').hidden = !$('meny').hidden;
    $('meny-knapp').setAttribute('aria-expanded', String(!$('meny').hidden));
  });
  document.addEventListener('click', (e) => { if (!$('meny').contains(e.target)) lukkMeny(); document.getElementById('ny-boks')?.lukk?.(); });
  $('logg-ut').addEventListener('click', () => { lukkMeny(); loggUtKnapp(); });
  document.getElementById('meny-logg-ut-alle')?.addEventListener('click', () => { lukkMeny(); loggUtAlleKnapp(); });
  $('meny-slett-konto').addEventListener('click', () => { lukkMeny(); slettKonto(); });
  $('meny-bil').addEventListener('click', () => { lukkMeny(); bilModus(true); });
  const bk = document.getElementById('bil-knapp'); // fast Bil-knapp i toppen (mobil, de som har Min dag)
  if (bk) { bk.append(ikon('bil'), el('span', { tekst: 'Bil' })); bk.addEventListener('click', () => bilModus(true)); }
  $('meny-maler').addEventListener('click', () => { lukkMeny(); location.hash = 'maler'; });
  document.getElementById('meny-regnskap')?.addEventListener('click', () => { lukkMeny(); gjor(regnskapDialog); });
  document.getElementById('meny-claude')?.addEventListener('click', () => { lukkMeny(); gjor(claudeDialog); });
  document.getElementById('meny-kalenderlenke')?.addEventListener('click', () => { lukkMeny(); gjor(kalenderlenkeDialog); });
  document.getElementById('meny-paaminnelser')?.addEventListener('click', () => { lukkMeny(); gjor(() => paaminnelserDialog({ vedEndring: () => { if (aktiv) VISNINGER[aktiv].modul.oppfrisk?.(); } })); });
  document.getElementById('meny-henvendelser')?.addEventListener('click', () => { lukkMeny(); gjor(henvendelserDialog); });
  document.getElementById('meny-fravaer')?.addEventListener('click', () => { lukkMeny(); gjor(() => fravaerListe({ vedEndring: () => { if (aktiv) VISNINGER[aktiv].modul.oppfrisk?.(); } })); });
  document.getElementById('dialog-claude')?.addEventListener('close', () => { oppdaterClaudeMeny(); });
  claudeVedEndring(async () => { aktiv && await VISNINGER[aktiv].modul.oppfrisk?.(); });
  $('meny-avvik').addEventListener('click', () => { lukkMeny(); gjor(async () => { if (await avvik.meldAvvikDialog() && aktiv === 'avvik') await oppfrisk(); }); });
  for (const b of document.querySelectorAll('[data-tema-knapp]')) b.addEventListener('click', () => { byttTema(); lukkMeny(); });
  $('meny-firma').addEventListener('click', () => { lukkMeny(); gjor(bytt.byttFirmaDialog); });
  bytt.kobl({
    ventende: () => ({ lagringer: antallLagringer(), notater: antallNotater(), bilder: antallUsendte() - antallAvvist(), avvist: antallAvvist() }), // avviste bilder venter ikke på nett: de spørres det om
    bytt: byttTilFirma,
  });
}

/** Bytter til et annet firma brukeren er med i: alt i minnet fra det forrige firmaet glemmes, og visningene henter på nytt med det nye firmaet. */
let byttPagar = false;
async function byttTilFirma(id) {
  if (byttPagar) return;
  byttPagar = true;
  try { await byttTilFirmaInn(id); } finally { byttPagar = false; }
}
async function byttTilFirmaInn(id) {
  const ny = S.oppsett.medlemskap.find((m) => m.firma_id === id);
  if (!ny || ny.firma_id === S.firma?.firma_id) return;
  S.firma = ny;
  S.medlemmer = [];
  demo.glem();
  for (const v of Object.values(VISNINGER)) v.modul.nullstill?.();
  glemBilder(); glemMaler(); glemUtboks(); glemSjekklister(); glemBildeko(); glemVarer();
  history.replaceState(history.state, '', location.pathname + location.search); // en lenke til en kunde i det andre firmaet gjelder ikke her
  // Uten nett (bare til firma som er lastet i økta, byttfirmalogikk.js): firmaoppsettet ligger i minnet, så toppen og menyen tegnes;
  // visningene henter selv og viser «ingen nett» som ellers.
  const utenNett = async (fn) => { try { await fn(); } catch (e) { if (!(e instanceof ApiFeil && e.status === 0)) throw e; } };
  await gjor(async () => { await utenNett(hentMedlemmer); await utenNett(hentRegnskap); await demo.hent(); byggMeny(); aktiv = null; await visRute(); });
}

// ---------------------------------------------------------------- visninger og ruter

function standardVisning({ medBil = true } = {}) {
  if (medBil && bil.erPa()) return 'bil';
  if (forside.forsidePa() && forsideForst(innerWidth)) return 'forside'; // kontoret på PC/nettbrett starter på forsiden (jobb 1795)
  if (kanSe('kalender')) return erMontor() ? 'mindag' : 'kalender';
  // Firmaet uten kalender: første del i menyen rollen får se.
  return Object.entries(VISNINGER).find(([, v]) => !erSkjult(v) && v.synlig())?.[0] ?? null;
}

/** Bil-modus på (huskes) / av (tilbake til vanlig visning). */
export function bilModus(pa) {
  bil.settPa(pa);
  location.hash = pa ? 'bil' : standardVisning({ medBil: false });
}

async function visRute() {
  if (!S.firma) return;
  const [navn, ...rest] = location.hash.replace(/^#/, '').split('/');
  if (aktiv === 'bil' && navn !== 'bil' && VISNINGER[navn]?.synlig()) { bil.settPa(false); bil.nullstill(); } // tilbake ut av bil-modus = «Vanlig visning» (jobb 1406)
  let valgt = VISNINGER[navn]?.synlig() ? navn : standardVisning();
  if (!valgt) { visSeksjon('ingen'); visIngenTilgang(); return; }
  if (valgt !== navn) { history.replaceState(history.state, '', `#${valgt}`); } // tilstanden er tilbake-knappens (tilbake.js)
  const ny = valgt !== aktiv;
  aktiv = valgt;
  visSeksjon(valgt);
  document.body.classList.toggle('bilmodus', valgt === 'bil');
  for (const b of document.querySelectorAll('[data-vis]')) b.classList.toggle('aktiv', b.dataset.vis === valgt);
  await gjor(() => VISNINGER[valgt].modul.vis($(`vis-${valgt}`), { param: valgt === navn ? rest : [], ny }));
  tegnGodtatt(valgt);
  oppdaterGodtatt(valgt);
  tegnHenvendelser(valgt);
  oppdaterHenvendelser(valgt);
  oppdaterPaaminnelser();
}

function visSeksjon(navn) {
  // En visning som ikke står i firmaets index.html (kommet til etterpå) får plassen sin her.
  if (!document.getElementById(`vis-${navn}`)) $('hoved').append(el('section', { id: `vis-${navn}`, klasse: 'visning' }));
  for (const s of document.querySelectorAll('.visning')) s.classList.toggle('aktiv', s.id === `vis-${navn}`);
}

function visIngenTilgang() {
  $('vis-ingen').replaceChildren(el('div', { klasse: 'kort midtboks' },
    el('h1', { tekst: 'Ingen tilgang' }),
    el('p', { klasse: 'muted', tekst: `Innlogget som ${S.oppsett?.epost ?? ''}.` }),
    el('p', { id: 'ingen-forklaring', tekst: 'Denne e-posten er ikke lagt inn hos noe firma. Logg inn med adressen lederen din har registrert, eller be lederen legge deg inn.' }),
    el('button', { type: 'button', klasse: 'knapp lys', tekst: 'Prøv en annen e-post', onclick: () => loggUtKnapp() })));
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
  el('p', { id: 'firma-hint', klasse: 'muted', tekst: `Du er innlogget som ${S.oppsett?.epost ?? ''}. Hører du til et firma som allerede bruker appen? Da skal du ikke lage et nytt: logg inn med e-posten lederen din la inn, eller be lederen legge deg inn.` }),
  el('button', { type: 'button', klasse: 'lenke', id: 'firma-annen-epost', tekst: 'Prøv en annen e-post', onclick: () => loggUtKnapp() }),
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
  clearInterval(pollTimer); clearInterval(oppsettTimer); clearInterval(vaktTimer);
  pollTimer = null; oppsettTimer = null; vaktTimer = null;
}

/** Ny henting av det som vises (andres endringer) hvert 15. sekund og når appen kommer fram igjen. */
async function oppfrisk() {
  if (!document.hidden) oppdatering.sjekk(); // ny versjon på tjeneren? (høyst hvert 30. s)
  if (!aktiv || document.hidden) return;
  oppdaterHenvendelser(aktiv);
  oppdaterPaaminnelser();
  oppdaterGodtatt(aktiv); // tallet i menyen følger med også mens en dialog er åpen
  if (document.querySelector('dialog[open]') || document.body.classList.contains('drar-pagar')) return;
  try { await VISNINGER[aktiv].modul.oppfrisk?.(); } catch (e) { if (!(e instanceof ApiFeil && e.status === 0)) console.error(e); }
}

/** Tilgangen sjekkes igjen hvert minutt (fjernet ansatt / endret tilgang slår inn uten ny innlogging). */
async function sjekkTilgang() {
  const for_ = JSON.stringify(S.firma);
  const varGammel = S.baseGammel;
  try {
    await hentOppsett();
  } catch (e) { if (!(e instanceof ApiFeil && e.status === 0)) console.error(e); return; }
  // Basen ble eldre enn nettsiden mens appen var åpen (jobb 1351): det som står, blir stående; lagring venter til den er oppdatert.
  if (S.baseGammel) { if (!varGammel) vis(BASE_GAMMEL, { feil: true, ms: 15000 }); return; }
  if (S.firma) visInvitasjonLinje(); // en ny invitasjon mens appen er åpen (jobb 1981)
  // Fjernet eller ny rolle mens noe er åpent (jobb 1404, B6): dialogen blir stående med det som er skrevet, og en linje sier hva
  // som har skjedd. Lagre gir da en forståelig feil (data.js UtenFirma / «Du har ikke lov»), aldri en programfeil.
  const apen = [...document.querySelectorAll('dialog[open]')].filter((d) => !d.classList.contains('laas-dialog') && d.id !== 'dialog-konflikt' && d.id !== 'dialog-bekreft');
  const forFirma = for_ === 'null' ? null : JSON.parse(for_);
  if (!S.firma) {
    stoppTimere();
    $('bunnmeny').hidden = true;
    $('faner').replaceChildren();
    aktiv = null;
    visSeksjon('ingen');
    visIngenTilgang();
    if (forFirma) visTilgangEndret(apen, 'Du er ikke lenger med i firmaet. Det du har skrevet, står til du lukker vinduet – kopier det om du trenger det.');
    return;
  }
  if (demo.erDemo() && await demo.hent() && JSON.stringify(S.firma) === for_) byggMeny(); // den andre byttet utgave (navn, linja)
  if (JSON.stringify(S.firma) !== for_) {
    if (forFirma && forFirma.rolle !== S.firma.rolle) visTilgangEndret(apen, `Rollen din er endret til ${rolleNavn(S.firma.rolle)}. Det du har skrevet, står til du lukker vinduet.`);
    else if (forFirma && JSON.stringify(forFirma.niva) !== JSON.stringify(S.firma.niva)) visTilgangEndret(apen, 'Tilgangen din er endret. Det du har skrevet, står til du lukker vinduet.');
    // En åpen dialog lukkes ikke (det som er skrevet, skal stå); visningen bak tegnes på nytt.
    await hentMedlemmer(); await hentRegnskap(); byggMeny(); aktiv = null; await visRute();
  }
}

/** Basen er eldre enn nettsiden (jobb 1351): en rolig side i stedet for feil. «Prøv igjen» laster siden på nytt. */
function visBaseGammel() {
  $('topp').hidden = true; $('bunnmeny').hidden = true;
  $('vis-ingen').replaceChildren(el('div', { klasse: 'kort midtboks', id: 'base-gammel' }, el('h1', { tekst: 'Systemet oppdateres' }), el('p', { tekst: BASE_GAMMEL }),
    el('button', { type: 'button', klasse: 'knapp gul', tekst: 'Prøv igjen', onclick: () => location.reload() })));
  visSeksjon('ingen');
}

/** Linje øverst i hver åpen dialog (og en melding) om at tilgangen er endret. */
function visTilgangEndret(apne, tekst) {
  vis(tekst, { feil: true, ms: 15000 });
  for (const d of apne) {
    d.querySelector('.tilgang-endret')?.remove();
    // Rett over knappene (de står fast nederst), så den synes ved Lagre uansett hvor langt ned man har rullet.
    const linje = el('p', { klasse: 'feiltekst tilgang-endret', role: 'alert', tekst });
    const knapper = d.querySelector('.knapper');
    if (knapper) knapper.prepend(linje); else (d.querySelector('.innhold') ?? d.querySelector('form') ?? d).prepend(linje);
  }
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
  visTestmerke();
  if (S.baseGammel) { visBaseGammel(); return; }
  settEier(S.oppsett.epost); // bilder fra før en automatisk utlogging: sendes bare hvis det er samme bruker
  if (!S.firma) {
    $('topp').hidden = true; $('bunnmeny').hidden = true;
    document.getElementById('support-merke')?.remove();
    if (S.oppsett.invitasjoner?.length) { visSeksjon('ingen'); visInvitasjoner(); } else if (S.oppsett.nye_firma) visFirmaskjema();
    else { visSeksjon('ingen'); if (S.oppsett.support_venter) visSupportVenter(); else visIngenTilgang(); }
    return;
  }
  $('topp').hidden = false;
  visInvitasjonLinje();
  await hentMedlemmer();
  await hentRegnskap();
  await demo.hent(); // null for alle firma som ikke er en startpakke-demo
  visTilbakemelding(); // tilbake fra Tripletex-innloggingen (#regnskap=…)
  const claudeSpor = location.hash.startsWith('#claude-tilgang=') ? location.hash : null; // Claude ber om tilgang (jobb 1277): samtykket over startvisningen
  byggMeny();
  aktiv = null;
  await visRute();
  if (claudeSpor) await gjor(() => visForesporsel(claudeSpor));
  startTimere();
}

function init() {
  // Modulene har startet: «Appen fikk ikke lastet» (js/start.js) skal ikke vises (jobb 1405).
  document.documentElement.dataset.startet = '1';
  document.getElementById('lastefeil')?.remove();
  oppdatering.settBekreft(bekreft);
  vedUtdatert(() => oppdatering.vedUtdatert());
  // Samme bruker logget inn igjen i en annen fane mens denne var låst: åpne denne også, med det som sto.
  vedInnloggetAnnenFane((info) => { if (laast && !laast.verifiserer && sammeBruker(laast.bruker, info) && brukLagretOkt()) igjenInnlogget(); });
  let tema = null;
  try { tema = localStorage.getItem(TEMA_NOKKEL); } catch { /* */ }
  settTema(tema);
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { let t = null; try { t = localStorage.getItem(TEMA_NOKKEL); } catch { /* */ } settTema(t); });
  kobleInnlogging();
  kobleMeny();
  demo.kobl({
    // Etter bytte av utgave/rolle og nullstilling: oppsettet, kollegene og visningen på nytt – uten ny innlogging.
    oppfrisk: async () => { await hentOppsett(); await hentMedlemmer(); await hentRegnskap(); for (const v of Object.values(VISNINGER)) v.modul.nullstill?.(); glemMaler(); byggMeny(); aktiv = null; await visRute(); },
    tema: () => { if (S.firma) byggMeny(); },
  });
  startTilbake(); // tilbake-knappen lukker øverste dialog / bil-steg, spør når noe er ulagret (jobb 1406)
  bil.vedVanlig(() => bilModus(false));
  mindag.vedBil(() => bilModus(true));
  mindag.vedAvvik((v) => avvik.meldAvvikDialog(v));
  vedUtlogget((grunn) => laas(grunn));
  addEventListener('hashchange', () => { oppdatering.vedSidebytte(); if (S.firma) visRute(); });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    oppdatering.sjekk({ force: true }); // appen kom fram igjen (hjemskjermen): ny versjon?
    if (S.firma) oppfrisk();
  });
  oppdatering.vedStart(); // service workeren (hel versjon eller ingen); ny versjon som ventet, tas i bruk nå
  setTimeout(() => oppdatering.sjekk({ force: true }), 3000);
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
