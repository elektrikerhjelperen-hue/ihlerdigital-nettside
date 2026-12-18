// Tale-retting (jobb 1485): rene funksjoner for adresseoppslag og kjente kunder. Ingen nett og ingen DOM her
// (nettdelen er adresseoppslag.js). Testes i test/adresse.test.mjs. Samme regler skal brukes i appen (se rapporten for jobb 1485,
// tale-adresse-2026-12-10.md): ingenting byttes av seg selv, brukeren bekrefter alltid.
import { avstand, navnLikhet } from './tilbudlogikk.js';

/** «Kvednavegen 12B» → { gate: 'Kvednavegen', nummer: 12, bokstav: 'B' }. Uten husnummer: nummer null. Tomt → null. */
export function delAdresse(adresse) {
  const s = String(adresse ?? '').replace(/\s+/g, ' ').trim();
  if (!s) return null;
  const m = /^(.*?\p{L}[\p{L}.\s-]*?)\s+(\d{1,4})\s?([a-zA-Z])?$/u.exec(s);
  if (!m) return { gate: s, nummer: null, bokstav: '' };
  return { gate: m[1].trim(), nummer: Number(m[2]), bokstav: (m[3] ?? '').toUpperCase() };
}

/** Stedsnavn slik Kartverket gir dem («ÅL», «NEDRE EGGEDAL», «Nord-Skurdalen») → «Ål», «Nedre Eggedal». */
export const pentSted = (s) => String(s ?? '').toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase());

// Endelsene i gatenavn som talegjenkjenningen bytter om hverandre («Rudningsvegen» blir «Rudningsveien»).
const ENDELSE = [[/(?:veien|vegen|veg|vei)$/u, 'vei'], [/(?:gata|gaten|gate)$/u, 'gate'], [/(?:bakken|bakkjin|bakkan)$/u, 'bakke'],
  [/(?:stien|stigen)$/u, 'sti'], [/(?:lia|lie|lii)$/u, 'li']];

/** Gatenavn uten store bokstaver, mellomrom og bindestrek, med lik endelse for vei/veg/veien/vegen osv. */
export function gateNokkel(gate) {
  let s = String(gate ?? '').toLowerCase().replace(/aa/g, 'å').replace(/[^\p{L}]/gu, '');
  for (const [re, ny] of ENDELSE) if (re.test(s)) { s = s.replace(re, ny); break; }
  return s;
}

/**
 * Lydnøkkel: det som høres likt, skrives likt (norsk). Stemte og ustemte lyder (g/k, d/t, b/p) og vokaler som ligger nær
 * hverandre (y/i, u/o/å/ø, æ/e) regnes like, «kv»/«hv»/«gj»/«hj» forenkles og doble bokstaver telles én gang.
 * «Kvislavegen» og «Gislevegen» får begge «kislavei»-lignende nøkler.
 */
export function lydNokkel(s) {
  return gateNokkel(s)
    .replace(/sch/g, 'sj').replace(/th/g, 't').replace(/ck/g, 'k').replace(/ph/g, 'f').replace(/ch/g, 'k')
    .replace(/c/g, 'k').replace(/q/g, 'k').replace(/w/g, 'v').replace(/z/g, 's').replace(/x/g, 'ks')
    .replace(/^hv/, 'v').replace(/^hj/, 'j').replace(/^gj/, 'j').replace(/kv/g, 'k').replace(/dt$/, 't')
    .replace(/g/g, 'k').replace(/d/g, 't').replace(/b/g, 'p')
    .replace(/[yi]/g, 'i').replace(/[uoåø]/g, 'o').replace(/[æe]/g, 'e')
    .replace(/(\p{L})\1+/gu, '$1');
}

const likhet = (x, y) => (!x || !y ? 0 : 1 - avstand(x, y) / Math.max(x.length, y.length));

// Stamme og endelse: «Kvislavegen» → ['kvisla', 'vei']. Uten kjent endelse: ['…', ''].
function stamme(gate) {
  const s = String(gate ?? '').toLowerCase().replace(/aa/g, 'å').replace(/[^\p{L}]/gu, '');
  for (const [re, ny] of ENDELSE) { const m = re.exec(s); if (m) return [s.slice(0, m.index), ny]; }
  return [s, ''];
}

/**
 * Hvor like to gatenavn er (0–1): det beste av stavemåten og lyden. Har begge samme slags endelse (vei/veg/veien/vegen …),
 * sammenlignes bare det foran (så «Husvegen» og «Åsvegen» ikke blir like bare fordi begge slutter på «vegen»).
 */
export function gateLikhet(a, b) {
  const [sa, ea] = stamme(a); const [sb, eb] = stamme(b);
  if (ea && ea === eb) {
    if (sa.length < 3 || sb.length < 3) return sa === sb && sa ? 1 : 0;
    const l = Math.max(likhet(sa, sb), likhet(lydNokkel(sa), lydNokkel(sb)) - 0.03);
    return 0.1 + 0.9 * l;
  }
  return Math.max(likhet(gateNokkel(a), gateNokkel(b)), likhet(lydNokkel(a), lydNokkel(b)) - 0.03) - (ea || eb ? 0.1 : 0);
}

/** Har gatenavnet noe foran endelsen («vegen» alene, «Erveien» med to bokstaver er for lite å slå opp)? */
export const gateNokSagt = (gate) => stamme(gate)[0].length >= 3;

const SMAORD = new Set('i på til og bor bur jeg vi han hun er det den som med fra for har skal ved nr nummer adresse adressen'.split(' '));

/**
 * Gatenavnet kan være delt i flere ord av talegjenkjenningen («hvis la veien» for «Kvislavegen»): tolkingen tar bare ordet
 * rett foran. Gir gatenavnet med ett og to småord foran fra teksten (bare ord med liten forbokstav, ikke navn eller tall).
 */
export function gateVarianter(tekst, gate) {
  const ut = [gate];
  const [st, end] = stamme(gate);
  if (!tekst || !st) return ut;
  const ord = String(tekst).split(/[\s,.]+/).filter(Boolean);
  const i = ord.findIndex((o) => o.toLowerCase().replace(/[^\p{L}]/gu, '').startsWith(st));
  for (let n = 1; n <= 2 && i - n >= 0; n++) {
    const foran = ord.slice(i - n, i);
    if (!foran.every((o) => /^\p{Ll}+$/u.test(o) && !SMAORD.has(o))) break; // «bor i Kvislavegen»: «bor» og «i» er ikke gatenavn
    const ny = `${foran.join('')}${gate.toLowerCase()}`;
    ut.push(ny.charAt(0).toUpperCase() + ny.slice(1));
  }
  return ut;
}

/** Hvor like to stedsnavn er (0–1). «Hole» og «Hol» gir 0,75; «Ål» og «Ål» 1. */
export const stedLikhet = (a, b) => likhet(String(a ?? '').toLowerCase().replace(/aa/g, 'å').replace(/[^\p{L}]/gu, ''),
  String(b ?? '').toLowerCase().replace(/aa/g, 'å').replace(/[^\p{L}]/gu, ''));

/**
 * Rangerer ekte gatenavn mot det som ble hørt. kandidater = [{ adressenavn, postnummer, poststed, kommunenummer }]
 * (ett per gate og postnummer). hint = { postnr, poststed, omrade: [postnr …] } (firmaets område først).
 * Gir [{ ...kandidat, l, poeng }] med best først.
 */
export function rangerGater(gate, kandidater = [], hint = {}) {
  const omrade = new Set((hint.omrade ?? []).map(String));
  return kandidater.map((k) => {
    const l = gateLikhet(gate, k.adressenavn);
    let poeng = l;
    if (hint.postnr && k.postnummer === hint.postnr) poeng += 0.06;
    if (hint.poststed && stedLikhet(hint.poststed, k.poststed) >= 0.75) poeng += 0.04;
    if (omrade.has(String(k.postnummer))) poeng += 0.02;
    return { ...k, l, poeng };
  }).sort((x, y) => y.poeng - x.poeng || x.adressenavn.localeCompare(y.adressenavn, 'nb'));
}

/** Grensen for et forslag: gatenavnet må ligne minst så mye (lyd eller stavemåte). */
export const GATE_GRENSE = 0.6;

/**
 * Det beste forslaget blant rangerte gater, eller null. To nesten like gode (forskjell under 0,04) uten at den ene har
 * husnummeret → ingen gjetning. harNummer(k) sier om husnummeret finnes i den gata (true/false/undefined = vet ikke).
 */
export function velgGate(rangert, harNummer = () => undefined) {
  const gode = rangert.filter((k) => k.l >= GATE_GRENSE);
  if (!gode.length) return null;
  const topp = gode.filter((k) => gode[0].poeng - k.poeng < 0.04);
  const medNr = topp.filter((k) => harNummer(k) === true);
  if (medNr.length === 1) return medNr[0];
  if (topp.length === 1) return topp[0];
  // Flere like gode (og flere har husnummeret, eller ingen): ingen gjetning
  return null;
}

/** Adressen som ett felt-sett: { adresse, postnr, poststed } (det som er sagt eller foreslått). */
export function adresseFelt(gate, nummer, bokstav, postnr, poststed) {
  return { adresse: `${gate}${nummer != null ? ` ${nummer}${bokstav ?? ''}` : ''}`, postnr: postnr ?? '', poststed: poststed ?? '' };
}

/** Teksten i forslaget: «Kvednavegen 12, 3570 Ål». */
export const adresseTekst = (f) => [f.adresse, [f.postnr, f.poststed].filter(Boolean).join(' ')].filter(Boolean).join(', ');

const likFelt = (a, b) => String(a ?? '').trim().toLowerCase() === String(b ?? '').trim().toLowerCase();
/** Er forslaget det samme som det som ble sagt (da vises ingenting)? Et felt som mangler og kan fylles inn, er ikke likt. */
export const sammeAdresse = (sagt, forslag) => ['adresse', 'postnr', 'poststed'].every((f) => likFelt(sagt[f], forslag[f]));
/** Endrer forslaget noe som faktisk ble sagt (ikke bare fyller inn det som manglet)? */
export const endrerSagt = (sagt, forslag) => ['adresse', 'postnr', 'poststed'].some((f) => String(sagt[f] ?? '').trim() && !likFelt(sagt[f], forslag[f]));

// ---------------------------------------------------------------- kjente kunder (navn som er hørt feil)

const sifre = (s) => String(s ?? '').replace(/\D/g, '').replace(/^47(?=\d{8}$)/, '');

/** Hvor like to navn er når man også tar med lyden (Rydningen/Rudningen, Torsrud/Thorsrud). 0–1. */
export function navnLyd(a, b) {
  const lyd = (s) => String(s ?? '').toLowerCase().split(/[\s-]+/).filter(Boolean).map((o) => lydNokkel(o)).join(' ');
  return Math.max(navnLikhet(a, b), likhet(lyd(a), lyd(b)) - 0.03);
}

/** Telefonnummer som ligner (samme 8 sifre, eller ett siffer feil/borte/ekstra). */
export function tlfLikhet(a, b) {
  const x = sifre(a); const y = sifre(b);
  if (x.length < 6 || y.length !== 8) return 0;
  if (x === y) return 1;
  return avstand(x, y) <= 1 ? 0.8 : 0;
}

/**
 * Kjente kunder som kan være den som ble sagt. tolket = { navn, adresse, postnr, poststed, telefon } fra tolkTale,
 * kunder = [{ id, navn, adresse, postnr, poststed, telefon }]. Gir [{ kunde, l, grunner: ['navn'|'adresse'|'telefon'] }],
 * best først (maks 3). Navnet alene må ligne minst 0,7; med samme adresse eller nesten samme telefon holder 0,55.
 * Velges aldri av seg selv: dette er forslag som brukeren trykker på (regelen fra jobb 1284).
 */
export function kundeHint(tolket = {}, kunder = [], { grense = 0.7, medStotte = 0.55 } = {}) {
  if (!tolket.navn) return [];
  const sagtAdr = delAdresse(tolket.adresse);
  const ut = [];
  for (const k of kunder) {
    // Navnet som er sagt, er en del av kundens navn («Rustand» → «Asbjørn Rustand»): like godt som nesten likt navn
    const sagteOrd = String(tolket.navn).toLowerCase().split(/[\s-]+/).filter(Boolean);
    const kOrd = String(k.navn ?? '').toLowerCase().split(/[\s-]+/).filter(Boolean);
    const delvis = sagteOrd.length < kOrd.length && sagteOrd.every((o) => kOrd.some((x) => x === o || (o.length >= 4 && navnLyd(o, x) >= 0.8)));
    const ln = Math.max(navnLyd(tolket.navn, k.navn), delvis ? 0.75 : 0);
    if (ln < medStotte) continue;
    const grunner = [];
    const kAdr = delAdresse(k.adresse);
    const adrLik = sagtAdr && kAdr && sagtAdr.nummer != null && sagtAdr.nummer === kAdr.nummer && gateLikhet(sagtAdr.gate, kAdr.gate) >= 0.75;
    const tl = tolket.telefon ? tlfLikhet(tolket.telefon, k.telefon) : 0;
    if (adrLik) grunner.push('adresse');
    if (tl > 0) grunner.push('telefon');
    if (ln < grense && !grunner.length) continue;
    ut.push({ kunde: k, l: ln + (adrLik ? 0.15 : 0) + (tl ? 0.1 * tl : 0), grunner: ['navn', ...grunner] });
  }
  return ut.sort((a, b) => b.l - a.l).slice(0, 3);
}

/** Kort forklaring til brukeren: «Nesten likt navn og samme adresse». */
export function hintTekst(grunner = []) {
  if (grunner.includes('samme_telefon')) return 'Samme telefonnummer, men et annet navn'; // jobb 1847
  const g = grunner.filter((x) => x !== 'navn');
  const deler = ['Nesten likt navn', ...g.map((x) => ({ adresse: 'samme adresse', telefon: 'nesten samme telefon' }[x]))];
  return deler.length === 1 ? deler[0] : `${deler.slice(0, -1).join(', ')} og ${deler.at(-1)}`;
}

/** Kunder som allerede finnes med samme navn og samme adresse (store/små bokstaver og mellomrom teller ikke). Uten adresse: ingen treff. */
export function dobbeltKunder(ny, kunder = []) {
  const n = (s) => String(s ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
  if (!n(ny.navn) || !n(ny.adresse)) return [];
  return kunder.filter((k) => !k.slettet_tid && n(k.navn) === n(ny.navn) && n(k.adresse) === n(ny.adresse) && n(k.postnr) === n(ny.postnr));
}

// ---------------------------------------------------------------- poststed fra postnummer (jobb 1783)

/**
 * Fyller poststedet når fire siffer er skrevet i postnummeret (jobb 1783, Marcus' første dag). Et poststed brukeren har skrevet selv
 * overskrives aldri; et som er fylt ut her, byttes når postnummeret endres. Ukjent postnummer, av eller uten nett: ingenting skjer.
 */
export function fyllPoststed(postnrFelt, stedFelt, slaOpp) {
  let fra = null; // verdien vi satte (null = brukerens egen eller tom)
  let nr = 0;
  const egen = () => stedFelt.value.trim() !== '' && stedFelt.value !== fra;
  postnrFelt.addEventListener('input', async () => {
    const pn = postnrFelt.value.trim();
    const mitt = ++nr;
    if (!/^\d{4}$/.test(pn)) {
      // Postnummeret er slettet eller halvt: et poststed vi fylte ut, hører ikke lenger til det (brukerens eget står)
      if (fra !== null && stedFelt.value === fra) { stedFelt.value = ''; fra = null; stedFelt.dispatchEvent(new Event('input', { bubbles: true })); }
      return;
    }
    if (egen()) return;
    const sted = await slaOpp(pn).catch(() => null);
    if (mitt !== nr || !sted || postnrFelt.value.trim() !== pn || egen()) return;
    stedFelt.value = sted; fra = sted;
    stedFelt.dispatchEvent(new Event('input', { bubbles: true })); // som om det var skrevet: ulagret-merket og forslagene følger med
  });
}
