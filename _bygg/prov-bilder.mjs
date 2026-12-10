#!/usr/bin/env node
// Lager de to bildene som vises på /prov/ når skript er slått av: kontoret og telefonen slik prøveutgaven starter.
// Kjør etter endringer i utseendet: node _bygg/prov-bilder.mjs   (trenger playwright-core, Chrome og cwebp)
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { start, ROT } from './server.mjs';
let chromium;
for (const k of [process.env.PLAYWRIGHT_DIR, '/Users/kristian/Apper/Radoninspektoren', process.cwd()].filter(Boolean)) { try { ({ chromium } = createRequire(k + '/node_modules/')('playwright-core')); break; } catch {} }
if (!chromium) throw new Error('Fant ikke playwright-core. Sett PLAYWRIGHT_DIR.');
const { srv, base } = await start();
const nett = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] });
const s = await nett.newPage({ viewport: { width: 1440, height: 1000 }, colorScheme: 'light', reducedMotion: 'reduce', deviceScaleFactor: 2 });
await s.goto(base + '/prov/', { waitUntil: 'networkidle' }); await s.evaluate(() => document.fonts.ready);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'prov-'));
for (const [navn, sel, b] of [['kontor', '#sim-pc', 1200], ['telefon', '#sim-tlf', 600]]) {
  await s.locator(sel).screenshot({ path: `${tmp}/${navn}.png` });
  const r = spawnSync('cwebp', ['-quiet', '-q', '82', '-resize', String(b), '0', `${tmp}/${navn}.png`, '-o', path.join(ROT, `prov/bilder/${navn}.webp`)], { stdio: 'inherit' });
  if (r.status !== 0) throw new Error('cwebp feilet');
}
await nett.close(); srv.close();
console.log('Bilder i prov/bilder/. Husk å rette width/height i _bygg/prov.mjs hvis formatet er endret.');
