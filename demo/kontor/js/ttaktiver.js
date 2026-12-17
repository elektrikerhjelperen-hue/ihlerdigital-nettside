// Jobb 1808: «Aktiver» i Tripletex fortsetter her. Installatøren logger inn (e-postkode), velger bedrift, og trykker
// «Koble … til Tripletex». Da lager serveren state + PKCE knyttet til akkurat den bedriften (tripletex-start, kilde «nett») og
// nettleseren går til Tripletex' innloggingsside. Uten innlogging og valgt bedrift kobles ingenting.
// Jobb 1919 (K1): tilbake fra Tripletex kommer ?tripletex=bekreft&bedrift=…#k=…. Koblingen lagres først når den innloggede
// installatøren som startet, har sett firmaet fra Tripletex og trykker «Koble til» (serveren sjekker bruker, bedrift, 10 min, én gang).
import { tripletexFunksjon, ApiFeil } from './api.js';
import { lager } from './data.js';
import { $, el, vis } from './ui.js';
import { tt, hentTripletex, tripletexFeil } from './dok.js';
import { lesTtAktivering, erTripletexInnlogging, aktiverFeilTekst, kobletTekst, bekreftTekst, kjentGrunn } from './ttaktivregler.js';

let venter = null; // { hva, grunn, bedrift, k } fra adressen – bare i minnet (nøkkelen aldri i nettleserens lager)

/** Ved oppstart: les og fjern ?tripletex=… fra adressen (så en omlasting ikke gjentar meldingen). */
export function lesAktiveringFraAdressen() {
  venter = lesTtAktivering(location.search, location.hash);
  if (venter) history.replaceState(null, '', location.pathname); // fjerner også #k=…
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
  if (v.hva === 'bekreft') { await visBekreft(v); return; }
  tegnDialog({});
}

/** Feil fra bekreftelsen: kjente grunner (utløpt, annet firma, ikke lov …) med egen tekst, ellers som andre Tripletex-feil. */
const bekreftFeil = (e) => (e instanceof ApiFeil && kjentGrunn(e.kode) ? aktiverFeilTekst(e.kode) : tripletexFeil(e));

/** Svar fra serveren som betyr at bekreftelsen aldri kan lykkes med denne nøkkelen (ikke nett/serverfeil). */
export const erEndelig = (e) => e instanceof ApiFeil && [400, 401, 403, 409].includes(e.status);

/** Jobb 1919: steg 2 – vis firmaet fra Tripletex og la installatøren som startet bekrefte. */
async function visBekreft(v) {
  let info;
  try {
    info = await tripletexFunksjon('tripletex-start', { bedrift_id: v.bedrift, hva: 'vis', k: v.k });
  } catch (e) {
    vis(bekreftFeil(e), { feil: true, ms: 15_000 });
    return;
  }
  tegnBekreft(v, info, {});
}

function tegnBekreft(v, info, s) {
  const d = $('dialog');
  const avbryt = async () => {
    d.close();
    if (s.ferdig) return;
    await tripletexFunksjon('tripletex-start', { bedrift_id: v.bedrift, hva: 'avbryt', k: v.k }).catch(() => {});
    vis('Koblingen til Tripletex er avbrutt. Ingenting er lagret.', { ms: 8000 });
  };
  fyll(d,
    el('div', { klasse: 'dialog-topp' }, el('h2', { tekst: 'Koble til Tripletex' }),
      el('button', { type: 'button', klasse: 'knapp', tekst: 'Avbryt', 'data-test': 'ttb-avbryt', disabled: !!s.arbeider, onclick: avbryt })),
    el('p', { 'data-test': 'ttb-tekst', tekst: bekreftTekst(info) }),
    el('p', { klasse: 'liten', tekst: 'Ingenting er koblet ennå. Trykker du «Koble til», kan Elektrikerhjelpen hente kunder og varer og sende dokumenter til dette firmaet i Tripletex.' }),
    s.feil ? el('p', { klasse: 'feil', role: 'alert', 'data-test': 'ttb-feil', tekst: s.feil }) : null,
    s.ferdig ? null : el('button', { type: 'button', klasse: 'hoved', 'data-test': 'ttb-koble', disabled: !!s.arbeider,
      tekst: s.arbeider ? 'Kobler til …' : s.feil ? 'Prøv igjen' : 'Koble til', onclick: () => bekreftKobling(v, info, s) }));
  if (!d.open) d.showModal();
}

async function bekreftKobling(v, info, s) {
  if (s.arbeider) return;
  s.arbeider = true; tegnBekreft(v, info, s);
  try {
    await tripletexFunksjon('tripletex-start', { bedrift_id: v.bedrift, hva: 'bekreft', k: v.k });
    s.ferdig = true;
    $('dialog').close();
    const denne = lager.bedrift && v.bedrift === lager.bedrift.id.toLowerCase();
    if (denne) await hentTripletex().catch(() => {});
    const firma = info?.firma ? ` (${info.firma})` : '';
    vis(`${kobletTekst(v, lager.bedrift)}${firma}.`, { ms: 10_000 });
    if (denne) kontekst.tegn();
  } catch (e) {
    // Serveren svarte nei (400/403/409): nøkkelen er brukt eller ugyldig – ingen nye forsøk. Nett/5xx: «Koble til» igjen.
    s.arbeider = false; s.feil = bekreftFeil(e); s.ferdig = erEndelig(e);
    if ($('dialog').open) tegnBekreft(v, info, s);
  }
}

let kontekst = { tegn: () => {} };
/** Tegn siden på nytt etter at koblingen er lagret (settes av app.js). */
export function settOppAktivering(k) { kontekst = { ...kontekst, ...k }; }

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
