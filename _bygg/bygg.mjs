#!/usr/bin/env node
// Bygger alle sidene. Kjør fra hvor som helst: node _bygg/bygg.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import { firma, apper } from './data.mjs';
import { TRINN, trinnSvg, SNITT } from './tegninger.mjs';
import { MINI, MINI_CSS } from './mini.mjs';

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
<link rel="preload" href="/fonter/bigshoulders.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/fonter/schibsted.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/style.css">${o.stil ? `\n<style>${o.stil}</style>` : ''}
<script>document.documentElement.className='js'</script>
<script src="/skript.js" defer></script>
</head>
<body class="${o.klasse || ''}">
<a class="hopp" href="#innhold">Hopp til innholdet</a>
<header class="topp led">
<a class="logo" href="/" aria-label="Ihler Digital, til forsiden"><picture><source srcset="/bilder/merke/logo-mork.svg" media="(prefers-color-scheme: dark)"><img src="/bilder/merke/logo-lys.svg" alt="" width="211" height="32"></picture></a>
<nav aria-label="Hovedmeny"><a href="/#startpakken"><span class="n-lang">Dette kan vi tilby</span><span class="n-kort">Tilbud</span></a><a href="/#slik"><span class="n-lang">Slik går det til</span><span class="n-kort">Slik</span></a><a href="/#elektrikerhjelpen"><span class="n-lang">Elektrikerhjelpen</span><span class="n-kort">Elektriker</span></a><a class="knapp-merke" href="${DEMO}"><span class="n-lang">Be om demo</span><span class="n-kort">Demo</span></a></nav>
</header>
`;

// Felles bunn (designpakken, jobb 1381). Argumentet er beholdt fra arbeidstegningen, men brukes ikke lenger.
const FOT = () => `<footer class="fot">
<div class="fot-inn">
<img src="/bilder/merke/logo-mork.svg" alt="Ihler Digital" width="158" height="24" loading="lazy">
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
// Avgrening fra ryggraden: A tar første leder, B andre osv. (jobb 1463; før: akseboble med bokstav).
const akse = (bokstav) => `<span class="akse k${'ABCDE'.indexOf(bokstav) + 1}" aria-hidden="true"></span>`;
const abonnement = (ap) => ap.abonnement ? `<dl class="abo">${ap.abonnement.map(([n, t]) => `<div><dt>${n}</dt><dd>${t}</dd></div>`).join('')}</dl>` : '';

// ---- Forsiden (designpakken, jobb 1381; løftet i jobb 1463) ------------------------
// Ideen: femlederen er siden. Lederne går fra logoen og ned gjennom alt, hver del får sin avgrening
// (01 første leder, 02 andre osv.), og alle fem ender i «Be om demo». Miniutgaven av verktøyet ligger i mini.mjs.
const TILBUD = [
  ['A', 'Struktur og oversikt', 'Kalender, kunder, jobber og dokumenter på ett sted. Alle ser hvem som skal hvor, og hva som er gjort.'],
  ['B', 'Tilbud og skjema', 'Deres tilbudsmal og deres skjemaer, med bilder og signatur. Kunden får en ryddig PDF.'],
  ['C', 'AI der det sparer tid', 'Snakk inn et notat eller et tilbud, få utkast til svar, eller finn igjen noe fra en gammel jobb. Dere godkjenner alltid før noe sendes.'],
  ['D', 'E-post og forespørsler', 'Forespørsler samlet på ett sted, med standardsvar og oppfølging. Ingen kunder blir glemt i innboksen.'],
  ['E', 'Synk med det dere har fra før', 'Slipp å føre ting to ganger. Vi kobler verktøyet til regnskapet, for eksempel Tripletex. Andre systemer ser vi på sammen.'],
  ['F', 'Telefon og PC', 'Samme innhold ute på jobb og inne på kontoret. Det virker også uten dekning.'],
];
// Klassen (p-…) styrer avkrysningen: punktet fylles når besøkeren har prøvd det i miniutgaven.
const TILPASS = [
  ['utseende', 'Utseende', 'Logo, farger og navn. Det ser ut som deres eget verktøy.'],
  ['skjema', 'Skjemaer og maler', 'Sjekklister, tilbud og rapporter slik dere allerede skriver dem.'],
  ['ord', 'Ordene dere bruker', 'Oppdrag, jobb eller prosjekt. Verktøyet snakker som dere gjør.'],
  ['rolle', 'Roller og tilganger', 'Hvem som ser hva, fra lærling til daglig leder.'],
  ['deler', 'Hvilke deler som er med', 'Dere får det dere trenger, ikke en meny full av ting ingen bruker.'],
  ['egen', 'Egne funksjoner', 'Mangler det noe som er spesielt for faget deres, bygger vi det.'],
];
// Påstandene sjekket i jobb 1381: firmaene kan ikke hente ut alt selv ennå (eksport er planlagt), derfor «vi leverer dem ut».
const UTLEVERING = 'Dataene er deres. Vi leverer dem ut når dere ber om det.';
const STEG = [
  ['Dere svarer på et kort skjema', 'Rundt 25 spørsmål om hvordan dere jobber. Det tar <span class="nb">10–15 minutter</span>.'],
  ['Dere får en demo å prøve', 'Med deres navn og farger, og eksempeldata. Ingen binding.'],
  ['Vi tilpasser sammen', 'Dere sier hva som mangler og hva som er i veien. Vi retter.'],
  ['Dere tar det i bruk', `Egen innlogging for alle ansatte. ${UTLEVERING}`],
];
const TRYGG = [
  ['Adskilt', 'Hvert firma har sine egne data. Ingen andre firmaer ser dem.'],
  ['Eierskap', UTLEVERING],
  ['Tilgang', 'Egen innlogging for hver ansatt. Dere styrer hvem som ser hva.'],
  ['Avtale', 'Vi skriver databehandleravtale før dere tar verktøyet i bruk.'],
];
const ehBilde = (i) => `<div class="ramme">${bilde('elektrikerhjelpen', EH.bilder[i][0], EH.bilder[i][1], '(min-width: 900px) 200px, 38vw', true)}</div>`;
// Svingen der de fem lederne går inn i demoknappen. Målene må stemme med --x, --b, --p og --inn i style.css.
function sving(klasse, { x, b, p, inn, r }) {
  const W = inn - x, cx = 4 * p + b / 2 + r, H = r + 4 * p + b / 2 + 1;
  const sti = (k) => { const rk = r + (4 - k) * p; return `M${k * p + b / 2} 0A${rk} ${rk} 0 0 0 ${cx} ${rk}H${W}`; };
  return `<svg class="sving ${klasse}" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true" style="--midt:${r + 2 * p}px">${[0, 1, 2, 3, 4].map((k) => `<path class="s${k + 1}" pathLength="1" d="${sti(k)}"/>`).join('')}<path class="s5 s5b" d="${sti(4)}"/></svg>`;
}
const SVING = sving('sving-liten', { x: 16, b: 3, p: 5, inn: 54, r: 6 }) + sving('sving-stor', { x: 48, b: 4, p: 7, inn: 128, r: 12 });

const forside = HODE({ tittel: 'Ihler Digital – prosjekteringsverktøy for håndverksbedrifter', beskrivelse: 'Kalender, kunder, tilbud og skjema i én app og én nettside, satt opp med firmaets logo, skjemaer og måte å jobbe på. Ihler Digital, Ål i Hallingdal.', klasse: 'hjem', stil: MINI_CSS }) + `<main id="innhold" class="f ark">
<section class="f-helt led" aria-labelledby="h1">
<p class="etikett">Prosjekteringsverktøy <span class="nb">· app og nett</span></p>
<h1 id="h1"><span>Verktøyet</span> <span>firmaet ditt</span> <span>mangler</span></h1>
<div class="f-helt-rad">
<p class="f-ingress">Kalender, kunder, tilbud og skjema i én app og én nettside. Vi setter det opp med deres logo, deres skjemaer og deres måte å jobbe på.</p>
<p class="f-valg"><a class="knapp-merke" href="${DEMO}">Be om demo på e-post</a><a class="f-lenke" href="#startpakken">Se hva som er med</a></p>
</div>
</section>
<section class="f-tilbud led k1" id="startpakken" aria-labelledby="h-tilbud">
<div class="f-hode"><p class="etikett gren">01 · Dette kan vi tilby</p><h2 id="h-tilbud">Bygget rundt måten dere jobber på</h2><p>Det finnes ingen fasit. Vi starter med det som stjeler mest tid hos dere, og bygger videre derfra.</p></div>
<ol class="f-kurs">
${TILBUD.map(([b, t, x]) => `<li class="tapp"><b aria-hidden="true">${b}</b><h3>${t}</h3><p>${x}</p></li>`).join('\n')}
</ol>
</section>
<section class="f-skredder led k2" id="skreddersydd" aria-labelledby="h-tilpass">
<div class="f-hode"><p class="etikett gren">02 · Skreddersydd</p><h2 id="h-tilpass"><span>Deres navn.</span> <span>Deres farger.</span> <span>Deres skjemaer.</span></h2><p>Alle starter med den samme, gjennomprøvde startpakken. Så tilpasser vi den til firmaet, punkt for punkt. Prøv selv:</p></div>
${MINI}
<ul class="f-punkter">
${TILPASS.map(([k, t, x]) => `<li class="p-${k}"><h3>${t}</h3><p>${x}</p></li>`).join('\n')}
</ul>
</section>
<section class="f-mork led k3" id="slik" aria-labelledby="h-slik">
<div class="f-hode"><p class="etikett gren">03 · Slik går det til</p><h2 id="h-slik">Fra første e-post til ferdig verktøy</h2></div>
<ol class="f-steg">
${STEG.map(([t, x], i) => `<li><b class="f-nr" aria-hidden="true">${i + 1}</b><h3>${t}</h3><p>${x}</p></li>`).join('\n')}
</ol>
<p class="f-pris">Pris får dere på e-post.</p>
</section>
<section class="f-data led k4" id="data" aria-labelledby="h-data">
<div class="f-hode"><p class="etikett gren">04 · Trygghet</p><h2 id="h-data">Deres data er deres</h2><p>Kundene deres skal ligge trygt. Spør oss gjerne om detaljene på e-post.</p></div>
<dl class="f-trygg">
${TRYGG.map(([t, x]) => `<div><dt>${t}</dt><dd>${x}</dd></div>`).join('\n')}
</dl>
</section>
<section class="f-gul led k5" id="elektrikerhjelpen" aria-labelledby="h-eh">
<div class="f-eh-tekst">
<p class="etikett gren">05 · Vår egen app</p>
<h2 id="h-eh">Elektrikerhjelpen</h2>
<p>Appen for elektrikere og lærlinger: kalkulatorer, kursfortegnelse, romkart og skjemaer. Laget av elektrikere, og grunnlaget for alt vi bygger for firmaer.</p>
<p class="f-valg"><a class="knapp-sort" href="${EH.store}">App Store</a><a class="knapp-sort" href="${EH.play}">Google Play</a><a class="f-lenke" href="/elektrikerhjelpen/">Les mer om appen<span aria-hidden="true"> →</span></a></p>
</div>
<figure class="f-bildefelt">${ehBilde(0)}${ehBilde(4)}</figure>
</section>
<section class="f-kontakt" id="kontakt" aria-labelledby="h-kontakt">
<p class="etikett">06 · Kontakt</p>
<h2 id="h-kontakt">Se det med deres egen logo</h2>
<p class="f-kontakt-tekst">Send oss en e-post med firmanavnet og hva dere driver med. Så sender vi en demo dere kan prøve selv. Alt går på <span class="nb">e-post</span>, uten møter.</p>
<p class="f-klemme">${SVING}<a class="knapp-merke f-stor" href="${DEMO}">${firma.epost}</a></p>
</section>
</main>
` + FOT();
skriv('index.html', forside);

// ---- Alle apper (lite synlig, bare fra footeren) ------------------------------
const harPersonvern = (slug) => finnes(`${slug}/personvern/index.html`);
const alle = [...apper.map((x) => ({ slug: x.slug, navn: x.navn, side: true, store: x.store, play: x.play, status: x.kommer ? 'Kommer' : x.underArbeid ? 'Under arbeid' : x.play ? 'App Store og Google Play' : 'App Store' })), ...BARE_PERSONVERN.map((x) => ({ ...x, side: false, status: 'App Store' }))]
  .sort((x, y) => (x.slug === 'elektrikerhjelpen' ? -1 : y.slug === 'elektrikerhjelpen' ? 1 : x.navn.localeCompare(y.navn, 'nb')));
skriv('apper/index.html', HODE({ tittel: 'Alle apper – Ihler Digital', beskrivelse: 'Oversikt over alle appene fra Ihler Digital, med støtte og personvern.', klasse: 'dok' }) + `<main id="innhold"><div class="ark led">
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
  return HODE({ tittel: `${ap.navn} – ${ap.tittel} – Ihler Digital`, beskrivelse: ap.kort + (klar ? ` Støtte og personvern for ${ap.navn}.` : ''), klasse: `appside t-${ap.tema}` }) + `<main id="innhold"><div class="ark led">
<section class="apphelt kurs led ${ap.tema}" aria-labelledby="h1">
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
  return HODE({ tittel: `${ap.navn} – kommer – Ihler Digital`, beskrivelse: ap.kort, klasse: 'appside' }) + `<main id="innhold"><div class="ark led">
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
  return HODE({ tittel: dek(tittel), beskrivelse: dek(beskr), klasse: 'dok' }) + `<main id="innhold"><div class="ark led"><div class="innrykk dok-hode">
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
skriv('404.html', HODE({ tittel: 'Fant ikke siden – Ihler Digital', beskrivelse: 'Siden finnes ikke.', klasse: 'dok' }) + `<main id="innhold"><div class="ark led"><section class="innrykk brudd">
<p class="sti mono">Feilkode 404</p>
<h1 class="kjempe">Ikke på tegningen</h1>
<p class="ingress">Adressen går ikke fram til noe her. Kanskje den er flyttet.</p>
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
