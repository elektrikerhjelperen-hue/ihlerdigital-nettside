// «Montører» (jobb 1190, overleveringen til Karl punkt 2b): bedriftens folk fra PC-en – navn/e-post, rolle, status
// (invitert/med) og åpne oppgaver. Installatøren inviterer, endrer rolle, setter adgangskoder (Full/Ingen, jobb 1153) og fjerner;
// kontor ser lista. Samme RPC-er som appen (S5, migrering 36/43/50), ingen nye tabeller:
//   medlemsliste, lag_invitasjon, trekk_invitasjon, endre_rolle, sett_tilgang, fjern_medlem + select på invitasjon (RLS: Medlemmer Full).
// Serveren sender ikke e-post: invitasjonen bindes til e-posten (B2, migrering 43), og siden lager teksten (som appens «Del lenke og kode»)
// til e-postprogrammet eller utklippstavla. Fjernet montør: serveren gjør de åpne oppgavene «ikke tildelt» (E1), som i appen.
// All tekst med textContent (el()). Ingenting her lagres i nettleseren.
import { kall, rpc } from './api.js';
import { lager, aapneOppgaver, tildeltTil, harNivaa, hentEndringer } from './data.js';
import { el, vis, feiltekst, bekreft, datoKort, registrerUlagret } from './ui.js';

export const ROLLER = [
  { kode: 'montor', navn: 'Montør', om: 'Kunder, rom, kursfortegnelser, kontroller og bilder: se og endre. Kan ikke slette.' },
  { kode: 'laerling', navn: 'Lærling', om: 'Som montør, men kursfortegnelser og kontroller bare som forslag. Kan ikke slette.' },
  { kode: 'kontor', navn: 'Kontor', om: 'Kunder og PDF, ser abonnementet. Rom og målinger bare se. Bruker også denne nettsiden.' },
  { kode: 'installator', navn: 'Installatør', om: 'Alt, også medlemmer, abonnement og sletting.' },
];
export const rolleNavn = (r) => ROLLER.find((x) => x.kode === r)?.navn ?? r;
// Lenka appen åpner (InvitasjonsKode.lenke i iOS-appen).
export const lenke = (kode) => `elektrikerhjelpen://bli-med?kode=${encodeURIComponent(kode)}`;
export const visKortKode = (k) => (String(k ?? '').length === 6 ? `${k.slice(0, 3)} ${k.slice(3)}` : String(k ?? ''));
export const gyldigEpost = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(s ?? '').trim()) && String(s).trim().length <= 254;

/** Teksten som sendes (samme som appens delTekst, uten navn på den som inviteres). */
export const dagerIgjen = (utloper, naa = new Date()) => (utloper ? Math.max(1, Math.round((new Date(utloper).getTime() - naa.getTime()) / 864e5)) : 7);

export function invitasjonTekst({ bedrift, rolle, kode, kortKode, utloper }, naa = new Date()) {
  const dager = dagerIgjen(utloper, naa);
  return `Bli med i ${bedrift} i Elektrikerhjelpen som ${rolleNavn(rolle).toLocaleLowerCase('nb')}.\n\n`
    + `Trykk på lenka på telefonen (iPhone eller Android) der appen er installert:\n${lenke(kode)}\n\n`
    + `Eller åpne appen › Konto og info › Sikkerhetskopi og synk › «Jeg har en invitasjon», og skriv koden ${visKortKode(kortKode)}.\n\n`
    + `Koden virker én gang og i ${dager} dager, og bare når du logger inn med denne e-posten.`;
}

/** mailto-lenke med emne og tekst (åpner e-postprogrammet; nettsiden sender ingenting selv). */
export function epostLenke(epost, tekst, bedrift) {
  const emne = `Invitasjon til ${bedrift} i Elektrikerhjelpen`;
  return `mailto:${encodeURIComponent(String(epost).trim())}?subject=${encodeURIComponent(emne)}&body=${encodeURIComponent(tekst)}`;
}

/** Adgangskoder: alt over «ingen» er tilgang (jobb 1153: Full eller Ingen; lærling får Endre). */
export const harKoder = (nivaa) => !!nivaa && nivaa !== 'ingen';

/**
 * Radene på siden. `liste` = svaret fra medlemsliste (null for kontor: da brukes tildeling_medlemmer, uten e-post),
 * `inv` = åpne invitasjoner, `aapne` = medlem_id → antall åpne oppgaver.
 */
export function rader({ liste, medlemmer, inv = [], aapne = new Map() }) {
  const ut = [];
  if (liste) {
    for (const m of liste.medlemmer ?? []) {
      const epost = m.epost ?? '';
      ut.push({
        type: 'medlem', id: m.medlem_id, navn: m.navn || epost.split('@')[0] || 'Uten navn', epost, rolle: m.rolle,
        status: m.status === 'aktiv' ? 'med' : 'fjernet', erEier: !!m.er_eier, erMeg: m.medlem_id === lager.tilgang?.medlem_id,
        koder: m.nivaa?.adgangskoder ?? null, aapne: aapne.get(m.medlem_id) ?? 0, fjernetTid: m.fjernet_tid ?? null,
      });
    }
  } else {
    for (const m of medlemmer ?? []) {
      if (!m.aktiv) continue;
      ut.push({ type: 'medlem', id: m.medlem_id, navn: m.navn || 'Uten navn', epost: '', rolle: m.rolle, status: 'med', erMeg: !!m.er_meg, aapne: aapne.get(m.medlem_id) ?? 0 });
    }
  }
  for (const i of inv) {
    ut.push({ type: 'inv', id: i.id, navn: i.epost || i.telefon || 'Uten e-post', epost: i.epost ?? '', rolle: i.rolle, status: 'invitert', kode: i.kode, kortKode: i.kort_kode, utloper: i.utloper, aapne: 0 });
  }
  const orden = { med: 0, invitert: 1, fjernet: 2 };
  return ut.sort((a, b) => orden[a.status] - orden[b.status] || a.navn.localeCompare(b.navn, 'nb'));
}

// ---------------------------------------------------------------- tilstand (bare i minnet)

let ctx = { tegn: () => {} };
/** app.js gir: tegn(). */
export function settOppMontorer(c) { ctx = c; }

let liste = null; // medlemsliste-svaret (installatør; kontor har ikke Medlemmer: Se)
let inv = []; // åpne invitasjoner (bare installatøren)
let hentetTid = 0;
let henter = null;
let feil = null;
let ny = null; // invitasjonen som nettopp ble laget (viser kode og tekst)
let travel = false; // en endring pågår (knappene er av)
let visFjernet = false;
let utkast = { epost: '', rolle: 'montor' }; // det som står i «Inviter ny» (tegnes ikke bort av en ny tegning eller en feil)
let generasjon = 0; // økes ved utlogging/bytte av bedrift, så en gammel henting ikke rører den nye tilstanden
// B1/B2 (jobb 1517): en påbegynt invitasjon gir F5-varsel og legges tilbake etter ny innlogging.
registrerUlagret('invitasjon', {
  hent: () => (utkast.epost.trim() ? { ...utkast } : null),
  gjenopprett: (d) => { utkast = { epost: String(d.epost ?? ''), rolle: d.rolle || 'montor' }; },
});
export function tomMontorer() {
  liste = null; inv = []; hentetTid = 0; henter = null; feil = null; ny = null; travel = false; visFjernet = false;
  utkast = { epost: '', rolle: 'montor' }; generasjon++;
}
// Kolonnene som leses fra invitasjon (bare installatøren, RLS: Medlemmer Full). Koden trengs for «Send igjen».
export const KOLONNER_INV = 'id,rolle,epost,telefon,kode,kort_kode,utloper';

/** Bare installatøren endrer (oppgaven, punkt 3). Serveren sjekker uansett (Medlemmer: Full). */
export const kanEndreFolk = () => lager.erInstallator && harNivaa('medlemmer', 'full');

/** Henter lista. `tving` = alltid ferskt: venter på en henting som alt går (den kan være startet før endringen) og henter på nytt. */
export async function hentMontorer({ tving = false } = {}) {
  if (henter) {
    if (!tving) return henter;
    const forrige = henter;
    await forrige.catch(() => {});
    if (henter && henter !== forrige) return hentMontorer({ tving }); // en annen startet imens: vent på den også
  }
  if (!tving && Date.now() - hentetTid < 60_000) return undefined;
  const b = lager.bedrift?.id;
  if (!b) return undefined;
  const gen = generasjon;
  // Kroppen startes først etter at `henter` er satt (uten await inni, f.eks. for kontoret, ville den ellers løpt ferdig før).
  const p = Promise.resolve().then(async () => {
    try {
      const l = harNivaa('medlemmer', 'se') ? await rpc('medlemsliste', { p_bedrift: b }) : null;
      const i = harNivaa('medlemmer', 'full')
        ? await kall('GET', `/rest/v1/invitasjon?select=${KOLONNER_INV}&bedrift_id=eq.${b}`
          + `&brukt_tid=is.null&trukket_tid=is.null&utloper=gt.${encodeURIComponent(new Date().toISOString())}&order=utloper.desc`)
        : [];
      if (gen !== generasjon || lager.bedrift?.id !== b) return; // byttet bedrift / logget ut imens
      liste = l; inv = i ?? []; feil = null; hentetTid = Date.now();
    } catch (e) {
      if (e.status === 401) throw e; // api.js logger ut
      if (gen !== generasjon) return;
      feil = e; hentetTid = Date.now();
    } finally {
      if (henter === p) henter = null;
    }
    ctx.tegn();
  });
  henter = p;
  return p;
}

/** Etter en endring: tildelinger og medlemmer på nytt. En henting som alt går (uten medlemmer, kanskje fra før endringen) ventes ut først. */
async function hentAltPaaNytt() {
  await hentEndringer().catch(() => {});
  await hentEndringer({ medlemmer: true });
}

async function endring(fn, { medlemmer = true } = {}) {
  if (travel) { ctx.tegn(); return undefined; } // en annen endring går: tegn velgerne tilbake til det som er lagret
  travel = true; ctx.tegn();
  try {
    return await fn();
  } catch (e) {
    console.error(e);
    vis(feiltekst(e), { feil: true });
    return undefined;
  } finally {
    travel = false;
    await hentMontorer({ tving: true }).catch(() => {});
    // Navnene i menyen, kalenderen og tildelingene (fjernet montør → «ikke tildelt»).
    if (medlemmer) await hentAltPaaNytt().catch(() => {});
    ctx.tegn();
  }
}

// ---------------------------------------------------------------- handlinger

async function inviter(skjema) {
  const epost = skjema.querySelector('[name=epost]').value.trim();
  const rolle = skjema.querySelector('[name=rolle]').value;
  if (!gyldigEpost(epost)) { vis('Skriv en gyldig e-post.', { feil: true }); skjema.querySelector('[name=epost]').focus(); return; }
  const finnes = rader({ liste, inv }).find((r) => r.status !== 'fjernet' && r.epost && r.epost.toLowerCase() === epost.toLowerCase());
  if (finnes?.status === 'med') { vis(`${epost} er allerede med i bedriften.`, { feil: true }); return; }
  if (finnes?.status === 'invitert'
    && !(await bekreft('Invitere på nytt?', `${epost} har allerede en åpen invitasjon. Den gamle koden virker fortsatt til du trekker den tilbake.`, 'Lag ny'))) return;
  utkast = { epost, rolle };
  await endring(async () => {
    const for_ = new Set(inv.map((i) => i.id));
    let svar;
    try {
      svar = await rpc('lag_invitasjon', { p_bedrift: lager.bedrift.id, p_rolle: rolle, p_epost: epost, p_telefon: null });
    } catch (e) {
      if (e.status) throw e; // serveren svarte med feil: ingenting ble laget
      // K4 (jobb 1516): svaret ble borte. Kom invitasjonen fram, bruk den i stedet for å be om en ny (to gyldige koder).
      await hentMontorer({ tving: true }).catch(() => {});
      const funnet = inv.find((i) => !for_.has(i.id) && (i.epost ?? '').toLowerCase() === epost.toLowerCase());
      if (!funnet) throw e;
      svar = { kode: funnet.kode, kort_kode: funnet.kort_kode, utloper: funnet.utloper };
    }
    const r = Array.isArray(svar) ? svar[0] : svar;
    if (!r?.kode) throw new Error('Serveren svarte ikke med en kode.');
    ny = { epost, rolle, kode: r.kode, kortKode: r.kort_kode, utloper: r.utloper };
    utkast = { epost: '', rolle: 'montor' };
    vis(`Invitasjonen til ${epost} er laget. Send den på e-post eller kopier teksten.`, { ms: 6000 });
  }, { medlemmer: false });
}

async function trekk(r) {
  if (!(await bekreft('Trekke tilbake invitasjonen?', `Koden til ${r.navn} slutter å virke med en gang.`, 'Trekk tilbake'))) return;
  await endring(async () => {
    const ok = await rpc('trekk_invitasjon', { p_invitasjon: r.id });
    if (ny?.kode === r.kode) ny = null;
    vis(ok === false ? 'Invitasjonen var allerede brukt eller trukket.' : 'Invitasjonen er trukket tilbake.', { ms: 5000 });
  }, { medlemmer: false });
}

async function nyRolle(r, rolle, select) {
  const ro = ROLLER.find((x) => x.kode === rolle);
  if (!(await bekreft(`Gjøre ${r.navn} til ${ro.navn.toLocaleLowerCase('nb')}?`, ro.om, 'Endre rolle'))) { select.value = r.rolle; return; }
  await endring(async () => {
    await rpc('endre_rolle', { p_medlem: r.id, p_rolle: rolle });
    vis(`${r.navn} er nå ${ro.navn.toLocaleLowerCase('nb')}.`, { ms: 5000 });
  });
}

async function settKoder(r, full, select) {
  const sporsmal = full
    ? ['Gi tilgang til adgangskoder?', `${r.navn} kan se adgangskodene til alle kundene i appen. Hver visning logges.`, 'Gi tilgang']
    : ['Ta bort tilgangen til adgangskoder?', `${r.navn} ser ikke adgangskodene lenger. Koder som alt er sett, bør byttes hvis personen slutter.`, 'Ta bort'];
  if (!(await bekreft(...sporsmal))) { select.value = harKoder(r.koder) ? 'full' : 'ingen'; return; }
  await endring(async () => {
    const n = await rpc('sett_tilgang', { p_medlem: r.id, p_omraade: 'adgangskoder', p_nivaa: full ? 'full' : 'ingen' });
    vis(harKoder(n) ? `${r.navn} har tilgang til adgangskoder.` : `${r.navn} har ikke tilgang til adgangskoder.`, { ms: 5000 });
  }, { medlemmer: false });
}

async function fjern(r) {
  const n = r.aapne;
  const tekst = `${r.navn} mister tilgangen med en gang, også i appen. `
    + (n ? `${n} ${n === 1 ? 'åpen oppgave' : 'åpne oppgaver'} blir «ikke tildelt» og havner i Innboks. ` : '')
    + 'Ingen kunder, bilder eller skjemaer slettes. Vil personen tilbake, må du invitere på nytt.';
  if (!(await bekreft(`Fjerne ${r.navn} fra bedriften?`, tekst, 'Fjern'))) return;
  await endring(async () => {
    await rpc('fjern_medlem', { p_medlem: r.id });
    vis(`${r.navn} er fjernet.${n ? ` ${n} oppgave${n === 1 ? '' : 'r'} er ikke tildelt lenger.` : ''}`, { ms: 8000 });
  });
}

async function kopier(tekst) {
  try { await navigator.clipboard.writeText(tekst); vis('Teksten er kopiert. Lim den inn i en e-post eller SMS.', { ms: 4000 }); } catch {
    vis('Kunne ikke kopiere. Merk teksten og kopier selv.', { feil: true });
  }
}

// ---------------------------------------------------------------- visning

/** Antall som er med (samme tall i menyen og tittelen). Før lista er hentet: fra tildeling_medlemmer. */
export function antallMed() {
  return rader({ liste, medlemmer: lager.medlemmer }).filter((x) => x.status === 'med').length;
}

export function montorerTittel() {
  const r = rader({ liste, medlemmer: lager.medlemmer, inv });
  const med = r.filter((x) => x.status === 'med').length;
  const invitert = r.filter((x) => x.status === 'invitert').length;
  return { tittel: 'Montører', under: `${med} med${invitert ? ` · ${invitert} invitert` : ''}` };
}

function delBoks(d) {
  const tekst = invitasjonTekst({ bedrift: lager.bedrift.navn, ...d });
  return el('div', { klasse: 'inv-boks', 'data-test': 'inv-ny' },
    el('div', { klasse: 'inv-topp' },
      el('div', {}, el('strong', { tekst: `Invitasjon til ${d.epost}` }), el('div', { klasse: 'under', tekst: `${rolleNavn(d.rolle)} · koden virker én gang, i ${dagerIgjen(d.utloper)} dager til, og bare for denne e-posten` })),
      el('div', { klasse: 'inv-kode', 'data-test': 'inv-kode', tekst: visKortKode(d.kortKode) })),
    el('pre', { klasse: 'inv-tekst', tekst }),
    el('div', { klasse: 'knapper' },
      el('a', { klasse: 'hoved', href: epostLenke(d.epost, tekst, lager.bedrift.navn), 'data-test': 'inv-epost', tekst: 'Åpne i e-post' }),
      el('button', { type: 'button', klasse: 'knapp', 'data-test': 'inv-kopier', tekst: 'Kopier tekst', onclick: () => kopier(tekst) }),
      el('button', { type: 'button', klasse: 'knapp lenke-knapp', tekst: 'Lukk', onclick: () => { ny = null; ctx.tegn(); } })));
}

function inviterSkjema() {
  const skjema = el('form', { klasse: 'inv-skjema', 'data-test': 'inv-skjema', novalidate: true },
    el('label', {}, 'E-post', el('input', { type: 'email', name: 'epost', autocomplete: 'off', maxlength: '254', placeholder: 'navn@firma.no', 'data-test': 'inv-epost-felt',
      value: utkast.epost || null, oninput: (e) => { utkast.epost = e.target.value; } })),
    el('label', {}, 'Rolle', el('select', { name: 'rolle', 'data-test': 'inv-rolle', onchange: (e) => { utkast.rolle = e.target.value; } },
      ...ROLLER.map((r) => el('option', { value: r.kode, tekst: r.navn, selected: r.kode === utkast.rolle })))),
    el('button', { type: 'submit', klasse: 'hoved', disabled: travel, 'data-test': 'inv-lag', tekst: travel ? 'Lagrer …' : 'Inviter' }));
  skjema.addEventListener('submit', (e) => { e.preventDefault(); inviter(skjema); });
  return el('div', { klasse: 'inv-ramme' }, el('h3', { tekst: 'Inviter ny' }), skjema,
    el('p', { klasse: 'under', tekst: 'Personen logger inn i appen med e-posten og skriver koden (eller trykker på lenka). Lærlinger bruker egne lærlingplasser.' }));
}

function plassTekst() {
  const p = liste?.plasser;
  if (!p) return null;
  return el('p', { klasse: 'under', 'data-test': 'plasser', tekst: `Plasser i abonnementet: ${p.brukt} av ${p.plasser} brukt · lærlinger har egne plasser: ${p.laerlinger} av ${p.laerlingplasser}` });
}

function rolleCelle(r, endre) {
  if (!endre || r.type !== 'medlem' || r.status !== 'med' || r.erMeg || r.erEier) {
    return el('td', { 'data-test': 'rolle', 'data-navn': 'Rolle', tekst: `${rolleNavn(r.rolle)}${r.erEier ? ' (eier)' : ''}` });
  }
  const s = el('select', { 'aria-label': `Rolle for ${r.navn}`, 'data-test': 'rolle-velg', disabled: travel },
    ...ROLLER.map((x) => el('option', { value: x.kode, tekst: x.navn, selected: x.kode === r.rolle })));
  s.addEventListener('change', () => nyRolle(r, s.value, s));
  return el('td', { 'data-navn': 'Rolle' }, s);
}

function koderCelle(r, endre) {
  const c = koderInnhold(r, endre);
  c.setAttribute('data-navn', 'Adgangskoder');
  return c;
}
function koderInnhold(r, endre) {
  if (r.type !== 'medlem' || r.status !== 'med' || !liste) return el('td', { klasse: 'gra', tekst: '–' });
  if (r.rolle === 'installator') return el('td', { klasse: 'gra', tekst: 'Full (alltid)' });
  const har = harKoder(r.koder);
  if (!endre || r.erMeg) return el('td', { 'data-test': 'koder', tekst: har ? 'Full tilgang' : 'Ingen tilgang' });
  const s = el('select', { 'aria-label': `Adgangskoder for ${r.navn}`, 'data-test': 'koder-velg', disabled: travel },
    el('option', { value: 'full', tekst: 'Full tilgang', selected: har }), el('option', { value: 'ingen', tekst: 'Ingen tilgang', selected: !har }));
  s.addEventListener('change', () => settKoder(r, s.value === 'full', s));
  return el('td', {}, s);
}

function radEl(r, endre) {
  const status = { med: 'Med', invitert: 'Invitert', fjernet: 'Fjernet' }[r.status];
  const under = r.type === 'inv'
    ? `Kode ${visKortKode(r.kortKode)} · gjelder til ${datoKort(new Date(r.utloper))}`
    : r.status === 'fjernet' ? (r.fjernetTid ? `fjernet ${datoKort(new Date(r.fjernetTid))}` : '') : (r.epost || '');
  let handling = null;
  if (endre && r.type === 'inv') {
    handling = el('span', { klasse: 'knapper' },
      el('button', { type: 'button', klasse: 'knapp', 'data-test': 'inv-vis', disabled: travel, tekst: 'Send igjen',
        onclick: () => { ny = { epost: r.epost, rolle: r.rolle, kode: r.kode, kortKode: r.kortKode, utloper: r.utloper }; ctx.tegn(); } }),
      el('button', { type: 'button', klasse: 'knapp fare', 'data-test': 'inv-trekk', disabled: travel, tekst: 'Trekk tilbake', onclick: () => trekk(r) }));
  } else if (endre && r.status === 'med' && !r.erMeg && !r.erEier) {
    handling = el('button', { type: 'button', klasse: 'knapp fare', 'data-test': 'fjern', disabled: travel, tekst: 'Fjern…', onclick: () => fjern(r) });
  }
  return el('tr', { klasse: `folk-${r.status}`, 'data-test': 'folk-rad', 'data-epost': r.epost || null, 'data-status': r.status },
    el('td', {}, el('div', { klasse: 'navn', tekst: `${r.navn}${r.erMeg ? ' (deg)' : ''}` }), under ? el('div', { klasse: 'under', tekst: under }) : null),
    rolleCelle(r, endre),
    el('td', { 'data-navn': 'Status' }, el('span', { klasse: `brikke status-${r.status}`, 'data-test': 'status', tekst: status })),
    el('td', { klasse: 'tall', 'data-navn': 'Åpne oppgaver', 'data-test': 'aapne', tekst: r.type === 'medlem' && r.status === 'med' ? String(r.aapne) : '' }),
    koderCelle(r, endre),
    el('td', { klasse: 'handling' }, handling));
}

export function montorerVisning() {
  hentMontorer().catch(() => {});
  const endre = kanEndreFolk();
  const aapne = new Map();
  for (const o of aapneOppgaver()) { const t = tildeltTil(o); if (t) aapne.set(t, (aapne.get(t) ?? 0) + 1); }
  const alle = rader({ liste, medlemmer: lager.medlemmer, inv, aapne });
  const synlige = alle.filter((r) => r.status !== 'fjernet');
  const fjernet = alle.filter((r) => r.status === 'fjernet');
  const deler = [];
  if (!endre) deler.push(el('p', { klasse: 'under', 'data-test': 'bare-lesing', tekst: 'Bare installatøren kan invitere, endre roller og fjerne folk.' }));
  if (feil) deler.push(el('p', { klasse: 'feil-tekst', tekst: `Fikk ikke hentet lista: ${feiltekst(feil)}` }));
  if (endre && ny) deler.push(delBoks(ny));
  if (endre) deler.push(inviterSkjema());
  deler.push(plassTekst());
  const hode = el('thead', {}, el('tr', {}, ...['Navn', 'Rolle', 'Status', 'Åpne oppgaver', 'Adgangskoder', ''].map((t) => el('th', { tekst: t }))));
  deler.push(el('table', { klasse: 'folk', 'data-test': 'folk' }, hode,
    el('tbody', {}, ...synlige.map((r) => radEl(r, endre)))));
  if (liste) deler.push(el('p', { klasse: 'under', 'data-test': 'forklaring', tekst: 'Adgangskoder: «Full tilgang» = personen kan se kundenes adgangskoder i appen (hver visning logges). Kontor ser kunder og PDF, ikke adgangskoder. Lærling fyller ut kontroller som forslag.' }));
  if (!synlige.length) deler.push(el('div', { klasse: 'tom', tekst: henter ? 'Henter …' : 'Ingen i bedriften ennå.' }));
  if (fjernet.length) {
    deler.push(el('button', { type: 'button', klasse: 'lenke-knapp knapp', 'data-test': 'vis-fjernet', tekst: `${visFjernet ? 'Skjul' : 'Vis'} fjernet (${fjernet.length})`,
      onclick: () => { visFjernet = !visFjernet; ctx.tegn(); } }));
    if (visFjernet) deler.push(el('table', { klasse: 'folk fjernet', 'data-test': 'folk-fjernet' }, el('tbody', {}, ...fjernet.map((r) => radEl(r, false)))));
  }
  return deler.filter(Boolean);
}
