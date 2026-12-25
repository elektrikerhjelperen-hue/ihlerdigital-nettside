// Små hjelpere som virker likt i Cloudflare og i Node.
const enc = new TextEncoder();
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
export const sha = async (s) => hex(await crypto.subtle.digest('SHA-256', typeof s === 'string' ? enc.encode(s) : s));
export async function signer(nokkel, tekst) {
  if (!nokkel) throw new Error('HEMMELIG mangler');
  const k = await crypto.subtle.importKey('raw', enc.encode(nokkel), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', k, enc.encode(tekst))).slice(0, 40);
}
export const lik = (a, b) => { a = String(a); b = String(b); let u = a.length ^ b.length; for (let i = 0; i < a.length; i++) u |= a.charCodeAt(i) ^ b.charCodeAt(i % (b.length || 1)); return u === 0; };
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
export const uuidAv = async (s) => { const h = await sha(s); return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`; };
/** Kort nummer folk kan lese opp. Uten tegn som ligner hverandre. */
export async function nummer(id) { const h = await sha(`nr|${id}`); let s = ''; for (let i = 0; i < 5; i++) s += 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[parseInt(h.slice(i * 2, i * 2 + 2), 16) % 32]; return s; }
export const innen = (p, ms, hva = 'tidsavbrudd') => { let t; return Promise.race([p, new Promise((_, nei) => { t = setTimeout(() => nei(new Error(hva)), ms); })]).finally(() => clearTimeout(t)); };
export const naa = (env) => (env.KLOKKE ? env.KLOKKE() : Date.now());

// Arbeidstid i Norge: hverdager 7–16, uten helligdager.
const fmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Oslo', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', weekday: 'short', hourCycle: 'h23' });
export const oslo = (ms) => { const p = Object.fromEntries(fmt.formatToParts(ms).map((x) => [x.type, x.value])); return { aar: +p.year, mnd: +p.month, dag: +p.day, time: +p.hour, min: +p.minute, uke: p.weekday }; };
function paaske(y) { const a = y % 19, b = Math.floor(y / 100), c = y % 100, h = (19 * a + b - (b >> 2) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30, l = (32 + 2 * (b % 4) + 2 * (c >> 2) - h - (c % 4)) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), q = h + l - 7 * m + 114; return Date.UTC(y, Math.floor(q / 31) - 1, (q % 31) + 1); }
export function hverdag({ aar, mnd, dag, uke }) {
  if (uke === 'Sat' || uke === 'Sun' || ['1.1', '1.5', '17.5', '25.12', '26.12'].includes(`${dag}.${mnd}`)) return false;
  return ![-3, -2, 1, 39, 50].includes((Date.UTC(aar, mnd - 1, dag) - paaske(aar)) / 864e5);
}
const STEG = 5 * 60e3;
export function etterArbeidstid(fra, timer) { let t = fra, igjen = timer * 12; while (igjen > 0) { t += STEG; const o = oslo(t - 1); if (hverdag(o) && o.time >= 7 && o.time < 16) igjen--; } return t; }
/** Klokka 12 neste arbeidsdag etter dagen den kom. */
export function nesteDagKl12(fra) { const f = oslo(fra); let t = Math.ceil(fra / STEG) * STEG; for (;;) { t += STEG; const o = oslo(t); if ((o.dag !== f.dag || o.mnd !== f.mnd) && hverdag(o) && o.time === 12 && o.min < 5) return t; } }

/** Tar bort Exif, XMP, IPTC og kommentarer, og alt etter slutten av bildet. iPhone legger slikt inn også i bilder nettleseren har tegnet om. null = ikke et helt JPEG-bilde. */
export function vaskJpeg(b) {
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return null;
  const deler = [b.subarray(0, 2)]; let i = 2;
  while (i + 4 <= b.length) {
    if (b[i] !== 0xff) return null;
    const m = b[i + 1]; if (m === 0xff) { i++; continue; }
    if (m === 0xda) { let e = b.length; while (e > i + 1 && !(b[e - 2] === 0xff && b[e - 1] === 0xd9)) e--; if (e <= i + 4) return null; deler.push(b.subarray(i, e)); const ut = new Uint8Array(deler.reduce((s, d) => s + d.length, 0)); let n = 0; for (const d of deler) { ut.set(d, n); n += d.length; } return ut; }
    const l = (b[i + 2] << 8) | b[i + 3]; if (l < 2) return null;
    if (!((m >= 0xe1 && m <= 0xef && m !== 0xe2 && m !== 0xee) || m === 0xfe)) deler.push(b.subarray(i, i + 2 + l)); // fargeprofilen (E2, EE) får bli
    i += 2 + l;
  }
  return null;
}
/** Leser hva som ligger i en JPEG. Bare rene bilder slippes inn: ingen Exif, XMP, IPTC eller kommentar, og ingenting etter slutten. */
export function renJpeg(b) {
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return false;
  let i = 2;
  while (i + 4 <= b.length) {
    if (b[i] !== 0xff) return false;
    const m = b[i + 1]; if (m === 0xff) { i++; continue; }
    if (m === 0xe1 || m === 0xed || m === 0xfe) return false;
    const l = (b[i + 2] << 8) | b[i + 3]; if (l < 2) return false;
    if (m === 0xda) { return b[b.length - 2] === 0xff && b[b.length - 1] === 0xd9; }
    i += 2 + l;
  }
  return false;
}
