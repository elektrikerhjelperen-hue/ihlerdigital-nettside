// Rene hjelpefunksjoner for lagring uten tap (K8) og konflikter. Ingen DOM, ingen nett – testet i test/flett.test.mjs.
//
// Regel: nettsiden sender bare kolonnene som er endret (+ hele `data` når et felt i `data` er endret, med alle ukjente felt
// fra serverens rad). Kolonner nettsiden aldri henter (rom_id, besok_id, postnr …) sendes aldri og blir derfor urørt.

export function klone(x) {
  return x === undefined ? undefined : JSON.parse(JSON.stringify(x));
}

/** Kanonisk JSON (sorterte nøkler), så like objekter sammenlignes likt uansett rekkefølge. */
export function kanonisk(v) {
  if (Array.isArray(v)) return `[${v.map(kanonisk).join(',')}]`;
  if (v && typeof v === 'object') {
    return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${kanonisk(v[k])}`).join(',')}}`;
  }
  return JSON.stringify(v ?? null);
}

export const lik = (a, b) => kanonisk(a) === kanonisk(b);

/** Felt-stier: 'tekst' eller 'data.notat'. */
export function hentSti(rad, sti) {
  const [a, b] = sti.split('.');
  return b === undefined ? rad?.[a] : rad?.[a]?.[b];
}

export function settSti(rad, sti, verdi) {
  const [a, b] = sti.split('.');
  if (b === undefined) { rad[a] = verdi; return; }
  if (!rad[a] || typeof rad[a] !== 'object') rad[a] = {};
  rad[a][b] = verdi;
}

/**
 * Bruker `endringer` ({sti: verdi}) på en kopi av `rad`. Gir { ny, felt } der felt = stiene som faktisk endret seg.
 * Ukjente felt i `data` og alle andre kolonner beholdes.
 */
export function brukEndringer(rad, endringer) {
  const ny = klone(rad);
  const felt = [];
  for (const [sti, verdi] of Object.entries(endringer)) {
    if (!lik(hentSti(rad, sti), verdi)) { settSti(ny, sti, verdi); felt.push(sti); }
  }
  return { ny, felt };
}

/** PATCH-kroppen: bare endrede kolonner; `data` hel (alle nøkler fra raden) når noe i den er endret. */
export function patchKropp(ny, felt, versjon) {
  const kropp = {};
  for (const sti of felt) {
    const [a] = sti.split('.');
    kropp[a] = klone(ny[a]);
  }
  kropp.versjon = versjon;
  return kropp;
}

// ---------------------------------------------------------------- samtidig endring uten tap (jobb 1515, M1/M2)

/** Notatfeltet per tabell: her tas den andres tekst vare på når begge har endret samme tekst. */
export const NOTATFELT = { kunde: 'notater', oppgave: 'data.notat' };
const KORTE_TEKSTFELT = {
  kunde: { navn: 'Navn', adresse: 'Adresse', telefon: 'Telefon', epost: 'E-post' },
  oppgave: { tekst: 'Jobb' },
};
/** Lister med egne id-er per linje: flettes per linje, aldri «kollisjon» (ingen kopi, ingen tap). */
const LINJELISTER = new Set(['data.sjekkliste']);

/** «10.12. 14:05» (d.M. HH:mm). */
export function tidMerke(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getDate()}.${d.getMonth() + 1}. ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** Linja som står foran den andres tekst i notatet. Samme tekst i appene og på nettsiden. */
export const SAMTIDIG_MERKE = '— Lagret samtidig av en annen';

const tekst = (v) => (v == null ? '' : String(v));

/** Ordet er slutt ved `i`: mellomrom, slutten, eller skilletegn og så mellomrom/slutten («12» er ikke slutt i «12.5»). */
const ordSlutt = (x, i) => /^[.,;:!?]*(\s|$)/.test(x.slice(i));

/** `a` har hele `b`: lik, begynner med den (hele ord), eller har den som egne linjer (15 tegn eller mer, så det ikke er tilfeldig). */
function rommer(a, b) {
  const x = a.trim(); const y = b.trim();
  if (x === y || (x.startsWith(y) && ordSlutt(x, y.length))) return true;
  if (y.length < 15) return false;
  for (let i = x.indexOf(y); i >= 0; i = x.indexOf(y, i + 1)) {
    const til = i + y.length;
    if ((i === 0 || /[\r\n]/.test(x[i - 1])) && (til === x.length || /[\r\n]/.test(x[til]))) return true;
  }
  return false;
}

/** Det som er skrevet til etter `grunn`. null = begynner ikke med `grunn`, eller fortsetter midt i et ord eller tall. */
function tillegg(a, grunn) {
  if (!a.startsWith(grunn) || !(/\s$/.test(grunn) || ordSlutt(a, grunn.length))) return null;
  return a.slice(grunn.length);
}

/**
 * Begge tekstene i ett felt: vår først, så den andres (med merke). Samme innhold tas ikke med to ganger.
 * Treveis: begynner begge med teksten slik den var (`grunn`), legges bare det den andre skrev til, ikke det felles.
 * Er vår tom (slettet her) og den andres ikke, står den andres (sletting taper heller enn tekst).
 * Jobb 2470: bare hele ord og linjer regnes som samme innhold – «Kode 123» er ikke med i «Kode 1234», og «Kode 1267»
 * kuttes ikke til «67». Samme regel som appene (FeltFletting på Android og iPhone).
 */
export function slaaSammenTekst(var_, der, merke, grunn = '') {
  const a = tekst(var_); const b = tekst(der); const g = tekst(grunn);
  if (!b.trim() || rommer(a, b)) return a;
  if (!a.trim() || rommer(b, a)) return b;
  let ny = b;
  const vaart = g.trim() ? tillegg(a, g) : null;
  const deres = g.trim() ? tillegg(b, g) : null;
  if (vaart !== null && deres !== null && (!deres || /^\s/.test(deres) || /\s$/.test(g))) {
    ny = deres.trim();
    // Bare det vi selv skrev til, teller: «2 stk» til slutt hos den andre er ikke med fordi notatet begynner slik.
    if (!ny || rommer(vaart, ny)) return a;
  }
  return `${a}\n\n${merke}:\n${ny}`;
}

function linjer(v) {
  return Array.isArray(v) ? v.filter((x) => x && typeof x === 'object' && x.id) : [];
}

/**
 * Treveis per linje-id: endret her → vår; ellers serverens; ny begge steder → med; slettet her og ikke endret der → borte.
 * Samme linje fikk ulik tekst begge steder (jobb 1515): vår linje står, og den andres tekst kommer som egen linje rett under
 * (ingen tekst går stille tapt). `info.begge` = antall slike linjer.
 */
export function flettLinjer(grunn, der, var_, info = {}) {
  const likL = (a, b) => kanonisk(a) === kanonisk(b);
  const g = new Map(linjer(grunn).map((x) => [x.id, x]));
  const sv = new Map(linjer(der).map((x) => [x.id, x]));
  const ut = [];
  info.begge = 0;
  for (const x of linjer(var_)) {
    const for_ = g.get(x.id);
    if (!for_) { ut.push(x); continue; }
    if (!sv.has(x.id) && likL(for_, x)) continue;
    if (likL(for_, x) && sv.has(x.id)) { ut.push(sv.get(x.id)); continue; }
    const y = sv.get(x.id);
    if (!y || likL(for_, y)) { ut.push(x); continue; }
    // Endret begge steder: felt for felt (f.eks. teksten herfra, avhukingen derfra).
    const linje = { ...y };
    for (const k of new Set([...Object.keys(x), ...Object.keys(for_)])) if (!likL(x[k], for_[k])) linje[k] = x[k];
    ut.push(linje);
    if (tekst(y.tekst).trim() && tekst(y.tekst) !== tekst(for_.tekst) && tekst(y.tekst) !== tekst(x.tekst)) {
      ut.push({ ...y, id: crypto.randomUUID().toLowerCase() }); info.begge++;
    }
  }
  const vare = new Set(linjer(var_).map((x) => x.id));
  for (const x of linjer(der)) if (!g.has(x.id) && !vare.has(x.id)) ut.push(x);
  // Slettet her, men endret der: den andres endring tas vare på.
  for (const x of linjer(der)) if (g.has(x.id) && !vare.has(x.id) && !likL(g.get(x.id), x)) ut.push(x);
  return ut;
}

/**
 * To har endret samme rad. `grunn` = raden slik brukeren så den da hen begynte (felt for felt), `der` = serverens rad nå,
 * `ny` = vår rad (grunn + våre endringer), `felt` = stiene vi endret.
 * Gir { rad, felt, samtidig } der `rad` = serverens rad med våre felt lagt oppå, uten at noe av den andres tekst går tapt:
 * - lister med linje-id (sjekklista) flettes per linje (samme linje med ulik tekst begge steder: begge linjene står);
 * - notatet: begge tekstene står i notatet (vår først, så den andres med merke);
 * - korte tekstfelt (navn, adresse, jobbtittel …): vår tekst står i feltet, den andres legges i notatet med feltnavnet;
 * - resten (dag, klokkeslett, kunde, liste, ferdig, tavleplass): sist lagret vinner (ingen tekst går tapt).
 * `samtidig` = feltene der begge hadde skrevet ulik tekst (brukeren skal få vite det).
 * Aldri en hel kopi av raden (M2).
 */
export function flettSamtidig(tabell, grunn, der, ny, felt, naa = new Date()) {
  const rad = klone(der);
  const ut = [...felt];
  const samtidig = [];
  const notatSti = NOTATFELT[tabell];
  const merke = `${SAMTIDIG_MERKE} ${tidMerke(naa)}`;
  const tillegg = [];
  for (const sti of felt) {
    const derV = hentSti(der, sti); const grunnV = hentSti(grunn, sti); const varV = hentSti(ny, sti);
    const endretDer = !lik(derV, grunnV) && !lik(derV, varV);
    if (!endretDer) { settSti(rad, sti, klone(varV)); continue; }
    if (LINJELISTER.has(sti)) {
      const info = {};
      settSti(rad, sti, flettLinjer(grunnV, derV, varV, info));
      if (info.begge) samtidig.push(sti);
      continue;
    }
    if (sti === notatSti) {
      const begge = slaaSammenTekst(varV, derV, merke, grunnV);
      settSti(rad, sti, begge);
      if (begge !== tekst(varV)) samtidig.push(sti);
      continue;
    }
    const navn = KORTE_TEKSTFELT[tabell]?.[sti];
    settSti(rad, sti, klone(varV));
    if (navn && tekst(derV).trim()) { tillegg.push(`${navn}: ${tekst(derV)}`); samtidig.push(sti); }
  }
  if (tillegg.length && notatSti) {
    const notat = tekst(hentSti(rad, notatSti));
    const innhold = `(${tillegg.join(' · ')})`;
    const linje = `${merke} ${innhold}`;
    if (!notat.includes(innhold)) settSti(rad, notatSti, notat.trim() ? `${notat}\n\n${linje}` : linje);
    if (!ut.includes(notatSti)) ut.push(notatSti);
  }
  return { rad, felt: ut, samtidig };
}

/** «Konfliktkopi 4.12. 14:05» som i appen (d.M. HH:mm). */
export function konfliktMerke(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `Konfliktkopi ${d.getDate()}.${d.getMonth() + 1}. ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** Sekunder siden 1970 (som appene skriver datoer i `data`). */
export const sekunder = (d) => (d == null ? null : d.getTime() / 1000);
export const fraSekunder = (s) => (typeof s === 'number' ? new Date(s * 1000) : null);

/** Midnatt lokal tid (frist = startOfDay i appen). */
export function dagStart(d) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}
