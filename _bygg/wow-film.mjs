#!/usr/bin/env node
// «En arbeidsdag» (jobb 1774): stillbilder underveis og film uten lyd av rullingen gjennom delen, PC og telefon.
//   node _bygg/wow-film.mjs <utmappe> [--bare-bilder] [--mork] [--sti /forhandsvisning/wow/]
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { start } from './server.mjs';
let chromium;
for (const k of [process.env.PLAYWRIGHT_DIR, '/Users/kristian/Apper/Radoninspektoren', process.cwd()].filter(Boolean)) { try { ({ chromium } = createRequire(k + '/node_modules/')('playwright-core')); break; } catch {} }
if (!chromium) throw new Error('Fant ikke playwright-core. Sett PLAYWRIGHT_DIR.');
const arg = process.argv.slice(2), ut = arg[0]; if (!ut || ut.startsWith('--')) throw new Error('Mangler utmappe');
const bare = arg.includes('--bare-bilder'), mork = arg.includes('--mork');
const sti = arg.includes('--sti') ? arg[arg.indexOf('--sti') + 1] : '/forhandsvisning/wow/';
fs.mkdirSync(ut, { recursive: true });
const { srv, base } = await start();
const PUNKTER = [0, .04, .1, .15, .2, .3, .38, .46, .52, .6, .68, .74, .8, .88, .93, 1];
for (const [navn, w, h] of [['pc', 1440, 900], ['telefon', 390, 844]]) {
  const tlf = w < 800;
  const nett = await chromium.launch({ channel: 'chrome', args: ['--mute-audio', ...(tlf ? ['--force-device-scale-factor=2'] : [])] });
  const felles = { viewport: { width: w, height: h }, hasTouch: tlf, isMobile: tlf, colorScheme: mork ? 'dark' : 'light', reducedMotion: 'no-preference' };
  const lengde = () => { const b = document.querySelector('.wow-bane'), s = document.querySelector('.wow-scene'); const topp = b.getBoundingClientRect().top + scrollY - parseFloat(getComputedStyle(s).top); return [topp, b.offsetHeight - s.offsetHeight]; };
  // Stillbilder
  let kx = await nett.newContext({ ...felles, deviceScaleFactor: tlf ? 2 : 1 });
  let s = await kx.newPage();
  await s.goto(base + sti, { waitUntil: 'networkidle' }); await s.evaluate(() => document.fonts.ready);
  for (const p of PUNKTER) {
    await s.evaluate(([f, p]) => { const [a, l] = (0, eval)('(' + f + ')')(); scrollTo({ top: a + l * p, behavior: 'instant' }); }, [lengde.toString(), p]);
    await s.waitForTimeout(p === 0 ? 1500 : 1100);
    await s.screenshot({ path: `${ut}/${navn}${mork ? '-mork' : ''}-${String(Math.round(p * 100)).padStart(3, '0')}.png` });
  }
  await kx.close();
  if (!bare) {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wow-'));
    kx = await nett.newContext({ ...felles, recordVideo: { dir: tmp, size: { width: tlf ? w * 2 : w, height: tlf ? h * 2 : h } } });
    s = await kx.newPage();
    await s.goto(base + sti, { waitUntil: 'networkidle' }); await s.evaluate(() => document.fonts.ready);
    await s.waitForTimeout(1800);
    await s.evaluate(async ([f]) => {
      const [a, l] = (0, eval)('(' + f + ')')();
      const rull = (fra, til, ms) => new Promise((ferdig) => { const t0 = performance.now(); const steg = (naa) => { const p = Math.min(1, (naa - t0) / ms); scrollTo({ top: fra + (til - fra) * p, behavior: 'instant' }); p < 1 ? requestAnimationFrame(steg) : ferdig(); }; requestAnimationFrame(steg); });
      await rull(0, a, 2200); await new Promise((r) => setTimeout(r, 700));
      await rull(a, a + l, 30000); await new Promise((r) => setTimeout(r, 900));
      await rull(a + l, a + l + innerHeight * .9, 1500);
    }, [lengde.toString()]);
    await s.waitForTimeout(800);
    await kx.close();
    const webm = path.join(tmp, fs.readdirSync(tmp).find((f) => f.endsWith('.webm')));
    const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', webm, '-an', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '22', '-vf', tlf ? 'scale=780:-2' : 'scale=1440:-2', '-movflags', '+faststart', `${ut}/arbeidsdag-${navn}.mp4`], { stdio: 'inherit' });
    if (r.status !== 0) throw new Error('ffmpeg feilet');
    console.log(`${ut}/arbeidsdag-${navn}.mp4`);
  }
  await nett.close();
}
srv.close();
