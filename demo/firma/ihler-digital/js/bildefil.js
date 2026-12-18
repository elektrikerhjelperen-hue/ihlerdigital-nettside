// Originalbildet uten metadata (G4): filtype fra innholdet, posisjon og kameradata fjernes uten å kode bildet på nytt,
// størrelse fra filhodet og fingeravtrykk (sha256). Ingen DOM – brukes av nettsiden og testene (test/bildefil.test.mjs).
//   JPEG: alle APPn-segmenter unntatt JFIF (APP0), fargeprofil (APP2 ICC_PROFILE) og Adobe (APP14) tas bort, og kommentarer,
//         og alt etter hovedbildets slutt (EOI) – f.eks. ekstra bilder (MPF) med egen EXIF/GPS.
//         Retningen (EXIF Orientation) legges tilbake i et lite EXIF-segment uten noe annet, så bildet ikke snus.
//   PNG:  tekst-, tid- og EXIF-biter (tEXt, zTXt, iTXt, tIME, eXIf) tas bort.

export const MAKS_ORIGINAL = 30 * 1024 * 1024; // = foto.bytes i basen
export const DEL_GRENSE = 5 * 1024 * 1024; // større filer lastes opp i deler (TUS), som tåler brudd

/** 'image/jpeg', 'image/png' eller null (ut fra innholdet, ikke filnavnet). */
export function filtype(b) {
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) return 'image/png';
  return null;
}

const u16 = (b, i, le) => (le ? b[i] | (b[i + 1] << 8) : (b[i] << 8) | b[i + 1]);
const u32 = (b, i, le) => (le ? (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0 : ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0);
const tekst = (b, i, n) => String.fromCharCode(...b.subarray(i, i + n));

/**
 * Der hovedbildet slutter (etter EOI). Det som ligger etter (MPF-bilder, «trailer» fra noen kameraer) kan ha egen EXIF/GPS og
 * tas ikke med. I bildedataene er 0xFF alltid fulgt av 0x00 (fylt), RSTn eller en ny markør (progressive JPEG), så første
 * 0xFFD9 er slutten.
 */
function bildeSlutt(b, fra) {
  for (let i = fra + 2; i + 1 < b.length; i++) if (b[i] === 0xff && b[i + 1] === 0xd9) return i + 2;
  return b.length;
}

/** Segmentene før bildedataene: [{ markor, start, slutt }] (slutt = første byte etter). null hvis ikke JPEG. */
function segmenter(b) {
  if (filtype(b) !== 'image/jpeg') return null;
  const ut = [];
  let i = 2;
  while (i + 4 <= b.length) {
    if (b[i] !== 0xff) throw new Error('Bildet er ødelagt (JPEG).');
    const m = b[i + 1];
    if (m === 0xff) { i++; continue; } // fyllbyte
    if (m === 0xda || m === 0xd9) { ut.push({ markor: m, start: i, slutt: bildeSlutt(b, i), data: true }); return ut; }
    if (m >= 0xd0 && m <= 0xd7) { i += 2; continue; }
    const len = u16(b, i + 2, false);
    if (len < 2 || i + 2 + len > b.length) throw new Error('Bildet er ødelagt (JPEG).');
    ut.push({ markor: m, start: i, slutt: i + 2 + len });
    i += 2 + len;
  }
  throw new Error('Bildet er ødelagt (JPEG).');
}

/** EXIF-retningen (1–8) i en JPEG, 1 hvis ingen. */
export function exifRetning(b) {
  for (const s of segmenter(b) ?? []) {
    if (s.markor !== 0xe1 || tekst(b, s.start + 4, 6) !== 'Exif\0\0') continue;
    const t = s.start + 10; // TIFF-hodet
    const le = tekst(b, t, 2) === 'II';
    const ifd = t + u32(b, t + 4, le);
    if (ifd + 2 > s.slutt) return 1;
    const n = u16(b, ifd, le);
    for (let k = 0; k < n; k++) {
      const e = ifd + 2 + k * 12;
      if (e + 12 > s.slutt) break;
      if (u16(b, e, le) === 0x0112) { const v = u16(b, e + 8, le); return v >= 1 && v <= 8 ? v : 1; }
    }
  }
  return 1;
}

/** Et EXIF-segment med bare retningen. */
function retningSegment(r) {
  const data = [0x45, 0x78, 0x69, 0x66, 0, 0, 0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, r, 0, 0, 0, 0, 0, 0];
  return new Uint8Array([0xff, 0xe1, ((data.length + 2) >> 8) & 0xff, (data.length + 2) & 0xff, ...data]);
}

const BEHOLD_JPEG = (b, s) => s.markor === 0xe0 && tekst(b, s.start + 4, 4) === 'JFIF'
  || s.markor === 0xe2 && tekst(b, s.start + 4, 11) === 'ICC_PROFILE'
  || s.markor === 0xee
  || !(s.markor >= 0xe0 && s.markor <= 0xef) && s.markor !== 0xfe; // ikke APPn eller kommentar: tabeller, SOF … beholdes

const PNG_BORT = new Set(['tEXt', 'zTXt', 'iTXt', 'tIME', 'eXIf']);

/** Bildet uten posisjon/kameradata. Gir samme bytes tilbake når det ikke var noe å fjerne. */
export function fjernMetadata(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const type = filtype(b);
  if (type === 'image/jpeg') {
    const seg = segmenter(b);
    const r = exifRetning(b);
    const deler = [b.subarray(0, 2)];
    let forste = true;
    for (const s of seg) {
      if (!s.data && !BEHOLD_JPEG(b, s)) continue;
      deler.push(b.subarray(s.start, s.slutt));
      if (forste && r !== 1 && s.markor === 0xe0) { deler.push(retningSegment(r)); forste = false; }
    }
    if (forste && r !== 1) deler.splice(1, 0, retningSegment(r)); // ingen JFIF: rett etter SOI
    return samle(deler);
  }
  if (type === 'image/png') {
    const deler = [b.subarray(0, 8)];
    let i = 8;
    while (i + 12 <= b.length) {
      const len = u32(b, i, false);
      const navn = tekst(b, i + 4, 4);
      const slutt = i + 12 + len;
      if (slutt > b.length) throw new Error('Bildet er ødelagt (PNG).');
      if (!PNG_BORT.has(navn)) deler.push(b.subarray(i, slutt));
      i = slutt;
      if (navn === 'IEND') break;
    }
    return samle(deler);
  }
  throw new Error('Bare bilder (JPEG eller PNG) kan lastes opp.');
}

function samle(deler) {
  const ut = new Uint8Array(deler.reduce((n, d) => n + d.length, 0));
  let i = 0;
  for (const d of deler) { ut.set(d, i); i += d.length; }
  return ut;
}

/** Har bildet posisjon/kameradata igjen? (JPEG: EXIF med mer enn retningen, XMP, IPTC, kommentar. PNG: tekst/EXIF.) */
export function harMetadata(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const type = filtype(b);
  if (type === 'image/jpeg') {
    const seg = segmenter(b);
    if (seg.at(-1)?.slutt < b.length) return true; // noe etter bildets slutt (ekstra bilde/trailer)
    return seg.some((s) => !s.data && !BEHOLD_JPEG(b, s)
      && !(s.markor === 0xe1 && s.slutt - s.start === 36 && tekst(b, s.start + 4, 6) === 'Exif\0\0'));
  }
  if (type === 'image/png') {
    for (let i = 8; i + 12 <= b.length; i += 12 + u32(b, i, false)) if (PNG_BORT.has(tekst(b, i + 4, 4))) return true;
    return false;
  }
  return false;
}

/** { bredde, hoyde } fra filhodet (JPEG SOFn, PNG IHDR), slik bildet vises (retningen tatt med). */
export function bildeStorrelse(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const type = filtype(b);
  if (type === 'image/png') return { bredde: u32(b, 16, false), hoyde: u32(b, 20, false) };
  if (type === 'image/jpeg') {
    for (const s of segmenter(b)) {
      if (s.markor >= 0xc0 && s.markor <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(s.markor)) {
        const h = u16(b, s.start + 5, false); const w = u16(b, s.start + 7, false);
        return exifRetning(b) >= 5 ? { bredde: h, hoyde: w } : { bredde: w, hoyde: h };
      }
    }
  }
  throw new Error('Kunne ikke lese bildet.');
}

/** sha256 som hex (fingeravtrykket). */
export async function sha256Hex(bytes) {
  const h = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', bytes));
  return [...h].map((x) => x.toString(16).padStart(2, '0')).join('');
}

/** Alt som trengs før opplasting: { bytes (uten metadata), type, sha256, bredde, hoyde }. Kaster med norsk melding. */
export async function klargjor(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (!filtype(b)) throw new Error('Bare bilder (JPEG eller PNG) kan lastes opp.');
  const ren = fjernMetadata(b);
  if (ren.length > MAKS_ORIGINAL) throw new Error('Bildet er for stort (over 30 MB).');
  const { bredde, hoyde } = bildeStorrelse(ren);
  return { bytes: ren, type: filtype(ren), sha256: await sha256Hex(ren), bredde, hoyde };
}
