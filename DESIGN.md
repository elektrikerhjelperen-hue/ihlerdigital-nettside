# Designbrief – ihlerdigital.no

## Hva research viste
Skjermbilder og tekst fra Panic, Teenage Engineering, Playdate, Lux (Halide) og Tapbots, Flexibits og The Browser Company.

- **Panic / Playdate:** tørr, konkret tekst («a new, tiny, yellow console with a crank») og én ting i enorm størrelse. Sjelden adjektiver.
- **Teenage Engineering:** et teknisk tegnespråk (strektegnede ikoner, små japanske spesifikasjoner) gjennomført så konsekvent at det blir identitet.
- **Lux:** produktet er helten, svart rundt, ingen pynt.
- **Tapbots:** én figur eier hele siden.
- **Flexibits / Browser Company:** ryddige, men lette å forveksle med hvem som helst. Det vi skal unngå.

Fellesnevner for de særegne: ett eget *system* hentet fra det de faktisk driver med, ikke en stil.

## Retning: femlederen er siden (fra 9.12.2026, jobb 1463)
Bygger på designpakken i `~/Apper-filer/Grunnmur/ihler-digital-design/` (README.md, tokens.json, logoer) og forsiden fra jobb 1381. Innholdet er det samme. Det nye er én bærende idé:

**De fem lederne går fra logoen og ned gjennom hele siden, hver del får sin egen avgrening, og alle fem ender i «Be om demo».** Vi forklarer det aldri i tekst (ingen L1/N/PE). Den som ser det, ser det.

- **Ryggraden.** Fem streker i venstre marg, i fast rekkefølge sort, brun, grå, blå, gul/grønn. De starter nøyaktig i logoens fem streker (samme bredde og avstand: `--b` og `--p` følger logoens mål 8 og 13 av høyde 64) og går gjennom topp og alle deler. CSS: klassen `.led` (variablene `--x`, `--b`, `--p`, `--inn` øverst i `style.css`).
- **Avgreninger.** Hver del har et koblingspunkt og en strek ut til etiketten: 01 første leder, 02 andre, 03 tredje, 04 fjerde, 05 (Elektrikerhjelpen) gul/grønn. Klassene `.k1`–`.k5` og `.gren`. På undersidene gjør `.akse` det samme for A, B, C, D.
- **Slutten.** I 06 Kontakt svinger alle fem inn i knappen med e-postadressen. Svingen er en liten SVG laget av `sving()` i `bygg.mjs`. Målene der må stemme med variablene i `style.css`.
- **Fargede flater.** På mørkt bånd får lederne fargene fra mørk logo. På gult bånd og på appsidenes fargede hoder er de i én farge, som den enfargede logoen.
- **Strøm.** Med skript er lederne svake til man ruller forbi. Da tennes de, avgreningen tegnes, og nederst lyser knappen opp. Uten skript, og ved «redusert bevegelse», står alt tent hele tiden.
- **Miniutgaven av verktøyet** (02 Skreddersydd) er sidens høydepunkt: besøkeren bytter mellom Standard og tre oppdiktede firmaer (Muffe & Bend, Vinkel & Vater, Lunt & Luftig), slår deler av og på, og ser som leder eller lærling. Farger, logo, ord, skjema og meny endrer seg. De seks punktene under krysses av etter hvert som de er prøvd. Alt dette virker uten skript (radioknapper, avkrysningsbokser og `:has()`); data og tekster ligger i `_bygg/mini.mjs`. Firmanavnene er sjekket mot Enhetsregisteret og merket som oppdiktet på siden. Ingen kundenavn, ingen personnavn, ingen tall som kan leses som løfter.
- **Typografi som bygning.** Tittelen fyller bredden (Big Shoulders 800), 01 er satt som en kursfortegnelse A–F, 03 har store tall, 04 er en spesifikasjon med mono-etiketter.
- **Forsiden** har samme deler og budskap som før: 01 Dette kan vi tilby, 02 Skreddersydd, 03 Slik går det til, 04 Trygghet, 05 Elektrikerhjelpen (gult bånd), 06 Kontakt. Alle «Be om demo» er `mailto:support@ihlerdigital.no?subject=Demo`. Ingen priser på siden.
- **Topp og bunn** er felles for alle sider: logo, meny (på telefon: logo over menyen, korte navn Tilbud, Slik, Elektriker, Demo på én linje) og mørk bunn med «Alle apper og personvern». Den tynne femlederlinja øverst er borte: femlederen brukes én gang per flate, og nå er den ryggraden.
- **Undersidene** (appsider, /apper/, personvern, 404) har samme ryggrad i margen i stedet for den stiplede akselinja, og avgreninger i stedet for aksebobler. Innholdet er urørt. `demo/` og `kontor/` er egne sider og bygges ikke herfra.

### Skript
`/skript.js` er eget, lokalt og uten rammeverk (ca. 5 kB). Det gjør tre ting: tenner lederne etter rulling, lar bryterne følge firmaet i miniutgaven, og tar én rolig runde gjennom firmaene første gang miniutgaven kommer til syne (stopper ved første trykk). Ingen sporing, ingen informasjonskapsler, ingen lagring, ingen nettverkskall. Dette sjekkes av `test-forside.mjs`. I hodet står i tillegg én fast linje som setter klassen `js` før første tegning, så lederne ikke blaffer. Laster ikke skriptet, er lederne svake og avgreningene skjult, men all tekst og miniutgaven virker som før. Uten `:has()` (eldre nettlesere) viser miniutgaven Standard fast.

### Forrige utgave: designpakken (9.12.2026, jobb 1381 og 1457)
Samme innhold, men som en ryddig standardside: femlederen som tynn linje øverst og som stor figur i hodet, seks kort i rutenett, og ingen skript.

### Tidligere retning: Arbeidstegningen (26.11–9.12.2026, jobb 660)
Forrige retning var et elektroskjema (fem ledere og samleskinne). Nå er siden tegnet som en **byggtegning** som passer alle fag: elektriker, tømrer, rørlegger og byggeplass. Elektro kan skimtes (det gule båndet til Elektrikerhjelpen, el-symboler i plantegningen), men dominerer ikke.

- **Fjellet** er kjennetegnet: Hallingskarvet som *snitt A–A* med høydekurver under, Folarskardnuten +1933 og Ål +440 som koter. Profilen tegnes ved lasting.
- **Akser:** én strek–prikk-akse i venstre marg gjennom hele siden. Hver seksjon har en akseboble (A, B, C …) som på en byggtegning.
- **Rutenett** (24 px) bak hodet og planseksjonen, som tegnepapir.
- **Plantegning i fire detaljer:** skann (punktsky) → mål (målsetting) → fag (el, rør, tømrer i samme tegning) → dokumentasjon (ark med tittelfelt og PDF).
- **Prosjektert = stiplet:** Prosjektmappa vises i en stiplet ramme med et stiplet snitt, fordi den ikke er bygget ennå. Bare konseptet, ingen skjermbilder eller funksjonslister.
- **Tittelfelt** nederst som på en arbeidstegning, med lenke til «Alle apper og personvern».

Forsiden handlet om planlegging og dokumentasjon for fagfolk og bedrifter: A plan, B Elektrikerhjelpen, C Prosjektmappa (kommer), D for bedrifter, E om oss, F kontakt. Menyen: Elektrikerhjelpen, Prosjektmappa, Kontakt. De andre appene (spill, Garasjen, Handlelista, Matplanlegger) har sidene sine på samme adresse som før, men vises bare på `/apper/`, som bare lenkes fra tittelfeltet.

Tonen er verkstedets: kort, tørr, konkret. Ingen «innovative løsninger». Tall og mål framfor adjektiver.

## Typografi (selvhostet, OFL)
- **Big Shoulders Display** – smal, høy, industriell. Bare store titler, versaler.
- **Schibsted Grotesk** – brødtekst. Tegnet for nordiske nyhetsmedier, kjenner æøå.
- **Martian Mono** (smal bredde) – målsetting, kursnummer, tegningsmerknader.

## Farger
Papir er kaldt tegnegrått, blekk nesten svart. Én merkefarge, oppmerkingsoransje, til strek (første høydekurve, skannestråle, PDF-stempel) og korte merknader, aldri brødtekst.
| Navn | Lys | Mørk |
|---|---|---|
| Papir | `#E7E8E3` | `#101214` |
| Blekk | `#14161A` | `#E9E9E2` |
| Merke (oransje) | `#A8390B` | `#FF8A4C` |
| Rør (blå) | `#1C5FAE` | `#6AA8F0` |

Elektrikerhjelpen har det signalgule båndet (`#FFC800`, svart tekst). Gult brukes bare som flate med svart tekst.

## Bevegelse
Rolig og med mening: lederne løper ned fra logoen ved lasting, tennes etter rulling, og miniutgaven bytter farger mykt. Ingenting blinker, og ingen tekst venter på en animasjon. Ved `prefers-reduced-motion` står alt ferdig og skriptet rører ingenting som beveger seg.

## Bygg
`_bygg/bygg.mjs` lager alle HTML-filene av `_bygg/data.mjs`, tegningene ligger i `_bygg/tegninger.mjs`. `node _bygg/bygg.mjs`.

Tester: `node _bygg/test-forside.mjs` (fast prøve for forsiden: bare det lokale skriptet, ingenting lastes utenfra, teksten står i HTML-en, ingen plassholdere, personnavn, pris eller «KI», mailto med emne Demo), `node _bygg/test-lenker.mjs` (alle gamle adresser, app-ads.txt og nedlastingslenkene mot `_bygg/lenker-grunnlinje.json`) og `node _bygg/test-sider.mjs [mappe]` (Chrome via playwright-core: vannrett rulling, alt-tekst, ødelagte bilder, kontrast, valgfritt skjermbilder). `node _bygg/skjermbilder.mjs <mappe>` tar skjermbilder i ekte Chrome (bredder, lys/mørk, uten skript, stor tekst). Teksten i personvern-artiklene leses fra den publiserte HTML-en og endres aldri av bygget.

## Ikke gjør
Skrive L1, L2, L3, N eller PE på siden, bytte rekkefølgen på lederne, eller bruke femlederen flere ganger på samme flate. Lilla/blå gradienter, glass-kort, Inter/systemfont, emoji-ikoner, like kort i rutenett, krem + serif + terrakotta, falske tall, falske kundesitater.
