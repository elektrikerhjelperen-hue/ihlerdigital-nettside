// Serveren nettsiden snakker med. Denne fila = den ekte serveren (produksjonen).
// Testserveren (test/server.mjs --server test) bytter ut fila med verktoy/config.test.js; den kommer aldri i dist/ekte.
export const SERVER = Object.freeze({
  navn: 'ekte',
  url: 'https://qsbviuaukcxljudyvkiz.supabase.co',
  // Offentlig nøkkel (publishable), samme som i appen. Tilgangen styres av serverens regler (RLS), ikke av nøkkelen.
  key: 'sb_publishable_kt4jCWxBLHvTughhGZwLQQ_gdWA6Pnb',
  test: false,
  // Cloudflare Turnstile (usynlig robotsjekk). null = sendes uten token (som appen til nøkkelen finnes).
  turnstile: null,
  // Logg inn med Apple krever en Services ID og godkjent adresse i Supabase (Kristian). Til da: av.
  apple: false,
  // Totrinnsinnlogging (jobb 1732): kortet under Montører og kodespørsmålet ved innlogging. På (jobb 1807): produksjonen har 068
  // fra 15.12 (jobb 1791), bryteren står av for alle bedrifter til installatøren slår den på.
  totrinn: true,
});
