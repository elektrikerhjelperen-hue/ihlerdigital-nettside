// Tripletex: kunder og prosjekter (jobb 1445, kontrakten FORMAT.md «Prosjekter og kundeendringer», jobb 1436). Modul «ttp»:
// rene funksjoner uten DOM og nett (testes med node --test, test/ttprosjekt.test.mjs). Ingen firmanavn i koden.
import { FELT, trim, norm } from './ttfletting.js';

export const FELT_NAVN = { navn: 'Navn', adresse: 'Adresse', telefon: 'Telefon', epost: 'E-post' };
export const MAKS_NAVN = 200;

/**
 * Felt som er endret HER siden siste henting/sending og dermed kan sendes: ikke tomt (tomt felt sendes aldri, K4), ulikt det Tripletex
 * hadde sist, og ulikt grunnlaget (`forrige`; bare endret i Tripletex = ikke vårt å sende). Serveren avgjør konflikten (K3).
 * app = { navn, adresse, telefon, epost }, rad = rad fra tripletex_kunder ({ felt, forrige }).
 */
export function endredeFelt(app, rad) {
  const ut = {};
  if (!rad) return ut;
  const tt = rad.felt ?? {};
  const forrige = rad.forrige ?? {};
  for (const f of FELT) {
    const a = trim(app?.[f]);
    if (a === '') continue;
    const na = norm(f, a);
    if (na === norm(f, tt[f])) continue;
    if (Object.hasOwn(forrige, f) && trim(forrige[f]) !== '' && na === norm(f, forrige[f])) continue;
    ut[f] = a;
  }
  return ut;
}

/** Konflikter i svaret fra send_endring: [{ felt, app, tripletex }] i fast rekkefølge. */
export function konflikter(svar) {
  const ut = [];
  for (const f of FELT) {
    const x = svar?.felt?.[f];
    if (x?.status === 'endret_begge') ut.push({ felt: f, app: String(x.app ?? ''), tripletex: String(x.tripletex ?? '') });
  }
  return ut;
}

/** Brikketekst for et prosjekt i lista (P fra tripletex_prosjekter). */
export function prosjektStatus(p) {
  if (p.fjernet) return { kode: 'fjernet', tekst: 'Fjernet i Tripletex' };
  if (p.avsluttet) return { kode: 'avsluttet', tekst: 'avsluttet' };
  return { kode: 'aapent', tekst: 'åpent' };
}

/** Prosjektene til en kunde: åpne først, så avsluttede, så fjernede; nyeste nummer øverst innen hver gruppe. */
export function sorterProsjekter(liste) {
  const rang = (p) => (p.fjernet ? 2 : p.avsluttet ? 1 : 0);
  return [...liste].sort((a, b) => rang(a) - rang(b)
    || String(b.nr ?? '').localeCompare(String(a.nr ?? ''), 'nb', { numeric: true }) || (a.tripletex_id ?? 0) - (b.tripletex_id ?? 0));
}

export const prosjektTekst = (p) => [p.nr, p.navn].filter(Boolean).join(' ');

/** Kundens valgte prosjekt (til kundelista), ellers null. Fjernede/avsluttede vises likevel (merket), aldri skjult. */
export function valgtProsjekt(liste, kundeId) {
  return liste.find((p) => p.kunde_id === kundeId && p.valgt) ?? null;
}

// ---------------------------------------------------------------- «Nytt prosjekt»: forsøk, status og kø

// Tekster (kontraktens tabell; serverens `tekst` brukes når den finnes).
export const TEKST = {
  uviss: 'Usikker – sjekk i Tripletex',
  ikke_lov: 'Bare installatør og kontor kan lage prosjekter og sende kunder til Tripletex',
  ikke_paa: '«Kunder og prosjekter til Tripletex» er slått av i bedriften',
  kunde_ikke_koblet: 'Kunden er ikke koblet til Tripletex – lag kunden i Tripletex først',
  kunde_fjernet: 'Kunden finnes ikke lenger i Tripletex',
  mangler_prosjektleder: 'Velg standard prosjektleder under Bedriften først',
  prosjektleder_ugyldig: 'Tripletex godtar ikke prosjektlederen – velg en annen under Bedriften',
  mangler_tilgang: 'Tripletex-integrasjonen mangler tilgang (Kunde/leverandør – skriving, Prosjekt – skriving eller Ansatt – lesing). Installatøren må gi tilgangen i Tripletex',
  opptatt: 'Et prosjekt for kunden lages akkurat nå – prøv igjen om litt',
  ugyldig_epost: 'E-postadressen er ikke gyldig',
  tripletex_nede: 'Fikk ikke kontakt med Tripletex – prøv igjen',
  for_ofte: 'Tripletex tar imot for mange kall akkurat nå – prøv igjen om litt',
  avvist: 'Tripletex avviste endringen',
};
export const feilTekst = (kode, tekst) => TEKST[kode] ?? (tekst && !/^Serveren svarte/.test(tekst) ? tekst : 'Noe gikk galt med Tripletex. Prøv igjen.');

/** Visningsstatus for et forsøk (F fra serveren, eller et lokalt forsøk som ikke er besvart). */
export function forsokStatus(f) {
  switch (f.status) {
    case 'laget': return { kode: 'laget', tekst: 'Laget' };
    case 'uviss': return { kode: 'uviss', tekst: TEKST.uviss };
    case 'feil': return { kode: 'feil', tekst: f.feil_tekst || feilTekst(f.feil_kode) };
    case 'avbrutt': return { kode: 'avbrutt', tekst: 'Avsluttet' };
    case 'venter_nett': return { kode: 'sender', tekst: 'Sender … (venter på nett)' };
    default: return { kode: 'sender', tekst: 'Sender …' };
  }
}

/** Normalisert navn for «samme navn»-sjekken (store/små bokstaver og mellomrom likt, som serveren). */
export const likNavn = (s) => trim(s).replace(/\s+/g, ' ').toLocaleLowerCase('nb');

/** Nytt forsøk. Id-en lages ÉN gang og brukes ved hvert forsøk. */
export function nyttForsok({ kundeId, navn, id = crypto.randomUUID() }) {
  return { foresporsel_id: id, kunde_id: kundeId, navn: trim(navn), status: 'sender', lokal: true, bekreftet: false };
}

/** Er navnet gyldig for «Lag prosjekt»? Gir feilteksten eller null. */
export function navnFeil(navn) {
  const n = trim(navn);
  if (!n) return 'Skriv et navn på prosjektet.';
  if (n.length > MAKS_NAVN) return `Navnet kan ha høyst ${MAKS_NAVN} tegn.`;
  return null;
}

/**
 * Slår sammen serverens forsøk (F, fra tripletex_prosjekter) med de lokale som ikke er besvart ennå. Serverens rad gjelder så snart den
 * finnes og er endelig; et lokalt forsøk som serveren ennå ikke kjenner (eller kjenner som «sender») vises som «Sender».
 * Gir { rader, lokaleIgjen } – lokaleIgjen er de som fortsatt må sendes/prøves.
 */
export function slaaSammen(lokale, serverF) {
  const server = new Map((serverF ?? []).map((f) => [f.foresporsel_id, f]));
  const rader = [...server.values()];
  const lokaleIgjen = [];
  for (const l of lokale) {
    const s = server.get(l.foresporsel_id);
    if (s && s.status !== 'sender') continue; // besvart: serveren eier raden, ingenting mer å sende
    lokaleIgjen.push(l);
    if (!s) rader.push(l);
  }
  return { rader, lokaleIgjen };
}

/**
 * Hva et svar (status 200) fra nytt_prosjekt betyr for kø og visning. 'ferdig' = ta forsøket ut av køen (serveren har svart).
 * Gir { ferdig: true, melding, feil } – melding vises som kvittering.
 */
export function tolkNyttSvar(svar, navn) {
  const f = svar?.foresporsel;
  const p = svar?.prosjekt;
  if (svar?.status === 'laget' && p) {
    const hva = [p.nr, p.navn].filter(Boolean).join(' ');
    return { ferdig: true, feil: false, melding: f?.fra_for ? `«${hva}» var laget i Tripletex fra før. Ingen ny er laget.` : `Prosjektet «${hva}» er laget i Tripletex og er kundens valgte prosjekt.` };
  }
  if (svar?.status === 'uviss') return { ferdig: true, feil: true, melding: svar.tekst?.startsWith('Usikker') ? svar.tekst : `${TEKST.uviss}. ${svar.tekst || 'Fikk ikke svar fra Tripletex.'}` };
  if (svar?.status === 'feil') return { ferdig: true, feil: true, melding: feilTekst(f?.feil_kode, svar.tekst || f?.feil_tekst) };
  if (svar?.status === 'avbrutt') return { ferdig: true, feil: false, melding: `Forsøket for «${navn}» er avsluttet.` };
  return { ferdig: true, feil: true, melding: 'Uventet svar fra serveren.' };
}

/**
 * Hva en feil fra kallet betyr: 'nett' = ikke besvart (nett borte, 5xx fra funksjonen): samme id prøves igjen, ingenting er tapt.
 * 'avvist' = serveren sa nei før noe ble laget (rolle, bryter, kobling …): forsøket tas ut, teksten vises.
 */
export function tolkNyttFeil(e) {
  const status = e?.status ?? 0;
  const kode = e?.kode ?? null;
  if (status === 0 || status >= 500 || kode === 'tripletex_nede') return { type: 'nett' };
  return { type: 'avvist', kode, tekst: feilTekst(kode, e?.message) };
}
