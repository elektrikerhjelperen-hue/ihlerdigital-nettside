#!/usr/bin/env node
// Skjermbilder i ekte Chrome (playwright-core), uten lyd.
//   node _bygg/skjermbilder.mjs <utmappe> [--sti /] [--bredder 320,390,768,1440] [--modus lys,mork] [--hel] [--utsnitt topp,midt,bunn] [--nojs] [--stor-tekst] [--bevegelse]
// --utsnitt: ruller til 0 %, midten og bunnen og tar ett bilde av skjermflaten hvert sted. --hel: hele siden i ett bilde.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import { start } from './server.mjs';
const kand = [process.env.PLAYWRIGHT_DIR, '/Users/kristian/Apper/Elektrikerhjelpen-kontor', '/tmp/pw660', process.cwd()].filter(Boolean);
let chromium;
for (const k of kand) { try { ({ chromium } = createRequire(k + '/node_modules/')('playwright-core')); break; } catch {} }
if (!chromium) throw new Error('Fant ikke playwright-core. Sett PLAYWRIGHT_DIR.');
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : process.argv[i + 1]; };
const har = (n) => process.argv.includes('--' + n);
const ut = process.argv[2]; if (!ut || ut.startsWith('--')) throw new Error('Mangler utmappe');
const stier = arg('sti', '/').split(','), bredder = arg('bredder', '320,390,768,1440').split(',').map(Number), modi = arg('modus', 'lys,mork').split(',');
const utsnitt = har('hel') ? [] : arg('utsnitt', 'topp,midt,bunn').split(',');
const navn = arg('navn', '');
fs.mkdirSync(ut, { recursive: true });
const { srv, base } = await start();
const nett = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] });
for (const modus of modi) for (const b of bredder) {
  const side = await nett.newPage({ viewport: { width: b, height: b < 800 ? (b <= 320 ? 568 : 844) : 900 }, colorScheme: modus === 'lys' ? 'light' : 'dark', reducedMotion: har('bevegelse') ? 'no-preference' : 'reduce', deviceScaleFactor: b < 800 ? 2 : 1, javaScriptEnabled: !har('nojs') });
  for (const s of stier) {
    await side.goto(base + s, { waitUntil: 'networkidle' });
    if (har('stor-tekst')) await side.addStyleTag({ content: 'html{font-size:200%!important}' });
    // Ruller gjennom siden så alt late lastes. Ventingen skjer her ute, så det virker også når skript er slått av på siden.
    for (let y = 0, hh = 1; y < hh; y += 500) { hh = await side.evaluate((y) => { scrollTo(0, y); return document.documentElement.scrollHeight; }, y); await side.waitForTimeout(40); }
    await side.evaluate(() => scrollTo(0, 0)); await side.waitForTimeout(300);
    for (const k of arg('klikk', '').split(',').filter(Boolean)) { await side.locator(k).scrollIntoViewIfNeeded(); await side.locator(k).click(); await side.waitForTimeout(700); }
    const fil = (x) => `${ut}/${navn && stier.length > 1 ? navn + '-' : ''}${navn && stier.length < 2 ? navn : (s === '/' ? 'forside' : s.replace(/^\/|\/$|\.html$/g, '').replace(/\//g, '-'))}-${b}-${modus}${x ? '-' + x : ''}.png`;
    if (har('hel')) { await side.evaluate(() => scrollTo(0, document.body.scrollHeight)); await side.waitForTimeout(300); await side.evaluate(() => scrollTo(0, 0)); await side.waitForTimeout(200); await side.screenshot({ path: fil(''), fullPage: true }); }
    if (arg('element', '')) { await side.locator(arg('element', '')).scrollIntoViewIfNeeded(); await side.waitForTimeout(600); await side.locator(arg('element', '')).screenshot({ path: fil('del') }); continue; }
    for (const u of utsnitt) {
      const vh = side.viewportSize().height;
      const h = await side.evaluate(() => document.documentElement.scrollHeight);
      const y = u === 'topp' ? 0 : u === 'bunn' ? h - vh : /^\d+$/.test(u) ? Math.round((h - vh) * u / 100) : Math.round((h - vh) / 2);
      await side.evaluate((y) => scrollTo({ top: y, behavior: 'instant' }), y); await side.waitForTimeout(900);
      await side.screenshot({ path: fil(u) });
    }
  }
  await side.close();
}
await nett.close(); srv.close();
console.log('Skjermbilder i', ut);
