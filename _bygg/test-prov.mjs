#!/usr/bin/env node
// Fast prøve for prøveutgaven (jobb 1480, runde 2 i jobb 1491): /prov/ og den kompakte utgaven på den gamle forsiden (flyttet til /forhandsvisning/gammel-forside/ i jobb 1846).
// Del 1 (uten nettleser): bare lokale skript, ingenting lastes utenfra, skriptet sender og lagrer ingenting, teksten er ærlig.
// Del 2 (Chrome via playwright-core): kalenderen er det første på begge skjermene, en jobb som flyttes på kontoret flytter seg
//   på telefonen (trykk, mus og tastatur), start/fullfør/godkjenn går begge veier, deler, skjemafelt, ord, utseende og roller slår
//   gjennom på begge skjermene, «Vis en arbeidsdag», e-postteksten, ingen nettverkskall og ingen lagring.
// Kjør: node _bygg/test-prov.mjs   (del 2 hoppes over med --uten-nettleser)
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { lesProv } from './prov.mjs';
const les = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const html = les('prov/index.html'), js = les('prov/prov.js'), css = les('prov/prov.css'), forside = les('forhandsvisning/gammel-forside/index.html');
const P = lesProv();
const ren = (h) => h.replace(/<style[\s\S]*?<\/style>/g, ' ').replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<[^>]+>/g, ' ');
const tekst = ren(html);
const feil = [];
const krev = (ok, m) => { if (!ok) feil.push(m); };

// ---- Del 1 ----------------------------------------------------------------------------
for (const [navn, h] of [['/prov/', html], ['forsiden', forside]]) {
  const skript = [...h.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
  krev(skript.length === (navn === "forsiden" ? 2 : 3) && skript.every((x) => /\ssrc="\/(skript|prov\/prov|taste)\.js"/.test(x[1]) && /\sdefer\b/.test(x[1]) && !x[2].trim()), navn + ' skal ha nøyaktig to (forsiden) eller tre (/prov/) skript fra /skript.js, /prov/prov.js og /taste.js, alle med defer og uten innhold');
  krev(!/\son[a-z]+\s*=/i.test(h), navn + ': innebygd hendelseskode (onclick o.l.)');
  krev(!/javascript:/i.test(h), navn + ': javascript:-lenke');
  for (const t of h.matchAll(/<(?:script|img|source|link|iframe|video|audio|use|embed|object)\b[^>]*>/gi)) {
    if (/^<link\b[^>]*rel="(?:canonical|alternate)"/i.test(t[0])) continue;
    for (const m of t[0].matchAll(/\s(?:src|srcset|href|data|poster)="([^"]+)"/gi)) for (const u of m[1].split(',').map((x) => x.trim().split(/\s+/)[0])) if (/^(?:https?:)?\/\//i.test(u)) feil.push(navn + ' laster fra annet nettsted: ' + u);
  }
  krev(/<noscript>[\s\S]*Be om demo[\s\S]*<\/noscript>/.test(h) && /<noscript><style>\.sim-js\{display:none!important\}<\/style><\/noscript>/.test(h), navn + ': uten skript skal siden vise en statisk utgave med «Be om demo» og skjule prøveutgaven');
  for (const m of h.matchAll(/<img\b[^>]*src="([^"]+)"[^>]*>/g)) krev(fs.existsSync(new URL('..' + m[1].split('?')[0], import.meta.url)), navn + ': bildet finnes ikke: ' + m[1]);
  krev(!/class="vt\b|vt-felt|name="firma"/.test(h), navn + ': den gamle miniutgaven står igjen');
}
for (const m of (css + html).matchAll(/url\(\s*['"]?((?:https?:)?\/\/[^)'"]+)/gi)) feil.push('stilark laster fra annet nettsted: ' + m[1]);
krev(!/@import/i.test(css), 'prov.css bruker @import');
for (const [navn, re] of [['fetch', /\bfetch\s*\(/], ['XMLHttpRequest', /XMLHttpRequest/], ['sendBeacon', /sendBeacon/], ['WebSocket', /WebSocket|EventSource/], ['informasjonskapsler', /document\.cookie|\.cookie\b/], ['lagring', /localStorage|sessionStorage|indexedDB|caches\.|serviceWorker/], ['import', /\bimport\s*\(|^\s*import\s/m], ['eval', /\beval\s*\(|new Function/], ['adresse utenfra', /https?:\/\//], ['skjemainnsending', /\.submit\s*\(|<form/i], ['historikk', /pushState|replaceState/]]) krev(!re.test(js), 'prov.js bruker ' + navn);
for (const t of ['Prøveutgave', 'oppdiktede data', 'Verktøyet til', 'Ingenting sendes eller lagres', 'Tillegg', 'Finnes, men er ikke med i grunnpakken', 'forenklet prøveutgave med oppdiktede data, ikke selve verktøyet', 'Send oss dette oppsettet', 'ingenting sendes før dere selv trykker send', 'Be om demo', 'Kalender']) krev(tekst.includes(t), 'teksten mangler i HTML-en: ' + t);
const demo = [...html.matchAll(/<a\b[^>]*href="([^"]*)"[^>]*>(?:(?!<\/a>)[\s\S])*?demo(?:(?!<\/a>)[\s\S])*?<\/a>/gi)].map((m) => m[1]);
for (const h of demo) krev(h === 'mailto:support@ihlerdigital.no?subject=Demo', '«demo»-lenke som ikke er mailto med emne Demo: ' + h);
krev(/id="p-send" href="mailto:support@ihlerdigital\.no\?subject=Demo&amp;body=/.test(html), '«Send oss dette oppsettet» skal være mailto til support@ihlerdigital.no med emne Demo');
// Alt som kan stå på skjermene (også det skriptet tegner): ingen plassholdere, navn, pris, tall om brukere eller «KI».
const alle = tekst + ' ' + JSON.stringify([P.FAG, P.FARGER, P.ORD, P.KORD, P.DELER, P.BYGGES, P.FAST, P.FELT, P.TILGANG]) + ' ' + [...js.matchAll(/(['`])((?:(?!\1)[^\\\n]|\\.){12,})\1/g)].map((m) => m[2]).join(' ');
for (const m of tekst.match(/\[[A-ZÆØÅ_ ]{2,}\]|\b(TODO|FIXME|XXX|lorem ipsum)\b|\{\{|\}\}|TBD|\$\{/gi) || []) feil.push('plassholder: ' + m);
// Ansatte heter rolleord og kunder er «type, adresse»: ingen personnavn, heller ikke oppdiktede.
for (const n of ['Kristian', 'Marius', 'Marcus', 'Espegard', 'Ihler,', 'Radoninspekt', 'Testrud', 'Mønstad', 'Malberg', 'Fiktivsen', 'Eksempelsen', 'Prøvesen', 'Demosen', 'Oppdiktet']) krev(!alle.includes(n), 'personnavn/kundenavn: ' + n);
krev(!/(^|[^A-Za-zÆØÅæøå])KI([^A-Za-zÆØÅæøå]|$)/.test(alle), '«KI» står i teksten (skal være «AI»)');
krev(!/\bkr\b|,-(?!\d)|\d\s*kroner|\d\s*%|\d+\s*(brukere|kunder|firmaer|timer spart)/i.test(alle.replace(/height:\$\{[^}]*\}%/g, '')), 'pris eller tall om brukere/besparelse står i teksten');
for (const [navn, re] of [['«gjennomprøvd»', /gjennompr[øo]v/i], ['«ingen binding»', /ingen binding/i], ['«uten dekning»', /uten dekning/i], ['fargekode i teksten', /#[0-9a-f]{6}\b/i]]) krev(!re.test(tekst), navn + ' står i teksten');
// Ærlighet: bare deler som finnes kan stå som ferdige (MODULKATALOG.md). Tillegg (finnes, men er av til firmaet ber om dem) ligger under «Tillegg».
// Jobb 2128: AI-utkast er tatt ut (virker ikke slik prøveutgaven viste), og ingen løfter om faste svar.
const FINNES = ['Tavle', 'Tilbud med tale', 'Skjema med godkjenning', 'Bilder og PDF', 'Materialliste', 'Tripletex', 'Bil-modus', 'Avvik', 'Oversikt'], IKKE = ['Henvendelser', 'Påminnelser'];
krev(!/AI-utkast|faste svar|Kan bygges|Finnes ikke ennå/.test(html + js), 'prøveutgaven lover noe som ikke finnes (AI-utkast, faste svar) eller bruker det gamle merket «Kan bygges»');
krev(P.DELER.every((x) => FINNES.includes(x[1])), 'en del står som ferdig uten å være på lista over det som finnes: ' + P.DELER.map((x) => x[1]).join(', '));
krev(P.BYGGES.every((x) => IKKE.includes(x[1])) && P.BYGGES.every(([id]) => !P.nyTilstand().deler[id]), '«Tillegg» skal bare ha tilleggene, og de skal være av fra start');
{
  const S = P.nyTilstand(); for (const [id] of P.BYGGES) S.deler[id] = true;
  krev((P.tegnPc(S).match(/Tillegg/g) || []).length === P.BYGGES.length, 'hvert tillegg skal være merket «Tillegg» i menyen på kontoret');
  for (const [id] of P.BYGGES) { S.pc = id; krev(/Tillegg som slås på ved behov/.test(P.tegnPc(S)) && /class="a-merke kb">Tillegg/.test(P.tegnPc(S)), `skjermen for ${id} sier ikke at delen er et tillegg`); }
  S.tlf = 'dag'; S.tlfRolle = 'leder';
  krev((P.tegnTlf(S).match(/Tillegg/g) || []).length === 2, 'kort på telefonen for tillegg skal være merket «Tillegg»');
}
// Kalenderen er det første på begge skjermene, med alle ansatte og hele uka.
krev(/data-vis="kal"/.test(P.pc) && (P.pc.match(/class="k-rad"/g) || []).length === 4 && (P.pc.match(/class="kort /g) || []).length >= 18, 'kontoret skal starte i kalenderen med fire ansatte og jobbene deres');
krev(/class="t-kropp" data-vis="kal"/.test(P.tlf) && ['mandag', 'tirsdag', 'onsdag', 'torsdag', 'fredag'].every((d) => P.tlf.includes(d)), 'telefonen skal starte i kalenderen med hele uka');
// Alle fag: ingen «undefined», tomme titler eller rester i noen skjerm.
for (const fag of Object.keys(P.FAG)) {
  const S = P.nyTilstand(); S.fag = fag; for (const k in S.deler) S.deler[k] = true; for (const k in S.felt) S.felt[k] = true;
  for (const v of ['kal', 'tavle', 'kun', 'tilbud', 'skj', 'avvik', 'oversikt', 'post', 'minn', 'jobb']) { S.pc = v; S.pcJobb = 'j13'; krev(!/undefined|NaN|\[object|null/.test(P.tegnPc(S)), `${fag}: kontoret (${v}) har rester i teksten`); }
  for (const v of ['kal', 'dag', 'kun', 'skj', 'jobb']) for (const r of P.ROLLER) { S.tlf = v; S.apen = r === 'larling' ? 'j13' : 'j4'; S.tlfRolle = r; krev(!/undefined|NaN|\[object|null/.test(P.tegnTlf(S)), `${fag}: telefonen (${v}, ${r}) har rester i teksten`); }
  S.pcTilbud = 't1'; S.pc = 'tilbud'; krev(!/\d\s*kr\b|\d,\d\d/.test(P.tegnPc(S)) && /fra prislista/.test(P.tegnPc(S)), `${fag}: tilbudet skal ha linjer uten pristall`);
}
// E-postteksten: bare faste ord og det besøkeren valgte.
{
  const S = P.nyTilstand(); Object.assign(S, { navn: 'Prøve & Sønn AS', init: 'ps', fag: 'tomrer', farge: 'gul', ord: 'oppdrag', kord: 'byggherre', tema: 'mork', pcRolle: 'larling' });
  S.deler.tavle = false; S.deler.post = true; S.deler.bil = true; S.felt.maal = true; S.felt.sign = false; S.tilgang.montor.kunder = false; S.start.montor = 'dag';
  const b = P.brevFn(S);
  krev(b === 'Hei!\n\nVi har prøvd prøveutgaven på ihlerdigital.no og vil gjerne ha en demo med dette oppsettet:\n\nFirma: Prøve & Sønn AS\nBokstaver i logoen: PS\nFag: Tømrer\nFarge: Gul\nUtseende: mørkt\nVi sier: oppdrag og byggherre\nDeler: Kalender, Min dag, Kunder, Tilbud med tale, Skjema med godkjenning, Bilder og PDF, Materialliste, Bil-modus\nTillegg: Henvendelser\nSkjema (egenkontroll): Sjekkpunkter, måleverdi, bilde påkrevd\nTømrer ser: hele firmaets kalender, tavle, materialliste. Starter på min dag.\nLærling ser: bare egne oppdrag. Starter på min dag.\nLeder starter på kalender.\n\nHilsen\nNavn:\nTelefon (valgfritt):\n', 'e-postteksten er ikke som ventet:\n' + b);
}
krev(/id="prov-lenke" href="\/prov\/"[^>]*>Prøv hele verktøyet</.test(forside), 'forsiden mangler lenken «Prøv hele verktøyet» til /prov/');
krev(/id="sim-pc"/.test(forside) && /id="sim-tlf"/.test(forside) && /data-vis="kal"/.test(forside), 'forsiden skal ha den kompakte utgaven av prøveutgaven, med kalenderen først');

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
  const ny = async (w, valg = {}, sti = '/prov/') => {
    const kx = await nett.newContext({ viewport: { width: w, height: w < 800 ? 844 : 900 }, reducedMotion: 'reduce', hasTouch: w < 800, ...valg });
    const s = await kx.newPage(); const kall = [], konsoll = [];
    s.on('request', (r) => kall.push(r.url())); s.on('pageerror', (e) => konsoll.push(e.message)); s.on('console', (m) => m.type() === 'error' && konsoll.push(m.text()));
    await s.goto(base + sti, { waitUntil: 'networkidle' });
    return { s, kx, kall, konsoll };
  };
  const tx = (s, sel) => s.locator(sel).first().innerText();
  const ant = (s, sel) => s.locator(sel).count();
  // Dagen jobben står under i ukevisningen på telefonen.
  const dagPaTlf = (s, id) => s.evaluate((i) => { let e = document.querySelector(`#sim-tlf [data-flip="t-${i}"]`); while (e && !e.matches('.t-dagnavn')) e = e.previousElementSibling; return e ? e.textContent.split(' ')[0] : ''; }, id);
  try {
    // ===== PC-bredde: hele flyten =====
    const { s, kx, kall, konsoll } = await ny(1440);
    const PC = '#sim-pc ', T = '#sim-tlf ';
    const forKall = kall.length;
    krev(kall.every((u) => u.startsWith(base)), 'siden henter noe utenfra: ' + kall.filter((u) => !u.startsWith(base)).join(', '));
    // Tilpass er lukket fra start, så kalenderen kommer først. Et trykk åpner delene.
    krev(await ant(s, '.tp-flate:not([hidden])') === 0 && await s.evaluate(() => document.querySelector('#sim-pc').getBoundingClientRect().top - document.querySelector('.p-tilpass').getBoundingClientRect().top < 90), 'Tilpass skal være lukket fra start, så skjermene står rett under');
    await s.locator('#tf-deler').click();
    krev(await s.locator('#tp-deler').isVisible() && await s.locator('#tf-deler').getAttribute('aria-expanded') === 'true', 'Tilpass: Deler åpner seg ikke');
    krev(await ant(s, PC + '.a-flate[data-vis=kal]') === 1 && await ant(s, T + '.t-kropp[data-vis=kal]') === 1, 'begge skjermene skal åpne i kalenderen');
    krev(await s.evaluate(() => { const a = document.querySelector('#sim-pc').getBoundingClientRect(), b = document.querySelector('#sim-tlf').getBoundingClientRect(); return a.width > 700 && b.left > a.right && Math.abs(a.top - b.top) < 60; }), 'kontoret og telefonen skal stå side om side på PC');
    // Firmanavn, initialer, fag
    await s.locator('#p-firma').pressSequentially('Fjellrør & Varme AS');
    krev((await tx(s, '#p-navn')).toUpperCase() === 'FJELLRØR & VARME AS', 'firmanavnet står ikke i tittelen');
    krev((await tx(s, PC + '.a-firma')) === 'Fjellrør & Varme AS' && (await tx(s, T + '.a-firma')) === 'Fjellrør & Varme AS', 'firmanavnet står ikke på begge skjermene');
    krev((await tx(s, PC + '.a-logo')) === 'FV', 'initialene i logoen skal være FV, er ' + await tx(s, PC + '.a-logo'));
    await s.locator('#p-firma').fill('<b>x</b>"'); krev((await ant(s, PC + '.a-firma b')) === 0 && (await tx(s, PC + '.a-firma')) === '<b>x</b>"', 'firmanavnet tolkes som HTML');
    await s.locator('#p-firma').fill('Fjellrør AS');
    await s.locator('input[name=fag][value=rorlegger]').check({ force: true });
    krev((await tx(s, T)).includes('Start oppdraget') && (await tx(s, PC)).includes('Bytte bereder') && (await tx(s, T + '.a-rolle')).toUpperCase() === 'RØRLEGGER' && (await tx(s, PC + '.k-hvem')).includes('Ola'), 'fag rørlegger bytter ikke ord, jobber og rolleord');
    krev(await s.locator('input[name=farge][value=blagronn]').isChecked() && await s.locator('input[name=ord][value=oppdrag]').isChecked(), 'faget setter ikke farge og ord');
    // Alle farger: tekst på firmafargen og firmafargen som tekst skal kunne leses (4,5:1), lys og mørk. Det samme gjelder fargene til de ansatte.
    const kontrast = () => s.evaluate(() => {
      const rgb = (t) => t.match(/[\d.]+/g).slice(0, 3).map((v) => (t.startsWith('color(') ? v * 255 : +v)), lum = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
      const gjennom = (e) => { const m = getComputedStyle(e).backgroundColor.match(/[\d.]+/g); return m.length > 3 && +m[3] === 0; };
      const kon = (e) => { const cs = getComputedStyle(e); let b = e; while (b && gjennom(b)) b = b.parentElement; const x = lum(rgb(cs.color)), y = lum(rgb(getComputedStyle(b).backgroundColor)); return [(Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05), e.className || e.tagName]; };
      return [...document.querySelectorAll('#sim .b-f, #sim .a-logo, #sim .kort small, #sim .kort b, #sim .tu-apne small, #sim .t-meny [aria-current], #sim .seg [aria-pressed=true], #sim .a-merke, #sim .lenke, #p-navn')].filter((e) => e.offsetParent).map(kon).reduce((a, b) => (b[0] < a[0] ? b : a), [99, '']);
    });
    for (const [id] of P.FARGER) {
      await s.locator(`input[name=farge][value=${id}]`).check({ force: true });
      await s.waitForTimeout(450); // fargene glir over
      for (const modus of ['light', 'dark']) {
        await s.emulateMedia({ colorScheme: modus, reducedMotion: 'reduce' }); await s.waitForTimeout(450);
        const [k, hva] = await kontrast();
        krev(k >= 4.5, `farge ${id} (${modus}): kontrast ${k.toFixed(2)} er under 4,5 (${hva})`);
      }
    }
    await s.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
    await s.locator('input[name=farge][value=blagronn]').check({ force: true });

    // Kontor → telefon: flytt en planlagt jobb fra torsdag til i dag, og se den flytte seg på telefonen.
    krev(await dagPaTlf(s, 'ja') === 'torsdag', 'jobben skal stå på torsdag på telefonen før den flyttes');
    await s.locator(PC + '[data-jobb=ja]').click();
    krev(await ant(s, PC + '.k-valgt') === 1 && await ant(s, PC + '.k-slipp') === 20, 'en valgt jobb skal kunne legges på alle dager hos alle ansatte');
    await s.locator(PC + '[data-slipp="0,2"]').click();
    krev(await ant(s, PC + '.k-celle[data-h="0"][data-d="2"] [data-jobb=ja]') === 1 && await dagPaTlf(s, 'ja') === 'onsdag' && (await tx(s, '#sim-status')).includes('Telefonen viser det'), 'jobben som ble flyttet til i dag på kontoret, flyttet seg ikke på telefonen');
    krev((await tx(s, PC + '[data-jobb=ja]')).includes('09:30–12:30'), 'jobben skal legges etter den som alt står der, ikke oppå: ' + await tx(s, PC + '[data-jobb=ja]'));
    // Til en annen ansatt: borte fra denne telefonen. Og tilbake igjen med mus.
    await s.locator(PC + '[data-jobb=ja]').click(); await s.locator(PC + '[data-slipp="1,3"]').click();
    krev(await ant(s, T + '[data-flip="t-ja"]') === 0 && (await tx(s, '#sim-status')).includes('borte fra denne telefonen'), 'jobben som ble gitt til en annen, står fortsatt på telefonen');
    { const a = await s.locator(PC + '[data-jobb=ja]').boundingBox(), b = await s.locator(PC + '.k-celle[data-h="0"][data-d="2"]').boundingBox();
      await s.mouse.move(a.x + 20, a.y + 12); await s.mouse.down(); await s.mouse.move(a.x + 60, a.y + 40, { steps: 4 }); await s.mouse.move(b.x + b.width / 2, b.y + b.height - 8, { steps: 8 }); await s.mouse.up();
      krev(await dagPaTlf(s, 'ja') === 'onsdag' && await ant(s, PC + '.k-valgt') === 0, 'jobben som ble dratt med mus, dukket ikke opp på telefonen'); }
    // Tastatur: velg en planlagt jobb med Enter og flytt den en dag med piltast. Esc angrer.
    await s.locator(PC + '[data-jobb=j5]').focus(); await s.keyboard.press('Enter'); await s.keyboard.press('ArrowLeft');
    krev(await ant(s, PC + '.k-celle[data-h="0"][data-d="3"] [data-jobb=j5]') === 1 && await dagPaTlf(s, 'j5') === 'torsdag', 'piltast flytter ikke den valgte jobben');
    krev(await s.evaluate(() => document.activeElement?.dataset.jobb === 'j5'), 'fokus mistes når jobben flyttes med tastatur');
    await s.keyboard.press('ArrowDown'); await s.keyboard.press('Escape');
    krev(await ant(s, PC + '.k-celle[data-h="0"][data-d="4"] [data-jobb=j5]') === 1 && (await tx(s, '#sim-status')).includes('angret') && await dagPaTlf(s, 'j5') === 'fredag', 'Esc angrer ikke flyttingen');
    // Esc virker også når fokus står på en dag, og en jobb som ikke er planlagt, legges hos den første ansatte som vises.
    await s.locator(PC + '[data-jobb=j5]').click(); await s.locator(PC + '[data-slipp="2,1"]').focus(); await s.keyboard.press('Escape');
    krev(await ant(s, PC + '.k-valgt') === 0, 'Esc slipper ikke jobben når fokus står på en dag');
    await s.locator(PC + '[data-kalhvem="1"]').click(); await s.locator(PC + '[data-jobb=j0]').focus(); await s.keyboard.press('Enter'); await s.keyboard.press('ArrowDown');
    krev(await ant(s, PC + '.k-celle[data-h="1"][data-d="2"] [data-jobb=j0]') === 1, 'piltast legger ikke jobben hos den ansatte som vises');
    await s.keyboard.press('Escape'); krev(await ant(s, PC + '.k-vent [data-jobb=j0]') === 1, 'Esc legger ikke jobben tilbake under Ikke planlagt');
    await s.locator(PC + '[data-kalhvem=alle]').click();
    // Trykk to ganger på en jobb: første velger, andre åpner jobben. Resten nås fra jobben.
    await s.locator(PC + '[data-jobb=j5]').click(); await s.locator(PC + '[data-jobb=j5]').click();
    krev(await ant(s, PC + '.a-flate[data-vis="jobb-j5"]') === 1 && (await tx(s, PC + '.j-gitter')).includes('Barnehage'), 'andre trykk på en jobb åpner ikke jobben');
    await s.locator(PC + '[data-k=til-kunde]').click();
    krev(await ant(s, PC + '.a-flate[data-vis=kun]') === 1 && (await tx(s, PC + '.ku-kort h4')) === 'Barnehage', 'kunden nås ikke fra jobben');
    await s.locator(PC + '[data-pc=kal]').click();
    // Dag/Uke og filter på ansatt
    await s.locator(PC + '[data-kalvis=dag]').click();
    krev(await ant(s, PC + '.k-dager span') === 2 && (await tx(s, PC + '.k-steg b')).includes('nsdag'), 'dagvisningen på kontoret viser ikke én dag');
    await s.locator(PC + '[data-kalvis=uke]').click(); await s.locator(PC + '[data-kalhvem="1"]').click();
    krev(await ant(s, PC + '.k-rad') === 2, 'filteret på ansatt viser ikke bare den ene');
    await s.locator(PC + '[data-kalhvem=alle]').click();

    // Telefon → kontor: start (fra kalenderen), skjema, bilde, signatur, materialer, notat, fullfør.
    { const q = await s.locator(T + '[data-gjor=start][data-id=ja]').boundingBox(); await s.mouse.dblclick(q.x + q.width / 2, q.y + q.height / 2); }
    krev(await ant(s, PC + '.kort.s-gar[data-jobb=ja]') === 1 && (await tx(s, PC + '[data-jobb=ja]')).toUpperCase().includes('PÅGÅR'), 'Start på telefonen viser ikke jobben som pågår i kalenderen på kontoret');
    krev(await ant(s, T + '.t-kropp[data-vis=kal]') === 1, 'dobbelttrykk på Start blir til Fullfør');
    await s.waitForTimeout(750);
    await s.locator(T + '[data-gjor=ferdig][data-id=ja]').click();
    krev(await ant(s, PC + '.kort.s-gar[data-jobb=ja]') === 1 && /Mangler: sjekkpunkter, bilde, signatur/.test(await tx(s, '#sim-status')) && await ant(s, T + '.t-kropp[data-vis="jobb-ja"]') === 1, 'jobben kan fullføres uten at skjemaet er fylt ut: ' + await tx(s, '#sim-status'));
    for (let i = 0; i < 3; i++) await s.locator(T + `[data-punkt="ja,${i}"]`).check({ force: true });
    await s.locator(T + '[data-gjor=ferdig]').click();
    krev(/Mangler: bilde, signatur/.test(await tx(s, '#sim-status')), 'bilde og signatur skal være påkrevd når feltene er med');
    await s.locator(T + '[data-gjor=bilde]').click(); await s.locator(T + '[data-gjor=sign]').click();
    krev(await ant(s, T + '.t-bilder .foto') === 1 && await ant(s, T + '.t-sign.ja svg') === 1, 'bilde og signatur vises ikke på telefonen');
    await s.locator(T + '[data-vare="ja,1,1"]').click(); await s.locator(T + '[data-vare="ja,1,1"]').click(); await s.locator(T + '[data-vare="ja,1,1"]').click(); await s.locator(T + '[data-vare="ja,1,-1"]').click();
    krev((await tx(s, T + '.t-varer')).replace(/\s+/g, ' ').includes('Kuleventil − 2 stk +'), 'materiallista teller ikke riktig: ' + (await tx(s, T + '.t-varer')).replace(/\s+/g, ' '));
    await s.locator(T + '[data-gjor=notat]').click();
    await s.waitForFunction(() => document.querySelector('#sim-status').textContent.includes('Notatet er lagret'));
    await s.locator(T + '[data-gjor=ferdig]').click();
    krev(await ant(s, PC + '.kort.s-levert[data-jobb=ja]') === 1 && (await tx(s, PC + '[data-pc=skj] .a-tall')) === '2' && (await tx(s, T + '.t-levert')).includes('Venter på godkjenning'), 'Fullfør viser ikke jobben til godkjenning i kalenderen og under Skjema');
    // Kontoret åpner jobben fra kalenderen: skjema, bilde, signatur, materialer og notat fra telefonen står der.
    await s.locator(PC + '[data-jobb=ja]').click();
    { const j = (await tx(s, PC + '.j-gitter')).replace(/\s+/g, ' ');
      krev(j.includes('Kuleventil 2 stk') && j.includes('Batteriet er byttet') && /signert av kunden/i.test(j) && await ant(s, PC + '.j-skjema .foto') === 1 && await ant(s, PC + '.sv .ja') === 3, 'det som ble fylt ut på telefonen, står ikke på jobben på kontoret: ' + j); }
    await s.locator(PC + '[data-gjor=pdf]').click();
    krev((await tx(s, PC + '.papir')).includes('Fjellrør AS') && /TRYKKPRØVING/i.test(await tx(s, PC + '.pa-hva')) && await ant(s, PC + '.papir .foto') === 1, 'PDF-en har ikke firmahode, skjemanavn og bilde');
    await s.locator(PC + '[data-gjor=pdf]').click();
    await s.locator('[data-del=regn]').check({ force: true });
    krev((await tx(s, PC + '.a-topp')).toUpperCase().includes('TRIPLETEX') && (await tx(s, PC + '.j-gitter')).includes('Tripletex') && await ant(s, PC + '.a-flate[data-vis="jobb-ja"]') === 1, 'Tripletex er slått på, men vises ikke på kontoret');
    await s.locator(PC + '[data-gjor=godkjenn][data-id=ja]').click();
    krev(/Godkjent av kontoret · ordre i Tripletex/.test(await tx(s, T + '.t-levert.ok')) && await ant(s, PC + '.j-regn') === 1 && (await tx(s, PC + '.j-steg .na')).toUpperCase() === 'GODKJENT', 'godkjenning på kontoret vises ikke på telefonen, eller ordren går ikke til Tripletex');
    // Slås Tripletex av igjen, skal ikke merket bli stående på jobben (kritiker, jobb 1491).
    await s.locator('[data-del=regn]').uncheck({ force: true });
    krev(await ant(s, PC + '.j-regn') === 0 && !/Tripletex/.test(await tx(s, T + '.t-levert.ok')) && await ant(s, PC + '.a-kob') === 0, 'Tripletex er slått av, men står fortsatt på jobben');
    await s.locator('[data-del=regn]').check({ force: true });
    // Kundekortet: jobber, dokumenter, bilder og notat. Søk.
    await s.locator(PC + '[data-k=til-kunde]').click();
    { const k = await tx(s, PC + '.ku-kort');
      krev(k.includes('Batteriet er byttet') && /Trykkprøving: Nytt blandebatteri/.test(k) && await ant(s, PC + '.ku-kort .foto') === 1 && /I TRIPLETEX/i.test(k) && /000 00 100/.test(k), 'kundekortet mangler notat, PDF, bilde eller Tripletex: ' + k.replace(/\s+/g, ' ')); }
    await s.locator(PC + '[data-pdf=ja]').click(); krev(await ant(s, PC + '.papir') === 1, 'dokumentet på kundekortet åpner ikke PDF-en');
    await s.locator(PC + '[data-pc=kun]').click();
    await s.locator(PC + '[data-sok]').pressSequentially('hyt');
    krev(await ant(s, PC + '.ku-liste button') === 1 && await s.evaluate(() => document.activeElement?.matches('[data-sok]') && document.activeElement.value === 'hyt'), 'søket i kunder virker ikke, eller mister fokus mens man skriver');
    await s.locator(PC + '[data-sok]').fill('');
    // Tilbud: linjer og sum uten pristall. Kunden godtar → sett i kalenderen → ny jobb under Ikke planlagt.
    await s.locator(PC + '[data-pc=tilbud]').click(); await s.locator(PC + '[data-tilbud=t1]').click();
    { const a = await tx(s, PC + '.papir'); krev(await ant(s, PC + '.pa-linjer tbody tr') === 3 && /fra prislista/.test(a) && !/\d\s*kr|\d,\d\d|\d{3,}/.test(a.replace(/000 000 000|0000 Eksempelby/g, '')), 'tilbudet skal ha tre linjer og ingen pristall: ' + a.replace(/\s+/g, ' ')); }
    await s.locator(PC + '[data-gjor=godta]').click(); await s.locator(PC + '[data-gjor=sett]').click();
    krev(await ant(s, PC + '.k-vent .kort') === 2, 'godtatt tilbud blir ikke en jobb i kalenderen');
    await s.locator(PC + '[data-pc=tilbud]').click(); await s.locator(PC + '[data-gjor=diktat]').click();
    await s.waitForFunction(() => document.querySelector('#sim-status').textContent.includes('satt opp som utkast'), null, { timeout: 15000 });
    krev(await ant(s, PC + '.papir .pa-linjer tbody tr') === 3 && await ant(s, PC + '[data-gjor=sendtilbud]') === 1, 'tilbudet som ble snakket inn, vises ikke som utkast med linjer');
    // Tavle med kolonner
    await s.locator(PC + '[data-pc=tavle]').click();
    krev(await ant(s, PC + '.t-kol') === 5 && (await tx(s, PC + '.t-kol:nth-child(4)')).includes('Til godkjenning'), 'tavla skal ha fem kolonner');
    await s.locator('[data-del=tavle]').uncheck({ force: true });
    krev(await ant(s, PC + '[data-pc=tavle]') === 0 && await ant(s, PC + '.a-flate[data-vis=kal]') === 1, 'Tavle er slått av, men står i menyen');

    // Deler som slås på, skal synes ordentlig på begge skjermene.
    await s.locator('[data-del=bil]').check({ force: true });
    krev(await ant(s, T + '.t-kropp[data-vis=dag]') === 1 && await ant(s, T + '[data-gjor=bil]') === 1, 'Bil-modus er slått på, men knappen står ikke på Min dag');
    await s.locator(T + '[data-gjor=bil]').click();
    krev(await ant(s, T + '.t-bil .bil-knapp') === 4 && (await tx(s, T + '.t-bilneste')).includes('Tett avløp') && await ant(s, T + '.t-meny') === 0, 'bil-modus viser ikke neste jobb med store knapper');
    await s.locator(T + '[data-k=bil-notat]').click();
    await s.waitForFunction(() => document.querySelector('#sim-status').textContent.includes('Notatet er lagret'));
    await s.locator(T + '.bil-knapp.ut').click();
    await s.locator('[data-del=avvik]').check({ force: true });
    krev(await ant(s, PC + '.a-flate[data-vis=avvik]') === 1, 'Avvik er slått på, men vises ikke på kontoret');
    await s.locator(T + '[data-k=meld]').click(); await s.locator(T + '[data-k=avvik-1]').click();
    krev(await ant(s, PC + '.sk') === 2 && (await tx(s, PC + '[data-pc=avvik] .a-tall')) === '1' && /Meldt\. Leder har fått beskjed/.test(await tx(s, T + '.t-avvik')), 'avviket som ble meldt på telefonen, står ikke på kontoret');
    await s.locator(PC + '[data-gjor=lukk]').click();
    krev(/Lukket av leder/.test(await tx(s, T + '.t-avvik')) && await ant(s, PC + '[data-pc=avvik] .a-tall') === 0, 'avviket som ble lukket på kontoret, vises ikke som lukket på telefonen');
    await s.locator('[data-del=oversikt]').check({ force: true });
    krev(await ant(s, PC + '.ov-dager li') === 5 && (await tx(s, PC + '.ti-tall li')).replace(/\s+/g, ' ').startsWith('18 '), 'oversikten teller ikke jobbene i kalenderen: ' + (await tx(s, PC + '.ti-tall li')).replace(/\s+/g, ' '));
    await s.locator('[data-del=post]').check({ force: true });
    krev((await tx(s, PC + '[data-pc=post]')).toUpperCase().includes('TILLEGG') && (await tx(s, PC + '.a-flate')).includes('Tillegg som slås på ved behov'), 'et tillegg er ikke merket «Tillegg»');
    await s.locator(PC + '[data-k=post-0]').click();
    krev(await ant(s, PC + '.k-vent .kort') === 3 && (await tx(s, PC + '.k-vent')).includes('Befaring'), 'forespørselen ble ikke til en befaring i kalenderen');
    await s.locator('[data-del=vare]').uncheck({ force: true });
    await s.locator(T + '[data-tlf=kal]').click(); await s.locator(T + '[data-apne=ja]').click();
    krev(!(await tx(s, T)).includes('Materialliste'), 'Materialliste er slått av, men står på jobben på telefonen');
    await s.locator('[data-del=vare]').check({ force: true });

    // Skjemafelt: legg til og ta bort, og se skjemaet endre seg på begge skjermene.
    await s.locator('#tf-skjema').click();
    krev(await s.locator('#tp-skjema').isVisible() && !(await s.locator('#tp-deler').isVisible()), 'knappene i Tilpass bytter ikke flate');
    await s.locator('#tf-skjema').click(); krev(await ant(s, '.tp-flate:not([hidden])') === 0, 'trykk på den åpne knappen i Tilpass lukker ikke flaten'); await s.locator('#tf-skjema').click();
    await s.locator('[data-feltvalg=maal]').check({ force: true });
    krev((await tx(s, PC + '.sk-mal')).includes('Prøvetrykk (bar)') && await ant(s, T + '[data-felt$=",maal"]') === 1, 'måleverdien ble ikke lagt til i skjemaet på kontoret og telefonen');
    await s.locator(T + '[data-gjor=start]').click(); await s.locator(T + '[data-felt$=",maal"]').pressSequentially('6');
    await s.locator('[data-feltvalg=sign]').uncheck({ force: true });
    krev(await ant(s, T + '.t-sign') === 0 && !(await tx(s, PC + '.sk-mal')).includes('Signatur') && await s.locator(T + '[data-felt$=",maal"]').inputValue() === '6', 'signaturen ble ikke tatt ut av skjemaet, eller det som var skrevet, ble borte');
    await s.locator('[data-feltvalg=sign]').check({ force: true });
    // Ord og utseende
    await s.locator('#tf-ord').click();
    await s.locator('input[name=kord][value=oppdragsgiver]').check({ force: true }); await s.locator('input[name=ord][value=prosjekt]').check({ force: true });
    await s.locator(PC + '[data-pc=kal]').click();
    krev((await tx(s, PC + '[data-pc=kun]')).includes('Oppdragsgivere') && (await tx(s, PC + '[data-gjor=nyjobb]')).includes('Nytt prosjekt') && (await tx(s, T + '.t-meny')).includes('Oppdragsgivere'), 'ordene for jobb og kunde slår ikke gjennom');
    await s.locator('#p-init').fill('fr');
    krev((await tx(s, PC + '.a-logo')) === 'FR' && (await tx(s, T + '.a-logo')) === 'FR', 'egne bokstaver i logoen slår ikke gjennom');
    await s.locator('input[name=tema][value=mork]').check({ force: true }); await s.waitForTimeout(450);
    krev(await s.evaluate(() => { const c = getComputedStyle(document.querySelector('#sim-pc')).backgroundColor.match(/[\d.]+/g); return +c[0] < 60 && document.querySelector('.prov').dataset.tema === 'mork'; }), 'mørkt utseende i verktøyet slår ikke gjennom');
    { const [k, hva] = await kontrast(); krev(k >= 4.5, `mørkt verktøy på lys side: kontrast ${k.toFixed(2)} er under 4,5 (${hva})`); }
    await s.locator('input[name=tema][value=auto]').check({ force: true });
    await s.locator('input[name=kord][value=kunde]').check({ force: true }); await s.locator('input[name=ord][value=oppdrag]').check({ force: true }); await s.locator('#p-init').fill('');

    // Roller: hvem ser på, hva de ser, og hvor de starter.
    await s.locator('input[name=pcrolle][value=larling]').check({ force: true });
    krev(await ant(s, PC + '.a-meny button') === 1 && await ant(s, PC + '[data-flytt]') === 0 && await ant(s, PC + '.k-rad') === 2, 'lærlingen skal bare se sin egen kalender på kontoret og ikke kunne flytte');
    await s.locator('input[name=pcrolle][value=montor]').check({ force: true });
    krev(await ant(s, PC + '[data-pc=tilbud]') === 0 && await ant(s, PC + '[data-pc=kun]') === 1 && await ant(s, PC + '.k-rad') === 5 && await ant(s, PC + '[data-flytt]') === 0, 'fagarbeideren skal se hele kalenderen og kunder, men ikke tilbud, og ikke kunne flytte');
    await s.locator('#tf-roller').click();
    await s.locator('[data-tilgang="montor,kunder"]').uncheck({ force: true });
    krev(await ant(s, PC + '[data-pc=kun]') === 0 && await ant(s, T + '[data-tlf=kun]') === 0, 'tilgangen til kunder ble ikke tatt bort på begge skjermene');
    await s.locator('[data-tilgang="montor,kunder"]').check({ force: true });
    await s.locator('select[data-start=montor]').selectOption('dag');
    krev(await ant(s, T + '.t-kropp[data-vis=dag]') === 1, 'startsiden for rollen slår ikke gjennom på telefonen');
    await s.locator('select[data-start=montor]').selectOption('kal');
    await s.locator('input[name=tlfrolle][value=larling]').check({ force: true });
    krev((await tx(s, T + '.a-rolle')).toUpperCase() === 'LÆRLING' && await ant(s, T + '.t-kropp[data-vis=dag]') === 1 && await ant(s, T + '[data-tlfhvem]') === 0, 'lærlingens telefon skal starte på Min dag og bare vise egne jobber');
    await s.locator('input[name=pcrolle][value=leder]').check({ force: true }); await s.locator('input[name=tlfrolle][value=leder]').check({ force: true });
    krev((await tx(s, T + '.a-rolle')).toUpperCase() === 'LEDER' && await s.locator(T + '[data-tlfhvem=alle]').getAttribute('aria-pressed') === 'true' && await ant(s, T + '.tu') >= 18, 'lederens telefon skal vise hele firmaets kalender');
    // Lederen godkjenner fra telefonen, og kontoret følger med.
    await s.locator(T + '[data-tlf=skj]').click(); await s.locator(T + '[data-gjor=godkjenn][data-id=j13]').click();
    krev(await ant(s, PC + '.kort.s-ok[data-jobb=j13]') === 1 && (await tx(s, '#sim-status')).includes('Kontoret ser det'), 'godkjenning fra lederens telefon vises ikke på kontoret');
    await s.locator('input[name=tlfrolle][value=montor]').check({ force: true });

    // E-posten: det som står på siden, er nøyaktig det som legges i e-posten, og bare det besøkeren valgte.
    const brev = await s.locator('#p-brev').textContent(), href = await s.locator('#p-send').getAttribute('href');
    const u = new URL(href);
    krev(u.protocol === 'mailto:' && u.pathname === 'support@ihlerdigital.no' && u.searchParams.get('subject') === 'Demo', 'feil mottaker eller emne: ' + href.slice(0, 80));
    krev(u.searchParams.get('body').replace(/\r\n/g, '\n') === brev, 'teksten på siden er ikke den samme som legges i e-posten');
    krev(brev.includes('Firma: Fjellrør AS\nFag: Rørlegger\nFarge: Blågrønn\nVi sier: oppdrag og kunde\nDeler: Kalender, Min dag, Kunder, Tilbud med tale, Skjema med godkjenning, Bilder og PDF, Materialliste, Tripletex, Bil-modus, Avvik, Oversikt\nTillegg: Henvendelser\nSkjema (trykkprøving): Sjekkpunkter, måleverdi, bilde påkrevd, kundens signatur\nRørlegger ser: hele firmaets kalender, kunder, tavle, materialliste. Starter på kalender.\n'), 'e-postteksten følger ikke valgene:\n' + brev);
    krev(!/Batteriet|Eksempel|Sameie|Enebolig|Kuleventil/i.test(brev), 'e-postteksten inneholder noe annet enn oppsettet');
    // Start på nytt: dataene settes tilbake, oppsettet beholdes.
    await s.locator('#sim-nytt').click();
    krev(await dagPaTlf(s, 'ja') === 'torsdag' && (await tx(s, PC + '.a-firma')) === 'Fjellrør AS' && await s.locator('[data-del=regn]').isChecked(), '«Start på nytt» setter ikke jobbene tilbake, eller mister oppsettet');
    // «Vis en arbeidsdag» til ende, og at besøkeren kan ta over.
    await s.locator('#sim-spill').click();
    await s.waitForFunction(() => document.querySelector('#sim-tekst').textContent.includes('Det var en arbeidsdag'), null, { timeout: 60000 });
    krev(/Godkjent av kontoret/.test(await tx(s, T + '.t-levert.ok')) && (await tx(s, T + '.tj-tid')).includes('Ons 09:30') && (await tx(s, '#sim-spill')).includes('Vis en arbeidsdag') && (await tx(s, PC + '.j-steg .na')).toUpperCase() === 'GODKJENT', 'arbeidsdagen endte ikke med at jobben er flyttet til i dag og skjemaet godkjent');
    await s.locator('#sim-spill').click(); await s.waitForTimeout(900);
    await s.locator(T + '[data-tlf=dag]').click(); await s.waitForTimeout(300);
    krev(await ant(s, T + '.t-kropp[data-vis=dag]') === 1, 'trykket som tar over avspillingen, virker ikke selv');
    krev((await tx(s, '#sim-spill')).includes('Vis en arbeidsdag') && (await tx(s, '#sim-tekst')).includes('tatt over'), 'avspillingen stopper ikke når besøkeren trykker');
    krev(await ant(s, '.sim-peker:not([hidden]), .sim-bud, .spokelse') === 0, 'pekeren eller budet blir hengende etter at besøkeren har tatt over');
    // Ingenting over nett, ingen lagring. Eneste lov: logoen i lys og mørk utgave, som prøven selv utløser ved å bytte til mørk modus.
    const etter = kall.slice(forKall).filter((x) => !x.startsWith(base + '/bilder/merke/logo-'));
    krev(etter.length === 0, 'siden gjorde nettverkskall etter lasting: ' + etter.join(', '));
    krev((await kx.cookies()).length === 0, 'siden satte informasjonskapsler');
    krev(await s.evaluate(() => localStorage.length + sessionStorage.length) === 0, 'siden lagret noe i nettleseren');
    krev(await s.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'vannrett rulling på 1440');
    // Alt som kan trykkes i de to skjermene, har et navn skjermleseren kan lese.
    krev(await s.evaluate(() => [...document.querySelectorAll('#sim button, #sim input')].every((e) => (e.innerText || e.getAttribute('aria-label') || e.closest('label')?.innerText || '').trim())), 'en knapp eller et felt i skjermene mangler navn');
    konsoll.forEach((k) => feil.push('feil i konsollen: ' + k));
    await kx.close();

    // ===== Avbrudd med bevegelse på: ingenting skal henge igjen eller gi feil i konsollen. =====
    {
      const b = await ny(1440, { reducedMotion: 'no-preference' });
      await b.s.locator('#p-egen').fill('#7a2e8e'); await b.s.locator('input[name=fag][value=maler]').check({ force: true });
      krev(await ant(b.s, '.p-egen.valgt') === 1 && (await b.s.evaluate(() => document.querySelector('.prov').style.getPropertyValue('--f'))) === '#7a2e8e', 'egen farge overskrives når faget byttes');
      await b.s.locator('#sim-tlf [data-gjor=start][data-id=j4]').click(); await b.s.waitForTimeout(1500); await b.s.locator('#sim-tlf [data-apne=j4]').click();
      await b.s.locator('#sim-tlf [data-gjor=notat]').click(); await b.s.waitForTimeout(300); await b.s.locator('#sim-nytt').click(); await b.s.waitForTimeout(2600);
      krev(!(await tx(b.s, '#sim-status')).includes('Notatet er lagret') && await ant(b.s, '.sim-bud') === 0, '«Start på nytt» mens et notat skrives: notatet lagres likevel');
      // Flytting med bevegelse: jobben glir til ny dag på telefonen, og lappen forsvinner etterpå.
      await b.s.locator('#sim-pc [data-jobb=ja]').click(); await b.s.locator('#sim-pc [data-slipp="0,2"]').click(); await b.s.waitForTimeout(1700);
      krev(await dagPaTlf(b.s, 'ja') === 'onsdag' && await ant(b.s, '.sim-bud') === 0 && await b.s.evaluate(() => getComputedStyle(document.querySelector('#sim-tlf [data-flip="t-ja"]')).opacity === '1'), 'flytting med bevegelse: jobben står ikke synlig på ny dag på telefonen');
      for (const ms of [1500, 2300, 3400]) { await b.s.locator('#sim-spill').click(); await b.s.waitForTimeout(ms); await b.s.locator('#sim-spill').click(); await b.s.waitForTimeout(400); }
      await b.s.locator('#sim-spill').click(); await b.s.waitForTimeout(1200); await b.s.locator('#p-firma').pressSequentially('Ab'); await b.s.waitForTimeout(3000);
      krev((await tx(b.s, '#sim-spill')).includes('Vis en arbeidsdag') && await ant(b.s, '.sim-peker:not([hidden]), .sim-bud, .spokelse') === 0, 'avspillingen stopper ikke når besøkeren skriver firmanavn');
      // Hele arbeidsdagen med bevegelse.
      await b.s.locator('#sim-spill').click();
      await b.s.waitForFunction(() => document.querySelector('#sim-tekst').textContent.includes('Det var en arbeidsdag'), null, { timeout: 90000 });
      krev(/Godkjent av kontoret/.test(await tx(b.s, '#sim-tlf .t-levert.ok')) && await ant(b.s, '.sim-peker:not([hidden]), .sim-bud, .spokelse') === 0, 'arbeidsdagen med bevegelse endte ikke med godkjent skjema');
      b.konsoll.forEach((k) => feil.push('feil i konsollen ved avbrudd: ' + k));
      await b.kx.close();
    }
    // ===== Telefonbredde: veksler, og at det som skjer på den skjulte skjermen, varsles på fanen. =====
    for (const w of [390, 320]) {
      const m = await ny(w);
      krev(await m.s.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `vannrett rulling på ${w}`);
      // Den faste linja øverst skal ikke ta mer enn en fjerdedel av skjermen når man har rullet ned til skjermene.
      await m.s.evaluate(() => document.querySelector('#sim').scrollIntoView()); await m.s.waitForTimeout(200);
      krev(await m.s.evaluate(() => { const r = document.querySelector('.sim-styr').getBoundingClientRect(); return r.bottom < innerHeight * 0.25 && document.querySelector('.sim-faner').getBoundingClientRect().top >= 0; }), `${w}: den faste linja øverst tar for mye plass`);
      krev(await m.s.evaluate(() => document.querySelector('#sim-status').getBoundingClientRect().width < 3), `${w}: meldingen skal bare stå ett sted på smal skjerm`);
      krev(await m.s.locator('#sim-tlf').isVisible() && !(await m.s.locator('#sim-pc').isVisible()) && await ant(m.s, '#sim-tlf .t-kropp[data-vis=kal]') === 1, `${w}: telefonen skal vises først, med kalenderen, og kontoret bak veksleren`);
      await m.s.locator('#sim-tlf [data-gjor=start]').first().tap();
      krev(await ant(m.s, '[data-enhet-knapp=pc].ny') === 1, `${w}: fanen Kontoret varsler ikke at noe har skjedd`);
      await m.s.locator('[data-enhet-knapp=pc]').tap();
      krev(await m.s.locator('#sim-pc').isVisible() && await m.s.locator('#sim-pc .kort.s-gar[data-jobb=j4]').isVisible(), `${w}: kontoret viser ikke jobben som pågår i kalenderen`);
      await m.s.locator('#sim-pc [data-jobb=ja]').tap(); await m.s.locator('#sim-pc [data-slipp="0,2"]').tap();
      krev(await ant(m.s, '[data-enhet-knapp=tlf].ny') === 1, `${w}: fanen Telefonen varsler ikke at jobben er flyttet`);
      await m.s.locator('[data-enhet-knapp=tlf]').tap();
      krev(await dagPaTlf(m.s, 'ja') === 'onsdag', `${w}: jobben flyttet seg ikke på telefonen`);
      await m.s.locator('[data-enhet-knapp=pc]').tap();
      for (const v of ['tavle', 'kun', 'tilbud', 'skj']) { await m.s.locator(`#sim-pc [data-pc=${v}]`).tap(); krev(await m.s.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `vannrett rulling på ${w} (kontoret: ${v})`); }
      for (const f of ['ord', 'skjema', 'roller']) { await m.s.locator('#tf-' + f).tap(); krev(await m.s.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `vannrett rulling på ${w} (Tilpass: ${f})`); }
      m.konsoll.forEach((k) => feil.push(`feil i konsollen (${w}): ` + k));
      await m.kx.close();
    }
    // ===== Forsiden: den kompakte utgaven er den samme prøveutgaven, og valgene følger med til /prov/. =====
    for (const w of [1440, 390]) {
      const f = await ny(w, {}, '/forhandsvisning/gammel-forside/');
      const forK = f.kall.length;
      krev(f.kall.every((u) => u.startsWith(base)), 'forsiden henter noe utenfra');
      krev(await ant(f.s, '#sim-pc .k-rad') === 5 && await ant(f.s, '#sim-tlf .t-kropp[data-vis=kal]') === 1, `forsiden ${w}: den kompakte utgaven viser ikke kalenderen`);
      await f.s.locator('#p-firma').pressSequentially('Lia Bygg'); await f.s.locator('input[name=fag][value=tomrer]').check({ force: true });
      krev((await tx(f.s, '#sim-tlf .a-firma')) === 'Lia Bygg' && (await tx(f.s, '#sim-tlf')).includes('Bytte vindu'), `forsiden ${w}: firmanavn og fag slår ikke gjennom`);
      if (w < 800) await f.s.locator('[data-enhet-knapp=pc]').tap();
      await f.s.locator('#sim-pc [data-jobb=ja]').click(); await f.s.locator('#sim-pc [data-slipp="0,2"]').click();
      if (w < 800) await f.s.locator('[data-enhet-knapp=tlf]').tap();
      krev(await dagPaTlf(f.s, 'ja') === 'onsdag', `forsiden ${w}: jobben flyttet seg ikke på telefonen`);
      await f.s.locator('[data-del=avvik]').check({ force: true });
      krev(await ant(f.s, '#sim-pc [data-pc=avvik]') === 1, `forsiden ${w}: delene kan ikke slås på`);
      const lenke = await f.s.locator('#prov-lenke').getAttribute('href');
      krev(lenke === '/prov/#n=Lia+Bygg&f=tomrer&c=gronn', `forsiden ${w}: lenken til hele prøveutgaven tar ikke med valgene: ` + lenke);
      krev(await f.s.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `vannrett rulling på forsiden ${w}`);
      krev(f.kall.slice(forK).filter((x) => !x.startsWith(base + '/bilder/')).length === 0 && (await f.kx.cookies()).length === 0 && await f.s.evaluate(() => localStorage.length + sessionStorage.length) === 0, `forsiden ${w}: nettverkskall eller lagring etter lasting`);
      if (w > 800) {
        await f.s.goto(base + lenke, { waitUntil: 'networkidle' });
        krev((await tx(f.s, '#p-navn')).toUpperCase() === 'LIA BYGG' && await f.s.locator('input[name=fag][value=tomrer]').isChecked() && (await tx(f.s, '#sim-pc .a-firma')) === 'Lia Bygg' && await f.s.locator('#p-firma').inputValue() === 'Lia Bygg', 'valgene fra forsiden kom ikke med til /prov/');
        const x = await ny(1440, {}, '/prov/#n=%3Cimg+src%3Dx%3E&f=finnesikke&c=%22%3E');
        krev(await ant(x.s, '#sim img, #p-navn img') === 0 && (await tx(x.s, '#sim-pc .a-firma')) === '<img src=x>' && await x.s.locator('input[name=fag][value=elektriker]').isChecked() && await x.s.locator('input[name=farge][value=bla]').isChecked(), 'adressen etter # tolkes som HTML eller godtar ukjente verdier');
        await x.kx.close();
      }
      f.konsoll.forEach((k) => feil.push(`feil i konsollen (forsiden ${w}): ` + k));
      await f.kx.close();
    }
    // ===== Uten skript: statisk utgave på begge sidene. =====
    // Funn fra kodesjekken og gjennomsynet (jobb 1491): fag fra adressen, skjema slått av, tilbud som montør, tabeller på smal skjerm.
    {
      const a1 = await ny(1440, {}, '/prov/#n=X&f=constructor');
      krev(!a1.konsoll.length && (await ant(a1.s, '#sim-pc [data-jobb]')) > 5, 'ukjent fag i adressen (#f=constructor) skal ikke stoppe siden: ' + a1.konsoll.join(' | '));
      await a1.kx.close();
      const a2 = await ny(1440);
      await a2.s.evaluate(() => { document.querySelector('#tilpass input[data-del=skjema]').click(); document.querySelector('input[name=tlfrolle][value=leder]').click(); });
      await a2.s.locator('#sim-pc [data-pc=tavle]').first().click();
      krev(!(await ant(a2.s, '#sim [data-gjor=godkjenn]')) && !/til godkjenning/i.test(await tx(a2.s, '#sim')), 'skjema slått av: ingenting skal stå «Til godkjenning», og ingen «Godkjenn»-knapp skal vises');
      krev((await ant(a2.s, '#sim-pc .a-flate [data-jobb], #sim-pc .a-flate [data-apnejobb]')) > 0, 'skjema slått av: tavla skal fortsatt ha kort');
      await a2.s.evaluate(() => { document.querySelector('#tilpass input[data-del=skjema]').click(); document.querySelector('#tilpass input[data-tilgang="montor,tilbud"], #tilpass input[data-tilgang="tilbud,montor"]')?.click(); });
      krev(/til godkjenning/i.test(await tx(a2.s, '#sim')), 'skjema slått på igjen: det som ventet på godkjenning skal vises igjen');
      await a2.kx.close();
      const a3 = await ny(320);
      await a3.s.locator('[data-enhet-knapp=pc]').tap(); await a3.s.locator('#sim-pc [data-pc=tilbud]').first().tap(); await a3.s.locator('#sim-pc [data-tilbud]').first().tap();
      krev(await a3.s.evaluate(() => { const c = [...document.querySelectorAll('#sim-pc .pa-linjer tbody tr:first-child td')]; return c.length === 3 && c.every((x) => getComputedStyle(x).display === 'table-cell') && Math.abs(c[0].getBoundingClientRect().top - c[2].getBoundingClientRect().top) < 30; }), 'tilbudet på 320: linjene skal stå som rader med tre celler ved siden av hverandre');
      krev(await a3.s.evaluate(() => { const v = document.querySelector('#sim-pc').closest('#sim') || document.body; return v.scrollWidth <= v.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1; }), 'tilbudet på 320: ingen vannrett rulling');
      await a3.s.locator('#tf-roller').tap();
      krev(await a3.s.evaluate(() => { const h = [...document.querySelectorAll('#tp-roller .tp-tabell thead th')], c = document.querySelector('#tp-roller .tp-tabell td input'); return h.length === 3 && h.every((x) => x.getBoundingClientRect().width > 0) && Math.abs(h[1].getBoundingClientRect().left - c.closest('td').getBoundingClientRect().left) < 2; }), 'roller på 320: kolonnene skal ha overskrift (hvem avkrysningen gjelder)');
      krev(await a3.s.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll('#tp-roller select, #tp-roller input')].every((e) => e.getBoundingClientRect().right <= innerWidth)), 'roller på 320: ingenting skal stikke ut til høyre');
      await a3.kx.close();
    }
    for (const sti of ['/prov/', '/forhandsvisning/gammel-forside/']) {
      const u2 = await ny(390, { javaScriptEnabled: false }, sti);
      krev(!(await u2.s.locator('#sim').isVisible()) && await u2.s.locator('.p-statisk a.knapp-merke').isVisible(), `uten skript (${sti}): prøveutgaven skal være skjult og «Be om demo» synlig`);
      await u2.s.locator('.p-statisk').scrollIntoViewIfNeeded(); await u2.s.waitForTimeout(400);
      krev(await u2.s.evaluate(() => [...document.querySelectorAll('.p-statisk img')].every((i) => i.complete && i.naturalWidth > 0 && Math.abs(i.naturalWidth / i.naturalHeight - i.width / i.height) < 0.02)), `uten skript (${sti}): et bilde mangler eller har feil mål`);
      await u2.kx.close();
    }
  } catch (e) { feil.push('prøven stoppet: ' + (e.stack || e.message).split('\n').slice(0, 4).join(' | ')); }
  await nett.close(); srv.close();
}
if (feil.length) { console.error(feil.length + ' FEIL i prøveutgaven:\n- ' + feil.join('\n- ')); process.exit(1); }
console.log(`OK: prøveutgaven laster bare lokale filer, sender og lagrer ingenting, er ærlig merket${chromium ? ', og kontor og telefon henger sammen (mus, trykk og tastatur), også i den kompakte utgaven på forsiden' : ' (nettleserdelen er ikke kjørt)'}.`);
