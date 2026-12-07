// Appdata på kundekortet (bare lesing): rom og romkart, kursfortegnelser, besøk og beregninger.
// All tekst med textContent (el fra ui.js). Ingenting lagres i nettleseren: bare en cache i minnet som tømmes ved utlogging.
import { kall } from './api.js';
import { harNivaa } from './data.js';
import { filAdresse } from './dok.js';
import { el } from './ui.js';

const SVG = 'http://www.w3.org/2000/svg';
export const FORNY_MS = 60_000;
const APPLE_TIL_UNIX = 978_307_200; // sekunder mellom 1970 og 2001

/** Eksakte kolonner per tabell (aldri *). */
export const KOLONNER_APP = {
  anlegg: 'id,kunde_id,navn,adresse,beskrivelse,versjon,endret_tid',
  etasje: 'id,anlegg_id,navn,nummer,tegning_sti,data,versjon,endret_tid',
  rom: 'id,etasje_id,kunde_id,navn,data,versjon,endret_tid',
  rom_skjema: 'id,rom_id,navn,data,versjon,endret_tid',
  kursfortegnelse: 'id,kunde_id,tittel,data,versjon,endret_tid',
  besok: 'id,kunde_id,notat,data,versjon,endret_tid',
  beregning: 'id,kunde_id,type,tittel,data,versjon,endret_tid',
};

export const ROM_KONTROLL = {
  varmefolieKontroll: 'Varmefolie-kontroll',
  varmekabelKontroll: 'Varmekabel-kontroll',
  varmekabelUtlegg: 'Varmekabel-utlegg',
};

// ---------------------------------------------------------------- rene funksjoner

const tall = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const tekstEllerStrek = (v) => (v == null || String(v).trim() === '' ? '–' : String(v));
const komma = (n, d) => n.toFixed(d).replace('.', ',');

/** Areal i m² av et gulvpolygon (skolisseformelen). Færre enn 3 punkter eller ugyldige punkter gir null. */
export function arealAv(punkter) {
  if (!Array.isArray(punkter)) return null;
  const p = punkter.filter((q) => tall(q?.x) != null && tall(q?.y) != null);
  if (p.length < 3 || p.length !== punkter.length) return null;
  let s = 0;
  for (let i = 0; i < p.length; i++) {
    const a = p[i];
    const b = p[(i + 1) % p.length];
    s += a.x * b.y - b.x * a.y;
  }
  return Math.abs(s) / 2;
}
export const arealTekst = (a) => (a == null ? '–' : `${komma(a, 1)} m²`);
export const meterTekst = (m) => (tall(m) == null ? '–' : `${komma(m, 2)} m`);

/** Sekunder siden 1970 (appens vanlige dato) til Date. */
export const datoFraUnix = (s) => (tall(s) == null ? null : new Date(s * 1000));
/** Apple-dato (sekunder siden 2001) til Date. */
export const datoFraApple = (s) => (tall(s) == null ? null : new Date((s + APPLE_TIL_UNIX) * 1000));
export function datoTekst(d) {
  if (!(d instanceof Date) || Number.isNaN(d.getTime())) return '–';
  return `${d.getDate()}.${d.getMonth() + 1}.${d.getFullYear()}`;
}

export const KURS_KOLONNER = ['Kurs', 'Beskrivelse', 'Vern', 'Kar.', 'In (A)', 'Poler', 'Kabel', 'Tverrsnitt', 'Lengde (m)', 'Ref.inst.', 'Jordfeil'];

/** Én kurs til en rad med celletekster i samme rekkefølge som KURS_KOLONNER. Manglende felt blir «–». */
export function kursRad(k) {
  const jf = [k?.jordfeilMA, k?.jordfeilType].filter((v) => v != null && String(v).trim() !== '');
  return [
    tekstEllerStrek(k?.kursnr), tekstEllerStrek(k?.beskrivelse), tekstEllerStrek(k?.verntype), tekstEllerStrek(k?.karakteristikk),
    tekstEllerStrek(k?.inA), tekstEllerStrek(k?.poler), tekstEllerStrek(k?.kabeltype), tekstEllerStrek(k?.ledereOgTverrsnittRaw),
    tekstEllerStrek(k?.lengdeMInput), tekstEllerStrek(k?.refInstallasjonsmate),
    jf.length ? (jf.length === 2 ? `${jf[0]} mA ${jf[1]}` : String(jf[0])) : '–',
  ];
}
export const kursRader = (kurser) => (Array.isArray(kurser) ? kurser : []).map(kursRad);

/** Punktene til SVG-tegningen: skalert inn i bredde × høyde med margin, y snudd (opp er opp). */
export function svgPunkter(punkter, bredde = 120, hoyde = 90, margin = 6) {
  const p = (Array.isArray(punkter) ? punkter : []).filter((q) => tall(q?.x) != null && tall(q?.y) != null);
  if (p.length < 3) return null;
  const xs = p.map((q) => q.x);
  const ys = p.map((q) => q.y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const w = Math.max(...xs) - minX || 1;
  const h = Math.max(...ys) - minY || 1;
  const s = Math.min((bredde - 2 * margin) / w, (hoyde - 2 * margin) / h);
  const ox = (bredde - w * s) / 2;
  const oy = (hoyde - h * s) / 2;
  return p.map((q) => [Math.round((ox + (q.x - minX) * s) * 100) / 100, Math.round((hoyde - (oy + (q.y - minY) * s)) * 100) / 100]);
}

/** Setter sammen anlegg → etasjer → rom (+ rom uten etasje) fra de rå radene. */
export function byggTre({ anlegg = [], etasjer = [], rom = [], skjema = [] } = {}) {
  const skjemaPerRom = new Map();
  for (const s of skjema) {
    if (!skjemaPerRom.has(s.rom_id)) skjemaPerRom.set(s.rom_id, []);
    skjemaPerRom.get(s.rom_id).push(s);
  }
  const medSkjema = (r) => ({ ...r, skjema: skjemaPerRom.get(r.id) ?? [] });
  const sorter = (a, b) => (a.nummer ?? 0) - (b.nummer ?? 0) || String(a.navn ?? '').localeCompare(String(b.navn ?? ''), 'nb');
  const romSort = (a, b) => String(a.navn ?? '').localeCompare(String(b.navn ?? ''), 'nb', { numeric: true });
  const tre = anlegg.map((a) => ({
    ...a,
    etasjer: etasjer.filter((e) => e.anlegg_id === a.id).sort(sorter).map((e) => ({
      ...e, rom: rom.filter((r) => r.etasje_id === e.id).sort(romSort).map(medSkjema),
    })),
  }));
  const etasjeIder = new Set(etasjer.map((e) => e.id));
  const utenEtasje = rom.filter((r) => !r.etasje_id || !etasjeIder.has(r.etasje_id)).sort(romSort).map(medSkjema);
  return { anlegg: tre, utenEtasje };
}

const nyesteForst = (a, b) => (b.tid ?? 0) - (a.tid ?? 0);
export function sorterBesok(liste) {
  return liste.map((b) => ({ ...b, tid: tall(b.data?.dato) ?? tall(b.data?.opprettet) ?? 0 })).sort(nyesteForst);
}
export function sorterBeregninger(liste) {
  return liste.map((b) => ({ ...b, tid: tall(b.data?.opprettet) ?? 0 })).sort(nyesteForst);
}

// ---------------------------------------------------------------- henting og cache (bare minne)

const cache = new Map(); // kundeId -> { status, data, feil, tid, lop }

export function tomAppData() { cache.clear(); }

const inn = (ider) => `in.(${ider.join(',')})`;
const hent = (tabell, filter) => kall('GET', `/rest/v1/${tabell}?select=${KOLONNER_APP[tabell]}&${filter}&slettet_tid=is.null`);
const iBitar = (ider, n = 80) => { const u = []; for (let i = 0; i < ider.length; i += n) u.push(ider.slice(i, i + n)); return u; };
const hentMange = async (tabell, felt, ider) => (ider.length ? (await Promise.all(iBitar(ider).map((b) => hent(tabell, `${felt}=${inn(b)}`)))).flat() : []);

async function hentAlt(kundeId, tilgang) {
  const id = encodeURIComponent(kundeId);
  const ut = { tre: null, kurs: [], besok: [], beregninger: [] };
  const jobber = [];
  if (tilgang.rom) {
    jobber.push((async () => {
      const anlegg = await hent('anlegg', `kunde_id=eq.${id}&order=navn`);
      const etasjer = await hentMange('etasje', 'anlegg_id', anlegg.map((a) => a.id));
      const [romEtasje, romKunde] = await Promise.all([
        hentMange('rom', 'etasje_id', etasjer.map((e) => e.id)),
        hent('rom', `kunde_id=eq.${id}`),
      ]);
      const rom = [...new Map([...romEtasje, ...romKunde].map((r) => [r.id, r])).values()];
      const skjema = await hentMange('rom_skjema', 'rom_id', rom.map((r) => r.id));
      ut.tre = byggTre({ anlegg, etasjer, rom, skjema });
    })());
  }
  if (tilgang.kurs) jobber.push(hent('kursfortegnelse', `kunde_id=eq.${id}&order=endret_tid.desc`).then((r) => { ut.kurs = r; }));
  if (tilgang.kunder) {
    jobber.push(hent('besok', `kunde_id=eq.${id}`).then((r) => { ut.besok = sorterBesok(r); }));
    jobber.push(hent('beregning', `kunde_id=eq.${id}`).then((r) => { ut.beregninger = sorterBeregninger(r); }));
  }
  await Promise.all(jobber);
  return ut;
}

const tilganger = () => ({ rom: harNivaa('rom', 'se'), kurs: harNivaa('kursfortegnelser', 'se'), kunder: harNivaa('kunder', 'se') });

/** Henter (eller gjenbruker) appdata for en kunde. Lover aldri å kaste: feil legges i cache-oppføringen. */
export function hentAppData(kundeId, { tving = false } = {}) {
  const c = cache.get(kundeId);
  if (c?.lop) return c.lop;
  if (c && c.status === 'klar' && !tving && Date.now() - c.tid < FORNY_MS) return Promise.resolve(c);
  const ny = c ?? { status: 'henter', data: null, feil: null, tid: 0, lop: null };
  cache.set(kundeId, ny);
  ny.lop = hentAlt(kundeId, tilganger()).then((d) => {
    ny.data = d; ny.status = 'klar'; ny.feil = null; ny.tid = Date.now();
  }).catch((e) => {
    ny.feil = e?.message || 'Noe gikk galt.'; ny.status = ny.data ? 'klar' : 'feil'; ny.tid = Date.now();
  }).then(() => { ny.lop = null; return ny; });
  return ny.lop;
}

// ---------------------------------------------------------------- faner

const FANER = [
  { kode: 'rom', tekst: 'Rom og romkart', tillat: (t) => t.rom, antall: (d) => (d.tre ? d.tre.anlegg.reduce((s, a) => s + a.etasjer.reduce((q, e) => q + e.rom.length, 0), 0) + d.tre.utenEtasje.length : 0) },
  { kode: 'kurs', tekst: 'Kursfortegnelse', tillat: (t) => t.kurs, antall: (d) => d.kurs.length },
  { kode: 'besok', tekst: 'Besøk', tillat: (t) => t.kunder, antall: (d) => d.besok.length },
  { kode: 'beregning', tekst: 'Beregninger', tillat: (t) => t.kunder, antall: (d) => d.beregninger.length },
];

export function appFaner(k) {
  const t = tilganger();
  const d = k ? cache.get(k.id) : null;
  return FANER.filter((f) => f.tillat(t)).map((f) => ({ kode: f.kode, tekst: f.tekst, antall: d?.data ? f.antall(d.data) : null }));
}

const TOM = {
  rom: 'Ingen rom på denne kunden ennå (lages i appen).',
  kurs: 'Ingen kursfortegnelser på denne kunden ennå (lages i appen).',
  besok: 'Ingen besøk på denne kunden ennå (lages i appen).',
  beregning: 'Ingen beregninger på denne kunden ennå (lages i appen).',
};

export function appFaneInnhold(k, kode, tegn) {
  const f = FANER.find((x) => x.kode === kode);
  if (!f || !k) return [];
  const c = cache.get(k.id);
  // Ny henting: første gang, når dataene er eldre enn 60 s, eller 5 s etter en feil (nettet kan være tilbake).
  if (!c || (!c.lop && ((c.status === 'klar' && Date.now() - c.tid >= FORNY_MS) || (c.status === 'feil' && Date.now() - c.tid >= 5000)))) {
    hentAppData(k.id).then(() => { try { tegn?.(); } catch { /* skjermen kan være borte */ } });
  }
  const naa = cache.get(k.id);
  if (!naa || (naa.status === 'henter' && !naa.data)) return [el('div', { klasse: 'tom', tekst: 'Henter …' })];
  if (naa.status === 'feil') return [el('div', { klasse: 'tom', 'data-test': 'appdata-feil', tekst: `Kunne ikke hente: ${naa.feil}` })];
  const d = naa.data;
  const ut = [];
  if (naa.feil) ut.push(el('div', { klasse: 'liten', tekst: `Kunne ikke oppdatere: ${naa.feil}` }));
  if (f.antall(d) === 0) { ut.push(el('div', { klasse: 'tom', tekst: TOM[kode] })); return ut; }
  if (kode === 'rom') ut.push(...visRom(d.tre));
  else if (kode === 'kurs') ut.push(...d.kurs.map(visKursfortegnelse));
  else if (kode === 'besok') ut.push(...d.besok.map(visBesok));
  else ut.push(...d.beregninger.map(visBeregning));
  return ut;
}

// ---------------------------------------------------------------- visning

function gulvTegning(punkter) {
  const p = svgPunkter(punkter);
  if (!p) return null;
  const s = document.createElementNS(SVG, 'svg');
  s.setAttribute('viewBox', '0 0 120 90');
  s.setAttribute('class', 'rom-svg');
  s.setAttribute('role', 'img');
  s.setAttribute('aria-label', 'Gulvplan');
  const g = document.createElementNS(SVG, 'polygon');
  g.setAttribute('points', p.map((q) => q.join(',')).join(' '));
  s.append(g);
  return s;
}

function romKort(r) {
  const d = r.data ?? {};
  const g = d.geometri ?? {};
  const areal = arealAv(g.gulv?.punkter);
  const tegning = gulvTegning(g.gulv?.punkter);
  const kontroller = r.skjema.map((s) => ROM_KONTROLL[s.navn] ?? s.navn).filter(Boolean);
  const linjer = [
    ['Romtype', d.romtype], ['Areal', areal == null ? null : arealTekst(areal)], ['Takhøyde', tall(g.takhoyde) == null ? null : meterTekst(g.takhoyde)], ['Notater', d.notater],
  ].filter(([, v]) => v != null && String(v).trim() !== '');
  return el('div', { klasse: 'rom-kort', 'data-test': 'rom-kort' },
    el('div', { klasse: 'rom-tekst' },
      el('div', { klasse: 'rom-navn', tekst: r.navn || 'Rom uten navn' }),
      el('dl', { klasse: 'rom-info' }, linjer.flatMap(([n, v]) => [el('dt', { tekst: n }), el('dd', { tekst: String(v) })])),
      kontroller.length ? el('div', { klasse: 'rom-kontroller' }, kontroller.map((n) => el('span', { klasse: 'brikke', tekst: n }))) : null),
    tegning);
}

function etasjeTegning(e) {
  const boks = el('div', { klasse: 'etasje-tegning' });
  const knapp = el('button', {
    type: 'button', klasse: 'liten-knapp', tekst: 'Vis etasjetegning',
    onclick: async () => {
      knapp.disabled = true;
      try {
        const adresse = await filAdresse(e.tegning_sti);
        boks.replaceChildren(el('img', { src: adresse, alt: `Etasjetegning ${e.navn ?? ''}`.trim() }));
      } catch (x) {
        knapp.disabled = false;
        boks.append(el('div', { klasse: 'liten', tekst: `Kunne ikke hente tegningen: ${x?.message || 'ukjent feil'}` }));
      }
    },
  });
  boks.append(knapp);
  return boks;
}

function visRom(tre) {
  const ut = [];
  for (const a of tre.anlegg) {
    ut.push(el('div', { klasse: 'kort app-blokk', 'data-test': 'anlegg' },
      el('h2', { tekst: a.navn || 'Anlegg uten navn' }),
      a.adresse ? el('div', { klasse: 'liten', tekst: a.adresse }) : null,
      a.beskrivelse ? el('div', { klasse: 'liten', tekst: a.beskrivelse }) : null,
      a.etasjer.length === 0 ? el('div', { klasse: 'tom', tekst: 'Ingen etasjer ennå.' }) : null,
      a.etasjer.map((e) => el('div', { klasse: 'etasje' },
        el('div', { klasse: 'gruppe', tekst: e.navn || (e.nummer != null ? `Etasje ${e.nummer}` : 'Etasje uten navn') }),
        e.tegning_sti ? etasjeTegning(e) : null,
        e.rom.length === 0 ? el('div', { klasse: 'tom', tekst: 'Ingen rom i denne etasjen.' }) : el('div', { klasse: 'rom-rutenett' }, e.rom.map(romKort))))));
  }
  if (tre.utenEtasje.length) {
    ut.push(el('div', { klasse: 'kort app-blokk', 'data-test': 'rom-uten-etasje' },
      el('div', { klasse: 'gruppe', tekst: 'Rom uten etasje' }),
      el('div', { klasse: 'rom-rutenett' }, tre.utenEtasje.map(romKort))));
  }
  return ut;
}

function visKursfortegnelse(f) {
  const d = f.data ?? {};
  const kurser = d.ios?.kurser;
  const sist = datoFraUnix(d.sistEndret) ?? new Date(f.endret_tid);
  const rader = kursRader(kurser);
  const anl = d.ios?.anlegg ?? {};
  const apple = datoFraApple(anl.dato);
  return el('div', { klasse: 'kort app-blokk', 'data-test': 'kursfortegnelse' },
    el('h2', { tekst: f.tittel || 'Kursfortegnelse' }),
    el('div', { klasse: 'liten', tekst: `Revisjon: ${tekstEllerStrek(d.revisjon)} · Sist endret: ${datoTekst(sist)}${apple ? ` · Dato: ${datoTekst(apple)}` : ''}${anl.typeArbeid ? ` · ${anl.typeArbeid}` : ''}` }),
    rader.length === 0 ? el('div', { klasse: 'tom', tekst: 'Ingen kurser i denne fortegnelsen.' }) : el('div', { klasse: 'tabell-rull' },
      el('table', { klasse: 'kurs-tabell' },
        el('thead', {}, el('tr', {}, KURS_KOLONNER.map((n) => el('th', { tekst: n })))),
        el('tbody', {}, rader.map((r) => el('tr', {}, r.map((c) => el('td', { tekst: c }))))))));
}

function visBesok(b) {
  return el('div', { klasse: 'rad app-rad', 'data-test': 'besok' },
    el('div', { klasse: 'midt' },
      el('div', { klasse: 'tekst', tekst: tekstEllerStrek(b.notat) }),
      el('div', { klasse: 'under liten', tekst: datoTekst(datoFraUnix(b.tid)) })));
}

function visBeregning(b) {
  const d = b.data ?? {};
  const liste = (rader, tittel) => (Array.isArray(rader) && rader.length
    ? el('dl', { klasse: 'beregning-liste', 'aria-label': tittel }, rader.flatMap((r) => [
      el('dt', { tekst: tekstEllerStrek(r?.etikett) }),
      el('dd', { klasse: r?.uthevet ? 'utheva' : null, tekst: tekstEllerStrek(r?.verdi) })]))
    : null);
  return el('div', { klasse: 'kort app-blokk', 'data-test': 'beregning' },
    el('h2', { tekst: b.tittel || b.type || 'Beregning' }),
    el('div', { klasse: 'liten' }, el('span', { klasse: 'brikke', tekst: tekstEllerStrek(b.type) }), ` ${datoTekst(datoFraUnix(b.tid))}`),
    el('div', { klasse: 'beregning-del' }, el('div', { klasse: 'liten', tekst: 'Inndata' }), liste(d.inndata) ?? el('div', { klasse: 'tom', tekst: '–' })),
    el('div', { klasse: 'beregning-del' }, el('div', { klasse: 'liten', tekst: 'Resultat' }), liste(d.resultat) ?? el('div', { klasse: 'tom', tekst: '–' })));
}
