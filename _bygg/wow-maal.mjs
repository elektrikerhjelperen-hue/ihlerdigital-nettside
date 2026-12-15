#!/usr/bin/env node
// Måler i ekte Chrome (jobb 1774): LCP, CLS og hentet datamengde ved lasting, og bildetakten mens man ruller gjennom «En arbeidsdag».
// Kjøres med vindu (utenfor skjermen): uten vindu tegner Chrome bare 8–12 bilder i sekundet også på en tom side, så bildetakten blir feil.
// Telefonmålingen kjøres med 4x tregere prosessor (som Lighthouse). Tallene er fra den lokale serveren, så nett-tid er ikke med.
//   node _bygg/wow-maal.mjs <utmappe> [sti ...]     standard: / og /forhandsvisning/wow/
import { createRequire } from 'node:module';
import fs from 'node:fs';
import { start } from './server.mjs';
let chromium;
for (const k of [process.env.PLAYWRIGHT_DIR, '/Users/kristian/Apper/Radoninspektoren', process.cwd()].filter(Boolean)) { try { ({ chromium } = createRequire(k + '/node_modules/')('playwright-core')); break; } catch {} }
if (!chromium) throw new Error('Fant ikke playwright-core. Sett PLAYWRIGHT_DIR.');
const ut = process.argv[2]; if (!ut) throw new Error('Mangler utmappe');
const stier = process.argv.slice(3).length ? process.argv.slice(3) : ['/', '/forhandsvisning/wow/'];
fs.mkdirSync(ut, { recursive: true });
const { srv, base } = await start();
const nett = await chromium.launch({ channel: 'chrome', headless: false, args: ['--mute-audio', '--window-position=3000,3000', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--disable-background-timer-throttling'] });
const rader = [];
for (const sti of stier) for (const [form, w, h, treg] of [['telefon', 390, 844, 4], ['pc', 1440, 900, 1]]) {
  const lcp = [], cls = [], kb = [];
  let rull = null;
  for (let runde = 0; runde < 3; runde++) {
    const kx = await nett.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: form === 'telefon' ? 2 : 1, isMobile: form === 'telefon', hasTouch: form === 'telefon' });
    const s = await kx.newPage();
    const cdp = await kx.newCDPSession(s);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: treg });
    await s.addInitScript(() => {
      window.__m = { lcp: 0, cls: 0 };
      new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__m.lcp = e.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true });
      new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__m.cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
    });
    await s.goto(base + sti, { waitUntil: 'load' });
    await s.waitForTimeout(1500);
    const m = await s.evaluate(() => ({ ...window.__m, kb: performance.getEntriesByType('resource').reduce((a, r) => a + (r.transferSize || r.encodedBodySize || 0), 0) / 1024 }));
    lcp.push(m.lcp); cls.push(m.cls); kb.push(m.kb);
    if (runde === 0 && await s.locator('.wow-paa').count()) {
      // Rull jevnt gjennom hele delen og mål tiden mellom bildene nettleseren tegner.
      rull = await s.evaluate(async () => {
        const b = document.querySelector('.wow-bane'), fra = b.getBoundingClientRect().top + scrollY - 200, til = fra + b.offsetHeight + 200;
        scrollTo({ top: fra, behavior: 'instant' }); await new Promise((r) => setTimeout(r, 1200));
        const tider = []; let sist = performance.now(); const t0 = sist, varighet = 9000;
        await new Promise((ferdig) => { const steg = (naa) => { tider.push(naa - sist); sist = naa; const p = (naa - t0) / varighet; scrollTo({ top: fra + (til - fra) * Math.min(1, p), behavior: 'instant' }); p < 1 ? requestAnimationFrame(steg) : ferdig(); }; requestAnimationFrame(steg); });
        tider.shift(); tider.sort((a, c) => a - c);
        const snitt = tider.reduce((a, c) => a + c, 0) / tider.length;
        return { bilder: tider.length, fps: +(1000 / snitt).toFixed(1), p95ms: +tider[Math.floor(tider.length * .95)].toFixed(1), verstMs: +tider.at(-1).toFixed(1), over33ms: tider.filter((x) => x > 33.4).length };
      });
    }
    await kx.close();
  }
  const med = (a) => a.sort((x, y) => x - y)[1];
  rader.push({ sti, form, 'LCP ms': Math.round(med(lcp)), CLS: +med(cls).toFixed(3), 'kB ved lasting': Math.round(med(kb)), ...(rull ? { 'fps ved rulling': rull.fps, 'p95 ms': rull.p95ms, 'verst ms': rull.verstMs, 'bilder over 33 ms': rull.over33ms } : {}) });
}
await nett.close(); srv.close();
console.table(rader);
fs.writeFileSync(`${ut}/maal.json`, JSON.stringify(rader, null, 1));
