// Kalender (tillegg til jobb 1166, format fra jobb 1178) – rene funksjoner uten DOM, testet i test/kalender.test.mjs.
// Formatet er felles med appene (iOS 1207, Android 1197):
//   dag  = oppgave.data.frist (sekunder, midnatt lokal tid – som før)
//   tid  = oppgave.data.tidFra / oppgave.data.tidTil i minutter fra midnatt (heltall 0–1440, norsk tid)
//   mangler/null, eller slutt ikke etter start = «Hele dagen». Bare start (uten slutt) = starter da, vises som én time.
//   montør = oppgave_tildeling (som før).

export const DAG_MIN = 1440;
export const STANDARD_LENGDE = 60; // minutter når bare start er satt, eller en jobb uten tid dras inn på et klokkeslett

const gyldig = (m) => Number.isInteger(m) && m >= 0 && m <= DAG_MIN;

/** { fra, til, heleDagen, bareStart } for en oppgave. */
export function tidFor(o) {
  const fra = o?.data?.tidFra;
  const til = o?.data?.tidTil;
  if (!gyldig(fra) || fra >= DAG_MIN) return { fra: null, til: null, heleDagen: true, bareStart: false };
  if (til == null) return { fra, til: Math.min(fra + STANDARD_LENGDE, DAG_MIN), heleDagen: false, bareStart: true };
  if (!gyldig(til) || til <= fra) return { fra: null, til: null, heleDagen: true, bareStart: false };
  return { fra, til, heleDagen: false, bareStart: false };
}

const p2 = (n) => String(n).padStart(2, '0');
/** 480 → «08:00», 1440 → «24:00». */
export const klokkeslett = (m) => (gyldig(m) ? `${p2(Math.floor(m / 60))}:${p2(m % 60)}` : '');
/** «08:30» → 510. Tomt/ugyldig → null. «24:00» godtas som slutt på dagen. */
export function minutter(s) {
  const t = /^(\d{1,2}):(\d{2})$/.exec(String(s ?? '').trim());
  if (!t) return null;
  const h = Number(t[1]); const m = Number(t[2]);
  if (m > 59 || h > 24 || (h === 24 && m)) return null;
  return h * 60 + m;
}

/** Teksten på en jobb i kalenderen/lista: «08:00–10:00», «08:00» eller «Hele dagen». */
export function tidTekst(o) {
  const t = tidFor(o);
  if (t.heleDagen) return 'Hele dagen';
  return t.bareStart ? klokkeslett(t.fra) : `${klokkeslett(t.fra)}–${klokkeslett(t.til)}`;
}

/** Rund av til nærmeste `steg` minutter, innenfor dagen. */
export function rund(m, steg = 15) {
  return Math.max(0, Math.min(DAG_MIN - steg, Math.round(m / steg) * steg));
}

/**
 * Ny tid når en jobb flyttes til `nyFra`: lengden beholdes (jobb uten tid får STANDARD_LENGDE), slutt høyst 24:00.
 * Gir { tidFra, tidTil }.
 */
export function flyttetTid(o, nyFra) {
  const t = tidFor(o);
  const lengde = t.heleDagen ? STANDARD_LENGDE : t.til - t.fra;
  const fra = Math.max(0, Math.min(DAG_MIN - 15, nyFra));
  return { tidFra: fra, tidTil: t.bareStart ? null : Math.min(DAG_MIN, fra + lengde) };
}

/** Mandag i uka (uka er mandag–søndag), midnatt lokal tid. */
export function ukeStart(d) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  return new Date(x.getFullYear(), x.getMonth(), x.getDate() - ((x.getDay() + 6) % 7));
}

/** ISO-ukenummer. */
export function ukenummer(d) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dag = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - dag);
  const aar = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return Math.ceil(((t - aar) / 864e5 + 1) / 7);
}

/**
 * Overlappende jobber legges side om side: gir Map(id → { spor, spor_antall }).
 * `jobber`: [{ id, fra, til }] (bare jobber med tid).
 */
export function spor(jobber) {
  const ut = new Map();
  const sortert = [...jobber].sort((a, b) => a.fra - b.fra || b.til - a.til);
  let klynge = []; let klyngeSlutt = -1; let sporSlutt = [];
  const lukk = () => { for (const j of klynge) ut.get(j.id).antall = sporSlutt.length; klynge = []; sporSlutt = []; };
  for (const j of sortert) {
    if (j.fra >= klyngeSlutt && klynge.length) lukk();
    let s = sporSlutt.findIndex((slutt) => slutt <= j.fra);
    if (s < 0) { s = sporSlutt.length; sporSlutt.push(j.til); } else sporSlutt[s] = j.til;
    ut.set(j.id, { spor: s, antall: 1 });
    klynge.push(j);
    klyngeSlutt = Math.max(klyngeSlutt, j.til);
  }
  if (klynge.length) lukk();
  return ut;
}

/** Timene dagsvisningen viser: 06–18, utvidet så alle jobbene får plass. */
export function timeSpenn(jobber, { fra = 6, til = 18 } = {}) {
  let a = fra * 60; let b = til * 60;
  for (const j of jobber) { a = Math.min(a, j.fra); b = Math.max(b, j.til); }
  return { fra: Math.floor(a / 60) * 60, til: Math.min(DAG_MIN, Math.ceil(b / 60) * 60) };
}

/** «08:00» + «10:00» fra et skjema → { tidFra, tidTil } eller { feil }. Tomt fra = hele dagen. */
export function tidFraSkjema(fraS, tilS) {
  const fra = minutter(fraS); const til = minutter(tilS);
  if (fraS && fra == null) return { feil: 'Skriv klokkeslettet som tt:mm.' };
  if (tilS && til == null) return { feil: 'Skriv klokkeslettet som tt:mm.' };
  if (fra == null) return til == null ? { tidFra: null, tidTil: null } : { feil: 'Skriv når jobben starter, eller ta bort sluttiden.' };
  if (til != null && til <= fra) return { feil: 'Slutt må være etter start.' };
  return { tidFra: fra, tidTil: til };
}

/** Navnet på den norske helligdagen (røde dager), ellers null. Påsken regnes med den gregorianske regelen. */
export function helligdagNavn(d) {
  const aar = d.getFullYear();
  const fast = { '1.1': '1. nyttårsdag', '1.5': '1. mai', '17.5': '17. mai', '25.12': '1. juledag', '26.12': '2. juledag' }[`${d.getDate()}.${d.getMonth() + 1}`];
  if (fast) return fast;
  const a = aar % 19; const b = Math.floor(aar / 100); const c = aar % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mnd = Math.floor((h + l - 7 * m + 114) / 31); const dag = ((h + l - 7 * m + 114) % 31) + 1;
  // Hele døgn fra 1. påskedag (Date.UTC, så sommertid ikke flytter tellingen).
  const n = Math.round((Date.UTC(aar, d.getMonth(), d.getDate()) - Date.UTC(aar, mnd - 1, dag)) / 864e5);
  return { '-3': 'skjærtorsdag', '-2': 'langfredag', 0: '1. påskedag', 1: '2. påskedag', 39: 'Kristi himmelfartsdag', 49: '1. pinsedag', 50: '2. pinsedag' }[n] ?? null;
}
