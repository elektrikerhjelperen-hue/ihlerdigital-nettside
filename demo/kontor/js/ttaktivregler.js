// Jobb 1808: «Aktiver» i Tripletex – rene regler (testes i test/ttaktiver.test.mjs).
// Serveren (tripletex-tilbake) sender nettleseren hit med ?tripletex=aktiver når Tripletex åpner aktiverings-URL-en uten parametre,
// og med ?tripletex=koblet / ?tripletex=feil&grunn=… når en kobling startet herfra er ferdig hos Tripletex.
// Jobb 1919 (K1): serveren kobler ikke lenger ved tilbake-svaret. Den sender ?tripletex=bekreft&bedrift=<id>#k=<engangsnøkkel>,
// og den innloggede installatøren som startet, ser firmaet fra Tripletex og trykker «Koble til» her (tripletex-start, hva=bekreft).

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const NOKKEL = /^[A-Za-z0-9_-]{43}$/;

/** Leser forespørselen fra adressen (search + hash). null = ingen (eller ukjent) forespørsel. «bekreft» krever bedrift og nøkkel. */
export function lesTtAktivering(search, hash) {
  const q = new URLSearchParams(search ?? '');
  const hva = q.get('tripletex');
  if (!['aktiver', 'koblet', 'feil', 'bekreft'].includes(hva)) return null;
  const b = q.get('bedrift');
  const bedrift = ['koblet', 'bekreft'].includes(hva) && UUID.test(b ?? '') ? b.toLowerCase() : null;
  if (hva === 'bekreft') {
    const k = new URLSearchParams(String(hash ?? '').replace(/^#/, '')).get('k');
    if (!bedrift || !NOKKEL.test(k ?? '')) return { hva: 'feil', grunn: 'utlopt', bedrift: null };
    return { hva, grunn: null, bedrift, k };
  }
  return { hva, grunn: hva === 'feil' ? (q.get('grunn') || 'ukjent') : null, bedrift };
}

/** Teksten i bekreftelsesdialogen (jobb 1919): hvilken bedrift som kobles til hvilket Tripletex-firma. */
export function bekreftTekst(v) {
  const navn = v?.bedrift_navn || 'Bedriften';
  const firma = v?.firma ? `«${v.firma}»` : 'Tripletex-firmaet';
  const org = v?.orgnr ? ` (org.nr. ${v.orgnr})` : '';
  return `${navn} kobles til ${firma}${org} i Tripletex. Er det riktig firma?`;
}

/** Adressen tripletex-start gir skal være Tripletex' egen innloggingsside (https, tripletex.no/.tech) – ingen annen side åpnes. */
export function erTripletexInnlogging(url) {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && /(^|\.)tripletex\.(no|tech)$/.test(u.hostname) && u.pathname === '/v2/oauth/authorize';
  } catch {
    return false;
  }
}

const GRUNN = {
  avbrutt: 'Koblingen ble avbrutt i Tripletex. Ingenting er endret.',
  utlopt: 'Koblingen tok for lang tid (over 10 minutter), er allerede brukt eller ble startet av en annen bruker. Ingenting er lagret. Trykk «Aktiver» i Tripletex på nytt.',
  mangler_orgnr: 'Bedriften mangler organisasjonsnummer. Legg det inn under Bedriften i appen, og trykk «Aktiver» i Tripletex på nytt. Koblingen er ikke lagret.',
  tripletex_mangler_orgnr: 'Firmaet i Tripletex har ikke organisasjonsnummer. Legg det inn i Tripletex, og prøv igjen. Koblingen er ikke lagret.',
  ikke_lov: 'Bare installatøren som startet koblingen kan fullføre den. Ingenting er lagret. Be installatøren trykke «Aktiver» i Tripletex på nytt.',
  annen_bedrift: 'Dette Tripletex-firmaet er allerede koblet til en annen bedrift. Koblingen er ikke lagret.',
  annet_firma: 'Organisasjonsnummeret i Tripletex er et annet enn bedriftens. Koblingen er ikke lagret.',
  tripletex_nede: 'Tripletex svarte ikke. Koblingen er ikke lagret. Prøv igjen om litt.',
  ikke_satt_opp: 'Tripletex er ikke satt opp på serveren ennå. Koblingen er ikke lagret.',
  koblingen_avvist: 'Tripletex avviste koblingen. Prøv igjen fra «Aktiver» i Tripletex.',
};
/** «koblet»: navngi bedriften bare når det er den som er åpen nå (serveren sier hvilken som ble koblet). */
export const kobletTekst = (v, aapen) => (v.bedrift && aapen && v.bedrift === aapen.id.toLowerCase()
  ? `${aapen.navn} er koblet til Tripletex`
  : 'Tripletex-koblingen er lagret for bedriften du valgte. Åpne den bedriften for å se koblingen');
/** Jobb 1919: grunnen har egen tekst. */
export const kjentGrunn = (grunn) => Object.hasOwn(GRUNN, String(grunn));
/** Tekst når koblingen kom tilbake med feil. Ukjente grunner gir en generell tekst (grunnen vises aldri rått). */
export const aktiverFeilTekst = (grunn) => GRUNN[grunn] ?? 'Koblingen til Tripletex feilet. Ingenting er lagret. Prøv igjen.';
