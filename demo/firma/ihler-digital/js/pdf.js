// Liten PDF-lager uten tredjepartsbibliotek: A4, Helvetica (WinAnsi, så æøå virker), tekst, streker og felt.
// Brukes til tilbudet (forhåndsvisning/nedlasting i appen og på kundens side). Ren funksjon – testet i test/pdf.test.mjs.
import { utforerNavn } from './typer.js';
import { kr, mvaAv, datoNorsk, kontaktLinjer } from './tilbudlogikk.js';

const A4 = [595.28, 841.89];
// Bredder (1/1000 em) for Helvetica, nok til å høyrestille tall og bryte linjer. Ukjente tegn regnes som 556.
const B = {
  ' ': 278, '!': 278, '"': 355, '#': 556, '%': 889, '&': 667, "'": 191, '(': 333, ')': 333, '*': 389, '+': 584, ',': 278, '-': 333, '.': 278, '/': 278,
  ':': 278, ';': 278, '<': 584, '=': 584, '>': 584, '?': 556, '@': 1015,
  A: 667, B: 667, C: 722, D: 722, E: 667, F: 611, G: 778, H: 722, I: 278, J: 500, K: 667, L: 556, M: 833, N: 722, O: 778, P: 667, Q: 778, R: 722, S: 667,
  T: 611, U: 722, V: 667, W: 944, X: 667, Y: 667, Z: 611,
  a: 556, b: 556, c: 500, d: 556, e: 556, f: 278, g: 556, h: 556, i: 222, j: 222, k: 500, l: 222, m: 833, n: 556, o: 556, p: 556, q: 556, r: 333, s: 500,
  t: 278, u: 556, v: 500, w: 722, x: 500, y: 500, z: 500,
  'æ': 889, 'ø': 611, 'å': 556, 'Æ': 1000, 'Ø': 778, 'Å': 667, 'é': 556, 'ö': 556, 'ä': 556, 'ü': 556, 'Ö': 778, 'Ä': 667, 'Ü': 722,
  ' ': 278, '–': 556, '—': 1000, '«': 556, '»': 556, '·': 278, '×': 584, '−': 584, '’': 222, '…': 1000, '•': 350, 'Ω': 768, '≥': 549, '≤': 549,
};
const FET = { a: 556, c: 556, f: 333, i: 278, j: 278, k: 556, l: 278, r: 389, s: 556, t: 333, v: 556, x: 556, y: 556, z: 500, 'ø': 611, 'æ': 889, ':': 333, ';': 333 };

export function bredde(tekst, str, fet = false) {
  let w = 0;
  for (const c of tekst) w += (fet && FET[c]) || B[c] || (c >= '0' && c <= '9' ? 556 : 556);
  return (w * str) / 1000;
}

// Flere standardskrifter (jobb 1644, tilbud etter mal): AFM-bredder (1/1000 em) for ASCII 32–126 og de vanligste tegnene over.
// F1 Helvetica, F2 Helvetica-Bold, F4 Times-Roman, F5 Times-Bold, F6 Times-Italic, F7 Helvetica-Oblique. F1–F3 og bredde() over
// er som før (eksisterende PDF-er endres ikke); breddeS() regner med de fulle tabellene. Ukjente tegn: grunnbokstaven
// (é → e), ellers skriftens vanlige bredde.
const ascii = (liste) => Object.fromEntries(liste.trim().split(/\s+/).map((w, i) => [String.fromCharCode(32 + i), Number(w)]));
const ekstra = (tegn, liste) => Object.fromEntries([...tegn].map((c, i) => [c, Number(liste.trim().split(/\s+/)[i])]));
const EKSTRA_TEGN = 'æøåÆØÅ«»–—’‘“”•…·×−°²³±µ€§\u00a0Ω≥≤';
const SKRIFT_B = {
  F1: { ...ascii(`278 278 355 556 556 889 667 191 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 278 278 584 584 584 556
    1015 667 667 722 722 667 611 778 722 278 500 667 556 833 722 778 667 778 722 667 611 722 667 944 667 667 611 278 278 278 469 556
    333 556 556 500 556 556 278 556 556 222 222 500 222 833 556 556 556 556 333 500 278 556 500 722 500 500 500 334 260 334 584`),
  ...ekstra(EKSTRA_TEGN, '889 611 556 1000 778 667 556 556 556 1000 222 222 333 333 350 1000 278 584 584 400 333 333 584 556 556 556 278 768 549 549') },
  F2: { ...ascii(`278 333 474 556 556 889 722 238 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 333 333 584 584 584 611
    975 722 722 722 722 667 611 778 722 278 556 722 611 833 722 778 667 778 722 667 611 722 667 944 667 667 611 333 278 333 584 556
    333 556 611 556 611 556 333 611 611 278 278 556 278 889 611 611 611 611 389 556 333 611 556 778 556 556 500 389 280 389 584`),
  ...ekstra(EKSTRA_TEGN, '889 611 556 1000 778 722 556 556 556 1000 278 278 500 500 350 1000 278 584 584 400 333 333 584 611 556 556 278 768 549 549') },
  F4: { ...ascii(`250 333 408 500 500 833 778 180 333 333 500 564 250 333 250 278 500 500 500 500 500 500 500 500 500 500 278 278 564 564 564 444
    921 722 667 667 722 611 556 722 722 333 389 722 611 889 722 722 556 722 667 556 611 722 722 944 722 722 611 333 278 333 469 500
    333 444 500 444 500 444 333 500 500 278 278 500 278 778 500 500 500 500 333 389 278 500 500 722 500 500 444 480 200 480 541`),
  ...ekstra(EKSTRA_TEGN, '667 500 444 889 722 722 500 500 500 1000 333 333 444 444 350 1000 250 564 564 400 300 300 564 500 500 500 250 768 549 549') },
  F5: { ...ascii(`250 333 555 500 500 1000 833 278 333 333 500 570 250 333 250 278 500 500 500 500 500 500 500 500 500 500 333 333 570 570 570 500
    930 722 667 722 722 667 611 778 778 389 500 778 667 944 722 778 611 778 722 556 667 722 722 1000 722 722 667 333 278 333 581 500
    333 500 556 444 556 444 333 500 556 278 333 556 278 833 556 500 556 556 444 389 333 556 500 722 500 500 444 394 220 394 520`),
  ...ekstra(EKSTRA_TEGN, '722 500 500 1000 778 722 500 500 500 1000 333 333 500 500 350 1000 250 570 570 400 300 300 570 556 500 500 250 768 549 549') },
  F6: { ...ascii(`250 333 420 500 500 833 778 214 333 333 500 675 250 333 250 278 500 500 500 500 500 500 500 500 500 500 333 333 675 675 675 500
    920 611 611 667 722 611 611 722 722 333 444 667 556 833 667 722 611 722 611 500 556 722 611 833 611 556 556 389 278 389 422 500
    333 500 500 444 500 444 278 500 500 278 278 444 278 722 500 500 500 500 389 389 278 500 444 667 444 444 389 400 275 400 541`),
  ...ekstra(EKSTRA_TEGN, '667 500 500 889 722 611 500 500 500 889 333 333 556 556 350 889 250 675 675 400 300 300 675 500 500 500 250 768 549 549') },
};
SKRIFT_B.F7 = SKRIFT_B.F1; // Helvetica-Oblique har samme bredder som Helvetica
const SKRIFT_NAVN = { F4: 'Times-Roman', F5: 'Times-Bold', F6: 'Times-Italic', F7: 'Helvetica-Oblique' };
/** Bredden i punkter av tekst i skriften F1, F2, F4–F7 (fulle AFM-tabeller). */
export function breddeS(tekst, str, skrift = 'F1') {
  const t = SKRIFT_B[skrift] ?? SKRIFT_B.F1;
  const vanlig = skrift === 'F1' || skrift === 'F2' || skrift === 'F7' ? 556 : 500;
  let w = 0;
  for (const c of String(tekst)) w += t[c] ?? t[c.normalize('NFD')[0]] ?? vanlig;
  return (w * str) / 1000;
}

// WinAnsi: Latin-1 som den er, og noen få tegn fra 0x80–0x9F.
const WIN = { '€': 0x80, '…': 0x85, '–': 0x96, '—': 0x97, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '−': 0x2d };
function winAnsi(tekst) {
  let ut = '';
  for (const c of String(tekst)) {
    const k = c.codePointAt(0);
    let b = WIN[c] ?? (k < 256 && !(k < 32) && !(k >= 127 && k < 160) ? k : 63);
    if (c === '\t' || c === '\n') b = 32;
    const ch = String.fromCharCode(b);
    ut += ch === '(' || ch === ')' || ch === '\\' ? `\\${ch}` : ch;
  }
  return ut;
}

// Tegn som Helvetica/WinAnsi ikke har: Symbol-skriften (en av PDF-ens 14 standardskrifter, i alle lesere) med sin egen kode.
const SYMBOL = { 'Ω': 0x57, '≥': 0xb3, '≤': 0xa3 };
/** Tekst som biter [skrift, PDF-tekst]: vanlig skrift, med Symbol (F3) for Ω ≥ ≤. */
function tekstBiter(tekst, f1) {
  const ut = [];
  let rest = String(tekst);
  while (rest) {
    const m = /[Ω≥≤]+/.exec(rest);
    const for_ = m ? rest.slice(0, m.index) : rest;
    if (for_) ut.push([f1, winAnsi(for_)]);
    if (!m) break;
    ut.push(['F3', [...m[0]].map((c) => `\\${SYMBOL[c].toString(8)}`).join('')]);
    rest = rest.slice(m.index + m[0].length);
  }
  return ut.length ? ut : [[f1, '']];
}

/** Bryter tekst i linjer som får plass i `maks` punkter. */
export function bryt(tekst, str, maks, fet = false) {
  const ut = [];
  for (const avsnitt of String(tekst ?? '').split('\n')) {
    let linje = '';
    for (const ord of avsnitt.split(/\s+/).filter(Boolean)) {
      const prov = linje ? `${linje} ${ord}` : ord;
      if (bredde(prov, str, fet) <= maks || !linje) linje = prov; else { ut.push(linje); linje = ord; }
    }
    ut.push(linje);
  }
  return ut;
}

const tall = (n) => (Math.round(n * 100) / 100).toString();

/** Enkel side-bygger. y måles ovenfra (som på skjermen). */
export class Pdf {
  constructor() { this.sider = []; this.bilder = []; this.lenker = []; this.skrifter = new Set(); this.ny(); }
  ny() { this.ops = []; this.sider.push(this.ops); this.lenker.push([]); return this; }
  /** Klikkbar lenke (https) over området x, y (øvre venstre hjørne), w × h på gjeldende side. */
  lenke(x, y, w, h, url) {
    if (/^https:\/\/[!-~]{1,400}$/.test(url)) this.lenker[this.sider.indexOf(this.ops)]?.push([x, A4[1] - y - h, x + w, A4[1] - y, url]);
    return this;
  }
  /** JPEG-bilde (logoen). jpg = { data: Uint8Array (JPEG), bredde, hoyde } i piksler; tegnes w × h pt med øvre venstre hjørne i x, y. */
  bilde(x, y, w, h, jpg) {
    let i = this.bilder.indexOf(jpg);
    if (i < 0) { this.bilder.push(jpg); i = this.bilder.length - 1; }
    this.ops.push(`q ${tall(w)} 0 0 ${tall(h)} ${tall(x)} ${tall(A4[1] - y - h)} cm /Im${i + 1} Do Q`);
    return this;
  }
  /** skrift = 'F1' | 'F2' | 'F4'–'F7' (se SKRIFT_NAVN) i stedet for fet; uten skrift er alt som før. */
  tekst(x, y, s, { str = 10, fet = false, hoyre = false, farge = null, skrift = null } = {}) {
    const xx = hoyre ? x - (skrift ? breddeS(s, str, skrift) : bredde(s, str, fet)) : x;
    if (SKRIFT_NAVN[skrift]) this.skrifter.add(skrift);
    const biter = tekstBiter(s, skrift ?? (fet ? 'F2' : 'F1'));
    const f = farge ? `${farge.map(tall).join(' ')} rg ` : '';
    this.ops.push(`BT ${f}${biter.map(([fo, t], i) => `${i ? '' : `/${fo} ${tall(str)} Tf ${tall(xx)} ${tall(A4[1] - y)} Td `}${i ? `/${fo} ${tall(str)} Tf ` : ''}(${t}) Tj`).join(' ')} ET${farge ? ' 0 0 0 rg' : ''}`);
    return this;
  }
  strek(x1, y1, x2, y2, { tykk = 0.6, farge = [0.8, 0.8, 0.8] } = {}) {
    this.ops.push(`${farge.map(tall).join(' ')} RG ${tall(tykk)} w ${tall(x1)} ${tall(A4[1] - y1)} m ${tall(x2)} ${tall(A4[1] - y2)} l S`);
    return this;
  }
  felt(x, y, w, h, farge) {
    this.ops.push(`${farge.map(tall).join(' ')} rg ${tall(x)} ${tall(A4[1] - y - h)} ${tall(w)} ${tall(h)} re f 0 0 0 rg`);
    return this;
  }
  /** PDF-fila som tekst der hvert tegn er én byte (0–255). */
  tilTekst() {
    const obj = [];
    const nr = (i) => i + 1;
    // 1 katalog, 2 sider, 3 F1, 4 F2, så bildene, så side + innhold per side.
    obj.push('<< /Type /Catalog /Pages 2 0 R >>');
    // Skriftene F4–F7 kommer bare med når de er brukt (etter bildene), så PDF-er uten dem er byte for byte som før.
    const ekstraSkrifter = Object.keys(SKRIFT_NAVN).filter((k) => this.skrifter.has(k));
    const forste = 6 + this.bilder.length + ekstraSkrifter.length;
    const sideNr = this.sider.map((_, i) => forste + i * 2);
    obj.push(`<< /Type /Pages /Kids [${sideNr.map((n) => `${n} 0 R`).join(' ')}] /Count ${this.sider.length} >>`);
    obj.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
    obj.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
    obj.push('<< /Type /Font /Subtype /Type1 /BaseFont /Symbol >>');
    for (const b of this.bilder) {
      let bin = '';
      for (let i = 0; i < b.data.length; i++) bin += String.fromCharCode(b.data[i]);
      obj.push(`<< /Type /XObject /Subtype /Image /Width ${b.bredde} /Height ${b.hoyde} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${bin.length} >>\nstream\n${bin}\nendstream`);
    }
    for (const k of ekstraSkrifter) obj.push(`<< /Type /Font /Subtype /Type1 /BaseFont /${SKRIFT_NAVN[k]} /Encoding /WinAnsiEncoding >>`);
    const ekstraRef = ekstraSkrifter.map((k, i) => ` /${k} ${6 + this.bilder.length + i} 0 R`).join('');
    const xobj = this.bilder.length ? ` /XObject << ${this.bilder.map((_, i) => `/Im${i + 1} ${6 + i} 0 R`).join(' ')} >>` : '';
    this.sider.forEach((ops, si) => {
      const innhold = ops.join('\n');
      const lenker = this.lenker[si] ?? [];
      const annots = lenker.length ? ` /Annots [${lenker.map(([x1, y1, x2, y2, url]) => `<< /Type /Annot /Subtype /Link /Rect [${[x1, y1, x2, y2].map(tall).join(' ')}] /Border [0 0 0] /A << /S /URI /URI (${winAnsi(url)}) >> >>`).join(' ')}]` : '';
      obj.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4[0]} ${A4[1]}] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R${ekstraRef} >>${xobj} >> /Contents ${obj.length + 2} 0 R${annots} >>`);
      obj.push(`<< /Length ${innhold.length} >>\nstream\n${innhold}\nendstream`);
    });
    let ut = '%PDF-1.4\n%âãÏÓ\n';
    const pos = [];
    obj.forEach((o, i) => { pos.push(ut.length); ut += `${nr(i)} 0 obj\n${o}\nendobj\n`; });
    const xref = ut.length;
    ut += `xref\n0 ${obj.length + 1}\n0000000000 65535 f \n${pos.map((p) => `${String(p).padStart(10, '0')} 00000 n \n`).join('')}`;
    ut += `trailer\n<< /Size ${obj.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
    return ut;
  }
  bytes() {
    const t = this.tilTekst();
    const b = new Uint8Array(t.length);
    for (let i = 0; i < t.length; i++) b[i] = t.charCodeAt(i) & 0xff;
    return b;
  }
}

/** «#RRGGBB» → [r, g, b] (0–1). Ugyldig gir reserven. */
export function rgb(hex, reserve = [0.2, 0.2, 0.2]) {
  return typeof hex === 'string' && /^#[0-9a-f]{6}$/i.test(hex.trim()) ? [1, 3, 5].map((i) => parseInt(hex.trim().slice(i, i + 2), 16) / 255) : reserve;
}

/**
 * Bunnteksten på hver side (jobb 1408): firmanavnet og kontaktinfoen (telefon, e-post, org.nr., adresse) i én eller to grå
 * linjer under BUNN. Tom kontaktinfo = ingen bunntekst.
 */
export function bunntekst(pdf, V, H, navn, kontakt) {
  const linjer = kontaktLinjer(kontakt);
  if (!linjer.length) return;
  // Hele felt per linje (et felt deles bare når det alene er for langt), «·» mellom feltene. Høyst 3 linjer, så bunnteksten
  // aldri går inn i innholdet over BUNN; vanlig kontaktinfo bruker 1–2. Blir det mer, slutter siste linje med «…».
  const MAKS = H - V;
  const kutt = (t) => { let x = t; while (x && bredde(`${x}…`, 9) > MAKS) x = x.slice(0, -1); return `${x}…`; };
  const deler = (t) => bryt(t, 9, MAKS).flatMap((l) => {
    const ut = []; let rest = l;
    while (bredde(rest, 9) > MAKS) { let n = rest.length; while (n > 1 && bredde(rest.slice(0, n), 9) > MAKS) n--; ut.push(rest.slice(0, n)); rest = rest.slice(n); }
    return [...ut, rest];
  });
  let rader = [];
  for (const felt of [navn, ...linjer].filter(Boolean)) {
    const prov = rader.length ? `${rader[rader.length - 1]}  ·  ${felt}` : felt;
    if (rader.length && bredde(prov, 9) <= MAKS) rader[rader.length - 1] = prov;
    else rader.push(...deler(felt));
  }
  if (rader.length > 3) rader = [...rader.slice(0, 2), kutt(rader[2])];
  const topp = A4[1] - 30 - rader.length * 11;
  const gjeldende = pdf.ops;
  for (const ops of pdf.sider) {
    pdf.ops = ops;
    pdf.strek(V, topp - 10, H, topp - 10);
    rader.forEach((r, i) => pdf.tekst(V, topp + i * 11, r, { str: 9, farge: [0.25, 0.25, 0.25] }));
  }
  pdf.ops = gjeldende;
}

/** Toppen på hver side: stripe i firmafargen, logo (eller firmanavnet) til venstre, tittel til høyre. */
function sidetopp(pdf, V, H, { farge, logo, navn, tittel }) {
  pdf.felt(0, 0, A4[0], 8, farge);
  if (logo?.data && logo.bredde > 0 && logo.hoyde > 0) {
    const h = 34; const w = Math.min(190, (h * logo.bredde) / logo.hoyde);
    pdf.bilde(V, 22, w, (w * logo.hoyde) / logo.bredde, logo);
    // Firmanavnet under logoen: logoen er installasjonens merke, firmaet kan hete noe annet.
    if (navn) pdf.tekst(V, 74, navn, { str: 10, fet: true });
  } else pdf.tekst(V, 52, navn, { str: 18, fet: true });
  pdf.tekst(H, 52, tittel, { str: 14, fet: true, hoyre: true });
}

/**
 * Tilbudet som PDF. utseende = { hoved: '#rrggbb' (stripa øverst), logo: { data, bredde, hoyde } (JPEG) } fra firmatemaet. t = { firma_navn, nummer, dato (iso), gyldig_til, kunde_navn, kunde_adresse, kunde_postnr, kunde_poststed,
 * kunde_telefon, kunde_epost, linjer [{ navn, beskrivelse, antall, pris_ore }], sum_ore, notat, vilkar, lenke, status, akseptert_tid,
 * trukket_tid, firma_kontakt }. Godtatt = «Godtatt <dato>» i stedet for lenken; trukket = ingen lenke.
 */
export function tilbudPdf(t, utseende = {}) {
  const pdf = new Pdf();
  const V = 56; const H = A4[0] - 56; const BUNN = A4[1] - 70;
  const farge = rgb(utseende.hoved);
  const gra = [0.4, 0.4, 0.4];
  let y = 0;
  const topp = (forste) => {
    sidetopp(pdf, V, H, { farge, logo: utseende.logo, navn: t.firma_navn || 'Tilbud', tittel: `Tilbud nr. ${t.nummer ?? ''}` });
    y = 72;
    if (!forste) return;
    pdf.tekst(H, 70, `Dato: ${datoNorsk(t.dato)}`, { str: 10, hoyre: true, farge: gra });
    pdf.tekst(H, 84, `Gyldig til: ${datoNorsk(t.gyldig_til)}`, { str: 10, hoyre: true, farge: gra });
    // Trukket (jobb 1500): tilbudet er ikke lenger gyldig, og PDF-en skal si det øverst.
    if (t.status === 'trukket') {
      const dato = t.trukket_tid ? ` ${datoNorsk(new Date(t.trukket_tid).toLocaleDateString('sv-SE', { timeZone: 'Europe/Oslo' }))}` : '';
      pdf.tekst(H, 102, `TRUKKET${dato}`, { str: 12, fet: true, hoyre: true, farge: [0.72, 0.11, 0.11] });
    }
    y = 112;
    pdf.tekst(V, y, 'Til', { str: 9, farge: gra }); y += 15;
    pdf.tekst(V, y, t.kunde_navn ?? '', { str: 12, fet: true }); y += 15;
    for (const l of [t.kunde_adresse, [t.kunde_postnr, t.kunde_poststed].filter(Boolean).join(' '), t.kunde_telefon, t.kunde_epost].filter(Boolean)) {
      pdf.tekst(V, y, l, { str: 10 }); y += 13;
    }
    y += 22;
  };
  const kolonner = () => {
    pdf.felt(V - 6, y - 12, H - V + 12, 18, [0.96, 0.95, 0.92]);
    pdf.tekst(V, y, 'Beskrivelse', { str: 9, fet: true });
    pdf.tekst(H - 190, y, 'Antall', { str: 9, fet: true, hoyre: true });
    pdf.tekst(H - 100, y, 'Pris', { str: 9, fet: true, hoyre: true });
    pdf.tekst(H, y, 'Sum', { str: 9, fet: true, hoyre: true });
    y += 22;
  };
  topp(true);
  kolonner();
  for (const l of t.linjer ?? []) {
    const beskr = l.beskrivelse ? bryt(l.beskrivelse, 9, H - V - 230) : [];
    const navn = bryt(l.navn, 10.5, H - V - 230, l.slag === 'pakke');
    if (y + 16 + (navn.length - 1) * 13 + beskr.length * 12 > BUNN) { pdf.ny(); topp(false); kolonner(); }
    navn.slice(1).forEach((n, i) => pdf.tekst(V, y + (i + 1) * 13, n, { str: 10.5, fet: l.slag === 'pakke' }));
    pdf.tekst(V, y, navn[0], { str: 10.5, fet: l.slag === 'pakke' });
    pdf.tekst(H - 190, y, String(l.antall), { str: 10.5, hoyre: true });
    pdf.tekst(H - 100, y, kr(l.pris_ore), { str: 10.5, hoyre: true });
    pdf.tekst(H, y, kr(l.antall * l.pris_ore), { str: 10.5, hoyre: true });
    y += 13 * navn.length;
    for (const b of beskr) { pdf.tekst(V, y, b, { str: 9, farge: gra }); y += 12; }
    pdf.strek(V - 6, y - 4, H + 6, y - 4);
    y += 10;
  }
  if (y + 60 > BUNN) { pdf.ny(); topp(false); }
  y += 6;
  pdf.tekst(H - 120, y, 'Sum inkl. mva', { str: 12, fet: true, hoyre: true });
  pdf.tekst(H, y, kr(t.sum_ore ?? 0), { str: 12, fet: true, hoyre: true });
  y += 16;
  pdf.tekst(H - 120, y, 'herav mva 25 %', { str: 9, hoyre: true, farge: gra });
  pdf.tekst(H, y, kr(mvaAv(t.sum_ore ?? 0)), { str: 9, hoyre: true, farge: gra });
  y += 34;
  if (t.notat) {
    for (const l of bryt(t.notat, 10, H - V)) {
      if (y > BUNN) { pdf.ny(); topp(false); }
      pdf.tekst(V, y, l, { str: 10 }); y += 14;
    }
    y += 12;
  }
  if (t.vilkar) {
    if (y + 40 > BUNN) { pdf.ny(); topp(false); }
    pdf.tekst(V, y, 'Vilkår', { str: 10.5, fet: true }); y += 15;
    for (const l of bryt(t.vilkar, 9, H - V)) {
      if (y > BUNN) { pdf.ny(); topp(false); }
      pdf.tekst(V, y, l, { str: 9 }); y += 12;
    }
    y += 12;
  }
  if (t.status === 'akseptert' && t.akseptert_tid) {
    // Godtatt (jobb 1408): ingen «Godta her»-lenke, men når det ble godtatt.
    if (y + 30 > BUNN) { pdf.ny(); topp(false); }
    pdf.tekst(V, y, `Godtatt ${datoNorsk(new Date(t.akseptert_tid).toLocaleDateString('sv-SE', { timeZone: 'Europe/Oslo' }))}`, { str: 11, fet: true, farge: [0.17, 0.48, 0.04] }); y += 16;
  } else if (t.lenke && t.status !== 'trukket') {
    if (y + 30 > BUNN) { pdf.ny(); topp(false); }
    pdf.tekst(V, y, 'Godta tilbudet her:', { str: 10, fet: true }); y += 14;
    for (const l of bryt(t.lenke.replace(/(.{60})/g, '$1 '), 8.5, H - V)) { pdf.tekst(V, y, l.replace(/ /g, ''), { str: 8.5, farge: gra }); y += 11; }
  }
  bunntekst(pdf, V, H, t.firma_navn, t.firma_kontakt);
  return pdf.bytes();
}

/**
 * Sluttkontrollen (eller befaringssjekklisten) som PDF til kunden. d = { firma_navn, tittel, kunde_navn, kunde_adresse,
 * kunde_postnr, kunde_poststed, dato (avtalens dag, iso), utfylt (iso), montor, punkter [{ tekst, ok }],
 * felt [{ navn, verdi, enhet }], notat, hoppet_over, begrunnelse, firma_kontakt, bilder [{ data (JPEG), bredde, hoyde, tekst }] }.
 * Lages av sjekklogikk.pdfData.
 */
export function sjekklistePdf(d, utseende = {}) {
  const pdf = new Pdf();
  const V = 56; const H = A4[0] - 56; const BUNN = A4[1] - 70;
  const farge = rgb(utseende.hoved);
  const gra = [0.4, 0.4, 0.4];
  const gronn = [0.17, 0.48, 0.04];
  const rod = [0.82, 0.26, 0.26];
  let y = 0;
  const topp = (forste) => {
    sidetopp(pdf, V, H, { farge, logo: utseende.logo, navn: d.firma_navn || '', tittel: d.tittel || 'Sluttkontroll' });
    y = 80;
    if (!forste) return;
    pdf.tekst(H, 70, `Dato: ${datoNorsk(d.dato)}`, { str: 10, hoyre: true, farge: gra });
    y = 104;
    pdf.tekst(V, y, 'Kunde', { str: 9, farge: gra }); y += 15;
    pdf.tekst(V, y, d.kunde_navn ?? '', { str: 12, fet: true }); y += 15;
    for (const l of [d.kunde_adresse, [d.kunde_postnr, d.kunde_poststed].filter(Boolean).join(' ')].filter(Boolean)) { pdf.tekst(V, y, l, { str: 10 }); y += 13; }
    y += 8;
    pdf.tekst(V, y, `${utforerNavn()}: ${d.montor || '–'}`, { str: 10 }); y += 13;
    if (d.utfylt) { pdf.tekst(V, y, `${d.hoppet_over ? 'Avsluttet med begrunnelse' : 'Utfylt'}: ${datoNorsk(d.utfylt)}`, { str: 10 }); y += 13; }
    y += 18;
  };
  const plass = (h) => { if (y + h > BUNN) { pdf.ny(); topp(false); } };
  topp(true);
  if (d.hoppet_over) {
    plass(40);
    const delvis = (d.punkter ?? []).some((p) => p.ok);
    pdf.tekst(V, y, delvis ? 'Ikke alle punktene er krysset av. Begrunnelse:' : 'Kontrollen ble hoppet over. Begrunnelse:', { str: 11, fet: true, farge: rod }); y += 16;
    for (const l of bryt(d.begrunnelse, 10.5, H - V)) { plass(14); pdf.tekst(V, y, l, { str: 10.5 }); y += 14; }
    y += 14;
  }
  if (d.punkter?.length) {
    plass(30);
    pdf.tekst(V, y, 'Kontrollpunkter', { str: 12, fet: true }); y += 20;
    for (const p of d.punkter) {
      const linjer = bryt(p.tekst, 10.5, H - V - 90);
      plass(linjer.length * 14 + 8);
      // Avkrysningsboks: tegnet med streker (Helvetica har ikke ☑).
      pdf.strek(V, y - 9, V + 11, y - 9, { farge: [0, 0, 0] }); pdf.strek(V, y + 2, V + 11, y + 2, { farge: [0, 0, 0] });
      pdf.strek(V, y - 9, V, y + 2, { farge: [0, 0, 0] }); pdf.strek(V + 11, y - 9, V + 11, y + 2, { farge: [0, 0, 0] });
      if (p.ok) { pdf.strek(V + 2, y - 3.5, V + 4.5, y, { tykk: 1.6, farge: gronn }); pdf.strek(V + 4.5, y, V + 9.5, y - 7, { tykk: 1.6, farge: gronn }); }
      linjer.forEach((l, i) => pdf.tekst(V + 20, y + i * 14, l, { str: 10.5 }));
      pdf.tekst(H, y, p.ok ? 'OK' : 'Ikke krysset av', { str: 9.5, hoyre: true, fet: p.ok, farge: p.ok ? gronn : gra });
      y += linjer.length * 14 + 6;
    }
    y += 12;
  }
  const felt = (d.felt ?? []).filter((f) => f.verdi);
  if (felt.length) {
    plass(30);
    pdf.tekst(V, y, 'Målinger og opplysninger', { str: 12, fet: true }); y += 20;
    for (const f of felt) {
      plass(16);
      pdf.tekst(V, y, f.navn, { str: 10.5, farge: gra });
      pdf.tekst(V + 190, y, `${f.verdi}${f.enhet ? ` ${f.enhet}` : ''}`, { str: 10.5, fet: true });
      pdf.strek(V - 6, y + 5, H + 6, y + 5);
      y += 18;
    }
    y += 12;
  }
  if (d.notat) {
    plass(30);
    pdf.tekst(V, y, 'Merknad', { str: 12, fet: true }); y += 18;
    for (const l of bryt(d.notat, 10.5, H - V)) { plass(14); pdf.tekst(V, y, l, { str: 10.5 }); y += 14; }
    y += 14;
  }
  // Bildene (jobb 1408): inntil 6 (dokumentasjonslenken, jobb 2022: d.maks_bilder = 12), tre i bredden, hver i en rute på ca. 150 × 112 pt.
  const bilder = (d.bilder ?? []).filter((b) => b?.data?.length && b.bredde > 0 && b.hoyde > 0).slice(0, d.maks_bilder ?? 6);
  if (bilder.length) {
    const GAP = 12; const W = (H - V - 2 * GAP) / 3; const HH = W * 0.75;
    plass(34 + HH + 22); // overskriften står aldri alene nederst
    pdf.tekst(V, y, 'Bilder', { str: 12, fet: true }); y += 12;
    for (let i = 0; i < bilder.length; i += 3) {
      plass(HH + 22);
      bilder.slice(i, i + 3).forEach((b, j) => {
        const s = Math.min(W / b.bredde, HH / b.hoyde);
        const w = b.bredde * s; const h = b.hoyde * s;
        const x = V + j * (W + GAP);
        pdf.bilde(x + (W - w) / 2, y + (HH - h) / 2, w, h, b);
        if (b.tekst) pdf.tekst(x, y + HH + 11, bryt(b.tekst, 8.5, W)[0], { str: 8.5, farge: gra });
      });
      y += HH + 22;
    }
  }
  bunntekst(pdf, V, H, d.firma_navn, d.firma_kontakt);
  return pdf.bytes();
}

/**
 * Kundekortet som PDF (jobb 1285): kontaktopplysninger, kundens faste notat og notatene (nyeste øverst, med hvem og når).
 * d = notatlogikk.kundekortData(...).
 */
export function kundekortPdf(d, utseende = {}) {
  const pdf = new Pdf();
  const V = 56; const H = A4[0] - 56; const BUNN = A4[1] - 70;
  const farge = rgb(utseende.hoved);
  const gra = [0.4, 0.4, 0.4];
  let y = 0;
  const topp = (forste) => {
    sidetopp(pdf, V, H, { farge, logo: utseende.logo, navn: d.firma_navn || '', tittel: 'Kundekort' });
    y = 80;
    if (!forste) return;
    pdf.tekst(H, 70, `Dato: ${datoNorsk(d.dato)}`, { str: 10, hoyre: true, farge: gra });
    y = 104;
    pdf.tekst(V, y, d.kunde_navn ?? '', { str: 15, fet: true }); y += 20;
    const adr = [d.kunde_adresse, [d.kunde_postnr, d.kunde_poststed].filter(Boolean).join(' ')].filter(Boolean);
    for (const l of [...adr, d.kunde_telefon && `Telefon: ${d.kunde_telefon}`, d.kunde_epost && `E-post: ${d.kunde_epost}`].filter(Boolean)) { pdf.tekst(V, y, l, { str: 10.5 }); y += 14; }
    y += 14;
  };
  const plass = (h) => { if (y + h > BUNN) { pdf.ny(); topp(false); } };
  topp(true);
  if (d.kunde_notat) {
    plass(30);
    pdf.tekst(V, y, 'Notat på kunden', { str: 12, fet: true }); y += 18;
    for (const l of bryt(d.kunde_notat, 10.5, H - V)) { plass(14); pdf.tekst(V, y, l, { str: 10.5 }); y += 14; }
    y += 14;
  }
  plass(30);
  pdf.tekst(V, y, `Notater (${d.notater?.length ?? 0})`, { str: 12, fet: true }); y += 20;
  if (!d.notater?.length) { pdf.tekst(V, y, 'Ingen notater.', { str: 10.5, farge: gra }); y += 14; }
  for (const n of d.notater ?? []) {
    const linjer = bryt(n.tekst, 10.5, H - V);
    plass(18 + Math.min(linjer.length, 3) * 14);
    pdf.tekst(V, y, [n.tid, n.navn].filter(Boolean).join(' – '), { str: 9.5, fet: true, farge: gra }); y += 15;
    for (const l of linjer) { plass(14); pdf.tekst(V, y, l, { str: 10.5 }); y += 14; }
    y += 6; pdf.strek(V - 6, y, H + 6, y); y += 14;
  }
  return pdf.bytes();
}
