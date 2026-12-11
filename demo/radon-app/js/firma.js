// Laget fra firma.json av Grunnmur (verktoy/firmaoppsett.mjs) – ikke endre her: endre firma.json og bygg på nytt.
export const FIRMA = Object.freeze({
  navn: 'Radoninspektøren', // reserve for tittel og merke når temaet mangler
  rpc: 'grunnmur_', // forstavelse på serverfunksjonene (public.grunnmur_*)
  botte: 'grunnmur', // Storage-bøtta for bilder
  filnavn: 'radon', // eksport: «radon-eksport-<firma>-<dato>.zip»
  lager: 'ri', // nøkler i nettleserens lager: «ri-okt», «ri-tema», «ri-bil» (to firma på samme domene deler ikke innlogging)
  testEpost: 'ri-', // testkontoer på testbasen: ri-…@example.com
  tema: {"navn":"Radoninspektøren","hoved":"#FEDD10","hoved_tekst":"#000000","lys_flate":"#FFFBE1","dempet_tekst":"#676767","ramme":"#AEAEAE","ok":"#2C7A0B","feil":"#D14343","logo":"firma/radoninspektoren/logo.png","logo_mork":"firma/radoninspektoren/logo-hvit.png","sekundar":"#111111","aksent":"#111111","advarsel":"#9A5000","bakgrunn":"#FAF8F2","flate":"#FFFFFF","tekst":"#111111","mork_hoved":"#FEDD10","mork_lys_flate":"#2D2A14","mork_dempet_tekst":"#A9A59A","mork_ok":"#7FD65A","mork_feil":"#FF7B7B","mork_advarsel":"#FFB35C","mork_bakgrunn":"#151513","mork_flate":"#1F1E1B","mork_tekst":"#F1EFE8","mork_aksent":"#FEDD10","radius":"16","knapp":"pille","overskrift":"serif"}, // firmatemaet fra firma.json: innloggingen bruker det når installasjonen ikke har et standardtema (f.eks. den delte testbasen)
  reserveHoved: '#FEDD10', // hovedfargen når firmafargen ikke kan brukes (bil-modus og mørk topp)
  tale: {"adresseoppslag":true,"kundehint":true,"omrade":["3540","3544","3550","3560","3570","3576","3577","3579","3580"]}, // tale-retting (jobb 1485): adresseforslag fra Kartverket, kjente kunder retter navn, firmaets egne postnummer
});

// Avtaletypene, rollene og delene er data på serveren (firmaoppsettet), ikke her.
