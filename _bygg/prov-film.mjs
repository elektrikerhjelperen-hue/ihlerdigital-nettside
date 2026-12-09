#!/usr/bin/env node
// Tar opp to korte filmer uten lyd av prøveutgaven (jobb 1480): besøkeren skriver firmanavn, velger fag og farge, og «Vis meg en arbeidsdag» spilles av.
//   node _bygg/prov-film.mjs <utmappe>      → prov-pc.mp4 (1440 px) og prov-telefon.mp4 (390 px). Trenger playwright-core, Chrome og ffmpeg.
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { start } from './server.mjs';
let chromium;
for (const k of [process.env.PLAYWRIGHT_DIR, '/Users/kristian/Apper/Radoninspektoren', process.cwd()].filter(Boolean)) { try { ({ chromium } = createRequire(k + '/node_modules/')('playwright-core')); break; } catch {} }
if (!chromium) throw new Error('Fant ikke playwright-core. Sett PLAYWRIGHT_DIR.');
const ut = process.argv[2]; if (!ut) throw new Error('Mangler utmappe');
fs.mkdirSync(ut, { recursive: true });
const { srv, base } = await start();
for (const [navn, w, h, firma, fag, farge] of [['prov-pc', 1440, 900, 'Fjellrør AS', 'rorlegger', ''], ['prov-telefon', 390, 844, 'Lia Bygg', 'tomrer', 'oransje']]) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'film-'));
  // Telefonfilmen tas opp i dobbel oppløsning, så liten tekst kan leses (Chrome-flagget gjør at opptaket får alle pikslene).
  const nett = await chromium.launch({ channel: 'chrome', args: ['--mute-audio', ...(w < 800 ? ['--force-device-scale-factor=2'] : [])] });
  const kx = await nett.newContext({ viewport: { width: w, height: h }, hasTouch: w < 800, colorScheme: 'light', reducedMotion: 'no-preference', recordVideo: { dir: tmp, size: { width: w < 800 ? w * 2 : w, height: w < 800 ? h * 2 : h } } });
  const s = await kx.newPage();
  await s.goto(base + '/prov/', { waitUntil: 'networkidle' }); await s.evaluate(() => document.fonts.ready);
  await s.waitForTimeout(1200);
  await s.locator('#p-firma').click(); await s.locator('#p-firma').pressSequentially(firma, { delay: 110 });
  await s.waitForTimeout(900);
  await s.locator(`input[name=fag][value=${fag}]`).check({ force: true }); await s.waitForTimeout(1100);
  if (farge) { await s.locator(`input[name=farge][value=${farge}]`).check({ force: true }); await s.waitForTimeout(1000); }
  await s.keyboard.press('Escape'); await s.evaluate(() => document.activeElement.blur());
  await s.evaluate(() => document.querySelector('#prov').scrollIntoView({ behavior: 'smooth', block: 'start' })); await s.waitForTimeout(1600);
  await s.locator('#sim-spill').click();
  await s.waitForFunction(() => document.querySelector('#sim-tekst').textContent.includes('Det var en arbeidsdag'), null, { timeout: 90000 });
  await s.waitForTimeout(2500);
  await kx.close(); await nett.close();
  const webm = path.join(tmp, fs.readdirSync(tmp).find((f) => f.endsWith('.webm')));
  const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', webm, '-an', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '23', '-vf', w < 800 ? 'scale=780:-2' : 'scale=1440:-2', '-movflags', '+faststart', `${ut}/${navn}.mp4`], { stdio: 'inherit' });
  if (r.status !== 0) throw new Error('ffmpeg feilet');
  console.log(`${ut}/${navn}.mp4`);
}
srv.close();
