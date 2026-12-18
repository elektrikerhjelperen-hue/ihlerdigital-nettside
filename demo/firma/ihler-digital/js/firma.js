// Laget fra firma.json av Grunnmur (verktoy/firmaoppsett.mjs) – ikke endre her: endre firma.json og bygg på nytt.
export const FIRMA = Object.freeze({
  navn: 'Ihler Digital', // reserve for tittel og merke når temaet mangler
  rpc: 'grunnmur_', // forstavelse på serverfunksjonene (public.grunnmur_*)
  botte: 'grunnmur', // Storage-bøtta for bilder
  filnavn: 'ihler-digital', // eksport: «ihler-digital-eksport-<firma>-<dato>.zip»
  lager: 'ihler-digital', // nøkler i nettleserens lager: «ihler-digital-okt», «ihler-digital-tema», «ihler-digital-bil» (to firma på samme domene deler ikke innlogging)
  testEpost: 'gm-', // testkontoer på testbasen: gm-…@example.com
  tema: {"navn":"Ihler Digital","hoved":"#A8390B","hoved_tekst":"#FFFFFF","lys_flate":"#EBE0D7","dempet_tekst":"#5A5F64","ramme":"#CACAC8","ok":"#1E7E47","feil":"#B3261E","logo":"firma/ihler-digital/logo.svg","logo_mork":"firma/ihler-digital/logo-mork.svg","sekundar":"#14161A","aksent":"#A8390B","advarsel":"#9A5000","bakgrunn":"#E7E8E3","flate":"#F2F2EE","tekst":"#14161A","mork_hoved":"#FF8A4C","mork_lys_flate":"#382B24","mork_dempet_tekst":"#9AA0A6","mork_ok":"#3DBE74","mork_feil":"#FF8A80","mork_advarsel":"#FFB35C","mork_bakgrunn":"#101214","mork_flate":"#181B1E","mork_tekst":"#E9E9E2","mork_aksent":"#FF8A4C","radius":"6","knapp":"avrundet","overskrift":"sans"}, // firmatemaet fra firma.json: innloggingen bruker det når installasjonen ikke har et standardtema (f.eks. den delte testbasen)
  reserveHoved: '#d8a691', // hovedfargen når firmafargen ikke kan brukes (bil-modus og mørk topp)
  demo: {"kode":"123456","roller":[{"navn":"Daglig leder","epost":"gm-demo-ihler-digital--leder@example.com"},{"navn":"Prosjektleder","epost":"gm-demo-ihler-digital--kontor@example.com"},{"navn":"Konsulent","epost":"gm-demo-ihler-digital--montor@example.com"},{"navn":"Trainee","epost":"gm-demo-ihler-digital--larling@example.com"}]}, // demoinnloggingen (rolleknapper) – bare i testbygget mot testbasen; tas bort fra dist/ekte
  tilbudDager: 14, // hvor mange dager et nytt tilbud gjelder
  tilbudTekst: 'Prisene gjelder oppsett og innføring slik det står over. Drift og lisens avtales for seg. Dette er et eksempeltilbud fra demoen.', // forslag til merknad på nye tilbud
});

// Avtaletypene, rollene og delene er data på serveren (firmaoppsettet), ikke her.
