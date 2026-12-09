// Bildemappene (jobb 1192): kundens bilder gruppert per mappe, som i appen (Kunde → Bilder: rotmappa med undermapper).
// Rotmappa heter som kunden i appen og vises ikke som eget nivå. Rene funksjoner, testet i test/mapper.test.mjs.

export const UTEN_MAPPE = 'Uten mappe';
const sammenlign = (a, b) => a.localeCompare(b, 'nb', { numeric: true, sensitivity: 'base' });
const slettet = (m) => m?.slettet_tid != null;

/** Navnene fra under rotmappa og ned til mappa (rotmappa selv er ikke med). Tom liste = rotmappa / ingen mappe. */
export function mappeSti(mappeId, mapper) { return mappeStiMedId(mappeId, mapper).map((x) => x.navn); }

/** Som mappeSti, med id-ene: [{ id, navn }]. */
function mappeStiMedId(mappeId, mapper) {
  const sti = [];
  const sett = new Set();
  let m = mappeId ? mapper.get(mappeId) : null;
  // Slettet mappe (eller en over den): bildet vises øverst, så det aldri forsvinner.
  for (let n = 0; m && n < 50 && !sett.has(m.id); n++) {
    if (slettet(m)) return [];
    sett.add(m.id);
    if (!m.overmappe_id) break; // rotmappa
    sti.unshift({ id: m.id, navn: String(m.navn ?? '').trim() || 'Mappe uten navn' });
    m = mapper.get(m.overmappe_id);
  }
  return sti;
}

export const mappeTekst = (sti) => (sti.length ? sti.join(' › ') : UTEN_MAPPE);

/**
 * Bildene i grupper: [{ sti, navn, bilder }]. Bilder rett i rotmappa (eller uten mappe) først, så mappene i navnerekkefølge
 * (undermapper rett etter mappa de ligger i). Rekkefølgen på bildene i hver gruppe er som de kom inn.
 */
export function grupperBilder(bilder, mapper) {
  const grupper = new Map();
  for (const b of bilder) {
    // Gruppert på mappenes id (to mapper med samme navn er to grupper), vist med navnene.
    const medId = mappeStiMedId(b.mappe_id, mapper);
    const sti = medId.map((x) => x.navn);
    const nokkel = medId.map((x) => x.id).join('/');
    if (!grupper.has(nokkel)) grupper.set(nokkel, { sti, navn: mappeTekst(sti), bilder: [] });
    grupper.get(nokkel).bilder.push(b);
  }
  return [...grupper.values()].sort((a, b) => {
    if (!a.sti.length || !b.sti.length) return a.sti.length - b.sti.length;
    for (let i = 0; i < Math.min(a.sti.length, b.sti.length); i++) {
      const c = sammenlign(a.sti[i], b.sti[i]);
      if (c) return c;
    }
    return a.sti.length - b.sti.length;
  });
}
