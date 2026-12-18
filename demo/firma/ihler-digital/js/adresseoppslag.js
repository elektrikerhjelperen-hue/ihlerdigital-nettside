// Adresseoppslag mot Kartverkets åpne adresse-API (jobb 1485). Modulen «tale» i firma.json (FIRMA.tale.adresseoppslag).
// Sender BARE gatenavn, husnummer og postnummer/poststed – aldri kundens navn, telefon eller annet. Ingen nøkkel.
// Virker det ikke (uten nett, tregt, feil), gir foresla() null og alt går som før. Ingenting lagres i localStorage o.l.:
// hurtiglageret er bare i minnet så lenge siden er åpen (offentlige gatenavn, ikke kundedata).
// Data: © Kartverket, CC BY 4.0 (https://www.kartverket.no/api-og-data/vilkar-for-bruk).
import { delAdresse, rangerGater, velgGate, adresseFelt, adresseTekst, sammeAdresse, pentSted, stedLikhet, gateVarianter, gateNokSagt, GATE_GRENSE } from './adresselogikk.js';

export const KARTVERKET = 'https://ws.geonorge.no/adresser/v1/sok';
export const KILDE = '© Kartverket';
/** Grensen for et forslag fra firmaets område når stedet ikke ble hørt. */
export const OMRADE_GRENSE = 0.75;
const FELT = 'adresser.adressenavn,adresser.nummer,adresser.bokstav,adresser.postnummer,adresser.poststed,adresser.kommunenummer';

/** Kjører fn for hver verdi, høyst `samtidig` om gangen (så firmaets område ikke gir mange kall på en gang mot Kartverket). */
async function iTur(liste, fn, samtidig = 3) {
  const ut = new Array(liste.length); let i = 0;
  await Promise.all(Array.from({ length: Math.min(samtidig, liste.length) }, async () => { while (i < liste.length) { const n = i++; ut[n] = await fn(liste[n]); } }));
  return ut;
}

/**
 * Lager et oppslag. o = { fetch, omrade: [postnr …] (firmaets egne steder, slås opp først og holdes i minnet), tidsfrist (ms),
 * url }. Gir { foresla(sagt), varm(), kall } der sagt = { adresse, postnr, poststed } fra tolkTale, og tekst = det som ble
 * sagt (brukes bare her, til å se om gatenavnet er delt i flere ord; sendes aldri).
 */
export function lagOppslag(o = {}) {
  const hent = 'fetch' in o ? o.fetch : globalThis.fetch?.bind(globalThis);
  const omrade = [...new Set((o.omrade ?? []).map(String).filter((p) => /^\d{4}$/.test(p)))];
  const tidsfrist = o.tidsfrist ?? 3000;
  const url = o.url ?? KARTVERKET;
  const lager = new Map(); // nøkkel → Promise
  let kall = 0;

  async function sok(p) {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(p)) if (v != null && v !== '') q.set(k, String(v));
    kall++;
    const r = await hent(`${url}?${q}`, { headers: { Accept: 'application/json' } });
    if (!r.ok) throw new Error(`Kartverket svarte ${r.status}`);
    return r.json();
  }
  // Én gang per nøkkel; feil tas ut av lageret så neste forsøk prøver igjen.
  const husk = (nokkel, lag) => {
    if (!lager.has(nokkel)) lager.set(nokkel, lag().catch((e) => { lager.delete(nokkel); throw e; }));
    return lager.get(nokkel);
  };
  // Alle gatenavn i et postnummer (eller poststed): [{ adressenavn, postnummer, poststed, kommunenummer }], ett per gate.
  const gater = (hva, verdi) => husk(`${hva}:${verdi.toLowerCase()}`, async () => {
    const side = (n) => sok({ [hva]: verdi, treffPerSide: 1000, side: n, filtrer: `${FELT},metadata.totaltAntallTreff` });
    const forste = await side(0);
    const sider = Math.min(Math.ceil((forste.metadata?.totaltAntallTreff ?? 0) / 1000), 10);
    const resten = await Promise.all(Array.from({ length: Math.max(0, sider - 1) }, (_, i) => side(i + 1)));
    const unike = new Map();
    for (const r of [forste, ...resten]) for (const a of r.adresser ?? []) {
      if (!a.adressenavn) continue;
      const k = `${a.adressenavn}|${a.postnummer}`;
      if (!unike.has(k)) unike.set(k, { adressenavn: a.adressenavn, postnummer: a.postnummer, poststed: a.poststed, kommunenummer: a.kommunenummer });
    }
    return [...unike.values()];
  });
  const finnes = (gate, nummer, bokstav, postnr) => husk(`nr:${gate}|${nummer}|${bokstav}|${postnr}`, async () => {
    const r = await sok({ adressenavn: gate, nummer, postnummer: postnr, treffPerSide: 20, filtrer: FELT });
    const a = r.adresser ?? [];
    return a.find((x) => (x.bokstav ?? '') === (bokstav ?? '')) ?? a[0] ?? null;
  });
  const postSted = (postnr) => husk(`pn:${postnr}`, async () => {
    const r = await sok({ postnummer: postnr, treffPerSide: 1, filtrer: 'adresser.poststed' });
    return r.adresser?.[0]?.poststed ?? null;
  });

  async function finn(sagt) {
    const d = delAdresse(sagt?.adresse);
    if (!d?.gate) return null;
    const varianter = gateVarianter(sagt.tekst, d.gate).filter(gateNokSagt);
    if (!varianter.length) return null; // «vegen 14»: for lite av gatenavnet
    let postnr = /^\d{4}$/.test(sagt.postnr ?? '') ? sagt.postnr : '';
    const poststed = String(sagt.poststed ?? '').trim();
    const pnSted = postnr ? await postSted(postnr) : null;
    if (postnr && !pnSted) postnr = ''; // finnes ikke: hørt feil, regnes som ikke sagt
    // Postnummer og sted som ikke hører sammen («1580 Geilo»): stedet vinner hvis det finnes
    if (postnr && poststed && stedLikhet(poststed, pnSted) < 0.6 && (await gater('poststed', poststed)).length) postnr = '';
    const skop = postnr ? ['postnummer', postnr] : poststed && (await gater('poststed', poststed)).length ? ['poststed', poststed] : null;
    if (!skop && !omrade.length) return null;
    const fra = (a, gate) => adresseFelt(gate ?? a.adressenavn, d.nummer, d.bokstav, a.postnummer, pentSted(a.poststed));

    // 1) Finnes adressen slik den ble sagt? Da foreslås bare det som mangler eller er feil (poststed, postnummer).
    if (d.nummer != null && skop && gateNokSagt(d.gate)) {
      const treff = await husk(`ekte:${d.gate}|${d.nummer}|${skop.join('=')}`.toLowerCase(), async () =>
        (await sok({ adressenavn: d.gate, nummer: d.nummer, [skop[0]]: skop[1], treffPerSide: 20, filtrer: FELT })).adresser ?? []);
      const passer = treff.filter((x) => (x.bokstav ?? '') === d.bokstav);
      const alle = passer.length ? passer : treff;
      // Bare poststed sagt, og gata finnes i flere postnummer der: firmaets egne først, ellers ingen gjetning på postnummeret
      const pn = [...new Set(alle.map((x) => x.postnummer))];
      const a = pn.length <= 1 ? alle[0] : alle.find((x) => omrade.includes(x.postnummer) && pn.filter((p) => omrade.includes(p)).length === 1);
      if (a) { const f = fra(a, d.gate); return sammeAdresse(sagt, f) ? null : f; }
      if (alle.length) return null; // adressen finnes, men postnummeret er usikkert: ikke foreslå noe
    }
    // 2) Nærmeste ekte gatenavn i samme postnummer/poststed. Bare når stedet ikke er kjent: firmaets egne steder.
    const kandidater = skop ? await gater(skop[0], skop[1])
      : (await iTur(omrade, (p) => gater('postnummer', p).catch(() => []))).flat();
    const beste = new Map();
    for (const v of varianter) {
      for (const k of rangerGater(v, kandidater, { postnr, poststed, omrade })) {
        const key = `${k.adressenavn}|${k.postnummer}`;
        if (!beste.has(key) || beste.get(key).poeng < k.poeng) beste.set(key, k);
      }
    }
    const rangert = [...beste.values()].sort((x, y) => y.poeng - x.poeng);
    // Uten kjent sted er det mange flere gater å velge blant: da må navnet ligne mer.
    const grense = skop ? GATE_GRENSE : OMRADE_GRENSE;
    const topp = rangert.filter((k) => k.l >= grense && rangert[0].poeng - k.poeng < 0.04).slice(0, 3);
    if (!topp.length) return null;
    // Husnummeret må finnes i gata (ellers er forslaget trolig feil, og vi spør heller ikke).
    const nr = new Map();
    if (d.nummer != null) await Promise.all(topp.map(async (k) => { nr.set(k, Boolean(await finnes(k.adressenavn, d.nummer, d.bokstav, k.postnummer).catch(() => null))); }));
    const k = velgGate(rangert.filter((x) => x.l >= grense), (x) => (d.nummer == null ? undefined : nr.get(x) ?? false));
    if (!k || (d.nummer != null && !nr.get(k))) return null;
    const f = fra(k);
    return sammeAdresse(sagt, f) ? null : f;
  }

  return {
    get kall() { return kall; },
    /** Forslag { adresse, postnr, poststed, tekst, kilde } eller null. Kaster aldri. */
    async foresla(sagt) {
      if (!hent) return null;
      // Ingen avbryting: det som er hentet når tiden går ut, blir liggende i hurtiglageret til neste gang.
      let tid;
      try {
        const f = await Promise.race([finn(sagt), new Promise((ok) => { tid = setTimeout(() => ok(null), tidsfrist); })]);
        return f ? { ...f, tekst: adresseTekst(f), kilde: KILDE } : null;
      } catch { return null; } finally { clearTimeout(tid); }
    },
    /** Poststedet til et postnummer («3580» → «Geilo»), eller null (ukjent, uten nett, tregt). Kaster aldri (jobb 1783). */
    async poststed(postnr) {
      if (!hent || !/^\d{4}$/.test(String(postnr ?? ''))) return null;
      let tid;
      try {
        const s = await Promise.race([postSted(String(postnr)), new Promise((ok) => { tid = setTimeout(() => ok(null), tidsfrist); })]);
        return s ? pentSted(s) : null;
      } catch { return null; } finally { clearTimeout(tid); }
    },
    /** Henter gatenavnene for firmaets egne steder i bakgrunnen (når mikrofonen starter), så forslaget kommer fort. */
    varm() { if (hent) iTur(omrade, (p) => gater('postnummer', p).catch(() => [])); },
  };
}
