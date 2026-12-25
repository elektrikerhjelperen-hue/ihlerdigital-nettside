// Lager ett prøvefirma på TESTBASEN per demoside, og skriver skjemakodene til koder.json. Kan kjøres om igjen.
//   zsh -c 'source ~/Apper/Grunnmur/verktoy/testbase.sh && node _bygg/nettsidedemo/oppsett.mjs'
import { homedir } from 'node:os';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
const G = `${homedir()}/Apper/Grunnmur/verktoy`;
const { loggInn, rpc, psql, leggInnOppsett } = await import(`${G}/testbase.mjs`);
const { oppsettFor } = await import(`${G}/nytt-firma.mjs`);
export const FIRMAER = { 'iddefjord-ror': 'Iddefjord Rør', 'skakadalen-laft': 'Skakadalen Laft', 'maurnes-motor': 'Maurnes Motorverksted', 'sundekleiv-maler': 'Sundekleiv Maler' };
const { f } = oppsettFor(`${homedir()}/Apper/Grunnmur/test/firmaer/gyldig/firma.json`), koder = {};
for (const [id, navn] of Object.entries(FIRMAER)) {
  const epost = `gm-nettside2786-${id}@example.com`;
  let F = psql(`select m.firma_id from grunnmur.medlem m where m.epost = '${epost}' limit 1`);
  if (!F) {
    const leder = await loggInn(epost);
    F = await rpc(leder, 'lag_firma', { p_navn: `${navn} (demo)`, p_mitt_navn: 'Demo Leder' });
    leggInnOppsett(F, { moduler: { ...f.moduler, henvendelse: true }, roller: f.roller, typer: f.avtaletyper.map((t) => ({ ...t })) });
    psql(`update grunnmur.medlem set rolle = 'leder' where firma_id = '${F}'`);
  }
  koder[id] = psql(`select henvendelse_kode from grunnmur.firma where id = '${F}'`);
  console.log(id, F, koder[id] ? 'kode ok' : 'MANGLER KODE');
}
writeFileSync(join(import.meta.dirname, 'koder.json'), `${JSON.stringify(koder, null, 1)}\n`);
