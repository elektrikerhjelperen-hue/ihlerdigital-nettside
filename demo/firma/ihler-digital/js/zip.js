// Enkel zip (uten komprimering, «stored») uten bibliotek: filnavn i UTF-8, CRC-32. Bildene er JPEG og blir ikke mindre
// av komprimering, og tekstfilene er små. Gir en liste med biter (Uint8Array) som kan settes sammen til en Blob.
// Ingen DOM – testet i test/eksport.test.mjs.

const TABELL = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = TABELL[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

const MAKS = 0xffffffff - 1; // uten ZIP64: hele fila under 4 GB

/** DOS-tid og -dato (lokal tid). */
function dosTid(d) {
  const tid = (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2);
  const dato = ((Math.max(d.getFullYear(), 1980) - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  return { tid, dato };
}

/**
 * filer: [{ navn, data: Uint8Array | string }]. Gir biter (Uint8Array) i rekkefølge.
 * Kaster hvis zip-en blir for stor uten ZIP64 (over 4 GB) eller et navn går igjen.
 */
export function lagZip(filer, naa = new Date()) {
  const enc = new TextEncoder();
  const { tid, dato } = dosTid(naa);
  const biter = [];
  const sentral = [];
  const navnSett = new Set();
  let pos = 0;
  for (const f of filer) {
    if (navnSett.has(f.navn)) throw new Error(`To filer heter ${f.navn}`);
    navnSett.add(f.navn);
    const navn = enc.encode(f.navn);
    const data = typeof f.data === 'string' ? enc.encode(f.data) : f.data;
    const crc = crc32(data);
    const lokal = new Uint8Array(30 + navn.length);
    const v = new DataView(lokal.buffer);
    v.setUint32(0, 0x04034b50, true);
    v.setUint16(4, 20, true); // versjon som trengs
    v.setUint16(6, 0x0800, true); // navn i UTF-8
    v.setUint16(8, 0, true); // stored
    v.setUint16(10, tid, true); v.setUint16(12, dato, true);
    v.setUint32(14, crc, true);
    v.setUint32(18, data.length, true); v.setUint32(22, data.length, true);
    v.setUint16(26, navn.length, true); v.setUint16(28, 0, true);
    lokal.set(navn, 30);
    const s = new Uint8Array(46 + navn.length);
    const w = new DataView(s.buffer);
    w.setUint32(0, 0x02014b50, true);
    w.setUint16(4, 0x0314, true); // laget av: Unix, 2.0
    w.setUint16(6, 20, true); w.setUint16(8, 0x0800, true); w.setUint16(10, 0, true);
    w.setUint16(12, tid, true); w.setUint16(14, dato, true);
    w.setUint32(16, crc, true); w.setUint32(20, data.length, true); w.setUint32(24, data.length, true);
    w.setUint16(28, navn.length, true);
    w.setUint32(38, 0o100644 << 16, true); // vanlig fil, rw-r--r--
    w.setUint32(42, pos, true);
    s.set(navn, 46);
    biter.push(lokal, data);
    sentral.push(s);
    pos += lokal.length + data.length;
    if (pos > MAKS) throw new Error('Eksporten er for stor for én zip-fil.');
  }
  const start = pos;
  const storrelse = sentral.reduce((n, s) => n + s.length, 0);
  if (start + storrelse > MAKS || filer.length > 0xffff) throw new Error('Eksporten er for stor for én zip-fil.');
  const slutt = new Uint8Array(22);
  const e = new DataView(slutt.buffer);
  e.setUint32(0, 0x06054b50, true);
  e.setUint16(8, filer.length, true); e.setUint16(10, filer.length, true);
  e.setUint32(12, storrelse, true); e.setUint32(16, start, true);
  return [...biter, ...sentral, slutt];
}
