// Startpakke-demoen (jobb 1374): rene funksjoner for «Slik blir det hos dere» (test/demo.test.mjs).
// Kundens navn, farge og logo legges oppå grunnlaget (temaet til utgaven med forhand = true) – bare i minnet.
import { kontrast } from './temalogikk.js';

export const LOGO_MAKS = 5 * 1024 * 1024;
export const LOGO_TYPER = ['image/png', 'image/jpeg', 'image/svg+xml', 'image/webp'];
const HEX = /^#[0-9a-f]{6}$/i;
const mb = (n) => (n / 1024 / 1024).toFixed(1).replace('.', ',');
export const kontrastTekst = (k) => `${(Math.floor(k * 10) / 10).toFixed(1).replace('.', ',')}:1`;

/** Feilmelding (norsk) for en logofil, eller null når den kan brukes. fil = { type, size, name }. */
export function sjekkLogo(fil) {
  if (!fil) return 'Velg en bildefil.';
  const type = String(fil.type ?? '').toLowerCase();
  const navn = String(fil.name ?? '').toLowerCase();
  const typeOk = LOGO_TYPER.includes(type) || (!type && /\.(png|jpe?g|svg|webp)$/.test(navn));
  if (!typeOk) return `Logoen må være et bilde (PNG, JPG, SVG eller WebP)${navn ? ` – «${fil.name}» er ikke det` : ''}.`;
  if (!(fil.size > 0)) return 'Bildefila er tom.';
  if (fil.size > LOGO_MAKS) return `Logoen er for stor (${mb(fil.size)} MB). Største størrelse er 5 MB.`;
  return null;
}

/** Den lesbare tekstfargen på en farge: svart eller hvit, den som gir høyest kontrast. { farge, kontrast } */
export function tekstPa(hex) {
  const svart = kontrast(hex, '#000000'); const hvit = kontrast(hex, '#FFFFFF');
  return hvit >= svart ? { farge: '#FFFFFF', kontrast: hvit } : { farge: '#000000', kontrast: svart };
}

/** a over b med andelen `andel` (0–1), #rrggbb. */
export function bland(a, b, andel) {
  const k = (h, i) => parseInt(h.slice(i, i + 2), 16);
  return `#${[1, 3, 5].map((i) => Math.round(k(a, i) * andel + k(b, i) * (1 - andel)).toString(16).padStart(2, '0')).join('')}`.toUpperCase();
}

/** Fargen lysnet mot hvitt til den har minst `min` i kontrast mot `mot` (mørk modus og den mørke toppen). */
export function lysneTil(hex, mot = '#111111', min = 7) {
  for (let i = 0; i <= 20; i++) {
    const f = bland('#FFFFFF', hex, i / 20);
    if (kontrast(f, mot) >= min) return f;
  }
  return '#FFFFFF';
}

/** Rydder firmanavnet: ingen <>, høyst 40 tegn (som temaets navn), tomt = null. */
export function rentNavn(navn) {
  const t = String(navn ?? '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40);
  return t || null;
}

/**
 * Temaet i forhåndsvisningen: grunnlaget med kundens merkefarge, navn og logo (blob:-adresse i minnet, eller ingen).
 * Gir { tema, tekst: { farge, kontrast, byttet } } – byttet = kunden hadde ikke lesbar tekst på fargen fra før (vi valgte).
 */
export function forhandsTema(grunnlag, { navn, farge, logo } = {}) {
  const t = { ...(grunnlag && typeof grunnlag === 'object' ? grunnlag : {}) };
  const n = rentNavn(navn);
  if (n) t.navn = n;
  let tekst = null;
  if (HEX.test(farge ?? '')) {
    const f = farge.toUpperCase();
    const p = tekstPa(f);
    tekst = { ...p, byttet: kontrast(f, grunnlag?.hoved_tekst ?? '#FFFFFF') < 4.5 };
    t.hoved = f;
    t.hoved_tekst = p.farge;
    t.mork_hoved = lysneTil(f);
    if (kontrast(f, '#FFFFFF') >= 3) t.aksent = f; else delete t.aksent;
    t.mork_aksent = t.mork_hoved;
    const lys = bland(f, HEX.test(t.flate ?? '') ? t.flate : '#FFFFFF', 0.12);
    if (kontrast(lys, '#111111') >= 4.5) t.lys_flate = lys; else delete t.lys_flate;
    const morkLys = bland(t.mork_hoved, HEX.test(t.mork_flate ?? '') ? t.mork_flate : '#1B1E23', 0.16);
    if (kontrast(morkLys, '#EEEEEE') >= 4.5) t.mork_lys_flate = morkLys; else delete t.mork_lys_flate;
  }
  if (typeof logo === 'string' && logo.startsWith('blob:')) { t.logo = logo; t.logo_mork = logo; } else { delete t.logo; delete t.logo_mork; }
  return { tema: t, tekst };
}
