// Bytte firma (jobb 1612): «Bytt firma» i menyen for den som er med i flere firma (f.eks. et ekte firma og demofirmaet).
// Viser navn og «Demo». Etter bytte vises bare det valgte firmaets data (hver visning henter på nytt, med p_firma, og serveren
// slipper bare til firma man er med i). Bare i minnet: ingenting om firmaene lagres i nettleseren.
import { $, el, bekreft } from './ui.js';
import { S } from './data.js';
import { demoStatus } from './api.js';
import { skjemaer } from './ulagret.js';
import { firmaRader, vurderBytte, DEMO } from './byttfirmalogikk.js';

const B = { demoer: {}, lastet: new Set(), ventende: () => ({}), bytt: async () => {} };

/** app.js: ventende() = { lagringer, bilder, notater }; bytt(firmaId) = bytter og tegner alt på nytt. */
export function kobl({ ventende, bytt }) { B.ventende = ventende; B.bytt = bytt; }
/** Firmaet er lastet i denne økta (uten nett kan man bare bytte til slike). */
export function markerLastet(id) { if (id) B.lastet.add(id); }
export function glem() { B.demoer = {}; B.lastet = new Set(); $('dialog-bytt-firma')?.close(); }
/** Er det valgte firmaet et demofirma? (kjent fra <rpc>demo; gjelder også uten nett etter at det er hentet) */
export const erDemoFirma = () => B.demoer[S.firma?.firma_id] === true;

/** Henter hvilke av firmaene som er demo (serveren svarer null for alle andre). Feiler et kall, står det som var. */
export async function hentDemoer() {
  const liste = S.oppsett?.medlemskap ?? [];
  await Promise.all(liste.map(async (m) => {
    try { B.demoer[m.firma_id] = !!(await demoStatus(m.firma_id)); } catch (e) {
      if (e?.kode === 'PGRST202' || e?.code === 'PGRST202') B.demoer[m.firma_id] = false; // basen har ikke demo-funksjonen
    }
  }));
  return B.demoer;
}

/** «Demo» øverst (og i bil-modus) når det valgte firmaet er et demofirma; navnet på firmaet står ved siden av i toppen. */
export function tegnDemoMerke(demo) {
  // Et firma slutter ikke å være demo mens siden er åpen: er det kjent som demo (fra dialogen), gjelder det også når nettet er borte og <rpc>demo ikke kan hentes.
  const er = !!demo || B.demoer[S.firma?.firma_id] === true;
  if (S.firma && er) B.demoer[S.firma.firma_id] = true;
  for (const id of ['demo-merke-topp', 'demo-merke-bil']) { const e = document.getElementById(id); if (e) e.hidden = !er; }
  document.body.classList.toggle('i-demo', er);
}

/** Teksten på menyknappen: «Bytt firma» og hvilket firma du er i nå. */
export function tegnMenyknapp(knapp, liste) {
  knapp.hidden = (liste?.length ?? 0) < 2;
  knapp.replaceChildren(el('span', { tekst: 'Bytt firma' }), el('small', { tekst: S.firma?.firma_navn ?? '' }));
}

/** Prøver å bytte. Gir true når firmaet er byttet. Viser grunnen i dialogen når det ikke går. */
async function prov(id, visFeil) {
  const v = vurderBytte({
    fra: S.firma?.firma_id, til: id, medlemskap: S.oppsett?.medlemskap, online: navigator.onLine !== false,
    lastet: B.lastet, ventende: B.ventende(),
    ulagrede: [...skjemaer(), ...(B.ventende().avvist ? ['bilder serveren ikke tok imot'] : [])],
  });
  if (!v.ok) { visFeil(v); return false; }
  if (v.uendret) return true;
  if (v.bekreft) {
    if (!await bekreft(v.bekreft.tittel, v.bekreft.tekst, v.bekreft.ja, 'Avbryt', { fare: true })) return false;
    // Køen kan ha endret seg mens spørsmålet sto: vurder på nytt (uten nytt spørsmål om skjema).
    const igjen = vurderBytte({ fra: S.firma?.firma_id, til: id, medlemskap: S.oppsett?.medlemskap, online: navigator.onLine !== false, lastet: B.lastet, ventende: B.ventende(), ulagrede: [] });
    if (!igjen.ok) { visFeil(igjen); return false; }
  }
  if (B.byttes) return false;
  B.byttes = true;
  try { await B.bytt(id); } finally { B.byttes = false; }
  return true;
}

/** Dialogen fra menyen: firmaene med navn og «Demo». */
export async function byttFirmaDialog() {
  const d = $('dialog-bytt-firma');
  if (!d || !S.oppsett) return;
  await hentDemoer();
  const feil = el('p', { klasse: 'bytt-feil', role: 'alert', hidden: true });
  const visFeil = (v) => { feil.replaceChildren(el('b', { tekst: `${v.tittel}.` }), el('span', { tekst: ` ${v.tekst}` })); feil.hidden = false; };
  const rader = firmaRader(S.oppsett.medlemskap, S.firma?.firma_id, B.demoer);
  const knapp = (r) => el('button', {
    type: 'button', klasse: `bytt-rad${r.valgt ? ' valgt' : ''}`, 'data-firma': r.id, 'aria-current': r.valgt ? 'true' : null,
    onclick: async () => {
      feil.hidden = true;
      if (r.valgt) { d.close(); return; }
      if (await prov(r.id, visFeil)) d.close();
    },
  }, el('span', { klasse: 'bytt-navn', tekst: r.navn }),
  r.demo ? el('span', { klasse: 'bytt-demo', tekst: DEMO }) : null,
  el('span', { klasse: 'bytt-her', tekst: r.valgt ? 'Du er her' : '' }));
  d.replaceChildren(el('div', { klasse: 'innhold bytt-firma' },
    el('h2', { tekst: 'Bytt firma' }),
    el('p', { klasse: 'muted liten', tekst: 'Etter bytte ser du bare det valgte firmaets kunder, avtaler og tilbud.' }),
    el('div', { klasse: 'bytt-liste', role: 'group', 'aria-label': 'Firma' }, ...rader.map(knapp)), feil),
  el('div', { klasse: 'knapper' }, el('button', { type: 'button', klasse: 'knapp lys', tekst: 'Lukk', onclick: () => d.close() })));
  d.addEventListener('close', () => d.replaceChildren(), { once: true });
  if (!d.open) d.showModal();
}
