// Sender én prøveforespørsel fra hver demoside slik den ligger på nett, i Chrome, og viser hva kvitteringen sier.
//   node _bygg/nettsidedemo/prov.mjs <bildemappe> [firma …]     Kjernen tar seks i timen fra samme avsender, og tre om dagen fra samme nummer til samme firma.
import { writeFileSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
const { chrome } = await import(`${homedir()}/Apper-filer/Firma/nettsidefabrikk/lokal/chrome.mjs`);
const [ut, ...valgt] = process.argv.slice(2); mkdirSync(ut, { recursive: true });
const SIDER = [['iddefjord-ror', 390], ['skakadalen-laft', 1440], ['maurnes-motor', 390], ['sundekleiv-maler', 1440]];
const c = await chrome();
try {
  const f = await c.fane(), feil = [];
  f.lytt((m, p) => { if (m === 'Runtime.exceptionThrown') feil.push(p.exceptionDetails.exception?.description); });
  for (const [id, w] of SIDER.filter(([id]) => !valgt.length || valgt.includes(id))) {
    await f.storrelse(w, w < 700 ? 844 : 900, w < 700);
    await f.gaa('https://ihlerdigital.no/demo/nettside/'); await f.js(`document.querySelector('h2 a[href="${id}/"]').click()`);
    await f.til(`location.pathname.includes('${id}') && document.querySelector('[data-skjema] button[type=submit]')?.disabled === false`);
    await f.js(`(()=>{const s=document.querySelector('[data-skjema]');s.querySelector('input[type=radio]').click();s.navn.value='Prøve Demosen';s.telefon.value='0100'+String(Math.floor(Math.random()*9000)+1000);s.tekst.value='Prøveforespørsel fra prov.mjs. Æ, ø og å.';for(const n of ['sted','merke','sist_malt'])if(s.elements.namedItem(n))s.elements.namedItem(n).value='Prøvested';for(const set of [...s.querySelectorAll('fieldset')].slice(1))set.querySelector('input').click();s.querySelector('button[type=submit]').click();return 1})()`);
    const svar = await f.til(`document.querySelector('[data-kvittering]')?.innerText || (document.querySelector('[data-melding]')?.hidden === false && document.querySelector('[data-melding]').innerText)`);
    await f.vent(500); writeFileSync(join(ut, `${id}-kvittering.png`), await f.bilde());
    console.log(`\n== ${id} (${w} px)\n${svar.slice(0, 400)}`);
  }
  console.log('\nFeil i nettleseren:', feil.length ? feil : 'ingen');
} finally { await c.lukk(); }
