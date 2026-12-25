#!/usr/bin/env node
// Demosidene på ihlerdigital.no/demo/nettside/ (jobb 2786), bygd av nettsidefabrikken (~/Apper-filer/Firma/nettsidefabrikk).
//   node _bygg/nettsidedemo/bygg.mjs      Skriver demo/nettside/<firma>/ om på nytt. Samlesiden (index.html) er håndskrevet.
import { cpSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync, readdirSync, rmSync, copyFileSync, existsSync } from 'node:fs';
import { tmpdir, homedir } from 'node:os';
import { join, resolve } from 'node:path';

const her = import.meta.dirname, rot = resolve(her, '../..'), fabrikk = `${homedir()}/Apper-filer/Firma/nettsidefabrikk`;
const { bygg } = await import(`${fabrikk}/bygg.mjs`);
const koder = JSON.parse(readFileSync(join(her, 'koder.json'), 'utf8')), mal = join(rot, 'demo/nettside');
const LINJE = 'Eksempel laget av Ihler Digital. Firmaet er oppdiktet.';
const felles = join(mal, 'felles'); mkdirSync(felles, { recursive: true });
for (const f of ['felles.mjs', 'verktoy.mjs', 'hjelp.mjs']) writeFileSync(join(felles, f.replace('.mjs', '.js')), readFileSync(join(fabrikk, 'skjema', f), 'utf8').replaceAll(".mjs'", ".js'"));
rmSync(join(felles, 'demo.js'), { force: true }); copyFileSync(join(her, 'demo.js'), join(felles, 'demo.js'));

const bytt = (s, fra, til, hva) => { if (!(fra instanceof RegExp ? fra.test(s) : s.includes(fra))) throw new Error(`fant ikke ${hva}`); return s.replace(fra, () => til); };
for (const [id, kode] of Object.entries(koder)) {
  const tmp = mkdtempSync(join(tmpdir(), 'nettsidedemo2786-')), kunde = join(tmp, id), base = `/demo/nettside/${id}/`;
  cpSync(join(fabrikk, 'kunder', id), kunde, { recursive: true });
  const fj = JSON.parse(readFileSync(join(kunde, 'firma.json'), 'utf8'));
  if (!fj.nettside.demo) throw new Error(`${id} er ikke merket demo`);
  fj.nettside.skjema.bilde = false; // demoen har ikke noe sted å legge bilder
  writeFileSync(join(kunde, 'firma.json'), JSON.stringify(fj));
  const { side } = await bygg(kunde, { ut: join(tmp, 'ut') });
  const oppsett = readFileSync(join(side, 'foresporsel-mal/index.html'), 'utf8').match(/<script type="application\/json" id="oppsett">(.*?)<\/script>/s)[1];
  const ut = join(mal, id); rmSync(ut, { recursive: true, force: true }); mkdirSync(ut, { recursive: true });
  for (const d of ['b', 's']) if (existsSync(join(side, d))) cpSync(join(side, d), join(ut, d), { recursive: true });
  copyFileSync(join(side, 'ikon.svg'), join(ut, 'ikon.svg'));
  const sider = readdirSync(side, { recursive: true }).filter((f) => f.endsWith('index.html') && !f.startsWith('foresporsel-mal'));
  for (const f of sider) {
    let h = readFileSync(join(side, f), 'utf8');
    if (f.startsWith('personvern')) h = bytt(h, /<main id="innhold" class="enkel-side">.*?<\/main>/s, `<main id="innhold" class="enkel-side"><div class="ramme"><h1>Personvern i demoen</h1><p>Dette er en demo, og firmaet finnes ikke. Det du skriver i skjemaet, lagres i testbasen til Ihler Digital hos Supabase. Ingen ringer eller svarer.</p><p>Bruk gjerne et oppdiktet navn og nummer.</p><p>Vil du ha noe slettet, så skriv til <a href="mailto:post@ihlerdigital.no">post@ihlerdigital.no</a>.</p></div></main>`, 'personvernteksten');
    h = bytt(h, /<p class="eksempel">.*?<\/p>/s, `<p class="eksempel">${LINJE}</p>`, `demolinja i ${f}`);
    h = h.replace(/<script type="application\/ld\+json">.*?<\/script>/s, ''); // ingen søkemotordata om et firma som ikke finnes
    h = bytt(h, /<script src="\/k\/[a-f0-9]+\.js" defer><\/script>/, `<script type="application/json" id="oppsett" data-kode="${kode}">${oppsett}</script><script type="module" src="/demo/nettside/felles/demo.js"></script>`, 'skjemaskriptet');
    if (h.includes('data-skjema')) {
      h = bytt(h, ' method="post" action="/foresporsel"', '', 'skjemaet');
      h = h.replace(/(<div class="melding"[^>]*data-melding[^>]*><\/div>)/g, '$1\n<p class="demo"><strong>Dette er en demo.</strong> Forespørselen går til testverktøyet vårt, og ingen ringer deg. Bruk gjerne et oppdiktet navn og nummer.</p><noscript><p>Skjemaet i demoen virker bare med JavaScript.</p></noscript>');
      h = h.replace('Vi bruker det du skriver, til å svare deg.', 'Det du skriver, lagres hos Ihler Digital som prøve.');
      h = h.replace(/<button class="knapp" type="submit">/g, '<button class="knapp" type="submit" disabled>');
    }
    h = h.replace(/(["\s(,])\/(b|s)\//g, `$1${base}$2/`).replace(/\b(href)="\/(?!\/|demo\/)/g, `$1="${base}`);
    if (!/<meta name="robots" content="noindex, nofollow">/.test(h)) throw new Error(`${id}/${f} mangler noindex`);
    mkdirSync(join(ut, f, '..'), { recursive: true }); writeFileSync(join(ut, f), h);
  }
  rmSync(tmp, { recursive: true, force: true });
  console.log(`✓ ${id}: ${sider.length} sider`);
}
