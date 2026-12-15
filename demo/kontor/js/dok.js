// Dokumentasjon per kunde (jobb 1135): skjema (bedriftens maler og utfyllinger, E3 + 3.13), bilder/PDF med punkter (1042)
// og «Send til Tripletex» (1062, testmodus). Alt ligger bare i minnet; ingenting lagres i nettleseren.
import { rpc, kall, hentFil, tripletexSend, ApiFeil } from './api.js';
import { erTotrinnFeil, TOTRINN_TEKST } from './feilregler.js';
import { lager, forsoksId, forsoksIdFerdig, brukRad, harNivaa, synlig, tegnPaaNytt, KOLONNER } from './data.js';
import { Pdf, Flyt, A4, jpegInfo, brytLinjer } from './pdf.js';
import { lesPunkter, telling, tellingTekst, SYMBOLER, kursFarge } from './punkter.js';

// ---------------------------------------------------------------- skjema

export const PUNKTTYPER = [
  { kode: '', navn: 'OK / Avvik' }, { kode: 'tekst', navn: 'Tekst' }, { kode: 'tall', navn: 'Tall' },
  { kode: 'bilde', navn: 'Bilde' }, { kode: 'signatur', navn: 'Signatur' },
];
export const bildePakrevd = (p) => p?.bildePakrevd === true && punktType(p) !== 'bilde';
export const punktType = (p) => (['tekst', 'tall', 'bilde', 'signatur'].includes(p?.type) ? p.type : '');

export const svarFor = (u, punktId) => lager.svar.get(`${u.id}/${punktId}`) ?? null;
export const navnPaa = (id) => (id ? lager.navn.get(id) ?? 'Ukjent' : null);

export function antallAvvik(u) {
  let n = 0;
  for (const p of u.punkter ?? []) if (punktType(p) === '' && svarFor(u, p.id)?.svar === 'avvik') n++;
  return n;
}

/** Status til visning: { kode: 'pagaar'|'godkjenning'|'levert'|'godkjent', tekst } */
export function skjemaStatus(u) {
  if (u.status === 'godkjent') return { kode: 'godkjent', tekst: 'Godkjent' };
  if (u.status === 'levert' && u.krever_godkjenning) return { kode: 'godkjenning', tekst: 'Til godkjenning' };
  if (u.status === 'levert') return { kode: 'levert', tekst: 'Levert' };
  return { kode: 'pagaar', tekst: 'Fylles ut' };
}

/** Bilder skjemasvarene peker på, men som ikke er kommet til serveren (ingen rad, rad uten fil, eller slettet). */
export function manglendeBilder(u) {
  let n = 0;
  for (const p of u.punkter ?? []) for (const id of svarFor(u, p.id)?.bilder ?? []) {
    const b = lager.bilder.get(id);
    if (!b?.fil_sti || b.slettet_tid) n++;
  }
  return n;
}

/** Punkter som krever bilde/signatur og ikke har noe svar med bilde ennå (signatur, eller «Bilde påkrevd»). */
export function manglendeKravBilder(u) {
  return (u.punkter ?? []).filter((p) => (punktType(p) === 'signatur' || bildePakrevd(p)) && !(svarFor(u, p.id)?.bilder ?? []).length).length;
}

/** Skjemaet er ikke komplett for sending/PDF: bilder som ikke er kommet, eller påkrevd bilde/signatur som mangler. */
export const manglerBilder = (u) => manglendeBilder(u) + manglendeKravBilder(u) > 0;

export const skjemaForKunde = (kundeId) => [...lager.utfyllinger.values()]
  .filter((u) => u.kunde_id === kundeId && synlig(u))
  .sort((a, b) => String(b.levert_tid ?? b.laget_tid).localeCompare(String(a.levert_tid ?? a.laget_tid)));

export const tilGodkjenning = () => [...lager.utfyllinger.values()]
  .filter((u) => synlig(u) && u.status === 'levert' && u.krever_godkjenning && lager.kunder.get(u.kunde_id) && synlig(lager.kunder.get(u.kunde_id)))
  .sort((a, b) => String(a.levert_tid).localeCompare(String(b.levert_tid)));

export const synligeMaler = () => [...lager.maler.values()].filter(synlig).sort((a, b) => a.navn.localeCompare(b.navn, 'nb'));

/** Kan jeg godkjenne denne? (serveren sjekker uansett: avvik → Full, ellers Endre) */
export function kanGodkjenne(u) {
  if (u.status !== 'levert' || !lager.kanSkrive) return false;
  return harNivaa('kontroller', antallAvvik(u) ? 'full' : 'endre');
}
export const kanLageMaler = () => lager.kanSkrive && harNivaa('kontroller', 'full');

export async function godkjenn(u, merknad = '') {
  return brukRad('sjekkliste_utfylling', await rpc('godkjenn_utfylling', { p_id: u.id, p_merknad: merknad, p_versjon: u.versjon }));
}

/** Rens punktene før lagring (samme regler som serveren: 1–300 tegn, høyst 150, hver sin id). */
export function rensMalPunkter(punkter) {
  const ut = [];
  for (const p of punkter) {
    const tekst = String(p.tekst ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim();
    if (!tekst) continue;
    if (tekst.length > 300) throw new Error('Et punkt kan ha høyst 300 tegn.');
    const r = { id: p.id || crypto.randomUUID().toLowerCase(), tekst, hjelp: String(p.hjelp ?? '').trim().slice(0, 500), henvisning: String(p.henvisning ?? '').trim().slice(0, 120) };
    // Ukjente felt sendes med, men serveren (private.e3_punkter) lagrer bare id, tekst, hjelp, henvisning, type og bildePakrevd.
    for (const [k, v] of Object.entries(p)) if (!(k in r) && k !== 'type' && !k.startsWith('_')) r[k] = v;
    const t = punktType(p);
    if (t) r.type = t;
    // «Bilde påkrevd» (migrering 51): sendes alltid som true/false, så serveren vet at nettsiden har tatt stilling.
    r.bildePakrevd = bildePakrevd(p);
    ut.push(r);
  }
  if (!ut.length) throw new Error('Malen må ha minst ett punkt.');
  if (ut.length > 150) throw new Error('En mal kan ha høyst 150 punkter.');
  return ut;
}

export async function lagreMal({ id = null, navn, beskrivelse = '', punkter, versjon = null, startmal = null }) {
  const n = String(navn ?? '').trim();
  if (!n) throw new Error('Malen må ha et navn.');
  if (n.length > 120) throw new Error('Navnet kan ha høyst 120 tegn.');
  // Ny mal: fast id per forsøk (jobb 1516, M3), så et nytt trykk etter borte svar ikke lager en mal til.
  const malId = id ?? forsoksId('mal', { n, beskrivelse, punkter, startmal });
  const r = brukRad('sjekkliste_mal', await rpc('lagre_sjekkliste_mal', {
    p_id: malId, p_bedrift: lager.bedrift.id, p_navn: n, p_beskrivelse: String(beskrivelse ?? '').slice(0, 1000),
    p_punkter: rensMalPunkter(punkter), p_startmal: startmal, p_versjon: versjon,
  }));
  if (!id) forsoksIdFerdig('mal');
  return r;
}

/** Malen slik den er på serveren nå (jobb 1515, B5: «Last inn på nytt og behold mine endringer»). */
export async function hentMal(id) {
  const [r] = await kall('GET', `/rest/v1/sjekkliste_mal?select=${KOLONNER.sjekkliste_mal}&id=eq.${id}&bedrift_id=eq.${lager.bedrift.id}`);
  if (r) brukRad('sjekkliste_mal', r);
  return r ?? null;
}

export async function slettMal(m) {
  await rpc('slett_sjekkliste_mal', { p_id: m.id });
  // Myk sletting: hent raden på nytt så den forsvinner fra lista (og kan gjenopprettes ved å lagre den igjen fra appen).
  const [r] = await kall('GET', `/rest/v1/sjekkliste_mal?select=id,navn,beskrivelse,punkter,startmal,laget_av,laget_tid,versjon,slettet_tid,endret_tid&id=eq.${m.id}&bedrift_id=eq.${lager.bedrift.id}`);
  if (r) brukRad('sjekkliste_mal', r);
}

// ---------------------------------------------------------------- bilder

export const bilderForKunde = (kundeId) => [...lager.bilder.values()]
  .filter((b) => b.kunde_id === kundeId && synlig(b) && b.fil_sti)
  .sort((a, b) => String(b.tatt_tid ?? b.endret_tid).localeCompare(String(a.tatt_tid ?? a.endret_tid)));
export const erPdf = (b) => b.data?.type === 'application/pdf' || /\.pdf$/i.test(b.fil_sti ?? '');
export const bildeKommentar = (b) => (typeof b.data?.kommentar === 'string' ? b.data.kommentar : '');
export const bildeTid = (b) => {
  const t = b.tatt_tid ? new Date(b.tatt_tid) : typeof b.data?.opprettet === 'number' ? new Date(b.data.opprettet * 1000) : null;
  return t && !Number.isNaN(t.getTime()) ? t : null;
};

// Filer hentes én gang per side-økt og holdes i minnet (Blob). Tømmes ved utlogging.
const filer = new Map();
export function fil(sti) {
  if (!sti) return Promise.reject(new Error('Mangler fil'));
  if (!filer.has(sti)) filer.set(sti, hentFil(sti).catch((e) => { filer.delete(sti); throw e; }));
  return filer.get(sti);
}
const adresser = new Map(); // sti → Promise<blob:-adresse> (løftet lagres, så to samtidige kall gir én adresse)
/** blob:-adresse til <img>. */
export function filAdresse(sti) {
  if (!adresser.has(sti)) {
    adresser.set(sti, fil(sti).then((b) => URL.createObjectURL(b)).catch((e) => { adresser.delete(sti); throw e; }));
  }
  return adresser.get(sti);
}
export function tomFiler() {
  for (const a of adresser.values()) a.then((u) => URL.revokeObjectURL(u)).catch(() => {});
  adresser.clear(); filer.clear(); sendinger.clear(); tt.status = null; tt.kunder = new Map(); tt.rader = []; tt.finnes = null;
}

/** Bildet som JPEG-bytes (maks `maks` px på lengste side, hvit bakgrunn). PNG/HEIC o.l. tegnes om i nettleseren. */
export async function somJpeg(blob, maks = 1800) {
  const raa = new Uint8Array(await blob.arrayBuffer());
  const info = jpegInfo(raa);
  // Bare JPEG uten dreiing (EXIF-orientering 1) brukes som de er; ellers tegnes bildet riktig vei i nettleseren.
  if (info && info.kanaler !== 4 && info.orientering === 1 && Math.max(info.b, info.h) <= maks && raa.length < 3_000_000) return { bytes: raa, b: info.b, h: info.h };
  const bm = await createImageBitmap(blob, { imageOrientation: 'from-image' });
  const skala = Math.min(1, maks / Math.max(bm.width, bm.height));
  const b = Math.max(1, Math.round(bm.width * skala)); const h = Math.max(1, Math.round(bm.height * skala));
  const c = document.createElement('canvas'); c.width = b; c.height = h;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, b, h);
  ctx.drawImage(bm, 0, 0, b, h);
  bm.close?.();
  const ut = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.85));
  return { bytes: new Uint8Array(await ut.arrayBuffer()), b, h };
}

// ---------------------------------------------------------------- Tripletex (testmodus, jobb 1062)

export const tt = { status: null, kunder: new Map(), rader: [], finnes: null }; // rader: hele tripletex_kunder (jobb 1191)
const sendinger = new Map(); // kunde_id → [sending]

/** Henter koblingsstatus og hvilke kunder som er koblet. Mangler funksjonene på serveren: Tripletex vises ikke. */
/** kast = true (jobb 1191): feil fra tripletex_kunder kastes, så koble-dialogen ikke viser en gammel/tom liste som om den var fersk. */
export async function hentTripletex({ kast = false } = {}) {
  if (tt.finnes === false || !lager.bedrift) return;
  try {
    tt.status = await rpc('tripletex_status', { p_bedrift: lager.bedrift.id });
    tt.finnes = true;
  } catch (e) {
    if (e.kode === 'PGRST202' || e.status === 404) { tt.finnes = false; return; }
    throw e;
  }
  if (tt.status?.status !== 'koblet' || !harNivaa('kunder', 'se')) { tt.kunder = new Map(); tt.rader = []; return; }
  // Feiler kallet (nett/5xx), beholdes forrige liste: kundene skal ikke se «ikke koblet» ut på grunn av ett feilet kall.
  let liste;
  try { liste = (await rpc('tripletex_kunder', { p_bedrift: lager.bedrift.id })) ?? []; } catch (e) { if (kast) throw e; return; }
  const m = new Map();
  tt.rader = (Array.isArray(liste) ? liste : liste.kunder ?? []).filter((k) => k && typeof k.tripletex_id === 'number');
  for (const k of tt.rader) {
    if (k?.kunde_id && ['ny', 'koblet'].includes(k.valg)) m.set(k.kunde_id, { nr: k.nr ?? null, tripletexId: k.tripletex_id, inaktiv: !!k.inaktiv, fjernet: !!k.fjernet });
  }
  tt.kunder = m;
}

export const tripletexKoblet = () => tt.finnes === true && tt.status?.status === 'koblet';
export const kundeITripletex = (kundeId) => tt.kunder.get(kundeId) ?? null;
export const kanSende = () => tripletexKoblet() && lager.kanSkrive && harNivaa('dokumenter', 'endre') && harNivaa('kunder', 'se');

export async function hentSendinger(kundeId) {
  if (!tripletexKoblet()) return [];
  const liste = (await rpc('tripletex_sendinger', { p_bedrift: lager.bedrift.id, p_kunde: kundeId })) ?? [];
  sendinger.set(kundeId, liste);
  return liste;
}
export const sendingerFor = (kundeId) => sendinger.get(kundeId) ?? [];

/**
 * Fast sending_id per dokument og innhold: samme dokument fra nettsiden lastes aldri opp to ganger (serveren svarer med samme
 * kvittering), men et endret skjema/bilde får en ny id. Appen lager sin egen sending_id per trykk; felles på tvers av appen og
 * nettsiden er dokument_id «<grunn>#<utgave>» (FORMAT.md, jobb 1136), se finnKvittering.
 */
export async function sendingId(type, dokId, innhold) {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`ehk|${lager.bedrift.id}|${type}|${dokId}|${innhold}`)));
  h[6] = (h[6] & 0x0f) | 0x50; h[8] = (h[8] & 0x3f) | 0x80;
  const x = [...h.slice(0, 16)].map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20, 32)}`;
}

const TT_FEIL = {
  ikke_satt_opp: 'Tripletex er ikke satt opp på serveren ennå.',
  kunde_ikke_koblet: 'Kunden er ikke koblet til Tripletex. Koble den med «Koble til Tripletex» på kundekortet.',
  mangler_tilgang: 'Tripletex-koblingen mangler tilgang til dokumentarkivet. Installatøren må gi tilgangen i Tripletex.',
  for_stor: 'Fila er for stor for Tripletex (høyst 10 MB).',
  opptatt: 'Dokumentet sendes allerede. Prøv igjen om et par minutter.',
  tripletex_nede: 'Tripletex svarer ikke nå. Prøv igjen senere.',
  ikke_lov: 'Du har ikke lov til å sende dokumenter til Tripletex.',
  for_ofte: 'For mange sendinger på kort tid. Vent litt og prøv igjen.',
  ikke_innlogget: 'Du er logget ut. Logg inn igjen.',
  ikke_koblet: 'Bedriften er ikke koblet til Tripletex lenger. Installatøren kobler på nytt i appen.',
  koblingen_avvist: 'Tripletex har avvist koblingen. Installatøren må koble bedriften på nytt i appen.',
  prosjekt_borte: 'Prosjektet finnes ikke lenger i Tripletex. Velg prosjekt på nytt i appen.',
};
export function tripletexFeil(e) {
  if (erTotrinnFeil(e)) return TOTRINN_TEKST; // jobb 1732
  if (e instanceof ApiFeil && TT_FEIL[e.kode]) return TT_FEIL[e.kode];
  if (e instanceof ApiFeil && e.status === 0) return 'Får ikke kontakt med Tripletex-tjenesten. Sjekk nettet og prøv igjen.';
  return e?.message || 'Sendingen feilet.';
}

// Pågående sendinger (samme id): et nytt trykk venter på den samme i stedet for å sende igjen.
const paagaar = new Map();
/** «<grunn>#<utgave>»: utgaven = 16 heks-tegn av sha256 av innholdet (som appen, jobb 1136). */
export async function dokumentId(dok) {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(dok.innhold))));
  return `${dok.grunn}#${[...h.slice(0, 8)].map((b) => b.toString(16).padStart(2, '0')).join('')}`;
}

/**
 * Kvitteringen for et dokument: { egen } = samme utgave sendt (fra nettsiden: samme sending_id, eller samme dokument_id fra hvor
 * som helst), { annen } = en annen utgave av samme dokument er sendt (f.eks. fra appen, som lager PDF-en på sin måte). Ren funksjon.
 */
export function finnKvittering(liste, sendingIdNaa, dokIdNaa, grunn) {
  const sendt = liste.filter((s) => s.status === 'sendt');
  const egen = liste.find((s) => s.id === sendingIdNaa) ?? sendt.find((s) => s.dokument_id && s.dokument_id === dokIdNaa) ?? null;
  const annen = egen?.status === 'sendt' ? null
    : sendt.filter((s) => typeof s.dokument_id === 'string' && s.dokument_id.startsWith(`${grunn}#`))
      .sort((a, b) => String(b.sendt_tid).localeCompare(String(a.sendt_tid)))[0] ?? null;
  return { egen, annen };
}

/** Sender ett dokument. dok = { type, dokId, grunn, innhold (versjon/sjekksum), filnavn, lag: async () => Blob, kundeId } */
export function send(dok) {
  const nokkel = `${dok.type}|${dok.dokId}|${dok.innhold}`;
  if (paagaar.has(nokkel)) return paagaar.get(nokkel);
  const p = (async () => {
    if (!kanSende()) throw new Error('Tripletex er ikke koblet, eller du har ikke lov til å sende.');
    if (!kundeITripletex(dok.kundeId)) throw new ApiFeil(409, 'kunde_ikke_koblet', TT_FEIL.kunde_ikke_koblet);
    const id = await sendingId(dok.type, dok.dokId, dok.innhold);
    const blob = await dok.lag();
    if (blob.size > 10 * 1024 * 1024) throw new ApiFeil(413, 'for_stor', TT_FEIL.for_stor);
    const dokId = await dokumentId(dok);
    const svar = await tripletexSend({ bedrift_id: lager.bedrift.id, sending_id: id, kunde_id: dok.kundeId, type: dok.type, filnavn: dok.filnavn, dokument_id: dokId }, blob, dok.filnavn);
    // Kvitteringen fra serveren (også når den var sendt før: samme sendt_tid).
    const liste = sendinger.get(dok.kundeId) ?? [];
    const ny = { id, kunde_id: dok.kundeId, type: dok.type, filnavn: dok.filnavn, status: 'sendt', sendt_tid: svar?.sendt_tid ?? new Date().toISOString(), feil: null, dokument_id: dokId };
    sendinger.set(dok.kundeId, [ny, ...liste.filter((s) => s.id !== id)]);
    tegnPaaNytt();
    return ny;
  })().finally(() => paagaar.delete(nokkel));
  paagaar.set(nokkel, p);
  return p;
}

/** Kvitteringen for dokumentet: { egen, annen } (se finnKvittering). */
export async function kvittering(dok) {
  return finnKvittering(sendingerFor(dok.kundeId), await sendingId(dok.type, dok.dokId, dok.innhold), await dokumentId(dok), dok.grunn);
}

// ---------------------------------------------------------------- dokumentene som kan sendes

const dato = (d) => (d ? `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}` : '');
const tidTekst = (iso) => { if (!iso) return ''; const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : `${dato(d)} kl. ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const filnavnRen = (s) => String(s).replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').replace(/\s+/g, ' ').trim().slice(0, 110);

export function skjemaDok(u) {
  const k = lager.kunder.get(u.kunde_id);
  // Innholdet = utfyllingens versjon + svarenes versjoner (et nytt svar gir ny sending).
  const svarV = (u.punkter ?? []).map((p) => svarFor(u, p.id)?.versjon ?? 0).join('.');
  return {
    type: 'sjekkliste', dokId: u.id, grunn: `sjekkliste:${u.id}`, innhold: `${u.versjon}:${svarV}`, kundeId: u.kunde_id,
    filnavn: filnavnRen(`${u.tittel} – ${k?.navn ?? 'kunde'} ${dato(new Date(u.levert_tid ?? u.laget_tid))}.pdf`),
    lag: async () => new Blob([await lagSkjemaPdf(u)], { type: 'application/pdf' }),
  };
}

export function bildeDok(b) {
  const k = lager.kunder.get(b.kunde_id);
  const pdf = erPdf(b);
  const medPunkter = !pdf && telling(b.data).total > 0;
  const navn = `${pdf ? 'Tegning' : medPunkter ? 'Tegning med punkter' : 'Bilde'} – ${k?.navn ?? 'kunde'} ${dato(bildeTid(b) ?? new Date(b.endret_tid))}`;
  const endelse = pdf || medPunkter ? 'pdf' : (b.fil_sti.split('.').pop() || 'jpg').toLowerCase();
  return {
    type: 'bilde', dokId: b.id, grunn: `bilde:${b.id}`, innhold: `${b.sjekksum ?? b.fil_sti}:${medPunkter ? JSON.stringify(b.data?.punkter ?? null).length + ':' + b.versjon : ''}`,
    kundeId: b.kunde_id, filnavn: filnavnRen(`${navn}.${endelse}`),
    lag: async () => (medPunkter ? new Blob([await lagTegningPdf(b)], { type: 'application/pdf' }) : fil(b.fil_sti)),
  };
}

export function kundeDok(kundeId) {
  const k = lager.kunder.get(kundeId);
  // Alt oversikten viser: kunden, oppgavene og tildelingene (status/hvem/når), skjema og bilder.
  const innhold = [k?.versjon, ...[...lager.oppgaver.values()].filter((o) => o.kunde_id === kundeId)
    .map((o) => `${o.id.slice(0, 8)}${o.versjon}t${lager.tildeling.get(o.id)?.versjon ?? 0}`),
    ...skjemaForKunde(kundeId).map((u) => u.versjon), ...bilderForKunde(kundeId).map((b) => b.versjon)].join('.');
  return {
    type: 'kundepdf', dokId: kundeId, grunn: `kundeoversikt:${kundeId}`, innhold, kundeId,
    filnavn: filnavnRen(`Dokumentasjon – ${k?.navn ?? 'kunde'} ${dato(new Date())}.pdf`),
    lag: async () => new Blob([await lagKundePdf(kundeId)], { type: 'application/pdf' }),
  };
}

/** Et skjema sendes bare når det er ferdig: godkjent, eller levert uten krav om godkjenning (ikke før avvik er godkjent). */
export const kanSendesSkjema = (u) => u.status === 'godkjent' || (u.status === 'levert' && !u.krever_godkjenning);

/** Klart til Tripletex: ferdig (godkjent/levert) og uten bilder eller signatur som mangler. */
export const kanSendesKomplett = (u) => kanSendesSkjema(u) && !manglerBilder(u);

/** Bilder som bare hører til et skjemasvar (de er med i skjema-PDF-en og sendes ikke for seg). */
export function skjemaBilder() {
  const s = new Set();
  for (const sv of lager.svar.values()) for (const id of sv.bilder ?? []) s.add(id);
  return s;
}

/** Alt for kunden som kan sendes: leverte/godkjente skjema og kundens bilder/tegninger. */
export function dokumenterForKunde(kundeId) {
  const iSkjema = skjemaBilder();
  return [
    ...skjemaForKunde(kundeId).filter(kanSendesKomplett).map(skjemaDok),
    ...bilderForKunde(kundeId).filter((b) => !iSkjema.has(b.id)).map(bildeDok),
  ];
}

// ---------------------------------------------------------------- PDF-ene

let firma = null;
export async function firmaHode() {
  if (firma?.id === lager.bedrift.id) return firma;
  const f = { id: lager.bedrift.id, navn: lager.bedrift.navn, orgnr: null, logo: null };
  try {
    // Firmahodet (navn, org.nr., logo) – samme felt som appens PDF-er. Huskes bare når hentingen lyktes.
    // Adresse og telefon (jobb 1518, K8) leses når basen har kolonnene; ellers hodet som før.
    const grunn = `/rest/v1/bedrift?id=eq.${lager.bedrift.id}&select=`;
    const [b] = await kall('GET', `${grunn}navn,org_nr,logo_sti,adresse,telefon`).catch(() => kall('GET', `${grunn}navn,org_nr,logo_sti`));
    if (b) {
      f.navn = b.navn || f.navn; f.orgnr = b.org_nr || null;
      f.adresse = b.adresse || null; f.telefon = b.telefon || null;
      if (b.logo_sti) f.logo = await somJpeg(await fil(b.logo_sti), 400).catch(() => null);
    }
    firma = f;
  } catch { /* bare navnet denne gangen; prøves igjen neste PDF */ }
  return f;
}

/** Linjene under firmanavnet i PDF-hodet: org.nr., adresse og telefon (bare det som finnes). */
export function hodeLinjer(f) {
  const l = [];
  if (f.orgnr) l.push(`Org.nr. ${f.orgnr}`);
  const ad = [f.adresse, f.telefon ? `Tlf. ${f.telefon}` : null].filter(Boolean).join(' · ');
  if (ad) l.push(ad);
  return l;
}

function lagHode(f, tittel) {
  return (p, nr) => {
    let x = 48;
    if (f.logo) {
      const h = 34; const b = Math.min(120, (f.logo.b / f.logo.h) * h);
      if (p.bilde(f.logo.bytes, 48, 36, b, h)) x = 48 + b + 12;
    }
    p.tekst(f.navn, x, 52, { str: 13, fet: true });
    const under = hodeLinjer(f);
    under.forEach((l, i) => p.tekst(l, x, 65 + i * 10, { str: 8.5, rgb: [107, 107, 112] }));
    p.tekst(nr > 1 ? `${tittel} (forts.)` : '', A4.b - 48 - 160, 52, { str: 9, rgb: [107, 107, 112] });
    p.linje(48, 80, A4.b - 48, 80, { rgb: [255, 214, 10], tykk: 2 });
    return 96;
  };
}
const lagFot = (tekst) => (p, nr) => p.tekst(`${tekst} · side ${nr}`, 48, A4.h - 28, { str: 8, rgb: [140, 140, 145] });

const GRA = [107, 107, 112]; const ROD = [198, 40, 40]; const GRONN = [46, 125, 50];

async function bildeInn(fl, b, maksH = 220) {
  try {
    const j = await somJpeg(await fil(b.fil_sti), 1400);
    const skala = Math.min(fl.bredde / j.b, maksH / j.h, 1.2);
    const bb = j.b * skala; const hh = j.h * skala;
    fl.plass(hh + 6);
    fl.p.bilde(j.bytes, fl.marg, fl.y, bb, hh);
    fl.y += hh + 6;
    return { x: fl.marg, y: fl.y - hh - 6, b: bb, h: hh };
  } catch {
    fl.avsnitt('(bildet kunne ikke hentes)', { str: 9, rgb: GRA });
    return null;
  }
}

/** Skjema-PDF: firmahode, kunde, punktene med svar (AVVIK i rødt), bilder og signatur. */
export async function lagSkjemaPdf(u) {
  const f = await firmaHode();
  const k = lager.kunder.get(u.kunde_id);
  const p = new Pdf({ tittel: u.tittel });
  const fl = new Flyt(p, { hode: lagHode(f, u.tittel), fot: lagFot(`${u.tittel} · laget ${tidTekst(new Date().toISOString())}`) });
  fl.avsnitt(u.tittel, { str: 18, fet: true, etter: 6 });
  const info = [
    ['Kunde', [k?.navn, k?.adresse].filter(Boolean).join(', ')],
    ['Sted', u.sted], ['Status', skjemaStatus(u).tekst],
    ['Levert', u.levert_tid ? `${tidTekst(u.levert_tid)}${u.levert_av ? ` av ${navnPaa(u.levert_av)}` : ''}` : ''],
    ['Godkjent', u.godkjent_tid ? `${tidTekst(u.godkjent_tid)}${u.godkjent_av ? ` av ${navnPaa(u.godkjent_av)}` : ''}` : ''],
    ['Merknad', u.godkjent_merknad],
  ].filter(([, v]) => v);
  for (const [n, v] of info) {
    fl.plass(14);
    p.tekst(n, fl.marg, fl.y + 10, { str: 10, rgb: GRA });
    const linjer = brytLinjer(v, 10, fl.bredde - 90);
    linjer.forEach((l, i) => { if (i) fl.plass(13); p.tekst(l, fl.marg + 90, fl.y + 10, { str: 10 }); fl.y += 13; });
  }
  const avvik = antallAvvik(u);
  fl.luft(4);
  fl.avsnitt(avvik ? `${avvik} avvik` : 'Ingen avvik', { str: 11, fet: true, rgb: avvik ? ROD : GRONN });
  fl.strek();
  let nr = 0;
  for (const pk of u.punkter ?? []) {
    nr++;
    const sv = svarFor(u, pk.id);
    const t = punktType(pk);
    fl.plass(40);
    fl.avsnitt(`${nr}. ${pk.tekst}`, { str: 11, fet: true, etter: 2 });
    if (pk.henvisning) fl.avsnitt(pk.henvisning, { str: 8, rgb: GRA, innrykk: 14, etter: 2 });
    if (t === '') {
      const s = sv?.svar;
      const [tekst, rgb] = s === 'ok' ? ['OK', GRONN] : s === 'avvik' ? ['AVVIK', ROD] : s === 'ikke_aktuelt' ? ['Ikke relevant', GRA] : ['Ikke svart', GRA];
      fl.avsnitt(tekst, { str: 11, fet: true, rgb, innrykk: 14, etter: 2 });
      if (sv?.kommentar) fl.avsnitt(sv.kommentar, { str: 10, rgb: s === 'avvik' ? ROD : undefined, innrykk: 14, etter: 2 });
    } else if (t === 'tekst' || t === 'tall') {
      fl.avsnitt(sv?.kommentar ? sv.kommentar : 'Ikke svart', { str: 10, rgb: sv?.kommentar ? undefined : GRA, innrykk: 14, etter: 2 });
    } else if (!(sv?.bilder ?? []).length) {
      fl.avsnitt(t === 'signatur' ? 'Ikke signert' : 'Ikke svart', { str: 10, rgb: GRA, innrykk: 14, etter: 2 });
    }
    if (t !== '' && t !== 'tekst' && t !== 'tall' && sv?.kommentar) fl.avsnitt(sv.kommentar, { str: 10, innrykk: 14, etter: 2 });
    for (const bid of sv?.bilder ?? []) {
      const b = lager.bilder.get(bid);
      if (b?.fil_sti && !b.slettet_tid) await bildeInn(fl, b, t === 'signatur' ? 70 : 200);
      else fl.avsnitt('(bildet er ikke kommet fra telefonen ennå)', { str: 9, rgb: GRA, innrykk: 14 });
    }
    if (sv?.svart_av || sv?.enhet_tid) fl.avsnitt([sv.svart_av ? navnPaa(sv.svart_av) : null, tidTekst(sv.enhet_tid)].filter(Boolean).join(' · '), { str: 8, rgb: GRA, innrykk: 14 });
    fl.luft(6);
  }
  return p.lag();
}

/** Tegning (bilde) med punktene tegnet oppå og tellingen under. */
export async function lagTegningPdf(b) {
  const f = await firmaHode();
  const k = lager.kunder.get(b.kunde_id);
  const p = new Pdf({ tittel: 'Tegning med punkter' });
  const fl = new Flyt(p, { hode: lagHode(f, 'Tegning'), fot: lagFot(`Tegning med punkter · ${k?.navn ?? ''}`) });
  fl.avsnitt(`Tegning – ${k?.navn ?? ''}`, { str: 16, fet: true });
  if (bildeKommentar(b)) fl.avsnitt(bildeKommentar(b), { str: 10 });
  const r = await bildeInn(fl, b, Math.max(200, A4.h - fl.y - 160));
  if (r) {
    const rad = Math.max(4, Math.min(9, Math.max(r.b, r.h) * 0.018));
    for (const s of lesPunkter(b.data)) {
      if (s.side !== 0) continue;
      for (const pk of s.punkter) {
        const cx = r.x + pk.x * r.b; const cy = r.y + pk.y * r.h;
        const hex = kursFarge(pk.kurs); const rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
        if (pk.symbol === 'tekst') {
          const t = (pk.tekst || 'Tekst').slice(0, 40);
          p.rekt(cx - 2, cy - rad, t.length * rad * 0.55 + 6, rad * 2, { fyll: [255, 255, 255], strek: rgb });
          p.tekst(t, cx + 1, cy + rad * 0.4, { str: rad * 1.0 });
        } else {
          p.sirkel(cx, cy, rad, { fyll: rgb, strek: [255, 255, 255] });
          const kort = SYMBOLER[pk.symbol]?.kort ?? '?';
          p.tekst(kort, cx - rad * 0.3, cy + rad * 0.38, { str: rad * 1.05, fet: true, rgb: [255, 255, 255] });
          if (pk.kurs) p.tekst(String(pk.kurs), cx + rad * 0.9, cy - rad * 0.7, { str: rad * 0.9, fet: true, rgb });
        }
      }
    }
  }
  fl.luft(6);
  const t = telling(b.data);
  fl.avsnitt('Telling', { str: 12, fet: true });
  for (const l of t.linjer) fl.avsnitt(`${l.tekst}`, { str: 11, innrykk: 10, etter: 1 });
  fl.avsnitt(`Symboler: ${Object.values(SYMBOLER).map((s) => `${s.kort} = ${s.navn.toLowerCase()}`).join(', ')}. Tall ved symbolet = kursnummer.`, { str: 8, rgb: GRA });
  return p.lag();
}

/** Kundens dokumentasjon: kunde, oppgaver, skjema og bilder (oversikt). */
export async function lagKundePdf(kundeId) {
  const f = await firmaHode();
  const k = lager.kunder.get(kundeId);
  const p = new Pdf({ tittel: `Dokumentasjon – ${k?.navn ?? ''}` });
  const fl = new Flyt(p, { hode: lagHode(f, 'Dokumentasjon'), fot: lagFot(`Dokumentasjon · ${k?.navn ?? ''} · laget ${tidTekst(new Date().toISOString())}`) });
  fl.avsnitt(`Dokumentasjon – ${k?.navn ?? ''}`, { str: 18, fet: true, etter: 6 });
  for (const [n, v] of [['Adresse', k?.adresse], ['Telefon', k?.telefon], ['E-post', k?.epost]]) if (v) fl.avsnitt(`${n}: ${v}`, { str: 10 });
  fl.strek();
  const oppg = [...lager.oppgaver.values()].filter((o) => o.kunde_id === kundeId && synlig(o));
  const ferdige = oppg.filter((o) => o.ferdig || lager.tildeling.get(o.id)?.status === 'ferdig');
  fl.avsnitt(`Utført arbeid (${ferdige.length})`, { str: 13, fet: true });
  for (const o of ferdige) {
    const t = lager.tildeling.get(o.id);
    const hvem = t?.medlem_id ? lager.medlemmer.find((m) => m.medlem_id === t.medlem_id)?.navn : null;
    const naar = t?.status === 'ferdig' && t.status_tid ? tidTekst(t.status_tid) : typeof o.data?.utfort === 'number' ? tidTekst(new Date(o.data.utfort * 1000).toISOString()) : '';
    fl.avsnitt(`• ${o.tekst}`, { str: 10, innrykk: 6, etter: 0 });
    if (hvem || naar) fl.avsnitt([naar, hvem].filter(Boolean).join(' · '), { str: 8, rgb: GRA, innrykk: 18 });
  }
  if (!ferdige.length) fl.avsnitt('Ingen ferdige oppgaver ennå.', { str: 10, rgb: GRA });
  const aapne = oppg.length - ferdige.length;
  if (aapne) fl.avsnitt(`${aapne} oppgave${aapne === 1 ? '' : 'r'} gjenstår.`, { str: 10, rgb: GRA });
  fl.luft(6);
  const skjema = skjemaForKunde(kundeId).filter((u) => u.status !== 'pagaar');
  fl.avsnitt(`Skjema (${skjema.length})`, { str: 13, fet: true });
  for (const u of skjema) {
    const a = antallAvvik(u);
    fl.avsnitt(`${u.tittel} – ${skjemaStatus(u).tekst}${u.levert_tid ? `, levert ${tidTekst(u.levert_tid)}` : ''}${a ? ` – ${a} avvik` : ''}`, { str: 10, innrykk: 6, rgb: a ? ROD : undefined, etter: 1 });
  }
  if (!skjema.length) fl.avsnitt('Ingen leverte skjema.', { str: 10, rgb: GRA });
  fl.luft(6);
  const bilder = bilderForKunde(kundeId);
  fl.avsnitt(`Bilder og tegninger (${bilder.length})`, { str: 13, fet: true });
  for (const b of bilder) {
    const t = telling(b.data);
    const tekst = [erPdf(b) ? 'Tegning (PDF)' : 'Bilde', bildeTid(b) ? dato(bildeTid(b)) : '', bildeKommentar(b), t.total ? `punkter: ${tellingTekst(t)}` : ''].filter(Boolean).join(' – ');
    fl.avsnitt(tekst, { str: 10, innrykk: 6, etter: 1 });
  }
  if (!bilder.length) fl.avsnitt('Ingen bilder.', { str: 10, rgb: GRA });
  return p.lag();
}

/** PDF av én jobb (jobb 1166, «Last ned PDF» i jobbpanelet): tekst, kunde, montør, frist, liste, notat og sjekkliste. */
export async function lagJobbPdf(o) {
  const f = await firmaHode();
  const k = o.kunde_id ? lager.kunder.get(o.kunde_id) : null;
  const t = lager.tildeling.get(o.id);
  const m = t?.medlem_id ? lager.medlemmer.find((x) => x.medlem_id === t.medlem_id) : null;
  const p = new Pdf({ tittel: `Jobb – ${o.tekst ?? ''}` });
  const fl = new Flyt(p, { hode: lagHode(f, 'Jobb'), fot: lagFot(`Jobb · ${o.tekst ?? ''} · laget ${tidTekst(new Date().toISOString())}`) });
  fl.avsnitt(o.tekst || '(uten tekst)', { str: 18, fet: true, etter: 6 });
  const frist = typeof o.data?.frist === 'number' ? dato(new Date(o.data.frist * 1000)) : null;
  const liste = typeof o.data?.liste === 'string' ? o.data.liste : '';
  for (const [n, v] of [['Kunde', k ? [k.navn, k.adresse].filter(Boolean).join(', ') : ''], ['Telefon', k?.telefon], ['Montør', m?.navn], ['Frist', frist], ['Liste', liste],
    ['Status', o.ferdig || t?.status === 'ferdig' ? 'Ferdig' : t?.status === 'tatt' ? 'Tatt' : 'Åpen']]) if (v) fl.avsnitt(`${n}: ${v}`, { str: 10 });
  fl.strek();
  const notat = String(o.data?.notat ?? '').trim();
  fl.avsnitt('Notat', { str: 13, fet: true });
  fl.avsnitt(notat || 'Ingen notat.', { str: 10, rgb: notat ? undefined : GRA });
  const sj = Array.isArray(o.data?.sjekkliste) ? o.data.sjekkliste.filter((x) => x && typeof x.tekst === 'string') : [];
  if (sj.length) {
    fl.luft(6);
    fl.avsnitt('Sjekkliste', { str: 13, fet: true });
    for (const x of sj) {
      if (x.type === 'overskrift') fl.avsnitt(x.tekst, { str: 11, fet: true, etter: 2 });
      else if (x.type === 'tekst') fl.avsnitt(x.tekst, { str: 10, innrykk: 6, rgb: GRA, etter: 1 });
      else fl.avsnitt(`${x.ferdig ? '[x]' : '[  ]'} ${x.tekst}`, { str: 10, innrykk: 6, rgb: x.ferdig ? GRONN : undefined, etter: 1 });
    }
  }
  return p.lag();
}
