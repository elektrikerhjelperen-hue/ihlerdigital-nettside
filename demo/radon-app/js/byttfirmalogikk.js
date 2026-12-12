// Bytte firma (jobb 1612): reglene som ikke trenger nettleseren. Rene funksjoner (test/byttfirma.test.mjs).
//   - Listen over firma brukeren er med i, med «Demo» der firmaet er et demofirma og hvilket som er valgt.
//   - Kan vi bytte nå? Bare til et firma brukeren er med i. Det som ikke er sendt, hører til firmaet det ble laget i og sendes
//     aldri til et annet: mens noe venter på nett, byttes det ikke. Uten nett byttes det bare til et firma som er lastet i denne økta.

export const DEMO = 'Demo';

/** [{ id, navn, demo, valgt }] i firmaoppsettets rekkefølge. demoer = { <firma_id>: true } (fra <rpc>demo). */
export function firmaRader(medlemskap, valgtId, demoer = {}) {
  return (medlemskap ?? []).map((m) => ({ id: m.firma_id, navn: String(m.firma_navn ?? ''), demo: demoer[m.firma_id] === true, valgt: m.firma_id === valgtId }));
}

const flere = (n, en, mange) => (n === 1 ? `1 ${en}` : `${n} ${mange}`);

/** Teksten om det som venter: «2 lagringer og 1 bilde». */
export function ventendeTekst({ lagringer = 0, bilder = 0, notater = 0 } = {}) {
  const deler = [];
  if (lagringer) deler.push(flere(lagringer, 'lagring', 'lagringer'));
  if (notater) deler.push(flere(notater, 'notat', 'notater'));
  if (bilder) deler.push(flere(bilder, 'bilde', 'bilder'));
  return deler.length > 1 ? `${deler.slice(0, -1).join(', ')} og ${deler.at(-1)}` : (deler[0] ?? '');
}

/**
 * Gir { ok: true } (bytt), { ok: true, bekreft: { tittel, tekst, ja } } (spør først) eller { ok: false, tittel, tekst } (ikke nå).
 * fra/til = firma_id; navn = navnene på firmaene; online = nettleseren har nett; lastet = firma som er lastet i denne økta;
 * ventende = det som venter på nett (hører til `fra`); ulagrede = navn på skjema med noe skrevet som ikke er lagret.
 */
export function vurderBytte({ fra, til, medlemskap, online = true, lastet = new Set(), ventende = {}, ulagrede = [] }) {
  const navn = (id) => (medlemskap ?? []).find((m) => m.firma_id === id)?.firma_navn ?? 'firmaet';
  if (!(medlemskap ?? []).some((m) => m.firma_id === til)) return { ok: false, tittel: 'Du er ikke med i dette firmaet', tekst: 'Velg et firma fra listen.' };
  if (til === fra) return { ok: true, uendret: true };
  const venter = ventendeTekst(ventende);
  if (venter) {
    return {
      ok: false, tittel: 'Noe er ikke sendt ennå',
      tekst: `${venter} venter på nett i ${navn(fra)}. Det sendes bare til ${navn(fra)}. Bytt firma når det er sendt.`,
    };
  }
  if (!online && !lastet.has(til)) {
    return { ok: false, tittel: 'Ingen nett', tekst: `${navn(til)} er ikke hentet i denne økta, så du kan ikke bytte dit uten nett. Bytt når du har nett igjen.` };
  }
  if (ulagrede.length) {
    return {
      ok: true,
      bekreft: { tittel: 'Noe er ikke lagret. Bytte firma likevel?', tekst: `Bytter du til ${navn(til)} nå, går det du har skrevet i ${ulagrede.map((s) => `«${s}»`).join(' og ')} tapt.`, ja: 'Bytt firma' },
    };
  }
  return { ok: true };
}
