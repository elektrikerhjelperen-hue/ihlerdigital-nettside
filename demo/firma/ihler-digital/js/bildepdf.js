// Bilder til PDF (flyttet ut av bilder.js i jobb 2022, så kundens dokumentasjonsside kan bruke det uten innlogging og appens data).
// Ingenting lagres: bildet leses fra minnet, tegnes på et lerret (uten EXIF) og gis tilbake som små JPEG-byte.
import { nyStorrelse } from './bildelogikk.js';

/** Bildet som kan tegnes (ImageBitmap eller <img>). createImageBitmap snur etter EXIF-retningen. */
export async function lesBilde(fil) {
  // createImageBitmap snur bildet etter EXIF-retningen. Lerretet får bare pikslene – ingen EXIF blir med videre.
  try { return await createImageBitmap(fil, { imageOrientation: 'from-image' }); } catch { /* Safari eldre: via <img> */ }
  const url = URL.createObjectURL(fil);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    return img;
  } catch {
    throw new Error('Kunne ikke lese bildet. Ta bildet på nytt, eller bruk JPG eller PNG.');
  } finally { URL.revokeObjectURL(url); }
}

/** Én liten JPEG til en PDF: høyst `maks` px på lengste side (minnet holdes lite også med 12 bilder på mobil). { data, bredde, hoyde } eller null. */
export async function pdfJpeg(blob, maks = 800) {
  const bilde = await lesBilde(blob);
  const b0 = bilde.width || bilde.naturalWidth; const h0 = bilde.height || bilde.naturalHeight;
  const { b, h } = nyStorrelse(b0, h0, maks);
  const lerret = document.createElement('canvas');
  lerret.width = b; lerret.height = h;
  const ctx = lerret.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, b, h);
  ctx.drawImage(bilde, 0, 0, b, h);
  bilde.close?.();
  const ut = await new Promise((ok) => lerret.toBlob(ok, 'image/jpeg', 0.72));
  lerret.width = 0; lerret.height = 0; // frigjør lerretet med en gang
  return ut ? { data: new Uint8Array(await ut.arrayBuffer()), bredde: b, hoyde: h } : null;
}
