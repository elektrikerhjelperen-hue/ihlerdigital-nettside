// Laget fra firma.json av Grunnmur (verktoy/firmaoppsett.mjs) – ikke endre her: endre firma.json og bygg på nytt.
export const FIRMA = Object.freeze({
  navn: 'Radoninspektøren', // reserve for tittel og merke når temaet mangler
  rpc: 'radon_', // forstavelse på serverfunksjonene (public.radon_*)
  botte: 'radon', // Storage-bøtta for bilder
  filnavn: 'radon', // eksport: «radon-eksport-<firma>-<dato>.zip»
  testEpost: 'ri-', // testkontoer på testbasen: ri-…@example.com
  reserveHoved: '#FEDD10', // hovedfargen når firmafargen ikke kan brukes (bil-modus og mørk topp)
  tale: {"adresseoppslag":true,"kundehint":true,"omrade":["3540","3544","3550","3560","3570","3576","3577","3579","3580"]}, // tale-retting (jobb 1485): adresseforslag fra Kartverket, kjente kunder retter navn, firmaets egne postnummer
});

// Avtaletypene, rollene og delene er data på serveren (firmaoppsettet), ikke her.
