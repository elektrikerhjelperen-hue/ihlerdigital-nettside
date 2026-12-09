#!/usr/bin/env node
// Fast prøve for prøveutgaven på /prov/ (jobb 1480), i samme stil som test-forside.mjs.
// Del 1 (uten nettleser): bare lokale skript, ingenting lastes utenfra, skriptet sender og lagrer ingenting, teksten er ærlig.
// Del 2 (Chrome via playwright-core): firmanavn, fag og farge slår gjennom, kontor og telefon henger sammen (dra, trykk, tastatur),
//   deler og roller, «Vis meg en arbeidsdag», e-postteksten inneholder bare det besøkeren valgte, ingen nettverkskall og ingen lagring.
// Kjør: node _bygg/test-prov.mjs   (del 2 hoppes over med --uten-nettleser)
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { lesProv } from './prov.mjs';
const les = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const html = les('prov/index.html'), js = les('prov/prov.js'), css = les('prov/prov.css'), forside = les('index.html');
const P = lesProv();
const tekst = html.replace(/<style[\s\S]*?<\/style>/g, ' ').replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<[^>]+>/g, ' ');
const feil = [];
const krev = (ok, m) => { if (!ok) feil.push(m); };

// ---- Del 1 ----------------------------------------------------------------------------
const skript = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
krev(skript.length === 2 && skript.every((x) => /\ssrc="\/(skript|prov\/prov)\.js"/.test(x[1]) && /\sdefer\b/.test(x[1]) && !x[2].trim()), 'siden skal ha nøyaktig to skript: /skript.js og /prov/prov.js, begge med defer og uten innhold');
krev(!/\son[a-z]+\s*=/i.test(html), 'innebygd hendelseskode (onclick o.l.)');
krev(!/javascript:/i.test(html), 'javascript:-lenke');
for (const t of html.matchAll(/<(?:script|img|source|link|iframe|video|audio|use|embed|object)\b[^>]*>/gi)) {
  for (const m of t[0].matchAll(/\s(?:src|srcset|href|data|poster)="([^"]+)"/gi)) for (const u of m[1].split(',').map((x) => x.trim().split(/\s+/)[0])) if (/^(?:https?:)?\/\//i.test(u)) feil.push('lastes fra annet nettsted: ' + u);
}
for (const m of (css + html).matchAll(/url\(\s*['"]?((?:https?:)?\/\/[^)'"]+)/gi)) feil.push('stilark laster fra annet nettsted: ' + m[1]);
krev(!/@import/i.test(css), 'prov.css bruker @import');
for (const [navn, re] of [['fetch', /\bfetch\s*\(/], ['XMLHttpRequest', /XMLHttpRequest/], ['sendBeacon', /sendBeacon/], ['WebSocket', /WebSocket|EventSource/], ['informasjonskapsler', /document\.cookie|\.cookie\b/], ['lagring', /localStorage|sessionStorage|indexedDB|caches\.|serviceWorker/], ['import', /\bimport\s*\(|^\s*import\s/m], ['eval', /\beval\s*\(|new Function/], ['adresse utenfra', /https?:\/\//], ['skjemainnsending', /\.submit\s*\(|new FormData|new Image|\.src\s*=/], ['vindu/navigering', /window\.open|location\.(href|assign|replace)|location\s*=/]]) krev(!re.test(js), 'prov.js bruker ' + navn);
for (const t of ['Prøveutgave', 'oppdiktede data', 'Verktøyet til', 'Ingenting sendes eller lagres', 'Kan bygges', 'Finnes ikke ennå', 'forenklet prøveutgave med oppdiktede data, ikke selve verktøyet', 'Send oss dette oppsettet', 'ingenting sendes før dere selv trykker send', 'Be om demo']) krev(tekst.includes(t), 'teksten mangler i HTML-en: ' + t);
krev(/<noscript>[\s\S]*Be om demo[\s\S]*<\/noscript>/.test(html) && /<noscript><style>\.sim-js\{display:none!important\}<\/style><\/noscript>/.test(html), 'uten skript skal siden vise en statisk utgave med «Be om demo» og skjule prøveutgaven');
for (const m of html.matchAll(/<img\b[^>]*src="([^"]+)"[^>]*>/g)) krev(fs.existsSync(new URL('..' + m[1], import.meta.url)), 'bildet finnes ikke: ' + m[1]);
const demo = [...html.matchAll(/<a\b[^>]*href="([^"]*)"[^>]*>(?:(?!<\/a>)[\s\S])*?demo(?:(?!<\/a>)[\s\S])*?<\/a>/gi)].map((m) => m[1]);
for (const h of demo) krev(h === 'mailto:support@ihlerdigital.no?subject=Demo', '«demo»-lenke som ikke er mailto med emne Demo: ' + h);
krev(/id="p-send" href="mailto:support@ihlerdigital\.no\?subject=Demo&amp;body=/.test(html), '«Send oss dette oppsettet» skal være mailto til support@ihlerdigital.no med emne Demo');
// Alt som kan stå på skjermene (også det skriptet tegner): ingen plassholdere, navn, pris, tall om brukere eller «KI».
const alle = tekst + ' ' + JSON.stringify([P.FAG, P.FARGER, P.ORD, P.DELER, P.BYGGES, P.FAST]) + ' ' + [...js.matchAll(/(['`])((?:(?!\1)[^\\\n]|\\.){12,})\1/g)].map((m) => m[2]).join(' ');
for (const m of tekst.match(/\[[A-ZÆØÅ_ ]{2,}\]|\b(TODO|FIXME|XXX|lorem ipsum)\b|\{\{|\}\}|TBD|\$\{/gi) || []) feil.push('plassholder: ' + m);
for (const n of ['Kristian', 'Marius', 'Marcus', 'Espegard', 'Ihler,', 'Radoninspekt', 'Testrud', 'Mønstad', 'Malberg']) krev(!alle.includes(n), 'personnavn/kundenavn: ' + n);
krev(!/(^|[^A-Za-zÆØÅæøå])KI([^A-Za-zÆØÅæøå]|$)/.test(alle), '«KI» står i teksten (skal være «AI»)');
krev(!/\bkr\b|,-|\d\s*kroner|\d\s*%|\d+\s*(brukere|kunder|firmaer|timer spart)/i.test(alle.replace(/\d+ kunder<\/p>|\$\{KUNDER\.length\} kunder/g, '')), 'pris eller tall om brukere/besparelse står i teksten');
for (const [navn, re] of [['«gjennomprøvd»', /gjennompr[øo]v/i], ['«ingen binding»', /ingen binding/i], ['«uten dekning»', /uten dekning/i], ['fargekode i teksten', /#[0-9a-f]{6}\b/i]]) krev(!re.test(tekst), navn + ' står i teksten');
// Ærlighet: bare deler som finnes kan stå som ferdige. Det som ikke finnes, skal ligge under «Kan bygges».
const FINNES = ['Tavle', 'Tilbud', 'Skjema', 'Materialliste', 'Tripletex'], IKKE = ['E-post-innboks', 'AI-utkast', 'Påminnelser'];
krev(P.DELER.every((x) => FINNES.includes(x[1])), 'en del står som ferdig uten å være på lista over det som finnes: ' + P.DELER.map((x) => x[1]).join(', '));
krev(P.BYGGES.every((x) => IKKE.includes(x[1])) && P.BYGGES.every(([id]) => !P.nyTilstand().deler[id]), '«Kan bygges» skal bare ha deler som ikke finnes, og de skal være av fra start');
const medAlt = P.nyTilstand(); for (const [id] of P.BYGGES) medAlt.deler[id] = true;
krev((P.tegnPc(medAlt).match(/Kan bygges/g) || []).length === P.BYGGES.length, 'hver del som ikke finnes, skal være merket «Kan bygges» i menyen på kontoret');
// E-postteksten: bare faste ord og det besøkeren valgte.
{
  const S = P.nyTilstand(); Object.assign(S, { navn: 'Prøve & Sønn AS', fag: 'tomrer', farge: 'gul', ord: 'oppdrag', rolle: 'larling' }); S.deler.tavle = false; S.deler.post = true;
  const b = P.brevFn(S);
  krev(b === 'Hei!\n\nVi har prøvd prøveutgaven på ihlerdigital.no og vil gjerne ha en demo med dette oppsettet:\n\nFirma: Prøve & Sønn AS\nFag: Tømrer\nFarge: Gul\nVi sier: oppdrag\nDeler: Kalender, Min dag, Kunder, Tilbud, Skjema, Materialliste\nVil gjerne ha bygget: E-post-innboks\n\nHilsen\n', 'e-postteksten er ikke som ventet:\n' + b);
}
krev(/href="\/prov\/"[^>]*>Prøv hele verktøyet</.test(forside), 'forsiden mangler lenken «Prøv hele verktøyet» til /prov/');

// ---- Del 2 ----------------------------------------------------------------------------
let chromium;
if (!process.argv.includes('--uten-nettleser')) {
  for (const k of [process.env.PLAYWRIGHT_DIR, '/Users/kristian/Apper/Radoninspektoren', '/Users/kristian/Apper/Elektrikerhjelpen-kontor', '/tmp/pw660', process.cwd()].filter(Boolean)) { try { ({ chromium } = createRequire(k + '/node_modules/')('playwright-core')); break; } catch {} }
  if (!chromium) feil.push('fant ikke playwright-core (sett PLAYWRIGHT_DIR, eller kjør med --uten-nettleser)');
}
if (chromium) {
  const { start } = await import('./server.mjs');
  const { srv, base } = await start();
  const nett = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] });
  const ny = async (w, valg = {}) => {
    const kx = await nett.newContext({ viewport: { width: w, height: w < 800 ? 844 : 900 }, reducedMotion: 'reduce', hasTouch: w < 800, ...valg });
    const s = await kx.newPage(); const kall = [], konsoll = [];
    s.on('request', (r) => kall.push(r.url())); s.on('pageerror', (e) => konsoll.push(e.message)); s.on('console', (m) => m.type() === 'error' && konsoll.push(m.text()));
    await s.goto(base + '/prov/', { waitUntil: 'networkidle' });
    return { s, kx, kall, konsoll };
  };
  const tx = (s, sel) => s.locator(sel).first().innerText();
  try {
    // PC-bredde: hele flyten
    const { s, kx, kall, konsoll } = await ny(1440);
    const forKall = kall.length;
    krev(kall.every((u) => u.startsWith(base)), 'siden henter noe utenfra: ' + kall.filter((u) => !u.startsWith(base)).join(', '));
    await s.locator('#p-firma').pressSequentially('Fjellrør & Varme AS');
    krev((await tx(s, '#p-navn')).toUpperCase() === 'FJELLRØR & VARME AS', 'firmanavnet står ikke i tittelen');
    krev((await tx(s, '#sim-pc .a-firma')) === 'Fjellrør & Varme AS' && (await tx(s, '#sim-tlf .a-firma')) === 'Fjellrør & Varme AS', 'firmanavnet står ikke på begge skjermene');
    krev((await tx(s, '#sim-pc .a-logo')) === 'FV', 'initialene i logoen skal være FV, er ' + await tx(s, '#sim-pc .a-logo'));
    await s.locator('#p-firma').fill('<b>x</b>"'); krev((await s.locator('#sim-pc .a-firma b').count()) === 0 && (await tx(s, '#sim-pc .a-firma')) === '<b>x</b>"', 'firmanavnet tolkes som HTML');
    await s.locator('#p-firma').fill('Fjellrør AS');
    await s.locator('input[name=fag][value=rorlegger]').check({ force: true });
    krev((await tx(s, '#sim-tlf')).includes('Start oppdraget') && (await tx(s, '#sim-pc')).includes('Bytte bereder') && (await tx(s, '#sim-tlf .a-rolle')).toUpperCase() === 'RØRLEGGER', 'fag rørlegger bytter ikke ord, jobber og rolleord');
    krev(await s.locator('input[name=farge][value=blagronn]').isChecked() && await s.locator('input[name=ord][value=oppdrag]').isChecked(), 'faget setter ikke farge og ord');
    // Alle farger: tekst på firmafargen og firmafargen som tekst skal kunne leses (4,5:1), lys og mørk.
    for (const [id] of P.FARGER) {
      await s.locator(`input[name=farge][value=${id}]`).check({ force: true });
      await s.waitForTimeout(450); // fargene glir over
      for (const modus of ['light', 'dark']) {
        await s.emulateMedia({ colorScheme: modus, reducedMotion: 'reduce' }); await s.waitForTimeout(450);
        const k = await s.evaluate(() => {
          const rgb = (t) => t.match(/[\d.]+/g).slice(0, 3).map((v) => (t.startsWith('color(') ? v * 255 : +v)), lum = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
          const kon = (e) => { const cs = getComputedStyle(e); let b = e; while (b && getComputedStyle(b).backgroundColor.match(/[\d.]+/g)[3] === '0') b = b.parentElement; const x = lum(rgb(cs.color)), y = lum(rgb(getComputedStyle(b).backgroundColor)); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
          return [...document.querySelectorAll('#sim .b-f, #sim .a-logo, #sim .kort.s-plan small, #sim .t-meny [aria-current], #p-navn')].map(kon).reduce((a, b) => Math.min(a, b), 99);
        });
        krev(k >= 4.5, `farge ${id} (${modus}): kontrast ${k.toFixed(2)} er under 4,5`);
      }
    }
    await s.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
    await s.locator('input[name=farge][value=blagronn]').check({ force: true });
    // Kontor → telefon: velg den nye jobben og legg den på i dag (trykk, slik det gjøres på berøringsskjerm og med tastatur).
    krev((await s.locator('#sim-tlf [data-flip="t-j0"]').count()) === 0, 'den nye jobben står på telefonen før den er planlagt');
    await s.locator('#sim-pc [data-id=j0]').click();
    await s.locator('#sim-pc [data-slipp="0,2"]').click();
    krev((await s.locator('#sim-tlf [data-flip="t-j0"]').count()) === 1 && (await tx(s, '#sim-status')).includes('står nå på telefonen'), 'jobben som ble lagt i kalenderen, dukket ikke opp på telefonen');
    // Tastatur: velg en planlagt jobb med Enter og flytt den en dag med piltast.
    await s.locator('#sim-pc [data-id=j2]').focus(); await s.keyboard.press('Enter'); await s.keyboard.press('ArrowRight');
    krev((await s.locator('#sim-pc .k-celle[data-h="0"][data-d="3"] [data-id=j2]').count()) === 1, 'piltast flytter ikke den valgte jobben');
    krev(await s.evaluate(() => document.activeElement?.dataset.id === 'j2'), 'fokus mistes når jobben flyttes med tastatur');
    await s.keyboard.press('ArrowLeft'); await s.keyboard.press('Escape');
    // Esc angrer en flytting med piltaster.
    await s.locator('#sim-pc [data-id=j2]').focus(); await s.keyboard.press('Enter'); await s.keyboard.press('ArrowRight'); await s.keyboard.press('ArrowDown'); await s.keyboard.press('Escape');
    krev((await s.locator('#sim-pc .k-celle[data-h="0"][data-d="2"] [data-id=j2]').count()) === 1 && (await tx(s, '#sim-status')).includes('angret'), 'Esc angrer ikke flyttingen');
    krev((await s.locator('#sim-tlf [data-flip="t-j2"]').count()) === 1, 'jobben kom ikke tilbake på telefonen');
    // Telefon → kontor: start, sjekkliste, notat, fullfør.
    { const q = await s.locator('#sim-tlf [data-gjor=start][data-id=j0]').boundingBox(); await s.mouse.dblclick(q.x + q.width / 2, q.y + q.height / 2); }
    krev((await s.locator('#sim-pc .t-kol:nth-child(2) [data-flip="pc-tavle-j0"]').count()) === 1, 'Start på telefonen flytter ikke kortet til Pågår på tavla');
    krev((await s.locator('#sim-tlf .t-kropp[data-vis=dag]').count()) === 1, 'dobbelttrykk på Start blir til Fullfør');
    await s.waitForTimeout(750);
    await s.locator('#sim-tlf [data-gjor=ferdig][data-id=j0]').click();
    krev((await s.locator('#sim-pc .t-kol:nth-child(2) [data-flip="pc-tavle-j0"]').count()) === 1 && (await tx(s, '#sim-status')).includes('Kryss av'), 'jobben kan fullføres uten at sjekklista er krysset av');
    for (let i = 0; i < 3; i++) await s.locator(`#sim-tlf [data-punkt="j0,${i}"]`).check({ force: true });
    await s.locator('#sim-tlf [data-vare="j0,0"]').click();
    await s.locator('#sim-tlf [data-gjor=notat]').click();
    await s.waitForFunction(() => document.querySelector('#sim-status').textContent.includes('Notatet er lagret'));
    await s.locator('#sim-tlf [data-gjor=ferdig][data-id=j0]').click();
    krev((await s.locator('#sim-pc .t-kol:nth-child(3) [data-flip="pc-tavle-j0"]').count()) === 1 && (await tx(s, '#sim-pc [data-pc=skj] .a-tall')) === '1', 'Fullfør flytter ikke kortet til Ferdig og legger ikke skjemaet til godkjenning');
    await s.locator('#sim-pc [data-pc=skj]').click();
    krev((await tx(s, '#sim-pc .sk')).includes('Kuleventil') && (await tx(s, '#sim-pc .sk')).includes('Batteriet er byttet'), 'materialer og notat fra telefonen står ikke i skjemaet på kontoret');
    await s.locator('[data-del=regn]').check({ force: true });
    krev((await tx(s, '#sim-pc .a-topp')).toUpperCase().includes('TRIPLETEX') && (await tx(s, '#sim-pc .sk')).includes('Tripletex'), 'Tripletex er slått på, men vises ikke på kontoret');
    await s.locator('#sim-pc [data-pc=skj]').click();
    await s.locator('#sim-pc [data-gjor=godkjenn][data-id=j0]').click();
    krev((await tx(s, '#sim-tlf [data-flip="t-j0"]')).toUpperCase().includes('GODKJENT'), 'godkjenning på kontoret vises ikke på telefonen');
    await s.locator('#sim-pc [data-pc=kun]').click(); await s.locator('#sim-pc [data-kunde="1"]').click();
    krev((await tx(s, '#sim-pc .ku-kort')).includes('Batteriet er byttet'), 'notatet står ikke på kunden');
    // Tilbud: kunden godtar → sett i kalenderen → ny jobb under Ikke planlagt.
    await s.locator('#sim-pc [data-pc=tilbud]').click(); await s.locator('#sim-pc [data-gjor=godta]').click(); await s.locator('#sim-pc [data-gjor=sett]').click();
    krev((await s.locator('#sim-pc .k-vent .kort').count()) === 1, 'godtatt tilbud blir ikke en jobb i kalenderen');
    // Dra med mus: den nye jobben til montøren i dag.
    { const a = await s.locator('#sim-pc .k-vent .kort').boundingBox(), b = await s.locator('#sim-pc .k-celle[data-h="0"][data-d="2"]').boundingBox(), id = await s.locator('#sim-pc .k-vent .kort').getAttribute('data-id');
      await s.mouse.move(a.x + 20, a.y + 12); await s.mouse.down(); await s.mouse.move(a.x + 60, a.y + 60, { steps: 4 }); await s.mouse.move(b.x + b.width / 2, b.y + b.height - 8, { steps: 8 }); await s.mouse.up();
      krev((await s.locator(`#sim-tlf [data-flip="t-${id}"]`).count()) === 1, 'jobben som ble dratt med mus, dukket ikke opp på telefonen'); }
    // Deler og roller
    await s.locator('[data-del=tavle]').uncheck({ force: true });
    krev((await s.locator('#sim-pc [data-pc=tavle]').count()) === 0, 'Tavle er slått av, men står i menyen');
    await s.locator('[data-del=post]').check({ force: true });
    krev((await tx(s, '#sim-pc [data-pc=post]')).toUpperCase().includes('KAN BYGGES') && (await tx(s, '#sim-pc .a-flate')).includes('Finnes ikke ennå'), 'en del som ikke finnes, er ikke merket «Kan bygges»');
    await s.locator('label[for=r-larling]').click();
    krev((await s.locator('#sim-pc .a-meny button').count()) === 1 && (await s.locator('#sim-pc button.kort').count()) === 0, 'lærlingen skal bare se kalenderen på kontoret og ikke kunne flytte');
    krev((await tx(s, '#sim-tlf .a-rolle')).toUpperCase() === 'LÆRLING', 'telefonen viser ikke lærlingens telefon');
    await s.locator('label[for=r-montor]').click();
    krev((await s.locator('#sim-pc [data-pc=tilbud]').count()) === 0 && (await s.locator('#sim-pc [data-pc=kun]').count()) === 1, 'montøren skal se kunder, men ikke tilbud');
    await s.locator('label[for=r-leder]').click();
    // E-posten: det som står på siden, er nøyaktig det som legges i e-posten, og bare det besøkeren valgte.
    const brev = await s.locator('#p-brev').textContent(), href = await s.locator('#p-send').getAttribute('href');
    const u = new URL(href);
    krev(u.protocol === 'mailto:' && u.pathname === 'support@ihlerdigital.no' && u.searchParams.get('subject') === 'Demo', 'feil mottaker eller emne: ' + href.slice(0, 80));
    krev(u.searchParams.get('body').replace(/\r\n/g, '\n') === brev, 'teksten på siden er ikke den samme som legges i e-posten');
    krev(brev.includes('Firma: Fjellrør AS\nFag: Rørlegger\nFarge: Blågrønn\nVi sier: oppdrag\nDeler: Kalender, Min dag, Kunder, Tilbud, Skjema, Materialliste, Tripletex\nVil gjerne ha bygget: E-post-innboks\n'), 'e-postteksten følger ikke valgene:\n' + brev);
    krev(!/Batteriet|Eksempel|Sameie|leder|lærling/i.test(brev), 'e-postteksten inneholder noe annet enn oppsettet');
    // «Vis meg en arbeidsdag» til ende, og at besøkeren kan ta over.
    await s.locator('#sim-spill').click();
    await s.waitForFunction(() => document.querySelector('#sim-tekst').textContent.includes('Det var en arbeidsdag'), null, { timeout: 60000 });
    krev((await tx(s, '#sim-tlf [data-flip="t-j0"]')).toUpperCase().includes('GODKJENT') && (await tx(s, '#sim-spill')).includes('Vis meg en arbeidsdag'), 'arbeidsdagen endte ikke med godkjent skjema');
    await s.locator('#sim-spill').click(); await s.waitForTimeout(900);
    await s.locator('#sim-tlf [data-tlf=uke]').click(); await s.waitForTimeout(300);
    krev((await s.locator('#sim-tlf .t-kropp[data-vis=uke]').count()) === 1, 'trykket som tar over avspillingen, virker ikke selv');
    krev((await tx(s, '#sim-spill')).includes('Vis meg en arbeidsdag') && (await tx(s, '#sim-tekst')).includes('tatt over'), 'avspillingen stopper ikke når besøkeren trykker');
    krev((await s.locator('.sim-peker:not([hidden]), .sim-bud, .spokelse').count()) === 0, 'pekeren eller budet blir hengende etter at besøkeren har tatt over');
    // Ingenting over nett, ingen lagring.
    // Eneste lov: logoen i lys og mørk utgave, som prøven selv utløser ved å bytte til mørk modus.
    const etter = kall.slice(forKall).filter((x) => !x.startsWith(base + '/bilder/merke/logo-'));
    krev(etter.length === 0, 'siden gjorde nettverkskall etter lasting: ' + etter.join(', '));
    krev((await kx.cookies()).length === 0, 'siden satte informasjonskapsler');
    krev(await s.evaluate(() => localStorage.length + sessionStorage.length) === 0, 'siden lagret noe i nettleseren');
    krev(await s.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'vannrett rulling på 1440');
    konsoll.forEach((k) => feil.push('feil i konsollen: ' + k));
    await kx.close();
    // Avbrudd med bevegelse på (funn fra kodesjekken): ingenting skal henge igjen eller gi feil i konsollen.
    {
      const b = await ny(1440, { reducedMotion: 'no-preference' });
      await b.s.locator('#p-egen').fill('#7a2e8e'); await b.s.locator('input[name=fag][value=maler]').check({ force: true });
      krev(await b.s.locator('.p-egen.valgt').count() === 1 && (await b.s.evaluate(() => document.querySelector('.prov').style.getPropertyValue('--f'))) === '#7a2e8e', 'egen farge overskrives når faget byttes');
      await b.s.locator('#sim-tlf [data-gjor=start][data-id=j2]').click(); await b.s.locator('#sim-tlf [data-apne=j2]').click();
      await b.s.locator('#sim-tlf [data-gjor=notat]').click(); await b.s.waitForTimeout(300); await b.s.locator('#sim-nytt').click(); await b.s.waitForTimeout(2600);
      krev(!(await tx(b.s, '#sim-status')).includes('Notatet er lagret') && (await b.s.locator('.sim-bud').count()) === 0, '«Start på nytt» mens et notat skrives: notatet lagres likevel');
      for (const ms of [1500, 1800, 2700]) { await b.s.locator('#sim-spill').click(); await b.s.waitForTimeout(ms); await b.s.locator('#sim-spill').click(); await b.s.waitForTimeout(400); }
      await b.s.locator('#sim-spill').click(); await b.s.waitForTimeout(1200); await b.s.locator('#p-firma').pressSequentially('Ab'); await b.s.waitForTimeout(3000);
      krev((await tx(b.s, '#sim-spill')).includes('Vis meg en arbeidsdag') && (await b.s.locator('.sim-peker:not([hidden]), .sim-bud, .spokelse').count()) === 0, 'avspillingen stopper ikke når besøkeren skriver firmanavn');
      b.konsoll.forEach((k) => feil.push('feil i konsollen ved avbrudd: ' + k));
      await b.kx.close();
    }
    // Telefonbredde: veksler, og at det som skjer på den skjulte skjermen, varsles på fanen.
    for (const w of [390, 320]) {
      const m = await ny(w);
      krev(await m.s.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `vannrett rulling på ${w}`);
      krev(await m.s.locator('#sim-tlf').isVisible() && !(await m.s.locator('#sim-pc').isVisible()), `${w}: telefonen skal vises først, kontoret bak veksleren`);
      await m.s.locator('#sim-tlf [data-gjor=start]').first().tap();
      krev(await m.s.locator('[data-enhet-knapp=pc].ny').count() === 1, `${w}: fanen Kontoret varsler ikke at noe har skjedd`);
      await m.s.locator('[data-enhet-knapp=pc]').tap();
      krev(await m.s.locator('#sim-pc').isVisible() && (await m.s.locator('#sim-pc .t-kol:nth-child(2) .kort').count()) === 2, `${w}: kontoret viser ikke tavla med jobben som pågår`);
      await m.s.locator('#sim-pc [data-pc=kal]').tap(); await m.s.locator('#sim-pc [data-id=j0]').tap(); await m.s.locator('#sim-pc [data-slipp="0,2"]').tap();
      krev(await m.s.locator('[data-enhet-knapp=tlf].ny').count() === 1, `${w}: fanen Telefonen varsler ikke den nye jobben`);
      krev(await m.s.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `vannrett rulling på ${w} etter bruk`);
      m.konsoll.forEach((k) => feil.push(`feil i konsollen (${w}): ` + k));
      await m.kx.close();
    }
    // Uten skript: statisk utgave.
    const u2 = await ny(390, { javaScriptEnabled: false });
    krev(!(await u2.s.locator('#sim').isVisible()) && await u2.s.locator('.p-statisk a.knapp-merke').isVisible(), 'uten skript: prøveutgaven skal være skjult og «Be om demo» synlig');
    krev(await u2.s.evaluate(() => [...document.images].every((i) => i.complete && i.naturalWidth > 0)), 'uten skript: et bilde mangler');
    await u2.kx.close();
  } catch (e) { feil.push('prøven stoppet: ' + (e.stack || e.message).split('\n').slice(0, 4).join(' | ')); }
  await nett.close(); srv.close();
}
if (feil.length) { console.error(feil.length + ' FEIL i prøveutgaven:\n- ' + feil.join('\n- ')); process.exit(1); }
console.log(`OK: prøveutgaven laster bare lokale filer, sender og lagrer ingenting, er ærlig merket${chromium ? ', og kontor og telefon henger sammen (mus, trykk og tastatur)' : ' (nettleserdelen er ikke kjørt)'}.`);
