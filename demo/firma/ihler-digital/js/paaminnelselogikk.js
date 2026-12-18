// Påminnelser og oppfølging (jobb 1688, modul 28): rene funksjoner som listene og dialogen deler. Prøvd i test/paaminnelser.test.mjs.
// Datoer er «ÅÅÅÅ-MM-DD» (som serveren gir dem); «i dag» er datoen serveren sier (Europe/Oslo), ikke telefonens.

export const GJENTAKELSE = Object.freeze({ engang: 'Én gang', aarlig: 'Hvert år' });

const dagNr = (iso) => { const [y, m, d] = String(iso).split('-').map(Number); return Math.round(Date.UTC(y, m - 1, d) / 864e5); };
/** Datoen n dager etter iso («ÅÅÅÅ-MM-DD»). */
export function plussDager(iso, n) { return new Date((dagNr(iso) + n) * 864e5).toISOString().slice(0, 10); }
/** Datoen n måneder etter iso; slutter måneden før, kuttes til siste dag (31. jan + 1 mnd = 28./29. feb). */
export function plussMaaneder(iso, n) {
  const [y, m, d] = iso.split('-').map(Number);
  const t = (m - 1) + n;
  const aar = y + Math.floor(t / 12); const mnd = ((t % 12) + 12) % 12;
  const maks = new Date(Date.UTC(aar, mnd + 1, 0)).getUTCDate();
  return `${String(aar).padStart(4, '0')}-${String(mnd + 1).padStart(2, '0')}-${String(Math.min(d, maks)).padStart(2, '0')}`;
}
/** Hvor mange dager til forfall (negativt = forfalt). */
export const dagerTil = (forfall, idag) => dagNr(forfall) - dagNr(idag);
export const erForfalt = (p, idag) => !p.utfort_tid && dagerTil(p.forfall, idag) < 0;

/** Kort tekst: «I dag», «I morgen», «3 dager over tiden», «Om 5 dager», ellers datoen (dd.mm.åååå). */
export function forfallTekst(forfall, idag) {
  const n = dagerTil(forfall, idag);
  if (n === 0) return 'I dag';
  if (n === 1) return 'I morgen';
  if (n === -1) return '1 dag over tiden';
  if (n < 0) return `${-n} dager over tiden`;
  if (n <= 14) return `Om ${n} dager`;
  const [y, m, d] = forfall.split('-');
  return `${d}.${m}.${y}`;
}

/** Valgene for «Utsett»: i morgen, om en uke, om en måned, om tre måneder. (Egen dato velges i dialogen.) */
export function utsettValg(idag) {
  return [
    { id: 'imorgen', navn: 'I morgen', dato: plussDager(idag, 1) },
    { id: 'uke', navn: 'Om en uke', dato: plussDager(idag, 7) },
    { id: 'maaned', navn: 'Om en måned', dato: plussMaaneder(idag, 1) },
    { id: 'tre', navn: 'Om tre måneder', dato: plussMaaneder(idag, 3) },
  ];
}
/** Forslag til forfall når noen skriver «om 3 måneder»: [{ navn, dato }]. */
export const omMaaneder = (idag, n) => plussMaaneder(idag, n);

/** Deler lista i forfalt / i dag / kommende (7 dager) / senere. Rekkefølgen i lista beholdes. */
export function grupper(liste, idag) {
  const ut = { forfalt: [], idag: [], snart: [], senere: [] };
  for (const p of liste) {
    const n = dagerTil(p.forfall, idag);
    (n < 0 ? ut.forfalt : n === 0 ? ut.idag : n <= 7 ? ut.snart : ut.senere).push(p);
  }
  return ut;
}

/** Datoen er gyldig og på formen ÅÅÅÅ-MM-DD? */
export function gyldigDato(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(s ?? ''))) return false;
  const [y, m, d] = s.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}

/** Sjekk av skjemaet før det sendes. Gir null eller en tekst. */
export function skjemaFeil({ tekst, forfall }) {
  if (!String(tekst ?? '').trim()) return 'Skriv hva du vil bli minnet på.';
  if (String(tekst).trim().length > 300) return 'Teksten er for lang (høyst 300 tegn).';
  if (!gyldigDato(forfall)) return 'Velg en dato.';
  return null;
}

/** Bare det som er endret (for lagring med versjon). */
export function endredeFelt(gammel, ny) {
  if (!gammel) return { ...ny };
  const ut = {};
  for (const [k, v] of Object.entries(ny)) if ((gammel[k] ?? null) !== (v ?? null)) ut[k] = v;
  return ut;
}
