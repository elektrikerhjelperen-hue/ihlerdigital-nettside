#!/usr/bin/env node
// Bygger alle sidene. Kjør fra hvor som helst: node _bygg/bygg.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import { firma, apper } from './data.mjs';
import { TRINN, trinnSvg, SNITT } from './tegninger.mjs';
import { provSide, provKompakt, PROV_HODE } from './prov.mjs';

const ROT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const les = (p) => fs.readFileSync(path.join(ROT, p), 'utf8');
const skriv = (p, s) => { fs.mkdirSync(path.dirname(path.join(ROT, p)), { recursive: true }); fs.writeFileSync(path.join(ROT, p), s); };
const finnes = (p) => fs.existsSync(path.join(ROT, p));
const mal = JSON.parse(les('_bygg/bildemal.json'));
const e = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const a = Object.fromEntries(apper.map((x) => [x.slug, x]));
const EH = a.elektrikerhjelpen;
const DEMO = `mailto:${firma.epost}?subject=Demo`;
const post = (emne) => `mailto:${firma.epost}?subject=${encodeURIComponent(emne)}`;

// Sider som bare har personvern (ingen egen appside i data.mjs).
const BARE_PERSONVERN = [{ slug: 'matplanlegger', navn: 'Matplanlegger', nr: '801' }];

// ---- Felles deler ----------------------------------------------------------
const HODE = (o) => `<!doctype html>
<html lang="nb">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${e(o.tittel)}</title>
<meta name="description" content="${e(o.beskrivelse)}">
<meta name="color-scheme" content="light dark">
<meta name="theme-color" media="(prefers-color-scheme: light)" content="#e7e8e3">
<meta name="theme-color" media="(prefers-color-scheme: dark)" content="#101214">
<meta property="og:title" content="${e(o.tittel)}">
<meta property="og:description" content="${e(o.beskrivelse)}">
<meta property="og:type" content="website">
<meta property="og:locale" content="nb_NO">
<meta property="og:image" content="https://ihlerdigital.no/og.jpg">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="preload" href="/fonter/sourceserif.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/fonter/schibsted.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/style.css">${o.stil ? `\n<style>${o.stil}</style>` : ''}
<script src="/skript.js" defer></script>${o.ekstra ? '\n' + o.ekstra : ''}
</head>
<body class="${o.klasse || ''}">
<a class="hopp" href="#innhold">Hopp til innholdet</a>
<header class="topp">
<a class="logo" href="/" aria-label="Ihler Digital, til forsiden"><picture><source srcset="/bilder/merke/logo-mork.svg" media="(prefers-color-scheme: dark)"><img src="/bilder/merke/logo-lys.svg" alt="" width="211" height="32"></picture></a>
<nav aria-label="Hovedmeny"><a href="/#startpakken">Tjenester</a><a href="/#slik">Slik jobber vi</a><a class="n-eh" href="/#elektrikerhjelpen">Elektrikerhjelpen</a><a class="knapp-merke" href="${DEMO}">Be om demo</a></nav>
</header>
`;

// Felles bunn (designpakken, jobb 1381). Argumentet er beholdt fra arbeidstegningen, men brukes ikke lenger.
const FOT = () => `<footer class="fot">
<div class="fot-inn">
<picture><source srcset="/bilder/merke/logo-mork.svg" media="(prefers-color-scheme: dark)"><img src="/bilder/merke/logo-lys.svg" alt="Ihler Digital" width="158" height="24" loading="lazy"></picture>
<p class="etikett">Ål · Hallingdal · Org.nr&nbsp;${firma.orgnr.replace(/(\d{3})(?=\d)/g, '$1&nbsp;')}</p>
<nav aria-label="Bunnmeny"><a href="/apper/">Alle apper og personvern</a><a href="mailto:${firma.epost}">${firma.epost}</a></nav>
</div>
</footer>
</body>
</html>
`;

function bilde(slug, navn, alt, sizes, lazy = true) {
  const r = mal[slug][navn];
  const b = (x) => `/bilder/${slug}/${navn}-360.${x} 360w,/bilder/${slug}/${navn}-720.${x} 720w`;
  return `<picture><source type="image/avif" srcset="${b('avif')}" sizes="${sizes}"><source type="image/webp" srcset="${b('webp')}" sizes="${sizes}"><img src="/bilder/${slug}/${navn}-720.webp" alt="${e(alt)}" width="720" height="${Math.round(720 * r)}"${lazy ? ' loading="lazy" decoding="async"' : ' fetchpriority="high"'}></picture>`;
}
const telefon = (ap, i, sizes, lazy, ekstra = '') => `<figure class="telefon ${ekstra}"><div class="ramme">${bilde(ap.slug, ap.bilder[i][0], ap.bilder[i][1], sizes, lazy)}</div><figcaption class="maalstrek"><span>${ap.bilder[i][2]}</span></figcaption></figure>`;
const ikon = (ap, s) => `<picture class="ikon"><source type="image/avif" srcset="/ikoner/${ap.slug}-128.avif 1x,/ikoner/${ap.slug}-320.avif 2x"><img src="/ikoner/${ap.slug}-320.webp" alt="" width="${s}" height="${s}" loading="lazy" decoding="async"></picture>`;
const storeKnapper = (ap) => ap.store ? `<a class="knapp" href="${ap.store}">Hent i App Store</a>${ap.play ? `<a class="knapp" href="${ap.play}">Hent på Google Play</a>` : ''}` : `<span class="merkelapp">${ap.kommer ? 'Kommer' : 'Under arbeid'}</span>`;
const navnH = (ap) => ap.deler.map((x) => `<span>${x}</span>`).join(' ');
// Nummer i margen ved hver overskrift på undersidene (jobb 1471; før: avgrening fra ryggraden).
const akse = () => '';
const abonnement = (ap) => ap.abonnement ? `<dl class="abo">${ap.abonnement.map(([n, t]) => `<div><dt>${n}</dt><dd>${t}</dd></div>`).join('')}</dl>` : '';

// ---- Forsiden (designpakken, jobb 1381; løftet i jobb 1463; uten ledninger fra jobb 1471) ----
// Utseendet «Fagmannens brev» (jobb 1550). Hver del har en liten etikett over overskriften. En kompakt utgave av prøveutgaven (prov.mjs) er midtpunktet. «vis» = fases rolig inn ved rulling.
const TILBUD = [
  ['A', 'Oversikt over jobbene', 'Kalender, kunder, jobber og dokumenter på ett sted. Alle ser hvem som skal hvor, og hva som er gjort.'],
  ['B', 'Tilbud og skjema', 'Deres tilbudsmal og skjemaer, med bilder og signatur. Kunden får en ryddig PDF.'],
  ['C', 'AI der det sparer tid', 'Snakk inn et notat eller et tilbud i stedet for å skrive. Dere ser over før noe sendes.'],
  ['D', 'E-post og forespørsler', 'Forespørsler fra kunder samlet på ett sted, med faste svar dere kan bruke om igjen.'],
  ['E', 'Kobling til det dere har fra før', 'Slipp å føre ting to ganger. Vi kobler verktøyet til regnskapet, for eksempel Tripletex. Andre systemer ser vi på sammen.'],
  ['F', 'Telefon og PC', 'Samme innhold ute på jobb og inne på kontoret.'],
];
const TILPASS = [
  ['utseende', 'Utseende', 'Logo, farger og navn. Det ser ut som deres eget verktøy.'],
  ['skjema', 'Skjemaer og maler', 'Sjekklister, tilbud og rapporter slik dere allerede skriver dem.'],
  ['ord', 'Ordene dere bruker', 'Oppdrag, jobb eller prosjekt. Dere velger hva ting skal hete.'],
  ['rolle', 'Roller og tilganger', 'Hvem som ser hva, fra lærling til daglig leder.'],
  ['deler', 'Hvilke deler som er med', 'Dere velger hvilke deler som skal være med.'],
  ['egen', 'Egne funksjoner', 'Trenger faget deres noe spesielt, bygger vi det.'],
];
// Påstandene sjekket i jobb 1381: firmaene kan ikke hente ut alt selv ennå (eksport er planlagt), derfor «vi leverer dem ut».
// Jobb 1477: ingen «ingen binding» (vilkår er ikke bestemt) og ingen «gjennomprøvd» (ingen firma er i drift ennå).
// Jobb 1583: hvordan vi tilpasser, og ett eksempel (tale-retting, jobb 1485). Ingen pris, ingen kundenavn.
const PROSESS = [
  ['Vi går gjennom arbeidsdagen', 'Vi setter oss ned med dere og går gjennom en vanlig dag: hvem som gjør hva, og hvor tid og papir går med i dag.'],
  ['Vi setter det opp etter den', 'Felter, skjemaer, ord og arbeidsflyt tilpasses slik dere faktisk jobber.'],
  ['Vi kobler på systemene dere har', 'Dere slipper å føre ting to ganger. Regnskap i Tripletex har vi laget kobling til. Andre systemer ser vi på sammen.'],
  ['Vi justerer etter at dere har tatt det i bruk', 'Etter noen uker går vi gjennom hva som fungerer og hva som mangler, og retter.'],
];
const STEG = [
  ['Dere sender en e-post', 'Firmanavn og hva dere driver med. Mer trenger vi ikke for å starte.'],
  ['Dere får en demo å prøve', 'Med deres navn og farger, og eksempeldata.'],
  ['Vi tilpasser sammen', 'Dere svarer på et kort skjema om hvordan dere jobber, og sier hva som mangler. Vi retter.'],
  ['Dere tar det i bruk', 'Egen innlogging for alle ansatte.'],
];
const TRYGG = [
  ['Egne data', 'Hvert firma har sine egne data. Ingen andre firmaer ser dem.'],
  ['Dere eier dataene', 'Vi leverer dem ut når dere ber om det.'],
  ['Egen innlogging', 'Hver ansatt logger inn selv. Dere styrer hvem som ser hva.'],
  ['Avtale', 'Vi skriver databehandleravtale før dere tar verktøyet i bruk.'],
];
const ehBilde = (i) => `<div class="ramme">${bilde('elektrikerhjelpen', EH.bilder[i][0], EH.bilder[i][1], '(min-width: 900px) 200px, 38vw', true)}</div>`;
// Merket over en del: nummer og navn. Nummeret står også i margen på PC (.marg), der det følger med ned gjennom delen.
const merke = (nr, navn) => `<p class="etikett">${navn}</p>`;
const marg = () => '';

const forside = HODE({ tittel: 'Ihler Digital – prosjekteringsverktøy for håndverksbedrifter', beskrivelse: 'Kalender, kunder, tilbud og skjema i én app og én nettside, satt opp med firmaets logo, skjemaer og måte å jobbe på. Ihler Digital, Ål i Hallingdal.', klasse: 'hjem', ekstra: PROV_HODE }) + `<main id="innhold" class="f ark" style="--ant:' / 06'">
<section class="f-helt" aria-labelledby="h1">
<p class="etikett">Prosjekteringsverktøy <span class="nb">· app og nettside</span></p>
<h1 id="h1"><span>Verktøyet</span> <span>firmaet deres</span> <span>mangler</span></h1>
<div class="f-helt-rad">
<p class="f-ingress">Kalender, kunder, tilbud og skjema i én app og én nettside. Vi setter det opp med deres logo, skjemaer og måte å jobbe på.</p>
<p class="f-valg"><a class="knapp-merke" href="${DEMO}">Be om demo på e-post</a><a class="f-lenke" href="#startpakken">Se hva vi kan lage</a></p>
<p class="f-epost">Eller skriv til <b>support@ihlerdigital.no</b></p>
</div>
<img class="f-helt-bilde" src="/prov/bilder/kontor.webp" alt="Kalenderen på kontoret, hentet fra prøveutgaven: uka med ansatte og jobbene deres, dag for dag." width="1200" height="983" loading="lazy" decoding="async">
</section>
<section class="f-tilbud" id="startpakken" aria-labelledby="h-tilbud">
${marg('01')}
<div class="f-hode">${merke('01', 'Dette kan vi tilby')}<h2 id="h-tilbud">Bygget rundt måten dere jobber på</h2><p>Vi starter med det dere bruker mest tid på i dag, og bygger videre derfra.</p></div>
<ol class="f-kurs">
${TILBUD.map(([b, t, x], i) => `<li class="vis" style="--i:${i % 3}"><b aria-hidden="true">${b}</b><h3>${t}</h3><p>${x}</p></li>`).join('\n')}
</ol>
</section>
<section class="f-skredder prov p-kompakt" id="skreddersydd" aria-labelledby="h-tilpass">
${marg('02')}
<div class="f-hode">${merke('02', 'Skreddersydd')}<h2 id="h-tilpass"><span>Deres navn.</span> <span>Deres farger.</span> <span>Deres skjemaer.</span></h2><p>Alle starter med den samme startpakken. Så tilpasser vi den til firmaet. Prøv selv: skriv firmanavnet, og flytt en jobb i kalenderen.</p></div>
${provKompakt({ DEMO })}
<p class="p-merknad">Dette er et utvalg. Oppsettet til hvert firma lager vi sammen med dere.</p>
<ul class="f-punkter">
${TILPASS.map(([k, t, x]) => `<li class="p-${k}"><h3>${t}</h3><p>${x}</p></li>`).join('\n')}
</ul>
</section>
<section class="f-data f-tilpass" id="tilpasning" aria-labelledby="h-tilpasning">
<div class="f-hode"><p class="etikett">Slik tilpasser vi</p><h2 id="h-tilpasning">Vi tilpasser verktøyet til arbeidsdagen deres</h2><p>Verktøyet er satt sammen av ferdige deler som vi har testet: kalender, kunder, tilbud, skjema og innlogging. Det gjør at dere kommer raskere i gang, og at det er færre feil. Det som er spesielt for dere, bygger vi på toppen.</p></div>
<dl class="f-trygg">
${PROSESS.map(([t, x], i) => `<div class="vis" style="--i:${i}"><dt>${t}</dt><dd>${x}</dd></div>`).join('\n')}
</dl>
<div class="f-eksempel"><h3>Et eksempel: adresser som blir hørt feil</h3><p>De ansatte i et firma snakker inn tilbud fra bilen, og talen hører gatenavn og kundenavn feil. Vi laget en kontroll i nettversjonen. Finnes ikke adressen, foreslår verktøyet en ekte adresse fra Kartverket. Ligner navnet på en kunde firmaet har fra før, foreslås den kunden. Ingenting byttes før den ansatte trykker på forslaget.</p></div>
</section>
<section class="f-mork" id="slik" aria-labelledby="h-slik">
${marg('03')}
<div class="f-hode">${merke('03', 'Slik går det til')}<h2 id="h-slik">Fra første e-post til ferdig verktøy</h2></div>
<ol class="f-steg">
${STEG.map(([t, x], i) => `<li class="vis" style="--i:${i}"><b class="f-nr" aria-hidden="true">${i + 1}</b><h3>${t}</h3><p>${x}</p></li>`).join('\n')}
</ol>
<p class="f-pris">Pris får dere på e-post.</p>
</section>
<section class="f-data" id="data" aria-labelledby="h-data">
${marg('04')}
<div class="f-hode">${merke('04', 'Trygghet')}<h2 id="h-data">Deres data er deres</h2><p>Kundeopplysningene deres skal være trygge. Spør oss gjerne om detaljene på e-post.</p></div>
<dl class="f-trygg">
${TRYGG.map(([t, x], i) => `<div class="vis" style="--i:${i}"><dt>${t}</dt><dd>${x}</dd></div>`).join('\n')}
</dl>
</section>
<section class="f-gul" id="elektrikerhjelpen" aria-labelledby="h-eh">
${marg('05')}
<div class="f-eh-tekst">
${merke('05', 'Vår egen app')}
<h2 id="h-eh">Elektrikerhjelpen</h2>
<p>Appen for elektrikere og lærlinger: kalkulatorer, kursfortegnelse, romkart og skjemaer. Laget av en elektriker.</p>
<p class="f-valg"><a class="knapp-sort" href="${EH.store}">App Store</a><a class="knapp-sort" href="${EH.play}">Google Play</a><a class="f-lenke" href="/elektrikerhjelpen/">Les mer om appen<span aria-hidden="true"> →</span></a></p>
</div>
<figure class="f-bildefelt">${ehBilde(0)}${ehBilde(4)}</figure>
</section>
<section class="f-kontakt" id="kontakt" aria-labelledby="h-kontakt">
${marg('06')}
${merke('06', 'Kontakt')}
<h2 id="h-kontakt">Se det med deres egen logo</h2>
<p class="f-kontakt-tekst">Send oss en e-post med firmanavnet og hva dere driver med. Så sender vi en demo dere kan prøve selv.</p>
<p class="f-klemme"><a class="knapp-merke f-stor" href="${DEMO}">${firma.epost}</a></p>
</section>
</main>
` + FOT();
skriv('index.html', forside);

// ---- Prøveutgaven (jobb 1480): kontor og telefon side om side. Innholdet lages i prov.mjs. ----
skriv('prov/index.html', HODE({ tittel: 'Prøv verktøyet – Ihler Digital', beskrivelse: 'Prøv en forenklet utgave av prosjekteringsverktøyet: kontor og telefon side om side, satt opp med deres firmanavn, fag og farge. Oppdiktede data.', klasse: 'hjem', ekstra: PROV_HODE }) + provSide({ merke, marg, DEMO, epost: firma.epost }) + FOT());

// ---- Alle apper (lite synlig, bare fra footeren) ------------------------------
const harPersonvern = (slug) => finnes(`${slug}/personvern/index.html`);
const alle = [...apper.map((x) => ({ slug: x.slug, navn: x.navn, side: true, store: x.store, play: x.play, status: x.kommer ? 'Kommer' : x.underArbeid ? 'Under arbeid' : x.play ? 'App Store og Google Play' : 'App Store' })), ...BARE_PERSONVERN.map((x) => ({ ...x, side: false, status: 'App Store' }))]
  .sort((x, y) => (x.slug === 'elektrikerhjelpen' ? -1 : y.slug === 'elektrikerhjelpen' ? 1 : x.navn.localeCompare(y.navn, 'nb')));
skriv('apper/index.html', HODE({ tittel: 'Alle apper – Ihler Digital', beskrivelse: 'Oversikt over alle appene fra Ihler Digital, med støtte og personvern.', klasse: 'dok' }) + `<main id="innhold"><div class="ark">
<section class="innrykk apper-hode" aria-labelledby="h1">
<p class="sti mono"><a href="/">Ihler Digital</a> / Alle apper</p>
<h1 class="mellom" id="h1">${akse('A')}Alle apper</h1>
<p>Støtte og personvern for alle appene fra Ihler Digital.</p>
</section>
<section class="innrykk fortegnelse" aria-label="Appene">
<table>
<thead><tr><th scope="col">App</th><th scope="col">Status</th><th scope="col">Lenker</th></tr></thead>
<tbody>
${alle.map((x) => `<tr><th scope="row">${x.side ? `<a href="/${x.slug}/">${x.navn}</a>` : x.navn}</th><td class="mono">${x.status}</td><td class="lenker">${x.side ? `<a href="/${x.slug}/#stotte">Støtte</a>` : `<a href="mailto:${firma.epost}">Støtte</a>`}${harPersonvern(x.slug) ? `<a href="/${x.slug}/personvern/">Personvern</a>` : ''}${x.store ? `<a href="${x.store}">App Store</a>` : ''}${x.play ? `<a href="${x.play}">Google Play</a>` : ''}</td></tr>`).join('\n')}
</tbody></table>
</section>
</div></main>
` + FOT('ID-002'));

// ---- Appsider -----------------------------------------------------------------
function hentArtikkel(html) {
  const m = html.match(/<article([^>]*)>([\s\S]*?)<\/article>/);
  if (!m) throw new Error('fant ikke <article>');
  return { attr: m[1], kropp: m[2].trim() };
}
function stotte(ap) {
  const f = `_bygg/stotte/${ap.slug}.html`;
  if (!finnes(f)) return { attr: '', kropp: '' };
  const r = les(f); const m = r.match(/^<!--attr:(.*?)-->\n/);
  return { attr: m ? m[1] : '', kropp: r.replace(/^<!--attr:.*?-->\n/, '').trim() };
}
const stotteSeksjon = (ap) => {
  const st = stotte(ap);
  return `<section class="innrykk stotte" id="stotte" aria-labelledby="h-st"><h2 class="mellom" id="h-st">${akse('C')}Støtte</h2><div class="tekst"${st.attr}>${st.kropp || `<p>Spørsmål eller ønsker? Send e-post til <a href="mailto:${firma.epost}">${firma.epost}</a>.</p>`}</div></section>`;
};
const underlenker = (ap) => `<section class="innrykk underlenker"><nav aria-label="${ap.navn}">${harPersonvern(ap.slug) ? `<a href="/${ap.slug}/personvern/">Personvern</a>` : ''}${ap.store ? `<a href="${ap.store}">App Store</a>` : ''}${ap.play ? `<a href="${ap.play}">Google Play</a>` : ''}<a href="/">Ihler Digital</a></nav></section>`;
const sti = (ap) => `<p class="sti mono"><a href="/">Ihler Digital</a> / ${ap.slug === 'elektrikerhjelpen' || ap.kommer ? '' : '<a href="/apper/">Alle apper</a> / '}${ap.navn}</p>`;

function appside(ap) {
  const klar = !ap.underArbeid;
  return HODE({ tittel: `${ap.navn} – ${ap.tittel} – Ihler Digital`, beskrivelse: ap.kort + (klar ? ` Støtte og personvern for ${ap.navn}.` : ''), klasse: `appside t-${ap.tema}` }) + `<main id="innhold"><div class="ark">
<section class="apphelt kurs ${ap.tema}" aria-labelledby="h1">
<div class="innrykk">
${sti(ap)}
<p class="baand-hode">${akse('A')}<span class="mono">${ap.gruppe} fra Ihler Digital</span></p>
${ikon(ap, 112)}
<h1 class="kjempe" id="h1">${navnH(ap)}</h1>
<p class="ingress">${ap.ingress}</p>
<p class="handling">${storeKnapper(ap)}</p>
<p class="pris mono">${ap.pris}</p>
${abonnement(ap)}
</div>
<div class="rekke" tabindex="0" role="group" aria-label="Skjermbilder">${ap.bilder.map((_, i) => telefon(ap, i, '(min-width: 900px) 300px, 62vw', i > 1)).join('')}</div>
</section>
<section class="innrykk hva" aria-labelledby="h-hva">
<div class="hva-venstre"><h2 class="mellom" id="h-hva">${akse('B')}${ap.tittel}</h2>${ap.slug === 'elektrikerhjelpen' ? `<figure class="hva-tegning">${trinnSvg(TRINN[2][3], 'Plantegning av en leilighet med stikk, lys og rør tegnet inn')}<figcaption class="mono">Romkart · stikk, lys og rør · skjematisk</figcaption></figure>` : ''}</div>
<ol class="hva-liste">${ap.hva.map(([t, x], i) => `<li data-nr="${String(i + 1).padStart(2, '0')}"><h3>${t}</h3><p>${x}</p></li>`).join('')}</ol>
<div class="hvem"><h2>Hvem den er for</h2><p class="ingress">${ap.hvem}</p></div>
</section>
${stotteSeksjon(ap)}
<section class="innrykk avsender" aria-labelledby="h-avs"><h2 class="mellom" id="h-avs">${akse('D')}Laget av Ihler Digital</h2><p>Vi utvikler og vedlikeholder ${ap.navn} selv, fra Ål i Hallingdal.</p><p class="handling"><a class="les" href="/">Om selskapet<span aria-hidden="true"> →</span></a></p></section>
${underlenker(ap)}
</div></main>
` + FOT(`ID-${ap.kurs.slice(1)}00`);
}

// Prosjektmappa: bare konseptet til den er klar.
function kommerSide(ap) {
  return HODE({ tittel: `${ap.navn} – kommer – Ihler Digital`, beskrivelse: ap.kort, klasse: 'appside' }) + `<main id="innhold"><div class="ark">
<section class="innrykk prosjektert apphelt-kommer" aria-labelledby="h1">
${sti(ap)}
<div class="prosjektert-ramme">
<p class="baand-hode">${akse('A')}<span class="mono revisjon">Prosjektert · ikke bygget ennå</span></p>
<h1 class="kjempe" id="h1">${navnH(ap)}</h1>
<div class="pm-kropp">
<div>
<p class="ingress">${ap.ingress}</p>
<p>For elektriker, rørlegger, tømrer og alle andre som er på samme bygg. Appen er under arbeid og ikke i App Store ennå.</p>
<p class="handling"><a class="knapp" href="${post('Prosjektmappa – meld interesse')}">Meld interesse</a><span class="mono">E-post til ${firma.epost}</span></p>
</div>
<figure>${SNITT}<figcaption class="mono">Prosjektert, ikke utført · stiplet: ytterkanten av bygget</figcaption></figure>
</div>
</div>
</section>
${stotteSeksjon(ap).replace(akse('C'), akse('B'))}
${underlenker(ap)}
</div></main>
` + FOT(`ID-${ap.kurs.slice(1)}00`);
}

function personvernside({ slug, navn, nr }) {
  const fil = `${slug}/personvern/index.html`;
  const gml = les(fil);
  const { attr: raattAttr, kropp } = hentArtikkel(gml);
  const attr = raattAttr.replace(/\s*class="[^"]*"/g, '');
  const tittel = gml.match(/<title>([\s\S]*?)<\/title>/)[1];
  const beskr = gml.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? '';
  const dek = (s) => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"');
  const appLenke = finnes(`${slug}/index.html`) ? `<a href="/${slug}/">${navn}</a>` : navn;
  return HODE({ tittel: dek(tittel), beskrivelse: dek(beskr), klasse: 'dok' }) + `<main id="innhold"><div class="ark"><div class="innrykk dok-hode">
<p class="sti mono"><a href="/">Ihler Digital</a> / ${appLenke} / Personvern</p>
</div>
<article class="innrykk tekst"${attr}>
${kropp}
</article>
</div></main>
` + FOT(`ID-${nr}`);
}
for (const ap of apper) {
  skriv(`${ap.slug}/index.html`, ap.kommer ? kommerSide(ap) : appside(ap));
  if (harPersonvern(ap.slug)) skriv(`${ap.slug}/personvern/index.html`, personvernside({ slug: ap.slug, navn: ap.navn, nr: `${ap.kurs.slice(1)}01` }));
}
for (const x of BARE_PERSONVERN) skriv(`${x.slug}/personvern/index.html`, personvernside(x));

// ---- 404 ----------------------------------------------------------------------
skriv('404.html', HODE({ tittel: 'Fant ikke siden – Ihler Digital', beskrivelse: 'Siden finnes ikke.', klasse: 'dok' }) + `<main id="innhold"><div class="ark"><section class="innrykk brudd">
<p class="sti mono">Feilkode 404</p>
<h1 class="kjempe">Fant ikke siden</h1>
<p class="ingress">Siden finnes ikke, eller den er flyttet.</p>
<p class="handling"><a class="knapp" href="/">Til forsiden</a><a class="les" href="/apper/">Alle apper og personvern</a></p>
</section></div></main>
` + FOT('ID-404'));
console.log('Bygget', apper.length + BARE_PERSONVERN.length, 'apper');

// ---- Git-vakt: ingenting fra NEK 400 / Montørhåndboka på nettsiden (sjekkes også av pre-push) ----
const vakt = path.join(os.homedir(), 'Morgenbrief/git-vakt/sjekk.sh');
if (fs.existsSync(vakt)) {
  const r = spawnSync(vakt, [ROT], { stdio: 'inherit' });
  if (r.status !== 0) { console.error('Ikke publiser: rett funnene over først.'); process.exit(1); }
}
