// Kursfortegnelse som PDF (jobb 1192), samme oppsett som appens KursfortegnelsePDF.swift (3.13): kort topp, kurstabellen
// (13 kolonner, hodet gjentas på ny side), anleggsinformasjon, faste tekster og «Side x av y». Laget av `data.ios`
// (kunde, anlegg, fordelingsdata, kurser), slik appen synker den. «Utført av» er bedriftens navn og org.nr. fra serveren
// (appen bruker firmaoppsettet på telefonen, som ikke synkes). Ren funksjon: virker i nettleseren og i Node (testene).
import { Pdf, A4, brytLinjer } from './pdf.js';

const NBSP = ' ';
const s = (v) => (v == null ? '' : String(v));
const t = (v) => s(v).trim();

const VERN_KORT = {
  'Automatsikring (MCB)': 'Automat (MCB)', 'Jordfeilautomat (RCBO)': 'Jordfeilautomat', 'Smeltesikring, skru': 'Sikring, skru',
  'Smeltesikring, patron': 'Sikring, patron', Effektbryter: 'Effektbryter', Kombinert: 'Kombinert',
};
const TYPE_ARBEID = { Nyanlegg: 'Ny installasjon' };

export const KURS_PDF_KOLONNER = [
  ['Kurs', 0.045, (k) => s(k.kursnr)],
  ['Beskrivelse', 0.2, (k) => s(k.beskrivelse)],
  ['Sikr.type', 0.145, (k) => VERN_KORT[k.verntype] ?? s(k.verntype)],
  ['In', 0.05, (k) => (k.inA == null ? '' : `${k.inA}${NBSP}A`)],
  ['Kar.', 0.04, (k) => s(k.karakteristikk)],
  ['Poler', 0.05, (k) => s(k.poler)],
  ['Jfb', 0.065, (k) => (k.jordfeilMA == null ? '' : `${k.jordfeilMA}${NBSP}mA`)],
  ['Type', 0.045, (k) => s(k.jordfeilType)],
  ['Ref.', 0.04, (k) => s(k.refInstallasjonsmate)],
  ['Kabeltype', 0.08, (k) => s(k.kabeltype)],
  ['Ledere/S', 0.08, (k) => s(k.ledereOgTverrsnittRaw)],
  ['Lengde', 0.065, (k) => (s(k.lengdeMInput) === '' ? '' : `${k.lengdeMInput}${NBSP}m`)],
  ['Merknad', 0.095, (k) => s(k.merknad)],
];

// Samme egne, korte tekster som appen trykker nederst.
const FASTE = [
  ['Ansvar', 'Eier/bruker er ansvarlig for at installasjonen er i forskriftsmessig stand. Arbeid på fast installasjon skal utføres av registrert elvirksomhet.'],
  ['Test av jordfeilbryter', 'Trykk på test-knappen på jordfeilbryteren en gang i året. Vernet skal da løse ut og kutte strømmen på kursene det dekker. Slå det på igjen etter testen. Løser det ikke ut: kontakt elektriker.'],
  ['Overspenningsvern', 'Har overspenningsvernet en indikator eller et varsel som viser feil, er det ikke lenger virksomt og bør kontrolleres eller byttes av en elektriker.'],
];

const APPLE_TIL_UNIX = 978307200;
/** anlegg.dato i iOS-formen (sekunder fra 2001, Codable Date) → Date. */
export const kursDato = (v) => (typeof v === 'number' && Number.isFinite(v) ? new Date((v + APPLE_TIL_UNIX) * 1000) : null);
const datoNum = (d) => (d ? `${d.getDate()}.${d.getMonth() + 1}.${d.getFullYear()}` : '');
const datoIso = (d) => (d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : '');

/** Filnavnet som i appen: Kursfortegnelse_<anleggsadresse eller kundenavn>_<åååå-mm-dd>.pdf */
export function kursFilnavn(f) {
  const ios = f?.data?.ios ?? {};
  const kilde = t(ios.anlegg?.adresse) || t(ios.kunde?.navn);
  const del = kilde.replace(/[^\p{L}\p{N} -]/gu, '').trim().replace(/ /g, '_').slice(0, 80);
  return `Kursfortegnelse_${del || 'uten_adresse'}_${datoIso(kursDato(ios.anlegg?.dato) ?? new Date())}.pdf`;
}

/** Blokkene i rekkefølge (som appens byggBlokker). Eksportert for testene. */
export function kursBlokker(f, firma = {}) {
  const ios = f?.data?.ios ?? {};
  const kunde = ios.kunde ?? {};
  const anlegg = ios.anlegg ?? {};
  const fd = ios.fordelingsdata ?? {};
  const kurser = Array.isArray(ios.kurser) ? ios.kurser : [];
  const dato = kursDato(anlegg.dato);
  const b = [];
  const felt = (e, v) => { if (s(v) !== '') b.push({ type: 'felt', e, v: s(v) }); };
  const join = (l, sep) => l.filter((x) => s(x) !== '').join(sep);

  b.push({ type: 'tittel', tekst: 'Kursfortegnelse' });
  const kundeAdr = join([kunde.adresse, join([kunde.postnr, kunde.poststed], ' ')], ', ');
  const l1 = join([kunde.navn, s(anlegg.adresse) === '' ? kundeAdr : anlegg.adresse], ' · ');
  const l2 = join([t(f?.tittel) ? `Fordeling: ${f.tittel}` : '', dato ? `Dato: ${datoNum(dato)}` : ''], ' · ');
  const l3 = s(firma.navn);
  b.push({ type: 'topp', linjer: [l1, l2, l3].filter(Boolean) });
  b.push({ type: 'luft', h: 6 });
  if (kurser.length) b.push({ type: 'hode' });
  for (const k of kurser) b.push({ type: 'rad', k: k ?? {} });

  b.push({ type: 'luft', h: 12 });
  b.push({ type: 'seksjon', tekst: 'Anleggsinformasjon' });
  b.push({ type: 'seksjon', tekst: 'Kunde' });
  felt('Navn', kunde.navn); felt('Adresse', kunde.adresse); felt('Postnr./sted', join([kunde.postnr, kunde.poststed], ' '));
  felt('Kontaktperson', kunde.kontaktperson); felt('Telefon', kunde.telefon); felt('E-post', kunde.epost);
  b.push({ type: 'luft', h: 4 });
  b.push({ type: 'seksjon', tekst: 'Anlegg' });
  felt('Anleggsadresse', anlegg.adresse);
  b.push({ type: 'felt', e: 'Type arbeid', v: TYPE_ARBEID[anlegg.typeArbeid ?? 'Nyanlegg'] ?? s(anlegg.typeArbeid) });
  b.push({ type: 'luft', h: 4 });
  if (s(firma.navn) || s(firma.orgnr)) b.push({ type: 'seksjon', tekst: 'Utført av' });
  felt('Firma', firma.navn); felt('Org.nr.', firma.orgnr);

  const tomt = (v) => v == null || s(v) === '';
  const fdNokler = ['systemspenningV', 'fordelingssystem', 'fasekobling', 'forsyntFra', 'tilforselskabelType', 'tilforselskabelMM2',
    'forankobletVernA', 'maksBelastningIbA', 'ikMaksKA', 'ikMinKA', 'kortslutningskilde', 'minsteJordfeilstromA', 'jordelektrode',
    'overgangsmotstandOhm', 'tilkoblingssted', 'nettselskapetsJordlederTilkoblet', 'hovedutjevningBeskrivelse', 'hovedutjevningLengdeM',
    'hovedutjevningTverrsnittMM2', 'hovedutjevningKabeltype', 'overspenningsvern', 'fritekst'];
  if (fdNokler.some((n) => !tomt(fd[n]))) {
    const med = (v, enhet, mellom = NBSP) => (tomt(v) ? '' : `${v}${mellom}${enhet}`);
    b.push({ type: 'luft', h: 6 });
    b.push({ type: 'seksjon', tekst: 'Fordelingsdata' });
    felt('Systemspenning', med(fd.systemspenningV, 'V'));
    felt('Fordelingssystem', fd.fordelingssystem);
    b.push({ type: 'felt', e: 'Frekvens', v: `${String(fd.frekvensHz ?? 50).replace('.', ',')} Hz` });
    felt('Fasekobling', fd.fasekobling);
    felt('Forsynt fra', fd.forsyntFra);
    felt('Tilførselskabel', join([fd.tilforselskabelType, med(fd.tilforselskabelMM2, 'mm²', ' ')], ', '));
    felt('Forankoblet sikring', med(fd.forankobletVernA, 'A'));
    felt('Maks belastning Ib', med(fd.maksBelastningIbA, 'A'));
    felt('Kortslutningsverdier (Ik)', join([tomt(fd.ikMaksKA) ? '' : `maks ${fd.ikMaksKA}${NBSP}kA`, tomt(fd.ikMinKA) ? '' : `min ${fd.ikMinKA}${NBSP}kA`], ', '));
    felt('Kilde', fd.kortslutningskilde);
    felt('Minste jordfeilstrøm (TN)', med(fd.minsteJordfeilstromA, 'A'));
    felt('Jordelektrode', fd.jordelektrode);
    felt('Overgangsmotstand', med(fd.overgangsmotstandOhm, 'ohm', ' '));
    felt('Tilkoblingssted', fd.tilkoblingssted);
    if (typeof fd.nettselskapetsJordlederTilkoblet === 'boolean') b.push({ type: 'felt', e: 'Nettselskapets jordleder tilkoblet', v: fd.nettselskapetsJordlederTilkoblet ? 'Ja' : 'Nei' });
    felt('Hovedutjevningsforbindelser', join([fd.hovedutjevningBeskrivelse, med(fd.hovedutjevningLengdeM, 'm'), med(fd.hovedutjevningTverrsnittMM2, 'mm²', ' '), fd.hovedutjevningKabeltype], ', '));
    if (typeof fd.overspenningsvern === 'boolean') {
      b.push({ type: 'felt', e: 'Overspenningsvern', v: fd.overspenningsvern ? `Montert${s(fd.overspenningsvernPlassering) ? `, ${fd.overspenningsvernPlassering}` : ''}` : 'Ikke montert' });
    }
    felt('Merknad', fd.fritekst);
  }

  b.push({ type: 'luft', h: 10 });
  b.push({ type: 'strek' });
  for (const [e, v] of FASTE) { b.push({ type: 'luft', h: 4 }); b.push({ type: 'felt', e, v }); }
  return b;
}

// Mål og skrift som appen (pt): marg 26, bunnmarg 36, tittel 16, seksjon 11, felt 9, tabellhode 8, tabell 9, topp 10,5, fot 7,5.
const MARG = 26; const BUNN = 36;
const LH = (str) => str * 1.2;
const BREDDE = A4.b - 2 * MARG;
const GRA = [85, 85, 85]; const LYS = [200, 200, 200];

function hoyde(bl) {
  switch (bl.type) {
    case 'tittel': return LH(16) + 6;
    case 'seksjon': return LH(11) + 4;
    case 'topp': return bl.linjer.reduce((h, l) => h + brytLinjer(l, 10.5, BREDDE).length * LH(10.5) + 2, 0);
    case 'felt': {
      const eb = BREDDE * 0.32; const vb = BREDDE - eb - 8;
      return Math.max(brytLinjer(bl.e, 9, eb).length, brytLinjer(bl.v, 9, vb).length) * LH(9) + 4;
    }
    case 'hode': return LH(8) + 6;
    case 'rad': return Math.max(1, ...KURS_PDF_KOLONNER.map(([, fr, v]) => brytLinjer(v(bl.k), 9, BREDDE * fr - 4).length)) * LH(9) + 4;
    case 'luft': return bl.h;
    case 'strek': return 10;
    default: return 0;
  }
}

const erOverskrift = (bl) => ['tittel', 'topp', 'seksjon', 'hode'].includes(bl.type);

/** Sidene som lister av blokker (som appens paginer: overskrifter holdes sammen med første innhold, tabellhodet gjentas). */
export function kursSider(blokker) {
  const maks = A4.h - MARG - BUNN;
  const malt = blokker.map((bl) => ({ bl, h: hoyde(bl) }));
  const sider = [[]];
  let y = 0;
  let hode = null;
  malt.forEach((m, i) => {
    if (m.bl.type === 'hode') hode = m;
    let behov = m.h;
    if (erOverskrift(m.bl)) {
      behov = 0; let j = i;
      while (j < malt.length && erOverskrift(malt[j].bl)) { behov += malt[j].h; j++; }
      if (j < malt.length && ['felt', 'rad'].includes(malt[j].bl.type)) behov += malt[j].h;
    }
    if (y + behov > maks && sider.at(-1).length) {
      sider.push([]); y = 0;
      if (m.bl.type === 'rad' && hode) { sider.at(-1).push(hode); y += hode.h; }
    }
    sider.at(-1).push(m);
    y += m.h;
  });
  return sider;
}

function skriv(p, linjer, x, y, str, { fet = false, rgb } = {}) {
  linjer.forEach((l, i) => p.tekst(l, x, y + str + i * LH(str), { str, fet, rgb }));
}

/** Hele PDF-en som Uint8Array. `firma` = { navn, orgnr } (bedriften). */
export function lagKursfortegnelsePdf(f, firma = {}) {
  const p = new Pdf({ tittel: `Kursfortegnelse${t(f?.tittel) ? ` – ${t(f.tittel)}` : ''}` });
  const sider = kursSider(kursBlokker(f, firma));
  const dato = kursDato(f?.data?.ios?.anlegg?.dato);
  sider.forEach((side, nr) => {
    p.nySide();
    let y = MARG;
    for (const { bl, h } of side) {
      if (bl.type === 'tittel') skriv(p, [bl.tekst], MARG, y, 16, { fet: true });
      else if (bl.type === 'seksjon') skriv(p, [bl.tekst], MARG, y, 11, { fet: true });
      else if (bl.type === 'topp') {
        let yy = y;
        for (const l of bl.linjer) { const ll = brytLinjer(l, 10.5, BREDDE); skriv(p, ll, MARG, yy, 10.5); yy += ll.length * LH(10.5) + 2; }
      } else if (bl.type === 'felt') {
        const eb = BREDDE * 0.32; const vb = BREDDE - eb - 8;
        skriv(p, brytLinjer(bl.e, 9, eb), MARG, y, 9, { rgb: GRA });
        skriv(p, brytLinjer(bl.v, 9, vb), MARG + eb + 8, y, 9);
      } else if (bl.type === 'hode') {
        let x = MARG;
        for (const [navn, fr] of KURS_PDF_KOLONNER) { skriv(p, [navn], x, y, 8, { fet: true }); x += BREDDE * fr; }
        p.linje(MARG, y + LH(8) + 2, MARG + BREDDE, y + LH(8) + 2, { rgb: [0, 0, 0], tykk: 0.5 });
      } else if (bl.type === 'rad') {
        let x = MARG;
        for (const [, fr, v] of KURS_PDF_KOLONNER) { skriv(p, brytLinjer(v(bl.k), 9, BREDDE * fr - 4), x, y, 9); x += BREDDE * fr; }
        p.linje(MARG, y + h - 2, MARG + BREDDE, y + h - 2, { rgb: LYS, tykk: 0.5 });
      } else if (bl.type === 'strek') p.linje(MARG, y + 4, MARG + BREDDE, y + 4, { rgb: [0, 0, 0], tykk: 0.5 });
      y += h;
    }
    const fot = A4.h - BUNN + 10;
    const venstre = [s(firma.navn), datoNum(dato)].filter(Boolean).join(' · ');
    if (venstre) p.tekst(venstre, MARG, fot + 7.5, { str: 7.5, rgb: GRA });
    p.tekst(`Side ${nr + 1} av ${sider.length}`, A4.b - MARG - 90, fot + 7.5, { str: 7.5, rgb: GRA });
  });
  return p.lag();
}
