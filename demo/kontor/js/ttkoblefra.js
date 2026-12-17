// Jobb 1876: «Koble fra» Tripletex på kontorsiden (kortet «Bedriften», bare installatøren, bare når bedriften er koblet).
// Kaller RPC-en tripletex_koble_fra (samme som appen): serveren sletter nøklene for DENNE bedriften og setter status «frakoblet».
// Kundene, prosjektene, kvitteringene og alt i Tripletex røres ikke. Bekreftelsesdialog først; ingenting skjer uten «Koble fra».
import { rpc } from './api.js';
import { lager } from './data.js';
import { el, vis, bekreft } from './ui.js';
import { tt, tripletexKoblet, hentTripletex, tripletexFeil } from './dok.js';
import { hentTtp } from './ttprosjekt.js';

let kontekst = { tegn: () => {} };
export function settOpp(k) { kontekst = { ...kontekst, ...k }; }

export const KOBLE_FRA = {
  tittel: 'Koble fra Tripletex?',
  tekst: 'Kundene her beholdes, og ingenting slettes i Tripletex. Bare koblingen for denne bedriften fjernes. Ingen kan hente eller sende til Tripletex før en installatør kobler til igjen. Skal tilgangen stoppes helt, fjern også Elektrikerhjelpen fra integrasjonene i Tripletex.',
  ja: 'Koble fra',
  ferdig: 'Bedriften er koblet fra Tripletex.',
};

let arbeider = false;

/** Kortet under «Bedriften» (null når det ikke skal vises). */
export function ttKobleFraKort() {
  if (!lager.erInstallator || !tripletexKoblet()) return null;
  const firma = tt.status?.firma ? ` til ${tt.status.firma}` : '';
  return el('section', { klasse: 'kort ttp-bedrift', 'data-test': 'tt-fra-kort' },
    el('h2', { tekst: 'Tripletex' }),
    el('p', { klasse: 'liten', tekst: `Bedriften er koblet${firma}.` }),
    el('button', { type: 'button', klasse: 'knapp', 'data-test': 'tt-koble-fra', disabled: arbeider, tekst: arbeider ? 'Kobler fra …' : 'Koble fra Tripletex', onclick: () => kobleFra() }));
}

export async function kobleFra() {
  if (arbeider || !lager.bedrift || !lager.erInstallator) return;
  const bedrift = lager.bedrift.id;
  if (!await bekreft(KOBLE_FRA.tittel, KOBLE_FRA.tekst, KOBLE_FRA.ja, 'Avbryt', { standardNei: true })) return;
  if (lager.bedrift?.id !== bedrift) return; // byttet bedrift mens dialogen sto åpen
  arbeider = true; kontekst.tegn();
  try {
    await rpc('tripletex_koble_fra', { p_bedrift: bedrift });
    if (lager.bedrift?.id === bedrift) {
      await hentTripletex().catch(() => {});
      await hentTtp().catch(() => {});
      vis(KOBLE_FRA.ferdig, { ms: 8000 });
    }
  } catch (e) { vis(tripletexFeil(e), { feil: true, ms: 12_000 }); }
  arbeider = false; kontekst.tegn();
}
