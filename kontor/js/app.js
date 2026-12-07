// Elektrikerhjelpen Kontor – oversikten for installatør og kontor. All tekst settes med textContent (aldri innerHTML med data).
import { SERVER } from './config.js';
import {
  hentOkt, sendKode, bekreftKode, loggUtServer, merkAktiv, utloptGrunn, vedUtlogget,
} from './api.js';
import {
  lager, vedEndring, tom, mineBedrifter, velgBedrift, sjekkTilgangIgjen, hentEndringer, HENT_HVERT_MS, ANGRE_DAGER,
  status, erFerdig, tildeltTil, frist, synlig, frigjort, antallAapne, montor,
  nyKunde, endreKunde, slettKunde, angreSlettKunde,
  nyOppgave, endreOppgave, settFerdig, slettOppgave, angreSlettOppgave, tildel, kvitterFrigjort,
} from './data.js';
import { tolkHurtig, ordVedMarkor, somOrd, normaliser } from './hurtig.js';
import {
  settOpp as settOppKundeside, kundeTillegg, faner, skjemaFane, bildeFane, tripletexFane, kunderVisning, godkjenningVisning, malerVisning,
  lukkDokPanel, oppdaterDokPanel,
} from './kundeside.js';
import { hentTripletex, tomFiler, hentSendinger, tilGodkjenning, synligeMaler } from './dok.js';
import { harNivaa } from './data.js';
import { dagStart, fraSekunder } from './flett.js';
import {
  $, el, DAG, DAG_LANG, MND, MND_LANG, idag, pluss, sammeDag, p2, klokke, datoKort, datoLang, tidKort, isoDag, fraIsoDag,
  vis, feiltekst, gjor, bekreft,
} from './ui.js';

// ---------------------------------------------------------------- innlogging og økt

let hentTimer = null;
let tidTimer = null;
let runde = 0;

async function loggUt(grunn) {
  clearInterval(hentTimer); clearInterval(tidTimer);
  // Skjul og tøm skjermen med en gang (før nettkallet), så ingen kundedata står igjen på en felles PC.
  $('hoved').hidden = true; $('velg').hidden = true;
  for (const id of ['liste', 'kundekort', 'panel', 'nav-kunder', 'nav-montorer', 'nav-visninger', 'nav-dok', 'dialog']) $(id).replaceChildren();
  if ($('dialog').open) $('dialog').close();
  if ($('dialog-bekreft').open) $('dialog-bekreft').close();
  tom();
  tomFiler();
  await loggUtServer();
  // Ny lasting tømmer alt i minnet. Grunnen står i adressen (ikke data).
  location.replace(location.pathname + (grunn ? `?ut=${grunn}` : ''));
}

function visInnlogging() {
  $('hoved').hidden = true; $('velg').hidden = true; $('innlogging').hidden = false;
  $('testmerke').hidden = !SERVER.test;
  const grunn = new URLSearchParams(location.search).get('ut');
  const tekst = { tid: 'Du ble logget ut etter 8 timer.', stille: 'Du ble logget ut etter 30 minutter uten bruk.', borte: 'Innloggingen gikk ut. Logg inn igjen.', tilgang: 'Du har ikke tilgang til bedriften lenger.' }[grunn];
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
      await etterInnlogging();
    } catch (e) {
      feil(e.status === 400 || e.status === 403 ? 'Feil eller utløpt kode. Prøv igjen, eller be om en ny.' : feiltekst(e));
    } finally { if (knapp) knapp.disabled = false; }
  });
  $('ny-epost').addEventListener('click', () => { $('skjema-kode').hidden = true; $('skjema-epost').hidden = false; $('epost').focus(); });
  for (const b of document.querySelectorAll('[data-loggut]')) b.addEventListener('click', () => loggUt());
}

function visIngenTilgang(andre) {
  $('innlogging').hidden = true; $('hoved').hidden = true; $('velg').hidden = false;
  $('velg-tittel').textContent = 'Ingen tilgang';
  $('velg-tekst').textContent = andre.length
    ? 'Nettsiden er for installatør og kontor. Montører og lærlinger bruker appen på telefonen.'
    : 'Kontoen er ikke med i en bedrift med Elektrikerhjelpen Kontor.';
  $('velg-liste').replaceChildren();
}

async function etterInnlogging() {
  let svar;
  try { svar = await mineBedrifter(); } catch (e) { if (e.status === 401) return loggUt('borte'); throw e; }
  const { bedrifter, andre } = svar;
  if (!bedrifter.length) return visIngenTilgang(andre);
  if (bedrifter.length === 1) return aapneBedrift(bedrifter[0], andre);
  $('innlogging').hidden = true; $('hoved').hidden = true; $('velg').hidden = false;
  $('velg-tittel').textContent = 'Velg bedrift';
  $('velg-tekst').textContent = '';
  $('velg-liste').replaceChildren(...bedrifter.map((m) => el('li', {},
    el('button', { type: 'button', klasse: 'knapp', tekst: `${m.bedrift_navn} · ${rolleNavn(m.rolle)}`, onclick: () => aapneBedrift(m, andre) }))));
}

const rolleNavn = (r) => ({ installator: 'Installatør', kontor: 'Kontor', montor: 'Montør', laerling: 'Lærling' }[r] ?? r);

async function aapneBedrift(m, andre = []) {
  try {
    await velgBedrift(m);
  } catch (e) {
    if (e.status === 403) return visIngenTilgang([...andre, m]);
    throw e;
  }
  $('innlogging').hidden = true; $('velg').hidden = true; $('hoved').hidden = false;
  $('testmerke2').hidden = !SERVER.test;
  $('bedrift-navn').textContent = `${lager.bedrift.navn} · ${rolleNavn(lager.tilgang.rolle)}${lager.kanEndre ? '' : ' (bare lesing)'}`;
  $('hurtig').hidden = !lager.kanEndre;
  $('ny-kunde').hidden = !lager.kanEndre;
  tegn();
  await gjor(() => hentEndringer());
  await gjor(async () => { await hentTripletex(); tegn(); });
  clearInterval(hentTimer);
  hentTimer = setInterval(async () => {
    const g = utloptGrunn();
    if (g) { loggUt(g); return; }
    runde++;
    try {
      if (runde % 4 === 0) {
        // Hvert minutt: er tilgangen fortsatt der (fjernet / rolle byttet til montør)? Ellers ut med en gang.
        if (!(await sjekkTilgangIgjen())) { loggUt('tilgang'); return; }
        $('hurtig').hidden = !lager.kanEndre;
        $('ny-kunde').hidden = !lager.kanEndre;
      }
      await hentEndringer({ medlemmer: runde % 4 === 0 });
      if (runde % 4 === 0) { await hentTripletex().catch(() => {}); tegn(); }
      oppdatertTid();
    } catch (e) { if (e.status !== 401) oppdatertTid(e); }
  }, HENT_HVERT_MS);
  oppdatertTid();
}

function oppdatertTid(feil) {
  const o = $('oppdatert');
  if (feil instanceof Error) { o.textContent = 'Får ikke kontakt med serveren – prøver igjen'; return; }
  if (lager.sistHentet) o.textContent = `Oppdatert ${klokke(lager.sistHentet)} ✓`;
}

function startTidsvakt() {
  for (const t of ['pointerdown', 'keydown', 'wheel', 'mousemove', 'touchstart']) {
    window.addEventListener(t, merkAktiv, { passive: true });
  }
  clearInterval(tidTimer);
  tidTimer = setInterval(() => { const g = utloptGrunn(); if (g) loggUt(g); }, 15_000);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    const g = utloptGrunn();
    if (g) { loggUt(g); return; }
    if (lager.bedrift) hentEndringer().then(oppdatertTid).catch(() => {});
  });
  vedUtlogget(() => loggUt('borte'));
}

// ---------------------------------------------------------------- visninger

let visning = { type: 'idag' };
let valgt = null; // oppgave-id i panelet
let sokTekst = '';

function gaaTil(v) {
  const nyKunde = v.type === 'kunde' && !(visning.type === 'kunde' && visning.id === v.id);
  visning = v;
  lukkPanel();
  $('melding').hidden = true; // en melding fra forrige side skal ikke stå igjen
  if (v.type !== 'sok') { sokTekst = ''; $('sok').value = ''; }
  tegn();
  // Kvitteringene fra Tripletex for kunden (hentes når kunden åpnes).
  if (nyKunde || v.fane === 'tripletex') hentSendinger(v.id).then(tegn).catch(() => {});
  if (v.type === 'godkjenning') {
    Promise.all([...new Set(tilGodkjenning().map((u) => u.kunde_id))].map((k) => hentSendinger(k).catch(() => {}))).then(tegn);
  }
}

function tegn() {
  if (!lager.bedrift) return;
  tegnSide();
  tegnInnhold();
  oppdaterPanelStatus();
  oppdaterDokPanel();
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

function navKnapp({ ikon, navn, antall, valgtNaa, onclick, slipp, varsel, testid }) {
  const b = el('button', { type: 'button', klasse: valgtNaa ? 'valgt' : '', onclick, 'data-test': testid },
    el('span', { tekst: ikon, 'aria-hidden': 'true' }), el('span', { klasse: 'navn', tekst: navn }),
    antall ? el('span', { klasse: `antall${varsel ? ' varsel' : ''}`, tekst: String(antall) }) : null);
  if (slipp && lager.kanEndre) gjorSlippbar(b, slipp);
  return el('li', {}, b);
}

function tegnSide() {
  const t = tellinger();
  const v = visning;
  $('nav-visninger').replaceChildren(...[
    navKnapp({ ikon: '📥', navn: 'Innboks', antall: t.innboks, varsel: t.frigjort > 0, valgtNaa: v.type === 'innboks', onclick: () => gaaTil({ type: 'innboks' }), testid: 'nav-innboks' }),
    navKnapp({ ikon: '📅', navn: 'I dag', antall: t.idag, valgtNaa: v.type === 'idag', onclick: () => gaaTil({ type: 'idag' }), slipp: (id) => flyttFrist(id, idag()), testid: 'nav-idag' }),
    navKnapp({ ikon: '🗓️', navn: 'Kommende', antall: t.kommende, valgtNaa: v.type === 'kommende', onclick: () => gaaTil({ type: 'kommende' }), testid: 'nav-kommende' }),
    navKnapp({ ikon: '✅', navn: 'Ferdig siste 7 dager', antall: t.ferdig, valgtNaa: v.type === 'ferdig', onclick: () => gaaTil({ type: 'ferdig' }), testid: 'nav-ferdig' }),
    lager.kanSlette ? navKnapp({ ikon: '🗑️', navn: 'Slettet (angre)', valgtNaa: v.type === 'slettet', onclick: () => gaaTil({ type: 'slettet' }), testid: 'nav-slettet' }) : null,
  ].filter(Boolean));
  const tilG = tilGodkjenning().length;
  $('nav-dok').replaceChildren(...[
    harNivaa('kontroller', 'se') ? navKnapp({ ikon: '📝', navn: 'Til godkjenning', antall: tilG, varsel: tilG > 0, valgtNaa: v.type === 'godkjenning', onclick: () => gaaTil({ type: 'godkjenning' }), testid: 'nav-godkjenning' }) : null,
    harNivaa('kontroller', 'se') ? navKnapp({ ikon: '🗂️', navn: 'Skjemamaler', antall: synligeMaler().length, valgtNaa: v.type === 'maler', onclick: () => gaaTil({ type: 'maler' }), testid: 'nav-maler' }) : null,
  ].filter(Boolean));
  $('nav-dok-tittel').hidden = !harNivaa('kontroller', 'se');
  const aapne = aapneOppgaverListe();
  $('nav-montorer').replaceChildren(...montorListe().map((m) => navKnapp({
    ikon: m.rolle === 'laerling' ? '🎓' : '👷',
    navn: m.rolle === 'laerling' ? `${m.navn} (lærling)` : m.navn,
    antall: aapne.filter((o) => tildeltTil(o) === m.medlem_id).length,
    valgtNaa: v.type === 'montor' && v.id === m.medlem_id,
    onclick: () => gaaTil({ type: 'montor', id: m.medlem_id }),
    slipp: (id) => flyttMontor(id, m.medlem_id),
    testid: `montor-${m.medlem_id}`,
  })));
  $('nav-kunder').replaceChildren(navKnapp({ ikon: '👥', navn: 'Alle kunder', antall: kundeListe().length, valgtNaa: v.type === 'kunder', onclick: () => gaaTil({ type: 'kunder' }), testid: 'nav-alle-kunder' }),
    ...kundeListe().map((k) => navKnapp({
    ikon: '👤',
    navn: k.adresse ? `${k.navn}, ${k.adresse.split(',')[0]}` : k.navn,
    antall: antallAapne(k.id),
    valgtNaa: v.type === 'kunde' && v.id === k.id,
    onclick: () => gaaTil({ type: 'kunde', id: k.id }),
    slipp: (id) => flyttKunde(id, k.id),
    testid: `kunde-${k.id}`,
  })));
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
    if (!rader.length) deler.push(el('div', { klasse: 'tom', tekst: 'Innboksen er tom.' }));
  } else if (v.type === 'idag') {
    tittel = 'I dag'; under = datoLang(i);
    const forfalt = aapne.filter((o) => frist(o) && frist(o) < i);
    const iDag = aapne.filter((o) => sammeDag(frist(o), i));
    if (forfalt.length) deler.push(gruppe('Forfalt', { klasse: 'forfalt' }), ...forfalt.map(oppgaveRad));
    deler.push(gruppe('I dag', { slipp: (id) => flyttFrist(id, i), testid: 'dag-0' }), ...iDag.map(oppgaveRad));
    if (!forfalt.length && !iDag.length) deler.push(el('div', { klasse: 'tom', tekst: 'Ingen oppgaver i dag.' }));
  } else if (v.type === 'kommende') {
    tittel = 'Kommende'; under = 'i dag og neste 14 dager';
    for (let n = 0; n <= 14; n++) {
      const d = pluss(i, n);
      deler.push(gruppe(n === 0 ? 'I dag' : n === 1 ? 'I morgen' : DAG_LANG[d.getDay()].replace(/^./, (c) => c.toUpperCase()),
        { dato: `${d.getDate()}. ${MND_LANG[d.getMonth()]}`, slipp: (id) => flyttFrist(id, d), testid: `dag-${n}` }));
      deler.push(...aapne.filter((o) => sammeDag(frist(o), d)).map(oppgaveRad));
    }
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
    deler.push(faner(k, fane));
    if (fane === 'skjema') deler.push(...skjemaFane(k));
    else if (fane === 'bilder') deler.push(...bildeFane(k));
    else if (fane === 'tripletex') deler.push(...tripletexFane(k));
    else {
      const alle = [...lager.oppgaver.values()].filter((o) => o.kunde_id === k.id && synlig(o));
      const ferdige = alle.filter(erFerdig).sort((a, b) => (status(b).tid?.getTime() ?? 0) - (status(a).tid?.getTime() ?? 0));
      deler.push(gruppe('Åpne oppgaver'), ...alle.filter((o) => !erFerdig(o)).sort(fristSort).map(oppgaveRad));
      if (ferdige.length) deler.push(gruppe('Ferdige'), ...ferdige.map(oppgaveRad));
    }
  } else if (v.type === 'kunder') {
    tittel = 'Alle kunder'; under = `${kundeListe().length}`;
    deler.push(...kunderVisning(kundeListe()));
  } else if (v.type === 'godkjenning') {
    tittel = 'Skjema til godkjenning'; under = 'levert av montørene';
    deler.push(...godkjenningVisning());
  } else if (v.type === 'maler') {
    tittel = 'Skjemamaler'; under = 'bedriftens maler';
    deler.push(...malerVisning());
  } else if (v.type === 'sok') {
    tittel = 'Søk'; under = `«${sokTekst}»`;
    const q = normaliser(sokTekst);
    const kunder = kundeListe().filter((k) => normaliser(`${k.navn} ${k.adresse ?? ''}`).includes(q));
    const oppg = [...lager.oppgaver.values()].filter((o) => synlig(o) && normaliser(o.tekst).includes(q))
      .sort((a, b) => Number(erFerdig(a)) - Number(erFerdig(b)) || fristSort(a, b));
    deler.push(gruppe(`Kunder (${kunder.length})`));
    deler.push(...kunder.map((k) => el('div', { klasse: 'rad', 'data-test': 'sok-kunde', onclick: () => gaaTil({ type: 'kunde', id: k.id }) },
      el('span', { 'aria-hidden': 'true', tekst: '👤' }),
      el('div', { klasse: 'midt' }, el('div', { klasse: 'tekst', tekst: k.navn }), el('div', { klasse: 'under', tekst: k.adresse || '' })),
      el('div', { klasse: 'hoyre' }, el('span', { klasse: 'brikke', tekst: `${antallAapne(k.id)} åpne` })))));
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
  $('hjelp-oppgave').hidden = ['kunder', 'godkjenning', 'maler'].includes(v.type) || (v.type === 'kunde' && (v.fane ?? 'oppgaver') !== 'oppgaver');
  liste.replaceChildren(...deler);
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
  const kundeTekst = k ? `# ${k.navn}${k.adresse ? `, ${k.adresse}` : ''}${synlig(k) ? '' : ' (slettet)'}` : '';
  rad.append(lager.kanEndre ? el('span', { klasse: 'grep', 'aria-hidden': 'true', title: 'Dra til en kunde, en montør eller en dag', tekst: '⠿' }) : '', hake,
    el('div', { klasse: 'midt' }, el('div', { klasse: 'tekst', tekst: o.tekst || '(uten tekst)' }), kundeTekst ? el('div', { klasse: 'under', tekst: kundeTekst }) : null),
    el('div', { klasse: 'hoyre' },
      f && !erFerdig(o) ? el('span', { klasse: `frist${forfalt ? ' forfalt' : ''}`, tekst: datoKort(f) }) : null,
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
document.addEventListener('dragstart', (e) => { draId = e.target?.dataset?.oppgave ?? null; });
document.addEventListener('dragend', () => { draId = null; document.querySelectorAll('.slipp').forEach((x) => x.classList.remove('slipp')); });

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
    vis(`Tildelt ${montor(medlemId)?.navn ?? 'montøren'}. Varsel er sendt.`, { angre: () => tildel(id, for_) });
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
function aapnePanel(id) {
  lukkDokPanel();
  valgt = id;
  const o = lager.oppgaver.get(id);
  if (!o) return lukkPanel();
  const p = $('panel');
  const les = !lager.kanEndre;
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
  const skjema = el('form', { id: 'p-skjema', autocomplete: 'off', onsubmit: (e) => { e.preventDefault(); lagrePanel(id); } },
    el('label', { for: 'p-tekst', tekst: 'Oppgave' }), el('input', { id: 'p-tekst', value: o.tekst ?? '', disabled: les, required: true }),
    el('label', { for: 'p-notat', tekst: 'Notat' }), (() => { const t = el('textarea', { id: 'p-notat', disabled: les }); t.value = o.data?.notat ?? ''; return t; })(),
    el('label', { for: 'p-kunde', tekst: 'Kunde' }), kundeValg,
    el('label', { for: 'p-montor', tekst: 'Montør' }), montorValg,
    el('label', { for: 'p-frist', tekst: 'Frist' }), el('input', { id: 'p-frist', type: 'date', value: f ? isoDag(f) : '', disabled: les }),
    el('div', { klasse: 'status', id: 'p-status', 'data-test': 'panel-status' }),
    el('div', { klasse: 'knapper' },
      les ? null : el('button', { type: 'submit', klasse: 'hoved', tekst: 'Lagre' }),
      les ? null : el('button', { type: 'button', klasse: 'knapp', id: 'p-ferdig', tekst: erFerdig(o) ? 'Åpne igjen' : 'Ferdig', onclick: () => fullfor(id, !erFerdig(o)).then(() => aapnePanel(id)) }),
      lager.kanSlette ? el('button', { type: 'button', klasse: 'knapp fare', tekst: 'Slett', onclick: () => slett(id) }) : null));
  const opprettet = fraSekunder(o.data?.opprettet);
  p.replaceChildren(
    el('button', { type: 'button', klasse: 'lenke lukk', tekst: 'Lukk', onclick: lukkPanel }),
    el('h2', { tekst: 'Oppgave' }),
    skjema,
    ...(opprettet ? [el('p', { klasse: 'liten', tekst: `Laget ${tidKort(opprettet)}` })] : []));
  panelVed = panelVerdier();
  p.hidden = false;
  $('hoved').classList.add('med-panel');
  oppdaterPanelStatus();
  document.querySelectorAll('.rad.valgt').forEach((r) => r.classList.remove('valgt'));
  document.querySelector(`.rad[data-oppgave="${CSS.escape(id)}"]`)?.classList.add('valgt');
}

function oppdaterPanelStatus() {
  if (!valgt) return;
  const o = lager.oppgaver.get(valgt);
  if (!o || !synlig(o)) { lukkPanel(); return; }
  const s = $('p-status');
  if (s) s.textContent = `Status: ${statusTekst(o)}`;
  const b = $('p-ferdig');
  if (b) b.textContent = erFerdig(o) ? 'Åpne igjen' : 'Ferdig';
}

function lukkPanel() {
  lukkDokPanel();
  valgt = null;
  $('panel').hidden = true;
  $('hoved').classList.remove('med-panel');
  document.querySelectorAll('.rad.valgt').forEach((r) => r.classList.remove('valgt'));
}

function panelVerdier() {
  return { tekst: $('p-tekst').value, notat: $('p-notat').value, kunde: $('p-kunde').value, montor: $('p-montor').value, frist: $('p-frist').value };
}

let lagrer = false;
async function lagrePanel(id) {
  if (lagrer) return;
  lagrer = true;
  const knapp = document.querySelector('#p-skjema button[type=submit]');
  if (knapp) knapp.disabled = true;
  try {
    await gjor(async () => {
      // Bare feltene brukeren har endret i panelet: det andre har kanskje montøren endret i mellomtiden (K8).
      const na = panelVerdier();
      const v = panelVed ?? {};
      const e = {};
      if (na.tekst !== v.tekst) e.tekst = na.tekst;
      if (na.notat !== v.notat) e.notat = na.notat;
      if (na.kunde !== v.kunde) e.kundeId = na.kunde || null;
      if (na.frist !== v.frist) e.frist = fraIsoDag(na.frist);
      if (Object.keys(e).length) await endreOppgave(id, e);
      if (na.montor !== v.montor) await tildel(id, na.montor || null);
      panelVed = na;
      vis('Lagret.', { ms: 3000 });
    });
  } finally {
    lagrer = false;
    if (knapp) knapp.disabled = false;
  }
}

async function slett(id) {
  await gjor(async () => {
    await slettOppgave(id);
    lukkPanel();
    vis('Oppgaven er slettet.', { angre: () => angreSlettOppgave(id) });
  });
}

// ---------------------------------------------------------------- kunder

function tegnKundekort(k) {
  const kort = $('kundekort');
  const felt = [['Adresse', k.adresse], ['Telefon', k.telefon], ['E-post', k.epost], ['Notat', k.notater]];
  kort.replaceChildren(
    el('dl', {}, ...felt.flatMap(([n, v]) => [el('dt', { tekst: n }), el('dd', { tekst: v || '–' })])),
    el('div', { klasse: 'knapper' },
      lager.kanEndre ? el('button', { type: 'button', klasse: 'knapp', tekst: 'Endre kunde', onclick: () => kundeDialog(k) }) : null,
      lager.kanSlette ? el('button', { type: 'button', klasse: 'knapp fare', tekst: 'Slett kunde', onclick: () => slettKundeNaa(k) }) : null),
    ...kundeTillegg(k));
  kort.hidden = false;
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
  return new Promise((ferdig) => {
    const d = $('dialog');
    const inn = (id, navn, verdi, type = 'text') => [el('label', { for: id, tekst: navn }), el('input', { id, type, value: verdi ?? '', autocomplete: 'off', spellcheck: 'false' })];
    const notat = el('textarea', { id: 'k-notater' }); notat.value = k?.notater ?? '';
    const skjema = el('form', { method: 'dialog', autocomplete: 'off' },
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
      knapp.disabled = true;
      const verdier = les();
      // Endre: bare feltene som er endret i dialogen (resten kan være endret i appen i mellomtiden).
      const endret = k ? Object.fromEntries(Object.entries(verdier).filter(([n, v]) => v !== ved[n])) : verdier;
      try {
        const r = k ? await endreKunde(k.id, endret) : await nyKunde(verdier);
        d.close(); ferdig(r); vis(k ? 'Kunden er lagret.' : 'Kunden er laget.', { ms: 3000 });
      } catch (f) { $('k-feil').textContent = feiltekst(f); $('k-feil').hidden = false; } finally { sender = false; knapp.disabled = false; }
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
  if (t) {
    const std = standardFraVisning();
    if (t.kunde) brikker.push(['Kunde', t.kunde.navn]);
    else if (t.ukjentKunde) brikker.push(['Ny kunde', t.ukjentKunde]);
    else if (t.flereKunder.length) brikker.push(['Flere kunder passer', t.flereKunder.map((k) => k.navn).join(', ')]);
    else if (std.kundeId) brikker.push(['Kunde', lager.kunder.get(std.kundeId)?.navn]);
    if (t.montor) brikker.push(['Montør', t.montor.navn]);
    else if (t.ukjentMontor) brikker.push(['Fant ingen montør', t.ukjentMontor]);
    else if (t.flereMontorer.length) brikker.push(['Flere montører passer', t.flereMontorer.map((m) => m.navn).join(', ')]);
    else if (std.medlemId) brikker.push(['Montør', montor(std.medlemId)?.navn]);
    if (t.frist) brikker.push(['Frist', datoKort(t.frist)]);
    else if (std.frist) brikker.push(['Frist', datoKort(std.frist)]);
  }
  $('hurtig-tolket').replaceChildren(...brikker.map(([n, v]) => el('span', { klasse: 'brikke', 'data-test': `tolket-${normaliser(n).replace(/\s+/g, '-')}`, tekst: `${n}: ${v}` })));
}

/** Det visningen gir av seg selv (som i Todoist): kundesiden → kunden, montør → montøren, I dag → i dag. */
function standardFraVisning() {
  return {
    kundeId: visning.type === 'kunde' ? visning.id : null,
    medlemId: visning.type === 'montor' ? visning.id : null,
    frist: visning.type === 'idag' ? idag() : null,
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
  if (ord.tegn === '#' && q && !forslagListe.some((k) => normaliser(k.navn) === q)) forslagListe.push({ ny: true, navn: ord.ord.replace(/_/g, ' ') });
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
  inp.value = '';
  tegnTolket();
  hurtigKo = hurtigKo.then(() => leggTilNaa(linje)).catch((e) => console.error(e));
  return hurtigKo;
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
  const ok = await gjor(async () => {
    const o = await nyOppgave({ tekst: t.tekst, kundeId, frist: f, medlemId });
    if (o.tildelFeil) { vis(`Oppgaven er lagt til, men kunne ikke tildeles: ${feiltekst(o.tildelFeil)}`, { feil: true }); return true; }
    vis(medlemId ? `Lagt til og tildelt ${montor(medlemId)?.navn}. Varsel er sendt.` : 'Lagt til.', {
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

function oppsettSok() {
  let forrige = null;
  $('sok').addEventListener('input', () => {
    sokTekst = $('sok').value.trim();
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
  oppsettTema();
  oppsettInnlogging();
  oppsettHurtig();
  oppsettSok();
  $('ny-kunde').addEventListener('click', async () => { const k = await kundeDialog(); if (k) gaaTil({ type: 'kunde', id: k.id }); });
  startTidsvakt();
  const o = hentOkt();
  if (o) {
    const g = utloptGrunn();
    if (g) return loggUt(g);
    try { await etterInnlogging(); return; } catch (e) { console.error(e); return loggUt('borte'); }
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
