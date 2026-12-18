// Kall mot Supabase (Auth og PostgREST-funksjonene til firmaet, FIRMA.rpc + navn) med fetch – ingen tredjepartsbibliotek.
// Innloggingen (tokens) ligger i localStorage, så appen på hjemskjermen ikke krever ny kode hver gang den åpnes.
// Den varer til brukeren logger ut selv (jobb 1778; et firma kan sette en grense med `okt_timer` i firma.json). Går den ut
// (grensen, «Logg ut alle enheter», fjernet), blir arbeidet i minnet liggende og innloggingen vises oppå (app.js, jobb 1338). Aldri kundedata i nettleserens lager.
import { SERVER } from './config.js';
import { FIRMA } from './firma.js';
import { oktMs, utloptGrunn as utloptGrunnFor } from './oktlogikk.js';
// Fast import (ikke import() når det trengs): en side som er lastet, henter aldri flere moduler, så den aldri får en fil fra en
// nyere versjon (jobb 1405).
import { lastOppIDeler } from './tus.js';
import { BASE_GAMMEL } from './baselogikk.js';

// Lagernøkler har firmaets forstavelse (FIRMA.lager), så to firma på samme domene ikke deler innlogging (B7).
const OKT_NOKKEL = `${FIRMA.lager}-okt`;
export const MAKS_OKT_MS = oktMs(FIRMA.oktTimer); // null = ingen grense (standard)

let okt = null; // { access_token, refresh_token, expires_at (s), start (ms), bruker, epost }
let fornyer = null;
let generasjon = 0; // økes ved hver inn-/utlogging, så en fornying som er underveis ikke gjenoppretter en økt etter utlogging
const lyttere = new Set();

export class ApiFeil extends Error {
  constructor(status, kode, melding, detaljer = null) {
    super(melding || `HTTP ${status}`);
    this.status = status;
    this.kode = kode;
    this.detaljer = detaljer;
  }
}

/** Kalles når innloggingen er borte (fornying nektet / 401 etter fornying / firmaets grense / logget ut i en annen fane). */
export function vedUtlogget(fn) { lyttere.add(fn); }

const utdatertLyttere = new Set();
/** Kalles når serveren mangler en funksjon appen bruker (PGRST202: appen er eldre/nyere enn databasen, jobb 1405). */
export function vedUtdatert(fn) { utdatertLyttere.add(fn); }

const andreFaneLyttere = new Set();
/** Kalles med { bruker, epost } når en annen fane har logget inn (samme nettleser deler innloggingen). */
export function vedInnloggetAnnenFane(fn) { andreFaneLyttere.add(fn); }

function lagre() {
  try {
    if (okt) localStorage.setItem(OKT_NOKKEL, JSON.stringify(okt));
    else localStorage.removeItem(OKT_NOKKEL);
  } catch { /* privat modus o.l.: bare i minnet */ }
}

export function hentOkt() {
  if (okt) return okt;
  try { okt = JSON.parse(localStorage.getItem(OKT_NOKKEL) || 'null'); } catch { okt = null; }
  if (okt && utloptGrunn()) { okt = null; lagre(); }
  return okt;
}

/** 'tid' når økta har nådd firmaets øktlengde (bare med okt_timer; standard ingen grense), ellers null. */
export function utloptGrunn(naa = Date.now()) { return utloptGrunnFor(okt, naa, FIRMA.oktTimer); }

/** Den som er logget inn nå (start, konto-id, e-post) – uten tokens. Null uten økt. */
export function oktInfo() { return okt ? { start: okt.start, bruker: okt.bruker, epost: okt.epost } : null; }

async function raa(metode, sti, { kropp, token, stille202 = false } = {}) {
  let r;
  try {
    r = await fetch(SERVER.url + sti, {
      method: metode,
      headers: {
        apikey: SERVER.key,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(kropp !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: kropp !== undefined ? JSON.stringify(kropp) : undefined,
      cache: 'no-store',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    });
  } catch {
    throw new ApiFeil(0, 'nett', 'Får ikke kontakt med serveren. Sjekk nettet.');
  }
  const tekst = await r.text();
  let data = null;
  if (tekst) { try { data = JSON.parse(tekst); } catch { data = tekst; } }
  if (!r.ok) {
    const d = data && typeof data === 'object' ? data : {};
    let detaljer = d.details ?? null;
    if (typeof detaljer === 'string') { try { detaljer = JSON.parse(detaljer); } catch { /* tekst */ } }
    if (d.code === 'PGRST202' && !stille202) for (const fn of utdatertLyttere) { try { fn(); } catch { /* */ } }
    throw new ApiFeil(r.status, d.code ?? d.error_code ?? d.error ?? null,
      d.message ?? d.msg ?? d.error_description ?? `Serveren svarte ${r.status}`, detaljer);
  }
  return data;
}

// ---------------------------------------------------------------- innlogging

function settOkt(svar) {
  const naa = Date.now();
  okt = {
    access_token: svar.access_token,
    refresh_token: svar.refresh_token,
    expires_at: svar.expires_at ?? Math.floor(naa / 1000) + (svar.expires_in ?? 3600),
    start: okt?.start ?? naa, // fornying flytter ikke grensen (okt_timer)
    bruker: svar.user?.id ?? okt?.bruker ?? null,
    epost: svar.user?.email ?? okt?.epost ?? null,
  };
  lagre();
}

// Testkontoer: «<FIRMA.testEpost>…@example.com» (f.eks. «ri-…»).
const TEST_EPOST = new RegExp(`^${FIRMA.testEpost}[a-z0-9._+-]{1,60}@example\\.com$`); // testEpost er bare a–z, 0–9 og bindestrek
export const erTestEpost = (e) => TEST_EPOST.test(e);

export async function sendKode(epost) {
  const e = epost.trim().toLowerCase();
  if (SERVER.test) {
    // Testbasen: bare oppdiktede kontoer, fast kode 123456 uten e-post. Ekte adresser sendes aldri dit.
    if (!erTestEpost(e)) throw new ApiFeil(400, 'test', `Testen: bruk ${FIRMA.testEpost}…@example.com`);
    await raa('POST', `/rest/v1/rpc/${FIRMA.rpc}test_fast_kode`, { kropp: { p_epost: e } });
    return;
  }
  // create_user: true – en invitert ansatt får konto første gang. Uten invitasjon slipper ingen inn i noe firma.
  await raa('POST', '/auth/v1/otp', { kropp: { email: e, create_user: true } });
}

export async function bekreftKode(epost, kode) {
  const svar = await raa('POST', '/auth/v1/verify', {
    kropp: { type: 'email', email: epost.trim().toLowerCase(), token: kode.trim() },
  });
  // Først når koden stemte: feil kode skal ikke ta fra brukeren økta som fortsatt virker (varsellinjen før utlogging).
  okt = null; // ny økt: grensen (okt_timer) starter på nytt
  generasjon++;
  settOkt(svar);
}

async function forny() {
  if (!okt?.refresh_token) throw new ApiFeil(401, 'ingen_okt', 'Ikke innlogget');
  if (!fornyer) {
    const gen = generasjon;
    fornyer = raa('POST', '/auth/v1/token?grant_type=refresh_token', { kropp: { refresh_token: okt.refresh_token } })
      .then((svar) => {
        if (gen !== generasjon || !okt) throw new ApiFeil(401, 'ingen_okt', 'Logget ut');
        settOkt(svar);
      }, (e) => {
        // To faner fornyet samtidig (jobb 1405): den andre vant og la en nyere innlogging for samme bruker i localStorage. Bruk den.
        let lagret = null;
        try { lagret = JSON.parse(localStorage.getItem(OKT_NOKKEL) || 'null'); } catch { /* */ }
        if (gen === generasjon && okt && lagret?.access_token && lagret.bruker === okt.bruker && lagret.refresh_token !== okt.refresh_token) { okt = lagret; return; }
        throw e;
      })
      .finally(() => { fornyer = null; });
  }
  return fornyer;
}

// Bare når serveren faktisk nekter innloggingen (ikke nettfeil, 5xx eller 429).
const fornyingNektet = (e) => e.status === 400 || e.status === 401 || e.status === 403;

function utlogget(grunn = 'borte') {
  for (const fn of lyttere) { try { fn(grunn); } catch { /* */ } }
}

async function gyldigToken() {
  if (!okt) throw new ApiFeil(401, 'ingen_okt', 'Ikke innlogget');
  if (utloptGrunn()) { utlogget('tid'); throw new ApiFeil(401, 'utlopt', 'Økta er utløpt'); }
  if (okt.expires_at - 60 < Date.now() / 1000) {
    const gen = generasjon; // en fornying fra før en ny innlogging skal ikke låse den nye økta
    try { await forny(); } catch (e) { if (fornyingNektet(e) && gen === generasjon) utlogget(); throw e; }
  }
  return okt.access_token;
}

/** Logger ut på serveren (trekker refresh-tokenet) og tømmer alt lokalt (temaet blir). */
export async function loggUtServer() {
  const hadde = !!okt; // allerede logget ut fra en annen fane: den andre fanens (kanskje nye) innlogging skal stå
  const t = okt?.access_token;
  okt = null;
  generasjon++;
  fornyer = null;
  sistBruker = null;
  if (hadde) lagre();
  try { sessionStorage.clear(); } catch { /* */ }
  if (t) { try { await raa('POST', '/auth/v1/logout?scope=local', { token: t }); } catch { /* best mulig */ } }
}

// To faner (jobb 1405): innloggingen ligger i localStorage og deles. Fornyer den ene fanen, tar den andre de nye nøklene (ellers
// brukes et gammelt refresh-token, og serveren logger ut begge). Logger den ene ut (eller inn som en annen), låses den andre
// (innloggingen oppå, app.js) – det som står i den, blir stående. Logger samme bruker inn igjen i en fane, åpnes de andre igjen.
globalThis.addEventListener?.('storage', (e) => {
  if (e.key !== OKT_NOKKEL && e.key !== null) return;
  let ny = null;
  try { ny = JSON.parse(e.newValue || 'null'); } catch { ny = null; }
  if (e.key === null) ny = null; // localStorage.clear() i en annen fane
  if (!okt) {
    if (ny?.access_token) for (const fn of andreFaneLyttere) { try { fn({ bruker: ny.bruker, epost: ny.epost }); } catch { /* */ } }
    return;
  }
  if (ny?.access_token && ny.bruker && ny.bruker === okt.bruker) { okt = ny; return; } // samme bruker: bare nye nøkler
  sistBruker = oktInfo();
  okt = null; generasjon++; fornyer = null; // ikke lagre(): den andre fanens innlogging skal stå
  utlogget('annen-fane');
});
let sistBruker = null;
/** Den som var innlogget i denne fanen før en annen fane logget ut (låsen viser e-posten og kjenner igjen samme bruker). */
export const forrigeBruker = () => sistBruker;

/** Bruk innloggingen en annen fane har lagret (samme bruker logget inn igjen der). Gir true når det finnes en. */
export function brukLagretOkt() {
  try { const ny = JSON.parse(localStorage.getItem(OKT_NOKKEL) || 'null'); if (ny?.access_token) { okt = ny; generasjon++; return true; } } catch { /* */ }
  return false;
}

// ---------------------------------------------------------------- data

async function kall(metode, sti, kropp, { stille202 = false } = {}) {
  let token = await gyldigToken();
  const gen = generasjon;
  try {
    return await raa(metode, sti, { kropp, token, stille202 });
  } catch (e) {
    if (e.status !== 401) throw e;
    try { await forny(); } catch (f) { if (fornyingNektet(f) && gen === generasjon) utlogget(); throw f; }
    if (!okt) throw new ApiFeil(401, 'ingen_okt', 'Ikke innlogget');
    token = okt.access_token;
    try { return await raa(metode, sti, { kropp, token, stille202 }); } catch (g) { if (g.status === 401 && gen === generasjon) utlogget(); throw g; }
  }
}

// Basen er eldre enn nettsiden krever (jobb 1351): ingenting sendes til serveren (bare oppsettet og versjonen leses), så
// et lagreforsøk stoppes her med en rolig melding i stedet for å treffe en base som ikke har det nettsiden venter.
let baseSperre = false;
const LOV_UNDER_SPERRE = new Set(['mitt_oppsett', 'base_versjon']);
const sperret = () => new ApiFeil(503, 'base_gammel', BASE_GAMMEL);
/** Settes av data.js etter versjonssjekken. */
export function sperrBase(ja) { baseSperre = !!ja; }
export const baseErSperret = () => baseSperre;

/** Firmaets serverfunksjon: rpc('kunder') kaller FIRMA.rpc + 'kunder'. */
export const rpc = (navn, param = {}) => {
  if (baseSperre && !LOV_UNDER_SPERRE.has(navn)) return Promise.reject(sperret());
  return kall('POST', `/rest/v1/rpc/${FIRMA.rpc}${navn}`, param);
};
/** Siste migrering i basen (null/PGRST202 på en base eldre enn 0021 – da uten «Appen er utdatert»-linja). */
export const baseVersjon = () => kall('POST', `/rest/v1/rpc/${FIRMA.rpc}base_versjon`, {}, { stille202: true });
/** Startpakke-demoen (jobb 1374): finnes ikke funksjonen (firma med eget skjema, eldre base), er det bare ingen demo – ingen «Appen er utdatert». */
export const demoStatus = (firma) => kall('POST', `/rest/v1/rpc/${FIRMA.rpc}demo`, { p_firma: firma }, { stille202: true });
/** Uten innlogging (bare offentlige funksjoner, f.eks. <rpc>utseende). */
export const rpcUtenInnlogging = (navn, param = {}) => raa('POST', `/rest/v1/rpc/${FIRMA.rpc}${navn}`, { kropp: param });

// ---------------------------------------------------------------- filer (Supabase Storage, firmaets bøtte, FIRMA.botte)

const BOTTE = FIRMA.botte;
const filSti = (sti) => sti.split('/').map(encodeURIComponent).join('/');

async function filKall(metode, sti, kropp) {
  if (baseSperre && metode !== 'GET') throw sperret();
  const send = async (token) => {
    let r;
    try {
      // GET: ny adresse hver gang (?t=…), så Supabase sin CDN alltid spør serveren (RLS). Ellers kan et skjult bilde
      // leveres fra CDN-lageret til den som har hentet det før, med samme innlogging.
      const url = metode === 'GET' ? `${SERVER.url}/storage/v1/object/authenticated/${BOTTE}/${filSti(sti)}?t=${Date.now()}-${Math.random().toString(36).slice(2)}`
        : `${SERVER.url}/storage/v1/object/${BOTTE}/${filSti(sti)}`;
      r = await fetch(url, {
        method: metode,
        headers: {
          apikey: SERVER.key,
          Authorization: `Bearer ${token}`,
          ...(kropp ? { 'Content-Type': kropp.type || 'image/jpeg', 'x-upsert': 'false', 'Cache-Control': 'no-store' } : {}),
        },
        body: kropp,
        cache: 'no-store', // bildene skal ikke ligge i nettleserens lager
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
      });
    } catch {
      throw new ApiFeil(0, 'nett', 'Får ikke kontakt med serveren. Sjekk nettet.');
    }
    if (r.ok) return r;
    let d = {};
    try { d = await r.json(); } catch { /* */ }
    // Storage svarer 400 med statusCode i kroppen (403/404/413 …).
    const status = Number(d.statusCode) || r.status;
    throw new ApiFeil(status, d.error ?? null, d.message ?? `Serveren svarte ${status}`);
  };
  let token = await gyldigToken();
  const gen = generasjon;
  try {
    return await send(token);
  } catch (e) {
    if (e.status !== 401) throw e;
    try { await forny(); } catch (f) { if (fornyingNektet(f) && gen === generasjon) utlogget(); throw f; }
    if (!okt) throw new ApiFeil(401, 'ingen_okt', 'Ikke innlogget');
    token = okt.access_token;
    return send(token);
  }
}

/** Laster opp et bilde (Blob, JPEG) til stien. Overskriver aldri. */
export const lastOppFil = (sti, blob) => filKall('POST', sti, blob);
/** Henter fila som Blob (bare med innlogging). */
export async function hentFil(sti) { return (await filKall('GET', sti)).blob(); }

/** Stort bilde (over 5 MB) i deler (TUS): tåler brudd og fortsetter der det stoppet. Gir { finnes } når fila alt lå der. */
export async function lastOppIDelerTil(sti, bytes, type, vedFramdrift) {
  if (baseSperre) throw sperret();
  return lastOppIDeler({ url: SERVER.url, apikey: SERVER.key, token: await gyldigToken(), botte: BOTTE, sti, bytes, type, vedFramdrift });
}

/** POST til firmaets serverfunksjon (Edge Function), f.eks. funksjon('grunnmur-tripletex', 'send', {…}). */
export async function funksjon(navn, sti, kropp) {
  if (!/^[a-z0-9-]+$/.test(navn) || !/^[a-z]+$/.test(sti)) throw new ApiFeil(400, 'ugyldig', 'Ugyldig kall');
  if (baseSperre) throw sperret();
  const token = await gyldigToken();
  let r;
  try {
    r = await fetch(`${SERVER.url}/functions/v1/${navn}/${sti}`, {
      method: 'POST',
      headers: { apikey: SERVER.key, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(kropp), credentials: 'omit', cache: 'no-store',
    });
  } catch {
    throw new ApiFeil(0, 'nett', 'Får ikke kontakt med serveren. Sjekk nettet.');
  }
  let d = {};
  try { d = await r.json(); } catch { /* */ }
  if (!r.ok) throw new ApiFeil(r.status, d.feil ?? null, d.melding ?? `Serveren svarte ${r.status}`);
  return d;
}
