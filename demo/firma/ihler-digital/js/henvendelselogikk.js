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
  felt: Object.freeze([]),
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
    felt: Array.isArray(o.felt) ? o.felt.slice(0, MAKS_FELT) : [],
  };
}

// Egne felt per firma (jobb 2020): firma.json `henvendelse.felt` = [{ nokkel, navn, type: tekst|valg|tall, valg?, maks?, min?, hjelp? }], høyst 6.
export const MAKS_FELT = 6;
export const FELT_TYPER = Object.freeze(['tekst', 'valg', 'tall']);
export const FELT_NOKKEL = /^[a-z][a-z0-9_]{0,19}$/;
export const FELT_MAKS_TEGN = 200;
// Nøklene til de faste feltene kan ikke brukes.
export const FASTE_NOKLER = Object.freeze(['hva', 'navn', 'telefon', 'tekst', 'nettside', 'egne']);

/** Sjekker de egne feltene i oppsettet (firma.json). Gir [{ felt, melding }] (tomt = i orden). */
export function feltOppsettFeil(felt, sti = 'henvendelse.felt') {
  if (felt == null) return [];
  if (!Array.isArray(felt)) return [{ felt: sti, melding: 'må være en liste med høyst 6 felt' }];
  const ut = [];
  if (felt.length > MAKS_FELT) ut.push({ felt: sti, melding: `høyst ${MAKS_FELT} egne felt` });
  const sett = new Set();
  const tekst = (v, maks) => typeof v === 'string' && v.trim().length >= 1 && v.length <= maks && !/[<>\u0000-\u001f]/.test(v);
  felt.forEach((f, i) => {
    const p = `${sti}[${i}]`;
    if (!f || typeof f !== 'object' || Array.isArray(f)) { ut.push({ felt: p, melding: 'må være { "nokkel", "navn", "type" }' }); return; }
    for (const k of Object.keys(f)) if (!['nokkel', 'navn', 'type', 'valg', 'maks', 'min', 'hjelp', '_om'].includes(k)) ut.push({ felt: `${p}.${k}`, melding: 'ukjent felt (nokkel, navn, type, valg, maks, min, hjelp)' });
    if (typeof f.nokkel !== 'string' || !FELT_NOKKEL.test(f.nokkel)) ut.push({ felt: `${p}.nokkel`, melding: 'må være små bokstaver, tall og _ (starter med bokstav, høyst 20 tegn)' });
    else if (FASTE_NOKLER.includes(f.nokkel)) ut.push({ felt: `${p}.nokkel`, melding: `«${f.nokkel}» er et fast felt – velg et annet navn` });
    else if (sett.has(f.nokkel)) ut.push({ felt: `${p}.nokkel`, melding: 'brukt to ganger' });
    else sett.add(f.nokkel);
    if (!tekst(f.navn, 60)) ut.push({ felt: `${p}.navn`, melding: 'må være tekst (1–60 tegn) – det folk ser over feltet' });
    if (f.hjelp != null && !tekst(f.hjelp, 120)) ut.push({ felt: `${p}.hjelp`, melding: 'må være tekst (1–120 tegn) eller utelatt' });
    if (!FELT_TYPER.includes(f.type)) { ut.push({ felt: `${p}.type`, melding: 'må være tekst, valg eller tall' }); return; }
    if (f.type === 'valg') {
      if (!Array.isArray(f.valg) || f.valg.length < 2 || f.valg.length > 8 || !f.valg.every((v) => tekst(v, 40)) || new Set(f.valg).size !== f.valg.length) {
        ut.push({ felt: `${p}.valg`, melding: 'må være 2–8 ulike valg (tekst, høyst 40 tegn)' });
      }
    } else if (f.valg != null) ut.push({ felt: `${p}.valg`, melding: 'bare for type «valg»' });
    if (f.maks != null) {
      if (f.type === 'tekst') { if (!Number.isInteger(f.maks) || f.maks < 1 || f.maks > FELT_MAKS_TEGN) ut.push({ felt: `${p}.maks`, melding: `må være et helt tall 1–${FELT_MAKS_TEGN} (tegn)` }); }
      else if (f.type === 'tall') { if (typeof f.maks !== 'number' || !Number.isFinite(f.maks) || Math.abs(f.maks) > 1e9) ut.push({ felt: `${p}.maks`, melding: 'må være et tall' }); }
      else ut.push({ felt: `${p}.maks`, melding: 'bare for tekst og tall' });
    }
    if (f.min != null) {
      if (f.type !== 'tall') ut.push({ felt: `${p}.min`, melding: 'bare for type «tall»' });
      else if (typeof f.min !== 'number' || !Number.isFinite(f.min) || Math.abs(f.min) > 1e9) ut.push({ felt: `${p}.min`, melding: 'må være et tall' });
    }
    if (f.type === 'tall' && typeof f.min === 'number' && typeof f.maks === 'number' && f.min > f.maks) ut.push({ felt: `${p}.min`, melding: 'min er større enn maks' });
  });
  return ut;
}

/** Tekst → tall (komma eller punktum). null når det ikke er et tall. */
export const tallAv = (s) => {
  const t = String(s ?? '').trim().replace(/\s/g, '').replace(',', '.');
  return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : null;
};

/** Sjekker verdiene i de egne feltene mot oppsettet. Gir { nokkel: melding }. Tomt = valgfritt. */
export function sjekkEgne(felt, verdier = {}) {
  const feil = {};
  for (const f of felt ?? []) {
    const v = String(verdier?.[f.nokkel] ?? '').trim();
    if (!v) continue;
    if (f.type === 'valg' && !(f.valg ?? []).includes(v)) feil[f.nokkel] = 'Velg ett av alternativene.';
    else if (f.type === 'tall') {
      const n = tallAv(v);
      if (n == null) feil[f.nokkel] = 'Skriv et tall.';
      else if (typeof f.min === 'number' && n < f.min) feil[f.nokkel] = `Tallet må være minst ${f.min}.`;
      else if (typeof f.maks === 'number' && n > f.maks) feil[f.nokkel] = `Tallet kan være høyst ${f.maks}.`;
    } else if (f.type === 'tekst' && v.length > (f.maks ?? FELT_MAKS_TEGN)) feil[f.nokkel] = `For langt (høyst ${f.maks ?? FELT_MAKS_TEGN} tegn).`;
  }
  return feil;
}

/** Det som sendes til serveren: bare utfylte felt, tall med punktum. */
export function egneTilServer(felt, verdier = {}) {
  const ut = {};
  for (const f of felt ?? []) {
    const v = String(verdier?.[f.nokkel] ?? '').trim();
    if (v) ut[f.nokkel] = f.type === 'tall' ? String(tallAv(v)) : v;
  }
  return ut;
}

/** Linjene som vises på henvendelsen i appen: [{ navn, verdi }]. Felt firmaet har fjernet fra oppsettet vises med nøkkelen. */
export function egneLinjer(felt, egne) {
  const e = egne && typeof egne === 'object' ? egne : {};
  const kjente = (felt ?? []).filter((f) => e[f.nokkel] != null).map((f) => ({ navn: f.navn, verdi: String(e[f.nokkel]) }));
  const ukjente = Object.keys(e).filter((k) => !(felt ?? []).some((f) => f.nokkel === k)).map((k) => ({ navn: k, verdi: String(e[k]) }));
  return [...kjente, ...ukjente];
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

/**
 * Teksten i nettleservarselet når antallet nye henvendelser har økt (jobb 2021). Aldri navn, telefon eller tekst fra henvendelsen:
 * bare at det har kommet noe. forrige = null (første henting) eller ikke økt = null (ingen varsel).
 */
export function varselTekst(forrige, ny) {
  if (!Number.isFinite(forrige) || !Number.isFinite(ny) || ny <= forrige) return null;
  const nye = ny - forrige;
  return nye === 1 ? 'Ny henvendelse fra skjemaet' : `${nye} nye henvendelser fra skjemaet`;
}
