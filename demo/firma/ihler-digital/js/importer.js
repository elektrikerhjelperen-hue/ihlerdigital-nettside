// Import av eksisterende kunder (CSV/Excel-rader) og avtaler (kalenderfil .ics) ved oppstart av et nytt firma (jobb 1290).
// Ren logikk uten DOM og uten nett: leser tekst, gjetter kolonner, rydder og sjekker radene, finner dubletter og
// lager feltene som grunnmur_lagre_kunde / grunnmur_lagre_avtale tar imot. Brukes av verktoy/importer.mjs (og senere en skjerm).
// Testet i test/importer.test.mjs.

// ---------- CSV ----------

/** Gjetter skilletegn ut fra første ikke-tomme linje (utenfor anførselstegn): ; , eller tab. */
export function gjettSkille(tekst) {
  const linje = (tekst.split(/\r?\n/).find((l) => l.trim()) ?? '');
  const tell = { ';': 0, ',': 0, '\t': 0 };
  let iAnf = false;
  for (const t of linje) {
    if (t === '"') iAnf = !iAnf;
    else if (!iAnf && t in tell) tell[t]++;
  }
  return Object.entries(tell).sort((a, b) => b[1] - a[1])[0][1] > 0 ? Object.entries(tell).sort((a, b) => b[1] - a[1])[0][0] : ';';
}

/** Leser CSV (RFC 4180 + norsk Excel: semikolon, BOM). Gir en liste med rader (lister med tekst). Tomme linjer hoppes over. */
export function lesCsv(tekst, skille = gjettSkille(tekst)) {
  const s = tekst.replace(/^﻿/, '');
  const rader = [];
  let rad = [], felt = '', iAnf = false, harInnhold = false;
  for (let i = 0; i < s.length; i++) {
    const t = s[i];
    if (iAnf) {
      if (t === '"' && s[i + 1] === '"') { felt += '"'; i++; }
      else if (t === '"') iAnf = false;
      else felt += t;
      continue;
    }
    if (t === '"' && felt === '') { iAnf = true; harInnhold = true; }
    else if (t === skille) { rad.push(felt); felt = ''; harInnhold = true; }
    else if (t === '\n' || t === '\r') {
      if (t === '\r' && s[i + 1] === '\n') i++;
      rad.push(felt);
      if (rad.some((f) => f.trim())) rader.push(rad); // også «;;;;»-rader fra Excel droppes
      rad = []; felt = ''; harInnhold = false;
    } else { felt += t; if (t.trim()) harInnhold = true; }
  }
  rad.push(felt);
  if (rad.some((f) => f.trim())) rader.push(rad);
  return rader;
}

// ---------- Kolonner ----------

const norm = (s) => String(s ?? '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
  .replace(/ø/g, 'o').replace(/æ/g, 'ae').replace(/å/g, 'a').replace(/[^a-z0-9]+/g, ' ').trim();

/** Kjente overskrifter (normalisert) per felt. Tripletex-, Excel- og Outlook-eksport og vanlige norske navn. */
const SYNONYMER = {
  navn: ['navn', 'kundenavn', 'kunde', 'name', 'full name', 'fullt navn', 'firmanavn', 'bedrift', 'kontakt', 'kontaktperson'],
  fornavn: ['fornavn', 'first name', 'given name'],
  etternavn: ['etternavn', 'last name', 'surname', 'family name'],
  adresse: ['adresse', 'gateadresse', 'postadresse', 'besoksadresse', 'leveringsadresse', 'address', 'street', 'gate', 'adresse 1', 'adresselinje 1', 'home street', 'business street'],
  postnr: ['postnr', 'postnummer', 'post nr', 'zip', 'postal code', 'postkode', 'home postal code', 'business postal code'],
  poststed: ['poststed', 'sted', 'by', 'city', 'home city', 'business city'],
  postnrSted: ['postnr og sted', 'postnr sted', 'postnummer og sted', 'postnummer sted'],
  telefon: ['telefon', 'tlf', 'telefonnummer', 'mobil', 'mobilnummer', 'mobiltelefon', 'phone', 'mobile', 'mobile phone', 'tlf nr', 'telefon mobil', 'primary phone'],
  epost: ['epost', 'e post', 'e postadresse', 'email', 'e mail', 'mail', 'e mail address', 'email address'],
  notat: ['notat', 'notater', 'merknad', 'kommentar', 'beskrivelse', 'notes', 'note', 'info'],
  orgnr: ['org nr', 'orgnr', 'organisasjonsnummer', 'org nummer', 'organization number'],
  kundenr: ['kundenr', 'kundenummer', 'kunde nr', 'customer number', 'nr'],
};

/** Gir { felt: kolonneindeks } ut fra overskriftene. Ukjente kolonner tas med i notatet. */
export function gjettKolonner(overskrifter) {
  const kart = {};
  const brukt = new Set();
  const h = overskrifter.map(norm);
  for (const [felt, ord] of Object.entries(SYNONYMER)) {
    // Første synonym i lista vinner (f.eks. «Firmanavn» foran «Kontaktperson»), ikke første kolonne i fila
    for (const o of ord) {
      const i = h.findIndex((x, j) => !brukt.has(j) && x === o);
      if (i >= 0) { kart[felt] = i; brukt.add(i); break; }
    }
  }
  // Andre telefonkolonne (f.eks. både «Telefon» og «Mobil»): ta vare på den som ekstra
  const i2 = h.findIndex((x, j) => !brukt.has(j) && SYNONYMER.telefon.includes(x));
  if (i2 >= 0) { kart.telefon2 = i2; brukt.add(i2); }
  kart.ekstra = h.map((x, j) => j).filter((j) => !brukt.has(j) && h[j]);
  return kart;
}

/** Finner overskriftsraden: den første raden der minst to kolonner gjenkjennes (gir indeks, eller 0). */
export function finnOverskrift(rader) {
  for (let i = 0; i < Math.min(rader.length, 10); i++) {
    const k = gjettKolonner(rader[i]);
    if (Object.keys(k).filter((f) => f !== 'ekstra').length >= 2) return i;
  }
  return 0;
}

// ---------- Rydding av felt ----------

/** Deler et felt med flere numre («91234567 / 22334455», «… og …») og rydder hvert. */
export function telefonliste(t) {
  return String(t ?? '').split(/\s*(?:[\/,;]|\bog\b|\beller\b)\s*/i).map(ryddEtNummer).filter(Boolean);
}

function ryddEtNummer(t) {
  let s = String(t ?? '').trim();
  if (!s) return '';
  s = s.replace(/[^\d+]/g, '');
  if (s.startsWith('0047')) s = '+47' + s.slice(4);
  if (/^47\d{8}$/.test(s)) s = '+' + s;
  if (/^\+47\d{8}$/.test(s)) s = s.slice(3);
  if (/^[49]\d{7}$/.test(s)) return `${s.slice(0, 3)} ${s.slice(3, 5)} ${s.slice(5)}`; // mobil 3-2-3
  if (/^\d{8}$/.test(s)) return s.replace(/(\d{2})(?=\d)/g, '$1 '); // fastnett 2-2-2-2
  return s;
}

/** Første nummer i feltet, ryddet. */
export const ryddTelefon = (t) => telefonliste(t)[0] ?? '';

const EPOST = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Gjør én rad om til kundefelt. Gir { felt, feil: [..], varsler: [..] }. */
export function radTilKunde(rad, kart, overskrifter = []) {
  const v = (f) => (kart[f] === undefined ? '' : String(rad[kart[f]] ?? '').trim());
  const feil = [], varsler = [];
  const person = [v('fornavn'), v('etternavn')].filter(Boolean).join(' ');
  let navn = v('navn') || person;
  let postnr = v('postnr').replace(/\s/g, ''), poststed = v('poststed');
  if (!postnr && v('postnrSted')) {
    const m = /^(\d{4})\s+(.+)$/.exec(v('postnrSted'));
    if (m) { postnr = m[1]; poststed = m[2]; } else poststed = v('postnrSted');
  }
  if (/^\d{3}$/.test(postnr)) postnr = '0' + postnr; // Excel fjerner ledende null (0150 → 150)
  if (postnr && !/^\d{4}$/.test(postnr)) { varsler.push(`postnummer «${postnr}» er ikke fire sifre – tatt med i notatet`); }
  const numre = [...telefonliste(v('telefon')), ...telefonliste(v('telefon2'))];
  const telefon = numre[0] ?? '';
  const epost = v('epost').toLowerCase();
  const notat = [];
  if (v('notat')) notat.push(v('notat'));
  if (v('kundenr')) notat.push(`Kundenr.: ${v('kundenr')}`);
  if (v('orgnr')) notat.push(`Org.nr.: ${v('orgnr').replace(/\s/g, '')}`);
  if (v('navn') && person) notat.push(`Kontaktperson: ${person}`);
  if (numre.length > 1) notat.push(`Telefon: ${numre.slice(1).join(', ')}`);
  if (telefon && !/^\d{3} \d{2} \d{3}$|^\d{2} \d{2} \d{2} \d{2}$|^\+\d{6,15}$/.test(telefon)) varsler.push(`telefon «${telefon}» ser uvanlig ut`);
  if (postnr && !/^\d{4}$/.test(postnr)) { notat.push(`Postnr.: ${postnr}`); postnr = ''; }
  if (epost && !EPOST.test(epost)) varsler.push(`e-post «${epost}» ser feil ut – tatt med i notatet`);
  for (const j of kart.ekstra ?? []) {
    const x = String(rad[j] ?? '').trim();
    if (x) notat.push(`${overskrifter[j] || `Kolonne ${j + 1}`}: ${x}`);
  }
  if (!navn) feil.push('mangler navn');
  if (navn.length > 160) { varsler.push('navnet er kortet ned til 160 tegn'); navn = navn.slice(0, 160); }
  const felt = {
    navn: navn.trim(),
    adresse: v('adresse').slice(0, 200),
    postnr,
    poststed: poststed.slice(0, 80),
    telefon: telefon.slice(0, 40),
    epost: epost && EPOST.test(epost) ? epost.slice(0, 200) : '',
    notat: '',
  };
  if (epost && !EPOST.test(epost)) notat.push(`E-post (sjekk): ${epost}`);
  felt.notat = notat.join('\n');
  if (felt.notat.length > 4000) { varsler.push('notatet er kortet ned til 4000 tegn'); felt.notat = felt.notat.slice(0, 4000); }
  if (!felt.telefon && !felt.epost && !felt.adresse) varsler.push('verken telefon, e-post eller adresse');
  // Jobb 1972: gamle kundelister har ofte navn i STORE BOKSTAVER – legges inn som de er, men vises så de kan rettes
  if ((felt.navn.match(/\p{L}/gu) ?? []).length >= 4 && felt.navn === felt.navn.toUpperCase() && /\p{Lu}.*\p{Lu}.*\s/u.test(felt.navn)) varsler.push('navnet er bare store bokstaver');
  return { felt, feil, varsler };
}

/** Navn uten selskapsform, så «Hansen Bolig AS» og «Hansen Bolig» regnes som samme navn. */
const navnNokkel = (n) => norm(n).replace(/\b(as|asa|ans|da|enk|ba|sa)$/, '').trim();

/**
 * Nøkler for samme kunde. Sikre (hoppes over): samme navn og samme e-post, telefon eller adresse.
 * Mulige (legges inn med varsel): bare samme telefon eller e-post – ektepar, borettslag og forvaltere deler ofte.
 */
export function kundenokler(k) {
  const sikre = [], mulige = [];
  const navn = navnNokkel(k.navn);
  const tlf = String(k.telefon ?? '').replace(/\D/g, '').slice(-8);
  const ep = String(k.epost ?? '').toLowerCase();
  if (navn && ep) sikre.push('ne:' + navn + '|' + ep);
  if (navn && tlf.length === 8) sikre.push('nt:' + navn + '|' + tlf);
  if (navn && k.adresse) sikre.push('na:' + navn + '|' + norm(k.adresse));
  if (ep) mulige.push('e:' + ep);
  if (tlf.length === 8) mulige.push('t:' + tlf);
  if (navn) mulige.push('n:' + navn); // jobb 1972: samme navn uten annet felles (f.eks. den ene raden er tom) – sjekk for hånd
  return { sikre, mulige };
}

/**
 * Hele kundeimporten: rader (fra CSV eller Excel) → plan.
 * finnes: kunder som allerede ligger i firmaet ({ id, navn, adresse, telefon, epost }).
 * Gir { overskrifter, kart, nye: [{ linje, felt, varsler }], dubletter: [{ linje, felt, lik, grunn }], feil: [{ linje, feil }] }.
 */
export function planleggKunder(rader, { finnes = [], kart: valgtKart } = {}) {
  const hi = finnOverskrift(rader);
  const overskrifter = rader[hi] ?? [];
  const kart = valgtKart ?? gjettKolonner(overskrifter);
  const plan = { overskrifter, kart, nye: [], dubletter: [], feil: [] };
  if (kart.navn === undefined && kart.fornavn === undefined) {
    plan.feil.push({ linje: hi + 1, feil: ['fant ingen kolonne for navn (overskrift som «Navn» eller «Kundenavn»)'] });
    return plan;
  }
  const kjent = new Map();
  const husk = (k, hvem) => { const { sikre, mulige } = kundenokler(k); for (const n of [...sikre, ...mulige]) if (!kjent.has(n)) kjent.set(n, hvem); };
  for (const k of finnes) husk(k, { hvor: 'finnes', navn: k.navn, id: k.id });
  const GRUNN = { ne: 'samme navn og e-post', nt: 'samme navn og telefon', na: 'samme navn og adresse', e: 'samme e-post', t: 'samme telefon', n: 'samme navn' };
  for (let i = hi + 1; i < rader.length; i++) {
    const linje = i + 1;
    if (!(rader[i] ?? []).some((f) => String(f ?? '').trim())) continue; // tom rad (Excel-hull)
    const { felt, feil, varsler } = radTilKunde(rader[i], kart, overskrifter);
    if (feil.length) { plan.feil.push({ linje, feil }); continue; }
    const { sikre, mulige } = kundenokler(felt);
    const sikker = sikre.map((n) => [n, kjent.get(n)]).find(([, x]) => x);
    if (sikker) { plan.dubletter.push({ linje, felt, lik: sikker[1], grunn: GRUNN[sikker[0].split(':')[0]] }); continue; }
    const mulig = mulige.map((n) => [n, kjent.get(n)]).find(([, x]) => x);
    if (mulig) {
      const x = mulig[1];
      varsler.push(`mulig dublett: ${GRUNN[mulig[0].split(':')[0]]} som «${x.navn}» (${x.hvor === 'fila' ? `linje ${x.linje}` : 'finnes i firmaet'}) – lagt inn likevel`);
    }
    husk(felt, { hvor: 'fila', navn: felt.navn, linje });
    plan.nye.push({ linje, felt, varsler });
  }
  return plan;
}

// ---------- Kalenderfil (.ics) ----------

/** Pakker ut foldede linjer (RFC 5545: linje som starter med mellomrom/tab hører til forrige). */
function utfold(tekst) {
  return tekst.replace(/^﻿/, '').replace(/\r?\n[ \t]/g, '').split(/\r?\n/);
}

const avEscape = (s) => s.replace(/\\([nN,;\\])/g, (_, t) => (t === 'n' || t === 'N' ? '\n' : t)); // én runde, så «\\n» blir «\n» og ikke linjeskift

/** Forskyvning (minutter) mellom UTC og tidssonen på et gitt UTC-tidspunkt, via Intl. */
function soneForskyvning(utcMs, sone) {
  const d = new Date(utcMs);
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: sone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
    .formatToParts(d).filter((x) => x.type !== 'literal').map((x) => [x.type, Number(x.value)]));
  return (Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - utcMs) / 60000;
}

/** Lokal veggklokketid i en sone → Date (UTC). Håndterer sommertid. */
export function lokalTilUtc(aar, mnd, dag, t, m, s, sone) {
  const gjett = Date.UTC(aar, mnd - 1, dag, t, m, s);
  let utc = gjett - soneForskyvning(gjett, sone) * 60000;
  utc = gjett - soneForskyvning(utc, sone) * 60000;
  return new Date(utc);
}

/** Vanlige Windows-tidssoner (Outlook) → IANA. */
const WINDOWS_SONER = {
  'W. Europe Standard Time': 'Europe/Berlin', 'Romance Standard Time': 'Europe/Paris', 'Central Europe Standard Time': 'Europe/Budapest',
  'Central European Standard Time': 'Europe/Warsaw', 'GMT Standard Time': 'Europe/London', 'UTC': 'UTC', 'Coordinated Universal Time': 'UTC',
  'FLE Standard Time': 'Europe/Helsinki', 'E. Europe Standard Time': 'Europe/Chisinau',
};

/** Leser DTSTART/DTEND-verdi. Gir { dato: Date, heldag: bool } eller null. */
export function lesIcsTid(verdi, param = {}, standardSone = 'Europe/Oslo') {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(String(verdi).trim());
  if (!m) return null;
  const [, a, mo, d, t, mi, s, z] = m;
  if (t === undefined) return { dato: lokalTilUtc(+a, +mo, +d, 0, 0, 0, standardSone), heldag: true, dag: [+a, +mo, +d] };
  if (z) return { dato: new Date(Date.UTC(+a, +mo - 1, +d, +t, +mi, +(s ?? 0))), heldag: false };
  let sone = WINDOWS_SONER[param.TZID] ?? param.TZID ?? standardSone, ukjentSone = false;
  try { new Intl.DateTimeFormat('en-GB', { timeZone: sone }); } catch { sone = standardSone; ukjentSone = true; }
  return { dato: lokalTilUtc(+a, +mo, +d, +t, +mi, +(s ?? 0), sone), heldag: false, ukjentSone };
}

/** Leser VEVENT-ene i en .ics-fil. Gir [{ uid, tittel, sted, beskrivelse, start, slutt, heldag, gjentas, deltakere: [e-post], avlyst }]. */
export function lesIcs(tekst, standardSone = 'Europe/Oslo') {
  const hendelser = [];
  let h = null, dybde = 0;
  for (const linje of utfold(tekst)) {
    if (linje === 'BEGIN:VEVENT') { h = { deltakere: [], varsler: [] }; dybde = 0; continue; }
    if (linje === 'END:VEVENT') { if (h) hendelser.push(h); h = null; continue; }
    if (!h) continue;
    if (/^BEGIN:/i.test(linje)) { dybde++; continue; } // VALARM o.l. inne i avtalen
    if (/^END:/i.test(linje)) { dybde = Math.max(0, dybde - 1); continue; }
    if (dybde > 0) continue;
    // Navn og parametre står før første kolon som ikke er inne i anførselstegn (bare parametre kan ha anførselstegn)
    let kolon = -1;
    for (let i = 0, iAnf = false; i < linje.length; i++) {
      if (linje[i] === '"') iAnf = !iAnf;
      else if (linje[i] === ':' && !iAnf) { kolon = i; break; }
    }
    if (kolon < 0) continue;
    const [navnDel, ...paramDeler] = linje.slice(0, kolon).split(';');
    const verdi = linje.slice(kolon + 1);
    const param = Object.fromEntries(paramDeler.map((p) => { const [k, ...v] = p.split('='); return [k.toUpperCase(), v.join('=').replace(/^"|"$/g, '')]; }));
    switch (navnDel.toUpperCase()) {
      case 'UID': h.uid = verdi; break;
      case 'SUMMARY': h.tittel = avEscape(verdi).trim(); break;
      case 'LOCATION': h.sted = avEscape(verdi).trim(); break;
      case 'DESCRIPTION': h.beskrivelse = avEscape(verdi).trim(); break;
      case 'DTSTART': { const x = lesIcsTid(verdi, param, standardSone); if (x) { h.start = x.dato; h.heldag = x.heldag; h.dag = x.dag; if (x.ukjentSone) h.varsler.push(`ukjent tidssone «${param.TZID}» – lest som norsk tid`); } break; }
      case 'DTEND': { const x = lesIcsTid(verdi, param, standardSone); if (x) { h.slutt = x.dato; h.sluttDag = x.dag; } break; }
      case 'RECURRENCE-ID': h.forekomst = verdi; break;
      case 'DURATION': h.varighet = verdi; break;
      case 'RRULE': h.gjentas = verdi; break;
      case 'STATUS': h.avlyst = /CANCELLED/i.test(verdi); break;
      case 'ATTENDEE': { const e = /mailto:([^;]+)/i.exec(verdi); if (e) h.deltakere.push(e[1].toLowerCase()); break; }
      default: break;
    }
  }
  for (const x of hendelser) {
    if (x.start && !x.slutt && x.varighet) {
      const d = /^P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(x.varighet);
      if (d) x.slutt = new Date(x.start.getTime() + ((((+(d[1] ?? 0)) * 7 + +(d[2] ?? 0)) * 24 + +(d[3] ?? 0)) * 60 + +(d[4] ?? 0)) * 60000 + (+(d[5] ?? 0)) * 1000);
      else x.varsler.push(`varighet «${x.varighet}» ble ikke forstått`);
    }
    delete x.varighet;
  }
  return hendelser;
}

/** Finner kunden for en hendelse: adressen i LOCATION, ellers kundenavnet i tittelen. Gir kunde eller null. */
export function finnKundeFor(h, kunder) {
  /** Lengste treff på hele ord; flere ulike kunder med like langt treff = tvetydig → null. */
  // Navn sammenlignes både med og uten selskapsform («Hansen Bolig AS» treffer «Befaring Hansen Bolig»)
  const verdier = (k, felt) => (felt === 'navn' ? [norm(k.navn), navnNokkel(k.navn)] : [norm(k[felt])]);
  const beste = (tekst, felt, blant) => {
    const t = ` ${tekst} `;
    const treff = blant.map((k) => [k, Math.max(0, ...verdier(k, felt).filter((x) => x.length >= 3 && t.includes(` ${x} `)).map((x) => x.length))]).filter(([, n]) => n > 0);
    if (!treff.length) return [];
    const lengst = Math.max(...treff.map(([, n]) => n));
    return [...new Set(treff.filter(([, n]) => n === lengst).map(([k]) => k))];
  };
  const tittel = norm(`${h.tittel ?? ''} ${h.sted ?? ''}`);
  const sted = norm(h.sted);
  if (sted) {
    const paAdressen = beste(sted, 'adresse', kunder);
    if (paAdressen.length === 1) return paAdressen[0];
    // Flere kunder på samme adresse (ektepar, borettslag): navnet i tittelen avgjør
    if (paAdressen.length > 1) { const n = beste(tittel, 'navn', paAdressen); return n.length === 1 ? n[0] : null; }
  }
  const n = beste(tittel, 'navn', kunder);
  return n.length === 1 ? n[0] : null;
}

/** Avtaletype ut fra ord i tittelen (typens navn eller nøkkel), ellers standardtypen. */
export function finnType(h, typer, standard) {
  const t = ` ${norm(h.tittel)} `;
  const k = typer.find((x) => (norm(x.navn) && t.includes(` ${norm(x.navn)} `)) || (norm(x.nokkel) && t.includes(` ${norm(x.nokkel)} `)));
  return (k ?? typer.find((x) => x.nokkel === standard) ?? typer.find((x) => x.standard) ?? typer[0])?.nokkel ?? null;
}

/**
 * Hele avtaleimporten: hendelser → plan.
 * kunder: firmaets kunder (også de som nettopp er importert). typer: avtaletypene ({ nokkel, navn, standard }).
 * ansatte: [{ id, epost }]. montor: id til den som får avtaler uten kjent deltaker.
 * Gir { nye: [{ uid, felt, kunde, varsler }], hoppet: [{ uid, tittel, grunn }], utenKunde: [{ uid, tittel, sted, start }] }.
 * Avtaler uten kjent kunde legges ikke inn (kunden må finnes først) – de listes, så de kan rettes eller legges inn for hånd.
 */
export function planleggAvtaler(hendelser, { kunder = [], typer = [], ansatte = [], montor = null, standardType = null, fra = null, finnesUid = new Set() } = {}) {
  const plan = { nye: [], hoppet: [], utenKunde: [] };
  const sett = new Set();
  for (const h of hendelser) {
    const navn = h.tittel || '(uten tittel)';
    const hopp = (grunn) => plan.hoppet.push({ uid: h.uid, tittel: navn, start: h.start, grunn });
    if (!h.start) { hopp('mangler starttid'); continue; }
    if (h.avlyst) { hopp('avlyst'); continue; }
    if (fra && h.start < fra) { hopp('ligger før startdatoen for importen'); continue; }
    const nokkel = h.uid ? (h.forekomst ? `${h.uid}#${h.forekomst}` : h.uid) : null; // flyttet forekomst = egen avtale
    if (nokkel && (sett.has(nokkel) || finnesUid.has(nokkel))) { hopp('allerede importert (samme UID)'); continue; }
    if (nokkel) sett.add(nokkel);
    const varsler = [...(h.varsler ?? [])];
    if (h.forekomst) varsler.push('flyttet forekomst av en gjentatt avtale');
    let start = h.start;
    let slutt = h.slutt && h.slutt > start ? h.slutt : null;
    if (h.heldag && h.dag) {
      varsler.push('heldagsavtale – lagt inn 08:00–16:00');
      const [a, m, d] = h.dag; // regnes i lokal tid, så sommertidsskiftet ikke flytter klokkeslettet
      start = lokalTilUtc(a, m, d, 8, 0, 0, 'Europe/Oslo');
      slutt = lokalTilUtc(a, m, d, 16, 0, 0, 'Europe/Oslo');
      if (h.sluttDag && Date.UTC(h.sluttDag[0], h.sluttDag[1] - 1, h.sluttDag[2]) - Date.UTC(a, m - 1, d) > 864e5) varsler.push('varer flere dager i kalenderen – bare første dag er tatt med');
    }
    if (!slutt) { varsler.push('mangler sluttid – satt til 1 time'); slutt = new Date(start.getTime() + 3600000); }
    if (slutt - start > 24 * 3600000) { hopp('varer mer enn ett døgn'); continue; }
    if (h.gjentas) varsler.push('gjentas i kalenderen – bare første gang er tatt med');
    const kunde = finnKundeFor(h, kunder);
    if (!kunde) { plan.utenKunde.push({ uid: h.uid, tittel: navn, sted: h.sted ?? '', start: h.start }); continue; }
    const ansatt = h.deltakere.map((e) => ansatte.find((a) => a.epost?.toLowerCase() === e)).find(Boolean);
    const montorId = ansatt?.id ?? montor;
    if (!montorId) { hopp('ingen ansatt å sette avtalen på (bruk --montor)'); continue; }
    const type = finnType(h, typer, standardType);
    if (!type) { hopp('firmaet har ingen avtaletyper'); continue; }
    // Merket legges til etter kortingen, så det alltid er med (ellers importeres avtalen på nytt neste gang)
    const merke = nokkel ? `\n[import ${nokkel}]` : '';
    const notat = ([h.tittel, h.beskrivelse].filter(Boolean).join('\n').slice(0, 2000 - merke.length) + merke).trim();
    plan.nye.push({ uid: nokkel, kunde: kunde.navn, varsler, felt: { kunde_id: kunde.id, montor_id: montorId, type, start: start.toISOString(), slutt: slutt.toISOString(), notat } });
  }
  return plan;
}
