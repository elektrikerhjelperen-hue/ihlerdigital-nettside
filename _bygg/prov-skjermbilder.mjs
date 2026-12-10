#!/usr/bin/env node
// Skjermbilder av prøveutgaven til gjennomsyn (jobb 1491): /prov/ og den kompakte utgaven på forsiden, 320/390/1440, lys og mørk.
//   node _bygg/prov-skjermbilder.mjs <utmappe>   → <utmappe>/skjermbilder/*.png, <utmappe>/lesbar/*.jpg (nedskalert) og <utmappe>/INDEKS.md
// Trenger playwright-core, Chrome og sips (følger med macOS).
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { start } from './server.mjs';
let chromium;
for (const k of [process.env.PLAYWRIGHT_DIR, '/Users/kristian/Apper/Radoninspektoren', process.cwd()].filter(Boolean)) { try { ({ chromium } = createRequire(k + '/node_modules/')('playwright-core')); break; } catch {} }
if (!chromium) throw new Error('Fant ikke playwright-core. Sett PLAYWRIGHT_DIR.');
const ut = process.argv[2]; if (!ut) throw new Error('Mangler utmappe');
for (const m of ['skjermbilder', 'lesbar']) fs.mkdirSync(path.join(ut, m), { recursive: true });
const { srv, base } = await start();
const nett = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] });
const indeks = [];

for (const w of [1440, 390, 320]) for (const modus of ['lys', 'mork']) {
  const smal = w < 800;
  const kx = await nett.newContext({ viewport: { width: w, height: smal ? 844 : 900 }, hasTouch: smal, colorScheme: modus === 'lys' ? 'light' : 'dark', reducedMotion: 'reduce', deviceScaleFactor: smal ? 2 : 1 });
  const s = await kx.newPage();
  const pc = (sel) => s.locator('#sim-pc ' + sel).first(), t = (sel) => s.locator('#sim-tlf ' + sel).first();
  const trykk = (l) => (smal ? l.tap() : l.click());
  const vis = async (e) => { if (smal) await s.locator(`[data-enhet-knapp=${e}]`).tap(); };
  const til = (sel) => s.evaluate((x) => document.querySelector(x).scrollIntoView({ block: 'start' }), sel);
  const bilde = async (navn, hva) => {
    const fil = `${navn}-${w}-${modus}`;
    await s.waitForTimeout(250);
    await s.screenshot({ path: path.join(ut, 'skjermbilder', fil + '.png') });
    if (modus === 'lys') indeks.push([fil, hva, w]);
  };
  await s.goto(base + '/prov/', { waitUntil: 'networkidle' }); await s.evaluate(() => document.fonts.ready);
  await bilde('01-topp', 'Toppen av /prov/ før noe er skrevet');
  await s.locator('#p-firma').fill('Fjellrør AS'); await s.locator('input[name=fag][value=rorlegger]').check({ force: true });
  await bilde('02-firma', 'Firmanavn og fag er valgt: navnet står i tittelen');
  await til(smal ? '.sim-styr' : '.p-tilpass');
  await bilde('03-kalender', smal ? 'Telefonen: kalenderen for uka' : 'Kontoret og telefonen side om side, begge i kalenderen. Tilpass-fanene over.');
  await vis('pc'); if (smal) await bilde('03b-kontor-kalender', 'Kontoret på smal skjerm: kalenderen med alle ansatte');
  await trykk(pc('[data-jobb=ja]')); await bilde('04-valgt', 'En jobb er valgt i kalenderen: alle dager kan trykkes');
  await trykk(pc('[data-slipp="0,2"]')); await vis('tlf'); await bilde('05-flyttet', 'Jobben er flyttet fra torsdag til i dag, og står på onsdag på telefonen');
  await trykk(t('[data-gjor=start][data-id=ja]')); await vis('tlf'); await trykk(t('[data-apne=ja]'));
  for (let i = 0; i < 3; i++) await s.locator(`#sim-tlf [data-punkt="ja,${i}"]`).check({ force: true });
  await trykk(t('[data-gjor=bilde]')); await trykk(t('[data-vare="ja,1,1"]')); await trykk(t('[data-vare="ja,1,1"]')); await trykk(t('[data-gjor=sign]'));
  await trykk(t('[data-gjor=notat]')); await s.waitForFunction(() => document.querySelector('#sim-status').textContent.includes('Notatet er lagret'));
  await vis('tlf'); await bilde('06-jobb-telefon', 'Jobben på telefonen: skjema, bilde, signatur, materialliste og notat');
  await trykk(t('[data-gjor=ferdig]')); await vis('pc'); await bilde('07-til-godkjenning', 'Fullført på telefonen: jobben står til godkjenning i kalenderen på kontoret');
  await trykk(pc('[data-jobb=ja]')); await bilde('08-jobb-kontor', 'Jobben åpnet fra kalenderen på kontoret: alt fra telefonen står der');
  await trykk(pc('[data-gjor=pdf]')); await bilde('09-pdf', 'PDF med firmahode');
  await trykk(pc('[data-gjor=pdf]')); await trykk(pc('[data-gjor=godkjenn]')); await vis('tlf'); await bilde('10-godkjent', 'Godkjent på kontoret: telefonen viser det');
  await vis('pc'); await trykk(pc('[data-k=til-kunde]')); await bilde('11-kunde', 'Kundekortet: jobber, dokumenter, bilder og notat');
  await trykk(pc('[data-pc=tilbud]')); await trykk(pc('[data-tilbud=t1]')); await bilde('12-tilbud', 'Tilbud med linjer, uten pristall');
  await trykk(pc('[data-pc=tavle]')); await bilde('13-tavle', 'Tavle med kolonner');
  if (!smal) {
    await s.locator('#tf-skjema').click(); await s.locator('[data-feltvalg=maal]').check({ force: true }); await s.locator('[data-feltvalg=merk]').check({ force: true }); await til('.p-tilpass');
    await bilde('14-skjemafelt', 'To felt er lagt til i skjemaet: malen på kontoret og skjemaet på telefonen har endret seg');
    await s.locator('#tf-roller').click(); await s.locator('input[name=pcrolle][value=larling]').check({ force: true }); await s.locator('input[name=tlfrolle][value=leder]').check({ force: true }); await til('.p-tilpass');
    await bilde('15-roller', 'Roller: kontoret sett som lærling, telefonen til lederen med hele firmaets kalender');
    await s.locator('input[name=pcrolle][value=leder]').check({ force: true }); await s.locator('input[name=tlfrolle][value=montor]').check({ force: true });
    await s.locator('#tf-deler').click();
    for (const d of ['regn', 'bil', 'avvik']) await s.locator(`[data-del=${d}]`).check({ force: true });
    await t('[data-k=meld]').click(); await t('[data-k=avvik-1]').click(); await t('[data-gjor=bil]').click(); await til('.p-tilpass');
    await bilde('16-avvik-bil', 'Avvik meldt fra telefonen står på kontoret. Telefonen i bil-modus.');
    await t('.bil-knapp.ut').click(); await s.locator('[data-del=oversikt]').check({ force: true }); await til('.p-tilpass'); await bilde('17-oversikt', 'Oversikt: tall regnet ut fra kalenderen');
    await s.locator('[data-del=post]').check({ force: true }); await s.locator('[data-del=ai]').check({ force: true }); await til('.p-tilpass'); await bilde('18-kan-bygges', 'Deler som ikke finnes ennå, merket «Kan bygges»');
    await s.locator('#tf-ord').click(); await s.locator('input[name=tema][value=' + (modus === 'lys' ? 'mork' : 'lys') + ']').check({ force: true }); await s.locator('input[name=kord][value=oppdragsgiver]').check({ force: true }); await pc('[data-pc=kal]').click(); await til('.p-tilpass');
    await bilde('19-utseende-ord', 'Utseende og ord: verktøyet i motsatt utseende av siden, og «oppdragsgiver» i stedet for «kunde»');
  } else {
    await s.locator('#tf-deler').tap(); await til('.p-tilpass'); await bilde('14-tilpass', 'Tilpass på smal skjerm: delene');
    await s.locator('#tf-roller').tap(); await til('.p-tilpass'); await bilde('15-roller', 'Tilpass på smal skjerm: roller');
  }
  await til('#send'); await bilde('20-send', 'E-postteksten som vises før den sendes');
  // Forsiden: den kompakte utgaven
  await s.goto(base + '/', { waitUntil: 'networkidle' }); await s.evaluate(() => document.fonts.ready);
  await til('#skreddersydd'); await bilde('f1-forside', 'Forsiden, del 02: firmanavn, fag og farge');
  await s.locator('#p-firma').fill('Lia Bygg'); await s.locator('input[name=fag][value=tomrer]').check({ force: true });
  await til(smal ? '.sim-styr' : '#oppsett'); await bilde('f2-forside-kompakt', 'Forsiden: den kompakte utgaven med kalenderen på kontor og telefon');
  await til(smal ? '.p-arbeid>.deler' : '#sim'); await bilde('f3-forside-videre', 'Forsiden: delene og veien videre til hele prøveutgaven');
  await kx.close();
}
// Uten skript
{
  const kx = await nett.newContext({ viewport: { width: 390, height: 844 }, javaScriptEnabled: false, deviceScaleFactor: 2 });
  const s = await kx.newPage(); await s.goto(base + '/prov/', { waitUntil: 'networkidle' });
  await s.screenshot({ path: path.join(ut, 'skjermbilder', 'uten-skript-390-lys.png'), fullPage: true }); indeks.push(['uten-skript-390-lys', 'Uten skript: statisk utgave med to bilder og «Be om demo»', 390]);
  await kx.close();
}
await nett.close(); srv.close();
// Nedskalerte kopier som er raske å lese.
for (const f of fs.readdirSync(path.join(ut, 'skjermbilder')).filter((x) => x.endsWith('.png'))) {
  const r = spawnSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '70', '-Z', '1100', path.join(ut, 'skjermbilder', f), '--out', path.join(ut, 'lesbar', f.replace('.png', '.jpg'))], { stdio: 'ignore' });
  if (r.status !== 0) throw new Error('sips feilet for ' + f);
}
fs.writeFileSync(path.join(ut, 'INDEKS.md'), `# Prøveutgaven – skjermbilder (jobb 1491)\n\nAlle bilder finnes i lys og mørk utgave (\`-lys\` / \`-mork\`). Fullstørrelse i \`skjermbilder/\`, nedskalert (.jpg) i \`lesbar/\`.\nFilmer: \`prov-pc.mp4\` og \`prov-telefon.mp4\`. All tekst på siden: \`TEKST.md\`.\n\n| Bilde | Bredde | Hva det viser |\n|---|---|---|\n${indeks.map(([f, h, w]) => `| ${f}.png | ${w} | ${h} |`).join('\n')}\n`);
console.log(`${indeks.length * 2 - 1} bilder i ${ut}/skjermbilder`);
