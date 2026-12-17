// Kall mot Supabase (Auth, PostgREST, Edge Functions) med fetch – ingen tredjepartsbibliotek.
// Innloggingen (tokens) ligger i sessionStorage (borte når fanen lukkes) og i minnet. Aldri kundedata i nettleserens lager.
import { SERVER } from './config.js';

const OKT_NOKKEL = 'ehk-okt';
export const MAKS_OKT_MS = 8 * 60 * 60 * 1000; // K7: 8 timer
export const MAKS_STILLE_MS = 30 * 60 * 1000; // K7: 30 min uten bruk

let okt = null; // { access_token, refresh_token, expires_at (s), start (ms), sist (ms), bruker }
let fornyer = null;
let generasjon = 0; // økes ved hver inn-/utlogging, så en fornying som er underveis ikke gjenoppretter en økt etter utlogging
const lyttere = new Set();

export class ApiFeil extends Error {
  constructor(status, kode, melding) {
    super(melding || `HTTP ${status}`);
    this.status = status;
    this.kode = kode;
  }
}

/** Kalles når innloggingen er borte (fornying nektet / 401 etter fornying). */
export function vedUtlogget(fn) { lyttere.add(fn); }

// B4 (jobb 1519): «Logg ut» i én fane logger ut alle åpne faner (BroadcastChannel) og trekker alle økter på serveren (scope=global).
// Kanalen bærer bare beskjeden «logg ut», aldri tokens eller data.
let kanal = null;
try { kanal = typeof BroadcastChannel === 'function' ? new BroadcastChannel('ehk-logg-ut') : null; } catch { kanal = null; }
if (kanal) {
  kanal.unref?.(); // Node (testene): kanalen holder ikke prosessen oppe
  kanal.onmessage = (ev) => {
    if (ev.data !== 'logg-ut' || !okt) return;
    for (const fn of lyttere) { try { fn('annen'); } catch { /* */ } }
  };
}

function lagre() {
  try {
    if (okt) sessionStorage.setItem(OKT_NOKKEL, JSON.stringify(okt));
    else sessionStorage.removeItem(OKT_NOKKEL);
  } catch { /* privat modus o.l.: bare i minnet */ }
}

export function hentOkt() {
  if (okt) return okt;
  try { okt = JSON.parse(sessionStorage.getItem(OKT_NOKKEL) || 'null'); } catch { okt = null; }
  return okt;
}

let varselAapen = false; // mens «Du blir logget ut»-dialogen står oppe, forlenger ikke musebevegelser økta (bare «Fortsett»)
export const settVarselAapen = (v) => { varselAapen = v; };
export const VARSEL_FOR_MS = 2 * 60 * 1000;

/** Under 2 minutter igjen av økta: { grunn: 'tid'|'stille', sek }. 'tid' (8 t) kan ikke forlenges. */
export function snartUtlopt(naa = Date.now()) {
  if (!okt || utloptGrunn(naa)) return null;
  const tid = okt.start + MAKS_OKT_MS - naa;
  const stille = okt.sist + MAKS_STILLE_MS - naa;
  if (tid <= VARSEL_FOR_MS) return { grunn: 'tid', sek: Math.max(1, Math.ceil(tid / 1000)) };
  if (stille <= VARSEL_FOR_MS) return { grunn: 'stille', sek: Math.max(1, Math.ceil(stille / 1000)) };
  return null;
}

/** «Fortsett»: nullstiller 30-minuttersklokka. */
export function forlengStille() { if (okt) { okt.sist = Date.now(); lagre(); } }

export function merkAktiv() {
  if (!okt || varselAapen) return;
  const naa = Date.now();
  if (naa - okt.sist > 15_000) { okt.sist = naa; lagre(); }
}

/** Grunn til å logge ut nå (8 t / 30 min), ellers null. */
export function utloptGrunn(naa = Date.now()) {
  if (!okt) return null;
  if (naa - okt.start >= MAKS_OKT_MS) return 'tid';
  if (naa - okt.sist >= MAKS_STILLE_MS) return 'stille';
  return null;
}

// kropp = JSON; skjema = FormData (multipart, nettleseren setter Content-Type); somBlob = svaret er en fil.
async function raa(metode, sti, { kropp, skjema, hoder = {}, token, somBlob = false, ms = 0 } = {}) {
  // Absolutt adresse (innloggingen sendes med) bare til den falske tripletex-send i testene (127.0.0.1 på testbasen).
  if (/^https?:/.test(sti) && !(SERVER.test && sti.startsWith('http://127.0.0.1:'))) throw new ApiFeil(0, 'ugyldig', 'Ugyldig adresse');
  let r;
  const avbryt = ms ? new AbortController() : null;
  const timer = ms ? setTimeout(() => avbryt.abort(), ms) : null;
  try {
    r = await fetch((/^https?:/.test(sti) ? '' : SERVER.url) + sti, {
      method: metode,
      headers: {
        apikey: SERVER.key,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(kropp !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...hoder,
      },
      body: skjema ?? (kropp !== undefined ? JSON.stringify(kropp) : undefined),
      cache: 'no-store',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      ...(avbryt ? { signal: avbryt.signal } : {}),
    });
  } catch (e) {
    if (timer) clearTimeout(timer);
    if (avbryt?.signal.aborted) throw new ApiFeil(0, 'tidsavbrudd', 'Fikk ikke svar i tide.');
    throw new ApiFeil(0, 'nett', 'Får ikke kontakt med serveren. Sjekk nettet.');
  }
  if (somBlob && r.ok) return r.blob();
  let tekst;
  try { tekst = await r.text(); } catch (e) {
    if (avbryt?.signal.aborted) throw new ApiFeil(0, 'tidsavbrudd', 'Fikk ikke svar i tide.');
    throw new ApiFeil(0, 'nett', 'Får ikke kontakt med serveren. Sjekk nettet.');
  } finally { if (timer) clearTimeout(timer); }
  let data = null;
  if (tekst) { try { data = JSON.parse(tekst); } catch { data = tekst; } }
  if (!r.ok) {
    const d = data && typeof data === 'object' ? data : {};
    throw new ApiFeil(r.status, d.code ?? d.error_code ?? d.error ?? d.feil ?? null,
      d.message ?? d.msg ?? d.error_description ?? d.tekst ?? `Serveren svarte ${r.status}`);
  }
  return data;
}

// ---------------------------------------------------------------- innlogging

function settOkt(svar) {
  const naa = Date.now();
  // Fornying beholder start og sist bruk: bakgrunnshenting skal ikke flytte 30-minuttersgrensen (K7).
  okt = {
    access_token: svar.access_token,
    refresh_token: svar.refresh_token,
    expires_at: svar.expires_at ?? Math.floor(naa / 1000) + (svar.expires_in ?? 3600),
    start: okt?.start ?? naa,
    sist: okt?.sist ?? naa,
    bruker: svar.user?.id ?? okt?.bruker ?? null,
  };
  lagre();
}

export async function sendKode(epost, captchaToken = null) {
  const e = epost.trim().toLowerCase();
  if (SERVER.test && e.endsWith('@example.com')) {
    // Bare testbasen: fast kode 123456 uten e-post (jobb 952).
    await raa('POST', '/rest/v1/rpc/test_fast_kode', { kropp: { p_epost: e } });
    return;
  }
  // create_user: false – nettsiden lager aldri nye kontoer (kontoen lages i appen).
  await raa('POST', '/auth/v1/otp', {
    kropp: {
      email: e,
      create_user: false,
      ...(captchaToken ? { gotrue_meta_security: { captcha_token: captchaToken } } : {}),
    },
  });
}

export async function bekreftKode(epost, kode) {
  okt = null;
  generasjon++;
  const svar = await raa('POST', '/auth/v1/verify', {
    kropp: { type: 'email', email: epost.trim().toLowerCase(), token: kode.trim() },
  });
  settOkt(svar);
}

// ---------------------------------------------------------------- totrinn (jobb 1732, Supabase Auth MFA / TOTP)
// Brukes bare når SERVER.totrinn er på. Koden fra appen bekreftes hos Supabase Auth, som gir en ny økt med aal2.

/** Tilgangstokenet til økta (bare til å lese «aal» i totrinnregler.js). */
export const tilgangstoken = () => okt?.access_token ?? null;
/** Brukeren med faktorene (factors: [{ id, factor_type, status }]). */
export const hentBruker = () => kall('GET', '/auth/v1/user');
/** Ny TOTP-faktor (ikke bekreftet): { id, totp: { qr_code, secret, uri } }. */
export const meldPaaTotp = () => kall('POST', '/auth/v1/factors', {
  kropp: { factor_type: 'totp', friendly_name: 'Elektrikerhjelpen Kontor', issuer: 'Elektrikerhjelpen' },
});
export const fjernFaktor = (id) => kall('DELETE', `/auth/v1/factors/${encodeURIComponent(id)}`);

/** Koden fra appen (6 sifre): utfordring + bekreftelse. Bytter til den nye økta (aal2); 8 t / 30 min regnes fortsatt fra første innlogging. */
export async function bekreftTotp(faktorId, kode) {
  const gen = generasjon;
  const id = encodeURIComponent(faktorId);
  const utfordring = await kall('POST', `/auth/v1/factors/${id}/challenge`, { kropp: {} });
  const svar = await kall('POST', `/auth/v1/factors/${id}/verify`, { kropp: { challenge_id: utfordring.id, code: String(kode) } });
  if (gen !== generasjon || !okt) throw new ApiFeil(401, 'ingen_okt', 'Logget ut'); // logget ut mens vi ventet: ingen ny økt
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

async function gyldigToken() {
  if (!okt) throw new ApiFeil(401, 'ingen_okt', 'Ikke innlogget');
  // Utløpt økt (8 t / 30 min): ingen nettkall, heller ikke fornying (f.eks. når PC-en våkner og hentingen fyrer først).
  if (utloptGrunn()) throw new ApiFeil(401, 'utlopt', 'Økta er utløpt');
  if (okt.expires_at - 60 < Date.now() / 1000) {
    try { await forny(); } catch (e) { if (fornyingNektet(e)) utlogget(); throw e; }
  }
  return okt.access_token;
}

// Bare når serveren faktisk nekter innloggingen (ikke nettfeil, 5xx eller 429): ellers beholdes økta og det skrevne.
const fornyingNektet = (e) => e.status === 400 || e.status === 401 || e.status === 403;

function utlogget() {
  for (const fn of lyttere) { try { fn('borte'); } catch { /* */ } }
}

/** Logger ut på serveren (trekker refresh-tokenet) og tømmer alt lokalt. */
export async function loggUtServer({ alle = false, fraAnnenFane = false } = {}) {
  const t = okt?.access_token;
  if (alle && kanal) { try { kanal.postMessage('logg-ut'); } catch { /* */ } }
  okt = null;
  generasjon++;
  fornyer = null;
  lagre();
  try { sessionStorage.clear(); } catch { /* */ }
  if (t && !fraAnnenFane) { try { await raa('POST', `/auth/v1/logout?scope=${alle ? 'global' : 'local'}`, { token: t }); } catch { /* best mulig */ } }
}

// ---------------------------------------------------------------- data

export async function kall(metode, sti, { kropp, skjema, hoder, somBlob, ms } = {}) {
  let token = await gyldigToken();
  try {
    return await raa(metode, sti, { kropp, skjema, hoder, token, somBlob, ms });
  } catch (e) {
    if (e.status !== 401) throw e;
    try { await forny(); } catch (f) { if (fornyingNektet(f)) utlogget(); throw f; }
    if (!okt) throw new ApiFeil(401, 'ingen_okt', 'Ikke innlogget');
    token = okt.access_token;
    try { return await raa(metode, sti, { kropp, skjema, hoder, token, somBlob, ms }); } catch (g) { if (g.status === 401) utlogget(); throw g; }
  }
}

/** En fil fra bøtta «bedrift» (bilde, miniatyr, PDF) med innloggingen. Bare i minnet (Blob), aldri i nettleserens lager. */
export function hentFil(sti) {
  const ren = String(sti).split('/').map(encodeURIComponent).join('/');
  return kall('GET', `/storage/v1/object/authenticated/bedrift/${ren}`, { somBlob: true });
}

/** Edge Function «tripletex-send» (multipart: meta + fil). Adressen kan byttes i testene (SERVER.tripletexSend). */
export function tripletexSend(meta, blob, filnavn) {
  const f = new FormData();
  f.append('meta', JSON.stringify(meta));
  f.append('fil', blob, filnavn);
  return kall('POST', SERVER.tripletexSend ?? '/functions/v1/tripletex-send', { skjema: f });
}

/** Edge Functions «tripletex-kunde» og «tripletex-hent» (JSON, jobb 1191). I testene: samme falske 127.0.0.1-tjeneste som tripletex-send. */
export function tripletexFunksjon(navn, kropp) {
  if (!['tripletex-kunde', 'tripletex-hent', 'tripletex-start'].includes(navn)) throw new Error('Ukjent funksjon');
  const sti = SERVER.tripletexSend ? SERVER.tripletexSend.replace(/\/tripletex-send$/, `/${navn}`) : `/functions/v1/${navn}`;
  return kall('POST', sti, { kropp, ms: 40_000 }); // aldri uendelig ventetid: «Sender …» må alltid ta slutt
}

/** Edge Function «tripletex-materialliste» (jobb 1292, FORMAT §2): «Godkjenn og send». I testene: den falske 127.0.0.1-tjenesten. */
export function tripletexMaterialliste(kropp) {
  const sti = SERVER.tripletexSend ? SERVER.tripletexSend.replace(/\/tripletex-send$/, '/tripletex-materialliste') : '/functions/v1/tripletex-materialliste';
  return kall('POST', sti, { kropp });
}

/** Ny vare i Tripletex fra en fritekstlinje (jobb 1448, FORMAT §7): samme Edge Function, hva = ny_vare. */
export function tripletexNyVare(kropp) {
  const sti = SERVER.tripletexSend ? SERVER.tripletexSend.replace(/\/tripletex-send$/, '/tripletex-materialliste') : '/functions/v1/tripletex-materialliste';
  return kall('POST', sti, { kropp });
}

export const rpc = (navn, param = {}) => kall('POST', `/rest/v1/rpc/${navn}`, { kropp: param });

// B3 (jobb 1355): feil fra send-push skal ikke svelges. Den som kalte får beskjed (vedPushFeil), og ett nytt forsøk gjøres ved neste henting.
let pushVenter = false;
let pushLytter = null;
export function vedPushFeil(fn) { pushLytter = fn; }
export const pushVenterNaa = () => pushVenter;

/** send-push etter tildeling. Feil her stopper ingenting (som i appen), men brukeren får beskjed og det prøves én gang til. */
export async function sendPush({ hvem = 'montøren', nyttForsok = false } = {}) {
  if (nyttForsok) pushVenter = false; // bare ett nytt forsøk, også når flere hentinger overlapper
  try { const r = await kall('POST', '/functions/v1/send-push', { kropp: {} }); pushVenter = false; return r; } catch (e) {
    // Utløpt økt er ikke et varselproblem (brukeren logges ut uansett).
    if (nyttForsok) { pushVenter = false; try { pushLytter?.(hvem, e, true); } catch { /* */ } return null; }
    pushVenter = true;
    if (e?.kode !== 'utlopt' && e?.kode !== 'ingen_okt') { try { pushLytter?.(hvem, e); } catch { /* */ } }
    return null;
  }
}
