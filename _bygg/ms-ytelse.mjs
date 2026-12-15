#!/usr/bin/env node
// Lighthouse (bare ytelse) på telefon og PC mot den lokale serveren (jobb 1801). Lighthouse kjøres uten å blokkere serveren.
//   node _bygg/ms-ytelse.mjs <utmappe> <antall> <sti> [sti ...]
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { start } from './server.mjs';
const [ut, antall, ...stier] = process.argv.slice(2);
if (!ut || !stier.length) throw new Error('Bruk: ms-ytelse.mjs <utmappe> <antall> <sti> ...');
fs.mkdirSync(ut, { recursive: true });
const { srv, base } = await start();
const kjor = (arg) => new Promise((ferdig) => { const p = spawn('npx', arg, { stdio: ['ignore', 'ignore', 'pipe'] }); let e = ''; p.stderr.on('data', (d) => (e += d)); p.on('close', (k) => ferdig([k, e])); });
const median = (a) => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)];
const rader = [];
for (const sti of stier) for (const form of ['mobile', 'desktop']) {
  const m = [];
  for (let i = 0; i < +antall; i++) {
    const fil = `${ut}/lh-${sti.replace(/\W+/g, '_')}-${form}-${i + 1}.json`;
    const [k, e] = await kjor(['--yes', 'lighthouse', base + sti, '--quiet', '--only-categories=performance', '--output=json', `--output-path=${fil}`, '--chrome-flags=--headless=new --mute-audio', ...(form === 'desktop' ? ['--preset=desktop'] : [])]);
    if (k !== 0) { console.error(e.slice(-300)); continue; }
    const j = JSON.parse(fs.readFileSync(fil, 'utf8')), a = j.audits;
    m.push({ poeng: Math.round(j.categories.performance.score * 100), LCP: Math.round(a['largest-contentful-paint'].numericValue), FCP: Math.round(a['first-contentful-paint'].numericValue), TBT: Math.round(a['total-blocking-time'].numericValue), CLS: +a['cumulative-layout-shift'].numericValue.toFixed(3), kB: Math.round(a['total-byte-weight'].numericValue / 1024), foresp: a['network-requests'].details.items.length, lcpEl: (a['largest-contentful-paint-element']?.details?.items?.[0]?.items?.[0]?.node?.selector || '').slice(0, 60) });
  }
  if (!m.length) continue;
  rader.push({ sti, form, kjoringer: m.length, poeng: median(m.map((x) => x.poeng)), LCP: median(m.map((x) => x.LCP)), FCP: median(m.map((x) => x.FCP)), TBT: median(m.map((x) => x.TBT)), CLS: median(m.map((x) => x.CLS)), kB: m[0].kB, foresp: m[0].foresp, lcpEl: m[0].lcpEl });
}
srv.close();
console.table(rader);
fs.writeFileSync(`${ut}/ytelse.json`, JSON.stringify(rader, null, 1));
