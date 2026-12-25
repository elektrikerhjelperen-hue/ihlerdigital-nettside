// Prøve av /forhandsvisning/firma/ (jobb 2794), ca. et halvt minutt.
//   node _bygg/firmaside/test.mjs [bildemappe] [--live]
// Fast: noindex, ingen lenker inn fra åpne sider, ikke i sitemap, bare lokale filer, ingen pris, «KI» eller navn, og løftelista stemmer med siden.
// I Chrome: fem bredder i lys og mørk, stor skrift, uten skript og tregt nett. Rulling, bilder, kontrast, trykkflater og lenker.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { start, ROT } from '../server.mjs';
const STI = '/forhandsvisning/firma/', SIDER = ['', 'nettside/', 'verktoy/', 'reklame/'], feil = [], live = process.argv.includes('--live');
const ut = process.argv.slice(2).find((a) => !a.startsWith('--')); if (ut) fs.mkdirSync(ut, { recursive: true });
const les = (f) => fs.readFileSync(path.join(ROT, f), 'utf8');
const lofter = JSON.parse(les('_bygg/firmaside/lofter.json')), brukt = new Set(), lenker = new Set();
const { srv, base: lokal } = await start(), base = live ? 'https://ihlerdigital.no' : lokal;
const css = les(STI + 'firma.css'), js = les(STI + 'firma.js');
if (/url\(\s*['"]?(?:https?:)?\/\//.test(css) || /@import/.test(css)) feil.push('firma.css laster utenfra');
if (/\bfetch\s*\(|XMLHttpRequest|sendBeacon|WebSocket|document\.cookie|localStorage|sessionStorage|\beval\s*\(|https?:\/\//.test(js)) feil.push('firma.js bruker nett eller lagring');
for (const s of SIDER) {
  const h = live ? await (await fetch(base + STI + s)).text() : les(`${STI}${s}index.html`), n = s || 'forsiden', f = (x) => feil.push(`${n}: ${x}`);
  if (live && h !== les(`${STI}${s}index.html`)) f('det som ligger ute, er ikke likt repoet');
  const tekst = h.replace(/<(style|script)[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  const alt = tekst + ' ' + [...h.matchAll(/\s(?:alt|content|aria-label)="([^"]*)"/g)].map((m) => m[1]).join(' ');
  if (!/<meta name="robots" content="noindex, nofollow">/.test(h)) f('mangler noindex');
  if (/rel="canonical"/.test(h)) f('skal ikke ha kanonisk adresse');
  if ((h.match(/<script\b/g) ?? []).length !== 1 || !h.includes(`<script src="${STI}firma.js" defer></script>`)) f('skal ha nøyaktig ett lokalt skript');
  for (const m of h.matchAll(/<(?:script|img|source|link|iframe|video)\b[^>]*?\s(?:src|srcset|href)="((?:https?:)?\/\/[^"]+)"/g)) f('laster utenfra: ' + m[1]);
  for (const m of h.matchAll(/data-lofte="([^"]+)"/g)) { brukt.add(m[1]); if (!lofter.kommer[m[1]]) f(`«Kommer» på ${m[1]}, som ikke står i lista`); }
  for (const [id, l] of Object.entries(lofter.ute)) { const t = alt.match(new RegExp(l.finn, 'i')); if (t) f(`løftet ${id} er tilbake: «${t[0]}»`); }
  for (const [navn, re] of [['pris', /\bkr\b|,-|\d\s*kroner/i], ['«KI»', /(^|[^A-Za-zÆØÅæøå])KI([^A-Za-zÆØÅæøå]|$)/], ['ekte navn', /Kristian|Marius|Marcus|Espegard|Radoninspekt/], ['«uten møter»', /uten møter/i], ['«ingen binding»', /ingen binding/i], ['«uten dekning»', /uten dekning/i], ['«alene»/«eneste»', /\balene\b|\beneste\b/i], ['plassholder', /TODO|undefined|\{\{|\$\{|\[object/]]) if (re.test(alt)) f(`${navn} står på siden`);
  if (!tekst.includes('Pris får dere på e-post.') && s !== 'reklame/') f('mangler «Pris får dere på e-post.»');
  for (const m of h.matchAll(/href="([^"]+)"/g)) if (m[1].startsWith('/')) lenker.add(m[1]); else if (m[1].startsWith('#') && !h.includes(`id="${m[1].slice(1)}"`)) f('ankeret finnes ikke: ' + m[1]);
}
for (const id of Object.keys(lofter.kommer)) if (!brukt.has(id)) feil.push(`${id} står under «kommer» i lista, men er ikke merket på siden`);
await Promise.all([...lenker].map(async (l) => { const [a, anker] = l.split('#'), r = await fetch(base + a); if (r.status !== 200 || r.redirected) feil.push(`lenken ${l}: ${r.status}${r.redirected ? ' (videresendt)' : ''}`); else if (anker && !(await r.text()).includes(`id="${anker}"`)) feil.push(`lenken ${l}: ankeret mangler`); }));
if (les('sitemap.xml').includes(STI)) feil.push('siden står i sitemap.xml');
for (const f of fs.readdirSync(ROT, { recursive: true }).filter((f) => f.endsWith('.html') && !/^(_|\.|forhandsvisning\/firma)/.test(f) && !f.includes('node_modules'))) if (les(f).includes('forhandsvisning/firma')) feil.push(`${f} lenker hit`);

let chromium; for (const m of [process.env.PLAYWRIGHT_DIR, '/Users/kristian/Apper/Radoninspektoren', '/Users/kristian/Apper/Elektrikerhjelpen-kontor'].filter(Boolean)) { try { ({ chromium } = createRequire(m + '/node_modules/')('playwright-core')); break; } catch {} }
const nett = await chromium.launch({ channel: 'chrome', args: ['--mute-audio', '--hide-scrollbars'] });
const maal = () => {
  const f = [], W = innerWidth;
  if (document.documentElement.scrollWidth > W + 1) f.push(`vannrett rulling ${document.documentElement.scrollWidth} > ${W}`);
  for (const i of document.images) { if (!i.hasAttribute('alt')) f.push('uten alt: ' + i.src); if (!i.naturalWidth) f.push('ødelagt bilde: ' + i.src); }
  const rgb = (s) => { const m = s.match(/[\d.]+/g).map(Number); return { c: m.slice(0, 3), a: m[3] ?? 1 }; };
  const lum = ({ c }) => { const [r, g, b] = c.map((v) => ((v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)); return .2126 * r + .7152 * g + .0722 * b; };
  const bak = (e) => { for (; e; e = e.parentElement) { const c = rgb(getComputedStyle(e).backgroundColor); if (c.a > .5) return c; } return { c: [255, 255, 255] }; };
  for (const e of document.querySelectorAll('body *')) {
    if (e.closest('svg,.hopp') || ![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
    const cs = getComputedStyle(e), q = e.getBoundingClientRect(); if (cs.visibility === 'hidden' || !q.width) continue;
    if (+cs.opacity < 1) f.push('usynlig tekst: ' + e.textContent.trim().slice(0, 30));
    const a = lum(rgb(cs.color)), b = lum(bak(e)), k = (Math.max(a, b) + .05) / (Math.min(a, b) + .05), px = parseFloat(cs.fontSize);
    if (k < (px >= 24 ? 3 : 4.5)) f.push(`kontrast ${k.toFixed(2)} «${e.textContent.trim().slice(0, 30)}»`);
    const r = document.createRange(); r.selectNodeContents(e); const kanter = [...r.getClientRects()]; // selve teksten, også når boksen er smal nok
    if (kanter.some((t) => t.width && (t.right > W + 1 || t.left < -1))) f.push(`utenfor skjermen: «${e.textContent.trim().slice(0, 30)}»`);
  }
  for (const a of document.querySelectorAll('.ms-knapp,.ms-valg a,.ms-meny a,.pr-vei a,.rd-del,.ms-fot nav a')) { const q = a.getBoundingClientRect(); if (W < 1000 && q.width && q.height < 43.5) f.push(`trykkflate ${Math.round(q.height)} px: «${a.textContent.trim()}»`); }
  const ider = [...document.querySelectorAll('[id]')].map((e) => e.id); for (const i of ider.filter((x, n) => ider.indexOf(x) !== n)) f.push('dobbel id ' + i);
  return f;
};
const kjor = async (navn, { b, mork = false, js: medJs = true, stor = false }) => {
  const c = await nett.newContext({ viewport: { width: b, height: b < 800 ? 844 : 900 }, colorScheme: mork ? 'dark' : 'light', reducedMotion: 'reduce', deviceScaleFactor: b < 800 ? 2 : 1, isMobile: b < 800, javaScriptEnabled: medJs, locale: 'nb-NO' });
  const p = await c.newPage(); p.on('pageerror', (e) => feil.push(`${navn}: ${e.message}`)); p.on('request', (r) => { if (!r.url().startsWith(base) && !r.url().startsWith('data:')) feil.push(`${navn}: kall ut: ${r.url()}`); });
  for (const s of SIDER) {
    await p.goto(base + STI + s, { waitUntil: 'load' });
    if (stor) await p.addStyleTag({ content: 'html{font-size:200%!important}' });
    if (medJs) await p.evaluate(async () => { await document.fonts.ready; await Promise.all([...document.images].map((i) => { i.loading = 'eager'; return i.decode().catch(() => {}); })); });
    else { // Uten skript blir løfter inne på siden aldri ferdige. Da ruller vi og venter her ute (bildene lastes da med en gang, uten lat lasting).
      const hoy = await p.evaluate(() => document.documentElement.scrollHeight); for (let y = 0; y < hoy; y += 800) { await p.evaluate((v) => scrollTo(0, v), y); await p.waitForTimeout(30); }
      await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(400);
    }
    for (const x of await p.evaluate(maal)) feil.push(`${navn} ${s || 'forsiden'}: ${x}`);
    if (ut) { const fil = path.join(ut, `${s.replace('/', '') || 'forside'}-${navn}`); await p.screenshot({ path: `${fil}-topp.png` }); if (medJs) await p.addStyleTag({ content: '.rd-tekst{position:static!important}' }); if (b === 390 || b === 1440) await p.screenshot({ path: `${fil}.png`, fullPage: true, scale: 'css' }); }
  }
  await c.close();
};
const treg = async (s) => { // 400 kbit/s og 400 ms, som dårlig 3G
  const c = await nett.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true }), p = await c.newPage(), d = await c.newCDPSession(p);
  await d.send('Network.enable'); await d.send('Network.emulateNetworkConditions', { offline: false, latency: 400, downloadThroughput: 50000, uploadThroughput: 50000 });
  await p.addInitScript(() => { window.m = { cls: 0 }; new PerformanceObserver((l) => l.getEntries().forEach((e) => { if (!e.hadRecentInput) m.cls += e.value; })).observe({ type: 'layout-shift', buffered: true }); new PerformanceObserver((l) => l.getEntries().forEach((e) => { m.lcp = e.startTime; })).observe({ type: 'largest-contentful-paint', buffered: true }); });
  await p.goto(base + STI + s, { waitUntil: 'load', timeout: 60000 }); await p.waitForTimeout(800);
  const r = await p.evaluate(() => ({ tekst: performance.getEntriesByName('first-contentful-paint')[0]?.startTime, ...m, kB: Math.round(performance.getEntriesByType('resource').reduce((a, e) => a + e.encodedBodySize, 0) / 1000) }));
  console.log(`tregt nett ${s || 'forsiden'}: tekst etter ${(r.tekst / 1000).toFixed(1)} s, størst etter ${(r.lcp / 1000).toFixed(1)} s, flytting ${r.cls.toFixed(3)}, ${r.kB} kB`);
  if (r.tekst > (live ? 4000 : 5000)) /* den lokale serveren pakker ikke filene */ feil.push(`tregt nett ${s}: teksten kom etter ${Math.round(r.tekst)} ms`); if (r.cls > .1) feil.push(`tregt nett ${s}: siden hopper (${r.cls.toFixed(2)})`);
  await c.close();
};
const jobber = [320, 390, 768, 1024, 1440].flatMap((b) => [[`${b}-lys`, { b }], [`${b}-mork`, { b, mork: true }]]).concat([['390-stor', { b: 390, stor: true }], ['1440-stor', { b: 1440, stor: true }], ['390-uten-skript', { b: 390, js: false }], ['1440-uten-skript', { b: 1440, js: false }]]);
await Promise.all([0, 1, 2, 3].map(async () => { for (let j; (j = jobber.shift());) await kjor(...j); }));
await Promise.all(SIDER.map(treg));
await nett.close(); srv.close();
const u = [...new Set(feil)]; if (u.length) { console.error(`${u.length} FEIL:\n- ` + u.slice(0, 60).join('\n- ')); process.exit(1); }
console.log(`OK: ${SIDER.length} sider, ${lenker.size} lenker, ${brukt.size} løfter merket «kommer», ${Object.keys(lofter.ute).length} tatt ut.`);
