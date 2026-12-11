// Laget fra firma.json av Grunnmur (verktoy/firmaoppsett.mjs) – ikke endre her: endre firma.json og bygg på nytt.
export const FIRMA = Object.freeze({
  navn: 'Eksempel Rør', // reserve for tittel og merke når temaet mangler
  rpc: 'grunnmur_', // forstavelse på serverfunksjonene (public.grunnmur_*)
  botte: 'grunnmur', // Storage-bøtta for bilder
  filnavn: 'eksempel-ror', // eksport: «eksempel-ror-eksport-<firma>-<dato>.zip»
  lager: 'eksempel-ror', // nøkler i nettleserens lager: «eksempel-ror-okt», «eksempel-ror-tema», «eksempel-ror-bil» (to firma på samme domene deler ikke innlogging)
  testEpost: 'gm-', // testkontoer på testbasen: gm-…@example.com
  tema: {"navn":"Eksempel Rør","hoved":"#1F7A5A","hoved_tekst":"#FFFFFF","lys_flate":"#E9F2EF","dempet_tekst":"#5B626B","ramme":"#D8DCE1","ok":"#2C7A0B","feil":"#D14343","logo":"firma/eksempel-ror/logo.svg","logo_mork":"firma/eksempel-ror/logo-mork.svg","sekundar":"#1E2228","aksent":"#1F7A5A","advarsel":"#9A5000","bakgrunn":"#EDF2F2","flate":"#FFFFFF","tekst":"#1E2228","mork_hoved":"#84B6A4","mork_lys_flate":"#152A26","mork_dempet_tekst":"#A3AAB3","mork_ok":"#7FD65A","mork_feil":"#FF7B7B","mork_advarsel":"#FFB35C","mork_bakgrunn":"#121417","mork_flate":"#1B1E23","mork_tekst":"#EEF0F3","mork_aksent":"#84B6A4","radius":"14","knapp":"avrundet","overskrift":"sans"}, // firmatemaet fra firma.json: innloggingen bruker det når installasjonen ikke har et standardtema (f.eks. den delte testbasen)
  reserveHoved: '#84b6a4', // hovedfargen når firmafargen ikke kan brukes (bil-modus og mørk topp)
  demo: {"kode":"123456","roller":[{"navn":"Daglig leder","epost":"gm-demo-eksempel-ror--leder@example.com"},{"navn":"Kontor","epost":"gm-demo-eksempel-ror--kontor@example.com"},{"navn":"Rørlegger","epost":"gm-demo-eksempel-ror--ror@example.com"},{"navn":"Lærling","epost":"gm-demo-eksempel-ror--larling@example.com"}]}, // demoinnloggingen (rolleknapper) – bare i testbygget mot testbasen; tas bort fra dist/ekte
  tilbudDager: 30, // hvor mange dager et nytt tilbud gjelder
  tilbudTekst: 'Prisen gjelder arbeid og materiell slik det står over. Skjulte skader bak vegger eller gulv er ikke med.', // forslag til merknad på nye tilbud
});

// Avtaletypene, rollene og delene er data på serveren (firmaoppsettet), ikke her.
