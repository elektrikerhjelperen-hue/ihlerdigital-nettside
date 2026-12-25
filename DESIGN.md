# Designbrief – ihlerdigital.no

## Hva research viste
Skjermbilder og tekst fra Panic, Teenage Engineering, Playdate, Lux (Halide) og Tapbots, Flexibits og The Browser Company.

- **Panic / Playdate:** tørr, konkret tekst («a new, tiny, yellow console with a crank») og én ting i enorm størrelse. Sjelden adjektiver.
- **Teenage Engineering:** et teknisk tegnespråk (strektegnede ikoner, små japanske spesifikasjoner) gjennomført så konsekvent at det blir identitet.
- **Lux:** produktet er helten, svart rundt, ingen pynt.
- **Tapbots:** én figur eier hele siden.
- **Flexibits / Browser Company:** ryddige, men lette å forveksle med hvem som helst. Det vi skal unngå.

Fellesnevner for de særegne: ett eget *system* hentet fra det de faktisk driver med, ikke en stil.

## Forsiden nå: MotionSites-forslaget (Kristians valg 16.12.2026 kl. 12:24, jobb 1846)
Forsiden (`index.html`) er forslaget fra `/forhandsvisning/motionsites/` (jobb 1801). Filene ligger i `forside/` (`ms.css`, `ms.js`, `bilder/`); den gamle forhåndsvisningsadressen sender videre til `/`. Tittel, beskrivelse og delingsbilde er som før, og siden har kanonisk adresse. Ankrene som de andre sidene lenker til (`/#startpakken`, `/#slik`, `/#elektrikerhjelpen`) finnes, og Elektrikerhjelpen-delen med App Store og Google Play er tatt med fra den gamle forsiden. Undersidene bruker fortsatt `style.css` + `taste.css`. `test-forside.mjs` prøver den nye forsiden; `test-prov.mjs` prøver den kompakte prøveutgaven på den gamle.

**Bildene på forsiden (jobb 2101):** ekte skjermbilder fra verktøyet med det oppdiktede demofirmaet **Kvernstua Elektro AS** (eget husmerke med lys i vinduet, marineblå; ingen treff i Brønnøysund eller på nett 19.12.2026). Firmaet og logoen ligger i `_bygg/demofirma/`; `node _bygg/forside-bilder.mjs` lager det på testbasen (oppå `firmaer/ditt-firma`, en vanlig mandag i januar), tar bildene i Chrome med 3x oppløsning, skriver webp-filene og rydder firmaet bort. Demo-merket skjules i bildene. Ingen falsk telefonramme: skjermbildet har selv runde hjørner, og bokser som klipper bilder har `clip-path` (Safari). `test-forside.mjs` stopper ramme, klipping uten `clip-path` og de gamle «Deres firma»-bildene.

**Den gamle forsiden** (Taste Skill, under) ligger urørt på `/forhandsvisning/gammel-forside/` med noindex og ingen lenker inn. Den bruker de samme filene i roten som før (`style.css`, `taste.css`, `taste.js`, `prov/`).

**Bytte tilbake med én commit:** `git revert <commit-en «Ny forside … (jobb 1846)»>` og push. Det flytter `index.html` tilbake, fjerner noindex-linja og setter testene tilbake. For hånd: kopier `forhandsvisning/gammel-forside/index.html` til `index.html`, slett linja `<meta name="robots" content="noindex, nofollow">`, sett `test-forside.mjs` og `test-prov.mjs` tilbake til versjonen før jobb 1846, og kjør `node _bygg/sitemap.mjs`.

## Tekst (jobb 2128, 19.12.2026)
- Siden lover bare det som finnes i verktøyet (sjekk `~/Apper-filer/Grunnmur/MODULKATALOG.md`). Valgfrie moduler heter «Tillegg» på /prov/; det som ikke finnes, står ikke på siden. `test-forside.mjs` og `test-prov.mjs` stopper de gamle løftene (faste svar, AI-utkast, «Kan bygges»).
- Titler beskriver hva ting er («Servicebok for bilen»), ikke slagord. Flertall: «laget av elektrikere».
- Appsidene: App Store-lenke så snart appen er ute (`store` i `data.mjs`) og ny linje i `lenker-grunnlinje.json`. Prosjektmappa bruker App Store-bildene, men ikke bilde 7 og 8 (kundelogo).
- `og.jpg` er et skjermbilde av forsidens topp (1200 × 630). Ta nytt når toppen endres.

## Utseende for undersidene og den gamle forsiden: Taste Skill (Kristians valg 12.12.2026, jobb 1628/1630/1631)
Forsiden og /prov/ er håndskrevne (`index.html`, `prov/index.html`) og bygges ikke av `_bygg/bygg.mjs`; `taste.css` og `taste.js` ligger i roten, bildene i `bilder/forside/`. Alle sider bruker `style.css` + `taste.css`, så meny og bunn er like overalt. Det betyr:
- Én seksjon per skjerm, hero alene på første skjerm med ekte skjermbilder av kalenderen og telefonen, lik venstre og høyre kant.
- Overskrifter i Schibsted Grotesk vekt 500 med stram sporing; små etiketter i vanlig skrift (ingen versaler).
- Mørk grangrønn som eneste farge, lys og mørk følger enheten. Ingen harde skygger.
- Bevegelse: hero kommer inn ved lasting og ett avsnitt der ordene tennes ved rulling; små hover-effekter. Alt av når enheten ber om redusert bevegelse.
- Telefonlinje med «Be om demo» nederst på telefon etter heroen.
- Under «Fagmannens brev» og eldre avsnitt står historikk; der det er uenig, gjelder dette avsnittet.
- `test-forside.mjs` og `test-prov.mjs` forventer to skript på forsiden (`/prov/prov.js`, `/taste.js`) og tre på /prov/ (også `/skript.js`).

## Firmasiden: /forhandsvisning/firma/ (jobb 2794, 25.12.2026 – skjult, noindex)
Tegnet i jobb 2784. Forsidens skrifter og form, men følger lys og mørk. Teksten står i `_bygg/firmaside/bygg.mjs`. Løfter som ikke holder, står i `_bygg/firmaside/lofter.json` og får merket «Kommer»: slett linja når noe er ferdig, og bygg på nytt. Prøve: `node _bygg/firmaside/test.mjs [bildemappe] [--live]`. Er demosidene bygget om: `node _bygg/firmaside/bilder.mjs`.

## Forhåndsvisning: «En arbeidsdag» (jobb 1774, 15.12.2026 – ikke på forsiden ennå)
`/forhandsvisning/wow/` er en kopi av forsiden (noindex) med én ny del etter heroen: en scene som står fast mens man ruller, der ekte skjermbilder fra verktøyet (demofirmaet «Ditt Firma AS» på testbasen, oppdiktede data) byttes på PC-en og telefonen i seks steg: kontoret legger inn jobben, den ligger på montørens telefon, sjekkliste og bilde, tilbudet snakkes inn, kunden godtar, kontoret ser det.
- Filer: `forhandsvisning/wow/wow.js` (stegene står øverst i `STEG`: bilde, utsnitt for PC og smal skjerm, ring), `wow.css`, `bilder/`. Rullingen kapres ikke; bare transform og opacity endres. Bildene hentes først når besøkeren begynner å rulle.
- Uten skript, ved redusert bevegelse, i eldre nettlesere og på svært lave skjermer står stegene under hverandre med bilde og tekst.
- Nye skjermbilder: `~/Apper/Grunnmur/test/e2e/wow-bilder.mjs` (ikke i git) → `~/Apper-filer/ihlerdigital-nettside-filer/wow/raa/` med INDEKS.md (koordinater). Film og stillbilder: `node _bygg/wow-film.mjs <mappe>`. Måling: `node _bygg/wow-maal.mjs <mappe>` (må kjøres med vindu; skriptene ruller med `behavior:'instant'` fordi siden har myk rulling).
- Skal den inn på forsiden: flytt delen og `wow.css`/`wow.js` til roten, og oppdater `test-forside.mjs` (tre skript). Skjermbildene viser oppdiktede priser i et kundetilbud; forsiden har ellers ingen pristall.

## Utseende: «Fagmannens brev» (fra 10.12.2026, jobb 1548/1550)
Kristian valgte forslag 3 (fasit: `~/Apper-filer/Grunnmur/ihler-digital-design/stilvalg/forslag-3.png`, `VALG.md`). Dette er nå Ihler Digitals utseende på nett; logoen (femlederen) er uendret.
- **Skrift:** Source Serif 4 (vanlig vekt) i overskrifter, Schibsted Grotesk ellers. Ingen versaler, smal skrift eller skrivemaskinskrift.
- **Farger:** hvitt ark, lys grågrønn flate, mørk grangrønn (`--merke`/`--gran`) som eneste farge. Lys og mørk følger enheten; kontrast minst 4,5:1.
- **Stilarket:** `style.css` har strukturen først og utseendet nederst (overstyringer med `html:root`, som holder samme tyngde som de gamle velgerne). Undersidene (appsider, /apper/, personvern, 404) har samme topp, bunn, skrift og farger; ett grønt bånd i stedet for én farge per app.
- **Kalenderen i verktøyet** er nesten uten farge: planlagt hvit, pågår mørk, til godkjenning ramme i firmafargen, ferdig grå med hake.
- Borte: nummer i margen, hjørnemerker, rutenett, fargestripe øverst, stilvelger (`?stil=`). `test-forside.mjs` stopper dem hvis de kommer tilbake.
- Det som står under «Retning: marg og merker» og eldre avsnitt om utseende er historikk; innhold, rekkefølge og prøveutgavens funksjon er som beskrevet.

## Historikk – Retning: marg og merker (fra 9.12.2026, jobb 1471)
Bygger på designpakken i `~/Apper-filer/Grunnmur/ihler-digital-design/` (README.md, tokens.json, logoer) og forsiden fra jobb 1381 og 1463. Innhold, typografi og oppsett er som i 1463. Ryggraden (fem ledere i venstre marg) er tatt bort: den ga for mye elektriker-preg. **Femlederen er logo og én liten detalj, ikke bærende motiv.**

Den bærende ideen nå er hentet fra data og utvikling: **siden er satt opp som et ark i et tegneprogram.**

- **Nummer i margen.** Hver del har et mono-nummer, 01 til 06. På PC står det i venstre marg og følger med ned gjennom delen (CSS `position:sticky`, klassen `.marg`), så man alltid ser hvor man er. På telefon står det i merket over overskriften («01 / 06»).
- **Merker.** Over hver del går en tynn linje med små hjørnemerker i endene, så nummer og navn (`.merke`). Linja tegnes fra venstre når delen kommer til syne.
- **Rutenett.** Svakt rutenett på 24 px bak hodet, tonet ut oppe og nede.
- **Kompakt utgave av prøveutgaven** (02 Skreddersydd) er sidens midtpunkt: firmanavn, fag og farge, kalenderen på kontoret og på telefonen side om side, brytere for delene og «Prøv hele verktøyet». Det er samme skript og stilark som på /prov/ (`provKompakt` i `_bygg/prov.mjs`), ikke en egen demo. Miniutgaven fra jobb 1463 er tatt ut (jobb 1491).
- **Brytere** er vanlige av/på-brytere med rette kanter (ikke sikringer).
- **Femlederen** finnes i logoen og som en tynn stripe helt øverst på siden (3 px, logoens rekkefølge). Ikke andre steder.
- **Typografi som bygning.** Tittelen fyller bredden (Big Shoulders 800), 01 er en liste A–F, 03 har store tall, 04 er en spesifikasjon med mono-etiketter.
- **Forsiden** har samme deler og budskap som før: 01 Dette kan vi tilby, 02 Skreddersydd, 03 Slik går det til, 04 Trygghet, 05 Elektrikerhjelpen (gult bånd), 06 Kontakt. Alle «Be om demo» er `mailto:support@ihlerdigital.no?subject=Demo`. Ingen priser på siden.
- **Topp og bunn** er felles for alle sider: logo, meny (på telefon: logo over menyen, korte navn Tilbud, Slik, Elektriker, Demo på én linje) og mørk bunn med «Alle apper og personvern».
- **Undersidene** (appsider, /apper/, personvern, 404) har samme marg. På PC står et nummer i margen ved hver hovedoverskrift (`.akse`). Innholdet er urørt. `demo/` og `kontor/` er egne sider og bygges ikke herfra.

### Prøveutgaven på /prov/ (jobb 1480)
Sidens viktigste salgsverktøy. Forsiden har en kompakt utgave av den samme og lenker hit med «Prøv hele verktøyet» (firmanavn, fag og farge følger med i adressen etter #).

Runde 2 (jobb 1491): **kalenderen er hovedsaken** på begge skjermene (uke med alle ansatte på kontoret, den samme uka på telefonen). Resten nås fra kalenderen og jobben. Skjermene er tegnet etter de ekte skjermbildene i `demo/grunnmur/`: mørk topplinje med meny, farge per ansatt, avtaletyper med ikon, Dag/Uke, kundekort med jobber, dokumenter og bilder, tilbud og PDF som hvitt ark med firmahode. Ansatte heter rolleord og kunder er «type, adresse» (ingen personnavn, heller ikke oppdiktede), og tilbud har linjer uten pristall. «Tilpass» har fire faner: deler (det som finnes i MODULKATALOG.md, og «kan bygges» stiplet), utseende og ord, skjemafelt, roller. Hver skjerm har sin egen velger for hvem som ser på.

- **Deres firma med en gang.** Tittelen er «Verktøyet til» + firmanavnet på en flate i firmafargen. Besøkeren skriver navnet, velger fag (seks) og farge (åtte + egen). Navn, initialer, farger, ord, jobber, skjema og rolleord byttes overalt med en gang. Det som skrives, blir i minnet på siden.
- **Scenen** er et mørkt bånd («produktet er helten»): kontoret på PC til venstre, telefonen til høyre. Under 900 px vises én om gangen med en veksler, og fanen får en prikk når noe har skjedd på den skjulte skjermen.
- **De to henger sammen.** Flytt en jobb i kalenderen på kontoret (dra med mus, trykk jobb og dag, eller piltaster) → den flytter seg i kalenderen på telefonen. Start og Fullfør på telefonen → jobben skifter tilstand i kalenderen på kontoret, og skjemaet ligger til godkjenning. Godkjenn på kontoret (eller på lederens telefon) → «Godkjent» hos den som gjorde jobben. Notat, bilder, signatur og materialer fra telefonen står på jobben og på kunden. En liten lapp i firmafargen går fra den ene skjermen til den andre, så øyet kan følge det. Statuslinja under sier hva som skjedde.
- **«Vis meg en arbeidsdag»** spiller de samme handlingene rolig i fem steg (ca. et halvt minutt) med bildetekst. Første trykk eller tast tar over.
- **Ærlighet.** Deler som finnes (tavle, tilbud med tale, skjema med godkjenning, bilder og PDF, materialliste, Tripletex, bil-modus, avvik, oversikt) kan slås av og på. Deler som ikke finnes (forespørsler, AI-utkast, påminnelser) står under «Kan bygges», er av fra start og er merket «Kan bygges» der de vises. `test-prov.mjs` har lista og stopper bygget hvis noe annet står som ferdig. Alt av data er oppdiktet. Ingen priser.
- **«Send oss dette oppsettet»** viser teksten først, og åpner så e-post til support med emne Demo og samme tekst. Bare oppsettet er med: firma, fag, farge, ord, deler, skjemafelt og roller.
- **Uten skript** vises to bilder (`prov/bilder/`, lages av `_bygg/prov-bilder.mjs`) og «Be om demo». Startbildet står ferdig i HTML-en: bygget kjører første del av `prov/prov.js` i Node.
- Filer: `_bygg/prov.mjs` (siden), `prov/prov.js` (data, tegning og oppførsel, ingen nettverkskall, ingen lagring), `prov/prov.css`. Prøve: `node _bygg/test-prov.mjs`. Film: `node _bygg/prov-film.mjs <mappe>`. Skjermbilder til gjennomsyn: `node _bygg/prov-skjermbilder.mjs <mappe>`.

### Skript
`/skript.js` er eget, lokalt og uten rammeverk. Det lar deler tre rolig fram ved rulling. Prøveutgaven har sitt eget skript, `/prov/prov.js`, som også lastes på forsiden. Ingen sporing, ingen informasjonskapsler, ingen lagring, ingen nettverkskall. Dette sjekkes av `test-forside.mjs` og `test-prov.mjs`.

### Forrige utgave: ryggraden (9.12.2026, jobb 1463)
De fem lederne gikk fra logoen ned gjennom hele siden, med avgrening til hver del, og svingte inn i demoknappen. Kristian likte resten av siden, men ledningene ble for mye elektro. Tatt bort samme dag.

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
Rolig og med mening: tittelen stiger ved lasting, merkelinjene tegnes og radene trer fram ved rulling, og prøveutgaven bytter farger mykt. Ingenting blinker, og ingen tekst venter på en animasjon. Ved `prefers-reduced-motion` står alt ferdig og skriptet skjuler ingenting.

## Bygg
`_bygg/bygg.mjs` lager alle HTML-filene av `_bygg/data.mjs`, tegningene ligger i `_bygg/tegninger.mjs`. `node _bygg/bygg.mjs`.

Tester: `node _bygg/test-prov.mjs` (prøveutgaven på /prov/: se over), `node _bygg/test-forside.mjs` (fast prøve for forsiden: bare det lokale skriptet, ingen innebygde skript, ingen ryggrad, ingenting lastes utenfra, teksten står i HTML-en, ingen plassholdere, personnavn, pris eller «KI», mailto med emne Demo), `node _bygg/test-lenker.mjs` (alle gamle adresser, app-ads.txt og nedlastingslenkene mot `_bygg/lenker-grunnlinje.json`) og `node _bygg/test-sider.mjs [mappe]` (Chrome via playwright-core: vannrett rulling, alt-tekst, ødelagte bilder, kontrast, valgfritt skjermbilder). `node _bygg/skjermbilder.mjs <mappe>` tar skjermbilder i ekte Chrome (bredder, lys/mørk, uten skript, stor tekst). Teksten i personvern-artiklene leses fra den publiserte HTML-en og endres aldri av bygget.

## Ikke gjør
Bruke femlederen som gjennomgående motiv (ledninger nedover siden, avgreninger, «strøm»): den er logo og en tynn stripe øverst. Skrive L1, L2, L3, N eller PE på siden eller bytte rekkefølgen på fargene. Brytere som ser ut som sikringer, og elektroord utenfor Elektrikerhjelpen-delen. Lilla/blå gradienter, glass-kort, Inter/systemfont, emoji-ikoner, like kort i rutenett, krem + serif + terrakotta, falske tall, falske kundesitater.

## Tekst (jobb 1477)
- Kort, tørt og konkret, «dere/deres» hele veien. Ingen slagord, ingen «ikke X, men Y», ingen engelske ord, ingen kodeaktig tekst (små bokstaver som data, fargekoder).
- Menyen har hele navn: Tjenester · Slik jobber vi · Elektrikerhjelpen · Be om demo. Aldri forkortelser; på telefon (under 640 px) tas Elektrikerhjelpen ut av menyen i stedet.
- Ikke lov noe som ikke er bestemt eller i drift (binding, «gjennomprøvd», virker uten dekning). `test-forside.mjs` stopper disse.

## Forhåndsvisningen «MotionSites-forsøket» (jobb 1801, 15.12.2026)
`/forhandsvisning/motionsites/` var et forsøk Kristian ba om (noindex); fra 16.12.2026 er det forsiden, og filene ligger i `forside/` (se øverst): en ny forside bygget etter metoden i MotionSites-skillen (velg forbilde, plan, bygg, skjermbilde, rett) med «Orvante Agency» som forbilde. Våre skrifter, farger, tekster og skjermbilder; ingen av skillens bilder eller videoer, ingen eksterne filer.
- Filer: `forhandsvisning/motionsites/index.html`, `ms.css`, `ms.js`, `bilder/`. Bare lys utgave. Simulatoren er ikke med (lenke til `/prov/`).
- Bilder og film: `node _bygg/ms-film.mjs <mappe> <navn> <sti> [--film] [--rolig]`. Måling: `node _bygg/ms-ytelse.mjs <mappe> <antall> <sti> ...` (`wow-ytelse.mjs` henger mot lokal server fordi `spawnSync` stopper serveren i samme prosess).
- Vurderingen står i `~/Apper-filer/ihlerdigital-nettside-filer/motionsites-forsok/SAMMENLIGNING.md`. Regelen i `regler/design.md` om ikke å bruke motionsites.ai gjelder fortsatt for alt annet.
