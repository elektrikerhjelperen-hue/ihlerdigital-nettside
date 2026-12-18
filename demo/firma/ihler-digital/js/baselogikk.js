// Er basen eldre enn nettsiden krever? (jobb 1351, B2). Ren logikk, testes i node.
// Bygget får med hvilken migrering det krever (js/basekrav.js, lages av kjernen ved bygging); serveren sier hvilken den har
// (<rpc>base_versjon). Er basen eldre – eller mangler funksjonen helt (basen er eldre enn 0021) – vises en rolig melding,
// og ingenting lagres før basen er oppdatert.

export const BASE_GAMMEL = 'Systemet oppdateres – prøv igjen om litt.';

/** krever/har: migreringsnavn («0021_drift»). Ingen krav (firma med eget skjema) = aldri for gammel. */
export function baseForGammel(krever, har) {
  if (!krever) return false;
  if (!har) return true;
  const nr = (v) => Number(String(v).slice(0, 4));
  if (!Number.isFinite(nr(krever)) || !Number.isFinite(nr(har))) return String(har) < String(krever);
  return nr(har) < nr(krever);
}
