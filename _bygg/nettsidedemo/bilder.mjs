// Skjermbilder av demosidene slik de er i repoet (eller på nett med --live). Bildene til samlesiden: --samle.
//   node _bygg/nettsidedemo/bilder.mjs [--samle] [--live] [--ut <mappe>]
import { writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { start } from '../server.mjs';
const { chrome } = await import(`${homedir()}/Apper-filer/Firma/nettsidefabrikk/lokal/chrome.mjs`);
const a = process.argv.slice(2), samle = a.includes('--samle'), live = a.includes('--live');
const ut = samle ? resolve(import.meta.dirname, '../../demo/nettside/bilder') : resolve(a[a.indexOf('--ut') + 1]); mkdirSync(ut, { recursive: true });
const s = live ? null : await start(), rot = live ? 'https://ihlerdigital.no' : s.base, c = await chrome();
const ider = ['iddefjord-ror', 'skakadalen-laft', 'maurnes-motor', 'sundekleiv-maler'];
try {
  const f = await c.fane();
  for (const [navn, w, h, skala] of samle ? [['telefon', 390, 700, 2]] : [['telefon', 390, 844, 2], ['pc', 1440, 900, 1]]) {
    await f.storrelse(w, h, w < 700, skala);
    for (const id of samle ? ider : ['', ...ider]) {
      await f.gaa(`${rot}/demo/nettside/${id ? `${id}/` : ''}`); await f.js('document.fonts.ready.then(()=>1)'); await f.vent(600);
      if (samle) {
        const png = join(ut, `${id}.png`); writeFileSync(png, await f.bilde());
        execFileSync('cwebp', ['-quiet', '-q', '80', png, '-o', join(ut, `${id}.webp`)]); rmSync(png);
      } else {
        await f.js(`(async()=>{for(const i of document.images){i.loading='eager';await i.decode().catch(()=>{})}return 1})()`);
        writeFileSync(join(ut, `${id || 'samleside'}-${navn}.png`), await f.bilde(true));
        console.log(navn, id || 'samleside', await f.js(`JSON.stringify({bredde:document.documentElement.scrollWidth,brutt:[...document.images].filter(i=>!i.naturalWidth).length})`));
      }
    }
  }
} finally { await c.lukk(); s?.srv.close(); }
