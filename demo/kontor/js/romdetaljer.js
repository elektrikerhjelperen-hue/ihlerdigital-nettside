// Rom-detaljer på romkartet (jobb 1192), bare lesing: åpninger (dør/vindu/åpning), skrå tak (takhøydesoner), downlights,
// punktene på veggene og rørføringen, slik de er lagret i rom.data (RomGeometri, RomPlassering, RomDownlightOppsett).
// Rene funksjoner (testet i test/romdetaljer.test.mjs); tegningen lages i appdata.js med samme skalering som gulvet.

import { downlightOppsett } from './materiell.js';

const tall = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : null);
const liste = (v) => (Array.isArray(v) ? v : []);
const m = (v) => `${(Math.round(v * 100) / 100).toFixed(2).replace('.', ',')} m`;
const cm = (v) => `${Math.round(v * 100)} cm`;
const flertall = (n, en, fler) => `${n} ${n === 1 ? en : fler}`;

const AAPNING = { dor: 'Dør', vindu: 'Vindu', aapning: 'Åpning' };
const PUNKT_KORT = { stikkDobbel: 'dobbelt stikk', stikkEnkel: 'enkelt stikk', bryter: 'bryter' };
const ROR_STED = { tak: 'i tak', vegg: 'i vegg', gulv: 'i gulv' };
const UTSTYR = new Set(['termostat', 'komfyrvakt', 'komfyruttak', 'fastTilkobling', 'elbillader', 'tvUttak', 'rorutstikk', 'sikringsskap', 'ekomskap',
  'boligskap', 'tradlosBryter', 'tradlosDimmer', 'bryteraktuator', 'dimmeaktuator']);
const xy = (q) => tall(q?.x) != null && tall(q?.y) != null;

function gulv(geo) {
  const p = liste(obj(obj(geo)?.gulv)?.punkter);
  return p.length >= 3 && p.every((q) => tall(q?.x) != null && tall(q?.y) != null) ? p : [];
}

/** Punkt på vegg `i` (fra veggens start, meter). */
function paaVegg(g, i, avstand) {
  if (!Number.isInteger(i) || i < 0 || i >= g.length) return null;
  const a = g[i]; const b = g[(i + 1) % g.length];
  const l = Math.hypot(b.x - a.x, b.y - a.y);
  if (!(l > 0)) return { x: a.x, y: a.y };
  const s = Math.min(Math.max(0, avstand), l);
  return { x: a.x + ((b.x - a.x) * s) / l, y: a.y + ((b.y - a.y) * s) / l };
}

/**
 * Detaljene i ett rom: { linjer: [[etikett, tekst]], tegning: { aapninger: [{ type, a, b }], lys: [{x,y}], punkter: [{ x, y, type }], ror: [[{x,y}…]] } }.
 * Downlights som bare er appens forslag (manueltEndret ≠ true) tegnes ikke (de regnes ut i appen), men nevnes.
 */
export function romDetaljer(data) {
  const d = obj(data) ?? {};
  const geo = obj(d.geometri) ?? {};
  const g = gulv(geo);
  const linjer = [];
  const tegning = { aapninger: [], lys: [], punkter: [], ror: [] };

  const aapninger = liste(geo.aapninger).filter((a) => obj(a) && AAPNING[a.type]);
  if (aapninger.length) {
    linjer.push(['Åpninger', aapninger.map((a) => {
      const mal = [tall(a.bredde) != null ? `${cm(a.bredde)} bred` : null, tall(a.hoyde) != null ? `${cm(a.hoyde)} høy` : null,
        a.type === 'vindu' && tall(a.brystning) ? `brystning ${cm(a.brystning)}` : null].filter(Boolean).join(', ');
      return `${AAPNING[a.type]}${Number.isInteger(a.veggIndeks) ? ` (vegg ${a.veggIndeks + 1})` : ''}${mal ? `: ${mal}` : ''}`;
    }).join('\n')]);
    for (const a of aapninger) {
      const midt = tall(a.posisjon); const b = tall(a.bredde) ?? 0;
      if (midt == null || !g.length) continue;
      const p1 = paaVegg(g, a.veggIndeks, midt - b / 2); const p2 = paaVegg(g, a.veggIndeks, midt + b / 2);
      if (p1 && p2) tegning.aapninger.push({ type: a.type, a: p1, b: p2 });
    }
  }

  const soner = liste(geo.soner).filter((s) => obj(s) && tall(s.hoydeVedVegg) != null && tall(s.hoydeInne) != null && tall(s.avstandInn) != null);
  if (soner.length) {
    linjer.push(['Skrå tak', soner.map((s) => `${Number.isInteger(s.veggIndeks) ? `Vegg ${s.veggIndeks + 1}: ` : ''}${m(s.hoydeVedVegg)} ved veggen → ${m(s.hoydeInne)} (${m(s.avstandInn)} inn)`).join('\n')]);
  }

  const dl = downlightOppsett(d.downlight);
  if (dl) {
    const p = liste(dl.punkter).filter((q) => tall(q?.x) != null && tall(q?.y) != null);
    if (dl.manueltEndret === true) {
      linjer.push(['Downlights', `${flertall(p.length, 'lys', 'lys')} plassert${typeof dl.romtype === 'string' && dl.romtype ? ` · ${dl.romtype}` : ''}`]);
      tegning.lys = p.map((q) => ({ x: q.x, y: q.y }));
    } else {
      linjer.push(['Downlights', 'Bare forslag i appen (ikke plassert)']);
    }
  }

  const pl = obj(d.plassering);
  if (pl) {
    // Samme regel som materiallista: i `utstyr` bare kjente utstyrstyper, i `punkter` aldri utstyr.
    const gyldig = (q) => obj(q) && PUNKT_KORT[q.type] && Number.isInteger(q.veggIndeks) && tall(q.posisjon) != null;
    const vp = [...liste(pl.punkter).filter(gyldig).map((q) => ({ ...q, utstyr: null })), ...liste(pl.utstyr).filter((q) => gyldig(q) && UTSTYR.has(q.utstyr))];
    if (pl.manueltEndret === true || (pl.manueltEndret === undefined && liste(pl.punkter).length)) {
      const n = (t) => vp.filter((q) => !q.utstyr && q.type === t).length;
      const utstyr = vp.filter((q) => q.utstyr).length;
      const deler = [n('stikkDobbel') && `${n('stikkDobbel')} dobbelt stikk`, n('stikkEnkel') && `${n('stikkEnkel')} enkelt stikk`,
        n('bryter') && flertall(n('bryter'), 'bryter', 'brytere'), utstyr && `${utstyr} utstyr (termostat, skap o.l.)`].filter(Boolean);
      if (deler.length) linjer.push(['Punkter på veggene', deler.join(', ')]);
      for (const q of vp) {
        const p = g.length ? paaVegg(g, q.veggIndeks, q.posisjon) : null;
        if (p) tegning.punkter.push({ ...p, type: q.utstyr ? 'utstyr' : q.type });
      }
    } else {
      linjer.push(['Punkter på veggene', 'Bare forslag i appen (ikke plassert)']);
    }
    const ror = liste(pl.ror).filter((r) => obj(r) && xy(r.fraSist) && xy(r.tilSist));
    if (ror.length) {
      const dim = [...new Set(ror.map((r) => r.dimensjonMm).filter(Number.isInteger))].sort((a, b) => a - b);
      const sted = [...new Set(ror.map((r) => ROR_STED[r.plassering]).filter(Boolean))];
      const kurser = [...new Set(ror.map((r) => (typeof r.kurs === 'string' ? r.kurs.trim() : '')).filter(Boolean))];
      linjer.push(['Rørføring', [flertall(ror.length, 'rør', 'rør'), sted.join('/'), dim.length ? dim.map((x) => `${x} mm`).join(', ') : null,
        kurser.length ? `kurs ${kurser.join(', ')}` : null].filter(Boolean).join(' · ')]);
      tegning.ror = ror.map((r) => [r.fraSist, ...liste(r.knekk).filter(xy), r.tilSist]
        .map((q) => ({ x: q.x, y: q.y })));
    }
  }
  return { linjer, tegning };
}

/** Skalering rom (meter) → SVG, samme som svgPunkter i appdata.js (y snudd). null uten gulv. */
export function svgSkala(punkter, bredde = 120, hoyde = 90, margin = 6) {
  const p = gulv({ gulv: { punkter } });
  if (!p.length) return null;
  const xs = p.map((q) => q.x); const ys = p.map((q) => q.y);
  const minX = Math.min(...xs); const minY = Math.min(...ys);
  const w = Math.max(...xs) - minX || 1; const h = Math.max(...ys) - minY || 1;
  const s = Math.min((bredde - 2 * margin) / w, (hoyde - 2 * margin) / h);
  const ox = (bredde - w * s) / 2; const oy = (hoyde - h * s) / 2;
  return (q) => [Math.round((ox + (q.x - minX) * s) * 100) / 100, Math.round((hoyde - (oy + (q.y - minY) * s)) * 100) / 100];
}
