// Tilbudsmaler (jobb 1644): firmaets faste blokker (tekst, punktliste, bilder, steg, prisboks, oppsummering, pristabell …) som hvert
// tilbud får en egen kopi av («innhold») og selgeren kan endre. Ren logikk – ingen DOM, ingen nett. Brukes av appen, kundesiden,
// PDF-en, byggeverktøyet (firmaoppsett.mjs sjekker malene i firma.json) og testene (test/tilbudmal.test.mjs).
// Serveren sjekker det samme (db/moduler/tilbudmal.sql.mal, grunnmur.sjekk_tilbudinnhold) – endres grensene her, endres de der.
//
// Tekstene kan ha **fet**, ==gul markering==, [lenketekst](https://…) og linjeskift. Plassholdere fylles ut når tilbudet vises:
// {fornavn} {kunde} {pris} {pris:<varenavn>} {dato} {gyldig_til} {nummer} {selger} {kunde_epost} {kunde_telefon} {kunde_adresse}.
// Prisene kommer alltid fra tilbudets linjer, så de står likt overalt.

export const TYPER = Object.freeze(['topp', 'tittel', 'prisboks', 'liste', 'brev', 'tekst', 'kort', 'nummerert', 'oppsummering', 'pristabell', 'merker']);
export const GRENSE = Object.freeze({ blokker: 40, liste: 40, tekst: 5000, kort: 200, json: 150000, id: 40 });
/** Bilde i en mal: alltid firmaets egen fil, med innholdets fingeravtrykk i navnet (fila endres aldri, så sendte tilbud står). */
export const BILDE_RE = /^firma\/[a-z0-9-]{1,60}\/tilbud\/[a-z0-9-]{1,80}-[0-9a-f]{8}\.(?:jpg|jpeg|png)$/;
export const LENKE_RE = /^https:\/\/[^\s()<>"']{1,400}$/;
const FARGE_RE = /^#[0-9a-fA-F]{6}$/;
const SKRIFT_RE = /^[A-Za-z0-9 ,'"-]{1,120}$/;
export const UTSEENDE_FELT = Object.freeze(['aksent', 'aksent_lys', 'mork', 'tekst', 'dempet', 'etikett', 'linje', 'flate', 'svak', 'skrift_overskrift', 'skrift_tekst']);

// ---------------------------------------------------------------- kroner og summer

const tusen = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
/** Øre → «Kr 33 500,-» (hele kroner) eller «Kr 33 500,50». Negative: «Kr −500,-». */
export function krTekst(ore) {
  const o = Math.round(Number(ore) || 0);
  const n = Math.abs(o);
  const rest = n % 100;
  return `Kr ${o < 0 ? '−' : ''}${tusen(Math.floor(n / 100))},${rest ? String(rest).padStart(2, '0') : '-'}`;
}
/** Øre → «26 800,00» (tabellformat, alltid to desimaler). */
export function belop(ore) {
  const o = Math.round(Number(ore) || 0);
  const n = Math.abs(o);
  return `${o < 0 ? '−' : ''}${tusen(Math.floor(n / 100))},${String(n % 100).padStart(2, '0')}`;
}
const heltall = (x, min, maks, std) => (Number.isInteger(x) && x >= min && x <= maks ? x : std);
/** Rabatt i hele prosent (0–100). */
export const rabattAv = (l) => heltall(l?.rabatt, 0, 100, 0);
/** Linjens sum inkl. mva etter rabatt (øre). Samme avrunding som serveren: round(antall × pris × (100 − rabatt) / 100). */
export const linjeSum = (l) => Math.round(((Number(l?.antall) || 0) * (Number(l?.pris_ore) || 0) * (100 - rabattAv(l))) / 100);
/** Tilbudets sum inkl. mva: alle linjer som ikke er tilvalg. */
export const sumTilbud = (linjer = []) => linjer.reduce((s, l) => s + (l?.tilvalg ? 0 : linjeSum(l)), 0);
/** Mva-delen av et beløp inkl. 25 % mva, og beløpet uten mva (summen av de to er alltid beløpet). */
export const mvaDel = (inkl) => Math.round(inkl / 5);
export const eksMva = (inkl) => inkl - mvaDel(inkl);

/**
 * Pristabellen («Produktbeskrivelse»): linjene som ikke er tilvalg, med pris per stk uten mva, rabatt og sum inkl. mva,
 * og summene under. { rader: [{ navn, antall, pris_eks, rabatt, sum }], rabatter (eks. mva), eks, mva, total }.
 * b = pristabell-blokka: { pakke_sist: true } setter pakken etter de andre linjene (jobb 1655, som firmaets egen tabell).
 */
export function prisTabell(linjer = [], b = {}) {
  let med = linjer.filter((l) => !l?.tilvalg);
  if (b?.pakke_sist === true) med = [...med.filter((l) => l?.slag !== 'pakke'), ...med.filter((l) => l?.slag === 'pakke')];
  const rader = med.map((l) => ({ navn: l.navn ?? '', antall: l.antall, pris_eks: eksMva(Number(l.pris_ore) || 0), rabatt: rabattAv(l), sum: linjeSum(l) }));
  const total = sumTilbud(med);
  const rabattInkl = med.reduce((s, l) => s + (Number(l.antall) || 0) * (Number(l.pris_ore) || 0) - linjeSum(l), 0);
  return { rader, rabatter: eksMva(rabattInkl), eks: eksMva(total), mva: mvaDel(total), total };
}

/** Første bokstav liten når ordet ikke er en forkortelse («Luftveksler» → «luftveksler», «AirBuzz» og «HMS» står). */
const smaForbokstav = (s) => (/^\p{Lu}\p{Ll}/u.test(s) && !/^\p{Lu}\p{Ll}*\p{Lu}/u.test(s) ? s[0].toLowerCase() + s.slice(1) : s);

/**
 * Radene i oppsummeringen: først linjene som er med i summen og koster noe (en linje med 100 % rabatt står bare i tabellen),
 * så tilvalgene. b = oppsummeringsblokka ({ pakketekst, tilvalgtekst }). [{ tekst, sum, tilvalg, pakke }]
 */
// Antall over 1 foran navnet (jobb 1847): «6 × Ekstra rør (per meter)», ellers leses summen som prisen per stykk/meter.
const medAntall = (l, navn) => (Number(l?.antall) > 1 ? `${Number(l.antall).toLocaleString('nb-NO')} × ${navn}` : navn);

export function oppsummeringRader(linjer = [], b = {}) {
  const ut = [];
  for (const l of linjer) {
    if (l?.tilvalg || linjeSum(l) <= 0) continue;
    const pakke = l.slag === 'pakke';
    ut.push({ tekst: pakke && b.pakketekst ? b.pakketekst : medAntall(l, l.navn ?? ''), sum: linjeSum(l), tilvalg: false, pakke });
  }
  for (const l of linjer) {
    if (!l?.tilvalg) continue;
    const mal = typeof b.tilvalgtekst === 'string' && b.tilvalgtekst.includes('{navn}') ? b.tilvalgtekst : 'Tilvalg: {navn}';
    ut.push({ tekst: mal.replace('{navn}', medAntall(l, smaForbokstav(l.navn ?? ''))), sum: linjeSum(l), tilvalg: true, pakke: false });
  }
  return ut;
}

// ---------------------------------------------------------------- plassholdere og tekstbiter

// Ord som viser at kunden er et firma, et lag eller en institusjon, ikke en person (jobb 1775: «Hei Borettslaget»).
const IKKE_PERSON = /^(?:as|asa|ans|da|ba|sa|nuf|enk|\p{L}*(?:borettslag|sameie|barnehage|kommune|stiftelse|forening|skole|kirke|eiendom|bolig|boliger|senter|hotell)(?:et|en|a|ene|t|n)?|sønn|sønner|co|brødrene|partner|partnere)$/iu;

/**
 * Fornavnet til hilsenen: første ord i navnet («Kari Nordmann» → «Kari», «Kari-Anne Ødegård» → «Kari-Anne»). Er kunden et firma
 * eller et lag («Hallingdal Tak AS», «Borettslaget Solbakken»), hele navnet. To personer («Ola og Kari Hansen», «Ola Hansen & Kari
 * Lie») gir begge fornavnene: «Ola og Kari» (jobb 1775).
 */
export function fornavn(navn) {
  const ord = String(navn ?? '').trim().split(/\s+/).filter(Boolean);
  if (!ord.length) return '';
  if (ord.some((o) => IKKE_PERSON.test(o.replace(/[.,]/g, '')))) return ord.join(' ');
  const deler = ord.join(' ').split(/\s+(?:og|&)\s+/i).map((d) => d.split(' ')[0]).filter(Boolean);
  return deler.length > 1 ? deler.join(' og ') : ord[0];
}

/**
 * Verdiene plassholderne fylles med. d = tilbudsdata (arkData): kunde_*, linjer, sum_ore, nummer, dato, gyldig_til, selger_navn.
 */
export function plassVerdier(d = {}) {
  const dato = (iso) => (iso ? String(iso).slice(0, 10).split('-').reverse().join('.') : '');
  const adr = [d.kunde_adresse, [d.kunde_postnr, d.kunde_poststed].filter(Boolean).join(' ')].filter((s) => s && String(s).trim()).join(', ');
  return {
    fornavn: fornavn(d.kunde_navn), kunde: d.kunde_navn ?? '', pris: krTekst(d.sum_ore ?? sumTilbud(d.linjer ?? [])),
    dato: dato(d.dato), gyldig_til: dato(d.gyldig_til), nummer: d.nummer != null ? String(d.nummer) : '', selger: d.selger_navn ?? '',
    kunde_epost: d.kunde_epost ?? '', kunde_telefon: d.kunde_telefon ?? '', kunde_adresse: adr,
  };
}

/** Fyller ut {…} i en tekst. {pris:<varenavn>} = linjens sum (tom hvis linja ikke er i tilbudet). Ukjente står som de er. */
export function fyllInn(tekst, verdier = {}, linjer = []) {
  return String(tekst ?? '').replace(/\{([a-z_]+)(?::([^{}]{1,120}))?\}/g, (hel, navn, arg) => {
    if (navn === 'pris' && arg != null) {
      const l = linjer.find((x) => (x.navn ?? '').trim().toLowerCase() === arg.trim().toLowerCase());
      return l ? krTekst(linjeSum(l)) : '';
    }
    return Object.hasOwn(verdier, navn) && arg == null ? String(verdier[navn]) : hel;
  });
}

/** Plassholdere i en tekst som ikke kan fylles ut nå (ukjent navn eller vare som ikke er i tilbudet) – til advarsel i redigeringen. */
export function ukjentePlasser(tekst, verdier = {}, linjer = []) {
  const ut = [];
  for (const m of String(tekst ?? '').matchAll(/\{([a-z_]+)(?::([^{}]{1,120}))?\}/g)) {
    if (m[1] === 'pris' && m[2] != null) { if (!linjer.some((x) => (x.navn ?? '').trim().toLowerCase() === m[2].trim().toLowerCase())) ut.push(m[0]); } else if (!Object.hasOwn(verdier, m[1]) || m[2] != null) ut.push(m[0]);
  }
  return ut;
}

/**
 * Tekst → biter: [{ t, fet, gul, lenke }] og { br: true } for linjeskift. **fet**, ==gul== og [tekst](https://…). En lenke som
 * ikke er https, blir vanlig tekst. Ingen HTML – bitene settes med textContent.
 */
export function biter(tekst) {
  const ut = [];
  const linjer = String(tekst ?? '').split('\n');
  linjer.forEach((linje, i) => {
    if (i) ut.push({ br: true });
    const re = /\*\*(.+?)\*\*|==(.+?)==|\[([^\]\n]{1,300})\]\(([^)\s]{1,400})\)/g;
    let pos = 0; let m;
    while ((m = re.exec(linje))) {
      if (m.index > pos) ut.push({ t: linje.slice(pos, m.index) });
      if (m[1] != null) for (const b of biter(m[1])) ut.push({ ...b, fet: true });
      else if (m[2] != null) for (const b of biter(m[2])) ut.push({ ...b, gul: true });
      else if (LENKE_RE.test(m[4])) ut.push({ t: m[3], lenke: m[4] });
      else ut.push({ t: m[0] });
      pos = m.index + m[0].length;
    }
    if (pos < linje.length) ut.push({ t: linje.slice(pos) });
  });
  return ut.filter((b) => b.br || b.t);
}
/** Teksten uten merking («**Kr 1,-** fastpris» → «Kr 1,- fastpris»), til sammenligning og PDF-bredder. */
export const renTekst = (tekst) => biter(tekst).map((b) => (b.br ? '\n' : b.t)).join('');

// ---------------------------------------------------------------- malen og innholdet

const kopi = (x) => JSON.parse(JSON.stringify(x));
const erTekst = (x, maks = GRENSE.tekst) => typeof x === 'string' && x.length <= maks;
const erListe = (x, maks = GRENSE.liste) => Array.isArray(x) && x.length <= maks;

/** Alle bildestier i et innhold eller en mal (for bildevalget og sjekken). */
export function bildeStier(x, ut = new Set()) {
  if (Array.isArray(x)) for (const y of x) bildeStier(y, ut);
  else if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) (k === 'bilde' && typeof v === 'string' ? ut.add(v) : bildeStier(v, ut));
  return ut;
}

/**
 * Sjekker et innhold (eller en mal fra firma.json etter at bildestiene er gjort fulle). Gir en liste med feil (tom = i orden):
 * [{ felt, melding }]. Samme grenser som serveren.
 */
export function sjekkInnhold(inn) {
  const feil = [];
  const ut = (felt, melding) => feil.push({ felt, melding });
  if (!inn || typeof inn !== 'object' || Array.isArray(inn)) return [{ felt: '', melding: 'må være et objekt' }];
  if (JSON.stringify(inn).length > GRENSE.json) ut('', `for stort (høyst ${GRENSE.json} tegn)`);
  if (!erTekst(inn.mal, 60) || !/^[a-z0-9-]{1,60}$/.test(inn.mal)) ut('mal', 'mangler (små bokstaver, tall og -)');
  if (inn.navn != null && !erTekst(inn.navn, 120)) ut('navn', 'høyst 120 tegn');
  if (!erListe(inn.blokker, GRENSE.blokker) || !inn.blokker.length) ut('blokker', `1–${GRENSE.blokker} blokker`);
  if (inn.utseende != null) {
    if (typeof inn.utseende !== 'object' || Array.isArray(inn.utseende)) ut('utseende', 'må være et objekt');
    else for (const [k, v] of Object.entries(inn.utseende)) {
      if (!UTSEENDE_FELT.includes(k)) ut(`utseende.${k}`, `ukjent (gyldige: ${UTSEENDE_FELT.join(', ')})`);
      else if (k.startsWith('skrift') ? !(typeof v === 'string' && SKRIFT_RE.test(v)) : !(typeof v === 'string' && FARGE_RE.test(v))) ut(`utseende.${k}`, k.startsWith('skrift') ? 'skriftliste (bokstaver, komma, anførselstegn)' : 'farge som #rrggbb');
    }
  }
  const ider = new Set();
  (Array.isArray(inn.blokker) ? inn.blokker : []).forEach((b, i) => {
    const p = `blokker[${i}]`;
    if (!b || typeof b !== 'object' || Array.isArray(b)) { ut(p, 'må være et objekt'); return; }
    if (!TYPER.includes(b.type)) ut(`${p}.type`, `ukjent (gyldige: ${TYPER.join(', ')})`);
    if (!(typeof b.id === 'string' && /^[a-z0-9-]{1,40}$/.test(b.id))) ut(`${p}.id`, 'mangler (små bokstaver, tall og -)');
    else if (ider.has(b.id)) ut(`${p}.id`, `«${b.id}» brukt to ganger`);
    else ider.add(b.id);
  });
  // Overalt: tekster høyst GRENSE.tekst, lister høyst GRENSE.liste, bilder bare firmaets egne filer, lenker bare https.
  (function gaa(x, sti) {
    if (Array.isArray(x)) { if (x.length > Math.max(GRENSE.liste, GRENSE.blokker)) ut(sti, 'for lang liste'); x.forEach((y, i) => gaa(y, `${sti}[${i}]`)); return; }
    if (x && typeof x === 'object') {
      for (const [k, v] of Object.entries(x)) {
        const s = sti ? `${sti}.${k}` : k;
        if (k === 'bilde' && v != null && !(typeof v === 'string' && BILDE_RE.test(v))) ut(s, 'bildet må være firma/<id>/tilbud/<navn>-<8 hex>.jpg|png');
        else if (k === 'url' && !(typeof v === 'string' && LENKE_RE.test(v))) ut(s, 'lenken må starte med https://');
        else gaa(v, s);
      }
      return;
    }
    if (typeof x === 'string' && x.length > GRENSE.tekst) ut(sti, `høyst ${GRENSE.tekst} tegn`);
    else if (!['string', 'number', 'boolean'].includes(typeof x) && x !== null) ut(sti, 'ugyldig verdi');
  })(inn, '');
  return feil;
}

/** Tilbudets eget innhold fra en mal (dyp kopi, blokkene på). */
export function nyttInnhold(mal) {
  const k = kopi(mal);
  return { mal: k.id, navn: k.navn ?? '', ...(k.utseende ? { utseende: k.utseende } : {}), blokker: k.blokker.map((b) => ({ ...b, av: b.av === true })) };
}

/** Malen som passer pakken (pakkens navn står i malens «pakker»; uten «pakker» passer malen alle). null = ingen. */
export function malForPakke(maler = [], pakkeNavn = '') {
  const n = String(pakkeNavn ?? '').trim().toLowerCase();
  return maler.find((m) => Array.isArray(m.pakker) && m.pakker.some((p) => String(p).trim().toLowerCase() === n))
    ?? maler.find((m) => !Array.isArray(m.pakker) || !m.pakker.length) ?? null;
}

/** Har brevet tekst (avsnitt med noe i)? Uten tekst vises ikke hilsenen («Hei Ola») alene (jobb 1655). */
export const brevHarTekst = (b) => (Array.isArray(b?.avsnitt) ? b.avsnitt : []).some((t) => renTekst(t).trim());
/** Brevet uten tekst og uten bilde: hele brevet er borte for kunden. Med bilde vises bildet, men ikke hilsenen. */
export const tomtBrev = (b) => b?.type === 'brev' && !brevHarTekst(b) && !b.bilde;

/** Synlige blokker (de som ikke er slått av i dette tilbudet, og ikke et tomt brev). */
export const synlige = (inn) => (inn?.blokker ?? []).filter((b) => !b.av && !tomtBrev(b));

/** Bytter én blokk i innholdet (ny kopi). */
export const medBlokk = (inn, id, ny) => ({ ...inn, blokker: inn.blokker.map((b) => (b.id === id ? ny : b)) });

/**
 * Lagringskøen (jobb 1645): `neste` ble laget mens `sendt` var på vei til serveren. Har serveren flettet inn en annens endring
 * (409 → fletting), ville neste sending ellers lagt de gamle delene tilbake uten ny 409 og skrevet over kollegaen.
 * Gir `neste` bygget på `lagret`: delene vi selv har endret etter `sendt` beholdes, resten tas fra `lagret`.
 * Byttet mal eller uten blokker: `neste` som den er.
 */
export function paLagret(neste, sendt, lagret) {
  if (!Array.isArray(neste?.blokker) || !Array.isArray(sendt?.blokker) || !Array.isArray(lagret?.blokker)
    || neste.mal !== lagret.mal || sendt.mal !== lagret.mal) return neste;
  const lik = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const forSendt = new Map(sendt.blokker.map((b) => [b?.id, b]));
  const mine = new Map(neste.blokker.filter((b) => !lik(b, forSendt.get(b?.id))).map((b) => [b?.id, b]));
  return { ...lagret, ...neste, blokker: lagret.blokker.map((b) => mine.get(b?.id) ?? b) };
}

/**
 * Alle tekstene i et innhold slik kunden leser dem (plassholdere fylt ut, merking tatt bort), i rekkefølge, med blokk-id.
 * Brukes av sammenligningen med en original og av testene. [{ blokk, tekst }]
 */
export function alleTekster(inn, d = {}) {
  const v = plassVerdier(d);
  const ut = [];
  const legg = (blokk, t) => { const s = renTekst(fyllInn(t, v, d.linjer ?? [])).trim(); if (s) ut.push({ blokk, tekst: s }); };
  const IKKE_TEKST = ['id', 'type', 'av', 'bilde', 'bredde', 'url', 'kolonner', 'oppsett', 'stil', 'plass', 'strek', 'panel', 'storrelse', 'tilvalgtekst', 'pakketekst', 'alt', 'pakke_sist'];
  const gaa = (x, blokk) => {
    if (typeof x === 'string') legg(blokk, x);
    else if (Array.isArray(x)) for (const y of x) gaa(y, blokk);
    else if (x && typeof x === 'object') for (const [k, y] of Object.entries(x)) if (!IKKE_TEKST.includes(k)) gaa(y, blokk);
  };
  for (const b of synlige(inn)) gaa(b.type === 'brev' && !brevHarTekst(b) ? { ...b, hilsen: '' } : b, b.id);
  return ut;
}

// ---------------------------------------------------------------- redigering per blokk

/**
 * Feltene selgeren kan endre i hver blokktype: [nøkkel, navn, slag]. slag: 'linje' (ett felt), 'tekst' (flere linjer),
 * 'avsnitt' (liste med avsnitt, tom linje mellom), 'linjer' (liste, én per linje), 'bilde' (valg blant malens bilder),
 * eller en liste [[nøkkel, navn, slag] …] for lister med objekter (kort, punkter med overskrift, felt …).
 */
export const REDIGER = Object.freeze({
  tittel: [['etikett', 'Liten tekst over', 'linje'], ['tittel', 'Tittel', 'tekst'], ['undertittel', 'Undertittel', 'linje']],
  prisboks: [['etikett', 'Over prisen', 'linje'], ['pris', 'Prisen', 'linje'], ['tekst', 'Under prisen', 'tekst'], ['felt', 'Til høyre', [['tittel', 'Overskrift', 'linje'], ['tekst', 'Tekst', 'tekst']]]],
  liste: [['tittel', 'Overskrift', 'linje'], ['punkter', 'Punktene (ett per linje)', 'linjer']],
  brev: [['hilsen', 'Hilsen', 'linje'], ['avsnitt', 'Brevet (tom linje mellom avsnittene)', 'avsnitt'], ['bilde', 'Bilde', 'bilde'], ['bildetekst', 'Bildetekst', 'linje']],
  tekst: [['etikett', 'Liten tekst over', 'linje'], ['tittel', 'Overskrift', 'linje'], ['avsnitt', 'Tekst (tom linje mellom avsnittene)', 'avsnitt'], ['bilde', 'Bilde', 'bilde'], ['bildetekst', 'Bildetekst', 'linje'],
    ['priser', 'Priser', [['etikett', 'Tekst', 'linje'], ['pris', 'Pris', 'linje']]], ['deler', 'Underavsnitt', [['tittel', 'Overskrift', 'linje'], ['avsnitt', 'Tekst', 'avsnitt']]], ['fot', 'Nederst', 'tekst']],
  kort: [['tittel', 'Overskrift', 'linje'], ['avsnitt', 'Tekst (tom linje mellom avsnittene)', 'avsnitt'], ['kort', 'Bilde', [['bilde', 'Bilde', 'bilde'], ['kilde', 'Kilde', 'linje'], ['tittel', 'Overskrift', 'linje'], ['tekst', 'Tekst', 'tekst']]]],
  nummerert: [['tittel', 'Overskrift', 'linje'], ['bilde', 'Bilde', 'bilde'], ['bildetekst', 'Bildetekst', 'linje'], ['punkter', 'Punkt', [['tittel', 'Overskrift', 'linje'], ['tekst', 'Tekst', 'tekst']]]],
  oppsummering: [['tittel', 'Overskrift', 'linje'], ['pakketekst', 'Tekst på pakken', 'linje'], ['sumtekst', 'Tekst ved summen', 'linje'], ['tekst', 'Under summen', 'tekst']],
  pristabell: [['tittel', 'Overskrift', 'tekst'], ['felt', 'Felt', [['navn', 'Navn', 'linje'], ['verdi', 'Verdi', 'linje']]], ['undertittel', 'Over tabellen', 'linje'], ['gyldig', 'Gyldig til', 'linje']],
  merker: [['tekst', 'Tekst', 'tekst'], ['tittel', 'Over logoene', 'linje']],
  topp: [],
});

/** Verdien i skjemaet for et felt (avsnitt med tom linje mellom, linjer med linjeskift). */
export const tilSkjema = (v, slag) => (slag === 'avsnitt' ? (v ?? []).join('\n\n') : slag === 'linjer' ? (v ?? []).join('\n') : (v ?? ''));
/** Fra skjemaet tilbake til blokka. Tomme avsnitt/linjer tas bort. */
export function fraSkjema(tekst, slag) {
  const s = String(tekst ?? '').replace(/\r\n?/g, '\n');
  if (slag === 'avsnitt') return s.split(/\n[ \t]*\n/).map((x) => x.trim()).filter(Boolean);
  if (slag === 'linjer') return s.split('\n').map((x) => x.trim()).filter(Boolean);
  return slag === 'linje' ? s.replace(/\n/g, ' ') : s;
}

/** Bildene selgeren kan velge mellom: alle bildene i firmaets maler og i dette innholdet. [{ bilde, alt }] */
export function bildevalg(maler = [], inn = null) {
  const ut = new Map();
  const gaa = (x) => {
    if (Array.isArray(x)) x.forEach(gaa);
    else if (x && typeof x === 'object') {
      if (typeof x.bilde === 'string' && BILDE_RE.test(x.bilde) && !ut.has(x.bilde)) ut.set(x.bilde, x.alt || x.bilde.split('/').pop().replace(/-[0-9a-f]{8}\.\w+$/, ''));
      Object.values(x).forEach(gaa);
    }
  };
  gaa(maler); gaa(inn);
  return [...ut].map(([bilde, alt]) => ({ bilde, alt }));
}
