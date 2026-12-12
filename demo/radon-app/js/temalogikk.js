// Firmatema (jobb 1217): gjør temaet fra firmaoppsettet (firma.tema / oppsett.tema i firmaskjemaet) om til CSS-variabler.
// Rene funksjoner (test/tema.test.mjs). Ingen farger er hardkodet her utover reserven når temaet mangler eller er ugyldig.
import { FIRMA } from './firma.js';

const HEX = /^#[0-9a-f]{6}$/i;
const LOGO = /^firma\/[a-z0-9-]{1,40}\/[a-z0-9-]{1,40}\.(png|svg)$/;
// «Slik blir det hos dere» (jobb 1374): logoen kunden valgte, bare i minnet (URL.createObjectURL). Aldri fra basen (gyldig_tema).
const BLOB = /^blob:[^\s"'<>()]{1,200}$/;
const SKRIFT = /^[A-Za-z0-9][A-Za-z0-9 ]{0,39}$/;
const SYS = '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif';
/** Bil-modus og mørk topp bruker denne når firmafargen er for mørk mot sort (høy kontrast før alt). */
export const RESERVE_GUL = FIRMA.reserveHoved; // firmaets hovedfarge (web/js/firma.js)

function lys(hex) {
  const k = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * k[0] + 0.7152 * k[1] + 0.0722 * k[2];
}
/** WCAG-kontrast mellom to hex-farger (1–21). */
export function kontrast(a, b) {
  const [x, y] = [lys(a), lys(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

/**
 * Skal «under»-teksten (firmanavnet) stå under merket? Ikke når den bare gjentar navnet merket allerede har (jobb 1638):
 * logoen er firmaets ordmerke og navnet er alt-teksten, så samme navn to ganger i toppen er støy. Store/små bokstaver og
 * mellomrom teller ikke. Et firma med et annet navn enn merket (en demo, en installasjon som deles) beholder teksten.
 */
export function visUnder(merkenavn, under) {
  if (under == null || under === '') return false;
  const rens = (x) => String(x ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
  return rens(merkenavn) !== rens(under);
}

/**
 * Tema → { vars, data, navn, logo, logoMork }.
 * vars: CSS-variabler på <html> (gjelder lys og mørk). Lyse flater/dempet tekst settes som --tema-* og brukes bare i lys modus.
 * data: data-attributter på <html> (knapp=pille|avrundet, overskrift=serif|sans).
 */
export function temaVariabler(t) {
  const tema = t && typeof t === 'object' ? t : {};
  const farge = (k) => (typeof tema[k] === 'string' && HEX.test(tema[k]) ? tema[k].toUpperCase() : null);
  const vars = {};
  const hoved = farge('hoved');
  if (hoved) {
    vars['--gul'] = hoved;
    // Tekst på hovedfargen: firmaets valg hvis det er lesbart, ellers sort/hvit etter hva som gir best kontrast.
    const t2 = farge('hoved_tekst');
    vars['--gul-tekst'] = t2 && kontrast(hoved, t2) >= 4.5 ? t2 : (kontrast(hoved, '#000000') >= kontrast(hoved, '#FFFFFF') ? '#000000' : '#FFFFFF');
    // Mørk topp og bil-modus: bare hvis fargen synes godt mot sort (ellers reserven).
    vars['--paa-sort'] = kontrast(hoved, '#111111') >= 7 ? hoved : RESERVE_GUL;
  }
  for (const [k, v] of [['lys_flate', '--tema-gul-lys'], ['dempet_tekst', '--tema-gra'], ['ok', '--tema-gronn'], ['feil', '--tema-rod']]) {
    const f = farge(k);
    // Lys flate har mørk tekst (#111) oppå; dempet tekst og ok/feil står som tekst på hvitt. Begge må gi minst 4,5:1,
    // ellers beholdes appens egne.
    if (f && kontrast(f, k === 'lys_flate' ? '#111111' : '#FFFFFF') >= 4.5) vars[v] = f;
  }
  const ramme = farge('ramme');
  if (ramme) vars['--tema-ramme'] = ramme;
  // Hele tokensettet (jobb 1275). [nøkkel, variabel, fargen den står mot, minste kontrast]. Lys: tekst mot hvitt / flater
  // mot sort tekst. Mørk (mork_*): gjelder bare i mørk modus (farger.css leser --tema-mork-*). Ikke lesbart = appens egen.
  const MOT_LYS = '#FFFFFF'; const MOT_MORK = '#1E1E1E';
  for (const [k, v, mot, min] of [
    ['sekundar', '--tema-sekundar', MOT_LYS, 4.5], ['aksent', '--tema-aksent', MOT_LYS, 3], ['advarsel', '--tema-oransje', MOT_LYS, 4.5],
    ['bakgrunn', '--tema-flate', '#111111', 4.5], ['flate', '--tema-kortflate', '#111111', 4.5], ['tekst', '--tema-tekst', MOT_LYS, 4.5],
    ['mork_lys_flate', '--tema-mork-gul-lys', '#EEEEEE', 4.5], ['mork_dempet_tekst', '--tema-mork-gra', MOT_MORK, 4.5],
    ['mork_ok', '--tema-mork-gronn', MOT_MORK, 4.5], ['mork_feil', '--tema-mork-rod', MOT_MORK, 4.5], ['mork_advarsel', '--tema-mork-oransje', MOT_MORK, 4.5],
    ['mork_bakgrunn', '--tema-mork-flate', '#EEEEEE', 4.5], ['mork_flate', '--tema-mork-kortflate', '#EEEEEE', 4.5],
    ['mork_tekst', '--tema-mork-tekst', MOT_MORK, 4.5], ['mork_aksent', '--tema-mork-aksent', MOT_MORK, 3],
  ]) {
    const f = farge(k);
    if (f && kontrast(f, mot) >= min) vars[v] = f;
  }
  // Parene som står oppå hverandre (kritiker 1275): tekst på bakgrunn og flate. Er et par uleselig, gjelder appens egne for alle tre.
  for (const [t, flater] of [['--tema-tekst', ['--tema-flate', '--tema-kortflate']], ['--tema-mork-tekst', ['--tema-mork-flate', '--tema-mork-kortflate']]]) {
    if (flater.some((fl) => vars[t] && vars[fl] && kontrast(vars[t], vars[fl]) < 4.5)) for (const k of [t, ...flater]) delete vars[k];
  }
  // Merkefargen i mørk modus og bil-modus: firmaets eget valg når det synes godt mot sort.
  const morkHoved = farge('mork_hoved');
  if (morkHoved && kontrast(morkHoved, '#111111') >= 7) vars['--paa-sort'] = morkHoved;
  if (typeof tema.radius === 'string' && /^([0-9]|1[0-9]|2[0-8])$/.test(tema.radius)) vars['--tema-r'] = `${tema.radius}px`;
  // Jobb 1374: knapper/felt, skrift, toppen og linjene. Skriften er et navn (filene følger firmaets nettside, firma.json skriftfiler).
  if (typeof tema.radius_felt === 'string' && /^([0-9]|1[0-9]|2[0-8])$/.test(tema.radius_felt)) vars['--tema-r-felt'] = `${tema.radius_felt}px`;
  if (typeof tema.skrift === 'string' && SKRIFT.test(tema.skrift)) vars['--tema-skrift'] = `"${tema.skrift}",${SYS}`;
  if (typeof tema.skrift_overskrift === 'string' && SKRIFT.test(tema.skrift_overskrift)) vars['--tema-skrift-overskrift'] = `"${tema.skrift_overskrift}","Arial Narrow",${SYS}`;
  const topp = farge('topp');
  if (topp && kontrast(topp, '#FFFFFF') >= 7) vars['--tema-topp'] = topp; // hvit tekst og menyen står på toppen
  const linje = farge('linje'); if (linje) vars['--tema-linje'] = linje;
  const morkLinje = farge('mork_linje'); if (morkLinje) vars['--tema-mork-linje'] = morkLinje;
  const data = {
    knapp: tema.knapp === 'avrundet' ? 'avrundet' : (tema.knapp === 'pille' ? 'pille' : ''),
    overskrift: tema.overskrift === 'serif' ? 'serif' : '',
  };
  const navn = typeof tema.navn === 'string' && /^[^<>]{1,40}$/.test(tema.navn) ? tema.navn : null;
  const gyldigLogo = (v) => typeof v === 'string' && (LOGO.test(v) || BLOB.test(v));
  const logo = gyldigLogo(tema.logo) ? tema.logo : null;
  const logoMork = gyldigLogo(tema.logo_mork) ? tema.logo_mork : logo;
  return { vars, data, navn, logo, logoMork };
}
