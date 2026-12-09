#!/usr/bin/env node
// Fast prøve for forsiden (jobb 1457): ingen skript, mailto med emne «Demo», ingen plassholdere,
// ingen personnavn, ingen «KI». Kjør: node _bygg/test-forside.mjs
import fs from 'node:fs';
const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const tekst = html.replace(/<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' ');
const feil = [];
if (/<script\b/i.test(html)) feil.push('forsiden inneholder <script>');
if (/\son[a-z]+\s*=/i.test(html)) feil.push('forsiden inneholder innebygd hendelseskode (onclick o.l.)');
if (/javascript:/i.test(html)) feil.push('forsiden inneholder javascript:-lenke');
if (!/href="mailto:[^"?]+\?subject=Demo"/.test(html)) feil.push('mangler mailto-lenke med emne «Demo»');
for (const m of tekst.match(/\[[A-ZÆØÅ_ ]{2,}\]|\b(TODO|FIXME|XXX|lorem ipsum)\b|\{\{|\}\}|TBD/gi) || []) feil.push('plassholder: ' + m);
for (const n of ['Kristian', 'Marius', 'Marcus', 'Espegard', 'Ihler,', 'Radoninspekt']) if (tekst.includes(n)) feil.push('personnavn/kundenavn i tekst: ' + n);
if (/(^|[^A-Za-zÆØÅæøå])KI([^A-Za-zÆØÅæøå]|$)/.test(tekst)) feil.push('«KI» står i teksten (skal være «AI»)');
if (feil.length) { console.error(feil.length + ' FEIL på forsiden:\n- ' + feil.join('\n- ')); process.exit(1); }
console.log('OK: forsiden har ingen skript, plassholdere, personnavn eller «KI», og mailto med emne Demo.');
