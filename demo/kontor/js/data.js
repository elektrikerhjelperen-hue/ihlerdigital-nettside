// Dataene på siden: kunder, oppgaver, tildelinger og medlemmer for én bedrift – bare i minnet.
// Leser og skriver de samme radene som appene (SYNK-FORMAT.md, S3 + E1). Ingen nye tabeller.
import { kall, rpc, sendPush, pushVenterNaa, ApiFeil } from './api.js';
import {
  klone, lik, hentSti, settSti, brukEndringer, patchKropp, flettSamtidig, NOTATFELT, SAMTIDIG_MERKE, sekunder, fraSekunder, dagStart,
} from './flett.js';

// K6: bare kolonnene som trengs, aldri adgangskoder. Rom, kursfortegnelser, besøk og beregninger hentes (bare lesing) i appdata.js
// med KOLONNER_APP (jobb 1166); her aldri rom_id/besok_id på oppgavene.
// Jobb 1135 (pilot): bilder/PDF på kunden (ikke rommenes bilder) og bedriftens skjema (maler, utfyllinger, svar).
export const KOLONNER = {
  kunde: 'id,navn,adresse,telefon,epost,notater,data,versjon,slettet_tid,endret_tid',
  oppgave: 'id,kunde_id,tekst,ferdig,data,versjon,slettet_tid,endret_tid',
  oppgave_tildeling: 'oppgave_id,medlem_id,status,status_tid,tildelt_tid,frigjort_fra,frigjort_tid,frigjort_sett_tid,versjon,endret_tid',
  bilde: 'id,kunde_id,mappe_id,fil_sti,storrelse,sjekksum,miniatyr_sti,tatt_tid,data,versjon,slettet_tid,endret_tid',
  // Jobb 1192: bildemappene (navn og mappe i mappe), bare til å gruppere kundens bilder.
  mappe: 'id,kunde_id,overmappe_id,navn,versjon,slettet_tid,endret_tid',
  sjekkliste_mal: 'id,navn,beskrivelse,punkter,startmal,laget_av,laget_tid,versjon,slettet_tid,endret_tid',
  sjekkliste_utfylling: 'id,mal_id,tittel,punkter,kunde_id,sted,oppgave_id,status,krever_godkjenning,levert_av,levert_tid,godkjent_av,godkjent_tid,godkjent_merknad,laget_av,laget_tid,versjon,slettet_tid,endret_tid',
  sjekkliste_svar: 'utfylling_id,punkt_id,svar,kommentar,bilder,svart_av,enhet_tid,versjon,endret_tid',
};
const NOKKEL = { kunde: 'id', oppgave: 'id', oppgave_tildeling: 'oppgave_id', bilde: 'id', mappe: 'id', sjekkliste_mal: 'id', sjekkliste_utfylling: 'id', sjekkliste_svar: 'utfylling_id,punkt_id' };
const radNokkel = (tabell, r) => (tabell === 'sjekkliste_svar' ? `${r.utfylling_id}/${r.punkt_id}` : r[NOKKEL[tabell]]);
// Ekstra filter per tabell: bare kundens egne bilder (ikke rommenes).
const FILTER = { bilde: '&kunde_id=not.is.null' };
const HAR_SLETTET = new Set(['kunde', 'oppgave', 'bilde', 'mappe', 'sjekkliste_mal', 'sjekkliste_utfylling']);
export const ANGRE_DAGER = 30;
export const HENT_HVERT_MS = 15_000; // K2: endringer fra montørene vises innen 60 s

export const lager = {
  bedrift: null, // { id, navn }
  tilgang: null, // svaret fra min_tilgang
  kanEndre: false,
  kanSlette: false,
  erInstallator: false,
  kunder: new Map(),
  oppgaver: new Map(),
  tildeling: new Map(), // oppgave_id → rad
  bilder: new Map(), // bilde-id → rad (bare kundens bilder)
  mapper: new Map(), // mappe-id → rad (bildemappene, jobb 1192)
  maler: new Map(), // sjekkliste_mal
  utfyllinger: new Map(), // sjekkliste_utfylling
  svar: new Map(), // «utfylling/punkt» → sjekkliste_svar
  navn: new Map(), // bruker_id → navn (sjekkliste_navn)
  epostNavn: new Map(), // bruker_id → e-post før @ (medlemsliste), reserve for navn
  nivaa: {}, // område → nivå (min_tilgang)
  medlemmer: [], // [{ medlem_id, navn, rolle, aktiv, er_meg }]
  markor: {},
  sistHentet: null,
  hentFeilet: false, // siste henting feilet (før første lykkes: feilmelding i tomme lister)
  hentStart: null, // når første henting startet (ms)
  harHentet: false,
};

const lyttere = new Set();
export function vedEndring(fn) { lyttere.add(fn); return () => lyttere.delete(fn); }
function varsle() { for (const fn of lyttere) { try { fn(); } catch (e) { console.error(e); } } }

export function tom() {
  lager.bedrift = null; lager.tilgang = null; lager.kanEndre = false; lager.kanSlette = false; lager.erInstallator = false;
  lager.kunder.clear(); lager.oppgaver.clear(); lager.tildeling.clear(); lager.medlemmer = []; lager.markor = {}; lager.harHentet = false; lager.sistHentet = null; lager.hentFeilet = false; lager.hentStart = null;
  lager.bilder.clear(); lager.mapper.clear(); lager.maler.clear(); lager.utfyllinger.clear(); lager.svar.clear(); lager.navn.clear(); lager.epostNavn.clear(); lager.nivaa = {};
}

// ---------------------------------------------------------------- tilgang (K5)

export const ROLLER_INN = new Set(['installator', 'kontor']);
const NIVAA = ['ingen', 'se', 'foreslaa', 'endre', 'full'];
const nivaa = (n) => Math.max(0, NIVAA.indexOf(n));
/** Har jeg minst nivået `n` på området (avhukingslista)? */
export const harNivaa = (omraade, n) => nivaa(lager.nivaa?.[omraade]) >= nivaa(n);
function settTilgang(t) {
  lager.tilgang = t;
  lager.nivaa = t.nivaa ?? {};
  lager.erInstallator = t.rolle === 'installator';
  lager.kanEndre = t.kan_skrive !== false && nivaa(t.nivaa?.kunder) >= nivaa('endre');
  // Sletting (myk) bare for installatøren (bakgrunn §3), og serveren krever Full.
  lager.kanSlette = lager.erInstallator && lager.kanEndre && nivaa(t.nivaa?.kunder) >= nivaa('full');
  lager.kanSkrive = t.kan_skrive !== false;
}

/** Bedriftene der denne kontoen får bruke nettsiden. Gir { bedrifter, andre } (andre = medlem, men feil rolle). */
export async function mineBedrifter() {
  const liste = (await rpc('mine_medlemskap')) ?? [];
  const aktive = liste.filter((m) => m.status === 'aktiv' && !m.bedrift_slettet_tid && m.bedrift_navn);
  return {
    bedrifter: aktive.filter((m) => ROLLER_INN.has(m.rolle)),
    andre: aktive.filter((m) => !ROLLER_INN.has(m.rolle)),
  };
}

/** Ny sjekk mens siden er åpen (rolle byttet / fjernet). Gir false når tilgangen er borte. */
export async function sjekkTilgangIgjen() {
  if (!lager.bedrift) return false;
  const t = await rpc('min_tilgang', { p_bedrift: lager.bedrift.id });
  if (!t || t.status !== 'aktiv' || !ROLLER_INN.has(t.rolle) || nivaa(t.nivaa?.kunder) < nivaa('se')) return false;
  settTilgang(t);
  return true;
}

/** Sjekker tilgangen på serveren før noen kundedata hentes. Kaster ApiFeil(403) uten tilgang. */
export async function velgBedrift(m) {
  const t = await rpc('min_tilgang', { p_bedrift: m.bedrift_id });
  if (!t || t.status !== 'aktiv' || !ROLLER_INN.has(t.rolle) || nivaa(t.nivaa?.kunder) < nivaa('se')) {
    throw new ApiFeil(403, 'ingen_tilgang', 'Ingen tilgang');
  }
  tom();
  lager.bedrift = { id: m.bedrift_id, navn: m.bedrift_navn };
  settTilgang(t);
}

// ---------------------------------------------------------------- henting

const KART = {
  kunde: () => lager.kunder, oppgave: () => lager.oppgaver, oppgave_tildeling: () => lager.tildeling, bilde: () => lager.bilder, mappe: () => lager.mapper,
  sjekkliste_mal: () => lager.maler, sjekkliste_utfylling: () => lager.utfyllinger, sjekkliste_svar: () => lager.svar,
};
const antallMerker = (t) => String(t ?? '').split(SAMTIDIG_MERKE).length - 1;
function bruk(tabell, rad) {
  const kart = KART[tabell]();
  const id = radNokkel(tabell, rad);
  const har = kart.get(id);
  if (har && har.versjon > rad.versjon) return false;
  if (har && har.versjon === rad.versjon && lik(har, rad)) return false;
  kart.set(id, rad);
  return true;
}

async function hentTabell(tabell, forste) {
  const b = lager.bedrift.id;
  const fra = lager.markor[tabell];
  let filter = `bedrift_id=eq.${b}${FILTER[tabell] ?? ''}`;
  if (fra) filter += `&endret_tid=gte.${encodeURIComponent(new Date(new Date(fra).getTime() - 5000).toISOString())}`;
  else if (forste && HAR_SLETTET.has(tabell)) {
    // Første henting: ikke rader som ble slettet for mer enn 30 dager siden.
    const grense = new Date(Date.now() - ANGRE_DAGER * 864e5).toISOString();
    filter += `&or=(slettet_tid.is.null,slettet_tid.gt.${encodeURIComponent(grense)})`;
  }
  let endret = false;
  let maks = fra ?? null;
  for (let side = 0; side < 100; side++) {
    const rader = await kall('GET',
      `/rest/v1/${tabell}?select=${KOLONNER[tabell]}&${filter}&order=endret_tid.asc,${NOKKEL[tabell].split(',').map((k) => `${k}.asc`).join(',')}&limit=1000&offset=${side * 1000}`);
    for (const r of rader) {
      const har = NOTATFELT[tabell] && !forste ? KART[tabell]().get(radNokkel(tabell, r)) : null;
      const for_ = har ? hentSti(har, NOTATFELT[tabell]) ?? '' : null;
      if (bruk(tabell, r)) {
        endret = true;
        // Jobb 1515: en annen lagret samtidig med deg, og begge tekstene ble tatt vare på i notatet: si fra her også.
        if (for_ != null && antallMerker(hentSti(r, NOTATFELT[tabell])) > antallMerker(for_)) {
          globalThis.dispatchEvent?.(new CustomEvent('samtidig-annen', { detail: { tabell, id: r.id } }));
        }
      }
      if (!maks || r.endret_tid > maks) maks = r.endret_tid;
    }
    if (rader.length < 1000) break;
  }
  if (maks) lager.markor[tabell] = maks;
  return endret;
}

export async function hentMedlemmer() {
  const svar = await rpc('tildeling_medlemmer', { p_bedrift: lager.bedrift.id });
  // Visningsnavn, ellers delen av e-posten før @ (som appen). tildeling_medlemmer gir aldri e-post: den hentes
  // fra medlemsliste (krever Medlemmer: Se; uten tilgang står bare navn/«Uten navn» igjen).
  const epostFra = new Map();
  // Jobb 1773: epostNavn gjelder bare dem som er med nå (en fjernet blir «Tidligere ansatt» i avvikene). Alle har navn: tom.
  if (!(svar?.medlemmer ?? []).some((m) => !m.navn)) lager.epostNavn.clear();
  else {
    try {
      const liste = await rpc('medlemsliste', { p_bedrift: lager.bedrift.id });
      lager.epostNavn.clear();
      for (const m of liste?.medlemmer ?? []) {
        const e = String(m.epost ?? '').split('@')[0].trim();
        if (e) { epostFra.set(m.medlem_id, e); if (m.bruker_id) lager.epostNavn.set(m.bruker_id, e); }
      }
    } catch { /* uten tilgang: faller tilbake til «Uten navn» */ }
  }
  const ny = (svar?.medlemmer ?? []).map((m) => ({ ...m, navn: m.navn || epostFra.get(m.medlem_id) || 'Uten navn' }));
  const endret = !lik(ny, lager.medlemmer);
  lager.medlemmer = ny;
  return endret;
}

// Bilder og skjema: mangler tabellen på serveren (eldre server), vises bare ingenting – oppgavene virker som før.
const mangler = new Set();
async function hentValgfri(tabell, forste) {
  if (mangler.has(tabell)) return false;
  try { return await hentTabell(tabell, forste); } catch (e) {
    if (e.status === 404 || e.kode === 'PGRST205' || e.kode === '42P01') { mangler.add(tabell); return false; }
    // Annen feil (nett, 5xx, tilgang): kunder og oppgaver skal likevel vises. Prøves igjen neste runde (markøren er uendret).
    if (e.status === 401) throw e;
    console.warn(`Henting av ${tabell} feilet`, e.status ?? '', e.kode ?? '');
    return false;
  }
}

async function hentNavn() {
  try {
    const liste = (await rpc('sjekkliste_navn', { p_bedrift: lager.bedrift.id })) ?? [];
    for (const n of liste) if (n?.bruker_id) lager.navn.set(n.bruker_id, n.navn || lager.epostNavn.get(n.bruker_id) || 'Uten navn');
  } catch { /* bare navn i skjema-visningen */ }
  return false;
}

let henter = null;
/** Henter alt som er endret siden sist (første gang: alt). Rekkefølge som appen: kunde, oppgave, tildeling. */
export function hentEndringer({ medlemmer = false } = {}) {
  if (henter) return henter;
  henter = (async () => {
    const forste = !lager.harHentet;
    if (forste && !lager.hentStart) lager.hentStart = Date.now();
    let endret = false;
    try {
    if (forste || medlemmer) endret = (await hentMedlemmer()) || endret;
    endret = (await hentTabell('kunde', forste)) || endret;
    endret = (await hentTabell('oppgave', forste)) || endret;
    endret = (await hentTabell('oppgave_tildeling', forste)) || endret;
    if (harNivaa('bilder', 'se')) {
      endret = (await hentValgfri('mappe', forste)) || endret;
      endret = (await hentValgfri('bilde', forste)) || endret;
    }
    if (harNivaa('kontroller', 'se')) {
      if (forste || medlemmer) endret = (await hentNavn()) || endret;
      for (const t of ['sjekkliste_mal', 'sjekkliste_utfylling', 'sjekkliste_svar']) endret = (await hentValgfri(t, forste)) || endret;
    }
    lager.sistHentet = new Date();
    lager.harHentet = true;
    lager.hentFeilet = false;
    if (endret || forste) varsle();
    if (pushVenterNaa()) sendPush({ nyttForsok: true }); // B3: varselet som ikke gikk sist, prøves én gang til
    return endret;
    } catch (e) { lager.hentFeilet = true; throw e; }
  })().finally(() => { henter = null; });
  return henter;
}

async function hentEn(tabell, id) {
  const rader = await kall('GET',
    `/rest/v1/${tabell}?select=${KOLONNER[tabell]}&${NOKKEL[tabell]}=eq.${id}&bedrift_id=eq.${lager.bedrift.id}`);
  return rader?.[0] ?? null;
}

// ---------------------------------------------------------------- utledet

export function montor(medlemId) {
  return lager.medlemmer.find((m) => m.medlem_id === medlemId) ?? null;
}

/** Status for visning: { kode: 'aapen'|'tatt'|'ferdig', navn, tid } */
export function status(o) {
  const t = lager.tildeling.get(o.id);
  if (o.ferdig) return { kode: 'ferdig', navn: null, tid: fraSekunder(o.data?.utfort) };
  if (t?.status === 'ferdig') return { kode: 'ferdig', navn: montor(t.medlem_id)?.navn ?? null, tid: t.status_tid ? new Date(t.status_tid) : null };
  if (t?.medlem_id && t.status === 'tatt') return { kode: 'tatt', navn: montor(t.medlem_id)?.navn ?? null, tid: t.status_tid ? new Date(t.status_tid) : null };
  return { kode: 'aapen', navn: null, tid: null };
}

export const erFerdig = (o) => status(o).kode === 'ferdig';
export const tildeltTil = (o) => lager.tildeling.get(o.id)?.medlem_id ?? null;
export const frist = (o) => fraSekunder(o.data?.frist);
export const synlig = (r) => !r.slettet_tid;
export const frigjort = (o) => {
  const t = lager.tildeling.get(o.id);
  return !!(t && !t.medlem_id && t.frigjort_fra && !t.frigjort_sett_tid);
};

export function aapneOppgaver() {
  return [...lager.oppgaver.values()].filter((o) => synlig(o) && !erFerdig(o));
}

export function antallAapne(kundeId) {
  let n = 0;
  for (const o of lager.oppgaver.values()) if (o.kunde_id === kundeId && synlig(o) && !erFerdig(o)) n++;
  return n;
}

// ---------------------------------------------------------------- lagring

function nyId() { return crypto.randomUUID().toLowerCase(); }

/**
 * Fast id per forsøk (jobb 1516, M3): trykker Karl Lagre en gang til fordi svaret ble borte, skal samme innhold gi samme id,
 * så serveren ikke lager en ny rad. Lyktes det (`forsoksIdFerdig`), får neste like innhold ny id (to like kunder på ekte er lov).
 */
const forsok = new Map();
export function forsoksId(slag, innhold) {
  const nokkel = JSON.stringify(innhold);
  const f = forsok.get(slag);
  if (f && f.nokkel === nokkel) return f.id;
  const id = nyId();
  forsok.set(slag, { nokkel, id });
  return id;
}
export const forsoksIdFerdig = (slag) => { forsok.delete(slag); };

async function sett(tabell, rad) {
  // ignore-duplicates: finnes id-en fra før (forrige forsøk kom fram, svaret ble borte), lages ingen ny rad, og den eksisterende hentes.
  const svar = await kall('POST', `/rest/v1/${tabell}?on_conflict=id&select=${KOLONNER[tabell]}`, {
    kropp: rad,
    hoder: { Prefer: 'resolution=ignore-duplicates,return=representation' },
  });
  const r = svar?.[0] ?? await hentEn(tabell, rad.id);
  if (r) { bruk(tabell, r); varsle(); }
  return r;
}

async function patch(tabell, id, kropp) {
  const svar = await kall('PATCH', `/rest/v1/${tabell}?id=eq.${id}&bedrift_id=eq.${lager.bedrift.id}&select=${KOLONNER[tabell]}`, {
    kropp,
    hoder: { Prefer: 'return=representation' },
  });
  return svar?.[0] ?? null;
}

/** Rader der lagringen tok vare på en annens samtidige tekst (jobb 1515): kalleren viser det i stedet for «Lagret». */
const samtidigRader = new WeakMap();
/** Feltene der en annen hadde skrevet noe annet samtidig (begge tekstene er beholdt), eller null. */
export const samtidigEndret = (rad) => (rad && samtidigRader.get(rad)) || null;

/**
 * Lagrer endringer ({ 'tekst': …, 'data.frist': … }) på én rad med versjonssjekk.
 * `ved` (jobb 1515, M1) = verdiene feltene hadde da brukeren begynte å skrive ({ sti: verdi }). Har en annen lagret noe annet
 * siden (også når bakgrunnshentingen har hentet det inn i minnet), er det en samtidig endring: begge tekstene beholdes i
 * samme rad (`flettSamtidig`), aldri stille overskriving og aldri en hel kopi av kunden/jobben (M2).
 * 409 → hent på nytt og flett på samme måte. K8: alt nettsiden ikke endrer, også ukjente felt i `data`, blir som det var.
 */
async function endre(tabell, id, endringer, { ved = null } = {}) {
  const kart = tabell === 'kunde' ? lager.kunder : lager.oppgaver;
  let grunnlag = kart.get(id);
  if (!grunnlag) throw new Error('Fant ikke raden');
  let { ny, felt } = brukEndringer(grunnlag, endringer);
  if (!felt.length) return grunnlag;
  const samtidig = new Set();
  // Det brukeren så da hen begynte: raden i minnet, med feltverdiene fra da feltet ble åpnet.
  if (ved) {
    const start = klone(grunnlag);
    for (const [sti, v] of Object.entries(ved)) if (sti in endringer) settSti(start, sti, v);
    const f = flettSamtidig(tabell, start, grunnlag, ny, felt);
    ny = f.rad; felt = f.felt; f.samtidig.forEach((x) => samtidig.add(x));
  }
  // Merket legges på en egen kopi, aldri på raden i lageret (ellers ville en senere lagring uten endring også fått meldingen).
  const ferdig = (r) => { if (!samtidig.size || !r) return r; const k = { ...r }; samtidigRader.set(k, [...samtidig]); return k; };
  for (let forsok = 0; forsok < 4; forsok++) {
    try {
      const r = await patch(tabell, id, patchKropp(ny, felt, grunnlag.versjon));
      if (!r) throw new ApiFeil(404, 'borte', tabell === 'kunde' ? 'Kunden finnes ikke lenger.' : 'Oppgaven finnes ikke lenger.');
      bruk(tabell, r); varsle();
      return ferdig(r);
    } catch (e) {
      if (e.status !== 409) throw e;
      const fersk = await hentEn(tabell, id);
      if (!fersk) throw new ApiFeil(404, 'borte', 'Raden finnes ikke lenger.');
      const slettetDer = !!fersk.slettet_tid && !('slettet_tid' in endringer);
      // Allerede slettet (av en annen) da vi slettet: ferdig.
      if (fersk.slettet_tid && endringer.slettet_tid) { bruk(tabell, fersk); varsle(); return fersk; }
      // Huket av begge steder: samme resultat, tidspunktet for «utført» er ikke en konflikt.
      if ('ferdig' in endringer && lik(fersk.ferdig, ny.ferdig)) felt = felt.filter((s) => s !== 'ferdig' && s !== 'data.utfort');
      // Samme innhold allerede (svaret ble borte, eller samme endring gjort to steder): ferdig.
      if (felt.every((s) => lik(hentSti(fersk, s), hentSti(ny, s))) && !slettetDer) {
        bruk(tabell, fersk); varsle(); return ferdig(fersk);
      }
      const f = flettSamtidig(tabell, grunnlag, fersk, ny, felt);
      f.samtidig.forEach((x) => samtidig.add(x));
      // Slettet der, endret her: endringen vinner (som appen).
      if (slettetDer) { f.rad.slettet_tid = null; if (!f.felt.includes('slettet_tid')) f.felt.push('slettet_tid'); }
      grunnlag = fersk; ny = f.rad; felt = f.felt;
    }
  }
  throw new ApiFeil(409, 'PT409', 'Raden ble endret av andre flere ganger. Prøv igjen.');
}

// Kunder

export async function nyKunde({ navn, adresse = '', telefon = '', epost = '', notater = '' }) {
  if (!navn.trim()) throw new Error('Kunden må ha et navn.');
  const id = forsoksId('kunde', { navn, adresse, telefon, epost, notater });
  const k = await sett('kunde', {
    id, bedrift_id: lager.bedrift.id, versjon: 1, slettet_tid: null,
    navn: navn.trim(), adresse, telefon, epost, notater,
    data: { opprettet: sekunder(new Date()) },
  });
  if (k) forsoksIdFerdig('kunde');
  return k;
}

/**
 * Ny kunde med fast id (fra Tripletex, jobb 1191: samme id som appene lager). Finnes id-en fra før (også slettet), lages ingen ny.
 * Gir { rad, laget }.
 */
export async function nyKundeMedId(id, { navn, adresse = '', telefon = '', epost = '' }) {
  const har = lager.kunder.get(id) ?? await hentEn('kunde', id);
  if (har) { if (bruk('kunde', har)) varsle(); return { rad: har, laget: false }; }
  const svar = await kall('POST', `/rest/v1/kunde?on_conflict=id&select=${KOLONNER.kunde}`, {
    kropp: { id, bedrift_id: lager.bedrift.id, versjon: 1, slettet_tid: null, navn: String(navn).trim(), adresse, telefon, epost, notater: '',
      data: { opprettet: sekunder(new Date()) } },
    // Kom en annen (appen) først med samme id, lages ingenting (tomt svar), og raden hentes.
    hoder: { Prefer: 'resolution=ignore-duplicates,return=representation' },
  });
  const r = svar?.[0] ?? await hentEn('kunde', id);
  if (r) { bruk('kunde', r); varsle(); }
  return { rad: r, laget: !!svar?.[0] };
}

/** `ved` (jobb 1515): verdiene feltene hadde da brukeren begynte å skrive ({ notater: '…' }), så en annens lagring i mellomtiden oppdages. */
export function endreKunde(id, felt, ved = null) {
  const e = {};
  for (const k of ['navn', 'adresse', 'telefon', 'epost', 'notater']) if (k in felt) e[k] = String(felt[k] ?? '');
  if ('navn' in e && !e.navn.trim()) throw new Error('Kunden må ha et navn.');
  const v = ved ? Object.fromEntries(Object.keys(e).filter((k) => k in ved).map((k) => [k, String(ved[k] ?? '')])) : null;
  return endre('kunde', id, e, { ved: v });
}

export async function slettKunde(id) {
  const har = [...lager.oppgaver.values()].some((o) => o.kunde_id === id && synlig(o));
  if (har) throw new Error('Kunden har oppgaver. Flytt eller slett oppgavene først.');
  return endre('kunde', id, { slettet_tid: new Date().toISOString() });
}
export const angreSlettKunde = (id) => endre('kunde', id, { slettet_tid: null });

// Oppgaver

export async function nyOppgave({ tekst, kundeId = null, frist: f = null, notat = '', medlemId = null, liste = '', tidFra = null, tidTil = null }) {
  if (!tekst.trim()) throw new Error('Oppgaven må ha en tekst.');
  const id = forsoksId('oppgave', { tekst, kundeId, f: f ? String(f) : null, notat, medlemId, liste, tidFra, tidTil });
  const o = await sett('oppgave', {
    id, bedrift_id: lager.bedrift.id, versjon: 1, slettet_tid: null,
    kunde_id: kundeId, tekst: tekst.trim(), ferdig: false,
    data: {
      opprettet: sekunder(new Date()), notat, frist: f ? sekunder(dagStart(f)) : null,
      paminnelse: null, varselId: '', utfort: null,
      ...(liste ? { liste } : {}),
      // Kalender (format fra jobb 1178): minutter fra midnatt, bare når satt.
      ...(Number.isInteger(tidFra) ? { tidFra, tidTil: Number.isInteger(tidTil) ? tidTil : null } : {}),
    },
  });
  if (o) forsoksIdFerdig('oppgave');
  if (o && medlemId) {
    // Oppgaven er laget: feiler tildelingen, skal den ikke lages på nytt (ingen dublett ved nytt forsøk).
    try { await tildel(o.id, medlemId); } catch (e) { o.tildelFeil = e; }
  }
  return o;
}

/** `ved` (jobb 1515): { tekst, notat } slik de var da brukeren begynte å skrive i panelet. */
export function endreOppgave(id, { tekst, notat, kundeId, frist: f, liste, sjekkliste, tidFra, tidTil, tavlePlass } = {}, ved = null) {
  const e = {};
  if (tekst !== undefined) {
    if (!tekst.trim()) throw new Error('Oppgaven må ha en tekst.');
    e.tekst = tekst.trim();
  }
  if (notat !== undefined) e['data.notat'] = notat;
  if (kundeId !== undefined) e.kunde_id = kundeId || null;
  if (f !== undefined) e['data.frist'] = f ? sekunder(dagStart(f)) : null;
  // Liste og sjekkliste (jobb 1166): egne nøkler i data, appen beholder dem (ukjente nøkler huskes).
  if (liste !== undefined) e['data.liste'] = liste || null;
  if (sjekkliste !== undefined) e['data.sjekkliste'] = sjekkliste;
  // Plassen i tavlekolonnen (jobb 1452): et tall; null = ingen egen plass. Appene beholder den som ukjent nøkkel.
  if (tavlePlass !== undefined) e['data.tavlePlass'] = Number.isFinite(tavlePlass) ? tavlePlass : null;
  // Klokkeslett (kalenderen): minutter fra midnatt eller null = hele dagen. Samme nøkler som appene (jobb 1178).
  if (tidFra !== undefined) e['data.tidFra'] = Number.isInteger(tidFra) ? tidFra : null;
  if (tidTil !== undefined) e['data.tidTil'] = Number.isInteger(tidTil) ? tidTil : null;
  const v = {};
  if (ved && 'tekst' in e && ved.tekst !== undefined) v.tekst = String(ved.tekst ?? '').trim();
  if (ved && 'data.notat' in e && ved.notat !== undefined) v['data.notat'] = String(ved.notat ?? '');
  return endre('oppgave', id, e, { ved: Object.keys(v).length ? v : null });
}

/** Huk av / gjenåpne. Setter også tildelingen (montørens app viser da Ferdig/Åpen). */
export async function settFerdig(id, ferdig) {
  const r = await endre('oppgave', id, { ferdig, 'data.utfort': ferdig ? sekunder(new Date()) : null });
  const t = lager.tildeling.get(id);
  if (t?.medlem_id) {
    if (ferdig && t.status !== 'ferdig') await settStatus(id, 'ferdig');
    if (!ferdig && t.status === 'ferdig') await settStatus(id, 'aapen');
  }
  return r;
}

export const slettOppgave = (id) => endre('oppgave', id, { slettet_tid: new Date().toISOString() });
export const angreSlettOppgave = (id) => endre('oppgave', id, { slettet_tid: null });

// Tildeling (E1)

export async function tildel(oppgaveId, medlemId) {
  for (let forsok = 0; forsok < 2; forsok++) {
    const t = lager.tildeling.get(oppgaveId);
    if ((t?.medlem_id ?? null) === (medlemId ?? null)) return t ?? null;
    try {
      const r = await rpc('tildel_oppgave', { p_oppgave: oppgaveId, p_medlem: medlemId, p_versjon: t?.versjon ?? null });
      if (r) bruk('oppgave_tildeling', r);
      varsle();
      if (medlemId) sendPush(); // varselet uten oppgavetekst sendes av serveren (K1)
      return r;
    } catch (e) {
      // K2 (jobb 1516): svaret ble borte (ingen statuskode). Kom tildelingen fram, er den gjort: ikke meld feil.
      if (!e.status) {
        const fersk = await hentEn('oppgave_tildeling', oppgaveId).catch(() => null);
        if (fersk && (fersk.medlem_id ?? null) === (medlemId ?? null)) { bruk('oppgave_tildeling', fersk); varsle(); if (medlemId) sendPush(); return fersk; }
        throw e;
      }
      if (e.status !== 409 || forsok) throw e;
      const fersk = await hentEn('oppgave_tildeling', oppgaveId);
      if (fersk) lager.tildeling.set(oppgaveId, fersk); else lager.tildeling.delete(oppgaveId);
    }
  }
  return null;
}

export async function settStatus(oppgaveId, ny) {
  for (let forsok = 0; forsok < 2; forsok++) {
    const t = lager.tildeling.get(oppgaveId);
    if (!t) return null;
    if (t.status === ny) return t;
    try {
      const r = await rpc('sett_tildeling_status', { p_oppgave: oppgaveId, p_status: ny, p_versjon: t.versjon });
      if (r) bruk('oppgave_tildeling', r);
      varsle();
      return r;
    } catch (e) {
      if (e.status !== 409 || forsok) throw e;
      const fersk = await hentEn('oppgave_tildeling', oppgaveId);
      if (fersk) lager.tildeling.set(oppgaveId, fersk);
    }
  }
  return null;
}

/** Installatøren har sett «ikke tildelt lenger» (E1 kvitter_frigjort). */
export async function kvitterFrigjort() {
  await rpc('kvitter_frigjort', { p_bedrift: lager.bedrift.id });
  await hentEndringer();
}

/** Rad fra en RPC (skjema): inn i lageret og tegn på nytt. */
export function brukRad(tabell, rad) {
  if (!rad || typeof rad !== 'object') return rad;
  // Bare kolonnene nettsiden leser (RPC-ene svarer med hele raden).
  const ren = Object.fromEntries(KOLONNER[tabell].split(',').filter((k) => k in rad).map((k) => [k, rad[k]]));
  if (bruk(tabell, ren)) varsle();
  return ren;
}
export { varsle as tegnPaaNytt };
