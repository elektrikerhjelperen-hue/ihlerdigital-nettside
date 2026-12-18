// Modulen «tale» (jobb 1485): slås av og på i firma.json → FIRMA.tale = { adresseoppslag, kundehint, omrade }.
// Uten nøkkelen: ingen adresseoppslag (sender ingenting til Kartverket), og kjente kunder foreslås som før (kundeForslag).
import { FIRMA } from './firma.js';
import { lagOppslag } from './adresseoppslag.js';
import { kundeHint } from './adresselogikk.js';
import { kundeForslag } from './tilbudlogikk.js';

const oppsett = () => FIRMA.tale ?? {};
export const adresseoppslagPa = () => oppsett().adresseoppslag === true;
export const kundehintPa = () => oppsett().kundehint !== false;

let oppslag = null;
const hentOppslag = () => (oppslag ??= lagOppslag({ omrade: oppsett().omrade ?? [], tidsfrist: 3000 }));

/** Adresseforslag til det som ble sagt ({ adresse, postnr, poststed, tekst }), eller null (av, ikke funnet, uten nett, tregt). */
export async function adresseForslag(sagt) {
  if (!adresseoppslagPa() || !sagt?.adresse) return null;
  return hentOppslag().foresla(sagt);
}

/** Poststedet til et postnummer fra Kartverket, eller null. Bare når adresseoppslaget er på (jobb 1783: sender bare postnummeret). */
export async function poststedFor(postnr) {
  if (!adresseoppslagPa()) return null;
  return hentOppslag().poststed(postnr);
}

/** Henter gatenavnene for firmaets egne steder i bakgrunnen (kalles når mikrofonen starter). */
export function varmAdresser() { if (adresseoppslagPa()) hentOppslag().varm(); }

/** Kjente kunder som kan være den som ble sagt: [{ kunde, grunner }]. Modulen av: bare nesten likt navn (som før). */
export function kunderSomLigner(tolket, kunder) {
  if (kundehintPa()) return kundeHint(tolket, kunder);
  return kundeForslag(tolket?.navn, kunder).slice(0, 3).map((kunde) => ({ kunde, grunner: ['navn'] }));
}
