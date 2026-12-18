// Rene funksjoner for kontorets forside (jobb 1795): hva som skal følges opp, tilbudene der de står nå, dagens jobber per person
// og ukas tall. Ingen DOM, ingen nett – testet i test/forside.test.mjs.
import { status } from './tilbudlogikk.js';

const DAG_MS = 864e5;
const dagStart = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const heltall = (x, min, maks) => Number.isInteger(x) && x >= min && x <= maks;

/**
 * Firmaets oppsett for forsiden (FIRMA.forside fra firma.json), eller null når delen er av.
 *   purreDager: et sendt tilbud uten svar står under «Ikke svart» etter så mange dager (standard 5).
 *   etterkontroll: { etter, type, dager } eller en liste av slike – etter en ferdig avtale av typen `etter` skal det settes opp en avtale av typen `type`
 *   (f.eks. kontrollmåling etter montering). `dager` = når den senest bør være satt opp. Gir alltid en liste (tom = punktet vises ikke).
 */
export function forsideOppsett(firma) {
  const f = firma?.forside;
  if (!f || typeof f !== 'object') return null;
  // Én regel eller en liste (høyst 5): { etter, type, dager }.
  const regler = (Array.isArray(f.etterkontroll) ? f.etterkontroll : [f.etterkontroll]).slice(0, 5)
    .filter((e) => e && typeof e.etter === 'string' && typeof e.type === 'string' && e.etter && e.type)
    .map((e) => ({ etter: e.etter, type: e.type, dager: heltall(e.dager, 0, 730) ? e.dager : 60 }));
  return { purreDager: heltall(f.purreDager, 1, 90) ? f.purreDager : 5, etterkontroll: regler };
}

/** Hele døgn fra `tid` til nå (kalenderdager, så «i går» er 1 også kl. 08). Ugyldig tid gir null. */
export function dagerSiden(tid, na = new Date()) {
  const t = new Date(tid);
  if (!tid || Number.isNaN(t.getTime())) return null;
  return Math.round((dagStart(na) - dagStart(t)) / DAG_MS);
}
/** «i dag», «i går», «3 dager siden». */
export const sidenTekst = (dager) => (dager == null ? '' : dager <= 0 ? 'i dag' : dager === 1 ? 'i går' : `${dager} dager siden`);

const isoDag = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const eldstForst = (felt) => (a, b) => String(a[felt] ?? '').localeCompare(String(b[felt] ?? ''));
const sum = (l) => l.reduce((s, t) => s + (Number(t.sum_ore) || 0), 0);

/**
 * Tilbudene som er ute hos kunder, der de står nå. Hvert tilbud står ett sted:
 *   ikkeSendt (lenke laget, ingen sendeknapp brukt) · sendt (ikke åpnet) · apnet (åpnet, ikke svart) · godtatt (ikke i kalenderen ennå).
 * `purres` er de av sendt/åpnet som ble sendt for minst purreDager dager siden (de står også i sin egen gruppe).
 * Utkast, utløpte, trukne og tilbud som alt er i kalenderen er ikke med: der er det ingenting kontoret må gjøre i dag.
 */
export function tilbudTrinn(liste, na = new Date(), purreDager = 5) {
  const idag = isoDag(na);
  const ut = { ikkeSendt: [], sendt: [], apnet: [], godtatt: [], purres: [] };
  for (const t of liste ?? []) {
    const s = status(t, idag);
    const dager = dagerSiden(t.sendt_tid, na);
    const rad = { ...t, trinn: s, dager };
    if (s === 'laget') ut.ikkeSendt.push(rad);
    else if (s === 'sendt') ut.sendt.push(rad);
    else if (s === 'apnet') ut.apnet.push(rad);
    else if (s === 'akseptert') ut.godtatt.push({ ...rad, dager: dagerSiden(t.akseptert_tid, na) });
    if ((s === 'sendt' || s === 'apnet') && dager != null && dager >= purreDager) ut.purres.push(rad);
  }
  for (const k of ['ikkeSendt', 'sendt', 'apnet', 'purres']) ut[k].sort(eldstForst('sendt_tid'));
  ut.godtatt.sort(eldstForst('akseptert_tid'));
  ut.sum = Object.fromEntries(['ikkeSendt', 'sendt', 'apnet', 'godtatt', 'purres'].map((k) => [k, sum(ut[k])]));
  return ut;
}

/** Fornavnet til hilsenen: første ord i et personnavn. Firmanavn (AS, ANS, DA, SA, BA, lag, kommune …) gir tom tekst. */
export function hilsenNavn(navn) {
  const n = String(navn ?? '').trim();
  if (!n || /\b(as|asa|ans|da|sa|ba|enk|nuf|sameie|borettslag|kommune|stiftelse|lag|forening)\b\.?$/i.test(n) || /\d/.test(n)) return '';
  return n.split(/\s+/)[0];
}
/** Teksten til en purring på SMS eller e-post. Kort, uten press. */
export function purreTekst(firmaNavn, kundeNavn, lenke) {
  const fornavn = hilsenNavn(kundeNavn);
  return `Hei${fornavn ? ` ${fornavn}` : ''}! Fikk du sett på tilbudet fra ${firmaNavn}? Du finner det her: ${lenke} Si fra hvis du lurer på noe.`;
}

/**
 * Dagens jobber per person, til tidslinja. personer = [{ id, navn }] i den rekkefølgen de skal stå; avtaler har start/slutt som Date.
 * Gir { fraMin, tilMin, rader: [{ person, jobber: [{ a, venstre, bredde }], ferdig, antall }], uten: [avtaler på noen som ikke er i lista] }.
 * Tidsrommet er minst 07–17 og utvides til hele timer rundt dagens første og siste jobb. venstre/bredde er prosent av tidsrommet.
 */
export function dagPlan(avtaler, personer, dag) {
  const d0 = dagStart(dag); const d1 = new Date(d0.getFullYear(), d0.getMonth(), d0.getDate() + 1);
  const min = (t) => Math.round((t - d0) / 60000);
  const idag = (avtaler ?? []).filter((a) => a.start < d1 && a.slutt > d0).sort((a, b) => a.start - b.start);
  let fraMin = 7 * 60; let tilMin = 17 * 60;
  for (const a of idag) {
    fraMin = Math.min(fraMin, Math.floor(Math.max(0, min(a.start)) / 60) * 60);
    tilMin = Math.max(tilMin, Math.ceil(Math.min(1440, min(a.slutt)) / 60) * 60);
  }
  const lengde = tilMin - fraMin;
  const plass = (a) => {
    const s = Math.max(fraMin, min(a.start)); const e = Math.min(tilMin, Math.max(s + 15, min(a.slutt)));
    return { a, venstre: ((s - fraMin) / lengde) * 100, bredde: ((e - s) / lengde) * 100 };
  };
  const ider = new Set((personer ?? []).map((p) => p.id));
  const rader = (personer ?? []).map((person) => {
    const mine = idag.filter((a) => a.montor_id === person.id);
    return { person, jobber: mine.map(plass), antall: mine.length, ferdig: mine.filter((a) => a.ferdig_tid).length };
  });
  return { fraMin, tilMin, rader, uten: idag.filter((a) => !ider.has(a.montor_id)), antall: idag.length, ferdig: idag.filter((a) => a.ferdig_tid).length };
}
/** Hvor langt ut på tidslinja «nå» er (prosent), eller null utenfor tidsrommet eller en annen dag. */
export function naStrek(plan, dag, na = new Date()) {
  if (dagStart(dag).getTime() !== dagStart(na).getTime()) return null;
  const m = na.getHours() * 60 + na.getMinutes();
  return m < plan.fraMin || m > plan.tilMin ? null : ((m - plan.fraMin) / (plan.tilMin - plan.fraMin)) * 100;
}

/**
 * Etterkontroll som ikke er satt opp: kunder der siste ferdige avtale av typen regel.etter ikke har en avtale av typen regel.type etter seg.
 * Gir [{ kunde_id, kunde_navn, kunde_adresse, kunde_postnr, kunde_poststed, kunde_telefon, utfort (Date), dager, forfalt }], eldste først.
 */
export function etterkontroll(avtaler, regel, na = new Date()) {
  if (!regel) return [];
  const siste = new Map();
  for (const a of avtaler ?? []) {
    if (a.type !== regel.etter || !a.ferdig_tid || !a.kunde_id) continue;
    const f = siste.get(a.kunde_id);
    if (!f || a.start > f.start) siste.set(a.kunde_id, a);
  }
  const ut = [];
  for (const [kunde, a] of siste) {
    if ((avtaler ?? []).some((b) => b.kunde_id === kunde && b.type === regel.type && b.start > a.start)) continue;
    const dager = dagerSiden(a.start, na);
    ut.push({
      kunde_id: kunde, kunde_navn: a.kunde_navn, kunde_adresse: a.kunde_adresse, kunde_postnr: a.kunde_postnr, kunde_poststed: a.kunde_poststed,
      kunde_telefon: a.kunde_telefon, montor_id: a.montor_id, utfort: a.start, dager, forfalt: dager >= regel.dager,
    });
  }
  return ut.sort((x, y) => x.utfort - y.utfort);
}

/** Jobber som er over (sluttet før i dag, siste `dager` dager) og ikke merket ferdig. Eldste først. */
export function ikkeFerdige(avtaler, na = new Date(), dager = 14) {
  const d0 = dagStart(na); const fra = new Date(d0.getTime() - dager * DAG_MS);
  return (avtaler ?? []).filter((a) => !a.ferdig_tid && a.slutt <= d0 && a.slutt > fra).sort((a, b) => a.start - b.start);
}

/**
 * Ukas tall. oversikt = svaret fra <rpc>oversikt for uka, tilbud = tilbudslista, fra/til = uka (Date).
 * Gir { jobber, ferdig, sendt, godtatt, godtattOre, avvik }.
 */
export function ukeTall(oversikt, tilbud, fra, til) {
  const n = (x) => Math.max(0, Number(x) || 0);
  const typer = Object.values(oversikt?.avtaler ?? {});
  const godtatt = (tilbud ?? []).filter((t) => {
    const tid = t.akseptert_tid ? new Date(t.akseptert_tid) : null;
    return tid && tid >= fra && tid < til && t.status === 'akseptert';
  });
  return {
    jobber: typer.reduce((s, t) => s + n(t.planlagt), 0), ferdig: typer.reduce((s, t) => s + n(t.ferdig), 0),
    sendt: n(oversikt?.tilbud?.sendt), godtatt: godtatt.length, godtattOre: sum(godtatt), avvik: n(oversikt?.avvik?.apne),
  };
}

/** Skal forsiden være første skjerm? På PC og nettbrett (bredere enn 760, der menyen ligger i toppen); på telefon er kalenderen først som før. */
export const forsideForst = (bredde) => Number(bredde) > 760;
