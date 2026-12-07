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

/**
 * 409: serveren har en nyere versjon (`fersk`). Vi endret `felt` fra `grunnlag` til `ny`.
 * Gir { rad, kollisjon }: `rad` = fersk med våre felt lagt oppå (ingenting annet fra serveren går tapt).
 * kollisjon = serveren har endret minst ett av de samme feltene til noe annet → serverens versjon skal lagres som kopi
 * (nyeste vinner: endringen her ble gjort nå, etter serverens).
 */
export function flettKonflikt(grunnlag, ny, fersk, felt) {
  const rad = klone(fersk);
  let kollisjon = false;
  for (const sti of felt) {
    const der = hentSti(fersk, sti);
    if (!lik(der, hentSti(grunnlag, sti)) && !lik(der, hentSti(ny, sti))) kollisjon = true;
    settSti(rad, sti, klone(hentSti(ny, sti)));
  }
  return { rad, kollisjon };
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
