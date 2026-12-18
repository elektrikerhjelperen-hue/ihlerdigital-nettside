// Sjekk etter tale (jobb 1690): ren logikk, ingen DOM og ingen nett. Tolkingen (tolkTaleDetalj) gir et forslag; her avgjøres
// hvilke felt som er trygge og hvilke som må sjekkes («gule»). Regelen er enkel: et felt er bare «ok» når det er sjekket mot noe
// vi vet fra før (en kjent kunde, et kjent postnummer med sted, en bekreftet adresse) eller når det ikke kan være hørt feil
// (en vare funnet på nøyaktig stikkord, uten ord til overs). Alt annet er «usikker» eller «mangler» og merkes gult.
// Samme regler skal brukes i appen (Swift FirmaLogikk). Testes i test/talesjekk.test.mjs og måles med test/tale/maal-trygg.mjs.
import { tolkTaleDetalj, kundeForslag, lignerVare } from './tilbudlogikk.js';

export const FELT = Object.freeze(['navn', 'adresse', 'postnr', 'poststed', 'telefon', 'epost']);
export const FELT_NAVN = Object.freeze({ navn: 'Kunde', adresse: 'Adresse', postnr: 'Postnummer', poststed: 'Sted', telefon: 'Telefon', epost: 'E-post', kontakt: 'Kontaktperson' });
/** Teksten kontaktpersonen får i kundens notat (jobb 1775: ikke noe eget felt på serveren). */
export const kontaktNotat = (navn) => (String(navn ?? '').trim() ? `Kontaktperson: ${String(navn).trim()}` : '');
/** Kundefeltene slik de lagres: kontaktpersonen (fra talen eller skjemaet) blir kundens notat, aldri et eget felt (jobb 1775). */
export function kundeMedKontakt(felt) {
  const { kontakt, ...resten } = felt ?? {};
  const notat = kontaktNotat(kontakt);
  return notat ? { ...resten, notat: resten.notat ? `${notat}\n${resten.notat}` : notat } : resten;
}

// Ord som kan stå i en setning uten å være en vare, et navn eller en adresse. Alt annet som blir til overs, kan være en vare
// talegjenkjenningen ikke fikk med seg, og gjør varelinja gul.
export const FYLL = new Set(('og med til en et ei ett eh ehm øh hm hmm ja nei ok okei vent så da men altså han hun det den er var har vi skal vil bor bur hos i på '
  + 'ved om av under over etter før mot uten blant hjemme der her dette denne disse dem oss deg meg seg sin sitt sine hans hennes deres våre vår mine min '
  + 'når hvor hvis fordi at eller bare kanskje noe noen alle både enten verken kan må bør ville skulle kunne får få ta tar gjør gjøre lager sender ringe '
  + 'oppi nedi borti fra for tilbud tilbudet tilbudt nytt ny nye mitt kunde kunden navn navnet heter hva igjen henvendelse ringer ringte som fikk '
  + 'telefon telefonen telefonnummer nummer nummeret tlf mobil mobilen e-post epost mail adresse adressen pluss ekstra lag lage sende send '
  + 'han vil ha ønsker trenger også samt pakke pakken pris prisen kr kroner firma firmaet kontaktperson kontakt person').split(' '));

const lik = (s) => String(s ?? '').toLowerCase().replace(/\s+/g, ' ').trim(); // «helt likt navn», som finnKunde (billogikk.js)
const norm = (s) => String(s ?? '').toLowerCase().replace(/aa/g, 'å').replace(/[^\p{L}\d]/gu, '');
const sifre = (s) => String(s ?? '').replace(/\D/g, '').replace(/^47(?=\d{8}$)/, '');

/**
 * Sjekker det tolkingen fant.
 * { tekst, varer, kunder = [{ navn, adresse, postnr, poststed, telefon, epost }], kunde = null (kjent kunde brukeren har valgt),
 *   steder = [{ postnr, poststed }] (kjente par, i tillegg til kundenes), adresseBekreftet = false (Kartverket fant adressen) }
 * Gir { tekst, kunde, linjer, felt: { navn: { verdi, status, grunn } … }, pakke, tillegg: [{ vare_id, navn, antall, hort, status, grunn }],
 *       uhort: [ord], gule: [feltnavn …] }. status: 'ok' | 'usikker' | 'mangler'.
 */
export function sjekkTale({ tekst, varer = [], kunder = [], kunde = null, steder = [], adresseBekreftet = false, forslag = null }) {
  // forslag = { kunde, linjer } fra AI-tolking (valget er av som standard): ingenting kan sjekkes mot teksten, så alle varer regnes som gjettet (gule).
  const r = forslag ? { kunde: forslag.kunde, linjer: forslag.linjer, rest: '', gjettet: forslag.linjer.map((l) => l.vare_id) } : tolkTaleDetalj(tekst, varer);
  const k = r.kunde;
  const felt = {};
  const sett = (f, verdi, status, grunn = '') => { felt[f] = { verdi: verdi ?? '', status, grunn }; };
  const alleSteder = [...steder, ...kunder.map((c) => ({ postnr: c.postnr, poststed: c.poststed }))].filter((s) => s.postnr && s.poststed);
  const kjentSted = (pn, ps) => alleSteder.some((s) => String(s.postnr) === String(pn) && norm(s.poststed) === norm(ps));

  for (const f of FELT) {
    const v = kunde ? (kunde[f] ?? '') : (k[f] ?? '');
    if (kunde) { sett(f, v, 'ok', 'kunde fra før'); continue; } // en kjent kunde er valgt: opplysningene er de som ligger fra før
    if (!v) { sett(f, '', 'mangler', f === 'epost' ? 'ikke sagt' : 'ikke hørt'); continue; }
    if (f === 'navn') {
      const helt = kunder.find((c) => lik(c.navn) === lik(v));
      const nesten = helt ? null : kundeForslag(v, kunder)[0];
      sett(f, v, helt ? 'ok' : 'usikker', helt ? 'kunde fra før' : nesten ? `ligner kunden ${nesten.navn}` : 'ny kunde: stavemåten er ikke sjekket');
    } else if (f === 'adresse') sett(f, v, adresseBekreftet ? 'ok' : 'usikker', adresseBekreftet ? 'funnet i adresseregisteret' : 'gatenavnet kan være hørt feil');
    else if (f === 'postnr') {
      if (!/^\d{4}$/.test(v)) sett(f, v, 'usikker', 'postnummer er fire siffer');
      else sett(f, v, kjentSted(v, k.poststed) ? 'ok' : 'usikker', kjentSted(v, k.poststed) ? 'kjent sted' : 'postnummeret er ikke sjekket');
    } else if (f === 'poststed') sett(f, v, kjentSted(k.postnr, v) ? 'ok' : 'usikker', kjentSted(k.postnr, v) ? 'kjent sted' : 'stedet er ikke sjekket');
    else if (f === 'telefon') {
      const n = sifre(v).length;
      sett(f, v, 'usikker', n === 8 ? 'les sifrene' : `fikk ${n} sifre, et norsk nummer har 8`);
    } else if (f === 'epost') sett(f, v, 'usikker', 'navnet foran @ kan være hørt feil');
  }

  // Kontaktperson (jobb 1775): bare for en ny kunde; legges i kundens notat. Hørt navn kan være feil, så det er gult som kundenavnet.
  if (!kunde && k.kontakt) sett('kontakt', k.kontakt, 'usikker', 'legges i kundens notat');

  // Varer. Pakke: nøyaktig én. Tillegg: så mange som ble hørt.
  const vare = (id) => varer.find((x) => x.id === id);
  const uhort = [];
  const navnOrd = new Set(String(k.navn ?? '').toLowerCase().split(/[\s-]+/).filter(Boolean));
  for (const o of r.rest.replace(/¦+/g, ' ').toLowerCase().split(/[^\p{L}\d@.+-]+/u).map((x) => x.replace(/^[.+-]+|[.+-]+$/g, '')).filter(Boolean)) {
    if (FYLL.has(o) || navnOrd.has(o) || (o.length < 2 && !/\d/.test(o))) continue; // et tall som ble til overs, er ikke brukt (jobb 1729)
    uhort.push(o);
  }
  // Et ord som passet omtrent på en vare som likevel ikke ble en linje (pakke fantes alt), er også noe som ble hørt feil.
  const tapt = r.gjettet.filter((id) => !r.linjer.some((l) => l.vare_id === id)).map((id) => vare(id)?.navn).filter(Boolean);
  if (tapt.length) uhort.push(...tapt.map((n) => `noe som ligner ${n}`));
  // Er telefon eller postnummer sikkert hørt feil (feil antall sifre), er hele teksten dårlig: sjekk varene også.
  const rotete = (felt.telefon.status === 'usikker' && sifre(felt.telefon.verdi).length !== 8) || (felt.postnr.verdi && !/^\d{4}$/.test(felt.postnr.verdi));
  if (rotete && !uhort.length) uhort.push('teksten er rotete');
  const hort = r.linjer.map((l) => ({ ...l, v: vare(l.vare_id) })).filter((l) => l.v);
  const pakke = hort.find((l) => l.v.slag === 'pakke') ?? null;
  const tillegg = hort.filter((l) => l.v.slag === 'tillegg').map((l) => {
    const gjettet = r.gjettet.includes(l.vare_id);
    return { vare_id: l.vare_id, navn: l.v.navn, antall: l.antall, hort: true, status: gjettet || uhort.length ? 'usikker' : 'ok',
      grunn: gjettet ? 'ordet passet bare omtrent' : uhort.length ? `ikke brukt: ${uhort.join(', ')}` : '' };
  });
  const pakkeStatus = !pakke ? { status: 'mangler', grunn: 'ingen pakke hørt' }
    : r.gjettet.includes(pakke.vare_id) ? { status: 'usikker', grunn: 'ordet passet bare omtrent' }
      : uhort.length ? { status: 'usikker', grunn: `ikke brukt: ${uhort.join(', ')}` } : { status: 'ok', grunn: '' };
  const pakkeFelt = { vare_id: pakke?.vare_id ?? null, navn: pakke?.v.navn ?? '', ...pakkeStatus, ...(pakke ? {} : pakkeHort(tekst, uhort, varer, tillegg)) };

  const gule = [...FELT.filter((f) => felt[f].status !== 'ok'), ...(felt.kontakt ? ['kontakt'] : []), ...(pakkeFelt.status !== 'ok' ? ['pakke'] : []),
    ...(tillegg.some((t) => t.status !== 'ok') ? ['tillegg'] : [])];
  return { tekst: String(tekst ?? ''), kunde: k, linjer: r.linjer, felt, pakke: pakkeFelt, tillegg, uhort, gule };
}

// Småord i varenavn som ikke sier noe om hvilken pakke et tillegg hører til.
const VANLIGE = new Set('ekstra etter per meter stk tillegg pakke og med av for til'.split(' '));
const vareOrd = (v) => [v.navn, ...String(v.stikkord ?? '').split(',')].flatMap((s) => s.trim().toLowerCase().replace(/\s*\(.*\)$/, '').split(/\s+/))
  .filter((w) => w.length >= 3);

/**
 * Ingen pakke hørt, men et ord som ligner starten på en pakke («Varrme» for «Varmepumpe»/«Varmekabel», jobb 1775):
 * { hort: ordet slik det ble hørt, forslag: [vare_id] (pakkene ordet kan være), grunn }. Ingen pakke velges: forslagene vises
 * stiplet, og brukeren velger. Er et tillegg hørt som deler et ord med bare noen av pakkene (ekstra sugepunkt → pakken med stikkordet
 * sugepunkt), står bare de.
 */
function pakkeHort(tekst, uhort, varer, tillegg) {
  const pakker = varer.filter((v) => v.slag === 'pakke');
  for (const o of uhort) {
    const treff = pakker.filter((p) => lignerVare(o, vareOrd(p).map((k) => ({ k }))));
    if (!treff.length) continue;
    const tOrd = new Set(tillegg.flatMap((t) => vareOrd(varer.find((v) => v.id === t.vare_id) ?? { navn: '' })).filter((w) => !VANLIGE.has(w)));
    const smal = treff.filter((p) => vareOrd(p).some((w) => tOrd.has(w)));
    const forslag = (smal.length ? smal : treff).map((p) => p.id);
    const hort = new RegExp(`(?<![\\p{L}])${o.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}])`, 'iu').exec(String(tekst ?? ''))?.[0] ?? o;
    const en = forslag.length === 1 ? pakker.find((p) => p.id === forslag[0]).navn : null;
    return { hort, forslag, grunn: en ? `hørte «${hort}» – er det ${en}?` : `hørte «${hort}» – velg pakke` };
  }
  return { forslag: [] };
}

/** Alle tilleggene i prislisten som av/på-knapper: det som ble hørt er på og merket «hørt». valgt = Map(vare_id → antall). */
export function tilleggKnapper(varer, valgt, hort = []) {
  return varer.filter((v) => v.slag === 'tillegg').map((v) => ({ vare_id: v.id, navn: v.navn, pris_ore: v.pris_ore, antall: valgt.get(v.id) ?? 0, pa: (valgt.get(v.id) ?? 0) > 0, hort: hort.includes(v.id) }));
}

/** Setter antall (0 = av, 1–999) for ett tillegg. Gir nytt Map; rører ikke det gamle. */
export function settAntall(valgt, vare_id, antall) {
  const ny = new Map(valgt);
  const n = Math.max(0, Math.min(999, Math.trunc(Number(antall) || 0)));
  if (n === 0) ny.delete(vare_id); else ny.set(vare_id, n);
  return ny;
}

/** Linjene som sendes: pakken (antall 1) og de tilleggene som er på. */
export const linjerFraValg = (pakkeId, valgt) => [...(pakkeId ? [{ vare_id: pakkeId, antall: 1 }] : []), ...[...valgt].map(([vare_id, antall]) => ({ vare_id, antall }))];

/**
 * Kan tilbudet gå videre? Kunde (navn) og en pakke må være der, og hvert gule felt som har en verdi må være sett: rettet, eller bekreftet
 * med ett trykk. Felt som mangler (ikke sagt) hindrer ikke noe, bortsett fra navn og pakke.
 * valg = { ov: { felt: rettet verdi }, pakkeId } – det brukeren har rettet på skjermen.
 */
export function kanGaVidere(sjekk, bekreftet = new Set(), { ov = {}, pakkeId = sjekk.pakke.vare_id } = {}) {
  return igjenASjekke(sjekk, bekreftet, { ov, pakkeId }).length === 0 && !!(ov.navn ?? sjekk.felt.navn.verdi) && !!pakkeId;
}

/** Gule felt som ikke er sett ennå (nøkler: felt, 'pakke', 'tillegg'). */
export function igjenASjekke(sjekk, bekreftet = new Set(), { ov = {}, pakkeId = sjekk.pakke.vare_id } = {}) {
  return sjekk.gule.filter((f) => {
    if (bekreftet.has(f)) return false;
    if (f === 'pakke') return !!pakkeId; // ingen pakke: stoppes av kanGaVidere (må velges)
    if (f === 'tillegg') return true;
    return !!(ov[f] ?? sjekk.felt[f].verdi); // mangler og ikke fylt inn: ikke noe å bekrefte
  });
}
