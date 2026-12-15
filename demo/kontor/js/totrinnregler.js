// Totrinnsinnlogging (jobb 1732): rene regler, ingen DOM og ingen nettkall (prøves i test/totrinn.test.mjs).
// TOTP via Supabase Auth MFA: faktorene står på brukeren (GET /auth/v1/user → factors), innloggingens nivå står i
// tilgangstokenet («aal»: aal1 = e-postkode, aal2 = også kode fra autentiseringsappen).

/** «aal» fra tilgangstokenet (JWT), eller null når tokenet ikke kan leses. Bare til visning/flyt – serveren sjekker selv. */
export function aalFraToken(token) {
  try {
    const del = String(token ?? '').split('.')[1];
    if (!del) return null;
    const b64 = del.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(del.length / 4) * 4, '=');
    const json = JSON.parse(globalThis.atob ? atob(b64) : Buffer.from(b64, 'base64').toString('binary'));
    return typeof json.aal === 'string' ? json.aal : null;
  } catch { return null; }
}

const totp = (f) => f && f.factor_type === 'totp';
/** Bekreftede TOTP-faktorer (de som kan brukes ved innlogging). */
export const bekreftede = (bruker) => (bruker?.factors ?? []).filter((f) => totp(f) && f.status === 'verified');
/** Påbegynte (ikke bekreftede) TOTP-faktorer: fjernes før et nytt forsøk, ellers nekter Supabase samme navn. */
export const ubekreftede = (bruker) => (bruker?.factors ?? []).filter((f) => totp(f) && f.status !== 'verified');

/** Skal siden spørre om koden fra appen før bedriften åpnes? Bare når brukeren har en bekreftet faktor og økta er aal1. */
export const maaSporeOmKode = (bruker, token) => bekreftede(bruker).length > 0 && aalFraToken(token) !== 'aal2';

/** Det som er skrevet i kodefeltet: bare sifre, høyst 6 (mellomrom og bindestrek fra kopiering fjernes). */
export const rensKode = (s) => String(s ?? '').replace(/\D/g, '').slice(0, 6);
export const gyldigKode = (s) => /^\d{6}$/.test(String(s ?? ''));

/**
 * QR-koden fra Supabase (ren SVG-tekst «<?xml …><!-- … --><svg …>», eller «data:image/svg+xml;…,<svg …>») som en trygg bildeadresse for <img>.
 * Bare SVG som data-adresse godtas (aldri http eller script). Gir null ellers. Et bilde i <img> kan ikke kjøre kode.
 */
export function qrAdresse(qr) {
  const s = String(qr ?? '');
  const m = s.match(/^data:image\/svg\+xml(;[a-z0-9=-]+)*,/i);
  // Ekte Supabase (GoTrue) gir ren SVG-tekst uten «data:» (sjekket mot testbasen 15.12, jobb 1737).
  if (!m && !/^\s*</.test(s)) return null;
  let svg = m ? s.slice(m[0].length) : s;
  if (!m) return /^\s*(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*<svg[\s>]/i.test(svg) ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}` : null;
  if (/;base64/i.test(m[0])) {
    try { svg = globalThis.atob ? atob(svg) : Buffer.from(svg, 'base64').toString('utf8'); } catch { return null; }
  } else if (/%[0-9a-f]{2}/i.test(svg) && !/</.test(svg)) {
    try { svg = decodeURIComponent(svg); } catch { return null; }
  }
  if (!/^\s*(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*<svg[\s>]/i.test(svg)) return null;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/** Den hemmelige koden i grupper på fire, så den er lett å skrive av: «ABCD EFGH …». */
export const iGrupper = (hemmelig) => String(hemmelig ?? '').replace(/\s/g, '').replace(/(.{4})(?=.)/g, '$1 ');

// Feil fra Supabase Auth ved bekreftelse av koden (GoTrue: error_code / msg).
export function kodeFeilTekst(e) {
  const k = `${e?.kode ?? ''} ${e?.message ?? ''}`;
  if (e?.status === 0) return 'Får ikke kontakt med serveren. Sjekk nettet og prøv igjen.';
  if (e?.status === 429 || /rate.?limit|too many/i.test(k)) return 'For mange forsøk. Vent et par minutter og prøv igjen.';
  if (/expired|challenge.*(not found|utl)/i.test(k)) return 'Det tok for lang tid. Skriv inn koden som står i appen nå.';
  if (/mfa_verification_failed|invalid.*(totp|code)|verification.*failed/i.test(k) || e?.status === 422 || e?.status === 400) {
    return 'Feil kode. Skriv inn koden som står i appen nå. Stemmer den ikke, sjekk at klokka på telefonen går riktig.';
  }
  if (e?.status === 401 || e?.status === 403) return 'Innloggingen gikk ut. Logg inn på nytt.';
  return 'Kunne ikke sjekke koden. Prøv igjen.';
}

/** Hvem som må sette opp totrinn før kravet kan slås på (navnene fra totrinn_status.mangler_faktor). */
export function manglerTekst(navn) {
  const n = (navn ?? []).map((x) => String(x ?? '').trim()).filter(Boolean);
  if (!n.length) return '';
  const liste = n.length === 1 ? n[0] : `${n.slice(0, -1).join(', ')} og ${n[n.length - 1]}`;
  return `Før kravet kan slås på, må ${liste} sette opp totrinnsinnlogging her på kontorsiden.`;
}

export const TEKST = Object.freeze({
  forklaring: 'Med totrinnsinnlogging trenger du både koden fra e-posten og en kode fra en app på telefonen '
    + '(for eksempel Google Authenticator, Microsoft Authenticator eller 1Password).',
  skann: 'Åpne autentiseringsappen på telefonen, velg å legge til en konto, og skann koden.',
  skrivAv: 'Kan du ikke skanne? Skriv inn denne koden i appen:',
  bekreft: 'Skriv inn koden på 6 sifre som appen viser nå.',
  klar: 'Totrinnsinnlogging er satt opp for deg. Neste gang du logger inn, spør siden om koden fra appen.',
  paa: 'På: installatører og eier må logge inn med kode fra appen for å invitere, endre roller og tilganger, se adgangskoder, '
    + 'eksportere bedriften og koble Tripletex. Vanlig arbeid med kunder og jobber går som før, også i appen.',
  av: 'Av: koden fra e-posten er nok for alle.',
  maaLoggeInn: 'Logg ut og inn igjen med koden fra appen for å endre dette.',
  slaaPaaTittel: 'Krev totrinn for installatører?',
  slaaPaa: 'Andre installatører må sette opp totrinnsinnlogging her på kontorsiden før de kan invitere, endre tilganger eller se '
    + 'adgangskoder. I appen får de beskjed om det. Vanlig arbeid går som før.',
  slaaAvTittel: 'Slå av kravet om totrinn?',
  slaaAv: 'Da er koden fra e-posten nok igjen for alle installatører. Oppsettet ditt beholdes.',
  mistet: 'Mistet telefonen? Ta kontakt med Kristian.',
});
