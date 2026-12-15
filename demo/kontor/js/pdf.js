// Liten PDF-skriver uten tredjepartsbibliotek (jobb 1135): A4-sider med tekst (Helvetica, WinAnsi = æøå, Symbol for Ω ≥ ≤ √ ∆), linjer,
// rektangler, sirkler og JPEG-bilder. Brukes til skjema-PDF og kundens dokumentasjon før «Send til Tripletex».
// Rene funksjoner: virker i nettleseren og i Node (testene). Ingen data lagres noe sted.

export const A4 = { b: 595.28, h: 841.89 };

// Helvetica-bredder (1/1000 em) for ASCII 32–126 (Adobe AFM). Andre tegn: 556 (gjennomsnitt for bokstaver).
const BREDDE = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556,
  556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722,
  667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833,
  556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
const BREDDE_FET = [278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556,
  556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722,
  667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889,
  611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584];
const EKSTRA = { 'æ': 889, 'Æ': 1000, 'ø': 611, 'Ø': 778, 'å': 556, 'Å': 667, '«': 556, '»': 556, '–': 556, '—': 1000, '•': 350, '…': 1000, '°': 400, '²': 333, '³': 333, '×': 584, '½': 834 };

// Unicode → WinAnsi (CP1252). Ukjente tegn blir «?».
const CP1252 = { '€': 0x80, '‚': 0x82, 'ƒ': 0x83, '„': 0x84, '…': 0x85, '†': 0x86, '‡': 0x87, 'ˆ': 0x88, '‰': 0x89, 'Š': 0x8a, '‹': 0x8b,
  'Œ': 0x8c, 'Ž': 0x8e, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97, '˜': 0x98, '™': 0x99, 'š': 0x9a,
  '›': 0x9b, 'œ': 0x9c, 'ž': 0x9e, 'Ÿ': 0x9f };
// Tegn som Helvetica/WinAnsi ikke har, men som standardskriften Symbol (innebygd i alle PDF-lesere) har: [kode i Symbol, bredde].
// Ω (ohm), ≥ ≤ √ ∆ (trekant), ≠ ≈ ∞ Σ π. Resten av teksten står i Helvetica (µ ² ³ ± ° × ½ er allerede i WinAnsi).
const SYMBOL = { 'Ω': [0x57, 768], '\u2126': [0x57, 768], '≥': [0xb3, 549], '≤': [0xa3, 549], '√': [0xd6, 549], '∆': [0x44, 612], '\u0394': [0x44, 612],
  '≠': [0xb9, 549], '≈': [0xbb, 549], '∞': [0xa5, 713], 'Σ': [0x53, 592], 'π': [0x70, 549], '→': [0xae, 987], '←': [0xac, 987] };
const erSymbol = (c) => c in SYMBOL;
/** Deler teksten i biter [{ symbol: bool, tekst }] etter hvilken skrift tegnene hører til. */
export function skriftBiter(tekst) {
  const ut = [];
  for (const c of String(tekst ?? '').normalize('NFC')) {
    const sym = erSymbol(c);
    if (ut.length && ut[ut.length - 1].symbol === sym) ut[ut.length - 1].tekst += c; else ut.push({ symbol: sym, tekst: c });
  }
  return ut;
}
export function symbolBytes(tekst) { return [...tekst].map((c) => SYMBOL[c][0]); }
export function winAnsi(tekst) {
  const ut = [];
  for (const c of String(tekst ?? '').normalize('NFC')) {
    const k = c.codePointAt(0);
    if (k >= 32 && k < 127) ut.push(k);
    else if (k >= 160 && k <= 255) ut.push(k);
    else if (CP1252[c]) ut.push(CP1252[c]);
    else if (c === '\t') ut.push(32);
    else if (c !== '\n' && c !== '\r') ut.push(63);
  }
  return ut;
}

export function tekstBredde(tekst, str, fet = false) {
  let sum = 0;
  for (const c of String(tekst ?? '')) {
    const k = c.codePointAt(0);
    const t = fet ? BREDDE_FET : BREDDE;
    if (erSymbol(c)) { sum += SYMBOL[c][1]; continue; }
    sum += k >= 32 && k <= 126 ? t[k - 32] : (EKSTRA[c] ?? 556);
  }
  return (sum * str) / 1000;
}

/** Bryter tekst i linjer som får plass i `bredde` pt (lange ord deles). Tomme linjer beholdes. */
export function brytLinjer(tekst, str, bredde, fet = false) {
  const ut = [];
  for (const avsnitt of String(tekst ?? '').replace(/\r/g, '').split('\n')) {
    let linje = '';
    for (const ord of avsnitt.split(/ +/)) {
      let o = ord;
      while (tekstBredde(o, str, fet) > bredde) {
        // Ord som er lengre enn linja: del det.
        let n = o.length;
        while (n > 1 && tekstBredde(o.slice(0, n), str, fet) > bredde) n--;
        if (linje) { ut.push(linje); linje = ''; }
        ut.push(o.slice(0, n));
        o = o.slice(n);
      }
      const prov = linje ? `${linje} ${o}` : o;
      if (tekstBredde(prov, str, fet) <= bredde) linje = prov;
      else { ut.push(linje); linje = o; }
    }
    ut.push(linje);
  }
  return ut;
}

const tall = (n) => (Math.round(n * 100) / 100).toString();
function pdfStreng(bytes) {
  let s = '(';
  for (const b of bytes) {
    if (b === 0x28 || b === 0x29 || b === 0x5c) s += `\\${String.fromCharCode(b)}`;
    else if (b < 32 || b > 126) s += `\\${b.toString(8).padStart(3, '0')}`;
    else s += String.fromCharCode(b);
  }
  return `${s})`;
}
const farge = (rgb) => rgb.map((v) => tall(v / 255)).join(' ');

/** EXIF-orientering (1–8) fra APP1, 1 når den mangler eller ikke kan leses. */
export function jpegOrientering(d) {
  let i = 2;
  while (i + 4 < d.length && d[i] === 0xff) {
    const m = d[i + 1]; const len = (d[i + 2] << 8) | d[i + 3];
    if (m === 0xda) break;
    if (m === 0xe1 && d[i + 4] === 0x45 && d[i + 5] === 0x78 && d[i + 6] === 0x69 && d[i + 7] === 0x66) {
      const t = i + 10; const le = d[t] === 0x49;
      const u16 = (o) => (le ? d[o] | (d[o + 1] << 8) : (d[o] << 8) | d[o + 1]);
      const u32 = (o) => (le ? (d[o] | (d[o + 1] << 8) | (d[o + 2] << 16)) + d[o + 3] * 2 ** 24 : d[o] * 2 ** 24 + ((d[o + 1] << 16) | (d[o + 2] << 8) | d[o + 3]));
      const ifd = t + u32(t + 4);
      if (ifd + 2 > d.length) return 1;
      const n = u16(ifd);
      for (let k = 0; k < n; k++) {
        const e = ifd + 2 + k * 12;
        if (e + 10 > d.length) return 1;
        if (u16(e) === 0x0112) { const v = u16(e + 8); return v >= 1 && v <= 8 ? v : 1; }
      }
      return 1;
    }
    i += 2 + len;
  }
  return 1;
}

/** Leser bredde, høyde, fargekanaler og EXIF-orientering fra en JPEG (SOF-markøren). null = ikke en JPEG vi kan bruke. */
export function jpegInfo(bytes) {
  const d = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (d[0] !== 0xff || d[1] !== 0xd8) return null;
  let i = 2;
  while (i + 9 < d.length) {
    if (d[i] !== 0xff) { i++; continue; }
    const m = d[i + 1];
    if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) { i += 2; continue; }
    const len = (d[i + 2] << 8) | d[i + 3];
    if ((m >= 0xc0 && m <= 0xc3) || (m >= 0xc5 && m <= 0xc7) || (m >= 0xc9 && m <= 0xcb) || (m >= 0xcd && m <= 0xcf)) {
      const h = (d[i + 5] << 8) | d[i + 6];
      const b = (d[i + 7] << 8) | d[i + 8];
      const k = d[i + 9];
      return b > 0 && h > 0 && [1, 3, 4].includes(k) ? { b, h, kanaler: k, orientering: jpegOrientering(d) } : null;
    }
    i += 2 + len;
  }
  return null;
}

/**
 * Lager en PDF. Bruk:
 *   const p = new Pdf({ tittel });  p.nySide();  p.tekst(…); p.bilde(jpegBytes, x, y, b, h);  const bytes = p.lag();
 * Koordinater i pt fra øverste venstre hjørne (snus til PDF-ens nederste venstre her).
 */
export class Pdf {
  constructor({ tittel = 'Dokument', forfatter = 'Elektrikerhjelpen Kontor' } = {}) {
    this.tittel = tittel; this.forfatter = forfatter;
    this.sider = []; this.bilder = []; this.side = null;
  }

  nySide() { this.side = { ops: [], bilder: new Set() }; this.sider.push(this.side); return this; }

  tekst(t, x, y, { str = 10, fet = false, rgb = [28, 28, 30] } = {}) {
    const deler = [];
    for (const b of skriftBiter(t)) {
      const bytes = b.symbol ? symbolBytes(b.tekst) : winAnsi(b.tekst);
      if (bytes.length) deler.push(`/${b.symbol ? 'F3' : fet ? 'F2' : 'F1'} ${tall(str)} Tf ${pdfStreng(bytes)} Tj`);
    }
    if (!deler.length) return this;
    this.side.ops.push(`BT ${farge(rgb)} rg ${tall(x)} ${tall(A4.h - y)} Td ${deler.join(' ')} ET`);
    return this;
  }

  linje(x1, y1, x2, y2, { rgb = [200, 200, 205], tykk = 0.6 } = {}) {
    this.side.ops.push(`${farge(rgb)} RG ${tall(tykk)} w ${tall(x1)} ${tall(A4.h - y1)} m ${tall(x2)} ${tall(A4.h - y2)} l S`);
    return this;
  }

  rekt(x, y, b, h, { fyll = null, strek = null, tykk = 0.6 } = {}) {
    const op = fyll && strek ? 'B' : fyll ? 'f' : 'S';
    this.side.ops.push(`${fyll ? `${farge(fyll)} rg ` : ''}${strek ? `${farge(strek)} RG ${tall(tykk)} w ` : ''}${tall(x)} ${tall(A4.h - y - h)} ${tall(b)} ${tall(h)} re ${op}`);
    return this;
  }

  sirkel(cx, cy, r, { fyll = null, strek = null, tykk = 0.8 } = {}) {
    // Fire Bézier-kurver
    const k = 0.5523 * r; const y = A4.h - cy;
    const p = [`${tall(cx + r)} ${tall(y)} m`,
      `${tall(cx + r)} ${tall(y + k)} ${tall(cx + k)} ${tall(y + r)} ${tall(cx)} ${tall(y + r)} c`,
      `${tall(cx - k)} ${tall(y + r)} ${tall(cx - r)} ${tall(y + k)} ${tall(cx - r)} ${tall(y)} c`,
      `${tall(cx - r)} ${tall(y - k)} ${tall(cx - k)} ${tall(y - r)} ${tall(cx)} ${tall(y - r)} c`,
      `${tall(cx + k)} ${tall(y - r)} ${tall(cx + r)} ${tall(y - k)} ${tall(cx + r)} ${tall(y)} c`];
    const op = fyll && strek ? 'B' : fyll ? 'f' : 'S';
    this.side.ops.push(`${fyll ? `${farge(fyll)} rg ` : ''}${strek ? `${farge(strek)} RG ${tall(tykk)} w ` : ''}${p.join(' ')} ${op}`);
    return this;
  }

  /** JPEG-bytes (Uint8Array). Gir false hvis det ikke er en JPEG (da tegnes ingenting). */
  bilde(jpeg, x, y, b, h) {
    const info = jpegInfo(jpeg);
    if (!info) return false;
    let nr = this.bilder.findIndex((bl) => bl.data === jpeg);
    if (nr < 0) { this.bilder.push({ data: jpeg, ...info }); nr = this.bilder.length - 1; }
    this.side.bilder.add(nr);
    this.side.ops.push(`q ${tall(b)} 0 0 ${tall(h)} ${tall(x)} ${tall(A4.h - y - h)} cm /Im${nr} Do Q`);
    return true;
  }

  /** Ferdig PDF som Uint8Array. */
  lag() {
    if (!this.sider.length) this.nySide();
    const deler = []; // [tekst | Uint8Array]
    const offsets = [];
    let pos = 0;
    const enc = new TextEncoder();
    const skriv = (x) => { const b = typeof x === 'string' ? enc.encode(x) : x; deler.push(b); pos += b.length; };
    const obj = (nr, innhold) => { offsets[nr] = pos; skriv(`${nr} 0 obj\n`); for (const d of [].concat(innhold)) skriv(d); skriv('\nendobj\n'); };

    // Faste objekt-nr: 1 katalog, 2 sider, 3 F1, 4 F2, 5 info, 6 F3 (Symbol), så bilder, så sider (side + innhold).
    const bildeStart = 7;
    const sideStart = bildeStart + this.bilder.length;
    const sideNr = this.sider.map((_, i) => sideStart + i * 2);
    skriv(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a, 0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a])); // %PDF-1.4 + binærlinje
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    obj(2, `<< /Type /Pages /Kids [${sideNr.map((n) => `${n} 0 R`).join(' ')}] /Count ${this.sider.length} >>`);
    obj(3, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
    obj(4, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
    obj(6, '<< /Type /Font /Subtype /Type1 /BaseFont /Symbol >>');
    obj(5, `<< /Title ${pdfStreng(winAnsi(this.tittel))} /Producer ${pdfStreng(winAnsi(this.forfatter))} >>`);
    this.bilder.forEach((bl, i) => {
      const fr = bl.kanaler === 1 ? '/DeviceGray' : bl.kanaler === 4 ? '/DeviceCMYK' : '/DeviceRGB';
      obj(bildeStart + i, [`<< /Type /XObject /Subtype /Image /Width ${bl.b} /Height ${bl.h} /ColorSpace ${fr} /BitsPerComponent 8 /Filter /DCTDecode${bl.kanaler === 4 ? ' /Decode [1 0 1 0 1 0 1 0]' : ''} /Length ${bl.data.length} >>\nstream\n`, bl.data, '\nendstream']);
    });
    this.sider.forEach((s, i) => {
      const bilder = [...s.bilder].map((n) => `/Im${n} ${bildeStart + n} 0 R`).join(' ');
      obj(sideNr[i], `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${tall(A4.b)} ${tall(A4.h)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 6 0 R >>${bilder ? ` /XObject << ${bilder} >>` : ''} >> /Contents ${sideNr[i] + 1} 0 R >>`);
      const innhold = enc.encode(s.ops.join('\n'));
      obj(sideNr[i] + 1, [`<< /Length ${innhold.length} >>\nstream\n`, innhold, '\nendstream']);
    });
    const antall = sideStart + this.sider.length * 2;
    const xref = pos;
    skriv(`xref\n0 ${antall}\n0000000000 65535 f \n`);
    for (let n = 1; n < antall; n++) skriv(`${String(offsets[n]).padStart(10, '0')} 00000 n \n`);
    skriv(`trailer\n<< /Size ${antall} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
    const ut = new Uint8Array(pos);
    let o = 0;
    for (const d of deler) { ut.set(d, o); o += d.length; }
    return ut;
  }
}

/**
 * Enkel flyt nedover sida med automatisk ny side. Brukes av skjema- og kunde-PDF-ene.
 * hode(p) tegnes øverst på hver side og gir y der innholdet starter.
 */
export class Flyt {
  constructor(pdf, { marg = 48, hode = null, fot = null } = {}) {
    this.p = pdf; this.marg = marg; this.hode = hode; this.fot = fot; this.sideNr = 0;
    this.bredde = A4.b - 2 * marg;
    this.nySide();
  }

  nySide() {
    this.p.nySide(); this.sideNr++;
    this.y = this.hode ? this.hode(this.p, this.sideNr) : this.marg;
    if (this.fot) this.fot(this.p, this.sideNr);
  }

  plass(h) { if (this.y + h > A4.h - this.marg - 14) this.nySide(); }

  avsnitt(tekst, { str = 10, fet = false, rgb, innrykk = 0, etter = 4 } = {}) {
    const linjeH = str * 1.3;
    for (const l of brytLinjer(tekst, str, this.bredde - innrykk, fet)) {
      this.plass(linjeH);
      this.p.tekst(l, this.marg + innrykk, this.y + str, { str, fet, rgb });
      this.y += linjeH;
    }
    this.y += etter;
  }

  strek() { this.plass(8); this.p.linje(this.marg, this.y + 3, this.marg + this.bredde, this.y + 3); this.y += 8; }
  luft(h) { this.y += h; }
}
