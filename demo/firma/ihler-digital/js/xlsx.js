// Minimal Excel-leser (.xlsx) uten bibliotek: første regneark → rader med tekst (jobb 1290, import ved oppstart).
// .xlsx er en zip med XML. Vi leser sentralkatalogen, pakker ut med inflateRaw (gitt inn: zlib i Node, DecompressionStream
// i nettleseren) og henter delte tekster + cellene i første ark. Formler gir den lagrede verdien. Datoer blir tall (ikke brukt
// for kunder). Testet i test/importer.test.mjs.

const dek = new TextDecoder();

/** Leser zip-oppføringene. Gir Map navn → { metode, start, storrelse }. */
function zipOppforinger(b) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let eocd = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) if (v.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('ikke en gyldig .xlsx-fil (fant ikke zip-katalogen)');
  const antall = v.getUint16(eocd + 10, true);
  let p = v.getUint32(eocd + 16, true);
  const m = new Map();
  for (let n = 0; n < antall; n++) {
    if (v.getUint32(p, true) !== 0x02014b50) throw new Error('ødelagt zip-katalog');
    const metode = v.getUint16(p + 10, true), storrelse = v.getUint32(p + 20, true);
    const nl = v.getUint16(p + 28, true), el = v.getUint16(p + 30, true), kl = v.getUint16(p + 32, true);
    const lokal = v.getUint32(p + 42, true);
    const navn = dek.decode(b.subarray(p + 46, p + 46 + nl));
    const start = lokal + 30 + v.getUint16(lokal + 26, true) + v.getUint16(lokal + 28, true);
    m.set(navn, { metode, start, storrelse });
    p += 46 + nl + el + kl;
  }
  return m;
}

async function hentFil(b, opp, navn, inflateRaw) {
  const o = opp.get(navn);
  if (!o) return null;
  const data = b.subarray(o.start, o.start + o.storrelse);
  if (o.metode === 0) return dek.decode(data);
  if (o.metode === 8) return dek.decode(await inflateRaw(data));
  throw new Error(`ukjent komprimering (${o.metode}) i ${navn}`);
}

const avXml = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&amp;/g, '&');

/** Teksten i alle <t>-elementer (delte tekster kan være delt i «runs»). */
const tekstI = (xml) => [...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>|<t(?:\s[^>]*)?\/>/g)].map((x) => avXml(x[1] ?? '')).join('');

/** Kolonnebokstaver (A, B, …, AA) → indeks. */
const kolonne = (ref) => [...ref.replace(/\d+$/, '')].reduce((s, c) => s * 26 + c.charCodeAt(0) - 64, 0) - 1;

/** Første ark i en .xlsx som rader. bytes: Uint8Array. inflateRaw: async (Uint8Array) => Uint8Array. */
export async function lesXlsx(bytes, inflateRaw) {
  const opp = zipOppforinger(bytes);
  const delt = await hentFil(bytes, opp, 'xl/sharedStrings.xml', inflateRaw);
  const tekster = delt ? [...delt.matchAll(/<si>([\s\S]*?)<\/si>/g)].map((x) => tekstI(x[1].replace(/<rPh\b[\s\S]*?<\/rPh>/g, ''))) : [];
  // Første ark i arbeidsboka (rekkefølgen i workbook.xml), via relasjonene
  let arkSti = 'xl/worksheets/sheet1.xml';
  const bok = await hentFil(bytes, opp, 'xl/workbook.xml', inflateRaw);
  const rels = await hentFil(bytes, opp, 'xl/_rels/workbook.xml.rels', inflateRaw);
  const rid = bok && /<sheet\b[^>]*\br:id="([^"]+)"/.exec(bok)?.[1];
  const mal = rid && rels && new RegExp(`<Relationship\\b[^>]*Id="${rid}"[^>]*Target="([^"]+)"|<Relationship\\b[^>]*Target="([^"]+)"[^>]*Id="${rid}"`).exec(rels);
  if (mal) { const t = mal[1] ?? mal[2]; arkSti = t.startsWith('/') ? t.slice(1) : `xl/${t}`; }
  const ark = await hentFil(bytes, opp, arkSti, inflateRaw);
  if (!ark) throw new Error('fant ikke første regneark i fila');
  const rader = [];
  // Radnummeret (r="N") brukes, så linjenumrene i rapporten stemmer med Excel; tomme rader blir tomme lister
  for (const r of ark.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    const nr = Number(/\br="(\d+)"/.exec(r[1])?.[1]) || rader.length + 1;
    while (rader.length < nr - 1) rader.push([]);
    const rad = [];
    for (const c of (r[2] ?? '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attr = c[1], inn = c[2] ?? '';
      const ref = /\br="([A-Z]+\d+)"/.exec(attr)?.[1];
      const type = /\bt="([^"]+)"/.exec(attr)?.[1];
      const v = /<v>([\s\S]*?)<\/v>/.exec(inn)?.[1];
      let verdi = '';
      if (type === 's') verdi = tekster[+v] ?? '';
      else if (type === 'inlineStr') verdi = tekstI(inn);
      else if (v !== undefined) verdi = avXml(v);
      const i = ref ? kolonne(ref) : rad.length;
      while (rad.length < i) rad.push('');
      rad[i] = verdi;
    }
    rader.push(rad);
  }
  while (rader.length && !rader[rader.length - 1].some((x) => String(x).trim())) rader.pop();
  return rader;
}
