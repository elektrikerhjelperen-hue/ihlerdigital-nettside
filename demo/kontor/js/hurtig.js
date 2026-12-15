// Hurtiglegg-til: «Bytt jordfeilbryter #Berg @Kari i morgen» → { tekst, kunde, montor, frist }.
// Ren funksjon uten DOM, testet i test/hurtig.test.mjs (K3).
//
// Regler:
// - `#ord` = kunde. `_` står for mellomrom (#Ola_Berg). Treff i rekkefølge: hele navnet likt → ett ord i navnet likt →
//   navnet begynner med → et ord i navnet begynner med. Flere i beste gruppe = «flere passer». Ingen = ukjent (spør om ny kunde).
// - `@ord` = montør (navn fra tildeling_medlemmer), samme regler.
// - Datoer (det som står sist i linja vinner, resten blir tekst): «i dag», «idag», «i morgen», «imorgen», «i overmorgen»,
//   ukedag («mandag» … «søndag», også «på fredag»; i dag teller ikke, så «fredag» på en fredag = neste fredag),
//   «neste mandag» (mandagen i neste uke), «12.1», «12.1.», «12.1.27», «12.1.2027». Dato uten år som har vært = neste år.
//   Tall med enhet etter («2.5 mm²», «6.3 A») er aldri dato.
// - Frist er en dato (midnatt lokal tid), som `frist` i appen (startOfDay).

const UKEDAGER = ['søndag', 'mandag', 'tirsdag', 'onsdag', 'torsdag', 'fredag', 'lørdag'];

export function normaliser(s) {
  return String(s ?? '')
    .toLowerCase()
    .normalize('NFD')
    // Fjerner aksenter (é → e), men beholder æ, ø og å (å = a + ring, så den settes sammen igjen under).
    .replace(/å/g, 'å')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function startPaaDag(d) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function leggTilDager(d, n) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}

/** Finner beste treff for `ord` blant `liste` (objekter med `navn`). Gir { treff, flere[] }. */
export function finnNavn(ord, liste) {
  const q = normaliser(String(ord).replace(/_/g, ' '));
  if (!q) return { treff: null, flere: [] };
  const grupper = [[], [], [], []];
  for (const x of liste) {
    const n = normaliser(x.navn);
    if (!n) continue;
    const ordene = n.split(/[\s\-,.]+/).filter(Boolean);
    if (n === q) grupper[0].push(x);
    else if (ordene.includes(q)) grupper[1].push(x);
    else if (n.startsWith(q)) grupper[2].push(x);
    else if (ordene.some((w) => w.startsWith(q))) grupper[3].push(x);
  }
  for (const g of grupper) {
    if (g.length === 1) return { treff: g[0], flere: [] };
    if (g.length > 1) return { treff: null, flere: g };
  }
  return { treff: null, flere: [] };
}

// Grense: start av linja eller mellomrom før, og slutt/mellomrom/tegnsetting etter (JS \b virker ikke med æøå).
const FOR = '(?:^|(?<=\\s))';
const ETTER = '(?=$|[\\s,!?;:]|\\.(?:\\s|$))';

const DATOMONSTRE = [
  { re: new RegExp(`${FOR}(?:i\\s+dag|idag)${ETTER}`, 'giu'), dager: () => 0 },
  { re: new RegExp(`${FOR}(?:i\\s+morgen|imorgen)${ETTER}`, 'giu'), dager: () => 1 },
  { re: new RegExp(`${FOR}(?:i\\s+overmorgen|iovermorgen|overimorgen)${ETTER}`, 'giu'), dager: () => 2 },
  {
    re: new RegExp(`${FOR}(?:(på|neste)\\s+)?(${UKEDAGER.join('|')})${ETTER}`, 'giu'),
    dager: (m, idag) => {
      const maal = UKEDAGER.indexOf(m[2].toLowerCase());
      const naa = idag.getDay();
      if (m[1] && m[1].toLowerCase() === 'neste') {
        // Mandagen i neste uke (uka starter på mandag), og så fram til ukedagen.
        const tilNesteMandag = ((8 - naa) % 7) || 7;
        return tilNesteMandag + ((maal + 6) % 7);
      }
      return ((maal - naa + 7) % 7) || 7;
    },
  },
  {
    // Ikke tall med enhet etter (2.5 mm², 1.5 mm2, 6.3 A, 0.4 kV): det er tverrsnitt/verdier, ikke datoer.
    re: new RegExp(`${FOR}(\\d{1,2})\\.(\\d{1,2})(?:\\.(\\d{4}|\\d{2}))?\\.?(?=$|[\\s,!?;:])(?!\\s*(?:mm²|mm2|mm|kvadrat|a|ka|ma|v|kv|kw|w|kwh|m|cm|meter|x|%|ohm|Ω)(?=$|[\\s,.!?;:]))`, 'giu'),
    dato: (m, idag) => {
      const dag = Number(m[1]);
      const mnd = Number(m[2]);
      if (mnd < 1 || mnd > 12 || dag < 1 || dag > 31) return null;
      let aar = m[3] ? Number(m[3]) : idag.getFullYear();
      if (m[3] && m[3].length === 2) aar += 2000;
      let d = new Date(aar, mnd - 1, dag);
      if (d.getMonth() !== mnd - 1 || d.getDate() !== dag) return null; // 31.2 o.l.
      if (!m[3] && d < startPaaDag(idag)) {
        d = new Date(aar + 1, mnd - 1, dag);
        if (d.getMonth() !== mnd - 1) return null; // 29.2 i et år uten skuddår
      }
      return d;
    },
  },
];

/** Finner datoordet som står sist. Gir { fra, til, dato } eller null. */
export function finnDato(tekst, idag = new Date()) {
  const start = startPaaDag(idag);
  let best = null;
  for (const m of DATOMONSTRE) {
    m.re.lastIndex = 0;
    for (const t of tekst.matchAll(m.re)) {
      const dato = m.dato ? m.dato(t, start) : leggTilDager(start, m.dager(t, start));
      if (!dato) continue;
      const til = t.index + t[0].length;
      if (!best || til > best.til) best = { fra: t.index, til, dato, ord: t[0] };
    }
  }
  return best;
}

/**
 * @param {string} linje
 * @param {{kunder: {id,navn}[], montorer: {medlem_id,navn}[], idag?: Date}} ctx
 * @returns {{tekst:string, kunde:object|null, ukjentKunde:string|null, flereKunder:object[], montor:object|null,
 *            ukjentMontor:string|null, flereMontorer:object[], frist:Date|null, fristOrd:string|null}}
 */
export function tolkHurtig(linje, { kunder = [], montorer = [], idag = new Date() } = {}) {
  let rest = ` ${String(linje ?? '')} `;
  const svar = {
    tekst: '', kunde: null, ukjentKunde: null, flereKunder: [],
    montor: null, ukjentMontor: null, flereMontorer: [], frist: null, fristOrd: null,
  };

  // # og @ (bare første av hver; flere # gir feil i teksten, så vi tar den første og lar resten stå).
  const tegn = [
    ['#', kunder, 'kunde', 'ukjentKunde', 'flereKunder'],
    ['@', montorer, 'montor', 'ukjentMontor', 'flereMontorer'],
  ];
  for (const [t, liste, felt, ukjent, flere] of tegn) {
    const re = new RegExp(`(?<=\\s)${t}([^\\s#@]+)`, 'u');
    const m = rest.match(re);
    if (!m) continue;
    const ord = m[1].replace(/[,.!?;:]+$/u, '');
    const { treff, flere: fl } = finnNavn(ord, liste);
    if (treff) svar[felt] = treff;
    else if (fl.length) svar[flere] = fl;
    else svar[ukjent] = ord.replace(/_/g, ' ');
    rest = rest.slice(0, m.index) + rest.slice(m.index + m[0].length);
  }

  const d = finnDato(rest, idag);
  if (d) {
    svar.frist = d.dato;
    svar.fristOrd = d.ord.trim();
    rest = rest.slice(0, d.fra) + rest.slice(d.til);
  }
  svar.tekst = rest.replace(/\s+/g, ' ').replace(/\s+([,.!?;:])/g, '$1').trim();
  return svar;
}

/** Ordet som skrives akkurat nå ved markøren, hvis det begynner med # eller @ (til forslagslista). */
export function ordVedMarkor(linje, pos) {
  const for_ = linje.slice(0, pos);
  const m = for_.match(/(?:^|\s)([#@])([^\s#@]*)$/u);
  if (!m) return null;
  return { tegn: m[1], ord: m[2], fra: pos - m[2].length - 1, til: pos };
}

/** Navnet slik det skrives etter # eller @ (mellomrom → _). */
export function somOrd(navn) {
  return String(navn).trim().replace(/\s+/g, '_');
}
