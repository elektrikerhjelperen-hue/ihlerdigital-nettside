// Sluttkontroll (montering) og befaringssjekkliste: dialogen montøren fyller ut, «Ferdig» som krever kontrollen
// (eller en begrunnelse), og PDF til kunden.
import { $, el, vis as melding, feiltekst, bekreft, lastNedFil, ikon } from './ui.js';
import { meldPa } from './ulagret.js';
import { kreverSluttkontroll } from './typer.js';
import { S, kanSe, kanPlanlegge, medlem, visningsnavn, hentMaler, malerIMinnet, hentSjekklister, lagreSjekkliste, fullforSjekkliste, merkFerdig, hentKunde, hentKontakt, hentFotoer, dokumentasjonPa } from './data.js';
import { SLAG, slagFor, tomListe, somStier, fraStier, normaliser, lagbare, etterLagring, endringer, flett, ikkeKrysset, sjekkVerdier, gyldigBegrunnelse, MIN_BEGRUNNELSE, pdfData, status } from './sjekklogikk.js';
import { lagreMedNett, VENT_TEKST } from './utboks.js';
import { erNettfeil } from './notatlogikk.js';
import { sjekklistePdf } from './pdf.js';
import { delMedKunden } from './dokdel.js';
import { pdfUtseende } from './tema.js';
import { bildeBoks, kanTaBilde, pdfBilder } from './bilder.js';
import { datoKort, klokke, fullAdresse } from './tid.js';

/** Kan jeg fylle ut lista på avtalen? (kan_fylle i firmaskjemaet) */
const kanFylle = (a) => a.montor_id === S.firma?.medlem_id || kanPlanlegge(a.montor_id);

/** Teksten på «Ferdig»-knappen: åpner den sluttkontrollen, sier den det («Ferdig – sjekkliste»). */
export const ferdigTekst = (a) => (!a.ferdig_tid && kreverSluttkontroll(a.type) && kanSe('sjekkliste') ? 'Ferdig – sjekkliste' : 'Ferdig');

/**
 * «Ferdig» på en avtale (Min dag og avtaledialogen). Typer med sluttkontroll: åpner sluttkontrollen først (Ferdig der = avtalen
 * ferdig). Ellers rett til ferdig. Angre ferdig går alltid. Gir true når noe ble endret.
 */
export async function ferdigKnappTrykket(a) {
  if (!a.ferdig_tid && kreverSluttkontroll(a.type) && kanSe('sjekkliste')) {
    const r = await apneSjekkliste(a, 'sluttkontroll', { ferdig: true });
    return !!r?.ferdig; // bare Lagre = ikke ferdig ennå
  }
  if (ferdigKo.has(a.id)) { melding(sjekkVenterTekst(a.id) + '.'); return false; } // venter alt: ikke et kall til
  if (a.ferdig_tid && !await bekreft('Ikke ferdig likevel?', a.kunde_navn ?? '', 'Ikke ferdig', 'Avbryt')) return false;
  const ny = !a.ferdig_tid;
  const ferdigTekst_ = ny ? 'Ferdig!' : 'Ikke ferdig likevel.';
  // Uten nett (jobb 1403, B7): gjennom utboksen som resten – prøves igjen når nettet er tilbake (merk_ferdig tåler to kall).
  let begynteAVente;
  const venter = new Promise((r) => { begynteAVente = r; });
  const lofte = lagreMedNett(() => merkFerdig(a, ny), { vedVent: () => { ferdigKo.set(a.id, ny); meldId(a.id, 'venter'); begynteAVente('venter'); } });
  const svar = await Promise.race([lofte.then(() => 'ok', (e) => ({ e })), venter]);
  if (svar === 'venter') {
    melding(`${ny ? 'Ferdig' : 'Ikke ferdig'}: ${VENT_TEKST}`);
    lofte.then(() => { ferdigKo.delete(a.id); melding(ferdigTekst_); meldId(a.id, 'fullfort'); },
      (e) => {
        ferdigKo.delete(a.id); meldId(a.id, 'feil');
        if (e?.avbrutt) return;
        melding(e?.kode === 'PT428' ? `${a.kunde_navn ?? 'Jobben'}: ${SLAG.sluttkontroll.navn.toLowerCase()} må fylles ut først. Trykk «Ferdig» igjen.` : feiltekst(e), { feil: true });
      });
    return false;
  }
  if (svar !== 'ok') {
    const { e } = svar;
    // Serveren krever sluttkontroll (f.eks. gammel app): åpne den.
    if (e?.kode === 'PT428') return !!(await apneSjekkliste(a, 'sluttkontroll', { ferdig: true }))?.ferdig;
    if (!e?.avbrutt) melding(feiltekst(e), { feil: true });
    return false;
  }
  melding(ferdigTekst_);
  return true;
}

/** Hvilken sjekkliste (slag) hører til avtalen nå? null = ingen. */
export async function slagForAvtale(a) {
  if (!kanSe('sjekkliste')) return null; // delen Sjekkliste er av i firmaet
  return slagFor(a.type, await hentMaler());
}

// ---------------------------------------------------------------- lagring underveis (jobb 1336)
// Hver endring (kryss, felt, merknad) lagres av seg selv ca. 1 s etter, gjennom utboksen (lagreMedNett): uten nett prøves den
// igjen når nettet er tilbake. «Ferdig» uten nett: lista lagres og fullføres av seg selv senere. Bare i minnet (ingen kundedata
// i nettleserens lager). En «økt» lever så lenge dialogen er åpen, eller så lenge noe venter på å bli lagret/fullført.
const okter = new Map(); // `${avtale}:${slag}` → økt
const lyttere = new Set();
const SAMLE_MS = 1000;

/** Min dag: fn(avtaleId, hva) når en sjekkliste begynner/slutter å vente ('venter' | 'lagret' | 'fullfort' | 'feil'). */
export function vedSjekkEndring(fn) { lyttere.add(fn); return () => lyttere.delete(fn); }
function meldId(id, hva) { for (const fn of lyttere) { try { fn(id, hva); } catch (e) { console.error(e); } } }
const meld = (o, hva) => meldId(o.a.id, hva);
/** «Ferdig» (befaring, måling …) som venter på nett: avtale-id → ferdig (true) / ikke ferdig (false). Bare i minnet. */
const ferdigKo = new Map();

const listeNavn = (slag) => (SLAG[slag] ? `«${SLAG[slag].navn}»` : 'Sjekklisten');

/** Tekst på jobbkortet når noe på avtalen venter på nett, ellers ''. */
export function sjekkVenterTekst(avtaleId) {
  if (ferdigKo.has(avtaleId)) return `${ferdigKo.get(avtaleId) ? 'Ferdig' : 'Ikke ferdig'} venter på nett – ikke lukk appen`;
  for (const o of okter.values()) {
    if (o.a.id !== avtaleId) continue;
    if (o.tilstand === 'feil' && !o.apen) return `${listeNavn(o.slag)} er ikke lagret: ${o.feil} Åpne den og prøv igjen.`;
    if (o.tilstand !== 'venter') continue;
    return o.fullfor ? `${listeNavn(o.slag)} venter på nett – ikke lukk appen` : `${listeNavn(o.slag)} lagres når du får nett – ikke lukk appen`;
  }
  return '';
}

/** Ved utlogging/skifte av firma (app.js): glem øktene (utboksen avbryter det som venter). */
export function glemSjekklister() { for (const o of okter.values()) clearTimeout(o.timer); okter.clear(); ferdigKo.clear(); }

// iPhone laster ofte siden på nytt når man kommer tilbake fra kamera/telefon: lagre med en gang siden skjules.
globalThis.document?.addEventListener('visibilitychange', () => {
  if (document.hidden) for (const o of okter.values()) if (o.timer) lagreNa(o).catch(() => {});
});

function nyOkt(a, slag, liste, ukjent) {
  const o = {
    a, slag, liste, ukjent, // ukjent = åpnet uten nett fra malen i minnet (vi vet ikke om en annen har begynt på lista)
    verdier: fraStier(liste, somStier(liste, normaliser(liste))),
    tilstand: 'rolig', feil: '', flettet: false, lagretNoe: false, fullfor: null, ferdigRad: null,
    timer: null, kjede: Promise.resolve(), iKo: false, apen: false, vedEndring: null, vedFlett: null,
  };
  okter.set(`${a.id}:${slag}`, o);
  return o;
}

/** Er noe endret som ikke er lagret (eller venter det i køen)? */
const ulagret = (o) => o.timer != null || o.iKo || o.tilstand === 'lagrer' || o.tilstand === 'venter'
  || endringer(o.liste, somStier(o.liste, lagbare(o.liste, o.verdier))).stier.length > 0;

// Felles vakt (jobb 1405): en liste med endringer som ikke er sendt (også etter at dialogen er lukket).
meldPa('sjekkliste', () => [...okter.values()].filter(ulagret).length, (n) => (n === 1 ? '1 sjekkliste som ikke er lagret' : `${n} sjekklister som ikke er lagret`));

function settTilstand(o, t, feil = '') { o.tilstand = t; o.feil = feil; o.vedEndring?.(); }

/** Økta trengs ikke lenger (lukket, alt lagret, ingenting venter). */
function ryddOkt(o) {
  if (o.apen || o.fullfor || ulagret(o)) return;
  const k = `${o.a.id}:${o.slag}`;
  if (okter.get(k) === o) okter.delete(k);
}
function glemOkt(o) {
  clearTimeout(o.timer); o.timer = null;
  const k = `${o.a.id}:${o.slag}`;
  if (okter.get(k) === o) okter.delete(k);
}

function planlegg(o) {
  clearTimeout(o.timer);
  o.timer = setTimeout(() => { o.timer = null; lagreNa(o).catch(() => {}); }, SAMLE_MS);
}

/** Lagrer det som er endret nå. Én lagring om gangen; den som venter i køen, leser verdiene når den starter. */
function lagreNa(o) {
  clearTimeout(o.timer); o.timer = null;
  if (o.iKo) return o.kjede;
  o.iKo = true;
  o.kjede = o.kjede.catch(() => {}).then(() => { o.iKo = false; return lagreEn(o); });
  return o.kjede;
}

const vedVent = (o) => () => { settTilstand(o, 'venter'); meld(o, 'venter'); };
const likStruktur = (x, y) => JSON.stringify([x.punkter.map((p) => p.id), x.felt.map((f) => f.id)])
  === JSON.stringify([y.punkter.map((p) => p.id), y.felt.map((f) => f.id)]);

async function lagreEn(o) {
  if (!endringer(o.liste, somStier(o.liste, lagbare(o.liste, o.verdier))).stier.length) {
    if (o.tilstand !== 'rolig') settTilstand(o, 'lagret');
    ryddOkt(o);
    return o.liste;
  }
  settTilstand(o, 'lagrer');
  try {
    await lagreMedNett(async () => {
      // Leses på nytt ved hvert forsøk: det som ble krysset av mens nettet var borte, kommer med.
      const grunnlag = o.liste;
      const sendt = somStier(grunnlag, lagbare(grunnlag, o.verdier));
      const { ny, stier, kropp } = endringer(grunnlag, sendt);
      if (!stier.length) return;
      // Ny liste eller åpnet uten nett: finnes lista alt (en annen har begynt), gir serveren 409 og vi fletter (som ved 409).
      const { rad, flettet } = await lagreSjekkliste(grunnlag, kropp, (fersk) => flett(grunnlag, ny, fersk, stier).kropp);
      o.liste = rad; o.ukjent = false; o.lagretNoe = true;
      const e = etterLagring(rad, sendt, somStier(rad, o.verdier));
      if (flettet && e.endret.length) o.flettet = true;
      o.verdier = e.verdier;
      o.vedFlett?.(e.endret, !likStruktur(grunnlag, rad));
    }, { vedVent: vedVent(o) });
  } catch (e) {
    if (e?.avbrutt) { glemOkt(o); throw e; }
    if (e?.slettet || e?.utenFirma) o.borte = true;
    const t = e?.status != null ? feiltekst(e) : (e?.message || 'Noe gikk galt.');
    settTilstand(o, 'feil', t);
    meld(o, 'feil');
    if (!o.apen && !o.fullfor) melding(`${listeNavn(o.slag)} ble ikke lagret: ${t}`, { feil: true, ms: 10000 });
    throw e;
  }
  o.tilstand = 'lagret';
  settTilstand(o, ulagret(o) ? 'lagrer' : 'lagret');
  meld(o, 'lagret');
  ryddOkt(o);
  return o.liste;
}

/**
 * Fullfør (begrunnelse null) eller hopp over med begrunnelse: lagrer først, så fullfør – begge venter på nett om det trengs.
 * fullfor_sjekkliste tåler å bli kalt to ganger (utfylt liste blir stående, avtalen blir ferdig én gang).
 */
function fullfor(o, begrunnelse) {
  if (o.fullfor) return o.fullfor.lofte; // venter alt (f.eks. «Ferdig» uten nett, så åpnet igjen): ikke et kall til
  o.fullfor = { begrunnelse };
  o.fullfor.lofte = fullforEn(o, begrunnelse);
  return o.fullfor.lofte;
}
async function fullforEn(o, begrunnelse) {
  if (o.tilstand === 'venter') { o.vedEndring?.(); meld(o, 'venter'); } // lagringen venter alt på nett: si fra med en gang
  try {
    await lagreNa(o);
    const rad = await lagreMedNett(() => fullforSjekkliste(o.a.id, o.slag, begrunnelse), { vedVent: vedVent(o) });
    o.liste = rad; o.fullfor = null; o.ferdigRad = rad;
    melding(begrunnelse != null ? 'Ferdig! Begrunnelsen er lagret.' : o.slag === 'sluttkontroll' ? `Ferdig! «${SLAG.sluttkontroll.navn}» er lagret.` : 'Sjekklisten er fullført.');
    settTilstand(o, 'lagret');
    meld(o, 'fullfort');
    ryddOkt(o);
    return rad;
  } catch (e) {
    o.fullfor = null;
    if (e?.avbrutt) { glemOkt(o); throw e; }
    const t = e?.status != null ? feiltekst(e) : (e?.message || 'Noe gikk galt.');
    settTilstand(o, 'feil', t);
    meld(o, 'feil');
    if (!o.apen) melding(`${listeNavn(o.slag)} ble ikke fullført: ${t}`, { feil: true });
    ryddOkt(o);
    throw e;
  }
}

/** Lista til avtalen fra serveren – eller, uten nett, en tom liste fra malen som alt er hentet. Gir { liste, ukjent }. */
async function hentListe(a, slag) {
  try {
    const lister = await hentSjekklister({ avtale: a.id });
    const funnet = lister.find((l) => l.slag === slag);
    if (funnet) return { liste: funnet, ukjent: false };
    // Ny liste: fersk mal (serveren kopierer inn malen slik den er nå når lista lagres første gang).
    let maler;
    try { maler = await hentMaler({ fersk: true }); } catch (e) { if (!erNettfeil(e) || !malerIMinnet()) throw e; maler = malerIMinnet(); }
    return { liste: tomListe(maler[slag], slag, a.id), ukjent: false };
  } catch (e) {
    const mal = erNettfeil(e) ? malerIMinnet()?.[slag] : null;
    if (!mal) throw e;
    return { liste: tomListe(mal, slag, a.id), ukjent: true };
  }
}

/**
 * Åpner sjekklisten for avtalen. ferdig = åpnet fra «Ferdig» (Ferdig-knappen markerer avtalen ferdig).
 * Gir { lagret } / { ferdig } / { venter } (venter på nett) / null (lukket uten endring). Kaster aldri: feil vises som melding.
 */
export async function apneSjekkliste(a, slag, valg = {}) {
  try {
    return await visSjekkliste(a, slag, valg);
  } catch (e) {
    console.error(e);
    melding(erNettfeil(e) ? `Ingen nett. ${listeNavn(slag)} kan åpnes når du har nett.` : feiltekst(e), { feil: true });
    return null;
  }
}

async function visSjekkliste(a, slag, { ferdig = false } = {}) {
  const d = $('dialog-sjekk');
  if (d.open) return null; // en annen sjekkliste/et skjema er alt åpen
  d.dataset.tilbake = 'selv'; // tilbake/Esc = Lagre (sjekklisten lagrer selv), aldri «Forkaste?» fra tilbake.js
  let o = okter.get(`${a.id}:${slag}`);
  // Gjenbrukes bare når noe venter (ulagret, fullfør, avvist): ellers hentes lista på nytt (en annen kan ha endret den).
  if (o && !o.apen && !o.fullfor && !ulagret(o) && o.tilstand !== 'feil') { glemOkt(o); o = null; }
  if (!o) { const { liste, ukjent } = await hentListe(a, slag); o = okter.get(`${a.id}:${slag}`) ?? nyOkt(a, slag, liste, ukjent); }
  if (d.open || o.apen) { ryddOkt(o); return null; }
  const skriv = kanFylle(a);
  let resultat = null;

  const feil = el('p', { klasse: 'feiltekst', role: 'alert', hidden: true });
  const visFeil = (t) => { feil.textContent = t; feil.hidden = !t; if (t) feil.scrollIntoView({ block: 'nearest' }); };
  const status = el('p', { klasse: 'sjekkstatus', role: 'status', id: 's-status', 'aria-live': 'polite', hidden: true });
  const teller = el('span', { klasse: 'chip teller' });
  const punktBoks = el('div', { klasse: 'sjekkpunkter' });
  const feltBoks = el('div', { klasse: 'sjekkfelter' });
  const notat = el('textarea', { id: 's-notat', rows: 3, maxlength: 2000, verdi: o.verdier.notat ?? '', disabled: !skriv, 'aria-label': o.liste.felt.some((f) => /^merknad$/i.test(f.navn)) ? 'Notat' : 'Merknad' });

  /** Punktene og feltene ut fra lista (på nytt hvis malen på serveren var en annen enn den vi åpnet med). */
  const tegnListe = () => {
    const l = o.liste;
    punktBoks.replaceChildren(...l.punkter.map((p) => el('label', { klasse: 'sjekkpunkt' },
      el('input', { type: 'checkbox', name: `p-${p.id}`, 'data-punkt': p.id, checked: !!o.verdier.svar?.[p.id], disabled: !skriv }),
      el('span', { tekst: p.tekst }))));
    // Tallfelt er smale. Tekstfelt (f.eks. viftetype) går over hele bredden og vokser med teksten, så ingenting kuttes (jobb 1407).
    feltBoks.replaceChildren(...l.felt.map((f) => {
      const tall = f.type === 'tall';
      const felt = el(tall ? 'input' : 'textarea', {
        id: `f-${f.id}`, 'data-felt': f.id, verdi: o.verdier.verdier?.[f.id] ?? '', disabled: !skriv, autocomplete: 'off', maxlength: 200,
        ...(tall ? { inputmode: 'decimal', enterkeyhint: 'next' } : { enterkeyhint: 'next', rows: 1, klasse: 'tekstfelt' }),
      });
      if (!tall) {
        const tilpass = () => { felt.style.height = 'auto'; felt.style.height = `${felt.scrollHeight + 2}px`; };
        felt.addEventListener('input', tilpass);
        felt.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') ev.preventDefault(); }); // én linje; bare brytes visuelt
        felt._tilpass = tilpass;
        requestAnimationFrame(tilpass);
      }
      return el('div', { klasse: `sjekkfelt${tall ? '' : ' bredt'}` },
        el('label', { for: `f-${f.id}`, tekst: f.enhet ? `${f.navn} (${f.enhet})` : f.navn }), felt);
    }));
    feltBoks.hidden = !l.felt.length;
  };
  const oppdaterTeller = () => {
    const n = punktBoks.querySelectorAll('[data-punkt]:checked').length;
    teller.textContent = `${n} av ${o.liste.punkter.length}`;
    teller.classList.toggle('alle', n === o.liste.punkter.length);
  };
  const les = () => ({
    svar: Object.fromEntries([...punktBoks.querySelectorAll('[data-punkt]')].map((i) => [i.dataset.punkt, i.checked])),
    verdier: Object.fromEntries([...feltBoks.querySelectorAll('[data-felt]')].map((i) => [i.dataset.felt, i.value.trim()])),
    notat: notat.value,
  });

  // ---- hoppe over (bare sluttkontrollen, med begrunnelse)
  const grunn = el('textarea', { id: 's-begrunnelse', rows: 3, maxlength: 1000, placeholder: `Hvorfor? (minst ${MIN_BEGRUNNELSE} tegn)`, 'aria-label': 'Begrunnelse' });
  const hoppTekst = el('label', { for: 's-begrunnelse', tekst: 'Hvorfor hoppes kontrollen over?' });
  let hoppBekreft;
  const hoppBoks = el('div', { klasse: 'hoppboks', hidden: true },
    hoppTekst, grunn,
    hoppBekreft = el('button', {
      type: 'button', klasse: 'knapp fare', id: 's-hopp-bekreft', tekst: 'Ferdig med begrunnelse',
      onclick: (ev) => {
        if (!gyldigBegrunnelse(grunn.value)) { visFeil(`Skriv en begrunnelse på minst ${MIN_BEGRUNNELSE} tegn.`); grunn.focus(); return; }
        const m = sjekkVerdier(o.liste, o.verdier.verdier);
        if (m) { visFeil(m); return; }
        startFullfor(ev.currentTarget, grunn.value.trim());
      },
    }));
  const visHopp = (tekst) => {
    visFeil(''); // gammel feiltekst følger ikke med når hoppeboksen åpnes (jobb 1407)
    hoppTekst.textContent = tekst;
    hoppBoks.hidden = false;
    grunn.focus();
    hoppBoks.scrollIntoView({ block: 'center' });
  };
  const liste0 = o.liste;
  const hoppKnapp = skriv && (ferdig || !liste0.ferdig_tid) && !(liste0.ferdig_tid && !liste0.hoppet_over) ? el('button', {
    type: 'button', klasse: 'knapp lys hoppknapp', id: 's-hopp', tekst: 'Hopp over kontrollen',
    onclick: () => visHopp('Hvorfor hoppes kontrollen over?'),
  }) : '';

  const tilstand = liste0.ferdig_tid
    ? el('p', { klasse: liste0.hoppet_over ? 'varsel' : 'info ok-info' },
      liste0.hoppet_over ? `Hoppet over ${datoKort(new Date(liste0.ferdig_tid))}: ${liste0.begrunnelse}` : `Utfylt ${datoKort(new Date(liste0.ferdig_tid))} ${klokke(new Date(liste0.ferdig_tid))} av ${visningsnavn(medlem(liste0.ferdig_av))}`)
    : '';

  const adr = fullAdresse({ adresse: a.kunde_adresse, postnr: a.kunde_postnr, poststed: a.kunde_poststed });
  const knappFerdig = skriv && (ferdig || !liste0.ferdig_tid) ? el('button', { type: 'button', klasse: 'knapp gronn', id: 's-ferdig' }, ikon('hake'), 'Ferdig') : '';
  // Lagring skjer av seg selv: knappen heter «Lukk» når alt er lagret, «Lagre» mens noe ikke er det.
  const knappLagre = el('button', { type: 'submit', klasse: 'knapp lys lagre', id: 's-lagre', tekst: 'Lukk' });
  const knappPdf = liste0.ferdig_tid ? el('button', { type: 'button', klasse: 'knapp lys venstre', 'data-pdf': '', tekst: 'PDF', onclick: () => gjorPdf(o.liste, a) }) : '';
  // Dokumentasjon til kunden (jobb 2022): lenke til den ferdige sluttkontrollen med valgte bilder. Bare med delen = endre.
  const knappDel = liste0.ferdig_tid && liste0.id && slag === 'sluttkontroll' && dokumentasjonPa()
    ? el('button', { type: 'button', klasse: 'knapp lys', id: 's-del-kunde', tekst: 'Del med kunden', onclick: () => delMedKunden(o.liste, a).catch((e) => melding(feiltekst(e), { feil: true })) }) : '';

  const visStatus = () => {
    const m = skriv ? sjekkVerdier(o.liste, o.verdier.verdier) : '';
    let t = '';
    if (o.tilstand === 'feil') t = o.feil;
    else if (m) t = `${m} Resten lagres.`;
    else if (o.tilstand === 'venter') t = o.fullfor ? '⏳ Ferdig – venter på nett. Fullføres av seg selv når du får nett.' : '⏳ Lagres når du får nett – ikke lukk appen.';
    else if (o.tilstand === 'lagrer' || o.timer) t = 'Lagrer …';
    else if (o.tilstand === 'lagret') t = o.flettet ? '✓ Lagret – det en kollega endret samtidig, er også med.' : '✓ Lagret.';
    else if (o.ukjent) t = 'Ingen nett. Det du krysser av, lagres når du får nett.';
    status.textContent = t;
    status.hidden = !t;
    status.classList.toggle('feil', o.tilstand === 'feil' || !!m);
    status.classList.toggle('venter', o.tilstand === 'venter' || (o.ukjent && o.tilstand === 'rolig'));
    status.classList.toggle('ok', !m && o.tilstand === 'lagret');
    if (skriv) knappLagre.textContent = ulagret(o) || m ? 'Lagre' : 'Lukk';
    if (knappFerdig) knappFerdig.disabled = !!o.fullfor || !!o.borte; // avtalen slettet / ute av firmaet: ingen «Ferdig»
    hoppBekreft.disabled = !!o.fullfor;
    if (hoppKnapp) hoppKnapp.disabled = !!o.fullfor;
  };

  const skjema = el('form', {
    novalidate: true,
    oninput: (ev) => {
      if (ev.target.type === 'file' || !skriv || ev.target === grunn) return; // bilder lagres for seg, begrunnelsen ved Ferdig
      o.verdier = les();
      oppdaterTeller();
      if (o.tilstand === 'feil') settTilstand(o, 'rolig');
      planlegg(o);
      visStatus();
    },
    onsubmit: async (ev) => {
      ev.preventDefault();
      if (!skriv) { d.close(); return; }
      if (sjekkVerdier(o.liste, o.verdier.verdier)) { await lukk(); return; } // et tall som ikke er et tall: spør før det forkastes
      const k = knappLagre; k.disabled = true; visFeil('');
      let avvist = false;
      try {
        if (o.tilstand !== 'venter') {
          // Lagre nå. Venter den på nett, lukkes dialogen likevel (lagres av seg selv).
          const p = lagreNa(o);
          await Promise.race([p, new Promise((r) => { o.vedVentDialog = r; })]);
        }
        if (o.tilstand === 'venter') { resultat = { venter: true }; d.close(); melding(VENT_TEKST); return; }
        resultat = o.lagretNoe ? { lagret: o.liste } : resultat;
        d.close();
        if (o.lagretNoe) melding(o.flettet ? 'Lagret – det en kollega endret samtidig, er også med.' : 'Lagret.');
      } catch (e) {
        // Avtalen slettet / ute av firmaet (jobb 1404): feilen står over det som er skrevet, uten «Forkaste?» oppå, så det kan kopieres.
        if (!e?.avbrutt) { visFeil(e?.status != null ? feiltekst(e) : e.message); avvist = !e?.slettet && !e?.utenFirma; if (!avvist) { o.borte = true; visStatus(); } }
      } finally { k.disabled = false; o.vedVentDialog = null; }
      if (avvist) await lukk(); // serveren tok ikke imot: Tilbake (rett og prøv igjen) eller Forkast
    },
  },
  el('div', { klasse: 'innhold' },
    el('h2', {}, `${SLAG[slag].navn} `, teller),
    el('p', { klasse: 'muted liten', tekst: [a.kunde_navn, adr, datoKort(a.start)].filter(Boolean).join(' · ') }),
    tilstand,
    punktBoks,
    feltBoks,
    el('label', { for: 's-notat', tekst: o.liste.felt.some((f) => /^merknad$/i.test(f.navn)) ? 'Notat' : 'Merknad' }), notat,
    bildeBoks({ kunde: a.kunde_id, avtale: a.id, kanLeggeInn: kanTaBilde(a, kanPlanlegge) }),
    hoppKnapp, hoppBoks, feil),
  el('div', { klasse: 'knapper' },
    status,
    knappPdf,
    knappDel,
    knappLagre, knappFerdig));

  /** Fullfør fra dialogen. Lykkes det, lukkes dialogen (via vedEndring). Venter det på nett, lukkes den også. */
  async function startFullfor(knapp, begrunnelse) {
    knapp.disabled = true; visFeil('');
    try { await fullfor(o, begrunnelse); } catch (e) { if (!e?.avbrutt && o.apen) visFeil(e?.status != null ? feiltekst(e) : e.message); } finally { knapp.disabled = false; visStatus(); }
  }
  if (knappFerdig) {
    knappFerdig.addEventListener('click', () => {
      visFeil('');
      const v = o.verdier;
      const m = sjekkVerdier(o.liste, v.verdier);
      if (m) { visFeil(m); return; }
      const mangler = ikkeKrysset(o.liste, v.svar);
      // Ikke alt krysset av: kryss av, eller skriv hvorfor (lagres som begrunnelse sammen med det som er krysset av).
      const allerede = o.liste.ferdig_tid && !o.liste.hoppet_over;
      if (mangler.length && !allerede) {
        visHopp(`${mangler.length} ${mangler.length === 1 ? 'punkt er' : 'punkter er'} ikke krysset av. Kryss av, eller skriv hvorfor:`);
        return;
      }
      startFullfor(knappFerdig, null);
    });
  }

  async function lukk() {
    // Bare det som ikke kan lagres (tall som ikke er tall, avvist av serveren) går tapt.
    const m = sjekkVerdier(o.liste, o.verdier.verdier);
    if (skriv && (m || o.tilstand === 'feil')) {
      if (!await bekreft('Forkaste endringene?', m ? `${m} Det som ikke er lagret, blir borte.` : `${o.feil} Det som ikke er lagret, blir borte.`, 'Forkast', 'Tilbake', { fare: true })) return;
      glemOkt(o);
    }
    d.close();
  }

  return new Promise((ferdigLos) => {
    tegnListe();
    o.apen = true;
    o.vedFlett = (endret, struktur) => {
      if (struktur) { tegnListe(); oppdaterTeller(); return; }
      for (const sti of endret) {
        const [del, id] = sti.split('.');
        const felt = sti === 'notat' ? notat : skjema.querySelector(del === 'svar' ? `[data-punkt="${CSS.escape(id)}"]` : `[data-felt="${CSS.escape(id)}"]`);
        if (!felt) continue; // også feltet med fokus: etterLagring gir bare serverens verdi der brukeren ikke har skrevet siden
        if (del === 'svar') felt.checked = !!o.verdier.svar[id];
        else felt.value = sti === 'notat' ? o.verdier.notat : o.verdier.verdier[id];
        felt._tilpass?.();
      }
      oppdaterTeller();
    };
    o.vedEndring = () => {
      if (o.tilstand === 'venter') o.vedVentDialog?.();
      if (o.ferdigRad) { resultat = { ferdig: o.ferdigRad }; d.close(); return; }
      // «Ferdig» uten nett: lukk – kontrollen fullføres av seg selv, og jobbkortet viser at den venter.
      if (o.fullfor && o.tilstand === 'venter') {
        resultat = { venter: true }; d.close();
        melding(`Ingen nett. ${listeNavn(o.slag)} fullføres av seg selv når du får nett – ikke lukk appen.`);
        return;
      }
      visStatus();
    };
    skjema.vaktUlagret = () => false; // telles av køen over (meldPa), ikke to ganger
    d.replaceChildren(skjema);
    d.oncancel = (e) => { e.preventDefault(); if (skriv) skjema.requestSubmit(knappLagre); else d.close(); }; // Esc = Lagre/Lukk
    d.addEventListener('close', () => {
      d.oncancel = null; // dialog-sjekk brukes også av skjema.js
      o.apen = false; o.vedEndring = null; o.vedFlett = null; o.vedVentDialog = null;
      if (o.timer) lagreNa(o).catch(() => {}); // lukket før de siste endringene var sendt: send dem nå
      ryddOkt(o);
      if (o.ferdigRad) okter.delete(`${a.id}:${slag}`);
      meld(o, 'lukket'); // jobbkortet: venter / ikke lagret / ingenting
      ferdigLos(resultat);
    }, { once: true });
    oppdaterTeller();
    visStatus();
    d.showModal();
    for (const f of feltBoks.querySelectorAll('textarea')) f._tilpass?.(); // høyden kan bare måles når dialogen er synlig
  });
}

/** PDF av en utfylt liste. Kundens adresse hentes fersk (kan være endret siden avtalen). */
export async function gjorPdf(liste, a) {
  try {
    const avtaleId = liste.avtale_id ?? a?.id;
    // Kunden, firmaets kontaktinfo og bildene på avtalen (inntil 6, små) hentes ferskt. Feiler noe av det, lages PDF-en uten.
    const [k, kontakt, fotoer] = await Promise.all([
      hentKunde(liste.kunde_id ?? a?.kunde_id).catch(() => null),
      hentKontakt().catch(() => ({})),
      avtaleId && kanSe('bilder') ? hentFotoer({ avtale: avtaleId }).catch(() => []) : [],
    ]);
    // Bildene tatt i selve kontrollen først; har den ingen, bildene på avtalen (de montøren tok på jobben).
    const egne = (fotoer ?? []).filter((f) => f.skjema_id && f.skjema_id === liste.id);
    const bilder = await pdfBilder(egne.length ? egne : (fotoer ?? []).filter((f) => !f.skjema_id), 6);
    const kunde = k ?? { navn: a?.kunde_navn, adresse: a?.kunde_adresse, postnr: a?.kunde_postnr, poststed: a?.kunde_poststed };
    const montor = visningsnavn(medlem(liste.ferdig_av ?? liste.montor_id ?? a?.montor_id));
    const data = pdfData({ ...liste, avtale_start: liste.avtale_start ?? a?.start?.toISOString?.() ?? a?.start }, kunde, montor, S.firma.firma_navn, { kontakt, bilder });
    const navn = `${slagNavnFil(liste.slag)}-${(kunde.navn || 'kunde').toLowerCase().replace(/[^a-z0-9æøå]+/g, '-').replace(/^-|-$/g, '')}-${data.dato}.pdf`;
    lastNedFil(sjekklistePdf(data, pdfUtseende()), navn);
  } catch (e) { melding(feiltekst(e), { feil: true }); }
}
const slagNavnFil = (slag) => (slag === 'befaring' ? 'befaring' : 'sluttkontroll');

/**
 * Sjekklistene til en kunde (kundekortet): dato, type, status, montør, begrunnelse når den er hoppet over, Vis og PDF.
 * Gir elementet; elementet.oppdater() henter på nytt.
 */
export function sjekklisteBoks(kundeId, avtaler, vedEndring) {
  if (!kanSe('sjekkliste')) return '';
  const innhold = el('div', { klasse: 'avtliste' });
  const boks = el('section', { klasse: 'sjekklisteboks' }, el('h3', { tekst: 'Sjekklister' }), innhold);
  const oppdater = async () => {
    let rader;
    try { rader = await hentSjekklister({ kunde: kundeId }); } catch (e) { innhold.replaceChildren(el('p', { klasse: 'muted', tekst: feiltekst(e) })); return; }
    innhold.replaceChildren(...(rader.length ? rader.map((l) => {
      const a = avtaler.find((x) => x.id === l.avtale_id);
      const st = status(l);
      return el('div', { klasse: 'linje sjekklinje', 'data-sjekkliste': l.id },
        el('div', {},
          el('b', { tekst: `${SLAG[l.slag]?.navn ?? 'Sjekkliste'} ${datoKort(new Date(l.avtale_start))}` }),
          el('span', { klasse: 'muted' }, el('span', { klasse: `chip status ${st === 'Utfylt' ? 'ok' : st === 'Hoppet over' || st === 'Med avvik' ? 'hoppet' : ''}`, tekst: st }),
            ` ${visningsnavn(medlem(l.ferdig_av ?? l.montor_id))}`),
          l.hoppet_over ? el('span', { klasse: 'begrunnelse', tekst: `Begrunnelse: ${l.begrunnelse}` }) : ''),
        el('div', { klasse: 'rad' },
          a ? el('button', { type: 'button', klasse: 'knapp lys', tekst: 'Vis', onclick: async () => { const r = await apneSjekkliste(a, l.slag); if (r) { oppdater(); vedEndring?.(); } } }) : '',
          l.ferdig_tid ? el('button', { type: 'button', klasse: 'knapp lys', 'data-pdf': l.id, tekst: 'PDF', onclick: () => gjorPdf(l, a) }) : ''));
    }) : [el('p', { klasse: 'muted liten', tekst: 'Ingen ennå.' })]));
  };
  boks.oppdater = oppdater;
  oppdater();
  return boks;
}
