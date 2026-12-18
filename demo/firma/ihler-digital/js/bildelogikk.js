// Rene funksjoner for bildene: filtype, ny størrelse og sjekk av at en JPEG ikke har EXIF (posisjon/kamerainfo).
// Ingen DOM – testet i test/bilde.test.mjs. Selve nedskaleringen (canvas) ligger i bilder.js.

export const MAKS_SIDE = 1600; // lengste side etter nedskalering
export const MAKS_BYTES = 950 * 1024; // under bøttas grense på 1 MB

/** Er fila et bilde vi kan bruke? Gir feiltekst eller ''. */
export function sjekkFil(fil) {
  const type = String(fil?.type ?? '').toLowerCase();
  const navn = String(fil?.name ?? '').toLowerCase();
  const bilde = type.startsWith('image/') || (!type && /\.(jpe?g|png|heic|heif|webp)$/.test(navn));
  if (!bilde) return 'Det er ikke et bilde. Velg et bilde (JPG, PNG eller HEIC).';
  if ((fil.size ?? 0) > 40 * 1024 * 1024) return 'Bildet er for stort (over 40 MB).';
  return '';
}

/** Ny størrelse med lengste side høyst `maks` (aldri større enn originalen). */
export function nyStorrelse(b, h, maks = MAKS_SIDE) {
  const f = Math.min(1, maks / Math.max(b, h));
  return { b: Math.max(1, Math.round(b * f)), h: Math.max(1, Math.round(h * f)) };
}

/** Kvalitet/størrelse å prøve i rekkefølge til fila er under MAKS_BYTES. */
export const FORSOK = [[1600, 0.82], [1600, 0.7], [1280, 0.7], [1024, 0.65], [800, 0.6]];

/** Segmentene (markør) i en JPEG før bildedataene. */
export function jpegSegmenter(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (b[0] !== 0xff || b[1] !== 0xd8) return null;
  const ut = [];
  let i = 2;
  while (i + 4 <= b.length && b[i] === 0xff) {
    const m = b[i + 1];
    if (m === 0xda || m === 0xd9) break; // bildedata / slutt
    const len = (b[i + 2] << 8) | b[i + 3];
    ut.push({ markor: m, start: i, lengde: len, id: String.fromCharCode(...b.slice(i + 4, i + 4 + Math.min(len - 2, 5))) });
    i += 2 + len;
  }
  return ut;
}

/** Har JPEG-en EXIF (APP1 «Exif») eller XMP? Da kan den ha posisjon eller kamerainfo. */
export function harMetadata(bytes) {
  const s = jpegSegmenter(bytes);
  if (!s) return false;
  return s.some((x) => x.markor === 0xe1);
}
