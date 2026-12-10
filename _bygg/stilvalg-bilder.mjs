#!/usr/bin/env node
// Bilder til stilvalget (jobb 1548): dagens side (0) og de tre forslagene (?stil=1|2|3) i ekte Chrome, uten lyd.
//   node _bygg/stilvalg-bilder.mjs <utmappe> [--stil 0,1,2,3]
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { start } from './server.mjs';
let chromium;
for (const k of [process.env.PLAYWRIGHT_DIR, '/Users/kristian/Apper/Elektrikerhjelpen-kontor', '/Users/kristian/Apper/Radoninspektoren', process.cwd()].filter(Boolean)) { try { ({ chromium } = createRequire(k + '/node_modules/')('playwright-core')); break; } catch {} }
if (!chromium) throw new Error('Fant ikke playwright-core. Sett PLAYWRIGHT_DIR.');
const ut = process.argv[2]; if (!ut || ut.startsWith('--')) throw new Error('Mangler utmappe');
const i = process.argv.indexOf('--stil');
const stiler = (i < 0 ? '0,1,2,3' : process.argv[i + 1]).split(',');
fs.mkdirSync(ut, { recursive: true });
const { srv, base } = await start();
const nett = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] });
for (const stil of stiler) for (const w of [1440, 390]) for (const modus of ['lys', 'mork']) {
  const smal = w < 800, q = stil === '0' ? '' : '?stil=' + stil;
  const kx = await nett.newContext({ viewport: { width: w, height: smal ? 844 : 900 }, hasTouch: smal, colorScheme: modus === 'lys' ? 'light' : 'dark', reducedMotion: 'reduce', deviceScaleFactor: smal ? 2 : 1 });
  const s = await kx.newPage();
  const bilde = async (navn) => { await s.waitForTimeout(350); await s.screenshot({ path: path.join(ut, `s${stil}-${navn}-${w}-${modus}.png`) }); };
  const til = (sel, dy = 0) => s.evaluate(([x, dy]) => { const e = document.querySelector(x); scrollTo({ top: e.getBoundingClientRect().top + scrollY + dy, behavior: 'instant' }); }, [sel, dy]);
  const trykk = (l) => (smal ? l.tap() : l.click());
  await s.goto(base + '/' + q, { waitUntil: 'networkidle' }); await s.evaluate(() => document.fonts.ready);
  await bilde('1-forside-topp');
  if (modus === 'lys') {
    await til('#startpakken', -16); await bilde('2-forside-tilbud');
    await til('#skreddersydd', -8); await bilde('3-forside-simulator');
    await til('#prov', -8); await bilde('3b-forside-simulator-skjerm');
    await til('#slik', -8); await bilde('6-forside-slik');
    await til('#elektrikerhjelpen', -8); await bilde('7-forside-eh');
    await s.goto(base + '/prov/' + q, { waitUntil: 'networkidle' }); await s.evaluate(() => document.fonts.ready);
    await bilde('4-prov-topp');
    if (smal) {
      await til('.sim-styr', -4); await bilde('4b-prov-kalender-telefon');
      await s.locator('[data-enhet-knapp=pc]').tap(); await til('.sim-styr', -4); await bilde('4c-prov-kalender-kontor');
      await s.locator('[data-enhet-knapp=tlf]').tap(); await trykk(s.locator('#sim-tlf [data-apne=j4]').first()); await til('.sim-styr', -4); await bilde('5-prov-jobb');
    } else {
      await til('#sim', -70); await bilde('4b-prov-kalender');
      await trykk(s.locator('#sim-pc [data-jobb=j9]').first()); await trykk(s.locator('#sim-tlf [data-apne=j4]').first()); await til('#sim', -70); await bilde('5-prov-jobb');
    }
  }
  await kx.close();
}
await nett.close(); srv.close();
console.log('Bilder i', ut);
