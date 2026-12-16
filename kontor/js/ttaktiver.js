// Jobb 1808: «Aktiver» i Tripletex fortsetter her. Installatøren logger inn (e-postkode), velger bedrift, og trykker
// «Koble … til Tripletex». Da lager serveren state + PKCE knyttet til akkurat den bedriften (tripletex-start, kilde «nett») og
// nettleseren går til Tripletex' innloggingsside. Uten innlogging og valgt bedrift kobles ingenting.
import { tripletexFunksjon } from './api.js';
import { lager } from './data.js';
import { $, el, vis } from './ui.js';
import { tt, hentTripletex, tripletexFeil } from './dok.js';
import { lesTtAktivering, erTripletexInnlogging, aktiverFeilTekst, kobletTekst } from './ttaktivregler.js';

let venter = null; // { hva, grunn } fra adressen – bare i minnet

/** Ved oppstart: les og fjern ?tripletex=… fra adressen (så en omlasting ikke gjentar meldingen). */
export function lesAktiveringFraAdressen() {
  venter = lesTtAktivering(location.search);
  if (venter) history.replaceState(null, '', location.pathname);
  return venter;
}
export const aktiveringVenter = () => venter?.hva === 'aktiver';
export function glemAktivering() { venter = null; }

const fyll = (node, ...deler) => node.replaceChildren(...deler.flat().filter(Boolean));

/** Etter at bedriften er åpnet. */
export async function visAktivering() {
  const v = venter;
  venter = null;
  if (!v || !lager.bedrift) return;
  if (v.hva === 'koblet') {
    await hentTripletex().catch(() => {});
    const denne = v.bedrift && v.bedrift === lager.bedrift.id.toLowerCase();
    const firma = denne && tt.status?.status === 'koblet' && tt.status.firma ? ` (${tt.status.firma})` : '';
    vis(`${kobletTekst(v, lager.bedrift)}${firma}.`, { ms: 10_000 });
    return;
  }
  if (v.hva === 'feil') { vis(aktiverFeilTekst(v.grunn), { feil: true, ms: 15_000 }); return; }
  tegnDialog({});
}

function tegnDialog(s) {
  const d = $('dialog');
  const navn = lager.bedrift.navn;
  const koblet = tt.status?.status === 'koblet';
  const lukk = el('button', { type: 'button', klasse: 'knapp', tekst: 'Avbryt', 'data-test': 'tta-lukk', onclick: () => d.close() });
  const deler = !lager.erInstallator
    ? [el('p', { tekst: 'Bare installatøren kan koble bedriften til Tripletex. Be installatøren logge inn her og trykke «Aktiver» i Tripletex på nytt.' })]
    : [
      el('p', { tekst: `Tripletex vil koble en bedrift til Elektrikerhjelpen. Du er logget inn i ${navn}.` }),
      koblet ? el('p', { klasse: 'liten', tekst: `Bedriften er allerede koblet${tt.status?.firma ? ` til ${tt.status.firma}` : ''}. Kobler du på nytt, brukes den nye innloggingen.` }) : null,
      el('p', { klasse: 'liten', tekst: 'Du blir sendt til Tripletex for å logge inn og godkjenne. Etterpå kommer du tilbake hit.' }),
      s.feil ? el('p', { klasse: 'feil', role: 'alert', 'data-test': 'tta-feil', tekst: s.feil }) : null,
      el('button', { type: 'button', klasse: 'hoved', 'data-test': 'tta-koble', disabled: !!s.arbeider,
        tekst: s.arbeider ? 'Åpner Tripletex …' : `Koble ${navn} til Tripletex`, onclick: () => koble(s) }),
    ];
  fyll(d,
    el('div', { klasse: 'dialog-topp' }, el('h2', { tekst: 'Koble til Tripletex' }), lukk),
    ...deler);
  if (!d.open) d.showModal();
}

async function koble(s) {
  if (s.arbeider || !lager.bedrift || !lager.erInstallator) return;
  const bedrift = lager.bedrift.id;
  s.arbeider = true; s.feil = null; tegnDialog(s);
  try {
    const svar = await tripletexFunksjon('tripletex-start', { bedrift_id: bedrift, kilde: 'nett' });
    if (!erTripletexInnlogging(svar?.url)) throw new Error('Fikk ikke en gyldig adresse til Tripletex. Prøv igjen.');
    if (lager.bedrift?.id !== bedrift) return; // byttet bedrift mens vi ventet
    location.assign(svar.url);
  } catch (e) {
    s.arbeider = false; s.feil = tripletexFeil(e);
    if ($('dialog').open) tegnDialog(s);
  }
}
