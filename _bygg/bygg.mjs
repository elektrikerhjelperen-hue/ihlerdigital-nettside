#!/usr/bin/env node
// Bygger alle sidene. Kjør fra hvor som helst: node _bygg/bygg.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import { firma, apper } from './data.mjs';
import { TRINN, trinnSvg, SNITT } from './tegninger.mjs';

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

// Fagsider (SEO, jobb 1667): én fil per side i _bygg/fag/<navn>.mjs. Se _bygg/fag/LES-MEG.md.
const FAG_MAPPE = path.join(ROT, '_bygg/fag');
const fagsider = [];
for (const f of fs.existsSync(FAG_MAPPE) ? fs.readdirSync(FAG_MAPPE).filter((x) => x.endsWith('.mjs')).sort() : []) {
  const s = (await import(path.join(FAG_MAPPE, f))).default;
  for (const k of ['sti', 'kort', 'tittel', 'beskrivelse', 'h1', 'oppdatert', 'ingress', 'kropp', 'app']) if (!s[k]) throw new Error(`_bygg/fag/${f}: mangler «${k}»`);
  if (!['elektrikerhjelpen', 'firmaverktoy'].includes(s.app)) throw new Error(`_bygg/fag/${f}: app må være elektrikerhjelpen eller firmaverktoy`);
  fagsider.push(s);
}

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
<link rel="stylesheet" href="/style.css">
<link rel="stylesheet" href="/taste.css">${o.stil ? `\n<style>${o.stil}</style>` : ''}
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

// Forsiden (index.html) og /prov/ er håndskrevne etter Taste Skill (jobb 1631) og bygges ikke herfra.



// ---- Alle apper (lite synlig, bare fra footeren) ------------------------------
const harPersonvern = (slug) => finnes(`${slug}/personvern/index.html`);
const alle = [...apper.map((x) => ({ slug: x.slug, navn: x.navn, side: true, store: x.store, play: x.play, status: x.kommer ? 'Kommer' : x.underArbeid ? 'Under arbeid' : x.play ? 'App Store og Google Play' : 'App Store' })), ...BARE_PERSONVERN.map((x) => ({ ...x, side: false, status: 'Under arbeid' }))]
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
  return `<section class="innrykk stotte" id="stotte" aria-labelledby="h-st"><h2 class="mellom" id="h-st">${akse('C')}Støtte</h2>${/lang=["']?en/.test(st.attr) ? '<p>Spørsmål og svar under er på engelsk, som spillet. Skriv gjerne på norsk.</p>' : ''}<div class="tekst"${st.attr}>${st.kropp || `<p>Spørsmål eller ønsker? Send e-post til <a href="mailto:${firma.epost}">${firma.epost}</a>.</p>`}</div></section>`;
};
const fagFor = (slug) => fagsider.filter((s) => s.app === slug);
const faglenker = (slug) => fagFor(slug).length ? `<section class="innrykk underlenker fagliste"><h2 class="mellom">Fagsider</h2><nav aria-label="Fagsider">${fagFor(slug).map((s) => `<a href="/${s.sti}/">${s.kort}</a>`).join('')}</nav></section>\n` : '';
const underlenker = (ap) => faglenker(ap.slug) + `<section class="innrykk underlenker"><nav aria-label="${ap.navn}">${harPersonvern(ap.slug) ? `<a href="/${ap.slug}/personvern/">Personvern</a>` : ''}${ap.store ? `<a href="${ap.store}">App Store</a>` : ''}${ap.play ? `<a href="${ap.play}">Google Play</a>` : ''}<a href="/">Ihler Digital</a></nav></section>`;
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
<div class="hva-venstre"><h2 class="mellom" id="h-hva">${ap.gruppe === 'Spill' ? 'Dette gjør du i spillet' : 'Dette gjør appen'}</h2>${ap.slug === 'elektrikerhjelpen' ? `<figure class="hva-tegning">${trinnSvg(TRINN[2][3], 'Plantegning av en leilighet med stikk, lys og rør tegnet inn')}<figcaption class="mono">Romkart · stikk, lys og rør · skjematisk</figcaption></figure>` : ''}</div>
<ol class="hva-liste">${ap.hva.map(([t, x], i) => `<li data-nr="${String(i + 1).padStart(2, '0')}"><h3>${t}</h3><p>${x}</p></li>`).join('')}</ol>
<div class="hvem"><h2>Passer for</h2><p class="ingress">${ap.hvem}</p></div>
</section>
${stotteSeksjon(ap)}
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

function personvernside({ slug, navn, nr, ekstra }) {
  const fil = `${slug}/personvern/index.html`;
  const gml = les(fil);
  const { attr: raattAttr, kropp } = hentArtikkel(gml);
  const attr = raattAttr.replace(/\s*class="[^"]*"/g, '');
  const tittel = gml.match(/<title>([\s\S]*?)<\/title>/)[1];
  const beskr = gml.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? '';
  const dek = (s) => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"');
  const appLenke = finnes(`${slug}/index.html`) ? `<a href="/${slug}/">${navn}</a>` : navn;
  return HODE({ tittel: dek(tittel), beskrivelse: dek(beskr), klasse: 'dok', ekstra }) + `<main id="innhold"><div class="ark"><div class="innrykk dok-hode">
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

// ---- Føret (jobb 2373): støtte og personvern før appen er i App Store. Ingen lenke fra forsiden eller /apper/, og noindex.
// Ved lansering: flytt Føret til data.mjs og ta bort dette. Teksten lages av foret-fra-utkast.py.
if (finnes('_bygg/stotte/foret.html')) {
  const ekstra = '<meta name="robots" content="noindex">';
  skriv('foret/index.html', HODE({ tittel: 'Føret – støtte – Ihler Digital', beskrivelse: 'Støtte for Føret.', klasse: 'dok', ekstra }) + `<main id="innhold"><div class="ark"><div class="innrykk dok-hode">
<p class="sti mono"><a href="/">Ihler Digital</a> / Føret</p>
</div>
<article class="innrykk tekst">
${les('_bygg/stotte/foret.html').trim()}
</article>
</div></main>
` + FOT('ID-900'));
  skriv('foret/personvern/index.html', personvernside({ slug: 'foret', navn: 'Føret', nr: '901', ekstra }));
}

// ---- 404 ----------------------------------------------------------------------
skriv('404.html', HODE({ tittel: 'Fant ikke siden – Ihler Digital', beskrivelse: 'Siden finnes ikke.', klasse: 'dok' }) + `<main id="innhold"><div class="ark"><section class="innrykk brudd">
<p class="sti mono">Feilkode 404</p>
<h1 class="kjempe">Fant ikke siden</h1>
<p class="ingress">Siden finnes ikke, eller den er flyttet.</p>
<p class="handling"><a class="knapp" href="/">Til forsiden</a><a class="les" href="/apper/">Alle apper og personvern</a></p>
</section></div></main>
` + FOT('ID-404'));
console.log('Bygget', apper.length + BARE_PERSONVERN.length, 'apper');

// ---- Fagsider -------------------------------------------------------------------
const MND = ['januar', 'februar', 'mars', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'desember'];
const datoTekst = (d) => { const [y, m, dag] = d.split('-').map(Number); return `${dag}. ${MND[m - 1]} ${y}`; };
const jsonLd = (o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`;
function fagside(s) {
  const url = `https://ihlerdigital.no/${s.sti}/`;
  const eh = s.app === 'elektrikerhjelpen';
  const forelder = eh ? { navn: 'Elektrikerhjelpen', url: '/elektrikerhjelpen/' } : { navn: 'Firmaverktøy', url: '/prov/' };
  const ld = jsonLd({ '@context': 'https://schema.org', '@graph': [
    { '@type': 'Article', headline: s.h1, description: s.beskrivelse, inLanguage: 'nb', dateModified: s.oppdatert, datePublished: s.publisert || s.oppdatert, mainEntityOfPage: url,
      author: { '@type': 'Organization', name: 'Ihler Digital', url: 'https://ihlerdigital.no/' }, publisher: { '@type': 'Organization', name: 'Ihler Digital', url: 'https://ihlerdigital.no/' } },
    { '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Ihler Digital', item: 'https://ihlerdigital.no/' },
      { '@type': 'ListItem', position: 2, name: forelder.navn, item: 'https://ihlerdigital.no' + forelder.url },
      { '@type': 'ListItem', position: 3, name: s.kort, item: url }] }] });
  const slutt = eh
    ? `<section class="innrykk avsender" aria-labelledby="h-app"><h2 class="mellom" id="h-app">${s.appTittel || 'Regn det ut i Elektrikerhjelpen'}</h2><p>${s.appTekst || 'Elektrikerhjelpen har kalkulatorene og oppslagene på telefonen.'}</p><p class="handling"><a class="knapp" href="${EH.store}">Hent i App Store</a><a class="knapp" href="${EH.play}">Hent på Google Play</a><a class="les" href="/elektrikerhjelpen/">Om appen<span aria-hidden="true"> →</span></a></p></section>`
    : `<section class="innrykk avsender" aria-labelledby="h-app"><h2 class="mellom" id="h-app">${s.appTittel || 'Prøv verktøyet'}</h2><p>${s.appTekst || 'Vi lager kalender, tilbud og sjekklister tilpasset firmaet ditt.'}</p><p class="handling"><a class="knapp" href="/prov/">Prøv verktøyet</a><a class="les" href="${DEMO}">Be om demo<span aria-hidden="true"> →</span></a></p></section>`;
  const andre = fagsider.filter((x) => x !== s && x.app === s.app);
  return HODE({ tittel: s.tittel, beskrivelse: s.beskrivelse, klasse: 'dok fagside', ekstra: `<link rel="canonical" href="${url}">\n${ld}` }).replace('<meta property="og:type" content="website">', '<meta property="og:type" content="article">') + `<main id="innhold"><div class="ark"><div class="innrykk dok-hode">
<p class="sti mono"><a href="/">Ihler Digital</a> / <a href="${forelder.url}">${forelder.navn}</a> / ${s.kort}</p>
</div>
<article class="innrykk tekst">
<h1>${s.h1}</h1>
<p class="meta">Oppdatert ${datoTekst(s.oppdatert)}</p>
<p class="ingress">${s.ingress}</p>
${s.kropp.trim()}
</article>
${slutt}
${andre.length ? `<section class="innrykk underlenker"><nav aria-label="Flere fagsider">${andre.map((x) => `<a href="/${x.sti}/">${x.kort}</a>`).join('')}</nav></section>` : ''}
</div></main>
` + FOT();
}
for (const s of fagsider) skriv(`${s.sti}/index.html`, fagside(s));
if (fagsider.length) console.log('Bygget', fagsider.length, 'fagsider');

// ---- sitemap.xml og robots.txt (etter at alle sider er skrevet) ----
spawnSync(process.execPath, [path.join(ROT, '_bygg/sitemap.mjs')], { stdio: 'inherit' });

// ---- Git-vakt: ingenting fra NEK 400 / Montørhåndboka på nettsiden (sjekkes også av pre-push) ----
const vakt = path.join(os.homedir(), 'Morgenbrief/git-vakt/sjekk.sh');
if (fs.existsSync(vakt)) {
  const r = spawnSync(vakt, [ROT], { stdio: 'inherit' });
  if (r.status !== 0) { console.error('Ikke publiser: rett funnene over først.'); process.exit(1); }
}
