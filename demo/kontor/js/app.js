// Elektrikerhjelpen Kontor – oversikten for installatør og kontor. All tekst settes med textContent (aldri innerHTML med data).
import { SERVER } from './config.js';
import {
  hentOkt, sendKode, bekreftKode, loggUtServer, merkAktiv, utloptGrunn, vedUtlogget, vedPushFeil, snartUtlopt, forlengStille, settVarselAapen,
} from './api.js';
import {
  lager, vedEndring, tom, mineBedrifter, velgBedrift, sjekkTilgangIgjen, hentEndringer, HENT_HVERT_MS, ANGRE_DAGER,
  status, erFerdig, tildeltTil, frist, synlig, frigjort, antallAapne, montor,
  nyKunde, endreKunde, slettKunde, angreSlettKunde,
  samtidigEndret, nyOppgave, endreOppgave, settFerdig, slettOppgave, angreSlettOppgave, tildel, kvitterFrigjort,
} from './data.js';
import { tolkHurtig, ordVedMarkor, somOrd, normaliser } from './hurtig.js';
import {
  settOpp as settOppKundeside, kundeTillegg, faner, skjemaFane, bildeFane, tripletexFane, kunderVisning, godkjenningVisning, malerVisning,
  lukkDokPanel, oppdaterDokPanel,
} from './kundeside.js';
import { hentTripletex, tomFiler, hentSendinger, tilGodkjenning, synligeMaler, lagJobbPdf } from './dok.js';
import { harNivaa } from './data.js';
import { koderEl, glemKoder, tomKoder } from './koder.js';
import { settOpp as settOppTtKunder } from './ttkunder.js';
import { settOpp as settOppTtFra, ttKobleFraKort } from './ttkoblefra.js';
import { settOpp as settOppTtp, tomTtp, hentTtp, pingHent as pingHentTtp, proevKoe as proevTtpKoe, ttpFaner, prosjektFane, ttpBedriftKort, harUlagretTtp, registrerTtpUlagret } from './ttprosjekt.js';
import { ikon } from './ikoner.js';
import { tomtOppsett, lesOppsett, lagreOppsett, flytt, NAVN } from './meny.js';
import { FAKTURA, alleLister, listeFor, listeFarge, rensListenavn, lesSjekkliste, rensSjekkliste, sjekkTelling, fraMal, flettSjekkliste, sammeListe } from './lister.js';
import { tomAppData, appFaner, appFaneInnhold, hentAppData, romkartForslagFor } from './appdata.js';
import {
  settOppMl, tomMl, hentMl, mlPaa, antallVentende, materiellVisning, materiellTittel, mlVisning, mlTittel, skjemaKort, bedriftKort, slippUendret, harUlagret,
} from './materialliste.js';
import { settOppAvvik, tomAvvik, hentAvvik, avvikVisning, avvikTittel, avvikBedriftKort, registrerKnapp, kanSeAvvik, antallApneAvvik, oppdaterAvvikKnapper, samleAvvikUlagret, harUlagretAvvik } from './avvik.js';
import { skjemaerVisning, settOppSkjemaer, tomSkjemaer, malUtkastUlagret, lagreMalUtkast, settMalUtkast } from './skjemaer.js';
import { dokumenterVisning, antallDokumenter, kundeDokumenter } from './dokumenter.js';
import { dagStart, fraSekunder } from './flett.js';
import { settOppKalender, kalenderVisning, kalenderTittel, tomKalender } from './kalender.js';
import { sorterKolonne, plassVedFlytting, harPlass } from './rekkefolge.js';
import { tidFor, tidTekst, klokkeslett, tidFraSkjema, helligdagNavn } from './kalendertid.js';
import { settOppMontorer, montorerVisning, montorerTittel, tomMontorer, hentMontorer, antallMed, antallInviterte, kanEndreFolk } from './montorer.js';
import { INGEN_BEDRIFT_TEKST, forsteSteg, visHurtigPaa } from './komigang.js';
import { settOppTotrinn, tomTotrinn, hentTotrinn, totrinnKort, totrinnPaa, faktorSomMaaBekreftes, visKodeSporsmal, skjulKodeSporsmal } from './totrinn.js';
import {
  $, el, DAG, DAG_LANG, MND, MND_LANG, idag, pluss, sammeDag, p2, klokke, datoKort, datoLang, tidKort, isoDag, fraIsoDag,
  vis, visUtdatert, feiltekst, gjor, bekreft, registrerUlagret, samleUlagret, harUlagretTekst, lagreAltUlagret, gjenopprettUlagret,
  registrerKoType, lagreMedKo, iKo, tomKo, provKoIgjen, vedKoEndring, ikkeLagretMerke, koStoppet, ikkeLagret, registrerDialog, vaktDialog, merkSkrevet, naarFerdigSkrevet, gyldigDato } from './ui.js';
import { erUtdatert } from './feilregler.js';
import { tomListeTekst, FOR_LANG_MS } from './henting.js';
import { lesAktiveringFraAdressen, aktiveringVenter, visAktivering, glemAktivering, settOppAktivering } from './ttaktiver.js';

// ---------------------------------------------------------------- innlogging og økt

let hentTimer = null;
let tidTimer = null;
let runde = 0;

// B2: nektet fornying («borte») og utlogging på tid («tid» 8 t, «stille» 30 min, også etter dvale – jobb 1517): det som står
// i åpne felt og lagringer som feilet, holdes i minnet (ikke i nettleserens lager) og legges tilbake når samme bruker logger
// inn igjen. Annen bruker: kastes. Uten ulagret tekst, og ved «Logg ut» og mistet tilgang, lastes siden på nytt som før.
let bevart = null;
let utloggerer = false; // settes med en gang, så flere nektede kall samtidig ikke gir flere utloggingsrunder
// Jobb 1552: økes ved hver utlogging og hver åpning av en bedrift. En åpning som fortsatt henter da brukeren ble logget ut,
// skal ikke ta teksten som venter på ny innlogging (bevart), starte runden eller logge ut den nye økten med en sen feil.
let apning = 0;

async function loggUt(grunn) {
  if (utloggerer) return;
  utloggerer = true;
  apning++;
  glemAktivering(); // jobb 1808: neste bruker i samme fane skal ikke få «Koble til Tripletex»
  // Avvik som venter på nett bevares uansett grunn (aldri tapt); resten av teksten ved borte/tid/stille/annen (jobb 1517).
  const ulagret = ['borte', 'tid', 'stille', 'annen'].includes(grunn) ? samleUlagret() : (harUlagretAvvik() ? { avvik: samleAvvikUlagret() } : {});
  const behold = Object.keys(ulagret).length > 0 && brukerId() ? { bruker: brukerId(), bedrift: lager.bedrift?.id ?? null, data: ulagret } : null;
  lukkUtloggingVarsel();
  $('melding').hidden = true;
  clearInterval(hentTimer); if (!behold) clearInterval(tidTimer);
  // Skjul og tøm skjermen med en gang (før nettkallet), så ingen kundedata står igjen på en felles PC.
  $('hoved').hidden = true; $('velg').hidden = true;
  for (const id of ['liste', 'kundekort', 'panel', 'nav-deler', 'nav-visninger', 'dialog', 'tittel']) $(id).replaceChildren();
  // Felt utenfor det som tømmes (hurtiglinja, søk): ingen tekst står igjen til neste som logger inn (jobb 1517).
  for (const x of $('hoved').querySelectorAll('textarea, input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit])')) x.value = '';
  delete $('kundekort').dataset.kunde;
  tomAppData(); tomSkjemaer(); tomKoder(); tomMontorer(); tomKalender(); tomMl(); tomTtp(); tomAvvik(); tomTotrinn(); menyRediger = false;
  if ($('dialog').open) $('dialog').close();
  if ($('dialog-bekreft').open) $('dialog-bekreft').close();
  tom();
  tomFiler();
  tomKo();
  await loggUtServer({ alle: !grunn, fraAnnenFane: grunn === 'annen' });
  if (behold) {
    // Ingen ny lasting: skjermen er tømt, innloggingen vises, og teksten venter i minnet.
    bevart = behold; valgt = null;
    visInnlogging();
    const hvorfor = { annen: 'Du logget ut i en annen fane.', tid: 'Du ble logget ut etter 8 timer.', stille: 'Du ble logget ut etter 30 minutter uten bruk.' }[grunn] ?? 'Innloggingen gikk ut.';
    $('ut-melding').textContent = `${hvorfor} Logg inn igjen, så får du tilbake det du skrev.`; $('ut-melding').hidden = false;
    return;
  }
  // Ny lasting tømmer alt i minnet. Grunnen står i adressen (ikke data).
  location.replace(location.pathname + (grunn ? `?ut=${grunn}` : ''));
}

function visInnlogging() {
  $('hoved').hidden = true; $('velg').hidden = true; $('innlogging').hidden = false;
  // Tilbake til første steg (e-post), også når innloggingen vises etter en utlogging uten ny lasting.
  $('skjema-epost').hidden = false; $('skjema-kode').hidden = true; $('kode').value = '';
  skjulKodeSporsmal();
  $('testmerke').hidden = !SERVER.test;
  const grunn = new URLSearchParams(location.search).get('ut');
  const tekst = { annen: 'Du logget ut i en annen fane.', tid: 'Du ble logget ut etter 8 timer.', stille: 'Du ble logget ut etter 30 minutter uten bruk.', borte: 'Innloggingen gikk ut. Logg inn igjen.', tilgang: 'Du har ikke tilgang til bedriften lenger.' }[grunn];
  if (tekst) { $('ut-melding').textContent = tekst; $('ut-melding').hidden = false; }
  if (grunn) history.replaceState(null, '', location.pathname);
  $('epost').focus();
}

let robotToken = null;
async function hentRobotToken() {
  if (!SERVER.turnstile) return null;
  if (!window.turnstile) {
    await new Promise((ok, feil) => {
      const s = el('script', { src: 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit', async: true });
      s.addEventListener('load', ok); s.addEventListener('error', feil);
      document.head.append(s);
    });
  }
  return new Promise((ok) => {
    $('robotsjekk').replaceChildren();
    window.turnstile.render('#robotsjekk', { sitekey: SERVER.turnstile, size: 'invisible', callback: ok, 'error-callback': () => ok(null) });
  });
}

function oppsettInnlogging() {
  const feil = (t) => { $('inn-feil').textContent = t; $('inn-feil').hidden = !t; };
  $('skjema-epost').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    feil('');
    const knapp = ev.submitter; if (knapp) knapp.disabled = true;
    try {
      robotToken = await hentRobotToken().catch(() => null);
      await sendKode($('epost').value, robotToken);
      $('skjema-epost').hidden = true; $('skjema-kode').hidden = false; $('kode').focus();
    } catch (e) {
      const ingenKonto = /signups? not allowed|user not found/i.test(e.message);
      feil(ingenKonto ? 'Fant ingen konto med denne e-posten. Kontoen lages i appen på telefonen.' : feiltekst(e));
    } finally { if (knapp) knapp.disabled = false; }
  });
  $('skjema-kode').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    feil('');
    const knapp = ev.submitter; if (knapp) knapp.disabled = true;
    try {
      await bekreftKode($('epost').value, $('kode').value);
      $('kode').value = '';
      await etterKode();
    } catch (e) {
      feil(e.status === 400 || e.status === 403 ? 'Feil eller utløpt kode. Prøv igjen, eller be om en ny.' : feiltekst(e));
    } finally { if (knapp) knapp.disabled = false; }
  });
  $('ny-epost').addEventListener('click', () => { $('skjema-kode').hidden = true; $('skjema-epost').hidden = false; $('epost').focus(); });
  for (const b of document.querySelectorAll('[data-loggut]')) b.addEventListener('click', async () => {
    // Jobb 1552: også annet som ikke er lagret (nytt prosjekt i kø, tekst i felt, lagringer som feilet) – det følger ikke med ved «Logg ut».
    if (!harUlagretAvvik() && (harUlagret() || harUlagretTekst()) && !(await bekreft('Ikke lagret', 'Noe du har skrevet eller bedt om, er ikke lagret ennå (for eksempel et nytt prosjekt som venter på nett). Logger du ut nå, går det tapt.', 'Logg ut likevel', 'Bli', { standardNei: true }))) return;
    if (harUlagretAvvik() && !(await bekreft('Avvik venter på nett', 'Avvik eller notater er ikke sendt ennå. De ligger bare i denne fanen: logger du inn igjen som samme bruker her, kommer de tilbake, men lukker du fanen, går de tapt.', 'Logg ut likevel', 'Bli', { standardNei: true }))) return;
    loggUt();
  });
}

function visIngenTilgang(andre) {
  $('innlogging').hidden = true; $('hoved').hidden = true; $('velg').hidden = false;
  $('velg-tittel').textContent = 'Ingen tilgang';
  $('velg-tekst').textContent = andre.length
    ? 'Nettsiden er for installatør og kontor. Montører og lærlinger bruker appen på telefonen.'
    : INGEN_BEDRIFT_TEKST; // jobb 1773 (E1): si hva man gjør
  $('velg-liste').replaceChildren();
}

// Jobb 1732: har brukeren totrinnsinnlogging (bekreftet faktor) og økta bare e-postkoden, spørres det om koden fra appen først.
async function etterKode() {
  if (totrinnPaa()) {
    const faktor = await faktorSomMaaBekreftes();
    if (faktor) return visKodeSporsmal(faktor);
  }
  return etterInnlogging();
}

async function etterInnlogging() {
  utloggerer = false;
  if (bevart && bevart.bruker !== brukerId()) bevart = null; // annen bruker: teksten kastes med en gang
  let svar;
  try { svar = await mineBedrifter(); } catch (e) { if (e.status === 401) return loggUt('borte'); throw e; }
  const { bedrifter, andre } = svar;
  if (!bedrifter.length) return visIngenTilgang(andre);
  if (bedrifter.length === 1) return aapneBedrift(bedrifter[0], andre);
  $('innlogging').hidden = true; $('hoved').hidden = true; $('velg').hidden = false;
  $('velg-tittel').textContent = 'Velg bedrift';
  // Jobb 1808: kom fra «Aktiver» i Tripletex – bedriften som velges her, er den som kobles (etter et trykk til).
  $('velg-tekst').textContent = aktiveringVenter() ? 'Velg bedriften som skal kobles til Tripletex.' : '';
  $('velg-liste').replaceChildren(...bedrifter.map((m) => el('li', {},
    el('button', { type: 'button', klasse: 'knapp', tekst: `${m.bedrift_navn} · ${rolleNavn(m.rolle)}`, onclick: () => aapneBedrift(m, andre) }))));
}

const rolleNavn = (r) => ({ installator: 'Installatør', kontor: 'Kontor', montor: 'Montør', laerling: 'Lærling' }[r] ?? r);

// Noen andre endret det samme som deg: serverens versjon er beholdt som en kopi med dato og klokkeslett i navnet.
// Jobb 1515 (M2): samtidig endring av samme tekst gir aldri en ny kunde/jobb. Begge tekstene står i notatet, og begge får vite det.
const SAMTIDIG_TEKST = { kunde: 'Kunden er lagret. En annen endret det samme samtidig: begge tekstene er tatt vare på i Notater. Se over og rydd.',
  oppgave: 'Jobben er lagret. En annen endret det samme samtidig: begge tekstene er tatt vare på i notatet. Se over og rydd.' };
const visSamtidig = (tabell) => vis(SAMTIDIG_TEKST[tabell], { ms: 12_000 });
window.addEventListener('samtidig-annen', (e) => {
  const { tabell, id } = e.detail ?? {};
  // Bare når raden er åpen her (kundekortet eller jobbpanelet): da har du nettopp sett/lagret den.
  if ((tabell === 'oppgave' && valgt === id) || (tabell === 'kunde' && visning?.type === 'kunde' && visning.id === id)) {
    vis(tabell === 'kunde' ? 'En annen lagret samtidig med deg på denne kunden. Begge tekstene er tatt vare på i Notater. Se over og rydd.'
      : 'En annen lagret samtidig med deg på denne jobben. Begge tekstene er tatt vare på i notatet. Se over og rydd.', { ms: 12_000 });
  }
});

/** Bedriftsnavn, «(bare lesing)», hurtiglinja og forklaringen når avtalen er utløpt (serveren sier kan_skrive=false). */
function oppdaterTilgangVisning() {
  $('bedrift-navn').textContent = `${lager.bedrift.navn} · ${rolleNavn(lager.tilgang.rolle)}${lager.kanEndre ? '' : ' (bare lesing)'}`;
  $('hurtig').hidden = !visHurtigPaa(visning.type, lager.kanEndre); // jobb 1773: ikke på Skjemaer o.l. etter tilgangssjekken
  $('avtale-utlopt').hidden = lager.kanSkrive;
  $('avtale-utlopt').textContent = lager.kanSkrive ? '' : 'Bedriftens avtale er utløpt. Alt kan leses, men endringer venter til avtalen er fornyet – også de montørene gjør i appen. Ta kontakt med Kristian.';
}

async function aapneBedrift(m, andre = []) {
  const nr = ++apning;
  try { return await aapneBedriftNr(m, andre, nr); } catch (e) { if (nr !== apning) return; throw e; }
}

async function aapneBedriftNr(m, andre, nr) {
  if (lager.bedrift && lager.bedrift.id !== m.bedrift_id) tomKo(); // køen gjelder bare bedriften den ble laget i
  try {
    await velgBedrift(m);
  } catch (e) {
    if (e.status === 403) return visIngenTilgang([...andre, m]);
    throw e;
  }
  tomAppData(); tomSkjemaer(); tomKoder(); tomMontorer(); tomMl(); tomTtp(); tomAvvik(); tomTotrinn();
  $('innlogging').hidden = true; $('velg').hidden = true; $('hoved').hidden = false;
  $('testmerke2').hidden = !SERVER.test;
  oppdaterTilgangVisning();
  lastMeny();
  tegn();
  setTimeout(() => { if (!lager.sistHentet) tegn(); }, FOR_LANG_MS + 200); // henter fortsatt: «Henter …» blir feilmeldingen
  await gjor(() => hentEndringer());
  await gjor(async () => { await hentTripletex(); tegn(); });
  // Jobb 1292: Materialliste til Tripletex (av/på og listene). Feil her stopper ingenting.
  await hentMl().catch(() => {}); tegn();
  // Jobb 1445: kunder og prosjekter til Tripletex (bryteren og prosjektene; av som standard).
  await hentTtp().catch(() => {}); tegn();
  // Jobb 1451: Avvik og skader (av/på, rettigheter og lista). Feil her stopper ingenting.
  await hentAvvik().catch(() => {}); tegn();
  // Jobb 1732: totrinnsinnlogging (bare når SERVER.totrinn er på). Feil her stopper ingenting.
  await hentTotrinn().catch(() => {}); tegn();
  if (nr !== apning) return; // logget ut (eller annen bedrift) mens vi hentet: teksten venter på neste innlogging
  // Jobb 1808: «Aktiver» fra Tripletex (eller svaret etter koblingen) – vises når bedriften er åpnet.
  await visAktivering().catch((e) => console.error(e));
  if (bevart) {
    const b = bevart; bevart = null;
    if (b.bruker === brukerId() && b.bedrift === lager.bedrift?.id) {
      await gjenopprettUlagret(b.data);
      vis('Det du skrev før du ble logget ut, er lagt tilbake. Se over det – felt som står åpne, lagres når du går ut av feltet eller trykker Lagre.', { ms: 12_000 });
    }
  }
  clearInterval(hentTimer);
  hentTimer = setInterval(async () => {
    const g = utloptGrunn();
    if (g) { loggUt(g); return; }
    runde++;
    try {
      if (runde % 4 === 0) {
        // Hvert minutt: er tilgangen fortsatt der (fjernet / rolle byttet til montør)? Ellers ut med en gang.
        if (!(await sjekkTilgangIgjen())) { loggUt('tilgang'); return; }
        oppdaterTilgangVisning();
      }
      await hentEndringer({ medlemmer: runde % 4 === 0 });
      // M4 (jobb 1517): lagringer som feilet, prøves igjen når serveren svarer.
      provKoIgjen().catch(() => 0).then((n) => { if (n) vis(n === 1 ? 'Endringen som ikke ble lagret, er lagret nå.' : `${n} endringer som ikke ble lagret, er lagret nå.`, { ms: 5000 }); });
      if (runde % 4 === 0) { await hentTripletex().catch(() => {}); await hentTtp().catch(() => {}); tegn(); }
      if (runde % 2 === 0) { try { proevTtpKoe(); } catch { /* prøves igjen neste runde */ } }
      // Jobb 1292: av/på og listene hvert 30. sekund (K1/K5: innen 1 min).
      if (runde % 2 === 0) { await hentMl().catch(() => {}); await hentAvvik().catch(() => {}); tegn(); }
      oppdatertTid();
    } catch (e) { if (e.status !== 401) { oppdatertTid(e); if (!lager.sistHentet) tegn(); } }
  }, HENT_HVERT_MS);
  oppdatertTid();
}

// B3: aldri «Ingen oppgaver» før hentingen har lykkes.

function oppdatertTid(feil) {
  const o = $('oppdatert');
  if (feil instanceof Error) {
    if (erUtdatert(feil)) { visUtdatert(); o.textContent = 'Siden er utdatert – last inn på nytt'; return; }
    o.textContent = 'Får ikke kontakt med serveren – prøver igjen'; return;
  }
  if (lager.sistHentet) o.textContent = `Oppdatert ${klokke(lager.sistHentet)} ✓`;
}

// B2: 2 minutter før utlogging på tid (30 min uten bruk / 8 timer): spør, slik at det som er skrevet ikke bare forsvinner.
let varselDialog = null;
let varselKlokke = null;
function lukkUtloggingVarsel() {
  clearInterval(varselKlokke); varselKlokke = null;
  settVarselAapen(false);
  if (varselDialog?.open) varselDialog.close();
  varselDialog?.remove(); varselDialog = null;
}
function sjekkUtloggingVarsel() {
  const n = snartUtlopt();
  if (!n) { if (varselDialog) lukkUtloggingVarsel(); return; }
  if (varselDialog) return;
  if (!varselDialog) {
    varselDialog = el('dialog', { id: 'dialog-utlogging', 'data-test': 'utlogging-varsel' });
    document.body.append(varselDialog);
  }
  settVarselAapen(true);
  const tekst = el('p', { 'data-test': 'utlogging-tekst' });
  const status = el('p', { klasse: 'liten', 'data-test': 'utlogging-status' });
  const grunn = n.grunn;
  const oppdater = () => {
    const nu = snartUtlopt();
    if (!nu) { lukkUtloggingVarsel(); return; }
    const min = Math.floor(nu.sek / 60); const sek = nu.sek % 60;
    tekst.textContent = `${nu.sek > 90 ? 'Du blir logget ut om 2 minutter' : `Du blir logget ut om ${min ? `${min} min ` : ''}${sek} sek`}${grunn === 'tid' ? ' (8 timer er grensen, den kan ikke forlenges).' : ' fordi du ikke har brukt siden på en stund.'}`;
  };
  const lagreKnapp = (tekstKnapp, loggUtEtter) => el('button', { type: 'button', klasse: grunn === 'tid' ? 'hoved' : 'knapp', 'data-test': loggUtEtter ? 'utlogging-lagre-ut' : 'utlogging-lagre', tekst: tekstKnapp, onclick: async (e) => {
    e.target.disabled = true;
    const feilet = await lagreAltUlagret();
    if (feilet) { status.textContent = `${feilet === 1 ? 'Ett felt' : `${feilet} felt`} ble ikke lagret. Rett det og prøv igjen.`; e.target.disabled = false; return; }
    if (loggUtEtter) { lukkUtloggingVarsel(); loggUt(grunn); } else { status.textContent = 'Lagret.'; e.target.disabled = false; }
  } });
  varselDialog.replaceChildren(el('h2', { tekst: 'Du blir logget ut om 2 minutter' }), tekst, status,
    el('div', { klasse: 'knapper' },
      ...(grunn === 'stille'
        ? [el('button', { type: 'button', klasse: 'hoved', 'data-test': 'utlogging-fortsett', tekst: 'Fortsett', onclick: () => { forlengStille(); lukkUtloggingVarsel(); } }), lagreKnapp('Lagre og logg ut', true)]
        : [lagreKnapp('Lagre nå', false)])));
  oppdater();
  clearInterval(varselKlokke); varselKlokke = setInterval(oppdater, 1000);
  varselDialog.addEventListener('cancel', (ev) => ev.preventDefault());
  varselDialog.showModal();
  varselDialog.querySelector('button').focus();
}

function startTidsvakt() {
  for (const t of ['pointerdown', 'keydown', 'wheel', 'mousemove', 'touchstart']) {
    window.addEventListener(t, merkAktiv, { passive: true });
  }
  clearInterval(tidTimer);
  tidTimer = setInterval(() => { const g = utloptGrunn(); if (g) loggUt(g); else sjekkUtloggingVarsel(); }, 5_000);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    const g = utloptGrunn();
    if (g) { loggUt(g); return; }
    if (lager.bedrift) hentEndringer().then(oppdatertTid).catch(() => {});
  });
  vedUtlogget((g) => loggUt(g === 'annen' ? 'annen' : 'borte'));
}

// ---------------------------------------------------------------- visninger

let visning = { type: 'idag' };
let valgt = null; // oppgave-id i panelet
let sokTekst = '';

function gaaTil(v) {
  if (v.type === 'godkjenning' || v.type === 'maler') v = { type: 'skjemaer' };
  const nyKunde = v.type === 'kunde' && !(visning.type === 'kunde' && visning.id === v.id);
  visning = v;
  lukkPanel();
  visMeny(false); // K5: på telefon lukkes menyen når noe er valgt
  $('melding').hidden = true; // en melding fra forrige side skal ikke stå igjen
  if (v.type !== 'sok') { sokTekst = ''; $('sok').value = ''; }
  tegn();
  // Kvitteringene fra Tripletex for kunden (hentes når kunden åpnes).
  if (nyKunde || v.fane === 'tripletex') hentSendinger(v.id).then(tegn).catch(() => {});
  if (nyKunde) hentAppData(v.id).then(tegn).catch(() => {});
  if (nyKunde || v.fane === 'prosjekter') pingHentTtp().then(tegn).catch(() => {});
  if (v.type === 'medlemmer') hentMontorer({ tving: true }).catch(() => {});
  if (v.type === 'medlemmer' && totrinnPaa()) hentTotrinn().then(tegn).catch(() => {});
  // Materiallister: hent på nytt når siden, kunden eller en liste åpnes (FORMAT §3). Åpne lister uten endringer glemmes.
  if (v.type !== 'ml') slippUendret();
  if (['materiell', 'ml', 'skjemaer'].includes(v.type) || nyKunde || v.fane === 'materiell') hentMl().then(tegn).catch(() => {});
  // Avvik: hent på nytt når lista, et avvik eller en kunde åpnes (FORMAT §3).
  if (v.type === 'avvik' || nyKunde) hentAvvik().then(tegn).catch(() => {});
  if (v.type === 'skjemaer') {
    Promise.all([...new Set(tilGodkjenning().map((u) => u.kunde_id))].map((k) => hentSendinger(k).catch(() => {}))).then(tegn);
  }
}

// Mens noen skriver i et felt i hovedfeltet (kundekortet, malen, søket i Dokumenter), tegnes ikke hovedfeltet på nytt:
// det ville tatt bort markøren. Det tegnes når feltet slippes.
let ventTegn = false;
function skriverIHoved() {
  const a = document.activeElement;
  return !!a && a.id !== 'hurtig-linje' && a.closest?.('.innhold') && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName);
}
// Venter til knappen/musa er sluppet, så et klikk på «Lagre» rett etter skrivingen ikke treffer en knapp som byttes ut.
let pekerNede = false;
document.addEventListener('pointerdown', () => { pekerNede = true; }, true);
const tegnHvisVenter = () => setTimeout(() => { if (ventTegn && !pekerNede && !drarNaa && !skriverIHoved()) { ventTegn = false; tegnInnhold(); } }, 0);
for (const h of ['pointerup', 'pointercancel', 'dragend', 'drop']) document.addEventListener(h, () => { pekerNede = false; setTimeout(tegnHvisVenter, 50); }, true);
document.addEventListener('focusout', () => { if (ventTegn) tegnHvisVenter(); });
// Hovedfeltet tegnes når knappen er sluppet (brukes når et felt fullføres ved at man trykker et annet sted).
function tegnSnart() { ventTegn = true; tegnHvisVenter(); }

// Et felt som ikke er rørt (verdien er den samme som da det ble tegnet) kan tegnes på nytt uten tap: fokus og markør settes tilbake.
// Ellers ble «Sender …» stående når svaret kom mens markøren sto i et tomt felt (jobb 1495).
function urortFelt() {
  const a = document.activeElement;
  return !!a && /^(INPUT|TEXTAREA)$/.test(a.tagName) && a.type !== 'checkbox' && a.type !== 'radio' && a.value === a.defaultValue && (a.id || a.dataset?.test);
}
function tegnMedFokus() {
  const a = document.activeElement;
  const velger = a.id ? `#${CSS.escape(a.id)}` : `[data-test="${CSS.escape(a.dataset.test)}"]`;
  const [fra, til] = [a.selectionStart, a.selectionEnd];
  tegnInnhold();
  const ny = document.querySelector(`.innhold ${velger}`);
  if (ny) { ny.focus(); try { if (fra != null) ny.setSelectionRange(fra, til); } catch { /* */ } }
}

function tegn() {
  if (!lager.bedrift) return;
  tegnSide();
  // Midt i et drag (kalender/tavle) tegnes ikke hovedfeltet på nytt: kortet man drar ville forsvunnet.
  if (skriverIHoved() && !draId && !drarNaa && urortFelt()) tegnMedFokus();
  else if (skriverIHoved() || draId || drarNaa) ventTegn = true; else tegnInnhold();
  oppdaterPanelStatus();
  oppdaterDokPanel();
  oppdaterAvvikKnapper();
}
vedEndring(tegn);

function aapneOppgaverListe() {
  return [...lager.oppgaver.values()].filter((o) => synlig(o) && !erFerdig(o));
}
const iInnboks = (o) => !o.kunde_id || !tildeltTil(o) || !lager.kunder.get(o.kunde_id) || !synlig(lager.kunder.get(o.kunde_id));
const fristSort = (a, b) => (frist(a)?.getTime() ?? Infinity) - (frist(b)?.getTime() ?? Infinity)
  || (a.data?.opprettet ?? 0) - (b.data?.opprettet ?? 0);
const montorListe = () => lager.medlemmer.filter((m) => m.aktiv && m.rolle !== 'kontor')
  .sort((a, b) => a.navn.localeCompare(b.navn, 'nb'));
const kundeListe = () => [...lager.kunder.values()].filter(synlig).sort((a, b) => a.navn.localeCompare(b.navn, 'nb'));

function tellinger() {
  const i = idag().getTime();
  const slutt = pluss(idag(), 15).getTime();
  const sju = Date.now() - 7 * 864e5;
  const aapne = aapneOppgaverListe();
  return {
    innboks: aapne.filter(iInnboks).length,
    idag: aapne.filter((o) => frist(o) && frist(o).getTime() <= i).length,
    kommende: aapne.filter((o) => frist(o) && frist(o).getTime() >= i && frist(o).getTime() < slutt).length,
    ferdig: [...lager.oppgaver.values()].filter((o) => synlig(o) && erFerdig(o) && (status(o).tid?.getTime() ?? 0) >= sju).length,
    frigjort: aapne.filter(frigjort).length,
  };
}

function navKnapp({ ikon: ik, merke = null, navn, antall, valgtNaa, onclick, slipp, varsel, testid, toLinjer = false }) {
  const b = el('button', { type: 'button', klasse: valgtNaa ? 'valgt' : '', onclick, 'data-test': testid, title: navn },
    merke ?? (ik ? ikon(ik) : null), el('span', { klasse: `navn${toLinjer ? ' to-linjer' : ''}`, tekst: navn }),
    antall ? el('span', { klasse: `antall${varsel ? ' varsel' : ''}`, tekst: String(antall) }) : null);
  if (slipp && lager.kanEndre) gjorSlippbar(b, slipp);
  return el('li', {}, b);
}

// ---------------------------------------------------------------- sidemenyen (Tilpass menyen, jobb 1166)

let menyOppsett = tomtOppsett();
let menyRediger = false;
let egneLister = []; // lister laget på tavla som ikke har jobber ennå (bare i minnet, borte ved utlogging)
const brukerId = () => hentOkt()?.bruker ?? null;
// Egne (tomme) lister holdes bare i minnet: navnene kan være kunde- eller stedsnavn og skal ikke ligge i nettleseren.
function lagreMeny() { lagreOppsett(brukerId(), menyOppsett); }
function lastMeny() {
  menyOppsett = lesOppsett(brukerId());
  egneLister = [];
}

const initial = (s) => (String(s ?? '').trim()[0] ?? '?').toLocaleUpperCase('nb');
const lister = () => alleLister([...lager.oppgaver.values()].filter(synlig), egneLister);

function menyPunkt(id, t, v) {
  const tilG = tilGodkjenning().length;
  const def = {
    innboks: { ikon: 'innboks', antall: t.innboks, varsel: t.frigjort > 0 },
    idag: { ikon: 'idag', antall: t.idag, slipp: (oid) => flyttFrist(oid, idag()) },
    kommende: { ikon: 'kommende', antall: t.kommende },
    kalender: { ikon: 'kalender' },
    tavle: { ikon: 'tavle', antall: aapneOppgaverListe().length },
    skjemaer: harNivaa('kontroller', 'se') ? { ikon: 'skjemaer', antall: tilG || synligeMaler().length, varsel: tilG > 0 } : null,
    materiell: mlPaa() ? { ikon: 'materiell', antall: antallVentende(), varsel: antallVentende() > 0 } : null, // jobb 1292, bare når på
    avvik: kanSeAvvik() ? { ikon: 'avvik', antall: antallApneAvvik(), varsel: antallApneAvvik() > 0 } : null, // jobb 1451: bare når på og rollen ser avvik (aldri kontor)
    ferdig: { ikon: 'ferdig', antall: t.ferdig },
    dokumenter: { ikon: 'dokumenter', antall: antallDokumenter() + kundeListe().length }, // + dokumentasjons-PDF per kunde, som «Alle»
    medlemmer: { ikon: 'medlemmer', antall: antallMed() }, // jobb 1190: Montører (montorer.js), samme tall som tittelen
    slettet: lager.kanSlette ? { ikon: 'slettet' } : null,
  }[id];
  if (!def) return null;
  return navKnapp({ ...def, ikon: def.ikon, navn: NAVN[id], valgtNaa: v.type === id, onclick: () => gaaTil({ type: id }), testid: `nav-${id}` });
}

function redigerRad(id, navn, liste, hvilken, del = false) {
  const skjult = menyOppsett.skjult.includes(id);
  const flyttTil = (o) => { menyOppsett[hvilken] = flytt(menyOppsett[hvilken], id, o); lagreMeny(); tegnSide(); };
  const rad = el('div', { klasse: `rediger-rad${del ? ' del' : ''}${skjult ? ' skjult' : ''}`, draggable: 'true', 'data-meny': id },
    el('span', { klasse: 'grep', 'aria-hidden': 'true', title: 'Dra for å flytte', tekst: '⋮⋮' }),
    del ? null : ikon(id),
    el('span', { klasse: 'navn', tekst: navn }),
    el('button', { type: 'button', klasse: 'mini', 'aria-label': `Flytt ${navn} opp`, tekst: '▲', disabled: liste.indexOf(id) === 0, onclick: () => flyttTil({ retning: -1 }) }),
    el('button', { type: 'button', klasse: 'mini', 'aria-label': `Flytt ${navn} ned`, tekst: '▼', disabled: liste.indexOf(id) === liste.length - 1, onclick: () => flyttTil({ retning: 1 }) }),
    el('button', { type: 'button', klasse: `mini oye${skjult ? ' av' : ''}`, 'aria-label': `${skjult ? 'Vis' : 'Skjul'} ${navn}`, 'data-test': `meny-vis-${id}`, tekst: skjult ? 'Vis' : 'Skjul', onclick: () => {
      menyOppsett.skjult = skjult ? menyOppsett.skjult.filter((x) => x !== id) : [...menyOppsett.skjult, id];
      lagreMeny(); tegnSide();
    } }));
  rad.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/x-meny', id); e.dataTransfer.effectAllowed = 'move'; });
  rad.addEventListener('dragover', (e) => { if (e.dataTransfer.types.includes('text/x-meny')) { e.preventDefault(); rad.classList.add('slipp'); } });
  rad.addEventListener('dragleave', () => rad.classList.remove('slipp'));
  rad.addEventListener('drop', (e) => {
    e.preventDefault(); rad.classList.remove('slipp');
    const fra = e.dataTransfer.getData('text/x-meny');
    if (fra && menyOppsett[hvilken].includes(fra)) { menyOppsett[hvilken] = flytt(menyOppsett[hvilken], fra, { mal: id }); lagreMeny(); tegnSide(); }
  });
  return el('li', {}, rad);
}

function delSeksjon(id, v, t) {
  const aapne = aapneOppgaverListe();
  if (id === 'lister') {
    return el('div', { klasse: 'seksjon', 'data-del': 'lister' }, el('h3', { tekst: 'Lister' }),
      el('ul', { klasse: 'nav' }, ...lister().map((n) => navKnapp({
        merke: el('span', { klasse: 'prikk', style: `background:${listeFarge(n)}` }),
        navn: n, antall: aapne.filter((o) => sammeListe(listeFor(o), n)).length,
        valgtNaa: v.type === 'liste' && v.navn === n, onclick: () => gaaTil({ type: 'liste', navn: n }),
        slipp: (oid) => flyttListe(oid, n), testid: `liste-${n}`,
      }))));
  }
  if (id === 'kunder') {
    return el('div', { klasse: 'seksjon', 'data-del': 'kunder' },
      el('h3', {}, 'Kunder', lager.kanEndre ? el('button', { type: 'button', id: 'ny-kunde', klasse: 'mini pluss', 'aria-label': 'Ny kunde', title: 'Ny kunde', tekst: '+', onclick: async () => { const k = await kundeDialog(); if (k) gaaTil({ type: 'kunde', id: k.id }); } }) : null),
      el('ul', { klasse: 'nav' },
        navKnapp({ ikon: 'kunder', navn: 'Alle kunder', antall: kundeListe().length, valgtNaa: v.type === 'kunder', onclick: () => gaaTil({ type: 'kunder' }), testid: 'nav-alle-kunder' }),
        ...kundeListe().map((k) => navKnapp({
          merke: el('span', { klasse: 'bokstav', tekst: initial(k.navn) }),
          navn: k.adresse ? `${k.navn}, ${k.adresse.split(',')[0]}` : k.navn,
          antall: antallAapne(k.id), valgtNaa: v.type === 'kunde' && v.id === k.id,
          onclick: () => gaaTil({ type: 'kunde', id: k.id }), slipp: (oid) => flyttKunde(oid, k.id), testid: `kunde-${k.id}`, toLinjer: true,
        }))));
  }
  return el('div', { klasse: 'seksjon', 'data-del': 'montorer' }, el('h3', { tekst: 'Montører' }),
    el('ul', { klasse: 'nav' }, ...montorListe().map((m) => navKnapp({
      merke: el('span', { klasse: 'rund', style: `background:${listeFarge(m.navn)}`, tekst: initial(m.navn) }),
      navn: m.rolle === 'laerling' ? `${m.navn} (lærling)` : m.navn,
      antall: aapne.filter((o) => tildeltTil(o) === m.medlem_id).length,
      valgtNaa: v.type === 'montor' && v.id === m.medlem_id,
      onclick: () => gaaTil({ type: 'montor', id: m.medlem_id }), slipp: (oid) => flyttMontor(oid, m.medlem_id), testid: `montor-${m.medlem_id}`,
    }))));
}

function tegnSide() {
  const t = tellinger();
  const v = visning;
  $('meny-rediger').hidden = !menyRediger;
  $('meny-tilpass').hidden = menyRediger;
  $('hoved').classList.toggle('meny-redigeres', menyRediger);
  if (menyRediger) {
    const synligePunkter = menyOppsett.punkter.filter((id) => menyPunkt(id, t, v));
    $('nav-visninger').replaceChildren(...synligePunkter.map((id) => redigerRad(id, NAVN[id], menyOppsett.punkter, 'punkter')));
    $('nav-deler').replaceChildren(el('h3', { tekst: 'Deler lenger ned' }),
      el('ul', { klasse: 'nav' }, ...menyOppsett.deler.map((id) => redigerRad(id, NAVN[id], menyOppsett.deler, 'deler', true))));
    return;
  }
  $('nav-visninger').replaceChildren(...menyOppsett.punkter.filter((id) => !menyOppsett.skjult.includes(id)).map((id) => menyPunkt(id, t, v)).filter(Boolean));
  $('nav-deler').replaceChildren(...menyOppsett.deler.filter((id) => !menyOppsett.skjult.includes(id)).map((id) => delSeksjon(id, v, t)));
}

/** K5: på smal skjerm er sidemenyen lukket til «Meny» trykkes (på bred skjerm står den alltid, stil.css). */
function visMeny(aapen) {
  $('hoved').classList.toggle('meny-apen', aapen);
  $('meny-knapp').setAttribute('aria-expanded', String(aapen));
}

function oppsettMeny() {
  $('meny-knapp').addEventListener('click', () => { visMeny(!$('hoved').classList.contains('meny-apen')); window.scrollTo(0, 0); });
  $('meny-tilpass').addEventListener('click', () => { menyRediger = true; tegnSide(); });
  $('meny-ferdig').addEventListener('click', () => { menyRediger = false; tegnSide(); vis('Menyen er lagret for deg.', { ms: 3000 }); });
}

function gruppe(tittel, { klasse = '', dato = null, slipp = null, testid } = {}) {
  const g = el('div', { klasse: `gruppe ${klasse}`, 'data-test': testid }, tittel, dato ? el('span', { klasse: 'dato', tekst: dato }) : null);
  if (slipp && lager.kanEndre) { g.classList.add('slippbar'); gjorSlippbar(g, slipp); }
  return g;
}

function tegnInnhold() {
  const liste = $('liste');
  const v = visning;
  const deler = [];
  const aapne = aapneOppgaverListe().sort(fristSort);
  const i = idag();
  $('kundekort').hidden = true;
  if (v.type !== 'kunde') glemKoder(); // kodene vises bare på kundekortet
  let tittel = '';
  let under = '';

  if (v.type === 'innboks') {
    tittel = 'Innboks';
    under = 'uten kunde eller montør';
    const rader = aapne.filter(iInnboks).sort((a, b) => Number(frigjort(b)) - Number(frigjort(a)) || fristSort(a, b));
    if (rader.some(frigjort) && lager.erInstallator) {
      deler.push(el('div', { klasse: 'gruppe' }, 'Ikke tildelt lenger (montøren ble fjernet) ',
        el('button', { type: 'button', klasse: 'lenke', tekst: 'Merk som sett', onclick: () => gjor(kvitterFrigjort) })));
    }
    deler.push(...rader.map(oppgaveRad));
    if (!rader.length) deler.push(el('div', { klasse: 'tom', tekst: tomListeTekst(lager, 'Innboksen er tom.') }));
  } else if (v.type === 'idag') {
    tittel = 'I dag'; under = datoLang(i);
    const forfalt = aapne.filter((o) => frist(o) && frist(o) < i);
    const iDag = aapne.filter((o) => sammeDag(frist(o), i));
    if (forfalt.length) deler.push(gruppe('Forfalt', { klasse: 'forfalt' }), ...forfalt.map(oppgaveRad));
    deler.push(gruppe('I dag', { slipp: (id) => flyttFrist(id, i), testid: 'dag-0' }), ...iDag.map(oppgaveRad));
    if (!forfalt.length && !iDag.length) deler.push(el('div', { klasse: 'tom', tekst: tomListeTekst(lager, 'Ingen oppgaver i dag.') }));
    if (lager.sistHentet) deler.push(komIGang());
  } else if (v.type === 'kommende') {
    tittel = 'Kommende'; under = 'i dag og neste 14 dager';
    for (let n = 0; n <= 14; n++) {
      const d = pluss(i, n);
      deler.push(gruppe(n === 0 ? 'I dag' : n === 1 ? 'I morgen' : DAG_LANG[d.getDay()].replace(/^./, (c) => c.toUpperCase()),
        { dato: `${d.getDate()}. ${MND_LANG[d.getMonth()]}`, slipp: (id) => flyttFrist(id, d), testid: `dag-${n}` }));
      deler.push(...aapne.filter((o) => sammeDag(frist(o), d)).map(oppgaveRad));
    }
  } else if (v.type === 'kalender') {
    ({ tittel, under } = kalenderTittel());
    deler.push(...kalenderVisning().filter(Boolean));
  } else if (v.type === 'tavle') {
    tittel = 'Tavle'; under = 'Dra jobbene mellom listene';
    deler.push(tavle(aapne));
  } else if (v.type === 'liste') {
    tittel = v.navn; under = 'liste';
    const rader = aapne.filter((o) => sammeListe(listeFor(o), v.navn));
    deler.push(...rader.map(oppgaveRad));
    if (!rader.length) deler.push(el('div', { klasse: 'tom', tekst: 'Ingen åpne jobber i lista. Dra en jobb hit, eller velg lista i jobben.' }));
  } else if (v.type === 'skjemaer') {
    tittel = 'Skjemaer'; under = 'Lag sluttkontroller og andre skjemaer som montørene fyller ut i appen';
    deler.push(skjemaKort(), ...skjemaerVisning());
  } else if (v.type === 'dokumenter') {
    tittel = 'Dokumenter'; under = 'Skjemaer, bilder, tegninger og PDF på kundene';
    deler.push(...dokumenterVisning());
  } else if (v.type === 'medlemmer') {
    ({ tittel, under } = montorerTittel());
    deler.push(...montorerVisning(), totrinnKort(), bedriftKort(), ttpBedriftKort(), ttKobleFraKort(), avvikBedriftKort()); // bryterne «Materialliste til Tripletex», kunder/prosjekter og «Avvik og skader» (bare installatøren)
  } else if (v.type === 'materiell') {
    ({ tittel, under } = materiellTittel());
    deler.push(...materiellVisning());
  } else if (v.type === 'ml') {
    ({ tittel, under } = mlTittel(v.id));
    deler.push(...mlVisning(v.id));
  } else if (v.type === 'avvik') {
    ({ tittel, under } = avvikTittel(v.id));
    deler.push(...avvikVisning(v.id));
  } else if (v.type === 'ferdig') {
    tittel = 'Ferdig'; under = 'siste 7 dager';
    const sju = Date.now() - 7 * 864e5;
    const rader = [...lager.oppgaver.values()].filter((o) => synlig(o) && erFerdig(o) && (status(o).tid?.getTime() ?? 0) >= sju)
      .sort((a, b) => (status(b).tid?.getTime() ?? 0) - (status(a).tid?.getTime() ?? 0));
    deler.push(...rader.map(oppgaveRad));
    if (!rader.length) deler.push(el('div', { klasse: 'tom', tekst: 'Ingen ferdige oppgaver siste 7 dager.' }));
  } else if (v.type === 'montor') {
    const m = montor(v.id);
    tittel = m?.navn ?? 'Montør'; under = 'åpne oppgaver';
    const rader = aapne.filter((o) => tildeltTil(o) === v.id);
    deler.push(...rader.map(oppgaveRad));
    if (!rader.length) deler.push(el('div', { klasse: 'tom', tekst: 'Ingen åpne oppgaver.' }));
  } else if (v.type === 'kunde') {
    const k = lager.kunder.get(v.id);
    if (!k || !synlig(k)) { visning = { type: 'idag' }; return tegnInnhold(); }
    tittel = k.navn;
    tegnKundekort(k);
    const fane = v.fane ?? 'oppgaver';
    under = 'Kundekort';
    const ekstra = [...appFaner(k), ...ttpFaner(k)];
    deler.push(faner(k, fane, ekstra));
    if (fane === 'skjema') deler.push(...skjemaFane(k));
    else if (fane === 'bilder') deler.push(...bildeFane(k));
    else if (fane === 'tripletex') deler.push(...tripletexFane(k));
    else if (fane === 'prosjekter' && ttpFaner(k).length) deler.push(...prosjektFane(k));
    else if (fane === 'dokumenter') deler.push(...kundeDokumenter(k.id));
    else if (ekstra.some((e) => e.kode === fane)) deler.push(...appFaneInnhold(k, fane, tegn));
    else {
      const alle = [...lager.oppgaver.values()].filter((o) => o.kunde_id === k.id && synlig(o));
      const ferdige = alle.filter(erFerdig).sort((a, b) => (status(b).tid?.getTime() ?? 0) - (status(a).tid?.getTime() ?? 0));
      deler.push(gruppe('Åpne jobber'), ...alle.filter((o) => !erFerdig(o)).sort(fristSort).map(oppgaveRad));
      if (ferdige.length) deler.push(gruppe('Ferdige'), ...ferdige.map(oppgaveRad));
    }
  } else if (v.type === 'kunder') {
    tittel = 'Alle kunder'; under = `${kundeListe().length}`;
    deler.push(...kunderVisning(kundeListe()));
  } else if (v.type === 'sok') {
    tittel = 'Søk'; under = `«${sokTekst}»`;
    const q = normaliser(sokTekst);
    const kunder = kundeListe().filter((k) => normaliser(`${k.navn} ${k.adresse ?? ''}`).includes(q));
    const oppg = [...lager.oppgaver.values()].filter((o) => synlig(o) && normaliser(o.tekst).includes(q))
      .sort((a, b) => Number(erFerdig(a)) - Number(erFerdig(b)) || fristSort(a, b));
    deler.push(gruppe(`Kunder (${kunder.length})`));
    deler.push(...kunder.map((k) => el('div', { klasse: 'rad', 'data-test': 'sok-kunde', onclick: () => gaaTil({ type: 'kunde', id: k.id }) },
      ikon('kunde'),
      el('div', { klasse: 'midt' }, el('div', { klasse: 'tekst', tekst: k.navn }), el('div', { klasse: 'under', tekst: k.adresse || '' })),
      el('div', { klasse: 'hoyre' }, el('span', { klasse: 'brikke', tekst: `${antallAapne(k.id)} ${antallAapne(k.id) === 1 ? 'åpen' : 'åpne'}` })))));
    deler.push(gruppe(`Oppgaver (${oppg.length})`), ...oppg.map(oppgaveRad));
  } else if (v.type === 'slettet') {
    tittel = 'Slettet'; under = `kan angres i ${ANGRE_DAGER} dager`;
    const grense = Date.now() - ANGRE_DAGER * 864e5;
    const slettetNylig = (r) => r.slettet_tid && new Date(r.slettet_tid).getTime() > grense;
    const kunder = [...lager.kunder.values()].filter(slettetNylig);
    const oppg = [...lager.oppgaver.values()].filter(slettetNylig);
    deler.push(gruppe('Kunder'), ...kunder.map((k) => slettetRad(k.navn, k.slettet_tid, () => angre('kunde', k.id))));
    deler.push(gruppe('Oppgaver'), ...oppg.map((o) => slettetRad(o.tekst, o.slettet_tid, () => angre('oppgave', o.id))));
  }

  $('tittel').replaceChildren(...[tittel, under ? el('small', { tekst: under }) : null].filter((x) => x != null));
  $('hjelp-oppgave').hidden = ['kunder', 'skjemaer', 'dokumenter', 'tavle', 'kalender', 'medlemmer', 'slettet', 'materiell', 'ml', 'avvik'].includes(v.type) || (v.type === 'kunde' && (v.fane ?? 'oppgaver') !== 'oppgaver');
  $('hurtig').hidden = !visHurtigPaa(v.type, lager.kanEndre);
  liste.className = `liste vis-${v.type}`;
  liste.replaceChildren(...deler.filter(Boolean));
}

// Jobb 1773 (E2): ny bedrift uten jobber får tre steg på «I dag». De forsvinner når det finnes en jobb.
function komIGang() {
  const kanInvitere = kanEndreFolk();
  const steg = forsteSteg({
    jobber: [...lager.oppgaver.values()].filter(synlig).length, kunder: kundeListe().length,
    medlemmer: lager.medlemmer.filter((m) => m.aktiv).length, invitasjoner: antallInviterte(), kanEndre: lager.kanEndre, kanInvitere,
  });
  if (!steg) return null;
  if (kanInvitere) hentMontorer().catch(() => {}); // åpne invitasjoner teller som gjort (høyst én henting i minuttet)
  const handling = {
    montorer: () => gaaTil({ type: 'medlemmer' }),
    kunde: async () => { const k = await kundeDialog(); if (k) gaaTil({ type: 'kunde', id: k.id }); },
    jobb: () => { const inp = $('hurtig-linje'); inp.scrollIntoView({ block: 'center' }); inp.focus(); },
  };
  return el('section', { klasse: 'kom-i-gang', 'data-test': 'kom-i-gang' },
    el('h2', { tekst: 'Kom i gang' }),
    el('ol', {}, ...steg.map((x) => el('li', { 'data-test': `steg-${x.id}`, 'data-gjort': x.gjort ? 'ja' : null },
      el('button', { type: 'button', klasse: 'lenke', tekst: x.tekst, onclick: handling[x.id] }),
      x.gjort ? el('span', { klasse: 'liten', tekst: ' – gjort' }) : null))),
    el('p', { klasse: 'liten', tekst: 'Stegene forsvinner når den første jobben er laget.' }));
}

function slettetRad(tekst, tid, onAngre) {
  return el('div', { klasse: 'rad' },
    el('div', { klasse: 'midt' }, el('div', { klasse: 'tekst', tekst }), el('div', { klasse: 'under', tekst: `Slettet ${tidKort(new Date(tid))}` })),
    el('div', { klasse: 'hoyre' }, el('button', { type: 'button', klasse: 'knapp', tekst: 'Angre', onclick: (e) => { e.stopPropagation(); onAngre(); } })));
}

async function angre(tabell, id) {
  await gjor(async () => {
    if (tabell === 'kunde') await angreSlettKunde(id); else await angreSlettOppgave(id);
    vis('Gjenopprettet.');
  });
}

/** «i morgen» eller «i morgen 08:00–10:00» (klokkeslett fra kalenderen). */
function fristTekst(o) {
  const f = frist(o);
  if (!f) return '';
  return tidFor(o).heleDagen ? datoKort(f) : `${datoKort(f)} ${tidTekst(o)}`;
}

function oppgaveRad(o) {
  const s = status(o);
  const k = o.kunde_id ? lager.kunder.get(o.kunde_id) : null;
  const f = frist(o);
  const mId = tildeltTil(o);
  const m = mId ? montor(mId) : null;
  const forfalt = f && !erFerdig(o) && f < idag();
  const rad = el('div', {
    klasse: `rad${valgt === o.id ? ' valgt' : ''}${erFerdig(o) ? ' er-ferdig' : ''}`,
    'data-oppgave': o.id,
    onclick: () => aapnePanel(o.id),
  });
  const hake = el('button', {
    type: 'button',
    klasse: `hake${erFerdig(o) ? ' ferdig' : ''}`,
    'aria-label': erFerdig(o) ? 'Gjenåpne' : 'Marker som ferdig',
    disabled: !lager.kanEndre,
    onclick: (e) => { e.stopPropagation(); fullfor(o.id, !erFerdig(o)); },
  });
  const kundeTekst = k ? `${k.navn}${k.adresse ? `, ${k.adresse}` : ''}${synlig(k) ? '' : ' (slettet)'}` : '';
  const ln = listeFor(o);
  const sj = sjekkTelling(lesSjekkliste(o));
  const notat = String(o.data?.notat ?? '').trim();
  rad.append(lager.kanEndre ? el('span', { klasse: 'grep', 'aria-hidden': 'true', title: 'Dra til en kunde, en montør, en liste eller en dag', tekst: '⠿' }) : '', hake,
    el('div', { klasse: 'midt' }, el('div', { klasse: 'tekst', tekst: o.tekst || '(uten tekst)' }),
      kundeTekst ? el('div', { klasse: 'under', tekst: kundeTekst }) : null,
      notat ? el('div', { klasse: 'notat-linje', tekst: notat.length > 140 ? `${notat.slice(0, 140)} …` : notat }) : null),
    el('div', { klasse: 'hoyre' },
      ikkeLagret('oppgave', o.id) || ikkeLagret('sjekk', o.id) ? ikkeLagretMerke() : null, // M4 (jobb 1517)
      ln ? el('span', { klasse: 'listemerke' }, el('span', { klasse: 'prikk', style: `background:${listeFarge(ln)}` }), ln) : null,
      sj.alle ? el('span', { klasse: 'sjekk-telling' }, ikon('sjekk', { storrelse: 13 }), `${sj.ferdig}/${sj.alle}`) : null,
      f && !erFerdig(o) ? el('span', { klasse: `frist${forfalt ? ' forfalt' : ''}`, tekst: fristTekst(o) }) : null,
      m ? el('span', { tekst: `${m.rolle === 'laerling' ? '🎓' : '👷'} ${m.navn}` }) : el('span', { klasse: 'liten', tekst: '— ikke tildelt' }),
      frigjort(o) ? el('span', { klasse: 'brikke frigjort', tekst: 'Ikke tildelt lenger' }) : null,
      statusBrikke(o, s, m)));
  if (lager.kanEndre) {
    rad.draggable = true;
    rad.addEventListener('dragstart', (e) => {
      e.dataTransfer.setData('text/x-oppgave', o.id);
      e.dataTransfer.setData('text/plain', o.tekst || '');
      e.dataTransfer.effectAllowed = 'move';
      rad.classList.add('drar');
    });
    rad.addEventListener('dragend', () => rad.classList.remove('drar'));
  }
  return rad;
}

function statusBrikke(o, s, m) {
  if (s.kode === 'ferdig') return el('span', { klasse: 'brikke ferdig', 'data-status': 'ferdig', tekst: `Ferdig${s.tid ? ` ${tidKort(s.tid)}` : ''}` });
  if (s.kode === 'tatt') return el('span', { klasse: 'brikke tatt', 'data-status': 'tatt', tekst: `Tatt${s.tid ? ` ${tidKort(s.tid)}` : ''}` });
  if (!m) return el('span', { klasse: 'brikke ingen', 'data-status': 'aapen', tekst: 'Ingen montør' });
  return el('span', { klasse: 'brikke aapen', 'data-status': 'aapen', tekst: 'Åpen' });
}

function statusTekst(o) {
  const s = status(o);
  const t = lager.tildeling.get(o.id);
  const m = t?.medlem_id ? montor(t.medlem_id) : null;
  if (s.kode === 'ferdig') return `Ferdig${s.navn ? ` (${s.navn})` : ''}${s.tid ? ` ${tidKort(s.tid)}` : ''}`;
  if (s.kode === 'tatt') return `Tatt av ${s.navn ?? 'montøren'}${s.tid ? ` ${tidKort(s.tid)}` : ''}`;
  if (m) return `Åpen – tildelt ${m.navn}${t.tildelt_tid ? ` ${tidKort(new Date(t.tildelt_tid))}` : ''}`;
  return 'Åpen – ingen montør';
}

// ---------------------------------------------------------------- dra og slipp (K4: samme funksjoner som skjemaet)

let draId = null;
let drarNaa = false; // et drag pågår (hvilket som helst: jobb, menypunkt)
document.addEventListener('dragstart', (e) => { draId = e.target?.dataset?.oppgave ?? null; drarNaa = true; });
document.addEventListener('dragend', () => { draId = null; drarNaa = false; fjernSlipplinje(); document.querySelectorAll('.slipp').forEach((x) => x.classList.remove('slipp')); }, true);
document.addEventListener('drop', () => { drarNaa = false; }, true);
// Sikring: et drag som ble avbrutt uten dragend (kilden ble tegnet bort) skal ikke stoppe tegningen for godt.
document.addEventListener('pointermove', (e) => { if (drarNaa && e.buttons === 0) { drarNaa = false; draId = null; tegnHvisVenter(); } }, true);

function gjorSlippbar(node, handling) {
  node.addEventListener('dragover', (e) => {
    if (!draId && !e.dataTransfer.types.includes('text/x-oppgave')) return;
    e.preventDefault(); e.dataTransfer.dropEffect = 'move'; node.classList.add('slipp');
  });
  node.addEventListener('dragleave', () => node.classList.remove('slipp'));
  node.addEventListener('drop', (e) => {
    e.preventDefault(); node.classList.remove('slipp');
    const id = e.dataTransfer.getData('text/x-oppgave') || draId;
    draId = null;
    if (id && lager.oppgaver.has(id)) handling(id);
  });
}

async function flyttListe(id, navn) {
  const o = lager.oppgaver.get(id);
  const for_ = listeFor(o);
  if (sammeListe(for_, navn) && !for_ === !navn) return;
  await gjor(async () => {
    await endreOppgave(id, { liste: navn });
    vis(navn ? `Flyttet til «${navn}».` : 'Flyttet til Innboks.', { angre: () => endreOppgave(id, { liste: for_ }) });
  });
}

// ---------------------------------------------------------------- tavla (kolonner = lister)

const tavleKolonne = (navn) => sorterKolonne(aapneOppgaverListe().filter((o) => (navn ? sammeListe(listeFor(o), navn) : !listeFor(o))));

/** Flytter en jobb til plass `indeks` i kolonnen `navn` ('' = Innboks). Bare den flyttede jobben får nytt tall (ved omnummerering også naboene). */
async function flyttTavle(id, navn, indeks) {
  const o = lager.oppgaver.get(id);
  if (!o || !lager.kanEndre) return;
  const for_ = listeFor(o);
  const sammeKol = sammeListe(for_, navn) && !for_ === !navn;
  const kol = tavleKolonne(navn);
  const andre = kol.filter((x) => x.id !== id);
  if (sammeKol && kol.indexOf(o) === Math.min(indeks, andre.length)) return;
  const { plass, endre } = plassVedFlytting(andre, indeks, o);
  const fraFor = (x) => (harPlass(x) ? x.data.tavlePlass : null);
  const tilbake = [{ id, tavlePlass: fraFor(o), ...(sammeKol ? {} : { liste: for_ }) }, ...endre.map((e) => ({ id: e.id, tavlePlass: fraFor(lager.oppgaver.get(e.id)) }))];
  await gjor(async () => {
    await endreOppgave(id, { tavlePlass: plass, ...(sammeKol ? {} : { liste: navn }) });
    for (const e of endre) await endreOppgave(e.id, { tavlePlass: e.plass });
    vis(sammeKol ? 'Rekkefølgen er endret.' : navn ? `Flyttet til «${navn}».` : 'Flyttet til Innboks.', {
      ms: 15_000,
      angre: async () => { for (const t of tilbake) { const { id: i, ...felt } = t; if (lager.oppgaver.has(i)) await endreOppgave(i, felt); } },
    });
  });
}

/** Opp/ned ett hakk i kolonnen (tastatur og jobbpanelet). */
function flyttHakk(id, retning) {
  const o = lager.oppgaver.get(id);
  if (!o) return;
  const navn = listeFor(o);
  const kol = tavleKolonne(navn);
  const nytt = kol.indexOf(o) + retning;
  if (nytt < 0 || nytt >= kol.length) return Promise.resolve();
  return flyttTavle(id, navn, nytt);
}

function tavleKort(o) {
  const k = o.kunde_id ? lager.kunder.get(o.kunde_id) : null;
  const f = frist(o);
  const m = tildeltTil(o) ? montor(tildeltTil(o)) : null;
  const sj = sjekkTelling(lesSjekkliste(o));
  const notat = String(o.data?.notat ?? '').trim();
  const kort = el('div', { klasse: `tavlekort${valgt === o.id ? ' valgt' : ''}`, 'data-oppgave': o.id, tabindex: '0', onclick: () => aapnePanel(o.id) },
    el('div', { klasse: 'topp-linje' },
      el('button', { type: 'button', klasse: 'hake', 'aria-label': 'Marker som ferdig', disabled: !lager.kanEndre, onclick: (e) => { e.stopPropagation(); fullfor(o.id, true); } }),
      el('div', {}, el('div', { klasse: 'tittel', tekst: o.tekst || '(uten tekst)' }),
        k ? el('div', { klasse: 'under', tekst: k.adresse ? `${k.navn}, ${k.adresse}` : k.navn }) : null)),
    notat ? el('div', { klasse: 'notat-utdrag', 'data-test': 'notat-utdrag' }, ikon('notat', { storrelse: 13 }), el('span', { tekst: notat.length > 110 ? `${notat.slice(0, 110)} …` : notat })) : null,
    el('div', { klasse: 'bunn' },
      f ? el('span', { klasse: `frist${f < idag() ? ' forfalt' : sammeDag(f, idag()) ? ' idag' : ''}`, tekst: fristTekst(o) }) : null,
      sj.alle ? el('span', { klasse: 'sjekk-telling' }, ikon('sjekk', { storrelse: 13 }), `${sj.ferdig}/${sj.alle}`) : null,
      el('span', { klasse: 'fyll' }),
      m ? el('span', { klasse: 'rund', style: `background:${listeFarge(m.navn)}`, title: m.navn, tekst: initial(m.navn) }) : el('span', { klasse: 'liten', tekst: 'Ingen montør' })));
  if (lager.kanEndre) {
    kort.draggable = true;
    kort.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/x-oppgave', o.id); e.dataTransfer.effectAllowed = 'move'; kort.classList.add('drar'); });
    kort.addEventListener('dragend', () => kort.classList.remove('drar'));
  }
  kort.addEventListener('keydown', (e) => {
    if (e.target !== kort) return;
    if (e.key === 'Enter') { e.preventDefault(); aapnePanel(o.id); return; }
    if (!e.altKey || !lager.kanEndre || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
    e.preventDefault();
    flyttHakk(o.id, e.key === 'ArrowUp' ? -1 : 1).then(() => setTimeout(() => document.querySelector(`.tavlekort[data-oppgave="${CSS.escape(o.id)}"]`)?.focus(), 0));
  });
  return kort;
}

// Slipp i en kolonne: en tynn linje viser hvor kortet havner; slippet gir plassen (indeksen) blant kortene som blir igjen.
function slipplinjeIndeks(k, y) {
  const kort = [...k.querySelectorAll('.tavlekort:not(.drar)')];
  const i = kort.findIndex((x) => { const r = x.getBoundingClientRect(); return y < r.top + r.height / 2; });
  return { kort, indeks: i < 0 ? kort.length : i };
}
function fjernSlipplinje() { document.querySelectorAll('.slipplinje').forEach((x) => x.remove()); }
function slippIKolonne(k, navn) {
  k.addEventListener('dragover', (e) => {
    if (!draId && !e.dataTransfer.types.includes('text/x-oppgave')) return;
    e.preventDefault(); e.dataTransfer.dropEffect = 'move'; k.classList.add('slipp');
    const { kort, indeks } = slipplinjeIndeks(k, e.clientY);
    let linje = k.querySelector('.slipplinje');
    if (!linje) { fjernSlipplinje(); linje = el('div', { klasse: 'slipplinje', 'aria-hidden': 'true' }); }
    const foran = kort[indeks] ?? null;
    if (foran) { if (linje.nextSibling !== foran) foran.before(linje); }
    else { const siste = kort[kort.length - 1]; if (siste) { if (linje.previousSibling !== siste) siste.after(linje); } else if (!linje.parentNode) k.append(linje); }
  });
  k.addEventListener('dragleave', (e) => { if (!k.contains(e.relatedTarget)) { k.classList.remove('slipp'); k.querySelector('.slipplinje')?.remove(); } });
  k.addEventListener('drop', (e) => {
    e.preventDefault(); k.classList.remove('slipp');
    const id = e.dataTransfer.getData('text/x-oppgave') || draId;
    const { indeks } = slipplinjeIndeks(k, e.clientY);
    draId = null; fjernSlipplinje();
    if (id && lager.oppgaver.has(id)) flyttTavle(id, navn, indeks);
  });
}

function tavle(aapne) {
  const kolonner = ['', ...lister()];
  const kol = kolonner.map((n) => {
    const rader = sorterKolonne(aapne.filter((o) => (n ? sammeListe(listeFor(o), n) : !listeFor(o))));
    const k = el('section', { klasse: 'kolonne', 'data-test': `kolonne-${n || 'innboks'}` },
      el('h2', {}, el('span', { klasse: 'prikk', style: `background:${listeFarge(n)}` }), n || 'Innboks', el('span', { klasse: 'antall', tekst: String(rader.length) })),
      ...rader.map(tavleKort),
      rader.length ? null : el('div', { klasse: 'tom', tekst: 'Dra jobber hit' }));
    if (lager.kanEndre) { k.classList.add('slippbar'); slippIKolonne(k, n); }
    return k;
  });
  if (lager.kanEndre) {
    kol.push(el('button', { type: 'button', klasse: 'kolonne ny-liste', 'data-test': 'lag-liste', tekst: '+ Lag liste', onclick: lagListe }));
  }
  return el('div', { klasse: 'tavle' }, ...kol);
}

function lagListe() {
  const d = $('dialog');
  const inp = el('input', { id: 'l-navn', maxlength: '60', autocomplete: 'off', placeholder: 'F.eks. Hemsedal' });
  const skjema = el('form', { method: 'dialog', 'data-skjema': 'liste' }, el('h2', { tekst: 'Ny liste' }),
    el('label', { for: 'l-navn', tekst: 'Navn' }), inp,
    el('p', { klasse: 'liten', tekst: 'Lista vises på tavla og i menyen. Dra jobber inn i den – en tom liste blir borte når du logger ut.' }),
    el('div', { klasse: 'knapper' }, el('button', { type: 'submit', klasse: 'hoved', tekst: 'Lag liste' }),
      el('button', { type: 'button', klasse: 'knapp', tekst: 'Avbryt', onclick: () => d.close() })));
  skjema.addEventListener('submit', (e) => {
    e.preventDefault();
    const n = rensListenavn(inp.value);
    if (!n) return;
    if (!egneLister.includes(n)) egneLister.push(n);
    d.close(); tegn();
  });
  d.replaceChildren(skjema); d.showModal(); inp.focus();
}

async function flyttKunde(id, kundeId) {
  const for_ = lager.oppgaver.get(id)?.kunde_id ?? null;
  if (for_ === kundeId) return;
  await gjor(async () => {
    await endreOppgave(id, { kundeId });
    vis(`Flyttet til ${lager.kunder.get(kundeId)?.navn ?? 'kunden'}.`, { angre: () => endreOppgave(id, { kundeId: for_ }) });
  });
}

async function flyttMontor(id, medlemId) {
  const for_ = tildeltTil(lager.oppgaver.get(id));
  if (for_ === medlemId) return;
  await gjor(async () => {
    await tildel(id, medlemId);
    vis(`Tildelt ${montor(medlemId)?.navn ?? 'montøren'}. Varsel sendes.`, { angre: () => tildel(id, for_) });
  });
}

async function flyttFrist(id, dato) {
  const for_ = frist(lager.oppgaver.get(id));
  if (sammeDag(for_, dato)) return;
  await gjor(async () => {
    await endreOppgave(id, { frist: dato });
    vis(`Frist ${datoKort(dato)}.`, { angre: () => endreOppgave(id, { frist: for_ }) });
  });
}

async function fullfor(id, ferdig) {
  await gjor(async () => {
    await settFerdig(id, ferdig);
    vis(ferdig ? 'Ferdig.' : 'Åpnet igjen.', { angre: () => settFerdig(id, !ferdig) });
  });
}

// ---------------------------------------------------------------- panel (en oppgave)

let panelVed = null; // verdiene i skjemaet da panelet ble åpnet (bare det brukeren endrer, sendes)
let sjekk = []; // sjekklista i panelet (utkast; lagres ved hver endring)
let sjekkVersjon = ''; // avtrykk av sjekklista fra serveren da panelet ble tegnet
let sjekkGrunn = []; // lista fra serveren som utkastet bygger på (treveis fletting)

function aapnePanel(id) {
  lukkDokPanel();
  valgt = id;
  const o = lager.oppgaver.get(id);
  if (!o) return lukkPanel();
  const p = $('panel');
  const les = !lager.kanEndre;
  const ln = listeFor(o);
  const listeValg = el('select', { id: 'p-liste', disabled: les },
    el('option', { value: '', tekst: 'Innboks' }),
    ...lister().map((n) => el('option', { value: n, tekst: n, selected: !!ln && sammeListe(n, ln) })),
    les ? null : el('option', { value: '__ny', tekst: '+ Ny liste …' }));
  const kundeValg = el('select', { id: 'p-kunde', disabled: les },
    el('option', { value: '', tekst: 'Ingen kunde' }),
    ...kundeListe().map((k) => el('option', { value: k.id, tekst: k.adresse ? `${k.navn}, ${k.adresse}` : k.navn, selected: k.id === o.kunde_id })));
  const mId = tildeltTil(o);
  const mListe = montorListe();
  if (mId && !mListe.some((m) => m.medlem_id === mId)) { const m = montor(mId); if (m) mListe.push(m); }
  const montorValg = el('select', { id: 'p-montor', disabled: les },
    el('option', { value: '', tekst: 'Ikke tildelt' }),
    ...mListe.map((m) => el('option', { value: m.medlem_id, tekst: m.aktiv ? m.navn : `${m.navn} (ikke med lenger)`, selected: m.medlem_id === mId })));
  const f = frist(o);
  const tid = tidFor(o);
  const notat = el('textarea', { id: 'p-notat', disabled: les, placeholder: 'Skriv et notat til jobben … (montøren ser det i appen)', 'data-test': 'p-notat' });
  notat.value = o.data?.notat ?? '';
  const k = o.kunde_id ? lager.kunder.get(o.kunde_id) : null;
  const skjema = el('form', { id: 'p-skjema', autocomplete: 'off', onsubmit: (e) => { e.preventDefault(); lagrePanel(id); } },
    el('div', { klasse: 'jobb-tittel' },
      el('button', { type: 'button', klasse: `hake stor${erFerdig(o) ? ' ferdig' : ''}`, 'aria-label': erFerdig(o) ? 'Åpne igjen' : 'Marker som ferdig', disabled: les, onclick: () => fullfor(id, !erFerdig(o)).then(() => aapnePanel(id)) }),
      el('input', { id: 'p-tekst', value: o.tekst ?? '', disabled: les, required: true, 'aria-label': 'Jobb' })),
    el('label', { for: 'p-notat' }, ikon('notat', { storrelse: 14 }), ' Notat'), notat,
    el('div', { id: 'p-ulagret', 'aria-live': 'polite' }),
    el('div', { klasse: 'to-kol' },
      el('div', {}, el('label', { for: 'p-frist', tekst: 'Frist / dag' }), el('input', { id: 'p-frist', type: 'date', value: f ? isoDag(f) : '', disabled: les })),
      el('div', {}, el('label', { for: 'p-montor', tekst: 'Montør' }), montorValg),
      // Klokkeslett (kalenderen, format fra jobb 1178): tomt = hele dagen.
      el('div', { klasse: 'hel' }, el('label', { for: 'p-fra', tekst: 'Tid (tom = hele dagen)' }),
        el('div', { klasse: 'tid-fra-til' },
          el('input', { id: 'p-fra', type: 'time', step: '900', 'aria-label': 'Fra', value: tid.heleDagen ? '' : klokkeslett(tid.fra), disabled: les }),
          el('span', { tekst: '–' }),
          el('input', { id: 'p-til', type: 'time', step: '900', 'aria-label': 'Til', value: tid.heleDagen || tid.bareStart ? '' : klokkeslett(tid.til), disabled: les }))),
      el('div', { klasse: 'hel' }, el('label', { for: 'p-liste', tekst: 'Liste' }), listeValg),
      el('div', { klasse: 'hel' }, el('label', { for: 'p-kunde', tekst: 'Kunde / adresse' }), kundeValg)),
    k && synlig(k) ? el('button', { type: 'button', klasse: 'knapp lenke-knapp', 'data-test': 'p-aapne-kunde', tekst: 'Åpne kundekort, skjemaer og filer →', onclick: () => gaaTil({ type: 'kunde', id: k.id }) }) : null,
    el('div', { klasse: 'status', id: 'p-status', 'data-test': 'panel-status' }),
    les ? null : el('div', { klasse: 'knapper' }, el('button', { type: 'submit', klasse: 'knapp liten-knapp', tekst: 'Lagre', title: 'Endringer lagres også av seg selv når du går ut av feltet' })));
  // Lagres av seg selv når et felt er endret (tekstfelt: når du går ut av feltet).
  skjema.addEventListener('change', async (e) => {
    if (e.target.type === 'date' || e.target.type === 'time') return; // K1: lagres når feltet er ferdig skrevet (under)
    if (e.target.id === 'p-liste' && e.target.value === '__ny') {
      const n = await nyListeNavn();
      if (!n) { e.target.value = listeFor(lager.oppgaver.get(id)); return; }
      e.target.prepend(el('option', { value: n, tekst: n }));
      e.target.value = n;
    }
    lagrePanel(id);
  });
  for (const felt of skjema.querySelectorAll('input[type=date], input[type=time]')) naarFerdigSkrevet(felt, () => lagrePanel(id));
  // M4 (jobb 1517): det som ikke ble lagret (står i køen), vises igjen.
  const venterSjekk = iKo('sjekk', id);
  sjekk = venterSjekk ? venterSjekk.lokal.map((x) => ({ ...x })) : lesSjekkliste(o);
  sjekkGrunn = lesSjekkliste(o);
  sjekkVersjon = JSON.stringify(o.data?.sjekkliste ?? null);
  const opprettet = fraSekunder(o.data?.opprettet);
  p.replaceChildren(
    el('div', { klasse: 'panel-topp' },
      el('span', { klasse: 'listemerke' }, el('span', { klasse: 'prikk', style: `background:${listeFarge(ln)}` }), ln || 'Innboks'),
      el('button', { type: 'button', klasse: 'lukk-x', 'aria-label': 'Lukk', tekst: '×', onclick: lukkPanel })),
    skjema,
    el('section', { id: 'p-sjekk', klasse: 'sjekkliste', 'data-test': 'sjekkliste' }),
    el('div', { klasse: 'knapper bunnknapper' },
      les || visning.type !== 'tavle' ? null : el('button', { type: 'button', klasse: 'knapp', 'data-test': 'p-flytt-opp', tekst: 'Flytt opp', title: 'Én plass opp i lista (Alt+↑ på kortet)', onclick: () => flyttHakk(id, -1) }),
      les || visning.type !== 'tavle' ? null : el('button', { type: 'button', klasse: 'knapp', 'data-test': 'p-flytt-ned', tekst: 'Flytt ned', title: 'Én plass ned i lista (Alt+↓ på kortet)', onclick: () => flyttHakk(id, 1) }),
      les || sammeListe(ln, FAKTURA) ? null : el('button', { type: 'button', klasse: 'hoved', 'data-test': 'p-faktura', tekst: 'Klar til fakturering →', onclick: () => flyttListe(id, FAKTURA).then(() => aapnePanel(id)) }),
      les ? null : el('button', { type: 'button', klasse: 'knapp', id: 'p-ferdig', tekst: erFerdig(o) ? 'Åpne igjen' : 'Marker ferdig', onclick: () => fullfor(id, !erFerdig(o)).then(() => aapnePanel(id)) }),
      el('button', { type: 'button', klasse: 'knapp', 'data-test': 'p-pdf', tekst: 'Last ned PDF', onclick: () => gjor(async () => {
        const o2 = lager.oppgaver.get(id); const blob = new Blob([await lagJobbPdf(o2)], { type: 'application/pdf' });
        const a = el('a', { href: URL.createObjectURL(blob), download: `Jobb – ${(o2.tekst || 'jobb').replace(/[\\/:*?"<>|]/g, '-').slice(0, 60)}.pdf` });
        document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 30_000);
      }) }),
      registrerKnapp({ oppgaveId: id, kundeId: o.kunde_id }),
      lager.kanSlette ? el('button', { type: 'button', klasse: 'knapp fare', tekst: 'Slett', onclick: () => slett(id) }) : null),
    ...(opprettet ? [el('p', { klasse: 'liten', tekst: `Laget ${tidKort(opprettet)}` })] : []));
  const venter = iKo('oppgave', id);
  for (const [f, verdi] of Object.entries(venter?.felt ?? {})) if ($(PANELFELT[f])) $(PANELFELT[f]).value = verdi;
  tegnSjekk(id);
  panelVed = panelVerdier();
  visPanelKo();
  const nyttPanel = p.hidden || p.dataset.oppgaveId !== id;
  p.dataset.oppgaveId = id;
  p.hidden = false;
  $('hoved').classList.add('med-panel');
  // Jobb 2513: på smal skjerm ligger panelet under lista; uten rulling ser det ut som ingenting skjer.
  if (nyttPanel && matchMedia('(max-width: 900px)').matches) p.scrollIntoView({ block: 'start' });
  oppdaterPanelStatus();
  document.querySelectorAll('.rad.valgt, .tavlekort.valgt, .kal-jobb.valgt').forEach((r) => r.classList.remove('valgt'));
  document.querySelectorAll(`[data-oppgave="${CSS.escape(id)}"]`).forEach((x) => x.classList.add('valgt'));
}

function nyListeNavn() {
  return new Promise((ferdig) => {
    const d = $('dialog');
    const inp = el('input', { id: 'l-navn', maxlength: '60', autocomplete: 'off', placeholder: 'F.eks. Hemsedal' });
    const skjema = el('form', { method: 'dialog', 'data-skjema': 'ny-liste' }, el('h2', { tekst: 'Ny liste' }), el('label', { for: 'l-navn', tekst: 'Navn' }), inp,
      el('div', { klasse: 'knapper' }, el('button', { type: 'submit', klasse: 'hoved', tekst: 'Lag liste' }),
        el('button', { type: 'button', klasse: 'knapp', tekst: 'Avbryt', onclick: () => { d.close(); ferdig(null); } })));
    skjema.addEventListener('submit', (e) => { e.preventDefault(); const n = rensListenavn(inp.value); if (!n) return; d.close(); ferdig(n); });
    d.replaceChildren(skjema);
    d.addEventListener('cancel', () => ferdig(null), { once: true });
    d.showModal(); inp.focus();
  });
}

// ---------------------------------------------------------------- sjekklista på jobben (data.sjekkliste)

let sjekkLagrer = Promise.resolve();
function lagreSjekk(id) {
  // Øyeblikksbilde nå (ikke når køen kommer fram): et bytte til en annen jobb skal aldri lagre den jobbens liste her.
  const lokal = sjekk.map((x) => ({ ...x }));
  const grunn = sjekkGrunn;
  sjekkLagrer = sjekkLagrer.then(async () => {
    try {
      // M4 (jobb 1517): feiler det, står lista i køen (vises som «Ikke lagret» og prøves igjen når nettet er tilbake).
      const { r, info } = await lagreMedKo('sjekk', id, { grunn, lokal });
      // Samme linje fikk ulik tekst her og hos en annen (jobb 1515): begge linjene står, si fra.
      if (info.begge || samtidigEndret(r)) vis('En annen endret samme linje i sjekklista samtidig. Begge tekstene står nå i lista – se over og rydd.', { ms: 12_000 });
      if (valgt !== id) return;
      const resultat = lesSjekkliste(r);
      const lik = (x, y) => JSON.stringify(x) === JSON.stringify(y);
      const snap = new Map(lokal.map((x) => [x.id, x]));
      const naa = new Map(sjekk.map((x) => [x.id, x]));
      // Nytt grunnlag: linjer som ikke er rørt her siden øyeblikksbildet, regnes som serverens (så serverens versjon vinner neste gang);
      // linjer endret her etterpå, beholder serverens versjon som grunnlag (så vår endring vinner).
      // NB: alltid kopier – grunnlaget må aldri dele objekter med utkastet (en avkrysning ville endret begge).
      sjekkGrunn = resultat.map((x) => ({ ...(naa.has(x.id) && snap.has(x.id) && lik(naa.get(x.id), snap.get(x.id)) ? naa.get(x.id) : x) }));
      // Linjer som kom fra serveren, legges til lokalt; tegnes når ingen skriver i lista.
      for (const x of resultat) if (!naa.has(x.id)) sjekk.push({ ...x });
      sjekkVersjon = JSON.stringify(r?.data?.sjekkliste ?? null);
      if (!$('p-sjekk')?.contains(document.activeElement)) {
        sjekk = sjekk.map((x) => (snap.has(x.id) && lik(x, snap.get(x.id)) ? resultat.find((y) => y.id === x.id) ?? (x.tekst.trim() ? null : x) : x)).filter(Boolean).map((x) => ({ ...x }));
        sjekkGrunn = resultat.map((x) => ({ ...x }));
        tegnSjekk(id);
      }
    } catch (e) { vis(feiltekst(e), { feil: true }); }
  });
  return sjekkLagrer;
}

function tegnSjekk(id, fokus = null) {
  const boks = $('p-sjekk');
  if (!boks) return;
  const les = !lager.kanEndre;
  const t = sjekkTelling(sjekk);
  const rader = sjekk.map((x, i) => {
    const inp = el('input', { value: x.tekst, disabled: les, 'aria-label': x.type === 'overskrift' ? 'Overskrift' : x.type === 'tekst' ? 'Tekst' : 'Sjekkpunkt', 'data-test': 'sjekk-tekst' });
    inp.addEventListener('input', () => { x.tekst = inp.value; });
    inp.addEventListener('change', () => lagreSjekk(id));
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        sjekk.splice(i + 1, 0, { id: crypto.randomUUID().toLowerCase(), type: x.type === 'overskrift' ? 'punkt' : x.type, tekst: '', ferdig: false });
        lagreSjekk(id); tegnSjekk(id, i + 1);
      } else if (e.key === 'Backspace' && !inp.value) {
        e.preventDefault();
        sjekk.splice(i, 1); lagreSjekk(id); tegnSjekk(id, Math.max(0, i - 1));
      }
    });
    const boksen = x.type === 'punkt' ? el('input', { type: 'checkbox', checked: x.ferdig, disabled: les, 'aria-label': `Ferdig: ${x.tekst}`, 'data-test': 'sjekk-hake', onchange: (e) => { x.ferdig = e.target.checked; lagreSjekk(id); tegnSjekk(id); } }) : null;
    return el('li', { klasse: `sjekk-${x.type}${x.ferdig ? ' gjort' : ''}` }, boksen, inp,
      les ? null : el('button', { type: 'button', klasse: 'fjern', 'aria-label': 'Fjern linjen', tekst: '×', onclick: () => { sjekk.splice(i, 1); lagreSjekk(id); tegnSjekk(id); } }));
  });
  const ny = (type) => () => { sjekk.push({ id: crypto.randomUUID().toLowerCase(), type, tekst: '', ferdig: false }); tegnSjekk(id, sjekk.length - 1); };
  const fraSkjema = harNivaa('kontroller', 'se') && synligeMaler().length && !les
    ? el('select', { klasse: 'fra-skjema', 'aria-label': 'Sett inn punkter fra skjema', 'data-test': 'sjekk-fra-skjema', onchange: (e) => {
      const m = lager.maler.get(e.target.value); if (!m) return;
      sjekk.push(...fraMal(m)); lagreSjekk(id); tegnSjekk(id);
    } }, el('option', { value: '', tekst: 'Sett inn punkter fra skjema …' }), ...synligeMaler().map((m) => el('option', { value: m.id, tekst: m.navn })))
    : null;
  boks.replaceChildren(...[
    el('div', { klasse: 'sjekk-topp' }, el('h3', { tekst: 'Sjekkliste' }), el('span', { klasse: 'liten', tekst: t.alle ? `${t.ferdig}/${t.alle} ferdig` : '' })),
    t.alle ? el('div', { klasse: 'fremdrift' }, el('span', { style: `width:${Math.round((t.ferdig / t.alle) * 100)}%` })) : null,
    el('ul', {}, ...rader),
    les ? null : el('div', { klasse: 'knapper' },
      el('button', { type: 'button', klasse: 'knapp liten-knapp', 'data-test': 'sjekk-nytt-punkt', tekst: '+ Sjekkpunkt', onclick: ny('punkt') }),
      el('button', { type: 'button', klasse: 'knapp liten-knapp', tekst: '+ Tekst', onclick: ny('tekst') }),
      el('button', { type: 'button', klasse: 'knapp liten-knapp', tekst: '+ Overskrift', onclick: ny('overskrift') }),
      fraSkjema),
    les || !sjekk.length ? null : el('p', { klasse: 'liten', tekst: 'Enter = ny linje · Backspace på tom linje sletter den. Montøren ser sjekklista i appen (fanen Notat).' })].filter(Boolean));
  if (fokus !== null) boks.querySelectorAll('[data-test="sjekk-tekst"]')[fokus]?.focus();
}

function oppdaterPanelStatus() {
  if (!valgt) return;
  const o = lager.oppgaver.get(valgt);
  if (!o || !synlig(o)) { lukkPanel(); return; }
  const s = $('p-status');
  if (s) s.textContent = `Status: ${statusTekst(o)}`;
  const b = $('p-ferdig');
  if (b) b.textContent = erFerdig(o) ? 'Åpne igjen' : 'Marker ferdig';
  // Sjekklista endret et annet sted (en annen på kontoret): tegnes på nytt når ingen skriver i den.
  const naa = JSON.stringify(o.data?.sjekkliste ?? null);
  if (naa !== sjekkVersjon && !$('p-sjekk')?.contains(document.activeElement) && !iKo('sjekk', valgt)) {
    sjekkVersjon = naa; sjekk = lesSjekkliste(o); sjekkGrunn = lesSjekkliste(o); tegnSjekk(valgt);
  }
  // Dag, tid og montør flyttet et annet sted (kalenderen, appen) mens panelet er åpent, og ikke rørt her: vis det nye.
  const iKoen = iKo('oppgave', valgt)?.felt ?? {}; // ikke lagret ennå: står som brukeren skrev
  if (panelVed) {
    const f = frist(o); const t = tidFor(o);
    const fersk = { frist: f ? isoDag(f) : '', fra: t.heleDagen ? '' : klokkeslett(t.fra), til: t.heleDagen || t.bareStart ? '' : klokkeslett(t.til), montor: tildeltTil(o) ?? '' };
    for (const [felt, inp] of [['frist', 'p-frist'], ['fra', 'p-fra'], ['til', 'p-til'], ['montor', 'p-montor']]) {
      const x = $(inp);
      if (x && !(felt in iKoen) && document.activeElement !== x && x.value === panelVed[felt] && fersk[felt] !== x.value && (felt !== 'montor' || x.querySelector(`option[value="${CSS.escape(fersk[felt])}"]`))) {
        x.value = fersk[felt]; panelVed[felt] = fersk[felt];
      }
    }
  }
  // Notatet endret i appen mens panelet er åpent, og ikke rørt her: vis det nye.
  const n = $('p-notat');
  if (n && !('notat' in iKoen) && document.activeElement !== n && panelVed && n.value === panelVed.notat && (o.data?.notat ?? '') !== n.value) {
    n.value = o.data?.notat ?? ''; panelVed.notat = n.value;
  }
}

// B2: ulagret tekst i jobbpanelet og i «Ny kunde»-dialogen.
let kundeDialogNy = false;
let lukkKundeDialog = null;
const PANELFELT = { tekst: 'p-tekst', notat: 'p-notat', kunde: 'p-kunde', frist: 'p-frist', fra: 'p-fra', til: 'p-til', liste: 'p-liste' };
const sjekkTekst = (l) => JSON.stringify(rensSjekkliste(l).map((x) => [x.id, x.type, x.tekst, !!x.ferdig]));
function visPanelKo() {
  const slot = $('p-ulagret');
  if (!slot || !valgt) return;
  const type = ikkeLagret('oppgave', valgt) ? 'oppgave' : ikkeLagret('sjekk', valgt) ? 'sjekk' : null;
  const stopp = type && (koStoppet('oppgave', valgt) || koStoppet('sjekk', valgt));
  slot.replaceChildren(type
    ? el('p', { klasse: 'liten' }, ikkeLagretMerke(stopp ? (koStoppet('oppgave', valgt) ? 'oppgave' : 'sjekk') : type, valgt),
      stopp ? ` ${stopp} Trykk Lagre for å prøve igjen.` : ' Prøves igjen av seg selv når nettet er tilbake.') : '');
}
function visKundekortKo() {
  const kort = $('kundekort');
  const q = kort?.dataset.kunde && ikkeLagret('kunde', kort.dataset.kunde) ? iKo('kunde', kort.dataset.kunde) : null;
  for (const slot of kort?.querySelectorAll('[data-ulagret-felt]') ?? []) slot.replaceChildren(q && slot.dataset.ulagretFelt in q.e ? ikkeLagretMerke('kunde', kort.dataset.kunde) : '');
}
function registrerUlagretApp() {
  // M4 (jobb 1517): lagringer som feilet, står i køen i ui.js til de er lagret.
  registrerKoType('oppgave', {
    send: (id, d) => endreOppgave(id, d.e, d.base),
    slaa: (g, n) => ({ e: { ...g.e, ...n.e }, base: { ...n.base, ...g.base }, felt: { ...g.felt, ...n.felt } }),
  });
  registrerKoType('sjekk', {
    // Endret av en annen på kontoret siden vi hentet? Flett per linje (ingen av endringene går tapt).
    send: async (id, d) => {
      const info = {};
      const r = await endreOppgave(id, { sjekkliste: rensSjekkliste(flettSjekkliste(d.grunn, lesSjekkliste(lager.oppgaver.get(id)), d.lokal, info)) });
      return { r, info };
    },
    slaa: (g, n) => ({ grunn: g.grunn, lokal: n.lokal }), // eldste grunnlag, nyeste liste
  });
  registrerKoType('kunde', {
    send: (id, d) => endreKunde(id, d.e, d.base),
    slaa: (g, n) => ({ e: { ...g.e, ...n.e }, base: { ...n.base, ...g.base } }),
  });
  // Lista tegnes på nytt bare når noe faktisk står som ikke lagret eller ble lagret (ikke for hver sending).
  let forrigeKo = '';
  vedKoEndring(() => {
    visPanelKo(); visKundekortKo();
    const naa = [...lager.oppgaver.keys()].filter((id) => ikkeLagret('oppgave', id) || ikkeLagret('sjekk', id)).join();
    if (naa !== forrigeKo) { forrigeKo = naa; if (lager.bedrift) tegn(); }
  });
  registrerUlagret('jobb', {
    hent: () => {
      if (!valgt || !$('p-tekst') || !panelVed) return null;
      const na = panelVerdier();
      const sjekkEndret = sjekkTekst(sjekk) !== sjekkTekst(sjekkGrunn);
      return Object.keys(na).some((n) => na[n] !== panelVed[n]) || sjekkEndret
        ? { id: valgt, verdier: na, ...(sjekkEndret ? { sjekk: sjekk.map((x) => ({ ...x })), sjekkGrunn: sjekkGrunn.map((x) => ({ ...x })) } : {}) } : null;
    },
    lagre: async (d) => { if (valgt === d.id) { await lagrePanel(d.id); if (d.sjekk) await lagreSjekk(d.id); } },
    gjenopprett: (d) => {
      if (!lager.oppgaver.has(d.id)) return;
      aapnePanel(d.id);
      for (const [felt, inn] of [['tekst', 'p-tekst'], ['notat', 'p-notat'], ['kunde', 'p-kunde'], ['montor', 'p-montor'], ['frist', 'p-frist'], ['fra', 'p-fra'], ['til', 'p-til'], ['liste', 'p-liste']]) if ($(inn) && d.verdier[felt] !== panelVed?.[felt]) $(inn).value = d.verdier[felt];
      if (d.sjekk) { sjekk = d.sjekk; sjekkGrunn = d.sjekkGrunn; tegnSjekk(d.id); lagreSjekk(d.id); }
    },
  });
  // Hurtiglinja (B1/B2, jobb 1517): halvskrevet jobb.
  registrerUlagret('hurtiglinja', {
    hent: () => ($('hurtig-linje')?.value.trim() ? { tekst: $('hurtig-linje').value } : null),
    gjenopprett: (d) => { if ($('hurtig-linje') && !$('hurtig-linje').value) $('hurtig-linje').value = d.tekst; },
  });
  // Kundekortets felt (B1/B2, jobb 1517): skrevet, men ikke gått ut av feltet.
  registrerUlagret('kundekort', {
    hent: () => {
      const kort = $('kundekort');
      if (!kort || kort.hidden || !kort.dataset.kunde) return null;
      const e = {}; const base = {};
      for (const inp of kort.querySelectorAll('[data-kk-felt]')) if (inp.value !== inp._ved) { e[inp.dataset.kkFelt] = inp.value; base[inp.dataset.kkFelt] = inp._ved; }
      return Object.keys(e).length ? { id: kort.dataset.kunde, e, base } : null;
    },
    lagre: async (d) => {
      if ('navn' in d.e && !d.e.navn.trim()) throw new Error('Kunden må ha et navn.');
      await lagreMedKo('kunde', d.id, { e: d.e, base: d.base });
      // Lagret: feltene regnes ikke lenger som endret (ingen falsk F5-advarsel, ingen ny lagring ved blur).
      const kort = $('kundekort');
      if (kort?.dataset.kunde === d.id) for (const inp of kort.querySelectorAll('[data-kk-felt]')) if (inp.dataset.kkFelt in d.e && inp.value === d.e[inp.dataset.kkFelt]) inp._ved = inp.value;
    },
    gjenopprett: async (d) => {
      if (!lager.kunder.has(d.id)) return;
      if ('navn' in d.e && !d.e.navn.trim()) { delete d.e.navn; if (!Object.keys(d.e).length) return; }
      await lagreMedKo('kunde', d.id, { e: d.e, base: d.base }).catch(() => {}); // feiler det, står det i køen
      gaaTil({ type: 'kunde', id: d.id });
    },
  });
  registrerUlagret('mal', {
    hent: malUtkastUlagret,
    lagre: lagreMalUtkast,
    gjenopprett: (d) => { gaaTil({ type: 'skjemaer' }); settMalUtkast(d); },
  });
  registrerUlagret('kunde', {
    hent: () => {
      if (!kundeDialogNy || !$('dialog').open || !$('k-navn')) return null;
      const v = { navn: $('k-navn').value, adresse: $('k-adresse').value, telefon: $('k-telefon').value, epost: $('k-epost').value, notater: $('k-notater').value };
      return Object.values(v).some((x) => x.trim()) ? v : null;
    },
    lagre: async (v) => {
      if (!v.navn.trim() || !$('k-navn')) throw new Error('Kunden må ha et navn.');
      const k = await nyKunde(v);
      lukkKundeDialog?.(k); // dialogen lukkes, så kunden ikke kan lages to ganger
    },
    gjenopprett: async (v) => {
      const lovende = kundeDialog();
      for (const [felt, inn] of [['navn', 'k-navn'], ['adresse', 'k-adresse'], ['telefon', 'k-telefon'], ['epost', 'k-epost'], ['notater', 'k-notater']]) if ($(inn)) { $(inn).value = v[felt]; if (v[felt]) merkSkrevet($(inn)); }
      lovende.then((k) => { if (k) gaaTil({ type: 'kunde', id: k.id }); });
    },
  });
}

function lukkPanel() {
  lukkDokPanel();
  valgt = null;
  $('panel').hidden = true;
  $('hoved').classList.remove('med-panel');
  document.querySelectorAll('.rad.valgt, .tavlekort.valgt, .kal-jobb.valgt').forEach((r) => r.classList.remove('valgt'));
}

function panelVerdier() {
  return { tekst: $('p-tekst').value, notat: $('p-notat').value, kunde: $('p-kunde').value, montor: $('p-montor').value, frist: $('p-frist').value, fra: $('p-fra').value, til: $('p-til').value, liste: $('p-liste').value };
}

// Lagringene går i kø. Hva som er endret, regnes ut med en gang (øyeblikksbilde), så et bytte til en annen jobb
// mens forrige lagring pågår, verken mister endringen eller sammenligner mot feil jobb (K8).
let panelKo = Promise.resolve();
function lagrePanel(id) {
  if (valgt !== id || !$('p-tekst')) return panelKo;
  const na = panelVerdier();
  const v = panelVed ?? {};
  const e = {};
  let tidFeil = null;
  let datoFeil = null;
  // K1: halvt årstall eller halvtømt felt lagres ikke (datoen regnes som ulagret til den er rettet).
  if ($('p-frist').validity.badInput || (na.frist && !gyldigDato(na.frist))) { datoFeil = 'Skriv hele datoen med fire siffer i året.'; na.frist = v.frist; }
  if (na.tekst !== v.tekst) e.tekst = na.tekst;
  if (na.notat !== v.notat) e.notat = na.notat;
  if (na.kunde !== v.kunde) e.kundeId = na.kunde || null;
  if (na.frist !== v.frist) e.frist = fraIsoDag(na.frist);
  if (na.liste !== v.liste && na.liste !== '__ny') e.liste = na.liste;
  if (na.fra !== v.fra || na.til !== v.til) {
    const t = tidFraSkjema(na.fra, na.til);
    // Halvferdig klokkeslett (f.eks. bare slutt, eller slutt før start): ikke lagre tiden ennå, si fra.
    // Klokkeslett uten dag vises ingen steder: krev dagen først.
    if (!t.feil && t.tidFra != null && !na.frist) t.feil = 'Velg dag først, så klokkeslett.';
    // Tiden regnes som ulagret (na = som før), så den lagres når den er rettet.
    if (t.feil) { tidFeil = t.feil; na.fra = v.fra; na.til = v.til; }
    else { e.tidFra = t.tidFra; e.tidTil = t.tidTil; }
  }
  const montorEndret = na.montor !== v.montor;
  const feltFeil = datoFeil ?? tidFeil;
  if (feltFeil && !Object.keys(e).length && !montorEndret) { vis(feltFeil, { feil: true, ms: 6000 }); return panelKo; }
  const venter = !!iKo('oppgave', id);
  if (!Object.keys(e).length && !montorEndret && !venter) return panelKo;
  panelVed = na;
  // Feltene som er endret (det som vises igjen om lagringen feiler og jobben åpnes på nytt).
  const felt = Object.fromEntries(Object.keys(PANELFELT).filter((f) => na[f] !== v[f] && na[f] !== '__ny').map((f) => [f, na[f]]));
  // Valgt montør leses nå: panelVed (= na) kan bli endret på stedet av en oppfriskning mens lagringen står i kø.
  const nyMontor = na.montor || null;
  panelKo = panelKo.then(async () => {
    let tildelFeil = null;
    const ok = await gjor(async () => {
      // Bare feltene brukeren har endret i panelet: det andre har kanskje montøren endret i mellomtiden (K8).
      // Med verdiene feltene hadde da du begynte (jobb 1515, M1): en annens tekst i mellomtiden tas vare på, ikke skrevet over.
      // M4 (jobb 1517): feiler det, står endringen i køen (vises som «Ikke lagret» og prøves igjen når nettet er tilbake).
      const r = Object.keys(e).length || venter ? await lagreMedKo('oppgave', id, Object.keys(e).length ? { e, base: { tekst: v.tekst, notat: v.notat }, felt } : null) : null;
      const samtidig = !!samtidigEndret(r);
      // K4: jobben er lagret selv om tildelingen feiler; si det, og la valgt montør stå (neste «Lagre» prøver igjen).
      if (montorEndret) { try { await tildel(id, nyMontor); } catch (f) { console.error(f); tildelFeil = f; } }
      if (tildelFeil) { vis('Jobben er lagret, men ikke tildelt. Montøren står valgt i lista, men er ikke tildelt ennå: trykk Lagre for å prøve igjen.', { feil: true, ms: 10_000 }); return true; }
      // Halvferdig klokkeslett: resten er lagret, men si fra om tiden (ikke skjul det bak «Lagret.»).
      if (feltFeil) vis(`Lagret, men ikke ${datoFeil ? 'datoen' : 'klokkeslettet'}: ${feltFeil}`, { feil: true, ms: 6000 }); else if (samtidig) visSamtidig('oppgave'); else vis('Lagret.', { ms: 2500 });
      return true;
    });
    // Feilet: tekstfeltene står i køen; montøren regnes som ulagret igjen (neste endring eller «Lagre» prøver på nytt).
    if (!ok && valgt === id && panelVed === na && montorEndret) panelVed = { ...na, montor: v.montor };
    else if (tildelFeil && valgt === id) { panelVed = { ...panelVed, montor: v.montor ?? '' }; if ($('p-montor') && document.activeElement !== $('p-montor')) $('p-montor').value = nyMontor ?? ''; }
    const topp = valgt === id ? document.querySelector('#panel .panel-topp .listemerke') : null;
    if (ok && topp && 'liste' in e) topp.replaceChildren(el('span', { klasse: 'prikk', style: `background:${listeFarge(na.liste)}` }), na.liste || 'Innboks');
  });
  return panelKo;
}

async function slett(id) {
  await gjor(async () => {
    await slettOppgave(id);
    lukkPanel();
    vis('Oppgaven er slettet.', { angre: () => angreSlettOppgave(id), ms: 15_000 }); // K4: god tid til Angre
  });
}

// ---------------------------------------------------------------- kunder

function tegnKundekort(k) {
  const kort = $('kundekort');
  const les = !lager.kanEndre;
  // Tegnes kortet på nytt (henting) mens noe er skrevet og ikke lagret: det skrevne og markøren blir stående (jobb 1517).
  const gamle = {};
  if (kort.dataset.kunde === k.id) {
    for (const x of kort.querySelectorAll('[data-kk-felt]')) {
      if (x.value !== x._ved || document.activeElement === x) gamle[x.dataset.kkFelt] = { verdi: x.value, ved: x._ved, fokus: document.activeElement === x, a: x.selectionStart, b: x.selectionEnd };
    }
  }
  kort.dataset.kunde = k.id;
  const venter = iKo('kunde', k.id)?.e ?? {}; // M4: lagring som feilet – vises igjen og prøves på nytt
  let fokus = null;
  // Feltene endres rett i kortet (som i prototypen) og lagres når du går ut av feltet – bare feltet du endret (K8).
  const felt = (navn, nokkel, { type = 'text', flerlinje = false, plass = '' } = {}) => {
    const id = `kk-${nokkel}`;
    const inp = flerlinje ? el('textarea', { id, disabled: les, placeholder: plass, rows: '2', 'data-kk-felt': nokkel }) : el('input', { id, type, value: k[nokkel] ?? '', disabled: les, placeholder: plass, autocomplete: 'off', spellcheck: 'false', 'data-kk-felt': nokkel });
    if (flerlinje) inp.value = k[nokkel] ?? '';
    if (nokkel in venter) inp.value = venter[nokkel];
    // Verdien feltet hadde da du begynte å skrive (jobb 1515, M1): har en annen lagret noe annet siden, tas begge vare på.
    // (Står en feilet lagring i køen, er den utgangspunktet her; køen har grunnlaget fra før.)
    inp._ved = inp.value;
    const g = gamle[nokkel];
    if (g) { inp.value = g.verdi; inp._ved = g.ved; if (g.fokus) fokus = () => { inp.focus(); try { inp.setSelectionRange(g.a, g.b); } catch { /* */ } }; }
    inp.addEventListener('change', () => gjor(async () => {
      const ved = inp._ved;
      if (inp.value === ved) return;
      if (nokkel === 'navn' && !inp.value.trim()) { inp.value = ved; throw new Error('Kunden må ha et navn.'); }
      inp._ved = inp.value; // feiler lagringen, står den i køen (vises som «Ikke lagret» og prøves igjen)
      const r = await lagreMedKo('kunde', k.id, { e: { [nokkel]: inp.value }, base: { [nokkel]: ved } });
      if (inp._ved === inp.value && r?.[nokkel] != null) inp._ved = r[nokkel];
      if (samtidigEndret(r)) visSamtidig('kunde'); else vis('Kunden er lagret.', { ms: 2500 });
    }));
    return el('div', { klasse: `kk-felt${flerlinje ? ' bred' : ''}` }, el('label', { for: id }, navn, ' ', el('span', { 'data-ulagret-felt': nokkel })), inp);
  };
  kort.replaceChildren(
    el('div', { klasse: 'kk-rutenett' },
      felt('Navn', 'navn'),
      felt('Adresse', 'adresse', { plass: 'Legg til adresse' }),
      felt('Telefon', 'telefon', { type: 'tel', plass: 'Legg til telefon' }),
      felt('E-post', 'epost', { type: 'email', plass: 'Legg til e-post' }),
      felt('Notater (vises i appen)', 'notater', { flerlinje: true, plass: 'F.eks. parkering, hvem som er hjemme' })),
    el('div', { klasse: 'kk-knapper' }, ...kundeTillegg(k), koderEl(k.id), registrerKnapp({ kundeId: k.id }), el('span', { klasse: 'fyll' }),
      lager.kanSlette ? el('button', { type: 'button', klasse: 'knapp fare liten-knapp', tekst: 'Slett kunde', onclick: () => slettKundeNaa(k) }) : null));
  kort.hidden = false;
  visKundekortKo();
  fokus?.();
}

async function slettKundeNaa(k) {
  if (!(await bekreft(`Slette kunden «${k.navn}»?`, 'Kunden kan gjenopprettes i 30 dager under «Slettet».', 'Slett'))) return;
  await gjor(async () => {
    await slettKunde(k.id);
    gaaTil({ type: 'idag' });
    vis('Kunden er slettet.', { angre: () => angreSlettKunde(k.id) });
  });
}

function kundeDialog(k = null, forslagNavn = '') {
  return new Promise((ferdig0) => {
    kundeDialogNy = !k;
    const ferdig = (v) => { kundeDialogNy = false; lukkKundeDialog = null; ferdig0(v); };
    lukkKundeDialog = (v) => { d.close(); ferdig(v); };
    const d = $('dialog');
    const inn = (id, navn, verdi, type = 'text') => [el('label', { for: id, tekst: navn }), el('input', { id, type, value: verdi ?? '', autocomplete: 'off', spellcheck: 'false' })];
    const notat = el('textarea', { id: 'k-notater' }); notat.value = k?.notater ?? '';
    const skjema = el('form', { method: 'dialog', autocomplete: 'off', 'data-skjema': k ? 'endre-kunde' : 'ny-kunde' },
      el('h2', { tekst: k ? 'Endre kunde' : 'Ny kunde' }),
      ...inn('k-navn', 'Navn', k?.navn ?? forslagNavn),
      ...inn('k-adresse', 'Adresse', k?.adresse),
      ...inn('k-telefon', 'Telefon', k?.telefon, 'tel'),
      ...inn('k-epost', 'E-post', k?.epost, 'email'),
      el('label', { for: 'k-notater', tekst: 'Notat' }), notat,
      el('p', { klasse: 'feil', id: 'k-feil', hidden: true }),
      el('div', { klasse: 'knapper' },
        el('button', { type: 'submit', klasse: 'hoved', tekst: 'Lagre' }),
        el('button', { type: 'button', klasse: 'knapp', tekst: 'Avbryt', onclick: () => { d.close(); ferdig(null); } })));
    const les = () => ({
      navn: $('k-navn').value, adresse: $('k-adresse').value, telefon: $('k-telefon').value,
      epost: $('k-epost').value, notater: $('k-notater').value,
    });
    let ved = null;
    let sender = false;
    skjema.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (sender) return;
      sender = true;
      const knapp = skjema.querySelector('button[type=submit]');
      const knappTekst = knapp.textContent;
      knapp.disabled = true; knapp.textContent = 'Lagrer …'; // K1: tydelig ved tregt nett
      const verdier = les();
      // Endre: bare feltene som er endret i dialogen (resten kan være endret i appen i mellomtiden).
      const endret = k ? Object.fromEntries(Object.entries(verdier).filter(([n, v]) => v !== ved[n])) : verdier;
      try {
        const r = k ? await endreKunde(k.id, endret, ved) : await nyKunde(verdier);
        d.close(); ferdig(r);
        if (samtidigEndret(r)) visSamtidig('kunde'); else vis(k ? 'Kunden er lagret.' : 'Kunden er laget.', { ms: 3000 });
      } catch (f) { $('k-feil').textContent = feiltekst(f); $('k-feil').hidden = false; } finally { sender = false; knapp.disabled = false; knapp.textContent = knappTekst; }
    });
    d.replaceChildren(skjema);
    d.addEventListener('cancel', () => ferdig(null), { once: true });
    ved = les();
    d.showModal();
    $('k-navn').focus();
  });
}

// ---------------------------------------------------------------- hurtiglegg-til

let forslagValgt = 0;
let forslagListe = [];

function hurtigKontekst() {
  return { kunder: kundeListe(), montorer: montorListe(), idag: new Date() };
}

function tegnTolket() {
  const linje = $('hurtig-linje').value;
  const t = linje.trim() ? tolkHurtig(linje, hurtigKontekst()) : null;
  const brikker = [];
  if (t && !lager.sistHentet) {
    // Før første henting er lista tom: aldri «Ny kunde» eller «Fant ingen montør» da (jobb 2456).
    brikker.push(['Kundelista', lager.hentFeilet ? 'ikke hentet' : 'henter …']);
  } else if (t) {
    const std = standardFraVisning();
    if (t.kunde) brikker.push(['Kunde', t.kunde.navn]);
    else if (t.ukjentKunde) brikker.push(['Ny kunde', t.ukjentKunde]);
    else if (t.flereKunder.length) brikker.push(['Flere kunder passer', t.flereKunder.map((k) => k.navn).join(', ')]);
    else if (std.kundeId) brikker.push(['Kunde', lager.kunder.get(std.kundeId)?.navn]);
    if (t.montor) brikker.push(['Montør', t.montor.navn]);
    else if (t.ukjentMontor) brikker.push(['Fant ingen montør', t.ukjentMontor]);
    else if (t.flereMontorer.length) brikker.push(['Flere montører passer', t.flereMontorer.map((m) => m.navn).join(', ')]);
    else if (std.medlemId) brikker.push(['Montør', montor(std.medlemId)?.navn]);
    const helligdag = t.frist ? helligdagNavn(t.frist) : null;
    if (t.frist) brikker.push(['Frist', helligdag ? `${datoKort(t.frist)} – ${helligdag}` : datoKort(t.frist), helligdag ? ' helligdag' : '']);
    else if (std.frist) brikker.push(['Frist', datoKort(std.frist)]);
  }
  $('hurtig-tolket').replaceChildren(...brikker.map(([n, v, klasse = '']) => el('span', { klasse: `brikke${klasse}`, 'data-test': `tolket-${normaliser(n).replace(/\s+/g, '-')}`, tekst: `${n}: ${v}` })));
}

/** Det visningen gir av seg selv (som i Todoist): kundesiden → kunden, montør → montøren, I dag → i dag. */
function standardFraVisning() {
  return {
    kundeId: visning.type === 'kunde' ? visning.id : null,
    medlemId: visning.type === 'montor' ? visning.id : null,
    frist: visning.type === 'idag' ? idag() : null,
    liste: visning.type === 'liste' ? visning.navn : '',
  };
}

function tegnForslag() {
  const inp = $('hurtig-linje');
  const ord = ordVedMarkor(inp.value, inp.selectionStart ?? inp.value.length);
  const ul = $('forslag');
  if (!ord) { ul.hidden = true; forslagListe = []; return; }
  const q = normaliser(ord.ord.replace(/_/g, ' '));
  const kilde = ord.tegn === '#' ? kundeListe() : montorListe();
  forslagListe = kilde.filter((x) => !q || normaliser(x.navn).split(/[\s\-,.]+/).some((w) => w.startsWith(q)) || normaliser(x.navn).startsWith(q)).slice(0, 8);
  if (lager.sistHentet && ord.tegn === '#' && q && !forslagListe.some((k) => normaliser(k.navn) === q)) forslagListe.push({ ny: true, navn: ord.ord.replace(/_/g, ' ') });
  if (!forslagListe.length) { ul.hidden = true; return; }
  forslagValgt = Math.min(forslagValgt, forslagListe.length - 1);
  ul.replaceChildren(...forslagListe.map((x, n) => el('li', {
    role: 'option', 'aria-selected': n === forslagValgt ? 'true' : 'false',
    tekst: x.ny ? `+ Ny kunde «${x.navn}»` : `${ord.tegn === '#' ? '👤' : '👷'} ${x.navn}${x.adresse ? ` – ${x.adresse}` : ''}`,
    onmousedown: (e) => { e.preventDefault(); velgForslag(n); },
  })));
  ul.hidden = false;
}

function velgForslag(n) {
  const inp = $('hurtig-linje');
  const ord = ordVedMarkor(inp.value, inp.selectionStart ?? inp.value.length);
  const x = forslagListe[n];
  if (!ord || !x) return;
  const inn = `${ord.tegn}${somOrd(x.navn)} `;
  inp.value = inp.value.slice(0, ord.fra) + inn + inp.value.slice(ord.til).replace(/^\s+/, '');
  const pos = ord.fra + inn.length;
  inp.setSelectionRange(pos, pos);
  $('forslag').hidden = true; forslagListe = []; forslagValgt = 0;
  tegnTolket();
}

// Enter mens forrige linje lagres: linja venter i kø (feltet tømmes med en gang, så samme linje sendes aldri to ganger).
let hurtigKo = Promise.resolve();
function leggTil() {
  const inp = $('hurtig-linje');
  const linje = inp.value;
  if (!linje.trim()) return hurtigKo;
  if (!lager.sistHentet) return ventPaaLista();
  inp.value = '';
  tegnTolket();
  hurtigKo = hurtigKo.then(() => leggTilNaa(linje)).catch((e) => console.error(e));
  return hurtigKo;
}

// Jobb 2456: linja tolkes aldri mot en kundeliste som ikke er hentet (ellers «Lage ny kunde?» for en som finnes).
// Teksten står i feltet mens vi venter, så den går ikke tapt ved utlogging eller uten nett.
let venterPaaLista = false;
async function ventPaaLista() {
  if (venterPaaLista) return;
  venterPaaLista = true;
  const inp = $('hurtig-linje');
  const linje = inp.value;
  const bedrift = lager.bedrift?.id;
  const her = JSON.stringify(standardFraVisning());
  vis('Henter kundelista …');
  try { await hentEndringer(); } catch (e) { console.error(e); } finally { venterPaaLista = false; }
  if (!bedrift || lager.bedrift?.id !== bedrift) return; // logget ut eller byttet bedrift mens vi ventet
  tegnTolket();
  if (!lager.sistHentet) return vis('Kundelista er ikke hentet ennå, så linja er ikke lagt til. Teksten står i feltet – prøv igjen når du har nett.', { feil: true });
  // Skrevet videre eller byttet side mens vi ventet: ikke send noe annet enn det brukeren trykket Enter på.
  if (inp.value !== linje || JSON.stringify(standardFraVisning()) !== her) return vis('Kundelista er hentet. Se over linja og trykk Enter.');
  return leggTil();
}

async function leggTilNaa(linje) {
  const inp = $('hurtig-linje');
  // Avbrutt eller feil: linja settes tilbake i feltet (hvis det er tomt), så ingenting skrevet går tapt.
  const tilbake = () => { if (!inp.value) { inp.value = linje; tegnTolket(); } };
  const t = tolkHurtig(linje, hurtigKontekst());
  const std = standardFraVisning();
  if (t.flereKunder.length || t.flereMontorer.length || t.ukjentMontor || !t.tekst) tilbake();
  if (t.flereKunder.length) return vis(`Flere kunder passer: ${t.flereKunder.map((k) => k.navn).join(', ')}. Skriv mer av navnet eller velg fra lista.`, { feil: true });
  if (t.flereMontorer.length) return vis(`Flere montører passer: ${t.flereMontorer.map((m) => m.navn).join(', ')}. Skriv mer av navnet.`, { feil: true });
  if (t.ukjentMontor) return vis(`Fant ingen montør «${t.ukjentMontor}».`, { feil: true });
  if (!t.tekst) return vis('Skriv hva som skal gjøres.', { feil: true });
  let kundeId = t.kunde?.id ?? null;
  if (t.ukjentKunde) {
    if (!(await bekreft(`Lage ny kunde «${t.ukjentKunde}»?`, 'Du kan fylle inn adresse og telefon nå eller senere.', 'Lag kunde', 'Avbryt'))) return tilbake();
    const k = await kundeDialog(null, t.ukjentKunde);
    if (!k) return tilbake();
    kundeId = k.id;
  } else if (!kundeId) kundeId = std.kundeId;
  const medlemId = t.montor?.medlem_id ?? std.medlemId;
  const f = t.frist ?? std.frist;
  // K7: datoordet traff en rød dag – si det, men flytt ikke dagen brukeren skrev.
  const rod = t.frist ? helligdagNavn(t.frist) : null;
  const obs = rod ? ` Merk: ${datoKort(t.frist)} er ${rod}.` : '';
  const ok = await gjor(async () => {
    const o = await nyOppgave({ tekst: t.tekst, kundeId, frist: f, medlemId, liste: std.liste });
    if (o.tildelFeil) { vis(`Oppgaven er lagt til, men kunne ikke tildeles: ${feiltekst(o.tildelFeil)}${obs}`, { feil: true }); return true; }
    vis(medlemId ? `Lagt til og tildelt ${montor(medlemId)?.navn}. Varsel sendes.${obs}` : `Lagt til.${obs}`, {
      angre: async () => { await slettOppgaveAngre(o.id); },
      ms: 10_000,
    });
    return true;
  });
  if (!ok) tilbake();
  inp.focus();
}

// «Angre» rett etter hurtiglegg-til: oppgaven slettes mykt (kan gjenopprettes under Slettet).
async function slettOppgaveAngre(id) {
  if (tildeltTil(lager.oppgaver.get(id))) await tildel(id, null);
  await slettOppgave(id);
}

function oppsettHurtig() {
  const inp = $('hurtig-linje');
  inp.addEventListener('input', () => { forslagValgt = 0; tegnForslag(); tegnTolket(); });
  inp.addEventListener('click', tegnForslag);
  // Lista kom mens noe sto i feltet: forhåndsvisningen og forslagene tegnes på nytt (jobb 2456).
  vedEndring(() => {
    if (!inp.value) return;
    tegnTolket();
    if (document.activeElement === inp) tegnForslag();
  });
  inp.addEventListener('blur', () => setTimeout(() => { $('forslag').hidden = true; }, 150));
  inp.addEventListener('keydown', (e) => {
    const aapen = !$('forslag').hidden && forslagListe.length;
    if (aapen && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault();
      forslagValgt = (forslagValgt + (e.key === 'ArrowDown' ? 1 : -1) + forslagListe.length) % forslagListe.length;
      tegnForslag();
    } else if (aapen && (e.key === 'Tab' || e.key === 'Enter')) {
      e.preventDefault(); velgForslag(forslagValgt);
    } else if (e.key === 'Escape') {
      if (aapen) e.preventDefault(); // første Escape lukker bare forslagene (ikke jobbpanelet)
      $('forslag').hidden = true;
    }
  });
  $('hurtig').addEventListener('submit', (e) => { e.preventDefault(); leggTil(); });

  document.addEventListener('keydown', (e) => {
    const t = e.target;
    if (e.key.toLowerCase() !== 'q' || e.metaKey || e.ctrlKey || e.altKey) return;
    if (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement || $('dialog').open) return;
    if ($('hurtig').hidden || $('hoved').hidden) return;
    e.preventDefault(); inp.focus();
  });
}

// Escape (jobb 1452): lukker jobbpanelet. Dialoger lukker seg selv (Escape gjelder bare dialogen), et drag avbrytes av nettleseren,
// og ulagret tekst i panelet lagres først, så lukkes panelet. Feiler lagringen, blir panelet stående (teksten er ikke tapt).
function oppsettEscape() {
  document.addEventListener('keydown', async (e) => {
    if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing) return;
    if (document.querySelector('dialog[open]') || drarNaa) return;
    const t = e.target;
    // Egne Escape-bruk: hurtiglinjas forslag og søkefelt (forslagslista lukkes først).
    if (t?.id === 'hurtig-linje' && !$('forslag').hidden) return;
    if (t?.closest?.('#panel') == null && t instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) && t.id !== 'hurtig-linje') return;
    if ($('panel').hidden) return;
    const id = valgt;
    if (id) {
      e.preventDefault();
      await lagrePanel(id);
      if (valgt !== id) return; // byttet jobb mens vi lagret
      if (samleUlagret().jobb) return; // lagringen feilet eller tiden er halvferdig: la panelet stå, meldingen er vist
      const kortet = document.querySelector(`.tavlekort[data-oppgave="${CSS.escape(id)}"]`);
      lukkPanel();
      if (kortet?.isConnected) kortet.focus();
    } else if (!harUlagretTekst()) { e.preventDefault(); lukkDokPanel(); }
  });
}

function oppsettSok() {
  let forrige = null;
  $('sok').addEventListener('input', () => {
    sokTekst = $('sok').value.trim();
    visMeny(false);
    if (sokTekst) {
      if (visning.type !== 'sok') forrige = visning;
      visning = { type: 'sok' };
    } else if (visning.type === 'sok') visning = forrige ?? { type: 'idag' };
    tegn();
  });
}

// ---------------------------------------------------------------- start

async function start() {
  settOppKundeside({ tegn, gaaTil, lukkOppgavePanel: () => { valgt = null; } });
  settOppTtKunder({ tegn, gaaTil });
  settOppTtp({ tegn, gaaTil });
  settOppTtFra({ tegn });
  settOppAktivering({ tegn }); // jobb 1919
  oppsettTema();
  oppsettEscape();
  oppsettInnlogging();
  oppsettHurtig();
  oppsettSok();
  oppsettMeny();
  settOppSkjemaer(tegn);
  settOppKalender({ aapnePanel, valgt: () => valgt, montorer: montorListe, kunder: kundeListe, tegn, tegnSnart });
  settOppMontorer({ tegn });
  settOppMl({ tegn, gaaTil, romkart: romkartForslagFor });
  settOppAvvik({ tegn, gaaTil });
  settOppTotrinn({ tegn, loggUt: () => loggUt(), videre: () => etterInnlogging() });
  // B3 (jobb 1355): varselet til montøren gikk ikke (nett, 403, 5xx). Jobben er lagret; det prøves igjen ved neste henting.
  vedPushFeil((hvem, _e, endelig) => vis(endelig ? `Varselet til ${hvem} gikk ikke. Jobben er lagret og vises i appen, men det kom ikke varsel på telefonen.` : `Jobben er lagret. Varselet til ${hvem} ble ikke sendt nå – det går ved neste forsøk.`, { ms: 10_000 }));
  registrerUlagretApp();
  registrerTtpUlagret();
  // Ulagrede endringer i en materialliste (bare i minnet): spør før fanen lukkes eller lastes på nytt.
  // Jobb 1517: også alt annet med skrevet tekst (registrerUlagret), lagringer som feilet, og tekst som venter på ny innlogging.
  window.addEventListener('beforeunload', (e) => { if (harUlagret() || harUlagretTekst() || harUlagretTtp() || bevart) { e.preventDefault(); e.returnValue = ''; } });
  vaktDialog($('dialog'));
  registrerDialog('liste', () => { if (lager.kanEndre) { gaaTil({ type: 'tavle' }); lagListe(); } });
  startTidsvakt();
  lesAktiveringFraAdressen(); // jobb 1808: ?tripletex=aktiver|koblet|feil fra serveren, bare i minnet
  const o = hentOkt();
  if (o) {
    const g = utloptGrunn();
    if (g) return loggUt(g);
    try { await etterKode(); return; } catch (e) { console.error(e); return loggUt('borte'); }
  }
  visInnlogging();
}

// Lys / mørk / som maskinen. Bare valget lagres (ingen kundedata): localStorage «ehk-tema».
function oppsettTema() {
  const TEKST = { auto: '◐ Tema: som maskinen', lys: '☀︎ Tema: lys', mork: '☾ Tema: mørk' };
  let valg = 'auto';
  try { valg = localStorage.getItem('ehk-tema') || 'auto'; } catch { /* */ }
  const bruk = () => {
    document.documentElement.dataset.tema = valg;
    for (const b of document.querySelectorAll('[data-tema-knapp]')) b.textContent = TEKST[valg] ?? TEKST.auto;
  };
  for (const b of document.querySelectorAll('[data-tema-knapp]')) {
    b.addEventListener('click', () => {
      valg = { auto: 'lys', lys: 'mork', mork: 'auto' }[valg] ?? 'auto';
      try { if (valg === 'auto') localStorage.removeItem('ehk-tema'); else localStorage.setItem('ehk-tema', valg); } catch { /* */ }
      bruk();
    });
  }
  bruk();
}

start();
