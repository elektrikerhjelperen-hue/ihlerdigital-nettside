// Bildene på forsiden (jobb 2101): ekte skjermbilder fra firmaverktøyet (Grunnmur) i ekte Chrome mot TESTBASEN, med det
// oppdiktede demofirmaet i _bygg/demofirma/ (Kvernstua Elektro AS) lagt oppå firmaer/ditt-firma. Bare oppdiktede data;
// demofirmaet ryddes bort fra testbasen til slutt (ryddDemo).
//   node _bygg/forside-bilder.mjs [råmappe] [--dag 2027-01-11]
// Råbildene (PNG) havner i råmappa (standard /tmp/forside-bilder); webp-filene skrives rett i forside/bilder/ og bilder/forside/.
// Dagen er en vanlig mandag uten helligdager i uka, så bildene ikke viser jul eller en helg. Nettleserens klokke settes dit.
// Demo-merket øverst skjules i bildene: et ekte firma har det ikke. Grunnmur: GRUNNMUR=<mappe> (standard ~/Apper/Grunnmur).
import { mkdirSync, writeFileSync, rmSync, readFileSync, cpSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

process.env.TZ = 'Europe/Oslo';
const HER = dirname(fileURLToPath(import.meta.url));
const NETTSIDE = join(HER, '..');
const GM = process.env.GRUNNMUR ?? join(homedir(), 'Apper', 'Grunnmur');
const arg = process.argv.slice(2);
const dagArg = arg.includes('--dag') ? arg[arg.indexOf('--dag') + 1] : '2027-01-11';
const RAA = arg.find((a, i) => !a.startsWith('--') && arg[i - 1] !== '--dag') ?? '/tmp/forside-bilder';
mkdirSync(RAA, { recursive: true });
if (!process.env.DB_URL) process.env.DB_URL = execFileSync('zsh', ['-c', `source '${join(GM, 'verktoy/testbase.sh')}' && printf %s "$DB_URL"`], { encoding: 'utf8' });

const { lagServer } = await import(join(GM, 'verktoy/server.mjs'));
const { oppsettFor, finnChromium } = await import(join(GM, 'verktoy/nytt-firma.mjs'));
const { taLas } = await import(join(GM, 'verktoy/testbase-las.mjs'));
const { lagPalett } = await import(join(GM, 'verktoy/firmaoppsett.mjs'));

// ---------------------------------------------------------------- demofirmaet: ditt-firma + Kvernstua Elektro AS
const D = JSON.parse(readFileSync(join(HER, 'demofirma', 'firma.json'), 'utf8'));
const MAPPE = '/tmp/forside-bilder-firma';
rmSync(MAPPE, { recursive: true, force: true });
cpSync(join(GM, 'firmaer', 'ditt-firma'), MAPPE, { recursive: true });
for (const l of ['logo.svg', 'logo-mork.svg']) cpSync(join(HER, 'demofirma', l), join(MAPPE, l));
const fj = JSON.parse(readFileSync(join(MAPPE, 'firma.json'), 'utf8'));
fj.id = 'forside-bilder';
fj.firma.navn = D.navn;
const p = lagPalett(D.hoved);
Object.assign(fj.utseende, { appnavn: D.appnavn, kortnavn: D.kortnavn, forbokstav: D.forbokstav, temafarge: p.temafarge, lys: p.lys, mork: { ...fj.utseende.mork, ...p.mork } });
fj.teknisk = { ...(fj.teknisk ?? {}), reserveHoved: p.reserveHoved };
writeFileSync(join(MAPPE, 'firma.json'), JSON.stringify(fj, null, 2));
const { f, mappe, oppsett } = oppsettFor(join(MAPPE, 'firma.json'));
const { lagDemo, ryddDemo } = await import(join(GM, 'verktoy/demo.mjs'));

const vent = (ms) => new Promise((r) => setTimeout(r, ms));
const [aa, mm, dd] = dagArg.split('-').map(Number);
const kl = (t, m = 0) => new Date(aa, mm - 1, dd, t, m, 0, 0);
let feil = 0;
const logg = (m) => console.log(m);

const slipp = await taLas();
logg(`Lager demofirmaet ${f.firma.navn} (id ${f.id}) på testbasen for ${dagArg} …`);
const demo = await lagDemo(f, mappe, { logg: (m) => logg(`  demo: ${m}`), idag: kl(7, 0) });
const ansatt = (rolle) => demo.ansatte.find((a) => a.rolle === rolle);
const kontor = ansatt('kontor'); const montor = ansatt('montor');

const server = lagServer(oppsett, 'test');
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const ADR = `http://127.0.0.1:${server.address().port}/`;
const nettleser = await finnChromium().launch({ channel: 'chrome', args: ['--mute-audio', '--hide-scrollbars'] });
const stopp = async () => { await nettleser.close().catch(() => {}); server.close(); };

const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const PC = { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 3, locale: 'nb-NO', timezoneId: 'Europe/Oslo', colorScheme: 'light' };
const TLF = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, locale: 'nb-NO', timezoneId: 'Europe/Oslo', userAgent: UA, colorScheme: 'light' };
const SKJUL = '#testmerke-topp,#demo-merke-topp,#demo-merke-bil,.demo-topp,.demo-bil{display:none!important}';

async function nySide(valg, tid) {
  const ctx = await nettleser.newContext({ ...valg, bypassCSP: true }); // bare for å skjule demo-merket
  await ctx.clock.install({ time: tid });
  const side = await ctx.newPage();
  side.konsollfeil = [];
  side.on('pageerror', (e) => side.konsollfeil.push(e.message));
  return side;
}
async function klar(side) {
  await side.addStyleTag({ content: SKJUL });
  await side.evaluate(() => document.fonts.ready);
  await side.waitForFunction(() => ![...document.querySelectorAll('.spinner, .laster, [aria-busy="true"]')].some((e) => e.offsetParent), null, { timeout: 15_000 }).catch(() => {});
  await side.waitForFunction(() => [...document.images].every((i) => !i.offsetParent || (i.complete && i.naturalWidth > 0)), null, { timeout: 15_000 }).catch(() => {});
  await side.mouse.move(2, 2);
  await vent(700);
}
async function loggInn(side, epost, hash) {
  for (let forsok = 0; ; forsok++) {
    await side.goto(ADR);
    await side.fill('#epost', epost);
    await side.click('#skjema-epost button[type=submit]');
    await side.waitForSelector('#skjema-kode:not([hidden]), #inn-feil:not([hidden])');
    if (await side.isVisible('#skjema-kode')) {
      await side.fill('#kode', '123456');
      await side.click('#skjema-kode button[type=submit]');
      await side.waitForFunction(() => document.getElementById('innlogging').hidden || !document.getElementById('inn-feil').hidden);
      if (await side.isHidden('#innlogging')) {
        await side.waitForSelector('.visning.aktiv');
        await side.evaluate((h) => { location.hash = h; }, hash);
        await vent(1200); return;
      }
    }
    const t = await side.textContent('#inn-feil');
    if (!/For mange/.test(t) || forsok >= 12) throw new Error(`innlogging ${epost}: ${t}`);
    await vent(30_000);
  }
}
const bilde = async (side, fil, valg = {}) => { await klar(side); await side.screenshot({ path: join(RAA, fil), ...valg }); logg(`bilde ${fil}`); };
const gaTil = async (side, hash) => { await side.evaluate((h) => { location.hash = h; }, hash); await vent(1200); };

try {
  // Montøren om morgenen: Min dag
  const mob = await nySide(TLF, kl(7, 40));
  await loggInn(mob, montor.epost, 'mindag');
  await mob.waitForSelector('#vis-mindag.aktiv article.jobb');
  await bilde(mob, 'tlf-mindag.png');

  // Kontoret: kalenderen (uke) hel, og et utsnitt av rutenettet med de ansatte (man.–ons.)
  const pc = await nySide(PC, kl(7, 45));
  await loggInn(pc, kontor.epost, 'kalender');
  await pc.waitForSelector('#vis-kalender.aktiv #kal-boks .avt');
  await pc.click('.bryter [data-v="uke"]').catch(() => {});
  await vent(800);
  await bilde(pc, 'pc-kalender.png', { clip: { x: 0, y: 0, width: 480, height: 300 } }); // øverst til venstre: merket, kalenderen, godtatt-raden
  const rute = await pc.locator('#kal-boks').boundingBox();
  await bilde(pc, 'pc-kalender-utsnitt.png', { clip: { x: Math.round(rute.x) + 1, y: Math.round(rute.y) + 1, width: 557, height: 362 } });

  // Kontoret: toppen av tilbudssida på en smalere skjerm (knappene og tellerne). Radene under har serverens dato
  // (dagen bildet ble tatt), så de er utenfor utsnittet.
  const pcs = await nySide({ ...PC, viewport: { width: 760, height: 600 } }, kl(7, 50));
  await loggInn(pcs, kontor.epost, 'tilbud');
  await pcs.waitForSelector('#vis-tilbud.aktiv [data-tilbud]');
  await klar(pcs);
  const rad = await pcs.locator('#vis-tilbud.aktiv [data-tilbud]').first().boundingBox();
  await bilde(pcs, 'pc-tilbud-topp.png', { clip: { x: 0, y: 0, width: 760, height: Math.round(rad.y) - 6 } });

  // Montøren: sluttkontrollen på første jobb, delvis fylt ut
  await mob.evaluate(() => window.scrollTo(0, 0));
  const kort = mob.locator('#vis-mindag article.jobb').first();
  await kort.locator('[data-ferdig]').click();
  await mob.waitForSelector('#dialog-sjekk[open] [data-punkt]', { timeout: 10_000 });
  const pk = mob.locator('#dialog-sjekk [data-punkt]');
  await pk.nth(0).check(); await pk.nth(1).check();
  await mob.fill('#f-timer', '3'); await mob.locator('#f-timer').blur();
  await mob.waitForFunction(() => /Lagret/.test(document.getElementById('s-status')?.textContent ?? ''), null, { timeout: 15_000 }).catch(() => {});
  await mob.waitForSelector('#melding', { state: 'hidden', timeout: 8000 }).catch(() => {});
  await bilde(mob, 'tlf-sjekkliste.png');

  for (const [n, s] of [['montør', mob], ['kontor', pc], ['kontor, smal', pcs]]) if (s.konsollfeil.length) { feil++; logg(`FEIL skriptfeil (${n}): ${s.konsollfeil.join(' | ').slice(0, 300)}`); }
} catch (e) {
  feil++; console.error('FEIL i løpet:', e);
} finally {
  await stopp();
  try { const r = await ryddDemo(f); logg(`Ryddet demofirmaet (${r.firmaer} firma, ${r.kontoer} kontoer)`); } catch (e) { feil++; console.error('rydding feilet:', e.message); }
  slipp();
}
// ---------------------------------------------------------------- webp til nettsiden (sips skalerer, cwebp pakker)
if (!feil) {
  const UT = [
    ['tlf-mindag.png', 'forside/bilder/tlf-1.webp', 1170],
    ['pc-kalender.png', 'forside/bilder/pc-1.webp', 1440],
    ['pc-kalender-utsnitt.png', 'bilder/forside/kalender-uke.webp', 1671],
    ['pc-tilbud-topp.png', 'bilder/forside/tilbud-kontor.webp', 2280],
    ['tlf-sjekkliste.png', 'bilder/forside/tlf-sjekkliste.webp', 1170],
  ];
  for (const [fra, til, bredde] of UT) {
    const tmp = join(RAA, `skalert-${fra}`);
    execFileSync('sips', ['--resampleWidth', String(bredde), join(RAA, fra), '--out', tmp], { stdio: 'ignore' });
    execFileSync('cwebp', ['-quiet', '-q', '84', '-m', '6', tmp, '-o', join(NETTSIDE, til)]);
    logg(`webp ${til}`);
  }
}
console.log(feil ? `\n${feil} feil` : `\nAlt gikk – råbildene ligger i ${RAA}`);
process.exit(feil ? 1 : 0);
