// Kundens materialliste (jobb 1192), samme regler som appen 3.13: KundeMateriell.swift (kundelista), RomkartMateriell.swift
// (romkartets linjer), RomkartMateriellView.swift (Anlegg.materiellRom) og TegningPunkter.swift (tegningene).
// To kilder, aldri summert: «Fra romkart» (rom.data + anlegg.data.standard) og «Fra tegninger» (bilde.data.punkter).
//
// Avgrensning (det appen regner ut på telefonen og ikke lagrer, telles ikke her – rommet listes som «ikke telt»):
//  - stikk/brytere/termostat som bare er appens forslag (plassering.manueltEndret ≠ true og noe av stikk/brytere/varme på),
//  - downlights som bare er forslag (downlight.manueltEndret ≠ true),
//  - varmeareal i rom med innredning (appen trekker fra fast innredning med et rutenett).
//  Rørmeter (tegnet lengde) regnes bare i appen. «Hva bruker du Romkart til?» (per telefon, synkes ikke): alt er på, unntatt
//  røyk/data som kan slås av (`roykData: false`, som standarden på en ny telefon) – da telles ikke røykvarslere, datapunkter,
//  WiFi og ekomskap (laget «data»), som i appen.
// Ingen fagtall: bare tellingene og skapstørrelsene appen selv bruker (Normtall.swift, boligskap etter BRA). Rene funksjoner.

const tall = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const lik = (a, b) => typeof a === 'string' && typeof b === 'string' && a.toLowerCase() === b.toLowerCase();
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : null);
const liste = (v) => (Array.isArray(v) ? v : []);

// ---------------------------------------------------------------- geometri (romkoordinater, meter)

function gulvPunkter(geometri) {
  const p = liste(obj(obj(geometri)?.gulv)?.punkter);
  return p.every((q) => tall(q?.x) != null && tall(q?.y) != null) ? p.map((q) => ({ x: q.x, y: q.y })) : [];
}
function arealMedFortegn(p) {
  if (p.length < 3) return 0;
  let s = 0;
  for (let i = 0; i < p.length; i++) { const a = p[i]; const b = p[(i + 1) % p.length]; s += a.x * b.y - b.x * a.y; }
  return s / 2;
}
export const gulvAreal = (geometri) => Math.abs(arealMedFortegn(gulvPunkter(geometri)));
/** Appens `harMål`: minst tre punkter og areal over 0,01 m². */
export const harMaal = (geometri) => gulvPunkter(geometri).length >= 3 && gulvAreal(geometri) > 0.01;

function avstandTilVegg(a, b, p) {
  const dx = b.x - a.x; const dy = b.y - a.y; const l2 = dx * dx + dy * dy;
  const t = l2 > 0 ? Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0;
  return Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t));
}
function inneholder(p, q) {
  if (p.length < 3) return false;
  for (let i = 0; i < p.length; i++) if (avstandTilVegg(p[i], p[(i + 1) % p.length], q) <= 1e-9) return true;
  let inne = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const a = p[i]; const b = p[j];
    if ((a.y > q.y) !== (b.y > q.y) && q.x < ((b.x - a.x) * (q.y - a.y)) / (b.y - a.y) + a.x) inne = !inne;
  }
  return inne;
}
/** Stikkets punkt i rommet (RomPlasseringBeregning.punkt): på veggen, 0,06 m innover. null = veggen finnes ikke. */
function veggPunktPos(vp, gulv) {
  const n = gulv.length;
  if (!Number.isInteger(vp.veggIndeks) || vp.veggIndeks < 0 || vp.veggIndeks >= n || vp.iSkap) return null;
  const a = gulv[vp.veggIndeks]; const b = gulv[(vp.veggIndeks + 1) % n];
  const l = Math.hypot(b.x - a.x, b.y - a.y);
  const s = Math.min(Math.max(0, vp.posisjon), l);
  const pkt = l > 0 ? { x: a.x + ((b.x - a.x) * s) / l, y: a.y + ((b.y - a.y) * s) / l } : { ...a };
  let nv = { x: 0, y: 1 };
  if (l > 0) {
    nv = { x: -(b.y - a.y) / l, y: (b.x - a.x) / l };
    const midt = { x: (a.x + b.x) / 2 + nv.x * 0.05, y: (a.y + b.y) / 2 + nv.y * 0.05 };
    if (!inneholder(gulv, midt)) nv = { x: -nv.x, y: -nv.y };
  }
  return { x: pkt.x + nv.x * 0.06, y: pkt.y + nv.y * 0.06 };
}

// ---------------------------------------------------------------- punktsortene (PunktSort, rang = rekkefølgen)

const B = 'vegg'; const K = 'kobling'; const I = 'ingen'; const VUR = 'veggUtenRamme';
// [kode, navn, gruppe, boks]
const SORTER = [
  ['stikkDobbel', 'Dobbel stikkontakt', 'stikk', B], ['stikkEnkel', 'Enkel stikkontakt', 'stikk', B],
  ['stikkTrippel', 'Trippel stikkontakt', 'stikk', B], ['stikkFire', '4-veis stikkontakt', 'stikk', B], ['stikkSeks', '6-veis stikkontakt', 'stikk', B],
  ['bryter', 'Bryter', 'bryter', B], ['bryterTopolet', 'Bryter 2-polet', 'bryter', B], ['serie', 'Seriebryter (serievender)', 'bryter', B],
  ['trapp', 'Trapp/veksel (endevender)', 'bryter', B], ['kryss', 'Kryssbryter (mellomvender)', 'bryter', B], ['trykknapp', 'Trykknapp (impuls)', 'bryter', B],
  ['dimmer', 'Dimmer', 'bryter', B], ['sensor', 'Sensor', 'bryter', B], ['tradlosBryter', 'Trådløs bryter', 'bryter', I],
  ['tradlosDimmer', 'Trådløs dimmer', 'bryter', I], ['bryteraktuator', 'Bryteraktuator', 'bryter', VUR], ['dimmeaktuator', 'Dimmeaktuator', 'bryter', VUR],
  ['termostat', 'Termostat', 'varme', B], ['komfyrvakt', 'Komfyrvakt', 'utstyr', I], ['komfyruttak', 'Komfyruttak', 'utstyr', B],
  ['fastTilkobling', 'Fast tilkobling', 'utstyr', K], ['elbillader', 'Elbillader', 'utstyr', I], ['tvUttak', 'TV-uttak', 'utstyr', B],
  ['rorutstikk', 'Rørutstikk', 'utstyr', I], ['sikringsskap', 'Sikringsskap', 'skap', I], ['ekomskap', 'Ekomskap', 'skap', I],
  ['boligskap', 'Boligskap (el + ekom)', 'skap', I],
].map(([kode, navn, gruppe, boks], rang) => ({ kode, navn, gruppe, boks, rang }));
const SORT = Object.fromEntries(SORTER.map((s) => [s.kode, s]));
const UTSTYR = new Set(['termostat', 'komfyrvakt', 'komfyruttak', 'fastTilkobling', 'elbillader', 'tvUttak', 'rorutstikk', 'sikringsskap', 'ekomskap',
  'boligskap', 'tradlosBryter', 'tradlosDimmer', 'bryteraktuator', 'dimmeaktuator']);
const BRYTER = { ettpolet: 'bryter', topolet: 'bryterTopolet', serie: 'serie', trapp: 'trapp', kryss: 'kryss', trykknapp: 'trykknapp', dimmer: 'dimmer', sensor: 'sensor' };
const erAktuator = (s) => s.kode === 'bryteraktuator' || s.kode === 'dimmeaktuator';
const harEkomDel = (s) => s.kode === 'ekomskap' || s.kode === 'boligskap';

const VARIANT_NAVN = {
  dimmer: { forkant: 'forkant', bakkant: 'bakkant', universal: 'universal' },
  sensor: { bevegelse: 'bevegelse', tilstedevaerelse: 'tilstedeværelse' },
  foler: { gulv: 'gulvføler', rom: 'romføler' },
  tilkobling: { panelovn: 'panelovn', varmtvannsbereder: 'varmtvannsbereder', vifte: 'vifte', varmepumpe: 'varmepumpe', annet: 'annet' },
  tv: { ende: 'endeuttak', gjennomgaende: 'gjennomgående' },
  system: { vanlig: 'Vanlig', elkoSmart: 'Elko Smart', plejd: 'Plejd', futurehome: 'Futurehome', annet: 'Annet system' },
};

/** Ett veggpunkt fra plassering.punkter / .utstyr (VeggPunkt). null = hoppes over som i appen. */
function lesVeggPunkt(p, medUtstyr) {
  if (!obj(p) || typeof p.id !== 'string' || !['stikkDobbel', 'stikkEnkel', 'bryter'].includes(p.type)
    || !Number.isInteger(p.veggIndeks) || tall(p.posisjon) == null) return null;
  const variant = obj(p.variant) ?? {};
  const utstyr = medUtstyr && UTSTYR.has(p.utstyr) ? p.utstyr : null;
  let kode;
  if (utstyr) kode = utstyr;
  else if (p.type === 'stikkEnkel') kode = 'stikkEnkel';
  else if (p.type === 'stikkDobbel') kode = variant.antall === 4 ? 'stikkFire' : variant.antall === 6 ? 'stikkSeks' : variant.trippel === true ? 'stikkTrippel' : 'stikkDobbel';
  else kode = BRYTER[variant.bryter] ?? 'bryter';
  const sort = SORT[kode];
  return { id: p.id, sort, veggIndeks: p.veggIndeks, posisjon: p.posisjon, variant, iSkap: erAktuator(sort) && variant.iSkap === true };
}

/** VeggPunkt.materiellNavn (+ «med USB» på stikk). */
export function materiellNavn(vp) {
  const { sort: s, variant: v } = vp;
  const navn = s.gruppe === 'stikk' && v.usb === true ? `${s.navn} med USB` : s.navn;
  const d = [];
  const dim = () => {
    if (VARIANT_NAVN.dimmer[v.dimmer]) d.push(VARIANT_NAVN.dimmer[v.dimmer]);
    if (Number.isInteger(v.maksW) && v.maksW > 0) d.push(`maks ${v.maksW} W`);
  };
  if (s.kode === 'dimmer') { dim(); if (v.hjelpeinngang === true) d.push('hjelpeinngang'); }
  else if (s.kode === 'sensor') { if (VARIANT_NAVN.sensor[v.sensor]) d.push(VARIANT_NAVN.sensor[v.sensor]); }
  else if (s.kode === 'termostat') { if (VARIANT_NAVN.foler[v.foler]) d.push(VARIANT_NAVN.foler[v.foler]); }
  else if (s.kode === 'fastTilkobling') { if (VARIANT_NAVN.tilkobling[v.tilkobling]) d.push(VARIANT_NAVN.tilkobling[v.tilkobling]); }
  else if (s.kode === 'tvUttak') { if (VARIANT_NAVN.tv[v.tv]) d.push(VARIANT_NAVN.tv[v.tv]); }
  else if (s.kode === 'sikringsskap' || s.kode === 'boligskap') { if (typeof v.fordeling === 'string' && v.fordeling) d.push(v.fordeling); }
  else if (erAktuator(s)) { if (s.kode === 'dimmeaktuator') dim(); if (vp.iSkap) d.push('i sikringsskap'); }
  if (s.gruppe === 'bryter' && VARIANT_NAVN.system[v.system] && v.system !== 'vanlig') d.push(VARIANT_NAVN.system[v.system]);
  return d.length ? `${navn}, ${d.join(', ')}` : navn;
}

// ---------------------------------------------------------------- romtype og «på» (RomBeregning.erPaa)

const KATEGORIER = ['stue', 'kjokken', 'soverom', 'bad', 'vaskerom', 'gang', 'kontor', 'bod', 'teknisk', 'garasje', 'trapp', 'ute'];
const ORD = [['vask', 'vaskerom'], ['bad', 'bad'], ['wc', 'bad'], ['toalett', 'bad'], ['dusj', 'bad'], ['kjøkken', 'kjokken'], ['kjokken', 'kjokken'],
  ['sov', 'soverom'], ['stue', 'stue'], ['allrom', 'stue'], ['tv', 'stue'], ['kontor', 'kontor'], ['arbeidsrom', 'kontor'], ['gang', 'gang'],
  ['entr', 'gang'], ['hall', 'gang'], ['vindfang', 'gang'], ['bod', 'bod'], ['lager', 'bod'], ['teknisk', 'teknisk'], ['tekn', 'teknisk'],
  ['garasje', 'garasje'], ['carport', 'garasje'], ['trapp', 'trapp'], ['terrasse', 'ute'], ['balkong', 'ute'], ['veranda', 'ute'], ['altan', 'ute'], ['stu', 'stue']];
const FRA_DOWNLIGHT = { Stue: 'stue', Kjøkken: 'kjokken', Soverom: 'soverom', Bad: 'bad', Kontor: 'kontor', Gang: 'gang' };
const STANDARD = {
  bad: ['stikk', 'downlights', 'varme', 'vatrom', 'brytere'], vaskerom: ['stikk', 'downlights', 'varme', 'vatrom', 'brytere'],
  stue: ['stikk', 'downlights', 'brytere'], kjokken: ['stikk', 'downlights', 'brytere'], soverom: ['stikk', 'downlights', 'brytere'],
  kontor: ['stikk', 'downlights', 'brytere'], gang: ['stikk', 'downlights', 'brytere'], trapp: ['downlights', 'brytere'],
};
export function romKategori(beregn, romtype, navn) {
  if (KATEGORIER.includes(beregn?.kategori)) return beregn.kategori;
  const n = String(navn ?? '').toLowerCase();
  return ORD.find(([o]) => n.includes(o))?.[1] ?? FRA_DOWNLIGHT[romtype] ?? 'stue';
}
function erPaa(f, standard, kategori, beregn) {
  const o = obj(beregn?.overstyrt)?.[f];
  if (typeof o === 'boolean') return o;
  return beregn?.alleAv !== true && standard[f] !== false && (STANDARD[kategori] ?? []).includes(f);
}

/** Boligskap etter BRA (Normtall.swift, appens egne tall). */
export function boligskapStorrelse(bra) {
  const rader = [[50, '450 × 450 × 150 mm'], [150, '550 × 550 × 150 mm'], [200, '700 × 550 mm'], [250, '900 × 550 mm'], [300, '1100 × 550 mm']];
  return rader.find(([maks]) => bra < maks)?.[1] ?? 'Større enn 1100 × 550 mm – egen vurdering';
}

// ---------------------------------------------------------------- ett rom (MateriellRom)

/** RomDownlightOppsett.fra: null når et felt har feil type (decodeIfPresent kaster), ellers oppsettet. */
export function downlightOppsett(v) {
  const o = obj(v);
  if (!o) return null;
  const typ = (k, sjekk) => o[k] === undefined || o[k] === null || sjekk(o[k]);
  const pkt = (q) => obj(q) && tall(q.x) != null && tall(q.y) != null;
  const ok = typ('romtype', (x) => typeof x === 'string') && typ('fordeling', (x) => typeof x === 'string')
    && typ('fastVeggavstand', (x) => tall(x) != null) && typ('antallLengde', Number.isInteger) && typ('antallBredde', Number.isInteger)
    && typ('punkter', (x) => Array.isArray(x) && x.every(pkt)) && typ('manueltEndret', (x) => typeof x === 'boolean')
    && typ('gulvVedEndring', (x) => obj(x) && Array.isArray(x.punkter) && x.punkter.every(pkt));
  return ok ? o : null;
}

/** Teller ett rom. Gir { m } (MateriellRom) eller { ikkeTelt: 'grunn' }. */
function tellRom(r, ctx) {
  const d = obj(r.data) ?? {};
  const geo = obj(d.geometri) ?? {};
  const gulv = gulvPunkter(geo);
  const beregn = obj(d.beregn) ?? {};
  const kategori = romKategori(beregn, d.romtype, r.navn);
  const pl = obj(d.plassering);

  // Veggpunktene: bare de som er plassert for hånd (appens forslag regnes ikke ut her).
  const vanlige = pl ? liste(pl.punkter).map((p) => lesVeggPunkt(p, false)).filter(Boolean) : [];
  const utstyr = pl ? liste(pl.utstyr).map((p) => lesVeggPunkt(p, true)).filter((p) => p && UTSTYR.has(p.sort.kode)) : [];
  // Lagene som er slått av, telles ikke (ekomskap hører til «data»).
  let punkter = [...vanlige, ...utstyr].filter((p) => ctx.roykData !== false || p.sort.kode !== 'ekomskap');
  const manuelt = pl ? (typeof pl.manueltEndret === 'boolean' ? pl.manueltEndret : vanlige.length > 0) : false;
  if (!manuelt) {
    if (['stikk', 'brytere', 'varme'].some((f) => erPaa(f, ctx.standard, kategori, beregn))) return { ikkeTelt: 'stikk og brytere er bare forslag' };
    punkter = [];
  }

  // Downlights: lagt inn for hånd, ellers forslag.
  // Appen leser downlight-oppsettet med JSONDecoder: feil type i et felt gir «ingen oppsett» (0 lys), som her.
  const dl = downlightOppsett(d.downlight);
  if (dl && dl.manueltEndret !== true) return { ikkeTelt: 'downlights er bare forslag' };
  const downlights = dl ? liste(dl.punkter).length : 0;

  // Varme (gulvvarme-areal): på når valgt eller når rommet har termostat.
  const termostater = punkter.filter((p) => p.sort.kode === 'termostat').length;
  const varmePaa = erPaa('varme', ctx.standard, kategori, beregn) || termostater > 0;
  if (varmePaa && liste(geo.innredning).length) return { ikkeTelt: 'varmeareal med innredning regnes bare i appen' };
  const varmeareal = varmePaa ? gulvAreal(geo) : 0;

  const id = r.id;
  const royk = ctx.royk.filter((p) => lik(p.rom, id));
  const data = ctx.data.filter((p) => lik(p.rom, id));
  const to = data.filter((p) => p.type === 'to');
  const stikk = punkter.filter((p) => p.sort.gruppe === 'stikk').map((p) => veggPunktPos(p, gulv)).filter(Boolean);
  const m = {
    navn: r.navn, dobleStikk: 0, enkleStikk: 0, brytere: 0, downlights,
    royk230V: ctx.royk230V ? royk.filter((p) => !p.varme).length : 0,
    roykBatteri: ctx.royk230V ? 0 : royk.filter((p) => !p.varme).length,
    varmevarslere: royk.filter((p) => p.varme).length,
    datapunkter: to.length,
    datapunkterVedStikk: to.filter((t) => stikk.some((s) => Math.hypot(s.x - t.x, s.y - t.y) < 0.05)).length,
    wifi: data.filter((p) => p.type === 'wifi').length,
    boligskap: data.some((p) => p.type === 'skap') ? ctx.skapStr : null,
    varmeareal, andrePunkter: [], flerhullsrammer: {}, punkterIFlerhull: 0,
  };
  // Lysgrupper (Lysstyring.materiellSorter) gjør vanlige brytere om til trapp/kryss i appens liste per rom. I kundelista er
  // alle disse «Bryter» med samme veggboks og ramme, så tallene her blir de samme uten den omregningen.
  for (const p of punkter) {
    let navn = materiellNavn(p);
    if (harEkomDel(p.sort) && ctx.skapStr) navn += `, ekomdel ${ctx.skapStr}`;
    if (navn === 'Dobbel stikkontakt') m.dobleStikk++;
    else if (navn === 'Enkel stikkontakt') m.enkleStikk++;
    else if (navn === 'Bryter') m.brytere++;
    else {
      const a = m.andrePunkter.find((x) => x.navn === navn);
      if (a) a.antall++; else m.andrePunkter.push({ navn, rang: p.sort.rang, antall: 1, boks: p.iSkap ? I : p.sort.boks });
    }
  }
  // Flerhullsrammer (Lysstyring.rammeTelling): bare punkter med veggboks, rammer med minst to igjen.
  const ok = new Set(punkter.filter((p) => p.sort.boks === B).map((p) => p.id.toLowerCase()));
  for (const ramme of liste(pl?.rammer)) {
    const n = liste(ramme).filter((x) => typeof x === 'string' && ok.has(x.toLowerCase())).length;
    if (n >= 2) { m.flerhullsrammer[n] = (m.flerhullsrammer[n] ?? 0) + 1; m.punkterIFlerhull += n; }
  }
  return { m };
}

// ---------------------------------------------------------------- linjene (RomkartMateriell.linjer, KundeMateriell)

const linje = (navn, antall, enhet = 'stk') => ({ navn, antall, enhet });

export function romkartLinjer(rom) {
  const sum = (k) => rom.reduce((s, r) => s + r[k], 0);
  const vegg = [
    { navn: 'Dobbel stikkontakt', rang: 0, antall: sum('dobleStikk'), boks: B },
    { navn: 'Enkel stikkontakt', rang: 1, antall: sum('enkleStikk'), boks: B },
    { navn: 'Bryter', rang: 5, antall: sum('brytere'), boks: B },
  ];
  for (const a of rom.flatMap((r) => r.andrePunkter)) {
    const v = vegg.find((x) => x.navn === a.navn);
    if (v) v.antall += a.antall; else vegg.push({ ...a });
  }
  vegg.sort((a, b) => a.rang - b.rang || (a.navn < b.navn ? -1 : a.navn > b.navn ? 1 : 0));
  const boks = (b) => vegg.filter((x) => x.boks === b).reduce((s, x) => s + x.antall, 0);
  const bokser = boks(B) + boks(VUR) + sum('datapunkter') - sum('datapunkterVedStikk');
  const l = vegg.map((x) => linje(x.navn, x.antall));
  l.push(linje('Downlight', sum('downlights')), linje('Røykvarsler 230 V med batteri', sum('royk230V')), linje('Røykvarsler batteri', sum('roykBatteri')),
    linje('Varmevarsler', sum('varmevarslere')), linje('Datapunkt (TO)', sum('datapunkter')), linje('WiFi-punkt', sum('wifi')),
    linje('Stenderboks (stikk, bryter, TO)', Math.max(0, bokser)), linje('Koblingspunkt (fast tilkobling)', boks(K)),
    linje('Ramme (1-hulls)', Math.max(0, boks(B) - sum('punkterIFlerhull'))));
  const hull = [...new Set(rom.flatMap((r) => Object.keys(r.flerhullsrammer).map(Number)))].sort((a, b) => a - b);
  for (const n of hull) l.push(linje(`Ramme (${n}-hulls)`, rom.reduce((s, r) => s + (r.flerhullsrammer[n] ?? 0), 0)));
  l.push(linje('Varmekabel/-folie, areal', sum('varmeareal'), 'm²'));
  for (const r of rom) if (r.boligskap) l.push(linje(`Boligskap ${r.boligskap}`, 1));
  const samlet = [];
  for (const x of l) {
    if (!(x.antall > 0)) continue;
    const i = samlet.findIndex((y) => y.navn === x.navn);
    if (i >= 0) samlet[i] = { ...samlet[i], antall: samlet[i].antall + x.antall }; else samlet.push(x);
  }
  return samlet;
}

const HOVED = ['Enkelt stikk', 'Dobbelt stikk', 'Bryter', 'Lys', 'Koblingsboks'];
const ANDRE_STIKK = 'Andre stikk (3-, 4- og 6-veis)';
function hovedlinje(s) {
  if (s.kode === 'stikkEnkel') return 'Enkelt stikk';
  if (s.kode === 'stikkDobbel') return 'Dobbelt stikk';
  if (['stikkTrippel', 'stikkFire', 'stikkSeks'].includes(s.kode)) return ANDRE_STIKK;
  if (s.kode === 'fastTilkobling') return '';
  return s.gruppe === 'bryter' && !erAktuator(s) ? 'Bryter' : null;
}
function sortert(l) {
  const samlet = [];
  for (const x of l) {
    const i = samlet.findIndex((y) => y.navn === x.navn && y.enhet === x.enhet);
    if (i >= 0) samlet[i] = { ...samlet[i], antall: samlet[i].antall + x.antall }; else samlet.push(x);
  }
  const forst = [...HOVED, ANDRE_STIKK];
  return [...forst.map((n) => samlet.find((x) => x.navn === n)).filter(Boolean), ...samlet.filter((x) => !forst.includes(x.navn))];
}

/** KundeMateriell.fraRomkart */
export function fraRomkart(rom) {
  const sum = { 'Enkelt stikk': rom.reduce((s, r) => s + r.enkleStikk, 0), 'Dobbelt stikk': rom.reduce((s, r) => s + r.dobleStikk, 0), Bryter: rom.reduce((s, r) => s + r.brytere, 0) };
  const samlet = new Set(['Enkel stikkontakt', 'Dobbel stikkontakt', 'Bryter']);
  for (const a of rom.flatMap((r) => r.andrePunkter)) {
    const s = SORTER[a.rang];
    const h = s ? hovedlinje(s) : null;
    if (h == null) continue;
    samlet.add(a.navn);
    if (h) sum[h] = (sum[h] ?? 0) + a.antall;
  }
  const navn = { Downlight: 'Lys', 'Koblingspunkt (fast tilkobling)': 'Koblingsboks' };
  const l = romkartLinjer(rom).filter((x) => !samlet.has(x.navn)).map((x) => (navn[x.navn] ? { ...x, navn: navn[x.navn] } : x));
  for (const n of ['Enkelt stikk', 'Dobbelt stikk', 'Bryter', ANDRE_STIKK]) if ((sum[n] ?? 0) > 0) l.push(linje(n, sum[n]));
  return sortert(l);
}

// ---------------------------------------------------------------- tegningene (TegningPunkter.telling, KundeMateriell.fraTegninger)

const SYMBOL = [['stikk1', 'Enkelt stikk'], ['stikk2', 'Dobbelt stikk'], ['bryter', 'Bryter'], ['lys', 'Lys'], ['boks', 'Koblingsboks'], ['tekst', 'Tekst']];
const KJENT = new Set(SYMBOL.map(([k]) => k));
export function tegningTelling(lag) {
  const per = {}; let annet = 0;
  if (!obj(lag)) return { per, annet };
  for (const s of liste(lag.sider)) {
    if (!obj(s)) continue;
    const side = s.side === undefined || s.side === null ? 0 : s.side;
    if (!Number.isInteger(side) || side < 0 || side > 100000) continue;
    for (const p of liste(s.punkter)) {
      if (!obj(p) || tall(p.x) == null || tall(p.y) == null) continue;
      if (KJENT.has(p.symbol)) per[p.symbol] = (per[p.symbol] ?? 0) + 1; else annet++;
    }
  }
  return { per, annet };
}
export function fraTegninger(lagene) {
  const sum = {}; let annet = 0;
  for (const lag of lagene) {
    const t = tegningTelling(lag);
    for (const [k, n] of Object.entries(t.per)) if (k !== 'tekst') sum[k] = (sum[k] ?? 0) + n;
    annet += t.annet;
  }
  const l = SYMBOL.filter(([k]) => k !== 'tekst' && sum[k] > 0).map(([k, navn]) => linje(navn, sum[k]));
  if (annet > 0) l.push(linje('Annet', annet));
  return sortert(l);
}

// ---------------------------------------------------------------- hele kunden

/**
 * Kundens materialliste. `tre` = byggTre (appdata.js: anlegg → etasjer → rom, med anlegg.data og etasje.data),
 * `bilder` = kundens bilde-rader. Gir { deler: [{ kilde, tittel, linjer }], ikkeTelt: [{ rom, grunn }], rorIkkeTelt }.
 */
export function kundeMateriell(tre, bilder = [], { roykData = true } = {}) {
  const rom = [];
  const ikkeTelt = [];
  let rorIkkeTelt = false;
  const anlegg = [...liste(tre?.anlegg)].sort((a, b) => (tall(a.data?.opprettet) ?? 0) - (tall(b.data?.opprettet) ?? 0));
  for (const a of anlegg) {
    const std = obj(a.data?.standard) ?? {};
    const alleRom = liste(a.etasjer).flatMap((e) => liste(e.rom));
    const bra = alleRom.reduce((s, r) => s + gulvAreal(obj(r.data)?.geometri), 0);
    const ider = new Set(alleRom.map((r) => String(r.id).toLowerCase()));
    const ctx = {
      standard: std,
      skapStr: std.dataPaa !== false ? boligskapStorrelse(bra) : null,
      royk230V: typeof std.royk230V === 'boolean' ? std.royk230V : std.nyBolig === true,
      roykData,
      royk: std.roykPaa === false || !roykData ? [] : liste(std.roykPunkter).filter((p) => obj(p) && typeof p.id === 'string' && typeof p.rom === 'string'
        && tall(p.x) != null && tall(p.y) != null && ider.has(p.rom.toLowerCase())).map((p) => ({ ...p, varme: p.varme === true })),
      data: std.dataPaa === false || !roykData ? [] : liste(std.dataPunkter).filter((p) => obj(p) && typeof p.rom === 'string' && ['to', 'wifi', 'skap'].includes(p.type)
        && ider.has(p.rom.toLowerCase())),
    };
    for (const e of liste(a.etasjer)) {
      if (liste(obj(obj(e.data)?.bakgrunnOppsett)?.rorMellomRom).some((x) => x?.dimensjonMm != null)) rorIkkeTelt = true;
      for (const r of liste(e.rom)) {
        const d = obj(r.data) ?? {};
        if (!harMaal(d.geometri)) continue;
        if (liste(obj(d.plassering)?.ror).some((x) => x?.dimensjonMm != null)) rorIkkeTelt = true;
        const t = tellRom(r, ctx);
        if (t.ikkeTelt) ikkeTelt.push({ rom: r.navn || 'Rom uten navn', etasje: e.navn ?? '', anlegg: a.navn ?? '', grunn: t.ikkeTelt });
        else rom.push(t.m);
      }
    }
  }
  const romkart = fraRomkart(rom);
  const tegninger = fraTegninger(liste(bilder).filter((b) => obj(b?.data?.punkter)).map((b) => b.data.punkter));
  const deler = [];
  if (romkart.length) deler.push({ kilde: 'romkart', tittel: 'Fra romkart', linjer: romkart });
  if (tegninger.length) deler.push({ kilde: 'tegninger', tittel: 'Fra tegninger', linjer: tegninger });
  return { deler, ikkeTelt, rorIkkeTelt };
}

/** MateriellLinje.tekst: «12 stk», «8,4 m²» (én desimal, komma). */
export function linjeTekst(l) {
  const v = l.enhet === 'm²' || l.enhet === 'm' ? (Math.round(l.antall * 10) / 10).toFixed(1).replace('.', ',') : String(Math.round(l.antall));
  return `${v} ${l.enhet}`;
}

/** Som tekst til kopiering (KundeMateriell.tekst). */
export function materiellTekst(kunde, deler) {
  let t = `Materialliste – ${kunde}`;
  if (!deler.length) return `${t}\n\nIngenting tegnet inn ennå.`;
  for (const d of deler) t += `\n\n${deler.length > 1 ? `${d.tittel}\n` : ''}${d.linjer.map((l) => `${l.navn}: ${linjeTekst(l)}`).join('\n')}`;
  return t;
}
