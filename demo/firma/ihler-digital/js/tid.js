// Rene funksjoner for kalenderen: uker, tider, plassering av avtaler, dobbeltbooking og typer.
// Ingen DOM, ingen nett – testet i test/tid.test.mjs. Alle datoer i lokal tid (nettleserens tidssone).

// Farge i kalenderen = personen (etappe 2). Typen vises med ikon (typer.js: firmaets typer fra serveren).
export { TYPER, TYPE_REKKE } from './typer.js';

export const DAG = ['søn', 'man', 'tir', 'ons', 'tor', 'fre', 'lør'];
export const DAG_LANG = ['søndag', 'mandag', 'tirsdag', 'onsdag', 'torsdag', 'fredag', 'lørdag'];
export const MND = ['jan', 'feb', 'mar', 'apr', 'mai', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'des'];
export const MND_LANG = ['januar', 'februar', 'mars', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'desember'];

export const p2 = (n) => String(n).padStart(2, '0');
export const dagStart = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
export const pluss = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
export const sammeDag = (a, b) => !!a && !!b && dagStart(a).getTime() === dagStart(b).getTime();
export const klokke = (d) => `${p2(d.getHours())}:${p2(d.getMinutes())}`;
export const isoDag = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
export const fraIsoDag = (s) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s ?? '');
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
};
/** Minutter etter midnatt. */
export const minutter = (d) => d.getHours() * 60 + d.getMinutes();
/** Dato + minutter etter midnatt (riktig også ved sommertid: bygges fra lokal tid). */
export const vedMin = (dag, min) => new Date(dag.getFullYear(), dag.getMonth(), dag.getDate(), Math.floor(min / 60), min % 60);
export const tilMin = (s) => { const m = /^(\d{1,2}):(\d{2})$/.exec(s ?? ''); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
export const fraMin = (min) => `${p2(Math.floor(min / 60))}:${p2(min % 60)}`;

/** Mandag i uka. */
export function ukeStart(d) {
  const x = dagStart(d);
  return pluss(x, -((x.getDay() + 6) % 7));
}

/** ISO-ukenummer. */
export function ukenr(d) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dagnr = (t.getUTCDay() + 6) % 7;
  t.setUTCDate(t.getUTCDate() - dagnr + 3);
  const forste = new Date(Date.UTC(t.getUTCFullYear(), 0, 4));
  return 1 + Math.round(((t - forste) / 864e5 - 3 + ((forste.getUTCDay() + 6) % 7)) / 7);
}

/** Avrund minutter til nærmeste steg (15 min). */
export const avrund = (min, steg = 15) => Math.round(min / steg) * steg;

/** «08:00–12:00» */
export const tidsrom = (start, slutt) => `${klokke(start)}–${klokke(slutt)}`;

export const datoLang = (d) => `${DAG_LANG[d.getDay()]} ${d.getDate()}. ${MND_LANG[d.getMonth()]}`;
export const datoKort = (d) => `${DAG[d.getDay()]} ${d.getDate()}. ${MND[d.getMonth()]}`;

/** «Uke 50 · 7.–11. des.» / «Uke 1 · 29. des.–2. jan.» */
export function ukeTittel(mandag, antallDager = 5) {
  const siste = pluss(mandag, antallDager - 1);
  const fra = mandag.getMonth() === siste.getMonth() ? `${mandag.getDate()}.` : `${mandag.getDate()}. ${MND[mandag.getMonth()]}.`;
  return `Uke ${ukenr(mandag)} · ${fra}–${siste.getDate()}. ${MND[siste.getMonth()]}.`;
}

/** «I dag, mandag 7. desember» (ellers «Mandag 7. desember») */
export function dagTittel(d, idag = new Date()) {
  const s = datoLang(d);
  const diff = Math.round((dagStart(d) - dagStart(idag)) / 864e5);
  const rel = { 0: 'I dag', 1: 'I morgen', '-1': 'I går' }[diff];
  return rel ? `${rel}, ${s}` : s[0].toUpperCase() + s.slice(1);
}

const overlapper = (a, b) => a.start < b.slutt && b.start < a.slutt;

/** Første avtale for samme montør som overlapper `ny` (ikke seg selv). Avtaler med start/slutt som Date. */
export function finnKonflikt(avtaler, ny) {
  return avtaler
    .filter((a) => a.id !== ny.id && a.montor_id === ny.montor_id && overlapper(a, ny))
    .sort((a, b) => a.start - b.start)[0] ?? null;
}

/**
 * Plassering i dagvisningen: avtaler som overlapper deles side om side.
 * Gir Map id → { kol, av } (kolonne 0.. og antall kolonner i gruppa).
 */
export function plasser(avtaler) {
  const ut = new Map();
  const sortert = [...avtaler].sort((a, b) => a.start - b.start || b.slutt - a.slutt);
  let gruppe = [];
  let gruppeSlutt = -Infinity;
  const lukk = () => {
    const kolSlutt = [];
    const kolAv = new Map();
    for (const a of gruppe) {
      let k = kolSlutt.findIndex((s) => s <= a.start);
      if (k < 0) { k = kolSlutt.length; kolSlutt.push(0); }
      kolSlutt[k] = a.slutt;
      kolAv.set(a.id, k);
    }
    for (const a of gruppe) ut.set(a.id, { kol: kolAv.get(a.id), av: kolSlutt.length });
    gruppe = [];
  };
  for (const a of sortert) {
    if (gruppe.length && a.start >= gruppeSlutt) { lukk(); gruppeSlutt = -Infinity; }
    gruppe.push(a);
    gruppeSlutt = Math.max(gruppeSlutt, a.slutt);
  }
  if (gruppe.length) lukk();
  return ut;
}

/** Varighet i minutter → «30 min», «1 t», «1,5 t». */
export function varighetTekst(min) {
  if (min < 60) return `${min} min`;
  const t = min / 60;
  return `${String(Math.round(t * 100) / 100).replace('.', ',')} t`;
}

/** Kartlenke: Apple Kart på iPhone/iPad/Mac, geo: (kartappen) på Android, ellers Google Maps (PC). */
export function kartLenke(adresse, ios = false, android = false) {
  const q = encodeURIComponent(adresse.trim());
  if (android && !ios) return `geo:0,0?q=${q}`;
  return ios ? `https://maps.apple.com/?daddr=${q}` : `https://www.google.com/maps/dir/?api=1&destination=${q}`;
}

export const fullAdresse = (k) => [k.adresse, [k.postnr, k.poststed].filter(Boolean).join(' ')].filter((s) => s && s.trim()).join(', ');

export const gyldigEpost = (e) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(e ?? '').trim());

/** Fra radene serveren gir (ISO-tekst) til Date. */
export const medDatoer = (a) => ({ ...a, start: new Date(a.start), slutt: new Date(a.slutt), ferdig_tid: a.ferdig_tid ? new Date(a.ferdig_tid) : null });

/**
 * Første ledige tid for en jobb: fra dagen etter `fra`, hverdager, mellom `dagFra` og `dagTil` (minutter), på halvtimer.
 * `personIder` er en liste med id-er, eller grupper i prioritert rekkefølge ([[montører], [andre]]): hele første gruppe
 * prøves over alle dagene før neste gruppe. Gir { montor_id, start } eller null innen `dager` dager.
 */
export function forsteLedige(avtaler, personIder, varighetMin, fra = new Date(), { dagFra = 8 * 60, dagTil = 16 * 60, dager = 30 } = {}) {
  const grupper = personIder.length && Array.isArray(personIder[0]) ? personIder : [personIder];
  const lengde = Math.min(varighetMin, dagTil - dagFra);
  for (const gruppe of grupper) {
    for (let i = 1; i <= dager; i++) {
      const dag = pluss(dagStart(fra), i);
      if (dag.getDay() === 0 || dag.getDay() === 6) continue;
      for (const id of gruppe) {
        const mine = avtaler.filter((a) => a.montor_id === id);
        for (let min = dagFra; min + lengde <= dagTil; min += 30) {
          const ny = { id: 'ny', montor_id: id, start: vedMin(dag, min), slutt: vedMin(dag, min + lengde) };
          if (!finnKonflikt(mine, ny)) return { montor_id: id, start: ny.start };
        }
      }
    }
  }
  return null;
}

/**
 * Forslag for et godtatt tilbud: første ledige tid for den som laget tilbudet (når hen er blant `utforere`, dvs. montør i
 * firmaet og aktiv), ellers som `forsteLedige` med montørene først. Gir { montor_id, start, avLager } eller null.
 * `avLager` er sann når forslaget er til den som laget tilbudet.
 */
export function forslagForTilbud(avtaler, { lagetAv = null, utforere = [], andre = [] }, varighetMin, fra = new Date(), valg = {}) {
  if (lagetAv && utforere.includes(lagetAv)) {
    const eget = forsteLedige(avtaler, [lagetAv], varighetMin, fra, valg);
    if (eget) return { ...eget, avLager: true };
  }
  const f = forsteLedige(avtaler, [utforere, andre], varighetMin, fra, valg);
  return f && { ...f, avLager: false };
}

/** Standard starttid for ny avtale: neste hele time, aldri i fortiden. Etter kl. 18 (og i helg) neste arbeidsdag kl. 08:00; før kl. 07 samme dag kl. 08:00. */
export function nesteHeleTime(naa = new Date()) {
  const dag = dagStart(naa);
  const m = minutter(naa);
  if (m < 7 * 60 && ![0, 6].includes(dag.getDay())) return vedMin(dag, 8 * 60);
  const neste = Math.floor(m / 60) * 60 + 60;
  if (neste <= 18 * 60 && ![0, 6].includes(dag.getDay())) return vedMin(dag, neste);
  let d = pluss(dag, 1);
  while ([0, 6].includes(d.getDay())) d = pluss(d, 1);
  return vedMin(d, 8 * 60);
}
