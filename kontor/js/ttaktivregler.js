// Jobb 1808: «Aktiver» i Tripletex – rene regler (testes i test/ttaktiver.test.mjs).
// Serveren (tripletex-tilbake) sender nettleseren hit med ?tripletex=aktiver når Tripletex åpner aktiverings-URL-en uten parametre,
// og med ?tripletex=koblet / ?tripletex=feil&grunn=… når en kobling startet herfra er ferdig hos Tripletex.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Leser forespørselen fra adressen. null = ingen (eller ukjent) forespørsel. */
export function lesTtAktivering(search) {
  const q = new URLSearchParams(search ?? '');
  const hva = q.get('tripletex');
  if (!['aktiver', 'koblet', 'feil'].includes(hva)) return null;
  const b = q.get('bedrift');
  return { hva, grunn: hva === 'feil' ? (q.get('grunn') || 'ukjent') : null, bedrift: hva === 'koblet' && UUID.test(b ?? '') ? b.toLowerCase() : null };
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
  utlopt: 'Koblingen tok for lang tid (over 10 minutter) eller er allerede brukt. Trykk «Aktiver» i Tripletex på nytt.',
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
/** Tekst når koblingen kom tilbake med feil. Ukjente grunner gir en generell tekst (grunnen vises aldri rått). */
export const aktiverFeilTekst = (grunn) => GRUNN[grunn] ?? 'Koblingen til Tripletex feilet. Ingenting er lagret. Prøv igjen.';
