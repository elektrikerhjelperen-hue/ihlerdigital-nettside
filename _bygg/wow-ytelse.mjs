#!/usr/bin/env node
// Måler forsiden og forhåndsvisningen med Lighthouse (jobb 1774), telefon og PC, mot den lokale serveren.
//   node _bygg/wow-ytelse.mjs <utmappe> [sti ...]     standard: / og /forhandsvisning/wow/
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { start } from './server.mjs';
const ut = process.argv[2]; if (!ut) throw new Error('Mangler utmappe');
const stier = process.argv.slice(3).length ? process.argv.slice(3) : ['/', '/forhandsvisning/wow/'];
fs.mkdirSync(ut, { recursive: true });
const { srv, base } = await start();
const rader = [];
for (const sti of stier) for (const form of ['mobile', 'desktop']) {
  const fil = `${ut}/lh-${sti.replace(/\W+/g, '_') || 'rot'}-${form}.json`;
  const r = spawnSync('npx', ['--yes', 'lighthouse', base + sti, '--quiet', '--only-categories=performance', '--output=json', `--output-path=${fil}`,
    '--chrome-flags=--headless=new --mute-audio', ...(form === 'desktop' ? ['--preset=desktop'] : [])], { encoding: 'utf8' });
  if (r.status !== 0) { console.error(r.stderr.slice(-400)); continue; }
  const j = JSON.parse(fs.readFileSync(fil, 'utf8')), a = j.audits;
  rader.push({ sti, form, poeng: Math.round(j.categories.performance.score * 100), LCP: Math.round(a['largest-contentful-paint'].numericValue), FCP: Math.round(a['first-contentful-paint'].numericValue),
    TBT: Math.round(a['total-blocking-time'].numericValue), CLS: +a['cumulative-layout-shift'].numericValue.toFixed(3), kB: Math.round(a['total-byte-weight'].numericValue / 1024) });
}
srv.close();
console.table(rader);
fs.writeFileSync(`${ut}/ytelse.json`, JSON.stringify(rader, null, 1));
