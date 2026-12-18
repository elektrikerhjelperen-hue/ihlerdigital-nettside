// Kalenderen: dag- og ukevisning per person, farge per person (eller per type når bare én vises) og ikon per type, dra for å flytte, ny avtale med ett trykk.
// Viser bare dem jeg har innsyn i (serveren stenger resten med RLS). Godtatte tilbud foreslås øverst («Sett opp»).
import { oppdaterGodtatt } from './godtatt.js';
import { el, vis as melding, feiltekst, ikon, gjor } from './ui.js';
import { typeIkon, utforerNavn } from './typer.js';
import { TYPER, TYPE_REKKE, dagStart, pluss, ukeStart, ukeTittel, dagTittel, datoKort, klokke, minutter, vedMin, avrund, plasser, sammeDag, isoDag, fraIsoDag, fraMin, DAG, MND, MND_LANG } from './tid.js';
import { erPlanlegger, kanPlanlegge, kanTilbud, personer as synlige, medlem, visningsnavn, hentAvtaler, farge, hentGodtatte, fravaerPa, hentFravaer, hentFravaerOppsett, fravaerTyper, kanEndreFravaer } from './data.js';
import { fravaerDialog } from './fravaer.js';
import { paDag, heleDagen, dagTekst, typeNavn, periodeTekst, borteVed } from './fravaerlogikk.js';
import { apneAvtale, lagreMedSjekk, settOppTilbud } from './avtaledialog.js';

const START_T = 6;
const SLUTT_T = 21;
const PX_MIN = 54 / 60;
const mobil = () => matchMedia('(max-width: 760px)').matches;

const K = { typeFarge: false, rot: null, visning: null, dato: dagStart(new Date()), filter: null, avtaler: [], fravaer: [], laster: 0, rullet: false };

export function nullstill() { K.rot = null; K.visning = null; K.avtaler = []; K.fravaer = []; K.filter = null; K.dato = dagStart(new Date()); }

export async function vis(rot) {
  if (K.rot !== rot || !rot.firstChild) {
    K.rot = rot;
    K.visning ??= mobil() ? 'dag' : 'uke';
    byggRamme();
  }
  await last();
}

export const oppfrisk = () => last({ stille: true });

function tidsrom() {
  if (K.visning === 'dag') return [K.dato, pluss(K.dato, 1)];
  if (K.visning === 'maned') { const m = manedRute(); return [m[0], pluss(m[m.length - 1], 1)]; }
  const m = ukeStart(K.dato);
  return [m, pluss(m, 7)];
}

async function last({ stille = false } = {}) {
  const nr = ++K.laster;
  const [fra, til] = tidsrom();
  // Fravær (jobb 1596) bare når delen er på; feiler det, vises kalenderen likevel (uten fraværet).
  const [rader, fravaer] = await Promise.all([hentAvtaler(fra, til), lastFravaer(fra, til), lastGodtatte()]);
  if (nr !== K.laster) return;
  const merke = (a, f) => JSON.stringify([a.map((x) => [x.id, x.versjon]), f.map((x) => [x.id, x.versjon])]);
  const for_ = stille ? merke(K.avtaler, K.fravaer) : null;
  K.avtaler = rader;
  K.fravaer = fravaer;
  if (stille && for_ === merke(rader, fravaer)) return;
  tegn();
}

async function lastFravaer(fra, til) {
  if (!fravaerPa()) return [];
  try {
    await hentFravaerOppsett(); // typenavnene (én gang per firma)
    return await hentFravaer(fra, til);
  } catch (e) { console.error(e); return []; }
}

// ---------------------------------------------------------------- fravær (jobb 1596): rolig i bakgrunnen, tydelig merket

/** Merket for ett fravær én dag: knapp når jeg kan endre det (eget, eller lederen), ellers bare tekst. */
function fravaerMerke(f, d) {
  const tekst = dagTekst(f, d, fravaerTyper());
  const tittel = `${visningsnavn(medlem(f.medlem_id))}: ${typeNavn(f, fravaerTyper())} ${periodeTekst(f)}${f.merknad ? ` – ${f.merknad}` : ''}`;
  if (!kanEndreFravaer(f)) return el('span', { klasse: 'fravaer-merke', 'data-fravaer': f.id, title: tittel, tekst });
  return el('button', {
    type: 'button', klasse: 'fravaer-merke', 'data-fravaer': f.id, title: tittel, 'aria-label': `${tittel}. Endre`, tekst,
    onclick: async (e) => { e.stopPropagation(); if (await fravaerDialog({ fravaer: f })) await last(); },
  });
}
/** «Ola er borte (Ferie).» når en jobb legges eller flyttes dit den ansatte er borte (advarsel, ikke sperre). */
export function borteTekst(f) {
  if (!f) return '';
  const navn = typeNavn(f, fravaerTyper());
  return `${visningsnavn(medlem(f.medlem_id))} er borte${navn === 'Borte' ? '' : ` (${navn})`} ${periodeTekst(f)}.`;
}

// ---------------------------------------------------------------- ramme (verktøylinje)

// ---------------------------------------------------------------- godtatte tilbud (foreslås i kalenderen)

let godtattNokkel = '';
async function lastGodtatte() {
  const boks = K.rot?.querySelector('#kal-godtatt');
  if (!boks || !kanTilbud() || !erPlanlegger()) return;
  let liste = [];
  try { liste = await hentGodtatte(); } catch { return; }
  const nokkel = JSON.stringify(liste.map((t) => [t.id, t.versjon]));
  if (nokkel === godtattNokkel && boks.childElementCount === liste.length) return;
  godtattNokkel = nokkel;
  boks.replaceChildren(...liste.map((t) => {
    const pakke = t.linjer.find((l) => l.slag === 'pakke') ?? t.linjer[0];
    return el('div', { klasse: 'godtatt', 'data-tilbud': t.id },
      el('span', { klasse: 'status akseptert', tekst: 'Godtatt' }),
      el('div', { klasse: 'hvem' }, el('b', { tekst: t.kunde_navn ?? 'Kunde' }), el('span', { klasse: 'muted', tekst: pakke?.navn ?? `Tilbud ${t.nummer}` })),
      el('button', {
        type: 'button', klasse: 'knapp gul', tekst: 'Sett opp',
        onclick: () => gjor(async () => {
          const r = await settOppTilbud(t);
          if (!r) return;
          godtattNokkel = '';
          oppdaterGodtatt();
          K.dato = dagStart(r.start); K.rullet = false;
          await last();
          blink(r.id);
        }),
      }));
  }));
}

function byggRamme() {
  const skriv = erPlanlegger();
  K.rot.replaceChildren(
    el('div', { klasse: 'sidehode' },
      el('h1', { tekst: 'Kalender' }),
      el('div', { klasse: 'typer', id: 'kal-typer' })),
    el('div', { klasse: 'godtatte', id: 'kal-godtatt' }),
    el('div', { klasse: 'kalverktoy' },
      el('div', { klasse: 'datonav' },
        el('button', { type: 'button', 'aria-label': 'Forrige', tekst: '‹', onclick: () => bla(-1) }),
        el('button', { type: 'button', tekst: 'I dag', onclick: () => { K.dato = dagStart(new Date()); K.rullet = false; last(); } }),
        el('button', { type: 'button', 'aria-label': 'Neste', tekst: '›', onclick: () => bla(1) }),
        el('span', { klasse: 'tittel', id: 'kal-tittel' })),
      el('div', { klasse: 'bryter', role: 'group', 'aria-label': 'Visning' },
        el('button', { type: 'button', 'data-v': 'dag', tekst: 'Dag', onclick: () => byttVisning('dag') }),
        el('button', { type: 'button', 'data-v': 'uke', tekst: 'Uke', onclick: () => byttVisning('uke') }),
        el('button', { type: 'button', 'data-v': 'maned', tekst: 'Måned', onclick: () => byttVisning('maned') })),
      skriv ? el('button', { type: 'button', klasse: 'knapp gul', id: 'ny-avtale', tekst: '+ Ny avtale', onclick: () => nyAvtale({}) }) : ''),
    el('div', { klasse: 'mfilter', id: 'kal-filter', role: 'group', 'aria-label': utforerNavn() }),
    el('div', { klasse: 'kalboks', id: 'kal-boks' }));
  kobleDra(K.rot.querySelector('#kal-boks'));
}

function bla(n) {
  K.dato = K.visning === 'dag' ? pluss(K.dato, n) : K.visning === 'maned' ? new Date(K.dato.getFullYear(), K.dato.getMonth() + n, 1) : pluss(K.dato, 7 * n);
  K.rullet = false;
  last();
}

function byttVisning(v) {
  if (K.visning === v) return;
  K.visning = v;
  K.rullet = false;
  last();
}

/** Kolonnene/radene: personene jeg ser (ikke fjernet) + andre som har avtaler i tidsrommet (f.eks. fjernet). */
function personer() {
  const ider = new Set(synlige().map((m) => m.id));
  const liste = [...synlige()];
  for (const a of K.avtaler) {
    if (!ider.has(a.montor_id)) { ider.add(a.montor_id); liste.push(medlem(a.montor_id) ?? { id: a.montor_id, navn: 'Ukjent', epost: '?' }); }
  }
  return K.filter ? liste.filter((m) => m.id === K.filter) : liste;
}

function tegn() {
  if (!K.rot) return;
  const tittel = K.rot.querySelector('#kal-tittel');
  tittel.textContent = K.visning === 'dag' ? dagTittel(K.dato) : K.visning === 'maned' ? manedTittel() : ukeTittel(ukeStart(K.dato), ukeAntall());
  for (const b of K.rot.querySelectorAll('.bryter button')) b.classList.toggle('aktiv', b.dataset.v === K.visning);

  const alle = synlige();
  if (K.filter && !alle.some((m) => m.id === K.filter)) K.filter = null;
  const chip = (id, tekst) => el('button', { type: 'button', klasse: K.filter === id ? 'aktiv' : '', 'aria-pressed': String(K.filter === id), 'data-person': id ?? 'alle', onclick: () => { K.filter = id; tegn(); } },
    id ? el('i', { klasse: 'fargeprikk', stil: { '--c': farge(id) } }) : '', tekst);
  K.rot.querySelector('#kal-filter').hidden = alle.length < 2;
  K.rot.querySelector('#kal-filter').replaceChildren(chip(null, 'Alle'), ...alle.map((m) => chip(m.id, visningsnavn(m))));

  const boks = K.rot.querySelector('#kal-boks');
  const topp = boks.scrollTop; const venstre = boks.scrollLeft;
  const ps = personer();
  // Jobb 1601: flere personer synlige → fargen er personen (lederen skiller folk); én person → fargen er typen (samme som appen).
  K.typeFarge = ps.length === 1;
  K.rot.querySelector('#kal-typer').replaceChildren(...TYPE_REKKE.map((t) => el('span', { klasse: 'chip', 'data-type': t, stil: { '--c': TYPER[t].farge } }, K.typeFarge ? el('i', { 'aria-hidden': 'true' }) : '', ikon(typeIkon(t)), TYPER[t].navn)));
  if (!ps.length) {
    boks.replaceChildren(el('div', { klasse: 'tom-kal' }, 'Ingen ennå.'));
    return;
  }
  // Mobil med flere enn to personer: dagen som liste (kolonnene blir for smale til å lese).
  boks.replaceChildren(K.visning === 'dag' ? (mobil() && ps.length > 2 ? ukeListe(ps, [K.dato]) : dagVisning(ps)) : K.visning === 'maned' ? manedVisning(ps) : ukeVisning(ps));
  if (!K.rullet) { boks.scrollTop = K.visning === 'dag' ? dagRullTop(ps) : 0; boks.scrollLeft = 0; K.rullet = true; } else { boks.scrollTop = topp; boks.scrollLeft = venstre; }
}

/** Dagvisning rulles til første jobb (en halv time over), ellers til nåtid på i dag, ellers til kl. 07. */
function dagRullTop(ps) {
  const ider = new Set(ps.map((m) => m.id));
  const start = K.avtaler.filter((a) => ider.has(a.montor_id) && sammeDag(a.start, K.dato)).map((a) => minutter(a.start));
  const min = start.length ? Math.min(...start) - 30 : sammeDag(K.dato, new Date()) ? minutter(new Date()) - 60 : 7 * 60;
  return Math.max(0, (min - START_T * 60) * PX_MIN);
}

// ---------------------------------------------------------------- avtale-knappen

function avtaleKnapp(a, { dag = false } = {}) {
  const t = TYPER[a.type] ?? { navn: a.type };
  const skriv = kanPlanlegge(a.montor_id);
  const kort = dag && (a.slutt - a.start) / 60000 < 45;
  const passert = !a.ferdig_tid && a.slutt.getTime() < Date.now(); // tiden er ute og jobben er ikke merket ferdig
  return el('button', {
    type: 'button', title: `${klokke(a.start)}–${klokke(a.slutt)} ${t.navn}`, klasse: `avt${passert ? ' passert' : ''}${a.ferdig_tid ? ' ferdig' : ''}${skriv ? '' : ' lesbar'}${kort ? ' kort1' : ''}`, 'data-id': a.id, 'data-type': a.type, 'data-montor': a.montor_id,
    stil: { '--c': K.typeFarge ? (TYPER[a.type]?.farge ?? '#676767') : farge(a.montor_id) },
    'aria-label': `${klokke(a.start)}–${klokke(a.slutt)} ${t.navn} ${a.kunde_navn ?? ''} ${visningsnavn(medlem(a.montor_id))}${passert ? ' – ikke ferdig' : ''}`,
    onclick: () => { if (!ignorerKlikk) apne(a); },
  },
  // Jobb 1601: fargen er personen i «Alle», typen når bare én person vises; ikon og typenavn står alltid, personen i kolonnen/raden og aria-label. Korte avtaler i dagvisningen: ikon + starttid + kundenavn på én linje.
  el('span', { klasse: 't' }, ikon(typeIkon(a.type)), kort ? klokke(a.start) : `${klokke(a.start)}–${klokke(a.slutt)} ${t.navn}`),
  el('b', { tekst: a.kunde_navn ?? 'Kunde' }),
  el('span', { klasse: 's', tekst: [a.kunde_postnr, a.kunde_poststed].filter(Boolean).join(' ') || a.kunde_adresse || '' }),
  passert ? el('span', { klasse: 'ikke-ferdig', 'data-ikke-ferdig': '', tekst: 'Ikke ferdig' }) : '');
}

async function apne(a) {
  const r = await apneAvtale({ avtale: a });
  if (r) await last();
  if (r?.lagret) blink(r.lagret.id);
}

async function nyAvtale(forslag) {
  const r = await apneAvtale({ forslag: { montor_id: K.filter ?? undefined, ...forslag } });
  if (!r?.lagret) return;
  K.dato = dagStart(r.lagret.start);
  await last();
  blink(r.lagret.id);
}

function blink(id) {
  const b = K.rot?.querySelector(`.avt[data-id="${CSS.escape(id)}"]`);
  if (b) { b.classList.add('ny'); b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
}

// ---------------------------------------------------------------- dagvisning

function dagVisning(ps) {
  const grid = el('div', { klasse: 'dag', stil: { '--n': String(ps.length) } });
  grid.append(el('div', { klasse: 'hj' }), ...ps.map((m) => el('div', { klasse: 'dkh', stil: { '--c': farge(m.id) } }, el('b', { tekst: visningsnavn(m) + (m.status === 'fjernet' ? ' (fjernet)' : '') }),
    ...paDag(K.fravaer, m.id, K.dato).map((f) => fravaerMerke(f, K.dato)))));
  const tidkol = el('div', { klasse: 'tidkol' });
  for (let t = START_T; t < SLUTT_T; t++) tidkol.append(el('div', { tekst: t === START_T ? '' : `${String(t).padStart(2, '0')}:00` }));
  grid.append(tidkol);
  const hoyde = (SLUTT_T - START_T) * 60 * PX_MIN;
  const naa = new Date();
  for (const m of ps) {
    const kol = el('div', { klasse: `dkol${kanPlanlegge(m.id) ? '' : ' bare-se'}`, 'data-montor': m.id, 'data-dag': isoDag(K.dato), stil: { height: `${hoyde}px` } });
    if (kanPlanlegge(m.id)) {
      kol.addEventListener('click', (e) => {
        if (e.target !== kol || ignorerKlikk) return;
        const min = Math.max(START_T * 60, Math.min(avrund(START_T * 60 + e.offsetY / PX_MIN - 15, 30), (SLUTT_T - 1) * 60));
        nyAvtale({ montor_id: m.id, start: vedMin(K.dato, min) });
      });
    }
    // Fravær: hele dagen = grå kolonne; klokkeslett = grå blokk bak jobbene i tidsrommet.
    for (const f of paDag(K.fravaer, m.id, K.dato)) {
      if (heleDagen(f, K.dato)) { kol.classList.add('borte'); continue; }
      const s = Math.max(sammeDag(f.start, K.dato) ? minutter(f.start) : 0, START_T * 60);
      const sl = Math.min(sammeDag(f.slutt, K.dato) ? minutter(f.slutt) : 24 * 60, SLUTT_T * 60);
      if (sl <= s) continue;
      kol.append(el('div', { klasse: 'fravaer-blokk', 'aria-hidden': 'true', stil: { top: `${(s - START_T * 60) * PX_MIN}px`, height: `${(sl - s) * PX_MIN}px` } }));
    }
    const mine = K.avtaler.filter((a) => a.montor_id === m.id);
    const plass = plasser(mine);
    for (const a of mine) {
      const s = Math.max(minutter(a.start) + (sammeDag(a.start, K.dato) ? 0 : -24 * 60), START_T * 60);
      const sl = Math.min(sammeDag(a.slutt, K.dato) ? minutter(a.slutt) : 24 * 60, SLUTT_T * 60);
      if (sl <= START_T * 60 || s >= SLUTT_T * 60) continue;
      const { kol: k, av } = plass.get(a.id);
      const b = avtaleKnapp(a, { dag: true });
      b.style.top = `${(s - START_T * 60) * PX_MIN}px`;
      b.style.height = `${Math.max((sl - s) * PX_MIN - 2, 22)}px`;
      b.style.left = `calc(3px + (100% - 6px) * ${k / av})`;
      b.style.width = `calc((100% - 6px) / ${av} - 2px)`;
      kol.append(b);
    }
    if (sammeDag(naa, K.dato) && minutter(naa) >= START_T * 60 && minutter(naa) < SLUTT_T * 60) {
      kol.append(el('div', { klasse: 'naa', stil: { top: `${(minutter(naa) - START_T * 60) * PX_MIN}px` } }));
    }
    grid.append(kol);
  }
  return grid;
}

// ---------------------------------------------------------------- ukevisning

function ukeDager() {
  const man = ukeStart(K.dato);
  const dager = [0, 1, 2, 3, 4].map((i) => pluss(man, i));
  const idag = new Date();
  for (const i of [5, 6]) {
    const d = pluss(man, i);
    // Helgedag vises når den har avtaler, eller når den er dagen jeg står på («I dag» på lørdag/søndag).
    if (K.avtaler.some((a) => sammeDag(a.start, d)) || sammeDag(d, idag)) dager.push(d);
  }
  return dager;
}

/** Antall dager fra mandag til siste viste dag (også når lørdag mangler men søndag vises), så tittelen stemmer med kolonnene. */
function ukeAntall() {
  const d = ukeDager();
  return Math.round((d[d.length - 1] - ukeStart(K.dato)) / 864e5) + 1;
}

// ---------------------------------------------------------------- månedvisning: antall per dag, trykk på dagen åpner dagen

const manedForste = () => new Date(K.dato.getFullYear(), K.dato.getMonth(), 1);
function manedRute() {
  const f = manedForste();
  const start = ukeStart(f);
  const sist = new Date(f.getFullYear(), f.getMonth() + 1, 0);
  const uker = Math.round((ukeStart(sist) - start) / 864e5 / 7) + 1;
  return Array.from({ length: uker * 7 }, (_, i) => pluss(start, i));
}
function manedTittel() {
  const t = `${MND_LANG[K.dato.getMonth()]} ${K.dato.getFullYear()}`;
  return t[0].toUpperCase() + t.slice(1);
}

function manedVisning(ps) {
  const ider = new Set(ps.map((m) => m.id));
  const idag = new Date();
  const maned = K.dato.getMonth();
  const rute = el('div', { klasse: 'maned' });
  for (const n of ['man', 'tir', 'ons', 'tor', 'fre', 'lør', 'søn']) rute.append(el('div', { klasse: 'ukedag', tekst: n }));
  for (const d of manedRute()) {
    const dagens = K.avtaler.filter((a) => ider.has(a.montor_id) && sammeDag(a.start, d));
    const antall = dagens.length;
    const navn = [...new Set(dagens.map((a) => a.kunde_navn ?? 'Kunde'))];
    rute.append(el('button', {
      type: 'button', klasse: `mdag${d.getMonth() === maned ? '' : ' utenfor'}${sammeDag(d, idag) ? ' idag' : ''}${antall ? ' har' : ''}`, 'data-dag': isoDag(d),
      'aria-label': `${datoKort(d)}: ${antall ? `${antall} ${antall === 1 ? 'avtale' : 'avtaler'}` : 'ingen avtaler'}`,
      onclick: () => { K.dato = d; K.visning = 'dag'; K.rullet = false; last(); },
    },
    el('span', { klasse: 'nr', tekst: String(d.getDate()) }),
    antall ? el('b', { klasse: 'ant', tekst: `${antall} ${antall === 1 ? 'avtale' : 'avtaler'}` }) : '',
    ...navn.slice(0, 2).map((n) => el('span', { klasse: 'kundenavn', tekst: n })),
    navn.length > 2 ? el('span', { klasse: 'muted', tekst: `+${navn.length - 2}` }) : ''));
  }
  return rute;
}

const CELLE_MAKS = 3;
function ukeVisning(ps) {
  if (mobil()) return ukeListe(ps);
  const dager = ukeDager();
  const idag = new Date();
  const tabell = el('table', { klasse: 'uke' });
  tabell.append(el('thead', {}, el('tr', {},
    el('th', { klasse: 'mnavn', tekst: '' }),
    ...dager.map((d) => el('th', { klasse: sammeDag(d, idag) ? 'idag' : '' },
      el('button', { type: 'button', tekst: `${DAG[d.getDay()][0].toUpperCase()}${DAG[d.getDay()].slice(1)}. ${d.getDate()}. ${MND[d.getMonth()]}.`, onclick: () => { K.dato = d; K.visning = 'dag'; K.rullet = false; last(); } }))))));
  const kropp = el('tbody');
  for (const m of ps) {
    const tr = el('tr', {}, el('th', { klasse: 'mnavn', scope: 'row', stil: { '--c': farge(m.id) } }, el('b', { tekst: visningsnavn(m) + (m.status === 'fjernet' ? ' (fjernet)' : '') })));
    for (const d of dager) {
      const td = el('td', { klasse: `${sammeDag(d, idag) ? 'idag' : ''}${kanPlanlegge(m.id) ? '' : ' bare-se'}`, 'data-montor': m.id, 'data-dag': isoDag(d) });
      if (kanPlanlegge(m.id)) {
        td.addEventListener('click', (e) => {
          if ((e.target !== td && !e.target.classList?.contains('cellebox')) || ignorerKlikk) return;
          const mine = K.avtaler.filter((a) => a.montor_id === m.id && sammeDag(a.start, d)).sort((a, b) => a.slutt - b.slutt);
          const forste = Math.max(8 * 60, mine.length ? avrund(minutter(mine[mine.length - 1].slutt), 15) : 8 * 60);
          nyAvtale({ montor_id: m.id, start: vedMin(d, Math.min(forste, 19 * 60)) });
        });
      }
      const borte = paDag(K.fravaer, m.id, d);
      if (borte.some((f) => heleDagen(f, d))) td.classList.add('borte');
      for (const f of borte) td.append(fravaerMerke(f, d));
      // En person med mange avtaler en dag får en egen rulleboks, så resten av uka ikke skyves ut av skjermen (jobb 1407).
      const boks = el('div', { klasse: 'cellebox' });
      // Jobb 1877 (W11): høyst CELLE_MAKS jobber vises; resten står som «+N til» som åpner dagen (ingenting klippes bort).
      const dagens = K.avtaler.filter((x) => x.montor_id === m.id && sammeDag(x.start, d));
      for (const a of dagens.slice(0, CELLE_MAKS)) boks.append(avtaleKnapp(a));
      if (dagens.length > CELLE_MAKS) {
        boks.append(el('button', { type: 'button', klasse: 'celle-flere', 'data-flere': String(dagens.length - CELLE_MAKS), tekst: `+${dagens.length - CELLE_MAKS} til`,
          'aria-label': `${dagens.length - CELLE_MAKS} jobber til ${datoKort(d)} for ${visningsnavn(m)} – åpne dagen`,
          onclick: () => { K.dato = d; K.visning = 'dag'; K.rullet = false; last(); } }));
      }
      td.append(boks);
      tr.append(td);
    }
    kropp.append(tr);
  }
  tabell.append(kropp);
  return tabell;
}

/** Uke på mobil: én liste per dag (lesbar på smal skjerm). Trykk på avtale for å endre. */
function ukeListe(ps, dager = ukeDager()) {
  const ider = new Set(ps.map((m) => m.id));
  const idag = new Date();
  const boks = el('div', { klasse: 'ukeliste' });
  for (const d of dager) {
    const dagens = K.avtaler.filter((a) => ider.has(a.montor_id) && sammeDag(a.start, d)).sort((a, b) => a.start - b.start);
    const borte = ps.flatMap((m) => paDag(K.fravaer, m.id, d).map((f) => el('div', { klasse: 'fravaer-linje' },
      el('span', { tekst: `${visningsnavn(m)}:` }), fravaerMerke(f, d))));
    const navn = `${DAG[d.getDay()][0].toUpperCase()}${DAG[d.getDay()].slice(1)}. ${d.getDate()}. ${MND[d.getMonth()]}.`;
    boks.append(el('section', {},
      el('h3', { klasse: sammeDag(d, idag) ? 'idag' : '', tekst: navn }),
      ...borte,
      ...(dagens.length ? dagens.map((a) => {
        const b = avtaleKnapp(a);
        b.append(el('span', { klasse: 'm', tekst: visningsnavn(medlem(a.montor_id)) }));
        return b;
      }) : [el('div', { klasse: 'muted liten', tekst: 'Ingen avtaler' })])));
  }
  return boks;
}

// ---------------------------------------------------------------- dra for å flytte

let dra = null;
let ignorerKlikk = false;

function kobleDra(boks) {
  boks.addEventListener('pointerdown', ned);
  boks.addEventListener('contextmenu', (e) => { if (e.target.closest('.avt')) e.preventDefault(); });
}
// Når dra er i gang på mobil: stopp rulling (må være passive: false). Én gang for hele siden.
document.addEventListener('touchmove', (e) => { if (dra?.aktiv) e.preventDefault(); }, { passive: false });

function ned(e) {
  const knapp = e.target.closest('.avt');
  if (!knapp || (e.pointerType === 'mouse' && e.button !== 0)) return;
  const a = K.avtaler.find((x) => x.id === knapp.dataset.id);
  if (!a || !kanPlanlegge(a.montor_id)) return;
  const r = knapp.getBoundingClientRect();
  dra = { a, knapp, x0: e.clientX, y0: e.clientY, dx: e.clientX - r.left, dy: e.clientY - r.top, bredde: r.width, hoyde: r.height, aktiv: false, touch: e.pointerType !== 'mouse', id: e.pointerId, timer: null, mal: null };
  if (dra.touch) dra.timer = setTimeout(() => { if (dra && !dra.aktiv) startDra(); }, 380);
  addEventListener('pointermove', flytt, { passive: false });
  addEventListener('pointerup', opp);
  addEventListener('pointercancel', avbryt);
}

function startDra() {
  dra.aktiv = true;
  document.body.classList.add('drar-pagar');
  const g = dra.knapp.cloneNode(true);
  g.classList.add('spokelse');
  g.style.width = `${dra.bredde}px`; g.style.height = `${dra.hoyde}px`;
  g.style.left = `${dra.x0 - dra.dx}px`; g.style.top = `${dra.y0 - dra.dy}px`;
  document.body.append(g);
  dra.spokelse = g;
  dra.knapp.classList.add('drar');
  try { dra.knapp.setPointerCapture?.(dra.id); } catch { /* */ }
  navigator.vibrate?.(15);
}

function flytt(e) {
  if (!dra || e.pointerId !== dra.id) return;
  const d = Math.hypot(e.clientX - dra.x0, e.clientY - dra.y0);
  if (!dra.aktiv) {
    if (dra.touch) { if (d > 8) avbryt(); return; } // fingeren ruller
    if (d < 6) return;
    startDra();
  }
  e.preventDefault();
  dra.spokelse.style.left = `${e.clientX - dra.dx}px`;
  dra.spokelse.style.top = `${e.clientY - dra.dy}px`;
  autorull(e.clientX, e.clientY);
  finnMal(e.clientX, e.clientY);
}

function autorull(x, y) {
  const boks = K.rot.querySelector('#kal-boks');
  const r = boks.getBoundingClientRect();
  const kant = 40;
  if (y > r.bottom - kant) boks.scrollTop += 12; else if (y < r.top + kant + 30) boks.scrollTop -= 12;
  if (x > r.right - kant) boks.scrollLeft += 12; else if (x < r.left + kant + 40) boks.scrollLeft -= 12;
}

function finnMal(x, y) {
  for (const o of K.rot.querySelectorAll('.over')) o.classList.remove('over');
  K.rot.querySelector('.malplass')?.remove();
  dra.mal = null;
  const under = document.elementFromPoint(x, y);
  const varighet = (dra.a.slutt - dra.a.start) / 60000;
  if (K.visning === 'dag') {
    const kol = under?.closest('.dkol');
    if (!kol || !kanPlanlegge(kol.dataset.montor)) return;
    const r = kol.getBoundingClientRect();
    let min = avrund(START_T * 60 + (y - dra.dy - r.top) / PX_MIN, 15);
    min = Math.max(0, Math.min(min, 24 * 60 - varighet));
    dra.mal = { montor: kol.dataset.montor, dag: fraIsoDag(kol.dataset.dag), min };
    kol.append(el('div', { klasse: 'malplass', tekst: `${fraMin(min)}–${fraMin(Math.min(min + varighet, 24 * 60 - 1))}`, stil: { top: `${(min - START_T * 60) * PX_MIN}px`, height: `${Math.max(varighet * PX_MIN, 22)}px` } }));
  } else {
    const td = under?.closest('td[data-dag]');
    if (!td || !kanPlanlegge(td.dataset.montor)) return;
    td.classList.add('over');
    dra.mal = { montor: td.dataset.montor, dag: fraIsoDag(td.dataset.dag), min: minutter(dra.a.start) };
  }
}

function rydd() {
  removeEventListener('pointermove', flytt);
  removeEventListener('pointerup', opp);
  removeEventListener('pointercancel', avbryt);
  if (dra) {
    clearTimeout(dra.timer);
    dra.spokelse?.remove();
    dra.knapp.classList.remove('drar');
  }
  document.body.classList.remove('drar-pagar');
  for (const o of K.rot?.querySelectorAll('.over') ?? []) o.classList.remove('over');
  K.rot?.querySelector('.malplass')?.remove();
}

function avbryt() { rydd(); dra = null; }

async function opp(e) {
  if (!dra || e.pointerId !== dra.id) return;
  const { a, aktiv, mal } = dra;
  rydd();
  dra = null;
  if (!aktiv) return;
  ignorerKlikk = true;
  setTimeout(() => { ignorerKlikk = false; }, 50);
  if (!mal) return;
  const varighet = a.slutt - a.start;
  const start = vedMin(mal.dag, mal.min);
  if (start.getTime() === a.start.getTime() && mal.montor === a.montor_id) return;
  await flyttAvtale(a, { montor_id: mal.montor, start, slutt: new Date(start.getTime() + varighet) });
}

/** Lagrer flyttingen; viser den med en gang og legger den tilbake hvis den ikke ble lagret. */
async function flyttAvtale(a, felt) {
  const gammel = K.avtaler;
  K.avtaler = K.avtaler.map((x) => (x.id === a.id ? { ...x, ...felt } : x));
  tegn();
  try {
    const lagret = await lagreMedSjekk(a, felt);
    if (!lagret) { K.avtaler = gammel; tegn(); return; }
    await last();
    blink(lagret.id);
    const borte = borteVed(K.fravaer, lagret.montor_id, lagret.start, lagret.slutt);
    melding(`Flyttet: ${a.kunde_navn ?? 'avtalen'} ${datoKort(lagret.start)} ${klokke(lagret.start)} ${visningsnavn(medlem(lagret.montor_id))}.${borte ? ` Obs: ${borteTekst(borte)}` : ''}`, borte ? { ms: 10000 } : {});
  } catch (err) {
    K.avtaler = gammel; tegn();
    melding(feiltekst(err), { feil: true });
  }
}

