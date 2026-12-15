// Punkter på tegningen (jobb 1042, SYNK-FORMAT.md «Punkter på tegningen»): lese laget i bilde.data.punkter, telle per symbol
// og gi farger. Bare lesing på nettsiden: laget endres aldri her (rader med punkter lagres aldri fra nettsiden).

export const SYMBOLER = {
  stikk1: { navn: 'Enkelt stikk', kort: '1', antall: (n) => `${n} enkelt stikk` },
  stikk2: { navn: 'Dobbelt stikk', kort: '2', antall: (n) => `${n} dobbelt stikk` },
  bryter: { navn: 'Bryter', kort: 'B', antall: (n) => (n === 1 ? '1 bryter' : `${n} brytere`) },
  lys: { navn: 'Lys', kort: 'L', antall: (n) => `${n} lys` },
  boks: { navn: 'Koblingsboks', kort: 'K', antall: (n) => (n === 1 ? '1 koblingsboks' : `${n} koblingsbokser`) },
  tekst: { navn: 'Tekstmerke', kort: 'T', antall: (n) => (n === 1 ? '1 tekstmerke' : `${n} tekstmerker`) },
};
const REKKEFOLGE = ['stikk1', 'stikk2', 'bryter', 'lys', 'boks', 'tekst'];

// Kursfargene fra etasjekartet (LysgruppeFarge i iOS, samme palett på Android), lys utgave.
const KURSFARGER = ['#C2185B', '#00897B', '#E65100', '#3949AB', '#558B2F', '#6D4C41', '#8E24AA', '#00838F'];
export const UTEN_KURS = '#37474F';
export const kursFarge = (kurs) => (Number.isInteger(kurs) ? KURSFARGER[((kurs - 1) % KURSFARGER.length + KURSFARGER.length) % KURSFARGER.length] : UTEN_KURS);

const heltall = (v, min, maks) => (typeof v === 'number' && Number.isInteger(v) && v >= min && v <= maks ? v : null);
const andel = (v) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0.5);

/** Leser laget. Gir [{ side, punkter: [{ id, symbol, kjent, x, y, vinkel, kurs, tekst }] }] sortert på side. Aldri unntak. */
export function lesPunkter(data) {
  const lag = data?.punkter;
  if (!lag || typeof lag !== 'object' || !Array.isArray(lag.sider)) return [];
  const ut = [];
  for (const s of lag.sider) {
    if (!s || typeof s !== 'object') continue;
    const side = heltall(s.side, 0, 100000);
    if (side === null || !Array.isArray(s.punkter)) continue;
    const punkter = s.punkter.filter((p) => p && typeof p === 'object').map((p) => ({
      id: String(p.id ?? ''),
      symbol: String(p.symbol ?? ''),
      kjent: Object.hasOwn(SYMBOLER, String(p.symbol ?? '')),
      x: andel(p.x), y: andel(p.y),
      vinkel: typeof p.vinkel === 'number' && Number.isFinite(p.vinkel) ? p.vinkel : 0,
      kurs: heltall(p.kurs, 1, 9999),
      tekst: typeof p.tekst === 'string' ? p.tekst : null,
    }));
    if (punkter.length) ut.push({ side, punkter });
  }
  return ut.sort((a, b) => a.side - b.side);
}

export const harPunkter = (data) => lesPunkter(data).some((s) => s.punkter.length > 0);

/** Telling for alle sider (eller én side): { total, linjer: [{ symbol, antall, tekst }] } i fast rekkefølge, «annet» sist. */
export function telling(data, side = null) {
  const teller = new Map();
  let annet = 0; let total = 0;
  for (const s of lesPunkter(data)) {
    if (side !== null && s.side !== side) continue;
    for (const p of s.punkter) {
      total++;
      if (p.kjent) teller.set(p.symbol, (teller.get(p.symbol) ?? 0) + 1); else annet++;
    }
  }
  const linjer = REKKEFOLGE.filter((s) => teller.get(s)).map((s) => ({ symbol: s, antall: teller.get(s), tekst: SYMBOLER[s].antall(teller.get(s)) }));
  if (annet) linjer.push({ symbol: 'annet', antall: annet, tekst: `${annet} annet` });
  return { total, linjer };
}

export const tellingTekst = (t) => t.linjer.map((l) => l.tekst).join(', ');
