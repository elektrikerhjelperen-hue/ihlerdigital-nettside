// Henvendelse fra publikum (jobb 1657): tekstene og sjekkene som skjemaet (h.html) og kontorets liste deler. Rene funksjoner,
// prøvd i test/henvendelse.test.mjs. Firmaets egne tekster kommer fra firma.json («henvendelse», FIRMA.henvendelse).

export const HVA = Object.freeze(['befaring', 'tilbud', 'jobb', 'annet']);
/** Kjernens tekster. Firmaet kan bytte hver av dem i firma.json (henvendelse.valg, takk, ingress, annet_svar). */
export const STANDARD = Object.freeze({
  valg: Object.freeze({ befaring: 'Befaring', tilbud: 'Tilbud jeg har fått', jobb: 'Jobb som er avtalt', annet: 'Annet' }),
  ingress: 'Vi er ofte ute på jobb og rekker ikke alltid telefonen. Skriv kort hva det gjelder, så tar vi kontakt.',
  takk: 'Takk. Vi har fått meldingen og tar kontakt så snart vi kan.',
  annet_svar: null,
  personvern_url: null,
});
/** Kort navn i kontorets liste (samme ord som serveren skriver i kundens notat). */
export const HVA_KORT = Object.freeze({ befaring: 'Befaring', tilbud: 'Tilbud de har fått', jobb: 'Avtalt jobb', annet: 'Annet' });

/** Firmaets oppsett flettet med kjernens tekster. */
export function oppsett(f = null) {
  const o = f ?? {};
  return {
    valg: Object.fromEntries(HVA.map((k) => [k, (typeof o.valg?.[k] === 'string' && o.valg[k].trim()) || STANDARD.valg[k]])),
    ingress: o.ingress ?? STANDARD.ingress,
    takk: o.takk ?? STANDARD.takk,
    annet_svar: o.annet_svar ?? STANDARD.annet_svar,
    personvern_url: o.personvern_url ?? STANDARD.personvern_url,
  };
}

/**
 * Telefonnummeret på samme form som serveren lagrer det: norske som 8 sifre (uten +47/0047), utenlandske som +<sifre>.
 * Ugyldig = null.
 */
export function normTelefon(s) {
  const t = String(s ?? '').replace(/[^0-9+]/g, '');
  if (/^\+47\d{8}$/.test(t)) return t.slice(3);
  if (/^0047\d{8}$/.test(t)) return t.slice(4);
  if (/^47\d{8}$/.test(t)) return t.slice(2);
  if (/^\d{8}$/.test(t)) return t;
  if (/^\+\d{8,15}$/.test(t)) return t;
  if (/^00\d{8,15}$/.test(t)) return `+${t.slice(2)}`;
  return null;
}

/** Visning: «912 34 567» for norske nummer, ellers som lagret. */
export function visTelefon(t) {
  const s = String(t ?? '');
  return /^\d{8}$/.test(s) ? `${s.slice(0, 3)} ${s.slice(3, 5)} ${s.slice(5)}` : s;
}

/** Sjekker skjemaet før det sendes. Gir { felt: melding } (tomt = i orden). Samme grenser som serveren. */
export function sjekk({ hva, navn, telefon, tekst } = {}) {
  const feil = {};
  if (!HVA.includes(hva)) feil.hva = 'Velg hva det gjelder.';
  const n = String(navn ?? '').trim();
  if (!n) feil.navn = 'Skriv navnet ditt.';
  else if (n.length > 100) feil.navn = 'Navnet er for langt.';
  if (!normTelefon(telefon)) feil.telefon = 'Skriv et telefonnummer vi kan ringe (8 siffer).';
  if (String(tekst ?? '').trim().length > 1000) feil.tekst = 'Teksten er for lang (høyst 1000 tegn).';
  return feil;
}

/** Teksten etter at skjemaet er sendt: takken, og for «annet» firmaets eget svar (når firmaet har ett). */
export function takkTekster(hva, o) {
  return [o.takk, hva === 'annet' && o.annet_svar ? o.annet_svar : null].filter(Boolean);
}

/** Når den ble sendt, kort: «i dag 14:05», «i går 09:10», ellers «3.12. 14:05». */
export function naarTekst(iso, naa = new Date()) {
  const d = new Date(iso);
  const kl = d.toLocaleTimeString('nb-NO', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Oslo' });
  const dag = (x) => x.toLocaleDateString('sv-SE', { timeZone: 'Europe/Oslo' });
  const igaar = new Date(naa.getTime() - 86400000);
  if (dag(d) === dag(naa)) return `i dag ${kl}`;
  if (dag(d) === dag(igaar)) return `i går ${kl}`;
  const [, m, dd] = dag(d).split('-');
  return `${Number(dd)}.${Number(m)}. ${kl}`;
}

/** Lenka til skjemaet for koden, på samme adresse som appen (h.html ligger ved siden av index.html). */
export function lenke(kode, base) {
  return new URL(`h.html#${kode}`, base).href;
}
