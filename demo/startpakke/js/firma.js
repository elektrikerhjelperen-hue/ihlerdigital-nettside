// Laget fra firma.json av Grunnmur (verktoy/firmaoppsett.mjs) – ikke endre her: endre firma.json og bygg på nytt.
export const FIRMA = Object.freeze({
  navn: 'Startpakke', // reserve for tittel og merke når temaet mangler
  rpc: 'grunnmur_', // forstavelse på serverfunksjonene (public.grunnmur_*)
  botte: 'grunnmur', // Storage-bøtta for bilder
  filnavn: 'ihler-startpakke', // eksport: «ihler-startpakke-eksport-<firma>-<dato>.zip»
  lager: 'ihler-startpakke', // nøkler i nettleserens lager: «ihler-startpakke-okt», «ihler-startpakke-tema», «ihler-startpakke-bil» (to firma på samme domene deler ikke innlogging)
  testEpost: 'gm-', // testkontoer på testbasen: gm-…@example.com
  tema: {"navn":"Startpakke","hoved":"#2F5F98","hoved_tekst":"#FFFFFF","lys_flate":"#EAEFF5","dempet_tekst":"#5B626B","ramme":"#D8DCE1","ok":"#2C7A0B","feil":"#D14343","logo":"firma/ihler-startpakke/logo.svg","logo_mork":"firma/ihler-startpakke/logo-mork.svg","sekundar":"#1E2228","aksent":"#2F5F98","advarsel":"#9A5000","bakgrunn":"#EEF1F4","flate":"#FFFFFF","tekst":"#1E2228","mork_hoved":"#97AFCC","mork_lys_flate":"#182533","mork_dempet_tekst":"#A3AAB3","mork_ok":"#7FD65A","mork_feil":"#FF7B7B","mork_advarsel":"#FFB35C","mork_bakgrunn":"#121417","mork_flate":"#1B1E23","mork_tekst":"#EEF0F3","mork_aksent":"#97AFCC","radius":"14","knapp":"avrundet","overskrift":"sans"}, // firmatemaet fra firma.json: innloggingen bruker det når installasjonen ikke har et standardtema (f.eks. den delte testbasen)
  reserveHoved: '#97afcc', // hovedfargen når firmafargen ikke kan brukes (bil-modus og mørk topp)
  tilbudDager: 30, // hvor mange dager et nytt tilbud gjelder
  tilbudTekst: 'Prisen gjelder arbeid og materiell slik det står over. Ta kontakt om noe er uklart.', // forslag til merknad på nye tilbud
});

// Avtaletypene, rollene og delene er data på serveren (firmaoppsettet), ikke her.
