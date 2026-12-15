#!/usr/bin/env node
// MotionSites-forsøket (jobb 1801): stillbilder, enkel kontroll og film uten lyd av en side, PC og telefon.
//   node _bygg/ms-film.mjs <utmappe> <navn> <sti> [--film] [--rolig]
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { start } from './server.mjs';
let chromium;
for (const k of [process.env.PLAYWRIGHT_DIR, '/Users/kristian/Apper/Radoninspektoren', process.cwd()].filter(Boolean)) { try { ({ chromium } = createRequire(k + '/node_modules/')('playwright-core')); break; } catch {} }
if (!chromium) throw new Error('Fant ikke playwright-core. Sett PLAYWRIGHT_DIR.');
const [ut, navn, sti] = process.argv.slice(2), film = process.argv.includes('--film'), rolig = process.argv.includes('--rolig');
if (!ut || !navn || !sti) throw new Error('Bruk: ms-film.mjs <utmappe> <navn> <sti>');
fs.mkdirSync(ut, { recursive: true });
const { srv, base } = await start();
const rapport = {};
for (const [enhet, w, h] of [['pc', 1440, 900], ['telefon', 390, 844]]) {
  const tlf = w < 800;
  const nett = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] });
  const felles = { viewport: { width: w, height: h }, hasTouch: tlf, isMobile: tlf, colorScheme: 'light', reducedMotion: rolig ? 'reduce' : 'no-preference' };
  let kx = await nett.newContext({ ...felles, deviceScaleFactor: tlf ? 2 : 1 });
  let s = await kx.newPage();
  const feil = [];
  s.on('console', (m) => m.type() === 'error' && feil.push(m.text().slice(0, 200)));
  s.on('pageerror', (e) => feil.push(String(e).slice(0, 200)));
  s.on('response', (r) => r.status() >= 400 && feil.push(`${r.url()} ${r.status()}`));
  const f = `${ut}/${navn}-${enhet}${rolig ? '-rolig' : ''}`;
  await s.goto(base + sti, { waitUntil: 'domcontentloaded' });
  await s.waitForTimeout(350); await s.screenshot({ path: `${f}-tidlig.png` });
  await s.waitForLoadState('networkidle'); await s.evaluate(() => document.fonts.ready); await s.waitForTimeout(2200);
  await s.screenshot({ path: `${f}-topp.png` });
  const hoyde = await s.evaluate(() => document.documentElement.scrollHeight);
  // Rull gjennom siden så alt som fases inn er synlig, og ta ett bilde per skjermhøyde.
  let nr = 1;
  for (let y = h * .9; y < hoyde - h + 1; y += h * .9) { await s.evaluate((y) => scrollTo({ top: y, behavior: 'instant' }), y); await s.waitForTimeout(1100); await s.screenshot({ path: `${f}-rull${String(nr++).padStart(2, '0')}.png` }); }
  await s.evaluate(() => scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' })); await s.waitForTimeout(1100); await s.screenshot({ path: `${f}-bunn.png` });
  rapport[enhet] = await s.evaluate(() => { const vw = document.documentElement.clientWidth; return {
    hoyde: document.documentElement.scrollHeight, sideveis: document.documentElement.scrollWidth > vw + 1,
    forBrede: [...document.querySelectorAll('body *')].filter((e) => e.getBoundingClientRect().right > vw + 1 && getComputedStyle(e).position !== 'fixed').slice(0, 6).map((e) => e.tagName.toLowerCase() + '.' + String(e.className).split(' ')[0]),
    bilderSomMangler: [...document.images].filter((i) => i.complete && !i.naturalWidth).map((i) => i.src), skrifter: [...new Set([...document.fonts].filter((x) => x.status === 'loaded').map((x) => x.family))],
    h1: getComputedStyle(document.querySelector('h1')).fontSize + ' ' + getComputedStyle(document.querySelector('h1')).fontFamily.slice(0, 20),
    smaaKnapper: [...document.querySelectorAll('a,button')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.height < 40 && getComputedStyle(e).display !== 'inline'; }).map((e) => e.textContent.trim().slice(0, 24) + ' ' + Math.round(e.getBoundingClientRect().height)).slice(0, 8) }; });
  rapport[enhet].feil = feil;
  await kx.close();
  if (film) {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ms-'));
    kx = await nett.newContext({ ...felles, deviceScaleFactor: tlf ? 2 : 1, recordVideo: { dir: tmp, size: { width: w, height: h } } });
    s = await kx.newPage();
    await s.goto(base + sti, { waitUntil: 'networkidle' }); await s.evaluate(() => document.fonts.ready);
    await s.waitForTimeout(2600);
    await s.evaluate(async () => {
      document.documentElement.style.scrollBehavior = 'auto';
      const slutt = document.documentElement.scrollHeight - innerHeight, ms = Math.min(34000, Math.max(14000, slutt * 5.5));
      await new Promise((ferdig) => { const t0 = performance.now(); const steg = (naa) => { const p = Math.min(1, (naa - t0) / ms); scrollTo({ top: slutt * p, behavior: 'instant' }); p < 1 ? requestAnimationFrame(steg) : ferdig(); }; requestAnimationFrame(steg); });
    });
    await s.waitForTimeout(1200);
    await kx.close();
    const webm = path.join(tmp, fs.readdirSync(tmp).find((x) => x.endsWith('.webm')));
    const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', webm, '-an', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '23', '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2', '-movflags', '+faststart', `${ut}/${navn}-${enhet}.mp4`], { stdio: 'inherit' });
    if (r.status !== 0) throw new Error('ffmpeg feilet');
  }
  await nett.close();
}
srv.close();
console.log(JSON.stringify(rapport, null, 1));
