// Bilder av demosidene til /forhandsvisning/firma/ (jobb 2794). Kjøres på nytt når demo/nettside/ er bygget om.
//   node _bygg/firmaside/bilder.mjs
// Forsider og skjema: slik demosidene ligger i repoet. «Jobber vi har gjort» med den nye jobben: nettsidefabrikken bygger
// siden fra en jobbmappe (jobber/<id>/), slik den får den fra verktøyet. Ingenting settes sammen for hånd.
import { cpSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync, existsSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { tmpdir, homedir } from 'node:os';
import { join, resolve, extname } from 'node:path';
import { start } from '../server.mjs';
const FABRIKK = `${homedir()}/Apper-filer/Firma/nettsidefabrikk`, KRAN = `${homedir()}/Apper-filer/Firma/pakkeside/side/bilder`;
const UT = resolve(import.meta.dirname, '../../forhandsvisning/firma/bilder'); mkdirSync(UT, { recursive: true });
const { chrome } = await import(`${FABRIKK}/lokal/chrome.mjs`), { bygg } = await import(`${FABRIKK}/bygg.mjs`);
const tmp = mkdtempSync(join(tmpdir(), 'firmaside2794-'));
const TYPE = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };

// Kopi av Iddefjord Rør med jobben fra verktøyet.
const kunde = join(tmp, 'iddefjord-ror'); cpSync(join(FABRIKK, 'kunder/iddefjord-ror'), kunde, { recursive: true });
const fj = JSON.parse(readFileSync(join(kunde, 'firma.json'), 'utf8'));
fj.nettside.arbeid = fj.nettside.arbeid.filter((a) => !/Hovedkran som satt fast/.test(a.tittel)); // samme jobb sto der fra før, uten bilder
fj.nettside.blokker.arbeid.overskrift = '2026 og 2027'; // i januar skrives overskriften om i kundens fil
fj.nettside.sider['/arbeid/'].ingress = 'De nyeste står først. Vi skriver hva det var og i hvilken kommune.';
writeFileSync(join(kunde, 'firma.json'), JSON.stringify(fj));
const jm = join(kunde, 'jobber/hovedkr1'); mkdirSync(jm, { recursive: true });
const maal = (f) => { const t = execFileSync('sips', ['-g', 'pixelWidth', '-g', 'pixelHeight', f], { encoding: 'utf8' }); return [+t.match(/pixelWidth: (\d+)/)[1], +t.match(/pixelHeight: (\d+)/)[1]]; };
// Kameradata tas bort, slik verktøyet gjør før bildene går videre.
const utenKameradata = (fra, til) => execFileSync('python3', ['-c', 'import sys;from PIL import Image,ImageOps;ImageOps.exif_transpose(Image.open(sys.argv[1])).convert("RGB").save(sys.argv[2],quality=90)', fra, til], { cwd: '/' });
const jb = [['kran-for.jpg', 'Den gamle hovedkrana'], ['kran-etter.jpg', 'Nye kuleventiler']].map(([f, alt], i) => { const plass = i ? 5 : 1, mal = join(jm, `${plass}.jpg`); utenKameradata(join(KRAN, f), mal); const [bredde, hoyde] = maal(mal); return { plass, alt, bredde, hoyde, fil: `${plass}.jpg` }; });
writeFileSync(join(jm, 'jobb.json'), JSON.stringify({ versjon: 1, id: 'hovedkr1', firma: 'iddefjord-ror', tittel: 'Hovedkran som satt fast', tjeneste: 'hovedkran', kommune: 'Aremark', maaned: '2027-01', setninger: ['Krana fra 1961 gikk ikke rundt.', 'Vi byttet den på to timer, med vannet stengt i kummen.'], bilder: jb, endret: '2027-01-15T12:00:00Z', samtykke: { fra: 'huseier', dato: '2027-01-12', spurt_av: 'Marit', kanaler: ['nettside'] }, kilde: 'haand' }));
const { side } = await bygg(kunde, { ut: join(tmp, 'ut') });
const srv2 = createServer((q, s) => { let f = join(side, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (existsSync(f) && statSync(f).isDirectory()) f = join(f, 'index.html'); if (!existsSync(f)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPE[extname(f)] ?? 'application/octet-stream' }); s.end(readFileSync(f)); }).listen(0);
await new Promise((r) => srv2.once('listening', r));

const { srv, base } = await start(), c = await chrome();
const lagre = (navn, png, kv = 82) => { const p = join(tmp, `${navn}.png`); writeFileSync(p, png); execFileSync('cwebp', ['-quiet', '-q', String(kv), '-resize', '780', '0', p, '-o', join(UT, `${navn}.webp`)]); const [w, h] = maal(p); console.log(navn, w, h, statSync(join(UT, `${navn}.webp`)).size); };
try {
  const f = await c.fane();
  const klar = async (url) => { await f.gaa(url); await f.js(`document.fonts.ready.then(()=>1)`); await f.js(`(async()=>{for(const i of document.images){i.loading='eager';await i.decode().catch(()=>{})}return 1})()`); await f.vent(300); };
  await f.storrelse(390, 844, true, 2);
  for (const id of ['iddefjord-ror', 'skakadalen-laft', 'maurnes-motor', 'sundekleiv-maler']) { await klar(`${base}/demo/nettside/${id}/`); lagre(`side-${id}`, await f.bilde()); }
  await klar(`http://localhost:${srv2.address().port}/arbeid/`);
  await f.js(`(()=>{const h=[...document.querySelectorAll('h1')][0];scrollTo(0,h.getBoundingClientRect().top+scrollY-24);return 1})()`); await f.vent(200);
  lagre('jobber-med-ny', await f.bilde());
  // Skjemaet på demosiden, fylt ut slik kunden i fortellingen gjør det. Demoteksten og bunnlinja skjules i utsnittet.
  await f.storrelse(390, 1500, true, 2); await klar(`${base}/demo/nettside/iddefjord-ror/kontakt/`);
  await f.js(`(()=>{const s=document.querySelector('[data-skjema]');const v=(t)=>[...s.querySelectorAll('label')].find(l=>l.textContent.trim()===t).querySelector('input').click();
    v('Ny hovedkran');v('Den sitter fast');s.navn.value='Gerd Solli';s.telefon.value='400 00 000';s.sted.value='Aremark';s.tekst.value='Hovedkrana i kjelleren går ikke rundt. Huset er fra 1961. Passer best på formiddagen.';
    const st=document.createElement('style');st.textContent='.fast,p.demo{display:none!important}';document.head.append(st);document.activeElement.blur();return 1})()`);
  const r = await f.js(`(()=>{const s=document.querySelector('[data-skjema]').getBoundingClientRect(),t=document.querySelector('[data-skjema] textarea').getBoundingClientRect();return {y:s.top+scrollY-20,h:t.bottom-s.top+44}})()`);
  lagre('skjema', Buffer.from((await f.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: r.y, width: 390, height: r.h, scale: 1 } })).data, 'base64'));
} finally { await c.lukk(); srv.close(); srv2.close(); rmSync(tmp, { recursive: true, force: true }); }
