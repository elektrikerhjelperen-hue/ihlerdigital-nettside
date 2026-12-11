// Rekkefølgen på kortene i en tavlekolonne (jobb 1452, Karls ønske 4).
// Hver jobb kan ha data.tavlePlass (et tall). Jobber uten tall bruker tidspunktet de ble laget (data.opprettet, sekunder),
// så nye jobber havner nederst og en flytting bare endrer den flyttede jobben: den får et tall mellom naboene.
// Står naboene så tett at et tall ikke lenger får plass, nummereres kolonnen på nytt (sjelden).

const MIN_GAP = 1e-3;

export const harPlass = (o) => typeof o?.data?.tavlePlass === 'number' && Number.isFinite(o.data.tavlePlass);
export const effektivPlass = (o) => (harPlass(o) ? o.data.tavlePlass : (typeof o?.data?.opprettet === 'number' ? o.data.opprettet : 0));

/** Kolonnen i rekkefølge: alltid etter plass (tall, ellers opprettet), stabilt – så en flytting ikke stokker de andre. */
export function sorterKolonne(rader) {
  return rader.map((o, i) => ({ o, i })).sort((a, b) => effektivPlass(a.o) - effektivPlass(b.o) || a.i - b.i).map((x) => x.o);
}

/**
 * Hvilket tall flyttet jobb får når den settes inn på plass `indeks` i `andre` (kolonnen uten den flyttede, i rekkefølge).
 * Gir { plass, endre: [{ id, plass }] } – `endre` er andre jobber som må få nytt tall (bare ved omnummerering).
 */
export function plassVedFlytting(andre, indeks, flyttet) {
  const i = Math.max(0, Math.min(indeks, andre.length));
  const f = andre[i - 1] ? effektivPlass(andre[i - 1]) : null;
  const e = andre[i] ? effektivPlass(andre[i]) : null;
  if (f == null && e == null) return { plass: effektivPlass(flyttet), endre: [] };
  if (f == null) return { plass: e - 1, endre: [] };
  if (e == null) return { plass: f + 1, endre: [] };
  if (e - f > MIN_GAP) return { plass: f + (e - f) / 2, endre: [] };
  // For tett: nummerer hele kolonnen (med den flyttede på plass) jevnt innenfor samme område.
  const rekke = [...andre.slice(0, i), flyttet, ...andre.slice(i)];
  const lav = Math.min(...rekke.map(effektivPlass));
  const hoy = Math.max(...rekke.map(effektivPlass));
  const steg = Math.max(1, (hoy - lav) / rekke.length);
  const nye = rekke.map((o, n) => ({ o, plass: lav + n * steg }));
  const mine = nye.find((x) => x.o === flyttet);
  return { plass: mine.plass, endre: nye.filter((x) => x.o !== flyttet && x.plass !== effektivPlass(x.o)).map((x) => ({ id: x.o.id, plass: x.plass })) };
}
