// Bil-modus (mobil): 3–4 kjempestore knapper for et kort blikk når bilen står.
// Neste jobb (Naviger), Ring kunde, Nytt tilbud (tale), Ny henvendelse (tale), Meld avvik (tale). Ett trykk per handling,
// tale i stedet for skriving, lyd/vibrasjon når noe er registrert, og stor bekreftelse før noe sendes.
// Valget huskes på enheten (<lager>-bil i localStorage = bare et flagg, ingen kundedata).
import { el, vis as melding, feiltekst, erIos, erMac, erAndroid, ikon } from './ui.js';
import { S, hentAvtaler, hentKunder, lagreKunde, hentKunde, lagreTilbud, sendTilbud, merkTilbudDelt, kanTilbud, kanSe, kanSkrive, meldAvvik } from './data.js';
import { dagStart, pluss, klokke, fullAdresse, kartLenke, TYPER } from './tid.js';
import { kr, tolkTale, isoIdag, plussDager, tilbudDager, tilbudTekstForslag } from './tilbudlogikk.js';
import { lastVarer, prisliste, kundeLenke, nyttTilbud } from './tilbudskjema.js';
import { lagreNytt } from './notat.js';
import { nesteJobb, finnKunde, smsLenke, smsTekst, henvendelseNotat, tilbudOpplesning, sjekkTelefon } from './billogikk.js';
import { adresseForslag, varmAdresser, kunderSomLigner, kundehintPa } from './taleretting.js';
import { hintTekst } from './adresselogikk.js';
import { aiTolk, aiTolkingPa } from './taleai.js';
import { taleAiPa, taleAi, opptakTilTekst } from './talestt.js';
import { sjekkTale, tilleggKnapper, settAntall, linjerFraValg, igjenASjekke, kanGaVidere, FELT_NAVN, kundeMedKontakt } from './talesjekk.js';

const NOKKEL = `${FIRMA.lager}-bil`;
export const erPa = () => { try { return localStorage.getItem(NOKKEL) === '1'; } catch { return false; } };
export function settPa(pa) { try { if (pa) localStorage.setItem(NOKKEL, '1'); else localStorage.removeItem(NOKKEL); } catch { /* */ } }

import { stillhetsvakt } from './talestopp.js';
import { leggTilLag } from './tilbake.js';
import { FIRMA } from './firma.js';
import { tilbudFirma } from './demo.js';
import { malForPakke, nyttInnhold } from './tilbudmal.js';
const SR = globalThis.SpeechRecognition ?? globalThis.webkitSpeechRecognition ?? null;
const B = { rot: null, steg: 'hjem', jobb: null, notatKunde: null, nokkel: '', vanlig: null, gang: 0 };
/** Er brukeren fortsatt på samme sted som da et kall startet? (Avbryt/Vanlig visning/utlogging øker B.gang.) */
const gjeldende = (g) => g === B.gang && !!B.rot;

export function nullstill() { stopp(); B.rot = null; B.steg = 'hjem'; B.jobb = null; B.nokkel = ''; synkLag(); }

// Tilbake-knappen (jobb 1406): et steg utenfor hjem (lytter, tilbudet, henvendelsen, avviket, notatet, «Lagret») er et lag i
// tilbake.js – tilbake går til hjem, og spør først når noe er sagt men ikke lagret/sendt.
const ULAGRET_STEG = new Set(['tilbud', 'henvendelse', 'avvik', 'notat']);
let fjernLag = null;
function synkLag() {
  const ute = !!B.rot && B.steg !== 'hjem';
  if (ute && !fjernLag) {
    fjernLag = leggTilLag({ navn: 'Bil-modus', lukk: () => tilHjem(), ulagret: () => ULAGRET_STEG.has(B.steg),
      tekst: () => `${({ tilbud: 'Tilbudet', henvendelse: 'Henvendelsen', avvik: 'Avviket', notat: 'Notatet' })[B.steg] ?? 'Det'} du sa, blir ikke lagret.` });
  }
  else if (!ute && fjernLag) { fjernLag(); fjernLag = null; }
}

/** app.js gir oss funksjonen som går til vanlig visning. */
export function vedVanlig(fn) { B.vanlig = fn; }

export async function vis(rot) {
  B.rot = rot;
  B.steg = 'hjem';
  stopp();
  tegnHjem();
  await lastJobb();
  if (kanTilbud()) lastVarer().catch(() => {});
}

export const oppfrisk = () => (B.steg === 'hjem' ? lastJobb({ stille: true }) : undefined);

let nr = 0;
async function lastJobb({ stille = false } = {}) {
  const mitt = ++nr;
  const i = dagStart(new Date());
  const rader = await hentAvtaler(i, pluss(i, 1), { bareMine: true });
  if (mitt !== nr || !B.rot || B.steg !== 'hjem') return;
  const j = nesteJobb(rader);
  const nokkel = JSON.stringify(j ? [j.id, j.versjon] : null);
  if (stille && nokkel === B.nokkel) return;
  B.jobb = j; B.nokkel = nokkel;
  tegnHjem();
}

// ---------------------------------------------------------------- lyd, vibrasjon, opplesning

let lydCtx = null;
function lyd(ok = true) {
  try {
    navigator.vibrate?.(ok ? [60, 60, 120] : [300]);
    lydCtx ??= new (globalThis.AudioContext ?? globalThis.webkitAudioContext)();
    const t = lydCtx.currentTime;
    const toner = ok ? [880, 1320] : [330];
    toner.forEach((f, n) => {
      const o = lydCtx.createOscillator(); const g = lydCtx.createGain();
      o.frequency.value = f; o.connect(g); g.connect(lydCtx.destination);
      g.gain.setValueAtTime(0.0001, t + n * 0.16); g.gain.exponentialRampToValueAtTime(0.3, t + n * 0.16 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + n * 0.16 + 0.15);
      o.start(t + n * 0.16); o.stop(t + n * 0.16 + 0.16);
    });
  } catch { /* lyd er bare et ekstra signal */ }
}
function lesOpp(tekst) {
  try {
    if (globalThis.navigator?.webdriver) return; // aldri opplesing under automatiske tester (1227)
    const s = globalThis.speechSynthesis; if (!s) return;
    s.cancel();
    const u = new SpeechSynthesisUtterance(tekst); u.lang = 'nb-NO'; u.rate = 1.05;
    s.speak(u);
  } catch { /* */ }
}

// ---------------------------------------------------------------- skall

let lytter = null;
function stopp() {
  B.gang++;
  try { lytter?.abort(); } catch { /* */ }
  lytter = null;
  try { globalThis.speechSynthesis?.cancel(); } catch { /* */ }
}

const storKnapp = (attr, ikonNavn, tittel, under = '') => el(attr.href ? 'a' : 'button', { type: attr.href ? undefined : 'button', ...attr, klasse: `bilknapp ${attr.klasse ?? ''}` },
  ikonNavn ? ikon(ikonNavn) : '', el('span', { klasse: 'bt' }, el('b', { tekst: tittel }), under ? el('small', { tekst: under }) : ''));

function skjerm(...innhold) {
  if (!B.rot) return;
  // Ny skjerm: en rød melding fra et forsøk som feilet før, hører ikke hjemme her (f.eks. over «Lagret», jobb 1403).
  const m = document.getElementById('melding');
  if (m?.classList.contains('feil')) m.hidden = true;
  B.rot.replaceChildren(el('div', { klasse: 'bil' }, ...innhold));
  B.rot.scrollTop = 0; scrollTo(0, 0);
  synkLag();
}

// ---------------------------------------------------------------- hjem

function tegnHjem() {
  if (!B.rot) return;
  const j = B.jobb;
  const adr = j ? fullAdresse({ adresse: j.kunde_adresse, postnr: j.kunde_postnr, poststed: j.kunde_poststed }) : '';
  const tlf = j?.kunde_telefon?.replace(/[^\d+]/g, '');
  // Én knapp i merkefargen: neste jobb når den kan åpnes, ellers første «snakk inn» (jobb 1275).
  const hovedTale = j && adr ? null : (kanTilbud() ? 'tilbud' : (kanSkrive('kunder') ? 'henvendelse' : null));
  skjerm(
    j && adr ? storKnapp({ href: kartLenke(adr, erIos() || erMac(), erAndroid()), target: '_blank', rel: 'noopener', klasse: 'gul', id: 'bil-neste' }, 'naviger', `Neste jobb ${klokke(j.start)}`, `${j.kunde_navn ?? ''} · ${adr}`)
      : storKnapp({ disabled: true, id: 'bil-neste' }, 'naviger', 'Neste jobb', j ? `${klokke(j.start)} · ${j.kunde_navn ?? ''} · uten adresse` : 'Ingen flere jobber i dag'),
    tlf ? storKnapp({ href: `tel:${tlf}`, id: 'bil-ring' }, 'tlf', 'Ring kunde', j.kunde_navn ?? '')
      : storKnapp({ disabled: true, id: 'bil-ring' }, 'tlf', 'Ring kunde', j ? 'Mangler telefon' : ''),
    kanTilbud() ? storKnapp({ id: 'bil-tilbud', klasse: hovedTale === 'tilbud' ? 'gul' : '', onclick: () => lytt('tilbud') }, 'mikrofon', 'Nytt tilbud', 'Trykk og snakk') : '',
    kanSkrive('kunder') ? storKnapp({ id: 'bil-henvendelse', klasse: hovedTale === 'henvendelse' ? 'gul' : '', onclick: () => lytt('henvendelse') }, 'mikrofon', 'Ny henvendelse', 'Trykk og snakk') : '',
    // Notat (jobb 1285) og Meld avvik side om side: de fire store knappene beholder høyden på små skjermer.
    el('div', { klasse: 'bilrad' },
      j?.kunde_id ? storKnapp({ id: 'bil-notat', klasse: 'liten', onclick: () => { B.notatKunde = { id: j.kunde_id, navn: j.kunde_navn ?? '', avtale: j.id, type: TYPER[j.type]?.navn ?? j.type }; lytt('notat'); } }, 'mikrofon', 'Notat', j.kunde_navn ?? '')
        : storKnapp({ disabled: true, id: 'bil-notat', klasse: 'liten' }, 'mikrofon', 'Notat', 'Ingen jobb i dag'),
      kanSe('avvik') ? storKnapp({ id: 'bil-avvik', klasse: 'liten', onclick: () => lytt('avvik') }, 'avvik', 'Meld avvik', 'Trykk og snakk') : ''),
    el('button', { type: 'button', klasse: 'bilvanlig', id: 'bil-av', tekst: 'Vanlig visning', onclick: () => { stopp(); settPa(false); B.vanlig?.(); } }));
}

// ---------------------------------------------------------------- lytt (tale først)

/** Må kalles direkte fra trykket (nettleserne krever det for mikrofonen). */
function lytt(hva) {
  stopp();
  B.steg = 'lytt';
  lyd(true);
  if (hva === 'tilbud' || hva === 'henvendelse') varmAdresser(); // gatenavn for firmaets egne steder, mens brukeren snakker
  const tekst = el('p', { klasse: 'biltale', id: 'bil-tale', tekst: '' });
  const felt = el('textarea', { id: 'bil-tekst', rows: 4, maxlength: 1000, 'aria-label': 'Snakk inn', placeholder: 'Trykk mikrofonen på tastaturet og snakk' });
  let ferdig = false;
  const medAi = taleAiPa(({ tilbud: 'tilbud', henvendelse: 'henvendelse', avvik: 'avvik', notat: 'kunder' })[hva] ?? 'tilbud'); // «Tale med AI» (valg som er av): opptak til serveren; faller til Apples tale hvis mikrofonen ikke kan tas opp
  let medFelt = !SR && !medAi; // ingen talegjenkjenning (eller den starter ikke): tastaturets diktering i feltet
  let opptak = null;
  const gaaVidre = (t) => ({ tilbud: visTilbud, henvendelse: visHenvendelse, avvik: visAvvik, notat: visNotat })[hva](t);
  const bruk = async () => {
    if (ferdig) return; ferdig = true;
    if (opptak) {
      const op = opptak, g = B.gang; opptak = null; lytter = null;
      tekst.textContent = 'Et øyeblikk …';
      const ut = await opptakTilTekst(op, prisliste().map((v) => v.navn));
      if (!gjeldende(g)) return;
      if (ut?.tekst) return gaaVidre(ut.tekst);
      // Serveren svarte ikke: lyden er borte, så brukeren får feltet (tastaturets diktering) i stedet for å miste det som ble sagt uten beskjed.
      ferdig = false; medFelt = true; tekst.replaceWith(felt); felt.focus();
      felt.placeholder = 'Fikk ikke tolket opptaket. Trykk mikrofonen på tastaturet og si det på nytt';
      return;
    }
    const r = lytter; lytter = null;
    try { r?.stop(); } catch { /* */ }
    let t = (medFelt ? felt.value : tekst.textContent).trim();
    if (t === 'Snakk nå …') t = '';
    if (!t) { lyd(false); avbryt(); return; }
    gaaVidre(t);
  };
  const avbryt = () => { ferdig = true; stopp(); B.steg = 'hjem'; tegnHjem(); lastJobb().catch(() => {}); };
  skjerm(
    el('div', { klasse: 'billytt' }, ikon('mikrofon'), el('h1', { tekst: { tilbud: 'Si tilbudet', henvendelse: 'Si henvendelsen', avvik: 'Si hva som skjedde', notat: 'Si notatet' }[hva] })),
    el('p', { klasse: 'muted bilhint', tekst: { tilbud: 'Kunde, pakke og tillegg', henvendelse: 'Navn, telefon, adresse og hva det gjelder', avvik: 'Hva skjedde, og hvor', notat: B.notatKunde?.navn ?? '' }[hva] }),
    SR || medAi ? tekst : felt,
    storKnapp({ klasse: 'gul', id: 'bil-ferdig', onclick: bruk }, 'hake', SR || medAi ? 'Ferdig – trykk her' : 'Ferdig'),
    el('button', { type: 'button', klasse: 'bilvanlig', id: 'bil-avbryt', tekst: 'Avbryt', onclick: avbryt }));
  if (!SR && !medAi) { felt.focus(); return; }
  const g0 = B.gang;
  const medApple = () => {
  if (!SR) { medFelt = true; tekst.replaceWith(felt); felt.focus(); return; }
  const r = new SR();
  r.lang = 'nb-NO'; r.interimResults = true; r.continuous = true; r.maxAlternatives = 1;
  const vakt = stillhetsvakt(r);
  r.onresult = (e) => { vakt.puls(); let s = ''; for (const x of e.results) s += x[0].transcript; tekst.textContent = s.replace(/\s+/g, ' ').trim(); };
  // Mikrofonen stengt eller talegjenkjenningen virker ikke (f.eks. i hjemskjerm-appen): bytt til feltet (tastaturets diktering).
  const tilFelt = () => { if (medFelt || ferdig) return; medFelt = true; felt.value = tekst.textContent; tekst.replaceWith(felt); felt.focus(); };
  r.onerror = (e) => {
    if (['not-allowed', 'service-not-allowed', 'audio-capture', 'network', 'language-not-supported'].includes(e.error)) {
      if (lytter === r) lytter = null;
      tilFelt();
    }
  };
  r.onend = () => {
    vakt.slutt();
    if (lytter !== r) return;
    lytter = null;
    if (ferdig || medFelt) return;
    if (tekst.textContent.trim()) bruk();
    else { ferdig = true; feil('Hørte ingenting.', hva); }
  };
  try { r.start(); lytter = r; } catch (e) { console.error(e); tilFelt(); }
  };
  if (!medAi) return medApple();
  taleAi().then((op) => {
    if (ferdig || g0 !== B.gang) { op?.abort(); return; }
    if (!op) return medApple(); // mikrofonen nektet opptak: som før
    opptak = op; lytter = op; tekst.textContent = 'Snakk nå …';
  });
}

// ---------------------------------------------------------------- tilbud

/** Finn kunden ut fra det som ble sagt (telefon først, så navn). */
async function kundeFra(tolket) {
  const tlf = tolket.telefon?.replace(/\D/g, '') ?? '';
  const medTlf = tlf.length === 8 ? await hentKunder(tlf, 5) : [];
  let medNavn = !medTlf.length && tolket.navn ? await hentKunder(tolket.navn, 20) : [];
  // Ingen med det navnet: se etter kunder som ligner blant alle (finnKunde gir da «Mente du …?»). Med nytt nummer bare
  // når navnet OG adressen eller nummeret ligner (modulen «tale», jobb 1485).
  if (tolket.navn && !medTlf.length && !medNavn.length && (tlf.length !== 8 || kundehintPa())) medNavn = await hentKunder('', 500);
  return finnKunde(tolket, medTlf, medNavn, kunderSomLigner);
}

/** «Mente du Kvednavegen 12, 3570 Ål?» – ett trykk bruker forslaget, ellers står det som ble sagt (jobb 1485). */
function adresseKnapp(forslag, bruk) {
  return storKnapp({ klasse: 'bilforslag', id: 'bil-adresse-forslag', onclick: bruk }, 'pin', `Mente du ${forslag.tekst}?`,
    `Trykk for å bruke · ${forslag.kilde}`);
}
const medAdresse = (tolket, f) => ({ ...tolket, adresse: f.adresse, postnr: f.postnr, poststed: f.poststed });

async function visTilbud(tale) {
  B.steg = 'tilbud';
  const g = B.gang;
  skjerm(el('div', { klasse: 'billytt' }, el('h1', { tekst: 'Et øyeblikk …' })),
    el('button', { type: 'button', klasse: 'bilvanlig', tekst: 'Avbryt', onclick: tilHjem }));
  let v = prisliste();
  try { if (!v.length) v = await lastVarer(); } catch (e) { return gjeldende(g) && feil(feiltekst(e), 'tilbud'); }
  if (!gjeldende(g)) return;
  // AI-tolking er et valg som er av (tale.ai); da er AI-svaret et forslag som sjekk-skjermen merker gult, ellers reglene som før.
  const ai = aiTolkingPa() ? await aiTolk(tale, v) : null;
  if (!gjeldende(g)) return;
  const r = ai ?? tolkTale(tale, v);
  const linjer = r.linjer.map((l) => ({ ...l, vare: v.find((x) => x.id === l.vare_id) })).filter((l) => l.vare);
  if (!r.kunde.navn && !r.kunde.telefon) return feil('Fikk ikke med kunden.', 'tilbud', tale);
  // Ingen vare, men et ord som ligner starten på en pakke («Raddon», jobb 1775): videre til sjekken, der pakken velges blant forslagene.
  if (!linjer.length && !sjekkTale({ tekst: tale, varer: v, forslag: ai }).pakke.forslag?.length) return feil('Fikk ikke med pakke eller tillegg.', 'tilbud', tale);
  // Adresseoppslaget (modulen «tale») går samtidig med kundesøket; det gir null når det er av, tregt eller uten nett.
  const adr = adresseForslag({ ...r.kunde, tekst: tale });
  let svar;
  try { svar = await kundeFra(r.kunde); } catch (e) { return gjeldende(g) && feil(feiltekst(e), 'tilbud', tale); }
  if (!gjeldende(g)) return;
  // Det som er lagret for denne talen, med faste id-er: blir svaret borte, lages ikke kunde eller tilbud en gang til (K4).
  const forsok = { k: null, t: null, kid: crypto.randomUUID(), tid: crypto.randomUUID(), ai };
  const videre = async (k) => {
    forsok.adr = { forslag: k ? null : await adr, sagt: null };
    if (gjeldende(g)) sjekkSkjerm(k, r.kunde, linjer, tale, forsok, v);
  };
  if (svar.valg) return velg(svar.valg, r.kunde, videre, svar.hint);
  videre(svar.kunde ?? null);
}

/**
 * Flere kunder passer: store knapper (maks 3) + «Ny kunde». Én kunde som ligner (navnet hørt litt feil): «Mente du …?» med
 * hvorfor («Nesten likt navn og samme adresse»). Velges aldri av seg selv.
 */
function velg(liste, tolket, videre, hint = []) {
  lyd(true);
  const grunn = (k) => hint.find((h) => h.kunde === k)?.grunner;
  const under = (k) => [grunn(k) ? `Kunde fra før · ${hintTekst(grunn(k))}` : '', fullAdresse(k) || k.telefon].filter(Boolean).join(' · ');
  const en = liste.length === 1 && grunn(liste[0]);
  skjerm(
    el('h1', { klasse: 'biltittel', tekst: en ? `Mente du ${liste[0].navn}?` : 'Hvilken kunde?' }),
    en ? el('p', { klasse: 'bilunder', id: 'bil-hort', tekst: `Hørte «${tolket.navn}»` }) : '',
    ...liste.map((k) => storKnapp({ 'data-kunde': k.id, klasse: grunn(k) ? 'bilforslag' : '', onclick: () => videre(k) }, null, en ? `Ja, ${k.navn}` : k.navn, under(k))),
    tolket.navn ? storKnapp({ id: 'bil-nykunde', onclick: () => videre(null) }, 'pluss', `Ny kunde: ${tolket.navn}`) : '',
    el('button', { type: 'button', klasse: 'bilvanlig', tekst: 'Avbryt', onclick: tilHjem }));
}

/**
 * Sjekk etter tale (jobb 1690): «Dette hørte jeg» og hvert felt med verdien. Det tolkingen er usikker på eller ikke fant, er gult;
 * ett trykk på et felt åpner det (rett, eller «Stemmer»). Tilleggene står som store av/på-knapper (det som ble hørt er på, merket «hørt»).
 * Tilbudet kommer ikke videre til sending før alt gult er sett: forsok.sett settes først da.
 */
function sjekkSkjerm(kunde, tolket, linjer, tale, forsok, varer) {
  B.steg = 'tilbud';
  const st = forsok.sjekk ??= {
    s: sjekkTale({ tekst: tale, varer, kunde, forslag: forsok.ai }), ov: {}, bekreftet: new Set(), apen: null,
    valgt: new Map(linjer.filter((l) => l.vare.slag === 'tillegg').map((l) => [l.vare_id, l.antall])),
    pakkeId: linjer.find((l) => l.vare.slag === 'pakke')?.vare_id ?? null,
  };
  const hortTillegg = st.s.tillegg.map((t) => t.vare_id);
  const forslag = st.s.pakke.forslag ?? [];
  if (forslag.length && !st.pakkeId && !st.apnetPakke) { st.apen ??= 'pakke'; st.apnetPakke = true; } // valgene står åpne med en gang
  const gjenstar = () => igjenASjekke(st.s, st.bekreftet, { ov: st.ov, pakkeId: st.pakkeId });
  const videreOk = () => kanGaVidere(st.s, st.bekreftet, { ov: st.ov, pakkeId: st.pakkeId });
  const verdi = (f) => st.ov[f] ?? st.s.felt[f].verdi;
  const gul = (f) => gjenstar().includes(f) || (!st.bekreftet.has(f) && st.s.felt[f]?.status === 'mangler' && !verdi(f) && f === 'navn') || (f === 'pakke' && !st.pakkeId);
  const rot = el('div', { klasse: 'sjekk', id: 'bil-sjekk' });
  const bekreft = (f) => { st.bekreftet.add(f); st.apen = null; teg(); };

  const panel = (f) => {
    const inn = el('input', { id: 'sjekk-inn', type: f === 'telefon' ? 'tel' : f === 'epost' ? 'email' : 'text', verdi: verdi(f), autocomplete: 'off', autocapitalize: f === 'epost' ? 'none' : 'words', 'aria-label': FELT_NAVN[f] });
    const lagre = () => { st.ov[f] = inn.value.trim(); bekreft(f); };
    return el('div', { klasse: 'sjekkpanel', id: 'sjekk-panel' }, inn,
      el('div', { klasse: 'sjekkknapper' },
        verdi(f) ? storKnapp({ id: 'sjekk-stemmer', klasse: 'gronn', onclick: () => bekreft(f) }, 'hake', 'Stemmer') : '',
        storKnapp({ id: 'sjekk-lagre', onclick: lagre }, 'blyant', 'Lagre rettingen'),
        el('button', { type: 'button', klasse: 'bilvanlig', id: 'sjekk-lukk', tekst: 'Lukk', onclick: () => { st.apen = null; teg(); } })));
  };
  const rad = (f, tittel, vist, grunn, { klikk = true } = {}) => el('button', { type: 'button', klasse: `sjekkrad${gul(f) ? ' gul' : ''}`, 'data-felt': f, disabled: !klikk,
    'aria-label': `${tittel}: ${vist || 'ikke hørt'}${gul(f) ? ', sjekk' : ''}`, onclick: () => { st.apen = st.apen === f ? null : f; teg(); } },
  el('span', { klasse: 'sjl', tekst: tittel }), el('b', { tekst: vist || '–' }), grunn ? el('small', { tekst: grunn }) : '');
  const grunnTekst = (f) => (st.bekreftet.has(f) ? (st.ov[f] !== undefined ? 'rettet av deg' : 'du har sett den') : st.s.felt[f].grunn);

  function teg() {
    const fastKunde = !!kunde;
    const felter = [['navn', 'Kunde'], ...(st.s.felt.kontakt ? [['kontakt', 'Kontaktperson']] : []), ['adresse', 'Adresse'], ['postnr', 'Postnummer'], ['poststed', 'Sted'], ['telefon', 'Telefon'], ['epost', 'E-post']];
    const tilleggBokser = tilleggKnapper(varer, st.valgt, hortTillegg).map((x) => {
      const sett = (n) => { st.valgt = settAntall(st.valgt, x.vare_id, n); st.bekreftet.add('tillegg'); teg(); };
      return el('div', { klasse: `tillegg${x.pa ? ' pa' : ''}`, 'data-vare': x.navn },
        el('button', { type: 'button', klasse: 'tilleggknapp', 'aria-pressed': String(x.pa), onclick: () => sett(x.pa ? 0 : 1) },
          el('b', { tekst: x.navn }), el('small', { tekst: `${kr(x.pris_ore)}${x.hort ? ' · hørt' : ''}` }), el('span', { klasse: 'tilleggstate', tekst: x.pa ? 'På' : 'Av' })),
        x.pa ? el('div', { klasse: 'teller' },
          el('button', { type: 'button', 'aria-label': `Færre ${x.navn}`, onclick: () => sett(x.antall - 1) }, ikon('minus')),
          el('span', { tekst: String(x.antall), 'aria-live': 'polite' }),
          el('button', { type: 'button', 'aria-label': `Flere ${x.navn}`, onclick: () => sett(x.antall + 1) }, ikon('pluss'))) : '');
    });
    const pakker = varer.filter((x) => x.slag === 'pakke');
    const pakke = pakker.find((x) => x.id === st.pakkeId);
    const igjen = gjenstar();
    const tillegg = igjen.includes('tillegg');
    rot.replaceChildren(
      el('p', { klasse: 'bilover', tekst: 'Dette hørte jeg' }),
      el('p', { klasse: 'bilsitat', id: 'sjekk-hort', tekst: tale }),
      el('p', { klasse: 'bilover', tekst: igjen.length ? `${igjen.length} ${igjen.length === 1 ? 'felt må' : 'felt må'} sjekkes (gule). Trykk på feltet.` : 'Alt er sett.' }),
      ...felter.flatMap(([f, tittel]) => [rad(f, tittel, verdi(f), fastKunde ? 'kunde fra før' : grunnTekst(f), { klikk: !fastKunde }), st.apen === f ? panel(f) : '']),
      rad('pakke', 'Pakke', pakke?.navn ?? '', st.bekreftet.has('pakke') ? 'du har sett den' : st.s.pakke.grunn),
      st.apen === 'pakke' ? el('div', { klasse: 'sjekkpanel', id: 'sjekk-panel' },
        // Hørt «Raddon» (jobb 1775): pakkene ordet kan være, står først og stiplet. Ingen er valgt før brukeren trykker.
        ...[...pakker].sort((a, b) => forslag.includes(b.id) - forslag.includes(a.id)).map((x) => storKnapp({ 'data-vare': x.navn,
          klasse: x.id === st.pakkeId ? 'gul' : forslag.includes(x.id) && !st.pakkeId ? 'bilforslag' : '', onclick: () => { st.pakkeId = x.id; bekreft('pakke'); } },
        null, x.navn, `${kr(x.pris_ore)}${forslag.includes(x.id) && !st.pakkeId ? ` · hørte «${st.s.pakke.hort}»` : ''}`)),
        pakke ? storKnapp({ id: 'sjekk-stemmer', klasse: 'gronn', onclick: () => bekreft('pakke') }, 'hake', 'Stemmer') : '') : '',
      el('p', { klasse: `bilover${tillegg ? ' sjekkgul' : ''}`, id: 'sjekk-tillegg-tittel', tekst: tillegg ? `Tillegg – sjekk: ${st.s.tillegg.find((t) => t.status !== 'ok')?.grunn || st.s.uhort.join(', ')}` : 'Tillegg' }),
      el('div', { klasse: 'tilleggliste', id: 'sjekk-tillegg' }, ...tilleggBokser),
      // Ett trykk for alt gult som er lest og stemmer (ikke noe som mangler): ellers ville hvert felt krevd to trykk med hansker på.
      igjen.length ? storKnapp({ id: 'sjekk-alt-stemmer', klasse: 'gronn', onclick: () => { for (const f of igjen) st.bekreftet.add(f); st.apen = null; teg(); } },
        'hake', 'Det gule stemmer', `${igjen.length} ${igjen.length === 1 ? 'felt' : 'felt'}: ${igjen.map((f) => (f === 'pakke' ? 'Pakke' : f === 'tillegg' ? 'Tillegg' : FELT_NAVN[f])).join(', ')}`) : '',
      storKnapp({ klasse: 'gul', id: 'bil-sjekk-videre', disabled: !videreOk(), onclick: videre }, 'hake', 'Dette stemmer – videre',
        videreOk() ? '' : (!(verdi('navn')) ? 'Kunden mangler' : !st.pakkeId ? 'Velg en pakke' : 'Sjekk de gule feltene først')),
      storKnapp({ id: 'bil-igjen', onclick: () => lytt('tilbud') }, 'mikrofon', 'Si alt på nytt', 'Starter helt på nytt'),
      el('button', { type: 'button', klasse: 'bilvanlig', tekst: 'Avbryt', onclick: tilHjem }));
  }
  function videre() {
    if (!videreOk()) return;
    forsok.sett = true;
    const vareFra = (id) => varer.find((x) => x.id === id);
    const ny = linjerFraValg(st.pakkeId, st.valgt).map((l) => ({ ...l, vare: vareFra(l.vare_id) })).filter((l) => l.vare);
    oppsummer(kunde, { ...tolket, ...st.ov }, ny, tale, forsok);
  }
  lyd(true);
  skjerm(rot);
  teg();
}

function oppsummer(kunde, tolket, linjer, tale, forsok) {
  const navn = kunde?.navn ?? tolket.navn ?? '';
  // Adresseforslaget (forsok.adr) vises bare for en ny kunde som ikke er lagret ennå. Etter trykket: «Bruk det jeg sa» angrer.
  const a = forsok.adr ?? {};
  const aapen = !kunde && !forsok.k;
  const brukForslag = () => { forsok.adr = { forslag: a.forslag, sagt: tolket }; oppsummer(kunde, medAdresse(tolket, a.forslag), linjer, tale, forsok); };
  const angre = () => { forsok.adr = { forslag: a.forslag, sagt: null }; oppsummer(kunde, a.sagt, linjer, tale, forsok); };
  if (!navn) return feil('Fikk ikke med navnet på kunden.', 'tilbud', tale);
  const sum = linjer.reduce((s, l) => s + l.antall * l.vare.pris_ore, 0);
  const adr = kunde ? fullAdresse(kunde) : fullAdresse(tolket);
  const tlf = kunde?.telefon || tolket.telefon || '';
  const tlfMerk = sjekkTelefon(tlf, { sms: true });
  lyd(true);
  skjerm(
    el('p', { klasse: 'bilover', tekst: 'Sjekk at dette stemmer' }),
    el('h1', { klasse: 'biltittel', id: 'bil-kunde', tekst: navn }),
    kunde ? '' : el('p', { klasse: 'bilunder bilny', tekst: 'Ny kunde' }),
    !kunde && tolket.kontakt ? el('p', { klasse: 'bilunder', id: 'bil-kontakt', tekst: `Kontaktperson: ${tolket.kontakt}` }) : '',
    adr ? el('p', { klasse: 'bilunder', id: 'bil-adr', tekst: adr }) : '',
    aapen && a.forslag && !a.sagt ? adresseKnapp(a.forslag, brukForslag) : '',
    aapen && a.sagt ? el('button', { type: 'button', klasse: 'bilvanlig', id: 'bil-adresse-angre', tekst: `Bruk det jeg sa: ${fullAdresse(a.sagt) || 'ingen adresse'}`, onclick: angre }) : '',
    tlf ? el('p', { klasse: 'bilunder', id: 'bil-tlf', tekst: tlf }) : '',
    tlfMerk ? el('p', { klasse: 'bilvarsel', id: 'bil-tlf-merk', tekst: tlfMerk }) : '',
    el('ul', { klasse: 'billinjer', id: 'bil-linjer' }, ...linjer.map((l) => el('li', {}, el('span', { tekst: `${l.antall > 1 ? `${l.antall} × ` : ''}${l.vare.navn}` }), el('b', { tekst: kr(l.antall * l.vare.pris_ore) })))),
    el('p', { klasse: 'bilsum', id: 'bil-sum', tekst: kr(sum) }),
    storKnapp({ klasse: 'gul', id: 'bil-send', onclick: () => bekreftSend(kunde, tolket, linjer, sum, navn, tale, forsok) }, 'send', 'Lag lenke og send'),
    // Ett feil ord (gatenavn, etternavn, et siffer): rett det med tastaturet i det vanlige skjemaet (M4).
    storKnapp({ id: 'bil-rett', onclick: () => rett(kunde, tolket, linjer, tale, forsok) }, 'blyant', 'Rett', 'Skriv om det som er feil'),
    storKnapp({ id: 'bil-igjen', onclick: () => lytt('tilbud') }, 'mikrofon', 'Si alt på nytt', 'Starter helt på nytt'),
    el('button', { type: 'button', klasse: 'bilvanlig', tekst: 'Avbryt', onclick: tilHjem }));
  lesOpp(tilbudOpplesning(navn, linjer.map((l) => ({ navn: l.vare.navn, antall: l.antall })), sum));
}

/** «Rett»: det vanlige tilbudsskjemaet, ferdig utfylt. Sendes det derfra, er det samme send-skjerm som ellers. */
async function rett(kunde, tolket, linjer, tale, forsok) {
  try { globalThis.speechSynthesis?.cancel(); } catch { /* */ }
  const g = B.gang;
  // Ny kunde: feltene kan rettes. Er kunden alt lagret i et forsøk som ikke kom helt fram, gir samme id (kundeId) den
  // samme kunden, og det som er rettet, lagres på den (ingen dobbel kunde, ingen rettinger borte).
  await nyttTilbud({ utfylt: { kunde, tolket: kundefelt(tolket), linjer: linjer.map((l) => ({ vare_id: l.vare_id, antall: l.antall })), tale,
    kundeId: forsok?.kid, tilbudId: forsok?.tid } });
  if (gjeldende(g)) tilHjem();
}

/** Stor bekreftelse før noe sendes. */
function bekreftSend(kunde, tolket, linjer, sum, navn, tale, forsok) {
  try { globalThis.speechSynthesis?.cancel(); } catch { /* */ }
  // Det som allerede er lagret for denne talen (feiler nettet midt i, lages ikke kunde/tilbud på nytt ved nytt trykk).
  forsok.k ??= kunde;
  const tlf = forsok.k?.telefon || tolket.telefon || '';
  const tlfMerk = sjekkTelefon(tlf, { sms: true });
  const vist = Date.now();
  skjerm(
    el('div', { klasse: 'bilbekreft' },
      el('p', { klasse: 'bilover', tekst: 'Lage lenken og sende tilbudet?' }),
      el('h1', { klasse: 'biltittel', tekst: navn }),
      el('p', { klasse: 'bilunder', id: 'bil-bekreft-adr', tekst: kunde ? fullAdresse(kunde) : fullAdresse(tolket) }),
      el('p', { klasse: 'bilunder', tekst: tlf }),
      tlfMerk ? el('p', { klasse: 'bilvarsel', id: 'bil-bekreft-tlf-merk', tekst: tlfMerk }) : '',
      el('p', { klasse: 'bilsum', tekst: kr(sum) })),
    // Et dobbelttrykk på «Send» skal ikke treffe «Ja, send»: trykk de første 0,7 s teller ikke.
    storKnapp({ klasse: 'gronn', id: 'bil-ja', onclick: (ev) => { if (Date.now() - vist >= 700) send(ev.currentTarget, forsok, tolket, linjer, navn); } }, 'hake', 'Ja, send'),
    storKnapp({ id: 'bil-nei', onclick: () => oppsummer(kunde, tolket, linjer, tale, forsok) }, null, 'Nei, tilbake'));
}

// kontakt = kontaktpersonen fra talen (jobb 1775): står i skjemaet for seg, og blir kundens notat når kunden lagres (kundeMedKontakt).
const kundefelt = (tolket) => Object.fromEntries(['navn', 'kontakt', 'adresse', 'postnr', 'poststed', 'telefon', 'epost'].filter((f) => tolket[f]).map((f) => [f, tolket[f]]));

async function send(knapp, forsok, tolket, linjer, navn) {
  if (knapp.disabled) return;
  if (!forsok.sett) { melding('Sjekk først det som ble hørt.', { feil: true }); return; } // ingen sending uten sjekk-skjermen (jobb 1690)
  knapp.disabled = true;
  const g = B.gang;
  try {
    forsok.k ??= (await lagreKunde(null, kundeMedKontakt(kundefelt(tolket)), { id: forsok.kid })).rad;
    // Firmaets mal for pakken, som når tilbudet lages i skjemaet (jobb 1658: fra bilen fikk kunden før det enkle arket).
    const pakke = linjer.find((l) => l.vare?.slag === 'pakke')?.vare;
    const mal = pakke ? malForPakke(tilbudFirma().tilbudmaler ?? [], pakke.navn) : null;
    forsok.t ??= await lagreTilbud(null, { kunde_id: forsok.k.id, linjer: linjer.map((l) => ({ vare_id: l.vare_id, antall: l.antall })), notat: tilbudTekstForslag(tilbudFirma()), gyldig_til: plussDager(isoIdag(), tilbudDager(tilbudFirma())), ...(mal ? { innhold: nyttInnhold(mal) } : {}) }, 0, { id: forsok.tid });
    const sendt = await sendTilbud(forsok.t);
    if (gjeldende(g)) sendtSkjerm(sendt, forsok.k, navn);
  } catch (e) { knapp.disabled = false; lyd(false); melding(feiltekst(e), { feil: true }); }
}

function sendtSkjerm(t, k, navn) {
  B.steg = 'sendt';
  lyd(true);
  const lenke = kundeLenke(t.token);
  const tekst = smsTekst(S.firma.firma_navn, lenke);
  const tlf = k.telefon || t.kunde_telefon;
  const tlfMerk = sjekkTelefon(tlf, { sms: true });
  skjerm(
    el('div', { klasse: 'bilok', id: 'bil-ok' }, ikon('hake'), el('h1', { tekst: 'Lenken er klar' }), el('p', { tekst: `${navn} · ${kr(t.sum_ore)}` })),
    tlfMerk ? el('p', { klasse: 'bilvarsel', id: 'bil-sendt-tlf-merk', tekst: tlfMerk }) : '',
    // En sendeknapp er brukt (jobb 1783): tilbudet går fra «Lenke laget – ikke sendt» til «Sendt» (stille; feil stopper ikke SMS-en).
    tlf ? storKnapp({ href: smsLenke(tlf, tekst, erIos()), klasse: 'gul', id: 'bil-sms', onclick: () => { merkTilbudDelt(t).catch(() => {}); } }, 'melding', `Send SMS til ${navn}`, tlf)
      : storKnapp({ klasse: 'gul', id: 'bil-del', onclick: async () => { if (await del(lenke, tekst)) merkTilbudDelt(t).catch(() => {}); } }, 'lenke', 'Del lenken'),
    storKnapp({ id: 'bil-hjem', onclick: tilHjem }, null, 'Ferdig'));
  lesOpp(`Lenken til ${navn} er klar. Send den på SMS.`);
}

/** Del eller kopier lenka. Gir true når den er delt/kopiert (ikke ved avbrutt deling eller feil). */
async function del(lenke, tekst) {
  try {
    if (navigator.share) { await navigator.share({ text: tekst }); return true; }
    await navigator.clipboard.writeText(lenke); melding('Lenken er kopiert.');
    return true;
  } catch (e) { if (e?.name !== 'AbortError') melding('Kunne ikke dele lenken.', { feil: true }); return false; }
}

// ---------------------------------------------------------------- henvendelse

async function visHenvendelse(tale) {
  B.steg = 'henvendelse';
  const g = B.gang;
  const r = tolkTale(tale, []);
  if (!r.kunde.navn && !r.kunde.telefon) return feil('Fikk ikke med navn eller telefon.', 'henvendelse', tale);
  const adr = adresseForslag({ ...r.kunde, tekst: tale }); // samtidig med kundesøket (modulen «tale»)
  let svar;
  try { svar = await kundeFra(r.kunde); } catch (e) { return gjeldende(g) && feil(feiltekst(e), 'henvendelse', tale); }
  if (!gjeldende(g)) return;
  const vis_ = async (k) => { const forslag = k ? null : await adr; if (gjeldende(g)) henvendelse(k, r.kunde, tale, { forslag, sagt: null }); };
  if (svar.valg) return velg(svar.valg, r.kunde, vis_, svar.hint);
  vis_(svar.kunde ?? null);
}

function henvendelse(kunde, tolket, tale, adr = {}, forsok = { kunde, lagret: false, id: crypto.randomUUID(), usikker: false, dag: isoIdag() }) {
  // Adresseforslaget: bare før noe er lagret (samme forsøk, samme id, så det aldri blir to kunder).
  const aapen = !kunde && !forsok.lagret && !forsok.usikker;
  const navn = kunde?.navn ?? tolket.navn ?? tolket.telefon;
  lyd(true);
  skjerm(
    el('p', { klasse: 'bilover', tekst: 'Sjekk at dette stemmer' }),
    el('h1', { klasse: 'biltittel', id: 'bil-kunde', tekst: navn }),
    kunde ? '' : el('p', { klasse: 'bilunder bilny', tekst: 'Ny kunde' }),
    !kunde && tolket.kontakt ? el('p', { klasse: 'bilunder', id: 'bil-kontakt', tekst: `Kontaktperson: ${tolket.kontakt}` }) : '',
    el('p', { klasse: 'bilunder', id: 'bil-adr', tekst: kunde ? fullAdresse(kunde) : fullAdresse(tolket) }),
    aapen && adr.forslag && !adr.sagt ? adresseKnapp(adr.forslag, () => henvendelse(kunde, medAdresse(tolket, adr.forslag), tale, { forslag: adr.forslag, sagt: tolket }, forsok)) : '',
    aapen && adr.sagt ? el('button', { type: 'button', klasse: 'bilvanlig', id: 'bil-adresse-angre', tekst: `Bruk det jeg sa: ${fullAdresse(adr.sagt) || 'ingen adresse'}`,
      onclick: () => henvendelse(kunde, adr.sagt, tale, { forslag: adr.forslag, sagt: null }, forsok) }) : '',
    el('p', { klasse: 'bilunder', tekst: kunde?.telefon || tolket.telefon || '' }),
    el('p', { klasse: 'bilsitat', id: 'bil-sitat', tekst: tale }),
    storKnapp({ klasse: 'gul', id: 'bil-lagre', onclick: (ev) => lagreHenvendelse(ev.currentTarget, forsok, tolket, tale, navn) }, 'hake', 'Lagre'),
    storKnapp({ id: 'bil-igjen', onclick: () => lytt('henvendelse') }, 'mikrofon', 'Si alt på nytt', 'Starter helt på nytt'),
    el('button', { type: 'button', klasse: 'bilvanlig', tekst: 'Avbryt', onclick: tilHjem }));
  lesOpp(`Henvendelse fra ${navn}.`);
}

async function lagreHenvendelse(knapp, forsok, tolket, tale, navn) {
  if (knapp.disabled) return;
  knapp.disabled = true;
  const g = B.gang;
  try {
    if (!forsok.lagret) {
      if (forsok.kunde) {
        const fersk = (await hentKunde(forsok.kunde.id)) ?? forsok.kunde;
        // Kom forrige trykk (samme skjerm) fram, men ikke svaret, står henvendelsen alt øverst i notatet: aldri to ganger
        // (jobb 1403). Bare etter et forsøk som feilet – en ny henvendelse med samme ord legges alltid til.
        const linje = henvendelseNotat('', tale, forsok.dag);
        if (!(forsok.usikker && String(fersk.notat ?? '').trim().split('\n')[0].trim() === linje)) {
          const notat = henvendelseNotat(fersk.notat, tale, forsok.dag);
          if (notat.length > 4000) throw new Error('Notatet til kunden er fullt. Rydd i det under Kunder.');
          await lagreKunde(fersk, { notat });
        }
      } else {
        const felt = kundefelt(tolket);
        felt.navn ||= tolket.telefon;
        felt.notat = henvendelseNotat('', tale);
        await lagreKunde(null, felt, { id: forsok.id }); // fast id: svaret ble borte → én kunde (K4)
      }
      forsok.lagret = true;
    }
  } catch (e) { forsok.usikker = true; knapp.disabled = false; lyd(false); melding(feiltekst(e), { feil: true }); return; }
  if (!gjeldende(g)) return;
  B.steg = 'lagret';
  lyd(true);
  skjerm(
    el('div', { klasse: 'bilok', id: 'bil-ok' }, ikon('hake'), el('h1', { tekst: 'Lagret' }), el('p', { tekst: `${navn} ligger under Kunder.` })),
    storKnapp({ klasse: 'gul', id: 'bil-hjem', onclick: tilHjem }, null, 'Ferdig'));
  lesOpp('Lagret.');
}

// ---------------------------------------------------------------- notat (jobb 1285)

/** Notatet slik det ble sagt: stor tekst, «Lagre» (ett trykk), «Si alt på nytt». Lagres på kunden til neste jobb. */
function visNotat(tale) {
  B.steg = 'notat';
  const kunde = B.notatKunde;
  if (!kunde) return tilHjem();
  const forsok = { id: crypto.randomUUID() };
  lyd(true);
  skjerm(
    el('p', { klasse: 'bilover', tekst: 'Sjekk at dette stemmer' }),
    el('h1', { klasse: 'biltittel', id: 'bil-kunde', tekst: kunde.navn }),
    el('p', { klasse: 'bilsitat', id: 'bil-sitat', tekst: tale }),
    storKnapp({ klasse: 'gul', id: 'bil-notat-lagre', onclick: (ev) => lagreNotat(ev.currentTarget, forsok, kunde, tale) }, 'hake', 'Lagre notat'),
    storKnapp({ id: 'bil-igjen', onclick: () => lytt('notat') }, 'mikrofon', 'Si alt på nytt', 'Starter helt på nytt'),
    el('button', { type: 'button', klasse: 'bilvanlig', id: 'bil-avbryt', tekst: 'Avbryt', onclick: tilHjem }));
  lesOpp('Notat. Trykk Lagre.');
}

async function lagreNotat(knapp, forsok, kunde, tale) {
  if (knapp.disabled) return;
  knapp.disabled = true;
  const g = B.gang;
  let r;
  try { r = await lagreNytt({ kunde: kunde.id, tekst: tale, id: forsok.id, avtale: kunde.avtale ?? null, avtaleType: kunde.type ?? null }); } catch (e) { knapp.disabled = false; lyd(false); melding(feiltekst(e), { feil: true }); return; }
  if (!gjeldende(g)) return;
  B.steg = 'lagret';
  lyd(true);
  skjerm(
    el('div', { klasse: 'bilok', id: 'bil-ok' }, ikon('hake'), el('h1', { tekst: r.venter ? 'Venter på nett' : 'Notatet er lagret' }),
      el('p', { tekst: r.venter ? 'Sendes av seg selv når nettet er tilbake. Ikke lukk siden.' : `Ligger på ${kunde.navn}.` })),
    storKnapp({ klasse: 'gul', id: 'bil-hjem', onclick: tilHjem }, null, 'Ferdig'));
  lesOpp(r.venter ? 'Notatet sendes når nettet er tilbake.' : 'Notatet er lagret.');
}

// ---------------------------------------------------------------- avvik

/** Avviket slik det ble sagt: stor tekst, «Send» (ett trykk), «Si alt på nytt». Uten kunde (kan legges til av admin). */
function visAvvik(tale) {
  B.steg = 'avvik';
  const forsok = { id: crypto.randomUUID(), meldt: false };
  lyd(true);
  skjerm(
    el('p', { klasse: 'bilover', tekst: 'Sjekk at dette stemmer' }),
    el('p', { klasse: 'bilsitat', id: 'bil-sitat', tekst: tale }),
    storKnapp({ klasse: 'gul', id: 'bil-avvik-send', onclick: (ev) => sendAvvik(ev.currentTarget, forsok, tale) }, 'send', 'Send'),
    storKnapp({ id: 'bil-igjen', onclick: () => lytt('avvik') }, 'mikrofon', 'Si alt på nytt', 'Starter helt på nytt'),
    el('button', { type: 'button', klasse: 'bilvanlig', tekst: 'Avbryt', onclick: tilHjem }));
  lesOpp('Avvik. Trykk Send.');
}

async function sendAvvik(knapp, forsok, tale) {
  if (knapp.disabled) return;
  knapp.disabled = true;
  const g = B.gang;
  try { await meldAvvik(forsok, { tekst: tale }); } catch (e) { knapp.disabled = false; lyd(false); melding(feiltekst(e), { feil: true }); return; }
  if (!gjeldende(g)) return;
  B.steg = 'lagret';
  lyd(true);
  skjerm(
    el('div', { klasse: 'bilok', id: 'bil-ok' }, ikon('hake'), el('h1', { tekst: 'Avviket er meldt' })),
    storKnapp({ klasse: 'gul', id: 'bil-hjem', onclick: tilHjem }, null, 'Ferdig'));
  lesOpp('Avviket er meldt.');
}

// ---------------------------------------------------------------- felles

function feil(tekst, hva, tale = '') {
  lyd(false);
  skjerm(
    el('div', { klasse: 'bilfeil', id: 'bil-feil' }, el('h1', { tekst }), tale ? el('p', { klasse: 'bilsitat', tekst: tale }) : ''),
    storKnapp({ klasse: 'gul', id: 'bil-igjen', onclick: () => lytt(hva) }, 'mikrofon', 'Si det på nytt'),
    el('button', { type: 'button', klasse: 'bilvanlig', tekst: 'Avbryt', onclick: tilHjem }));
  lesOpp(tekst);
}

function tilHjem() { stopp(); B.steg = 'hjem'; tegnHjem(); lastJobb().catch(() => {}); }
