// Kall mot Supabase (Auth og PostgREST-funksjonene til firmaet, FIRMA.rpc + navn) med fetch – ingen tredjepartsbibliotek.
// Innloggingen (tokens) ligger i localStorage, så appen på hjemskjermen ikke krever ny kode hver gang den åpnes.
// Den varer en arbeidsdag (standard 12 t, Valgt 7.12; firmaets `okt_timer` i firma.json). Går den ut, blir arbeidet i minnet liggende
// og innloggingen vises oppå (app.js, jobb 1338). Aldri kundedata i nettleserens lager.
import { SERVER } from './config.js';
import { FIRMA } from './firma.js';
import { oktMs, utloptGrunn as utloptGrunnFor } from './oktlogikk.js';

const OKT_NOKKEL = 'ri-okt';
export const MAKS_OKT_MS = oktMs(FIRMA.oktTimer);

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

/** Kalles når innloggingen er borte (fornying nektet / 401 etter fornying / 12 t). */
export function vedUtlogget(fn) { lyttere.add(fn); }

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

/** 'tid' når økta har nådd firmaets øktlengde (standard 12 t), ellers null. */
export function utloptGrunn(naa = Date.now()) { return utloptGrunnFor(okt, naa, FIRMA.oktTimer); }

/** Den som er logget inn nå (start, konto-id, e-post) – uten tokens. Null uten økt. */
export function oktInfo() { return okt ? { start: okt.start, bruker: okt.bruker, epost: okt.epost } : null; }

async function raa(metode, sti, { kropp, token } = {}) {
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
    start: okt?.start ?? naa, // fornying flytter ikke 12-timersgrensen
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
  okt = null; // ny økt: 12-timersgrensen (okt_timer) starter på nytt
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
  const t = okt?.access_token;
  okt = null;
  generasjon++;
  fornyer = null;
  lagre();
  try { sessionStorage.clear(); } catch { /* */ }
  if (t) { try { await raa('POST', '/auth/v1/logout?scope=local', { token: t }); } catch { /* best mulig */ } }
}

// ---------------------------------------------------------------- data

async function kall(metode, sti, kropp) {
  let token = await gyldigToken();
  const gen = generasjon;
  try {
    return await raa(metode, sti, { kropp, token });
  } catch (e) {
    if (e.status !== 401) throw e;
    try { await forny(); } catch (f) { if (fornyingNektet(f) && gen === generasjon) utlogget(); throw f; }
    if (!okt) throw new ApiFeil(401, 'ingen_okt', 'Ikke innlogget');
    token = okt.access_token;
    try { return await raa(metode, sti, { kropp, token }); } catch (g) { if (g.status === 401 && gen === generasjon) utlogget(); throw g; }
  }
}

/** Firmaets serverfunksjon: rpc('kunder') kaller FIRMA.rpc + 'kunder'. */
export const rpc = (navn, param = {}) => kall('POST', `/rest/v1/rpc/${FIRMA.rpc}${navn}`, param);
/** Uten innlogging (bare offentlige funksjoner, f.eks. <rpc>utseende). */
export const rpcUtenInnlogging = (navn, param = {}) => raa('POST', `/rest/v1/rpc/${FIRMA.rpc}${navn}`, { kropp: param });

// ---------------------------------------------------------------- filer (Supabase Storage, firmaets bøtte, FIRMA.botte)

const BOTTE = FIRMA.botte;
const filSti = (sti) => sti.split('/').map(encodeURIComponent).join('/');

async function filKall(metode, sti, kropp) {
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
  const { lastOppIDeler } = await import('./tus.js');
  return lastOppIDeler({ url: SERVER.url, apikey: SERVER.key, token: await gyldigToken(), botte: BOTTE, sti, bytes, type, vedFramdrift });
}

/** POST til firmaets serverfunksjon (Edge Function), f.eks. funksjon('grunnmur-tripletex', 'send', {…}). */
export async function funksjon(navn, sti, kropp) {
  if (!/^[a-z0-9-]+$/.test(navn) || !/^[a-z]+$/.test(sti)) throw new ApiFeil(400, 'ugyldig', 'Ugyldig kall');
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
