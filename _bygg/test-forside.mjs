#!/usr/bin/env node
// Fast prøve for forsiden (jobb 1457, oppdatert i jobb 1463 da siden fikk eget skript).
// - Bare lokale skript: /prov/prov.js og /taste.js (defer). Ingen innebygde skript, ingen onclick o.l., ingen javascript:-lenker.
// - Ingenting lastes fra andre nettsteder (skript, stilark, skrifter, bilder, rammer), og skriptet henter ingenting og lagrer ingenting.
// - Teksten står i HTML-en, så siden kan leses uten skript.
// - mailto med emne «Demo», ingen plassholdere, ingen personnavn eller kundenavn, ingen «KI».
// Kjør: node _bygg/test-forside.mjs
import fs from 'node:fs';
const les = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const html = les('index.html'), js = les('skript.js'), css = les('style.css');
const tekst = html.replace(/<style[\s\S]*?<\/style>/g, ' ').replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<[^>]+>/g, ' ');
const feil = [];
// Jobb 1550: utseendet er «Fagmannens brev». Det gamle formspråket (versaler, smal skrift, skrivemaskinskrift, nummer i margen, hjørnemerker, rutenett, stilvelger) skal ikke komme tilbake.
for (const [n, re, kilde] of [['Big Shoulders/Martian Mono', /Big Shoulders|Martian Mono|bigshoulders|martianmono/i, css + html], ['nummer i margen (.marg/.akse)', /class="(?:[^"]*\s)?(?:marg|akse|merke)(?:\s[^"]*)?"/, html], ['stilvelger (?stil=, data-stil)', /\?stil=|data-stil|\/stil\//, css + html + js], ['hjørnemerker eller rutenett (--rute)', /--rute|\.merke\{/, css], ['lysmast-stripe (body::before)', /body::before\{content/, css]]) if (re.test(kilde)) feil.push('gammelt utseende er tilbake: ' + n);
if (!/Source Serif/.test(css) || !/Schibsted/.test(css)) feil.push('skriftene Source Serif og Schibsted mangler i stilarket');
const skript = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
const ytre = skript.filter((x) => /\ssrc=/.test(x[1])), indre = skript.filter((x) => !/\ssrc=/.test(x[1]));
// Jobb 1491: forsiden har også skriptet til prøveutgaven (den kompakte utgaven i del 02). Det prøves i test-prov.mjs.
if (ytre.length !== 2 || ytre.map((x) => x[1].match(/\ssrc="([^"]+)"/)?.[1]).join(' ') !== '/prov/prov.js /taste.js' || ytre.some((x) => !/\sdefer\b/.test(x[1]) || x[2].trim())) feil.push('forsiden skal ha nøyaktig to skript utenfra, begge med defer: /prov/prov.js og /taste.js');
if (indre.length) feil.push('forsiden skal ikke ha innebygde skript');
// Jobb 1471: ledningene (ryggraden) skal ikke tilbake.
if (/class="(?:[^"]*\s)?(led|gren|tapp|sving)(?=[\s"])/.test(html) || /\.(led|gren|sving)\b/.test(css)) feil.push('ryggraden (ledningene) er tilbake på siden');
if (/\son[a-z]+\s*=/i.test(html)) feil.push('forsiden inneholder innebygd hendelseskode (onclick o.l.)');
if (/javascript:/i.test(html)) feil.push('forsiden inneholder javascript:-lenke');
// Alt som lastes (ikke vanlige lenker) skal være lokalt.
for (const t of html.matchAll(/<(?:script|img|source|link|iframe|video|audio|use|embed|object)\b[^>]*>/gi)) {
  if (/^<link\b[^>]*rel="(?:canonical|alternate)"/i.test(t[0])) continue;
  for (const m of t[0].matchAll(/\s(?:src|srcset|href|data|poster)="([^"]+)"/gi)) for (const u of m[1].split(',').map((x) => x.trim().split(/\s+/)[0])) if (/^(?:https?:)?\/\//i.test(u)) feil.push('lastes fra annet nettsted: ' + u);
}
for (const m of (css + html).matchAll(/url\(\s*['"]?((?:https?:)?\/\/[^)'"]+)/gi)) feil.push('stilark laster fra annet nettsted: ' + m[1]);
if (/@import/i.test(css)) feil.push('style.css bruker @import');
for (const [navn, re] of [['fetch', /\bfetch\s*\(/], ['XMLHttpRequest', /XMLHttpRequest/], ['sendBeacon', /sendBeacon/], ['WebSocket', /WebSocket|EventSource/], ['informasjonskapsler', /document\.cookie/], ['lagring', /localStorage|sessionStorage|indexedDB/], ['import', /\bimport\s*\(|^\s*import\s/m], ['eval', /\beval\s*\(|new Function/], ['adresse utenfra', /https?:\/\//]]) if (re.test(js)) feil.push('skript.js bruker ' + navn);
for (const t of ['Verktøyet', 'Verktøyet på kontoret og ute på jobb', 'Skreddersydd', 'Prøv hele verktøyet', 'forenklet prøveutgave med oppdiktede data', 'Slik går det til', 'Deres data er deres', 'Elektrikerhjelpen', 'Se det med deres egen logo', 'Pris får dere på e-post.']) if (!tekst.includes(t)) feil.push('teksten mangler i HTML-en (må kunne leses uten skript): ' + t);
const demo = [...html.matchAll(/<a\b[^>]*href="([^"]*)"[^>]*>(?:(?!<\/a>)[\s\S])*?demo(?:(?!<\/a>)[\s\S])*?<\/a>/gi)].map((m) => m[1]);
if (!/href="mailto:support@ihlerdigital\.no\?subject=Demo"/.test(html)) feil.push('mangler mailto-lenke med emne «Demo»');
for (const h of demo) if (h !== 'mailto:support@ihlerdigital.no?subject=Demo') feil.push('«demo»-lenke som ikke er mailto med emne Demo: ' + h);
for (const m of tekst.match(/\[[A-ZÆØÅ_ ]{2,}\]|\b(TODO|FIXME|XXX|lorem ipsum)\b|\{\{|\}\}|TBD|\$\{/gi) || []) feil.push('plassholder: ' + m);
for (const n of ['Kristian', 'Marius', 'Marcus', 'Espegard', 'Ihler,', 'Radoninspekt']) if (tekst.includes(n)) feil.push('personnavn/kundenavn i tekst: ' + n);
if (/(^|[^A-Za-zÆØÅæøå])KI([^A-Za-zÆØÅæøå]|$)/.test(tekst)) feil.push('«KI» står i teksten (skal være «AI»)');
if (/\bkr\b|,-|\d\s*kroner/i.test(tekst)) feil.push('pris står i teksten (skal bare være «Pris får dere på e-post»)');
// Jobb 1477: ingen løfter vi ikke kan holde, ingen fargekoder eller oppdiktede «ekte» firmanavn i teksten, og menyen med hele navn.
for (const [navn, re] of [['«gjennomprøvd»', /gjennompr[øo]v/i], ['«ingen binding»', /ingen binding/i], ['«uten dekning»', /uten dekning/i], ['«uten møter»', /uten møter/i], ['«grunnlaget for alt»', /grunnlaget for alt/i], ['fargekode', /#[0-9a-f]{3,8}\b/i], ['gammelt firmanavn', /Muffe|Vinkel &|Lunt &|Ditt Firma/]]) if (re.test(tekst)) feil.push(navn + ' står i teksten');
const meny = html.match(/<nav aria-label="Hovedmeny">([\s\S]*?)<\/nav>/)?.[1] ?? '';
const menyNavn = [...meny.matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/g)].map((m) => m[1].replace(/<[^>]+>/g, '').trim());
if (menyNavn.join(' · ') !== 'Tjenester · Slik jobber vi · Elektrikerhjelpen · Be om demo') feil.push('menyen skal være «Tjenester · Slik jobber vi · Elektrikerhjelpen · Be om demo» uten forkortelser, er: ' + menyNavn.join(' · '));
if (/n-kort/.test(html + css)) feil.push('forkortede menynavn (n-kort) er tilbake');
if (feil.length) { console.error(feil.length + ' FEIL på forsiden:\n- ' + feil.join('\n- ')); process.exit(1); }
console.log('OK: forsiden har bare de to lokale skriptene, laster ingenting utenfra, kan leses uten skript, og har mailto med emne Demo.');
