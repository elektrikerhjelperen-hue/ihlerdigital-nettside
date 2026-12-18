// Bil-modus: rene funksjoner (testes i test/bil.test.mjs). Ingen DOM her.
import { kr, isoIdag, datoNorsk, kundeForslag } from './tilbudlogikk.js';

/** Neste jobb i dag: første som ikke er ferdig og ikke er over. Ellers første som ikke er ferdig. */
export function nesteJobb(avtaler, na = new Date()) {
  const igjen = avtaler.filter((a) => !a.ferdig_tid).sort((a, b) => a.start - b.start);
  return igjen.find((a) => a.slutt > na) ?? igjen[0] ?? null;
}

const sifre = (s) => String(s ?? '').replace(/\D/g, '').replace(/^47(?=\d{8}$)/, '');
const enkel = (s) => String(s ?? '').toLowerCase().replace(/\s+/g, ' ').trim();

/**
 * Hvilken kunde mener brukeren? tolket = { navn, telefon, adresse, … } fra tolkTale.
 * medTlf = treff på telefonnummer, medNavn = treff på navn (fra serveren, eller alle kunder når navnet ikke ga treff).
 * ligner(tolket, kunder) = kjente kunder som ligner ([{ kunde, grunner }], modulen «tale», jobb 1485); standard: nesten likt navn.
 * Gir { kunde } (sikker), { valg: [..], hint: [{ kunde, grunner }] } (flere mulige, maks 3) eller { ny: true }.
 * Bare helt likt telefonnummer eller helt likt navn velges av seg selv; alt annet er et spørsmål.
 */
/** Passer det som ble sagt med kundens navn? Uten navn: ja. Likt, alle ordene i det andre (begge veier), eller nesten likt. */
function navnPasser(tolket, k, ligner) {
  const n = enkel(tolket.navn);
  if (!n) return true;
  const kn = enkel(k.navn);
  if (kn === n) return true;
  const a = n.split(' '); const b = kn.split(' ');
  if (a.every((o) => b.includes(o)) || b.every((o) => a.includes(o))) return true;
  return ligner(tolket, [k]).length > 0;
}

export function finnKunde(tolket, medTlf = [], medNavn = [], ligner = (t, k) => kundeForslag(t.navn, k).map((kunde) => ({ kunde, grunner: ['navn'] }))) {
  const tlf = sifre(tolket.telefon);
  if (tlf.length === 8) {
    const t = medTlf.filter((k) => sifre(k.telefon) === tlf);
    // Samme nummer, men et helt annet navn (jobb 1847): aldri valgt av seg selv – «Mente du …?» med «Ny kunde» ved siden av.
    if (t.length === 1) return navnPasser(tolket, t[0], ligner) ? { kunde: t[0] } : { valg: t, hint: [{ kunde: t[0], grunner: ['samme_telefon'] }] };
    if (t.length > 1) return { valg: t.slice(0, 3) };
    // Nytt nummer = ny kunde, selv om noen andre heter det samme – med mindre navnet ligner OG adressen eller nummeret
    // (ett siffer feil) også gjør det: da spørres det (talegjenkjenningen hører ofte ett siffer feil).
    const sterke = medNavn.length ? ligner(tolket, medNavn).filter((h) => h.grunner.length > 1) : [];
    return sterke.length ? { valg: sterke.map((h) => h.kunde), hint: sterke } : { ny: true };
  }
  const n = enkel(tolket.navn);
  if (!n) return { ny: true };
  const like = medNavn.filter((k) => enkel(k.navn) === n);
  // Bare helt likt navn velges av seg selv. Delvis likt («Lie» → «Hanne Lie») spør alltid «Hvilken kunde?».
  if (like.length === 1) return { kunde: like[0] };
  if (like.length) return { valg: like.slice(0, 3) };
  const ordene = n.split(' ');
  const delvis = medNavn.filter((k) => { const kn = enkel(k.navn).split(' '); return ordene.every((o) => kn.includes(o)); });
  if (delvis.length) return { valg: delvis.slice(0, 3) };
  // Nesten likt navn (talegjenkjenningen staver ofte navn annerledes: «Karianne Ødegaard» → «Kari-Anne Ødegård»): alltid spørsmål.
  const hint = ligner(tolket, medNavn).slice(0, 3);
  return hint.length ? { valg: hint.map((h) => h.kunde), hint } : { ny: true };
}

/** SMS med lenken (ett trykk). iOS: sms:NR&body=, ellers sms:NR?body=. */
export function smsLenke(telefon, tekst, ios = false) {
  const nr = sifre(telefon);
  const til = nr.length === 8 ? `+47${nr}` : String(telefon ?? '').replace(/[^\d+]/g, '');
  return `sms:${til}${ios ? '&' : '?'}body=${encodeURIComponent(tekst)}`;
}

export const smsTekst = (firmaNavn, lenke) => `Hei! Her er tilbudet fra ${firmaNavn}: ${lenke}`;

/**
 * Sjekk av telefonnummeret før lenken sendes (jobb 1337). Stopper aldri: gir bare teksten som vises ved feltet og på
 * bekreftelsen. Norsk nummer = 8 sifre (+47/0047 foran går fint). sms = skal få SMS: mobilnummer starter på 4 eller 9.
 * Gir '' når nummeret ser riktig ut (eller er tomt).
 */
export function sjekkTelefon(telefon, { sms = false } = {}) {
  const ra = String(telefon ?? '').trim();
  if (!ra) return '';
  const nr = ra.replace(/^\s*(?:\+|00)47/, '').replace(/\D/g, '').replace(/^47(?=\d{8}$)/, '');
  if (nr.length !== 8) return `Sjekk nummeret – ${nr.length} sifre`;
  if (sms && !/^[49]/.test(nr)) return 'Sjekk nummeret – ikke et mobilnummer';
  return '';
}

export const epostEmne = (firmaNavn, nummer) => `Tilbud${nummer ? ` ${nummer}` : ''} fra ${firmaNavn}`;
export const epostTekst = (firmaNavn, lenke) => `Hei!\n\nHer er tilbudet fra ${firmaNavn}:\n${lenke}\n\nMed vennlig hilsen\n${firmaNavn}`;

/** mailto: med emne og tekst (ett trykk åpner e-postappen, ferdig utfylt). */
export function epostLenke(epost, emne, tekst) {
  return `mailto:${encodeURIComponent(String(epost ?? '').trim()).replace(/%40/g, '@')}?subject=${encodeURIComponent(emne)}&body=${encodeURIComponent(tekst)}`;
}

/** Henvendelsen legges øverst i kundens notat, med dato. */
export function henvendelseNotat(gammelt, tekst, idag = isoIdag()) {
  const ny = `Henvendelse ${datoNorsk(idag)}: ${String(tekst ?? '').replace(/\s+/g, ' ').trim()}`;
  const g = String(gammelt ?? '').trim();
  return (g ? `${ny}\n${g}` : ny); // for langt (> 4000) avvises i bil.js, aldri kuttet
}

/** Det som leses opp før sending. linjer = [{ navn, antall }]. */
export function tilbudOpplesning(kundeNavn, linjer, sumOre) {
  const deler = linjer.map((l) => (l.antall > 1 ? `${l.antall} ${l.navn}` : l.navn));
  return `Tilbud til ${kundeNavn}. ${deler.join(', ')}. Sum ${kr(sumOre).replace(/\s/g, ' ')}.`; // hardt mellomrom → vanlig (for opplesningen)
}
