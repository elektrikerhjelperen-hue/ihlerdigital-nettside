// Data fra serveren (funksjonene radon_* i public, tabellene i skjemaet radon). Bare i minnet.
import { rpc, ApiFeil, lastOppFil } from './api.js';
import { flettKonflikt, brukEndringer } from './flett.js';
import { medDatoer } from './tid.js';

export const S = {
  oppsett: null, // svaret fra radon_mitt_oppsett
  firma: null, // medlemskapet som er valgt: { firma_id, firma_navn, medlem_id, navn, rolle, kalender, kunder, eier }
  medlemmer: [], // alle i firmaet
};

const F = () => S.firma.firma_id;

export const kanSkrive = (del) => !!S.firma && (S.firma.rolle === 'admin' || (S.firma.rolle === 'kontor' && S.firma[del]));
export const kanSe = (del) => !!S.firma && !!S.firma[del];
export const erAdmin = () => S.firma?.rolle === 'admin';
export const erMontor = () => S.firma?.rolle === 'montor';
/** Admin og kontor setter opp avtaler (kontor bare for dem de ser). Samme regel som radon.kan_planlegge på serveren. */
export const erPlanlegger = () => S.firma?.rolle === 'admin' || S.firma?.rolle === 'kontor';
export const kanTilbud = () => !!S.firma?.tilbud;
/** Ser jeg kalenderen til denne personen? (radon.ser på serveren) */
export const ser = (id) => !!S.firma && (S.firma.rolle === 'admin' || S.firma.kalender || id === S.firma.medlem_id || (S.firma.ser ?? []).includes(id));
export const kanPlanlegge = (id) => erPlanlegger() && ser(id);

// ---------------------------------------------------------------- oppsett og firma

export async function hentOppsett() {
  S.oppsett = await rpc('radon_mitt_oppsett');
  const liste = S.oppsett.medlemskap ?? [];
  const valgt = liste.find((m) => m.firma_id === S.firma?.firma_id) ?? liste[0] ?? null;
  S.firma = valgt;
  return S.oppsett;
}

export const lagFirma = (navn, mittNavn) => rpc('radon_lag_firma', { p_navn: navn, p_mitt_navn: mittNavn });

export async function hentMedlemmer() {
  S.medlemmer = await rpc('radon_medlemmer', { p_firma: F() });
  return S.medlemmer;
}

/** Personene i kalenderen: alle i firmaet (ikke fjernet) som jeg ser. Montører først, så etter navn. */
export const personer = () => S.medlemmer
  .filter((m) => m.status !== 'fjernet' && ser(m.id))
  .sort((a, b) => (a.rolle === 'montor' ? 0 : 1) - (b.rolle === 'montor' ? 0 : 1) || visningsnavn(a).localeCompare(visningsnavn(b), 'nb'));
/** Dem jeg kan sette opp avtaler for. */
export const planbare = () => personer().filter((m) => kanPlanlegge(m.id));
export const medlem = (id) => S.medlemmer.find((m) => m.id === id) ?? null;
/** Personens farge i kalenderen. */
export const farge = (id) => medlem(id)?.farge ?? '#676767';
export const visningsnavn = (m) => (m ? (m.navn || m.epost.split('@')[0]) : 'Ukjent');

export const inviter = (v) => rpc('radon_inviter', {
  p_firma: F(), p_epost: v.epost, p_navn: v.navn, p_rolle: v.rolle, p_kalender: v.kalender, p_kunder: v.kunder, p_tilbud: !!v.tilbud,
});
/** Lagrer bare feltene i `felt` (navn, rolle, kalender, ser, kunder, tilbud, farge). */
export const endreMedlem = (id, felt) => rpc('radon_endre_medlem', { p_firma: F(), p_medlem: id, p_felt: felt });
export const fjernMedlem = (id) => rpc('radon_fjern_medlem', { p_firma: F(), p_medlem: id });

// ---------------------------------------------------------------- kunder

export const KUNDEFELT = ['navn', 'adresse', 'postnr', 'poststed', 'telefon', 'epost', 'notat'];

export const hentKunder = (sok = '', grense = 500) => rpc('radon_kunder', { p_firma: F(), p_sok: sok || null, p_grense: grense });
export async function hentKunde(id) {
  const [k] = await rpc('radon_kunde', { p_firma: F(), p_id: id });
  return k ?? null;
}

/**
 * Ny kunde (grunnlag null) eller lagre bare feltene som er endret fra `grunnlag`.
 * Har en annen endret kunden i mellomtiden (409), flettes det per felt: andres endringer i andre felt beholdes,
 * våre endringer vinner i felt begge har endret (nyeste vinner). Gir { rad, flettet }.
 */
export async function lagreKunde(grunnlag, verdier) {
  if (!grunnlag) {
    const [rad] = await rpc('radon_lagre_kunde', { p_firma: F(), p_id: crypto.randomUUID(), p_felt: verdier, p_versjon: null });
    return { rad, flettet: false };
  }
  const { ny, felt } = brukEndringer(grunnlag, verdier);
  if (!felt.length) return { rad: grunnlag, flettet: false };
  const send = (rad, versjon) => rpc('radon_lagre_kunde', {
    p_firma: F(), p_id: grunnlag.id, p_felt: Object.fromEntries(felt.map((f) => [f, rad[f]])), p_versjon: versjon,
  });
  try {
    const [rad] = await send(ny, grunnlag.versjon);
    return { rad, flettet: false };
  } catch (e) {
    if (!(e instanceof ApiFeil && e.kode === 'PT409' && e.message === 'versjon')) throw e;
    const fersk = await hentKunde(grunnlag.id);
    if (!fersk) throw e;
    const { rad: flettet } = flettKonflikt(grunnlag, ny, fersk, felt);
    const [rad] = await send(flettet, fersk.versjon);
    return { rad, flettet: true };
  }
}

export const slettKunde = (id) => rpc('radon_slett_kunde', { p_firma: F(), p_id: id });

// ---------------------------------------------------------------- avtaler

export async function hentAvtaler(fra, til, { kunde = null, bareMine = false } = {}) {
  const rader = await rpc('radon_avtaler', {
    p_firma: F(), p_fra: fra.toISOString(), p_til: til.toISOString(), p_kunde: kunde, p_bare_mine: bareMine,
  });
  return rader.map(medDatoer);
}

/** Feil når avtalen overlapper en annen for samme montør. `annen` = den andre avtalen. */
export class Dobbeltbooking extends Error {
  constructor(annen) { super('dobbeltbooking'); this.annen = annen; }
}

const tilServer = (felt) => {
  const ut = { ...felt };
  for (const k of ['start', 'slutt']) if (ut[k] instanceof Date) ut[k] = ut[k].toISOString();
  return ut;
};

/**
 * Ny avtale (gammel null) eller endring. Kaster Dobbeltbooking når serveren finner overlapp og tillat er false.
 * Ved 409 versjon (en annen har endret avtalen): hent fersk og send feltene våre på nytt.
 */
export async function hentAvtale(id) {
  const [a] = await rpc('radon_avtale', { p_firma: F(), p_id: id });
  return a ? medDatoer(a) : null;
}

export async function lagreAvtale(gammel, felt, { tillat = false, forsok = 0 } = {}) {
  const send = (versjon) => rpc('radon_lagre_avtale', {
    p_firma: F(), p_id: gammel?.id ?? crypto.randomUUID(), p_felt: tilServer(felt), p_versjon: versjon, p_tillat_konflikt: tillat,
  });
  try {
    const [rad] = await send(gammel?.versjon ?? null);
    return medDatoer(rad);
  } catch (e) {
    if (e instanceof ApiFeil && e.kode === 'PT409' && e.message === 'dobbeltbooking') {
      const d = e.detaljer ?? {};
      throw new Dobbeltbooking({ ...d, start: new Date(d.start), slutt: new Date(d.slutt) });
    }
    if (gammel && forsok < 2 && e instanceof ApiFeil && e.kode === 'PT409' && e.message === 'versjon') {
      const fersk = await hentAvtale(gammel.id);
      if (!fersk) throw e;
      return lagreAvtale(fersk, felt, { tillat, forsok: forsok + 1 });
    }
    throw e;
  }
}

export const slettAvtale = (a) => rpc('radon_slett_avtale', { p_firma: F(), p_id: a.id, p_versjon: a.versjon });
export const merkFerdig = (a, ferdig) => rpc('radon_merk_ferdig', { p_firma: F(), p_id: a.id, p_ferdig: ferdig });

// ---------------------------------------------------------------- prisliste og tilbud

export const hentPrisliste = () => rpc('radon_prisliste', { p_firma: F() });
export const eksempelPrisliste = () => rpc('radon_eksempel_prisliste', { p_firma: F() });
export async function lagrePrisvare(gammel, felt) {
  const [rad] = await rpc('radon_lagre_prisvare', { p_firma: F(), p_id: gammel?.id ?? crypto.randomUUID(), p_felt: felt, p_versjon: gammel?.versjon ?? null });
  return rad;
}

export const hentTilbudListe = () => rpc('radon_tilbud_liste', { p_firma: F() });
/** Godtatte tilbud som ikke er satt opp i kalenderen ennå. */
export const hentGodtatte = () => rpc('radon_godtatte_tilbud', { p_firma: F() });
export async function hentTilbud(id) {
  const [t] = await rpc('radon_tilbud', { p_firma: F(), p_id: id });
  return t ?? null;
}

/**
 * Nytt tilbud (gammel null) eller lagre bare feltene som er endret (kunde_id, linjer, notat, gyldig_til).
 * 409 (en annen har endret utkastet): hent fersk og send våre endrede felt på nytt.
 */
export async function lagreTilbud(gammel, felt, forsok = 0) {
  try {
    const [rad] = await rpc('radon_lagre_tilbud', { p_firma: F(), p_id: gammel?.id ?? crypto.randomUUID(), p_felt: felt, p_versjon: gammel?.versjon ?? null });
    return rad;
  } catch (e) {
    if (gammel && forsok < 2 && e instanceof ApiFeil && e.kode === 'PT409' && e.message === 'versjon') {
      const fersk = await hentTilbud(gammel.id);
      if (!fersk) throw e;
      return lagreTilbud(fersk, felt, forsok + 1);
    }
    throw e;
  }
}

export async function sendTilbud(t) {
  const [rad] = await rpc('radon_send_tilbud', { p_firma: F(), p_id: t.id, p_versjon: t.versjon });
  return rad;
}
export const forkastTilbud = (t) => rpc('radon_forkast_tilbud', { p_firma: F(), p_id: t.id, p_versjon: t.versjon });
export async function tilbudIKalender(t, avtaleId) {
  const [rad] = await rpc('radon_tilbud_i_kalender', { p_firma: F(), p_id: t.id, p_avtale: avtaleId });
  return rad;
}

// ---------------------------------------------------------------- arkiv, sjekklister og bilder (etappe 3)

/** Kundelista med søk (også i notat), antall bilder og sluttkontroller, evt. bare kunder med ferdige jobber. */
export const hentArkiv = (sok = '', ferdige = false) => rpc('radon_arkiv', { p_firma: F(), p_sok: sok || null, p_ferdige: ferdige, p_grense: 500 });

/** Firmaets maler { sluttkontroll: {aktiv, punkter, felt, versjon}, befaring: … }. Hentes på nytt hvert 5. minutt. */
let maler = null; let malerTid = 0;
export async function hentMaler({ fersk = false } = {}) {
  if (fersk || !maler || Date.now() - malerTid > 300_000 || maler.firma !== F()) {
    maler = { firma: F(), ...(await rpc('radon_sjekkmaler', { p_firma: F() })) };
    malerTid = Date.now();
  }
  return maler;
}
export const glemMaler = () => { maler = null; };

/** Admin lagrer felt i malen (aktiv, punkter, felt). 409: hent fersk og send våre felt på nytt. */
export async function lagreMal(slag, gammel, felt, forsok = 0) {
  try {
    const rad = await rpc('radon_lagre_sjekkmal', { p_firma: F(), p_slag: slag, p_felt: felt, p_versjon: gammel?.versjon ?? null });
    maler = null;
    return rad;
  } catch (e) {
    if (forsok < 2 && e instanceof ApiFeil && e.kode === 'PT409' && e.message === 'versjon') {
      const fersk = (await hentMaler({ fersk: true }))[slag];
      return lagreMal(slag, fersk, felt, forsok + 1);
    }
    throw e;
  }
}

export const hentSjekklister = ({ avtale = null, kunde = null }) => rpc('radon_sjekklister', { p_firma: F(), p_avtale: avtale, p_kunde: kunde });

/**
 * Lagrer bare det som er endret (kropp fra sjekklogikk.endringer). 409 (en annen har lagret samtidig): hent fersk,
 * legg våre endringer oppå og send på nytt (flett(...) gir ny kropp). Gir { rad, flettet }.
 */
export async function lagreSjekkliste(grunnlag, kropp, flett, forsok = 0) {
  try {
    const [rad] = await rpc('radon_lagre_sjekkliste', { p_firma: F(), p_avtale: grunnlag.avtale_id, p_slag: grunnlag.slag, p_felt: kropp, p_versjon: grunnlag.versjon ?? null });
    return { rad, flettet: forsok > 0 };
  } catch (e) {
    if (forsok < 2 && e instanceof ApiFeil && e.kode === 'PT409' && e.message === 'versjon') {
      const [fersk] = (await hentSjekklister({ avtale: grunnlag.avtale_id })).filter((s) => s.slag === grunnlag.slag);
      if (!fersk) throw e;
      return lagreSjekkliste(fersk, flett(fersk), flett, forsok + 1);
    }
    throw e;
  }
}

/** Fullfør (begrunnelse null) eller hopp over med begrunnelse. Sluttkontroll: avtalen blir ferdig samtidig. */
export async function fullforSjekkliste(avtaleId, slag, begrunnelse = null) {
  const [rad] = await rpc('radon_fullfor_sjekkliste', { p_firma: F(), p_avtale: avtaleId, p_slag: slag, p_begrunnelse: begrunnelse });
  return rad;
}

export const hentBilder = ({ kunde = null, avtale = null }) => rpc('radon_bilder', { p_firma: F(), p_kunde: kunde, p_avtale: avtale });
export const skjulBilde = (id) => rpc('radon_skjul_bilde', { p_firma: F(), p_id: id });

/** Nytt bilde: raden først, så fila, så «klar». blob = ferdig nedskalert JPEG uten EXIF. */
export async function leggInnBilde({ kunde, avtale = null, blob, bredde, hoyde }) {
  const id = crypto.randomUUID();
  const sti = await rpc('radon_nytt_bilde', { p_firma: F(), p_id: id, p_kunde: kunde, p_avtale: avtale, p_bredde: bredde, p_hoyde: hoyde, p_bytes: blob.size });
  // Dårlig dekning (kjeller): prøv opplasting og «klar» én gang til med samme id. Fila kan ha kommet fram selv om
  // svaret ble borte – da avvises ny opplasting (finnes), og «klar» avgjør.
  try { await lastOppFil(sti, blob); } catch (e) {
    try { await lastOppFil(sti, blob); } catch { /* finnes kanskje allerede: «klar» sjekker */ }
    try { await rpc('radon_bilde_klar', { p_firma: F(), p_id: id }); return { id, sti }; } catch { throw e; }
  }
  try { await rpc('radon_bilde_klar', { p_firma: F(), p_id: id }); } catch { await rpc('radon_bilde_klar', { p_firma: F(), p_id: id }); }
  return { id, sti };
}

// ---------------------------------------------------------------- oversikt (admin), avvik og eksport (etappe 4)

const tidsrom_ = (fra, til) => ({ p_fra: fra.toISOString(), p_til: til.toISOString() });
export const hentOversikt = (fra, til) => rpc('radon_oversikt', { p_firma: F(), ...tidsrom_(fra, til) });
export const hentOversiktListe = (fra, til, del, type = null, status = null) => rpc('radon_oversikt_liste', {
  p_firma: F(), ...tidsrom_(fra, til), p_del: del, p_type: type, p_status: status,
});

export const hentAvvik = (status = null) => rpc('radon_avvik_liste', { p_firma: F(), p_status: status });
export const lukkAvvik = (v, tiltak) => rpc('radon_lukk_avvik', { p_firma: F(), p_id: v.id, p_tiltak: tiltak, p_versjon: v.versjon }).then((r) => r[0]);

/**
 * Meld avvik. forsok = { id } lages av den som kaller og brukes igjen ved nytt trykk (nettbrudd): samme id gir samme
 * avvik på serveren, og bare bildet prøves på nytt. bilde = { blob } (ferdig nedskalert JPEG uten EXIF) eller null.
 */
export async function meldAvvik(forsok, { tekst, kunde = null, avtale = null, bilde = null }) {
  const [v] = await rpc('radon_meld_avvik', {
    p_firma: F(), p_id: forsok.id, p_tekst: tekst, p_kunde: kunde, p_avtale: avtale, p_bilde_bytes: bilde ? bilde.blob.size : null,
  });
  forsok.meldt = true;
  if (bilde && !v.bilde_sti) {
    const sti = `${F()}/avvik/${forsok.id}.jpg`;
    try { await lastOppFil(sti, bilde.blob); } catch (e) {
      if (e?.status !== 409) throw e; // finnes allerede (forrige forsøk kom fram): «klar» avgjør
    }
    await rpc('radon_avvik_bilde_klar', { p_firma: F(), p_id: forsok.id });
  }
  return v;
}

export const hentEksport = () => rpc('radon_eksport', { p_firma: F() });
