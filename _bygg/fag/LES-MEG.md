# Fagsider på ihlerdigital.no (jobb 1667)

Én fil per side her (`<navn>.mjs`). `node _bygg/bygg.mjs` lager `/<sti>/index.html`, legger lenke til siden under «Fagsider» på appsiden, og oppdaterer `sitemap.xml`.

Felter (alle må finnes): `sti` (uten skråstrek foran/bak, f.eks. `elektrikerhjelpen/vatromssoner`), `kort` (navn i lenker og brødsmule), `tittel` (`<title>`, under ca. 60 tegn), `beskrivelse` (under ca. 155 tegn), `h1`, `oppdatert` (ÅÅÅÅ-MM-DD), `ingress`, `kropp` (HTML: h2, h3, p, ul), `app` (`elektrikerhjelpen` eller `firmaverktoy`).
Valgfritt: `publisert`, `appTittel`, `appTekst` (avslutningen med butikklenker eller «Prøv verktøyet»).

Regler: fagtall bare med henvisning til NEK 400:2026 (punktnummer) og bare det som står i `~/Apper-filer/Elektrikerhjelpen/REGELBOK-PRAKSIS.md` eller er bekreftet i fagbiblioteket. Ingen sitater fra NEK eller Montørhåndboka, bare egne ord. Tall utenfor NEK merkes «praksis, ikke krav i NEK». Ingen priser, løfter eller kundenavn. Skriv «AI», aldri «KI». Følg `~/Morgenbrief/jobber/regler/design.md` (ingen tabeller i versaler, ingen pynt).
