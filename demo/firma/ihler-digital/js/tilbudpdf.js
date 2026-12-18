// Tilbudet etter firmaets mal (jobb 1644) som PDF: samme blokker, rekkefølge, tekster, bilder og farger som skjermversjonen
// (tilbuddok.js og stil/94-tilbudmal.css), tegnet med PDF-motoren i pdf.js (ingen bibliotek). Ren funksjon – testet i
// test/tilbudpdf.test.mjs. Bildene lastes på forhånd i nettleseren med lastPdfBilder() (JPEG med hvit bakgrunn) og sendes inn
// som en Map; et bilde som mangler hoppes over uten hull.
//
// Skala: skjermen er 640 px bredt med 40 px marg. Avstander og bredder er 0,8 pt per px (dokumentet blir 512 pt på A4-sida),
// skrift og linjehøyde 0,68 pt per px (16 px brødtekst ≈ 10,9 pt). Overskrifter (Georgia på skjermen) er Times-Bold, prisen
// og hilsenen Times-Roman, undertittelen Times-Italic, «gyldig til» Helvetica-Oblique.
import { Pdf, breddeS, rgb, bunntekst } from './pdf.js';
import { biter, fyllInn, plassVerdier, krTekst, belop, prisTabell, oppsummeringRader, synlige, brevHarTekst, BILDE_RE, LENKE_RE } from './tilbudmal.js';
import { datoNorsk } from './tilbudlogikk.js';

const A4 = [595.28, 841.89];
const P = 0.8; // px → pt for avstander og bredder
const FS = 0.68; // px → pt for skrift og linjehøyde
const px = (n) => n * P;
const DOK = 640 * P; // dokumentets bredde
const V0 = (A4[0] - DOK) / 2; // dokumentets venstre kant
const V = V0 + px(40); const B = DOK - px(80); const H = V + B; // innholdets kolonne (40 px marg som på skjermen)
const TOPP = 56; // første linje på side 2, 3 …
const BUNN = A4[1] - 84; // innholdet slutter her (bunnteksten og sidetallet står under)

// Standardfargene fra 94-tilbudmal.css (malens utseende går foran).
const STD = { mork: '#22242a', tekst: '#3a3d44', dempet: '#5c6068', etikett: '#6b5300', linje: '#e4e6ea', flate: '#f7f8f9', svak: '#8e939b' };
const GUL_MERKING = [0xfd / 255, 0xe9 / 255, 0x9b / 255]; // .td mark
const GRONN = [0.17, 0.48, 0.04];
const ROD = [0.72, 0.11, 0.11];

// Tegn som ikke finnes i WinAnsi får en rimelig erstatning (✓ tegnes som strek-hake, se tegnLinje).
const ERSTATT = {
  '„': '"', '‚': ',', '→': '->', '←': '<-', '⇒': '=>', '✗': 'x', '✘': 'x', '★': '*', '☆': '*', '‐': '-', '‑': '-', '‒': '-', '―': '—',
  ' ': ' ', ' ': ' ', ' ': ' ', ' ': ' ', '​': '', '­': '', '™': '(TM)', '′': "'", '″': '"', '≈': '~', '‹': '<', '›': '>',
  '☐': '[ ]', '☑': '[x]', '☒': '[x]', '✅': '', '️': '',
};
const HAKE_RE = /[✓✔]/;
const iWinAnsi = (c) => {
  const k = c.codePointAt(0);
  return (k >= 32 && k < 127) || (k >= 160 && k < 256) || '€…–—‘’“”•−Ω≥≤'.includes(c);
};
/** Tekst → tegn PDF-en kan vise: WinAnsi som den er, ✓ står (strek-hake), kjente tegn byttes, aksenter tas bort, resten faller bort. */
export function pdfTegn(tekst) {
  let ut = '';
  for (const c of String(tekst ?? '').normalize('NFC')) {
    if (iWinAnsi(c) || HAKE_RE.test(c)) ut += c;
    else if (Object.hasOwn(ERSTATT, c)) ut += ERSTATT[c];
    else if (c === '\t' || c === '\r') ut += ' ';
    else {
      const grunn = c.normalize('NFKD').replace(/[̀-ͯ]/g, '');
      if (grunn && grunn !== c && [...grunn].every(iWinAnsi)) ut += grunn;
    }
  }
  return ut;
}

/** Alle bildene i et innhold med visningsbredden (px) – til lastPdfBilder. Map(sti → bredde). */
export function bildeBredder(inn) {
  const ut = new Map();
  const gaa = (x, std) => {
    if (Array.isArray(x)) { for (const y of x) gaa(y, std); return; }
    if (!x || typeof x !== 'object') return;
    if (typeof x.bilde === 'string' && BILDE_RE.test(x.bilde)) {
      const b = Number.isInteger(x.bredde) && x.bredde > 0 ? Math.min(x.bredde, 640) : std;
      ut.set(x.bilde, Math.max(ut.get(x.bilde) ?? 0, b));
    }
    for (const [k, v] of Object.entries(x)) if (k !== 'bilde') gaa(v, k === 'merker' || k === 'logoer' ? 120 : 560);
  };
  gaa(inn?.blokker ?? [], 560);
  return ut;
}

/**
 * Bildene til PDF-en, i nettleseren: hver sti lastes med new Image() (CSP-en tillater img-src 'self', ikke fetch), tegnes på et
 * canvas med hvit bakgrunn (PNG med gjennomsiktighet blir hvit, ikke svart) i opptil 2 × visningsbredden (høyst 1200 px) og gjøres
 * om til JPEG. stier = liste med stier, eller Map(sti → visningsbredde i px) fra bildeBredder(). Bilder som feiler hoppes over.
 * Ingenting lagres – bildene finnes bare i Map-en som kommer tilbake. Map(sti → { data: Uint8Array, bredde, hoyde }).
 */
export async function lastPdfBilder(stier) {
  const liste = stier instanceof Map ? [...stier] : [...new Set(stier ?? [])].map((s) => [s, 560]);
  const ut = new Map();
  await Promise.all(liste.map(async ([sti, vis]) => {
    if (typeof sti !== 'string' || !BILDE_RE.test(sti)) return;
    try {
      const img = new Image();
      img.decoding = 'async';
      img.src = sti;
      await img.decode();
      if (!img.naturalWidth || !img.naturalHeight) return;
      const bredde = Math.max(1, Math.round(Math.min(img.naturalWidth, 1200, 2 * (Number(vis) || 560))));
      const hoyde = Math.max(1, Math.round((bredde * img.naturalHeight) / img.naturalWidth));
      const c = document.createElement('canvas');
      c.width = bredde; c.height = hoyde;
      const g = c.getContext('2d');
      g.fillStyle = '#ffffff'; g.fillRect(0, 0, bredde, hoyde);
      g.drawImage(img, 0, 0, bredde, hoyde);
      const b64 = c.toDataURL('image/jpeg', 0.85).split(',')[1] ?? '';
      const bin = atob(b64);
      const data = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) data[i] = bin.charCodeAt(i);
      if (data.length > 4 && data[0] === 0xff && data[1] === 0xd8) ut.set(sti, { data, bredde, hoyde });
    } catch { /* bildet kunne ikke lastes: PDF-en står uten det */ }
  }));
  return ut;
}

/**
 * Tilbudet etter malen som PDF (Uint8Array). d = arkData(tilbud) med innhold og selger_navn (samme som tilbudDokument får).
 * bilder = Map(bildesti → { data (JPEG), bredde, hoyde }) fra lastPdfBilder; mangler et bilde, hoppes det over.
 * utseende = pdfUtseende() fra tema.js ({ hoved, logo }) – bare reserve: malens innhold.utseende går foran.
 */
export function tilbudMalPdf(d, bilder = new Map(), utseende = {}) {
  const inn = d.innhold ?? { blokker: [] };
  const u = inn.utseende ?? {};
  const linjerT = d.linjer ?? [];
  const v = plassVerdier(d);
  const f = (t) => fyllInn(t, v, linjerT);
  const har = (s) => typeof s === 'string' && f(s).trim() !== '';

  const aksent = rgb(u.aksent, rgb(utseende.hoved, [0.56, 0.58, 0.61]));
  const C = {
    aksent,
    aksent_lys: u.aksent_lys ? rgb(u.aksent_lys) : aksent.map((x) => 1 - 0.12 * (1 - x)),
    ...Object.fromEntries(Object.entries(STD).map(([k, x]) => [k, rgb(u[k], rgb(x))])),
  };

  const pdf = new Pdf();
  let y = TOPP; let cx = V; let cw = B;
  let rest = 0; // margin-bottom som venter (marger slås sammen som i CSS: den største gjelder)
  let torr = false; // måling: ingenting tegnes, ingen sideskift
  let last = false; // inni en udelelig del: ingen sideskift
  let innholdPaSide = false;
  const apne = []; // åpne flater/rammer (deles over sideskift)

  // ------------------------------------------------------------ tegning (ingenting i tørr modus)
  const T = (x, yy, s, str, skrift, farge) => { if (!torr && s) { pdf.tekst(x, yy, s, { str, skrift, farge }); innholdPaSide = true; } };
  const F = (x, yy, w, h, farge) => { if (!torr && w > 0 && h > 0) pdf.felt(x, yy, w, h, farge); };
  const S = (x1, y1, x2, y2, tykk, farge) => { if (!torr) pdf.strek(x1, y1, x2, y2, { tykk, farge }); };
  const I = (x, yy, w, h, jpg) => { if (!torr) { pdf.bilde(x, yy, w, h, jpg); innholdPaSide = true; } };

  // ------------------------------------------------------------ flater og rammer bak innholdet
  // En flate får en plass i sidens tegneliste når den åpnes, og fylles ut når den lukkes (da vet vi høyden), så den ligger bak
  // teksten. Ved sideskift lukkes den nederst og åpnes igjen øverst på neste side.
  const startDel = (a, topp) => { a.ops = pdf.ops; a.idx = pdf.ops.push('') - 1; a.y0 = topp; };
  const lukkDel = (a, bunnY, siste) => {
    const bunn = Math.min(bunnY, BUNN + 10); // aldri ned i bunnteksten
    const h = bunn - a.y0;
    if (h <= 0) return;
    const ops = pdf.ops; const tmp = []; pdf.ops = tmp;
    if (a.fyll) pdf.felt(a.x, a.y0, a.w, h, a.fyll);
    if (a.venstre) pdf.felt(a.x, a.y0, a.venstre[0], h, a.venstre[1]);
    if (a.topp && a.forste) pdf.felt(a.x, a.y0, a.w, a.topp[0], a.topp[1]);
    if (a.ramme) {
      const [t, fa] = a.ramme; const o = t / 2;
      pdf.strek(a.x + o, a.y0, a.x + o, bunn, { tykk: t, farge: fa });
      pdf.strek(a.x + a.w - o, a.y0, a.x + a.w - o, bunn, { tykk: t, farge: fa });
      if (a.forste) pdf.strek(a.x, a.y0 + o, a.x + a.w, a.y0 + o, { tykk: t, farge: fa });
      if (siste) pdf.strek(a.x, bunn - o, a.x + a.w, bunn - o, { tykk: t, farge: fa });
    }
    pdf.ops = ops;
    a.ops[a.idx] = tmp.join('\n');
    a.forste = false;
  };
  const apne_ = (spes) => {
    const a = { ...spes, forste: true };
    if (torr) return a;
    startDel(a, y);
    apne.push(a);
    return a;
  };
  const lukk = (a) => {
    if (torr) return;
    lukkDel(a, y, true);
    apne.splice(apne.indexOf(a), 1);
  };

  // ------------------------------------------------------------ sider
  const nySide = () => {
    for (let i = apne.length - 1; i >= 0; i--) lukkDel(apne[i], Math.min(y + 8, BUNN + 8), false);
    pdf.ny();
    y = TOPP; rest = 0; innholdPaSide = false;
    for (const a of apne) startDel(a, y - 10);
  };
  /** Får h punkter plass på sida? Hvis ikke: ny side (ikke i tørr modus, ikke inni en udelelig del, ikke på en tom side). */
  const plass = (h) => { if (!torr && !last && innholdPaSide && y + h > BUNN) nySide(); };
  /** Høyden av det fn tegner (målt uten å tegne). */
  const maal = (fn) => {
    const lagre = [y, rest, torr, cx, cw, fang]; torr = true; y = 0; rest = 0; fang = false;
    try { fn(); return y + rest; } finally { [y, rest, torr, cx, cw, fang] = lagre; }
  };
  // Overskrift + det første etter den (jobb 1644): en overskrift står aldri alene nederst på en side. hodeHoyde måler blokka
  // tørt og stopper når første del etter overskriften er ferdig (to avsnittslinjer, første bilde/kort/punkt/rad).
  let fang = false; let etterHode = false; let linjerEtter = 0;
  const FANGET = {};
  const enhet = () => { if (fang && etterHode) throw FANGET; };
  const hodeHoyde = (tegn) => {
    const lagre = [y, rest, torr, last, fang, etterHode, linjerEtter];
    torr = true; fang = true; etterHode = false; linjerEtter = 0; y = 0; rest = 0;
    try { tegn(); } catch (e) { if (e !== FANGET) throw e; }
    const h = y;
    [y, rest, torr, last, fang, etterHode, linjerEtter] = lagre;
    return h;
  };
  /** Herfra teller det som kommer etter overskriften. */
  /** fn er én del (ingen telling inni), og når den er ferdig, er første del etter overskriften målt. */
  const enEnhet = (fn) => { const l = fang; fang = false; try { fn(); } finally { fang = l; } enhet(); };
  const hodeFerdig = () => { if (fang) { etterHode = true; linjerEtter = 0; } };
  /** Tegner fn uten sideskift inni (bilde, kort, tabellrad, nummerert punkt). Er den høyere enn en side, deles den likevel. */
  const helt = (fn) => {
    if (torr || last) { enEnhet(fn); return; }
    const h = maal(fn) - 0.01;
    if (h > BUNN - TOPP) { fn(); return; }
    plass(h);
    last = true;
    try { fn(); } finally { last = false; }
  };
  /** Margin over (slås sammen med den som venter). */
  const mellom = (mt = 0) => { y += Math.max(rest, mt); rest = 0; };
  /** Tegner fn med en annen kolonne (x, bredde). */
  const iKolonne = (x, w, fn) => { const l = [cx, cw]; cx = x; cw = w; try { fn(); } finally { [cx, cw] = l; } };

  // ------------------------------------------------------------ tekst med **fet**, ==gul== og lenker
  // stil: { str, lh (pt), fam: 'sans' | 'serif', fet, kursiv, farge, fetFarge }
  const st = (strPx, lhPx, ekstra = {}) => ({ str: strPx * FS, lh: lhPx * FS, fam: 'sans', fet: false, kursiv: false, farge: C.tekst, fetFarge: C.mork, ...ekstra });
  const skriftAv = (stil, fet) => {
    const b = stil.fet || fet;
    if (stil.fam === 'serif') return b ? 'F5' : stil.kursiv ? 'F6' : 'F4';
    return b ? 'F2' : stil.kursiv ? 'F7' : 'F1';
  };
  const fragBredde = (fr, stil) => (fr.hake ? stil.str * 0.72 : breddeS(fr.t, stil.str, skriftAv(stil, fr.fet)));

  /** Tekst → linjer innenfor maks punkter: [{ frags: [{ t, fet, gul, lenke, hake }], w }]. ren = ingen merking/plassholdere. */
  const lagLinjer = (tekst, stil, maks, ren = false) => {
    const deler = ren ? String(tekst ?? '').split('\n').flatMap((t, i) => (i ? [{ br: true }, { t }] : [{ t }])) : biter(f(tekst));
    const linjer = []; let linje = []; let lw = 0;
    let ord = []; let mellomrom = null;
    const nyLinje = () => { linjer.push({ frags: linje, w: lw }); linje = []; lw = 0; };
    const legg = () => {
      if (!ord.length) return;
      const ow = ord.reduce((s, fr) => s + fragBredde(fr, stil), 0);
      const sw = linje.length && mellomrom ? fragBredde(mellomrom, stil) : 0;
      if (linje.length && lw + sw + ow > maks) nyLinje();
      else if (linje.length && mellomrom) { linje.push(mellomrom); lw += sw; }
      if (ow > maks) {
        // For langt ord (lenke o.l.): deles på tegn.
        for (const fr of ord) {
          for (const c of fr.hake ? [fr.t] : fr.t) {
            const del = { ...fr, t: c };
            const cw2 = fragBredde(del, stil);
            if (linje.length && lw + cw2 > maks) nyLinje();
            const forrige = linje[linje.length - 1];
            if (forrige && !forrige.hake && !del.hake && forrige.fet === del.fet && forrige.gul === del.gul && forrige.lenke === del.lenke && forrige !== mellomrom) forrige.t += c;
            else linje.push(del);
            lw += cw2;
          }
        }
      } else { linje.push(...ord); lw += ow; }
      ord = []; mellomrom = null;
    };
    for (const b of deler) {
      if (b.br) { legg(); nyLinje(); continue; }
      const stilB = { fet: !!b.fet, gul: !!b.gul, lenke: b.lenke && LENKE_RE.test(b.lenke) ? b.lenke : null };
      for (const del of pdfTegn(b.t).split(/(\s+)/)) {
        if (!del) continue;
        if (/^\s+$/.test(del)) { legg(); if (linje.length || ord.length) mellomrom = { t: ' ', ...stilB }; else mellomrom = null; continue; }
        for (const bit of del.split(/([✓✔])/)) {
          if (!bit) continue;
          ord.push(HAKE_RE.test(bit) ? { t: bit, hake: true, ...stilB } : { t: bit, ...stilB });
        }
      }
    }
    legg();
    if (linje.length || !linjer.length) nyLinje();
    return linjer;
  };
  const grunnlinje = (stil) => stil.lh / 2 + stil.str * 0.35;
  /** Tegner én linje; juster = 'v' | 'm' | 'h'. */
  const tegnLinje = (linje, x, topp, stil, maks, juster = 'v') => {
    if (torr) return;
    let x0 = juster === 'm' ? x + (maks - linje.w) / 2 : juster === 'h' ? x + maks - linje.w : x;
    const gl = topp + grunnlinje(stil);
    const biterX = linje.frags.map((fr) => { const w = fragBredde(fr, stil); const r = { fr, x: x0, w }; x0 += w; return r; });
    // Gul markering bak teksten (sammenhengende over mellomrom).
    for (const { fr, x: xx, w } of biterX) if (fr.gul) F(xx - 0.3, gl - stil.str * 0.82, w + 0.6, stil.str * 1.08, GUL_MERKING);
    // Teksten i løp med samme skrift og farge.
    let lop = null;
    const tegnLop = () => { if (lop) T(lop.x, gl, lop.t, stil.str, lop.skrift, lop.farge); lop = null; };
    for (const { fr, x: xx, w } of biterX) {
      if (fr.hake) {
        tegnLop();
        const s = stil.str; const fa = fr.lenke ? C.etikett : stil.farge;
        S(xx + s * 0.1, gl - s * 0.3, xx + s * 0.26, gl - s * 0.08, s * 0.1, fa);
        S(xx + s * 0.26, gl - s * 0.08, xx + s * 0.6, gl - s * 0.68, s * 0.1, fa);
        innholdPaSide = true;
        continue;
      }
      const skrift = skriftAv(stil, fr.fet);
      const farge = fr.lenke ? C.etikett : (fr.fet && !stil.fet ? stil.fetFarge : stil.farge);
      if (lop && lop.skrift === skrift && lop.farge === farge) lop.t += fr.t;
      else { tegnLop(); lop = { x: xx, t: fr.t, skrift, farge }; }
      if (fr.lenke) {
        S(xx, gl + stil.str * 0.12, xx + w, gl + stil.str * 0.12, Math.max(0.4, stil.str * 0.06), C.etikett);
        pdf.lenke(xx, gl - stil.str * 0.85, w, stil.str * 1.1, fr.lenke);
      }
    }
    tegnLop();
  };
  /** Avsnitt som flyter (kan deles mellom linjer over sideskift). Gir antall linjer. */
  // hode = overskrift (h3, undertittel): holdes sammen med det som kommer etter, teller ikke som innhold.
  const p = (tekst, stil, { mt = 0, mb = 0, juster = 'v', ren = false, x = cx, w = cw, hode = false } = {}) => {
    if (ren ? !String(tekst ?? '').trim() : !har(tekst)) return 0;
    const linjer = lagLinjer(tekst, stil, w, ren);
    if (hode && !torr) plass(maal(() => p(tekst, stil, { mt, mb, ren, x, w })) + Math.max(mb, px(12)) + 2 * ST.brodL.lh);
    mellom(mt);
    for (const l of linjer) {
      plass(stil.lh); tegnLinje(l, x, y, stil, w, juster); y += stil.lh;
      if (fang && etterHode && !hode && ++linjerEtter >= 2) throw FANGET;
    }
    rest = mb;
    if (hode) hodeFerdig(); else enhet();
    return linjer.length;
  };

  // ------------------------------------------------------------ stiler (som 94-tilbudmal.css)
  const SERIF = { fam: 'serif' };
  const ST = {
    etikett: st(14, 19, { farge: C.etikett }),
    h: { normal: [st(23, 30, { ...SERIF, fet: true, farge: C.mork }), 18], stor: [st(26, 33, { ...SERIF, fet: true, farge: C.mork }), 18],
      liten: [st(19, 27, { ...SERIF, fet: true, farge: C.mork }), 12], del: [st(16, 24, { fet: true, farge: C.mork }), 8] },
    h1: st(35, 43, { ...SERIF, fet: true, farge: C.mork }),
    under: st(18, 28, { ...SERIF, kursiv: true, farge: C.dempet }),
    h3: st(16, 24, { fet: true, farge: C.mork }),
    h3stor: st(17, 25, { fet: true, farge: C.mork }),
    brod: st(16, 27), brodL: st(15, 25), brodM: st(16, 26),
    liten: st(14, 21, { farge: C.dempet }), litenL: st(15, 25, { farge: C.dempet }),
    fot: st(15, 25, { farge: C.dempet }),
    svak: st(12, 19, { farge: C.svak }),
    figtekst: st(14, 22, { farge: C.dempet }),
    hilsen: st(22, 30, { ...SERIF, farge: C.mork }),
    pris: st(43, 50, { ...SERIF, farge: C.mork }),
    prisM: st(26, 32, { ...SERIF, farge: C.mork }),
    feltT: st(14, 21, { fet: true, farge: C.mork }),
    liste: st(15, 23),
    nr: st(16, 28, { ...SERIF, fet: true, farge: C.mork }),
    lenke: st(14, 22, { farge: C.etikett }),
    gyldig: st(15, 24, { kursiv: true, farge: C.dempet }),
  };

  // ------------------------------------------------------------ bilder
  /** Bildet til en blokk/et kort: { jpg, w, h } i punkter (blokkens bredde × 0,8, aldri bredere enn maks), eller null. */
  const bildeAv = (b, maks, stdPx = null) => {
    if (!b?.bilde || !BILDE_RE.test(b.bilde)) return null;
    const jpg = bilder?.get?.(b.bilde);
    if (!jpg?.data?.length || !(jpg.bredde > 0) || !(jpg.hoyde > 0)) return null;
    const onsket = Number.isInteger(b.bredde) && b.bredde > 0 ? px(Math.min(b.bredde, 640)) : (stdPx ? px(stdPx) : maks);
    let w = Math.min(onsket, maks); let h = (w * jpg.hoyde) / jpg.bredde;
    const maksH = BUNN - TOPP - 60;
    if (h > maksH) { w *= maksH / h; h = maksH; }
    return { jpg, w, h };
  };
  /** Figur (bilde + bildetekst) som ikke deles. */
  const figur = (b, { mt = 22, midt = false } = {}) => {
    const bi = bildeAv(b, cw);
    if (!bi) return;
    // Får ikke bildet plass nederst på sida, men nesten (minst 75 %), gjøres det litt mindre i stedet for å etterlate et stort tomrom.
    if (!torr && !last && innholdPaSide) {
      const tekstH = har(b.bildetekst) ? maal(() => p(b.bildetekst, ST.figtekst, { mt: px(8) })) : 0;
      const ledig = BUNN - y - Math.max(rest, mt) - tekstH;
      if (bi.h > ledig && ledig >= bi.h * 0.75) { const k = ledig / bi.h; bi.w *= k; bi.h = ledig; }
    }
    helt(() => {
      mellom(mt);
      I(midt ? cx + (cw - bi.w) / 2 : cx, y, bi.w, bi.h, bi.jpg);
      y += bi.h;
      if (har(b.bildetekst)) p(b.bildetekst, ST.figtekst, { mt: px(8) });
    });
  };

  // ------------------------------------------------------------ felles deler
  const overskrift = (b, { tvungen = null, strekAv = false } = {}) => {
    const stor = tvungen ?? b.storrelse ?? 'normal';
    const [hs, mb] = ST.h[stor] ?? ST.h.normal;
    const strek = !strekAv && !['kant', 'ramme'].includes(b.stil) && !['liten', 'del'].includes(stor);
    const tegn = () => {
      if (har(b.etikett)) p(b.etikett, ST.etikett, { mb: px(10) });
      if (har(b.tittel)) {
        p(b.tittel, hs, { mb: px(mb) });
        if (strek) { mellom(px(12)); F(cx, y, px(40), px(4), C.aksent); y += px(4); rest = px(mb); }
      }
    };
    if (!har(b.etikett) && !har(b.tittel)) return;
    if (!torr) plass(maal(tegn) + 50); // reserve; blokkløkka har alt sørget for plass til overskriften og det første etter den
    tegn();
    hodeFerdig();
  };
  const avsnitt = (liste, stil, mb) => { for (const t of liste ?? []) p(t, stil, { mb: px(mb) }); };
  /** Hake i gul rute (som .td-hake): ruta er et felt, haken to streker. */
  const hakeRute = (x, yy, s) => {
    F(x, yy, s, s, C.aksent);
    S(x + s * 0.24, yy + s * 0.52, x + s * 0.42, yy + s * 0.7, s * 0.11, C.mork);
    S(x + s * 0.42, yy + s * 0.7, x + s * 0.77, yy + s * 0.3, s * 0.11, C.mork);
  };
  /** To (eller én) kolonner: tegner hvert element i sin kolonne fra samme y; y blir den høyeste. */
  const rad = (fns, xs, w) => {
    const y0 = y; let maks = y0;
    fns.forEach((fn, i) => { y = y0; rest = 0; iKolonne(xs[i], Array.isArray(w) ? w[i] : w, fn); maks = Math.max(maks, y + rest); });
    y = maks; rest = 0;
  };

  // ------------------------------------------------------------ blokkene (som LAG i tilbuddok.js)
  const LAG = {
    topp: (b) => {
      if (pdf.sider.length === 1 && !innholdPaSide) { F(0, 0, A4[0], 6, C.aksent); y = 6; } else { F(V0, y, DOK, px(5), C.aksent); y += px(5); }
      y += px(28);
      let logo = bildeAv(b.logo, B * 0.5, 180);
      if (!logo && utseende.logo?.data?.length && utseende.logo.bredde > 0 && utseende.logo.hoyde > 0) {
        const w = Math.min(px(180), B * 0.5); logo = { jpg: utseende.logo, w, h: (w * utseende.logo.hoyde) / utseende.logo.bredde };
      }
      const merker = (b.merker ?? []).map((m) => bildeAv(m, B * 0.3, 60)).filter(Boolean);
      const alle = [logo, ...merker].filter(Boolean);
      // Høyst 80 pt høy rad (store bilder skaleres ned).
      for (const x of alle) if (x.h > 80) { x.w *= 80 / x.h; x.h = 80; }
      const navnStil = st(24, 30, { ...SERIF, fet: true, farge: C.mork });
      const radH = Math.max(...alle.map((x) => x.h), logo ? 0 : navnStil.lh);
      if (logo) I(V, y + (radH - logo.h) / 2, logo.w, logo.h, logo.jpg);
      else if (d.firma_navn) tegnLinje(lagLinjer(d.firma_navn, navnStil, B * 0.6, true)[0], V, y + (radH - navnStil.lh) / 2, navnStil, B * 0.6);
      let x = H;
      for (const m of [...merker].reverse()) { x -= m.w; I(x, y + (radH - m.h) / 2, m.w, m.h, m.jpg); x -= px(14); }
      y += radH + px(22);
      S(V, y, H, y, 0.8, C.linje);
      y += 0.8;
      innholdPaSide = true;
    },
    tittel: (b) => {
      if (har(b.etikett)) p(b.etikett, ST.etikett, { mb: px(10) });
      p(b.tittel ?? '', ST.h1);
      mellom(px(20)); F(cx, y, px(64), px(4), C.aksent); y += px(4);
      if (har(b.undertittel)) p(b.undertittel, ST.under, { mt: px(18) });
    },
    prisboks: (b) => helt(() => {
      mellom(0);
      const boks = apne_({ x: cx, w: cw, fyll: C.aksent_lys, topp: [px(4), C.aksent] });
      y += px(4) + px(26);
      const ix = cx + px(30); const iw = cw - px(60);
      const felt = (b.felt ?? []).filter((x) => har(x.tittel) || har(x.tekst));
      const hw = felt.length ? Math.min(px(250), Math.max(px(200), iw * 0.42)) : 0;
      const vw = felt.length ? iw - hw - px(22) : iw;
      const venstre = () => {
        if (har(b.etikett)) p(b.etikett, ST.liten);
        p(b.pris ?? '{pris}', ST.pris, { mt: px(8), mb: px(6) });
        if (har(b.tekst)) p(b.tekst, ST.liten);
      };
      const hoyre = () => {
        const kant = apne_({ x: cx, w: px(3), venstre: [px(3), C.aksent] });
        iKolonne(cx + px(3) + px(16), cw - px(19), () => felt.forEach((x, i) => {
          if (har(x.tittel)) p(x.tittel, ST.feltT, { mt: i ? px(14) : 0 });
          if (har(x.tekst)) p(x.tekst, ST.liten, { mt: i && !har(x.tittel) ? px(14) : 0 });
        }));
        y += rest; rest = 0;
        lukk(kant);
      };
      // Høyre kolonne har fast bredde, venstre resten.
      rad(felt.length ? [venstre, hoyre] : [venstre], [ix, ix + vw + px(22)], [vw, hw]);
      y += px(26);
      lukk(boks);
    }),
    liste: (b) => {
      overskrift(b);
      const punkter = (b.punkter ?? []).filter(har);
      if (!punkter.length) return;
      const n = b.kolonner === 1 ? 1 : 2;
      const gap = px(26); const kw = (cw - gap * (n - 1)) / n;
      const s = px(18);
      const punkt = (t) => () => {
        const y0 = y;
        hakeRute(cx, y + px(3), s);
        iKolonne(cx + s + px(11), cw - s - px(11), () => p(t, ST.liste));
        y = Math.max(y + rest, y0 + px(3) + s); rest = 0;
      };
      mellom(0);
      for (let i = 0; i < punkter.length; i += n) {
        helt(() => {
          if (i) y += px(18);
          rad(punkter.slice(i, i + n).map(punkt), [cx, cx + kw + gap], kw);
        });
      }
    },
    brev: (b) => {
      if (har(b.hilsen) && brevHarTekst(b)) p(b.hilsen, ST.hilsen, { mb: px(16), hode: true });
      avsnitt(b.avsnitt, ST.brod, 15);
      if (b.bilde) figur(b, { mt: px(24) });
    },
    tekst: (b) => {
      const kant = b.stil === 'kant';
      let boks = null; const lagre = [cx, cw];
      if (kant) {
        mellom(0);
        boks = apne_({ x: cx, w: cw, fyll: C.flate, venstre: [px(4), C.aksent] });
        y += px(26); cx += px(4) + px(30); cw -= px(4) + px(60);
      }
      overskrift(b);
      const stil = kant ? ST.brodL : ST.brod; const mb = kant ? 12 : 15;
      const priser = (b.priser ?? []).filter((x) => har(x.pris));
      const prisBoks = () => {
        if (!priser.length) return;
        helt(() => {
          mellom(px(4));
          const pb = apne_({ x: cx, w: cw, fyll: C.aksent_lys, topp: [px(4), C.aksent] });
          y += px(4) + px(16);
          iKolonne(cx + px(20), cw - px(40), () => priser.forEach((x) => {
            p(x.etikett ?? '', ST.liten);
            p(x.pris, ST.prisM, { mb: px(8) });
          }));
          y += rest + px(16); rest = 0;
          lukk(pb);
        });
      };
      const bi = b.bilde ? bildeAv(b, cw * 0.5) : null;
      if (b.plass === 'venstre' && bi) {
        // Bildet til venstre, teksten (og prisene) i kolonnen til høyre.
        const fig = () => { I(cx, y, bi.w, bi.h, bi.jpg); y += bi.h; if (har(b.bildetekst)) p(b.bildetekst, ST.figtekst, { mt: px(8) }); };
        const figH = maal(fig);
        mellom(0);
        plass(Math.min(figH, BUNN - TOPP));
        const side = pdf.sider.length; const y0 = y;
        enEnhet(fig);
        const figSlutt = y + rest;
        y = y0; rest = 0;
        const tx = cx + bi.w + px(28);
        iKolonne(tx, cx + cw - tx, () => { avsnitt(b.avsnitt, stil, mb); prisBoks(); });
        if (pdf.sider.length === side || torr) { y = Math.max(y + rest, figSlutt); rest = 0; }
      } else {
        avsnitt(b.avsnitt, stil, mb);
        if (b.bilde) figur(b, { midt: b.plass === 'midt' });
        prisBoks();
      }
      for (const x of b.deler ?? []) {
        if (har(x.tittel)) p(x.tittel, ST.h3, { mt: px(18), mb: px(6), hode: true });
        avsnitt(x.avsnitt, ST.brodL, 12);
      }
      if (har(b.fot)) p(b.fot, ST.fot, { mt: px(10) });
      if (kant) {
        rest = 0; y += px(26);
        [cx, cw] = lagre;
        lukk(boks);
      }
    },
    kort: (b) => {
      overskrift(b);
      avsnitt(b.avsnitt, ST.brod, 15);
      const kort = b.kort ?? [];
      if (!kort.length) return;
      const oppsett = ['rader', 'kolonner', 'media'].includes(b.oppsett) ? b.oppsett : 'rader';
      const media = oppsett === 'media';
      const kTekst = (k) => {
        const sm = media ? st(13, 18, { farge: C.etikett }) : ST.etikett;
        if (har(k.kilde)) p(k.kilde, sm, { mb: px(media ? 6 : 10) });
        if (har(k.tittel)) p(k.tittel, media ? st(15, 23, { fet: true, farge: C.mork }) : ST.h3, { mt: px(media ? 0 : oppsett === 'rader' ? 10 : 14), mb: px(6) });
        if (har(k.tekst)) p(k.tekst, media ? st(14, 23, { farge: C.dempet }) : ST.brodL, { mb: px(12) });
        if (k.lenke?.url && LENKE_RE.test(k.lenke.url)) {
          const t = pdfTegn(f(k.lenke.tekst ?? k.lenke.url)).replace(/[[\]()]/g, ' ');
          p(`[${t}](${k.lenke.url})`, ST.lenke);
        }
      };
      mellom(px(22));
      if (oppsett === 'rader') {
        kort.forEach((k, i) => helt(() => {
          if (i) y += px(22);
          const bi = bildeAv(k, px(240));
          if (bi) {
            rad([() => { I(cx, y, bi.w, bi.h, bi.jpg); y += bi.h; }, () => kTekst(k)], [cx, cx + px(240) + px(28)], cw - px(240) - px(28));
          } else kTekst(k);
          y += rest; rest = 0;
        }));
        return;
      }
      const gap = media ? px(20) : px(40); const kw = (cw - gap) / 2;
      for (let i = 0; i < kort.length; i += 2) {
        const par = kort.slice(i, i + 2);
        helt(() => {
          if (i) y += px(media ? 20 : 22);
          if (media) {
            // Hvite kort med gul venstrekant, like høye i raden.
            const innh = (k) => () => { y += px(20); iKolonne(cx + px(3) + px(22), cw - px(3) - px(44), () => kTekst(k)); y += px(20); };
            const hs = par.map((k) => maal(() => iKolonne(0, kw, () => { innh(k)(); rest = 0; })));
            const rh = Math.max(...hs);
            par.forEach((_, j) => { const x = cx + j * (kw + gap); F(x, y, kw, rh, [1, 1, 1]); F(x, y, px(3), rh, C.aksent); });
            rad(par.map((k) => () => { innh(k)(); rest = 0; }), [cx, cx + kw + gap], kw);
          } else {
            rad(par.map((k) => () => {
              const bi = bildeAv(k, cw);
              if (bi) { I(cx, y, bi.w, bi.h, bi.jpg); y += bi.h; }
              kTekst(k);
            }), [cx, cx + kw + gap], kw);
          }
          y += rest; rest = 0;
        });
      }
    },
    nummerert: (b) => {
      overskrift(b);
      if (b.bilde) figur(b);
      const punkter = (b.punkter ?? []).filter((x) => har(x.tittel) || har(x.tekst));
      if (!punkter.length) return;
      mellom(px(26));
      punkter.forEach((x, i) => helt(() => {
        if (i) y += px(24);
        const y0 = y;
        F(cx, y, px(26), px(28), C.aksent);
        const tall = String(i + 1);
        T(cx + (px(26) - breddeS(tall, ST.nr.str, 'F5')) / 2, y + grunnlinje(ST.nr) - (ST.nr.lh - px(28)) / 2, tall, ST.nr.str, 'F5', C.mork);
        iKolonne(cx + px(26) + px(22), cw - px(48), () => {
          if (har(x.tittel)) p(x.tittel, ST.h3stor, { mb: px(4) });
          if (har(x.tekst)) p(x.tekst, ST.brodM);
        });
        y = Math.max(y + rest, y0 + px(28)); rest = 0;
      }));
    },
    oppsummering: (b) => helt(() => {
      const rader = oppsummeringRader(linjerT, b);
      mellom(0);
      const boks = apne_({ x: cx, w: cw, ramme: [px(2), C.mork] });
      y += px(26);
      iKolonne(cx + px(28), cw - px(56), () => {
        if (har(b.tittel)) p(b.tittel, ST.h.normal[0], { mb: px(10) });
        mellom(0);
        const rad_ = (tekst, sum, { venstre, hoyre, padTopp = 12, padBunn = 12, linje = true }) => helt(() => {
          const tall = krTekst(sum);
          const sk = skriftAv(hoyre, false);
          const tw = breddeS(pdfTegn(tall), hoyre.str, sk);
          const lw = cw - tw - px(12);
          const ll = lagLinjer(tekst, venstre, lw);
          const hv = ll.length * venstre.lh; const hh = hoyre.lh; const rh = Math.max(hv, hh);
          y += px(padTopp);
          ll.forEach((l, i) => tegnLinje(l, cx, y + (rh - hv) / 2 + i * venstre.lh, venstre, lw));
          tegnLinje(lagLinjer(tall, hoyre, cw, true)[0], cx, y + (rh - hh) / 2, hoyre, cw, 'h');
          if (!torr) innholdPaSide = true;
          y += rh + px(padBunn);
          if (linje) { S(cx, y, cx + cw, y, 0.8, C.linje); y += 0.8; }
        });
        for (const r of rader) {
          const farge = r.tilvalg ? C.dempet : C.tekst;
          rad_(r.tekst, r.sum, { venstre: st(15, 24, { farge }), hoyre: st(16, 24, { farge: r.tilvalg ? C.dempet : r.pakke ? C.mork : C.tekst, fet: r.pakke }) });
        }
        rad_(b.sumtekst ?? 'Å betale, inkl. mva.', d.sum_ore ?? 0, { venstre: st(16, 24, { fet: true, farge: C.mork }), hoyre: st(26, 32, { ...SERIF, farge: C.mork }), padTopp: 20, linje: false });
        if (har(b.tekst)) p(b.tekst, ST.litenL, { mt: px(18) });
        y += rest; rest = 0;
      });
      y += px(26);
      lukk(boks);
    }),
    pristabell: (b) => {
      overskrift(b);
      const pt = prisTabell(linjerT, b);
      const Hd = b.hoder ?? ['Varer', 'Antall', 'Pris pr. stk', 'Rabatt', 'Sum inkl. mva'];
      const Sm = b.summer ?? ['Sum rabatter', 'Sum ekskl. mva', 'Mva', 'Sum total'];
      // Felttabellen: navn (40 %) og verdi.
      mellom(px(4));
      for (const x of b.felt ?? []) {
        helt(() => {
          const sn = st(15, 23, { farge: x.fet ? C.mork : C.dempet, fet: !!x.fet });
          const sv = st(15, 23, { farge: C.mork });
          const nw = cw * 0.4 - px(12); const vx = cx + cw * 0.4; const vw = cw * 0.6;
          const ln = har(x.navn) ? lagLinjer(x.navn, sn, nw) : []; const lv = har(x.verdi) ? lagLinjer(x.verdi, sv, vw) : [];
          y += px(10);
          ln.forEach((l, i) => tegnLinje(l, cx, y + i * sn.lh, sn, nw));
          lv.forEach((l, i) => tegnLinje(l, vx, y + i * sv.lh, sv, vw));
          if (!torr) innholdPaSide = true;
          y += Math.max(ln.length, lv.length, 1) * sn.lh + px(10);
          S(cx, y, cx + cw, y, 0.8, C.linje); y += 0.8;
        });
      }
      if (har(b.undertittel)) { plass(110); p(b.undertittel, ST.h3, { mt: px(30), mb: px(6), hode: true }); }
      mellom(0);
      // Varetabellen: tallkolonnene så brede som innholdet, navnet får resten.
      const sh = st(13, 18, { fet: true, farge: C.mork });
      const sr = st(14, 22, { farge: C.tekst });
      const pad = px(6);
      const celler = pt.rader.map((r) => [r.navn, String(r.antall), belop(r.pris_eks), `${r.rabatt} %`, belop(r.sum)]);
      const summer = [[Sm[0], pt.rabatter], [Sm[1], pt.eks], [Sm[2], pt.mva], [Sm[3], pt.total]];
      const kb = [1, 2, 3, 4].map((k) => pad + px(12) + Math.max(
        breddeS(pdfTegn(f(Hd[k] ?? '')), sh.str, 'F2'),
        ...celler.map((c) => breddeS(c[k], sr.str, 'F1')),
        ...(k === 4 ? summer.map(([, x]) => breddeS(belop(x), 16 * FS, 'F2')) : [0])));
      const nw = Math.max(px(120), cw - kb.reduce((s, x) => s + x, 0));
      const xs = [cx]; for (let k = 1; k <= 4; k++) xs.push(xs[k - 1] + (k === 1 ? nw : kb[k - 2]));
      const hode = () => {
        y += px(8);
        Hd.slice(0, 5).forEach((h, k) => {
          const l = lagLinjer(h, sh, k ? kb[k - 1] - pad : nw - pad)[0];
          if (k) tegnLinje(l, xs[k], y, sh, kb[k - 1] - pad, 'h'); else tegnLinje(l, cx, y, sh, nw - pad);
        });
        if (!torr) innholdPaSide = true;
        y += sh.lh + px(8);
        F(cx, y, cw, px(2), C.mork); y += px(2);
      };
      const radH = (c) => lagLinjer(c[0], sr, nw - pad, true).length * sr.lh + px(18) + 0.8;
      helt(() => { hode(); if (celler.length) y += radH(celler[0]); }); // hodet står aldri alene
      y -= celler.length ? radH(celler[0]) : 0;
      const tabellRad = (tegn, h) => {
        if (!torr && !last && innholdPaSide && y + h > BUNN) { nySide(); hode(); }
        tegn();
      };
      for (const c of celler) {
        const navn = lagLinjer(c[0], sr, nw - pad, true);
        tabellRad(() => {
          y += px(9);
          navn.forEach((l, i) => tegnLinje(l, cx, y + i * sr.lh, sr, nw - pad));
          for (let k = 1; k <= 4; k++) tegnLinje(lagLinjer(c[k], sr, kb[k - 1], true)[0], xs[k], y, sr, kb[k - 1] - pad, 'h');
          y += navn.length * sr.lh + px(9);
          S(cx, y, cx + cw, y, 0.8, C.linje); y += 0.8;
        }, radH(c));
      }
      summer.forEach(([navn, x], i) => {
        const total = i === 3;
        const sl = st(14, 22, { farge: total ? C.mork : C.dempet, fet: total });
        const sv = st(total ? 16 : 14, 22, { farge: C.mork, fet: total });
        tabellRad(() => {
          y += px(9);
          const lw = xs[4] - cx - pad;
          tegnLinje(lagLinjer(navn, sl, lw)[0], cx, y, sl, lw, 'h');
          tegnLinje(lagLinjer(belop(x), sv, kb[3], true)[0], xs[4], y, sv, kb[3] - pad, 'h');
          y += sl.lh + px(9);
          S(cx, y, cx + cw, y, 0.8, C.linje); y += 0.8;
        }, sl.lh + px(18) + 0.8);
      });
      if (har(b.gyldig)) p(b.gyldig, ST.gyldig, { mt: px(16) });
      if (lenkeEtter === b) godtaLenke();
    },
    merker: (b) => {
      if (har(b.tekst)) p(b.tekst, ST.svak, { juster: 'm' });
      mellom(px(18)); plass(40);
      S(cx, y, cx + cw, y, 0.8, C.linje); y += 0.8; rest = px(18);
      if (har(b.tittel)) p(b.tittel, ST.svak, { juster: 'm' });
      const logoer = (b.logoer ?? []).map((m) => bildeAv(m, cw, 90)).filter(Boolean);
      if (!logoer.length) return;
      mellom(px(14));
      // Logoene på rader, midtstilt, 28 px mellom.
      const rader = [[]]; let w = 0;
      for (const l of logoer) {
        const r = rader[rader.length - 1];
        if (r.length && w + px(28) + l.w > cw) { rader.push([l]); w = l.w; } else { r.push(l); w += (r.length > 1 ? px(28) : 0) + l.w; }
      }
      rader.forEach((r, i) => helt(() => {
        if (i) y += px(14);
        const rh = Math.max(...r.map((l) => l.h));
        let x = cx + (cw - (r.reduce((s, l) => s + l.w, 0) + px(28) * (r.length - 1))) / 2;
        for (const l of r) { I(x, y + (rh - l.h) / 2, l.w, l.h, l.jpg); x += l.w + px(28); }
        y += rh;
      }));
    },
  };

  // ------------------------------------------------------------ status og «Godta tilbudet her»
  const tid = (iso) => datoNorsk(new Date(iso).toLocaleDateString('sv-SE', { timeZone: 'Europe/Oslo' }));
  let status = null;
  if (d.status === 'akseptert' && d.akseptert_tid) status = [`Godtatt ${tid(d.akseptert_tid)}`, GRONN];
  else if (d.status === 'trukket') status = [`TRUKKET${d.trukket_tid ? ` ${tid(d.trukket_tid)}` : ''}`, ROD];
  const tegnStatus = () => {
    if (!status) return;
    const s = 11;
    T(H - breddeS(status[0], s, 'F2'), y + 14, status[0], s, 'F2', status[1]);
    y += 20; innholdPaSide = true;
  };
  const visLenke = d.lenke && !status;
  const godtaLenke = () => {
    if (!visLenke) return;
    const s = st(15, 22, { fet: true, farge: C.mork });
    const l = st(12, 18, { farge: C.etikett });
    plass(s.lh + l.lh * 2 + px(24));
    p('Godta tilbudet her:', s, { mt: px(24), ren: true });
    p(`[${d.lenke.replace(/[[\]]/g, '')}](${d.lenke})`, LENKE_RE.test(d.lenke) ? l : { ...l, farge: C.dempet });
  };

  // ------------------------------------------------------------ dokumentet
  const blokker = synlige(inn).filter((b) => LAG[b.type]);
  const lenkeEtter = [...blokker].reverse().find((b) => b.type === 'pristabell') ?? null;
  if (blokker[0]?.type !== 'topp') tegnStatus();
  let panel = null;
  blokker.forEach((b, i) => {
    if (!b.panel && panel) {
      y += rest + px(30); rest = 0;
      lukk(panel); panel = null;
      cx = V; cw = B;
    }
    // Overskriften og det første etter den skal få plass sammen (sammen med luften og streken over blokka).
    const harHode = b.type !== 'topp' && (har(b.etikett) || har(b.tittel) || (b.type === 'brev' && har(b.hilsen) && brevHarTekst(b)));
    if (harHode && innholdPaSide) {
      const kol = b.panel ? [V + px(30), B - px(60)] : [V, B];
      let h = 0;
      iKolonne(kol[0], kol[1], () => { h = hodeHoyde(() => LAG[b.type](b)); });
      const panelStart = b.panel && !panel;
      const over = (panelStart ? px(30) : 0) + px(b.type === 'tittel' ? 26 : 30) + (b.strek ? px(4) + 0.8 + px(b.panel ? 26 : 30) : 0);
      plass(rest + over + h);
    }
    if (b.panel && !panel) {
      // Felles grå flate bak panel-blokker som står etter hverandre (.td-panel: 30 px over, 30 px inni).
      mellom(px(30)); y += rest; rest = 0;
      plass(80);
      panel = apne_({ x: V, w: B, fyll: C.flate });
      cx = V + px(30); cw = B - px(60);
    }
    if (b.type !== 'topp') {
      // Blokkens luft over (.td-b: 30 px, tittelen 26 px), og tynn strek over når blokka har strek.
      y += rest; rest = 0;
      if (innholdPaSide) y += px(b.type === 'tittel' ? 26 : 30);
      if (b.strek) { plass(60); y += px(4); S(cx, y, cx + cw, y, 0.8, C.linje); y += 0.8 + px(b.panel ? 26 : 30); }
    }
    LAG[b.type](b);
    if (i === 0 && b.type === 'topp') tegnStatus();
  });
  if (panel) { y += rest + px(30); rest = 0; lukk(panel); cx = V; cw = B; }
  if (!lenkeEtter) godtaLenke();

  // Merknad og vilkår (som visTilbud i tilbudvis.js), så kontaktinfoen i bunnteksten.
  if (d.notat && String(d.notat).trim()) { y += rest; rest = 0; y += px(30); p(d.notat, ST.brod, { ren: true }); }
  if (d.vilkar && String(d.vilkar).trim()) {
    y += rest; rest = 0; y += px(30);
    plass(70);
    p('Vilkår', st(16, 24, { fet: true, farge: C.mork }), { mb: px(8), ren: true });
    p(d.vilkar, st(15, 25), { ren: true });
  }

  bunntekst(pdf, V, H, d.firma_navn, d.firma_kontakt);
  const n = pdf.sider.length;
  if (n > 1) {
    const gjeldende = pdf.ops;
    pdf.sider.forEach((ops, i) => {
      pdf.ops = ops;
      const t = `Side ${i + 1} av ${n}`;
      pdf.tekst(H - breddeS(t, 8, 'F1'), A4[1] - 14, t, { str: 8, skrift: 'F1', farge: rgb(STD.svak) });
    });
    pdf.ops = gjeldende;
  }
  return pdf.bytes();
}
