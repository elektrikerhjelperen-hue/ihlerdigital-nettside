// Tripletex-kunder fra PC-en (jobb 1191, overleveringen til Karl punkt 6b). Samme flyt og tekster som appen (jobb 1136):
// • Kundekortet: «Koble til Tripletex» – velg samme kunde i Tripletex (beste treff først, søk) eller «Opprett ny kunde i Tripletex»
//   (dublettvarsel når lista har et sterkt treff). Tomme felt hos oss fylles fra Tripletex; det som er skrevet her, beholdes.
// • «Nye i Tripletex» (Alle kunder): kunder som finnes i Tripletex, men ikke her. «Legg til» lager kunden her (fast id, som appene)
//   og kobler den. Mulige dubletter spør «Er dette samme kunde?». Aldri automatisk masseimport.
// Serveren: Edge Functions tripletex-hent / tripletex-kunde (CORS fra _delt/kontor-cors.ts) og RPC-ene tripletex_kunder,
// tripletex_kunde_valg og tripletex_kunde_forrige. Ingen nye migreringer. Bare den som kan endre kunder (installatør, og kontor
// med «endre» på kunder – som appen og serveren). All tekst med textContent (el()). Ingenting i nettleserens lager.
import { rpc, tripletexFunksjon, ApiFeil } from './api.js';
import { erTotrinnFeil, TOTRINN_TEKST } from './feilregler.js';
import { lager, synlig, nyKundeMedId, endreKunde, angreSlettKunde, slettKunde } from './data.js';
import { $, el, vis, bekreft, tidKort } from './ui.js';
import { tt, tripletexKoblet, hentTripletex, tripletexFeil } from './dok.js';
import {
  FELT, GRUNN, trim, ledige, poeng, sterktTreff, forrigeVedKobling, nyKundeFelt, navnForNy, nyeITripletex, fasteIder, stilleVedKobling,
} from './ttfletting.js';

let kontekst = { tegn: () => {}, gaaTil: () => {} };
// DOM-ens replaceChildren skriver «null» som tekst (jobb 1173): filtrer bort tomme deler.
const fyll = (node, ...deler) => node.replaceChildren(...deler.flat().filter(Boolean));
export function settOpp(k) { kontekst = { ...kontekst, ...k }; }

/** Koble/opprette/legge til: bare med Tripletex koblet og lov til å endre kunder (serveren krever det samme: tripletex_krev 'endre'). */
export const kanKobleKunder = () => tripletexKoblet() && lager.kanEndre;

// Samme tekster som appen (TripletexFeil i iOS 3.13), tilpasset nettsiden.
const FEIL = {
  for_ofte: 'Hentet nettopp. Prøv igjen om et minutt.',
  kanskje_laget: 'Svaret fra Tripletex kom ikke fram, så kunden kan være laget der. Om litt finner du den i lista – trykk på den for å koble.',
  opptatt: 'Kunden opprettes allerede i Tripletex. Prøv igjen om litt.',
  ugyldig: 'Tripletex godtok ikke dette.',
  ikke_lov: 'Rollen din har ikke lov til dette.',
  42501: 'Rollen din har ikke lov til dette i Tripletex-koblingen.',
  P0002: 'Fant ikke Tripletex-kunden på serveren. Hent lista på nytt.',
  22023: 'Kunden er allerede koblet til en annen Tripletex-kunde.',
  mangler_tilgang: 'Koblingen mangler tilgang i Tripletex (f.eks. Kunde). Installatøren må gi tilgang der.',
};
export const kundeFeil = (e) => (erTotrinnFeil(e) && TOTRINN_TEKST) || (e instanceof ApiFeil && FEIL[e.kode]) || (e instanceof ApiFeil && (e.status === 0 || e.kode)
  ? tripletexFeil(e) : 'Noe gikk galt med Tripletex. Prøv igjen.');

const appKunde = (k) => ({ id: k.id, navn: k.navn ?? '', adresse: k.adresse ?? '', telefon: k.telefon ?? '', epost: k.epost ?? '', notater: k.notater ?? '' });
const appKunder = () => [...lager.kunder.values()].filter(synlig).map(appKunde);
const detaljer = (r) => [r.nr ? `Kundenr. ${r.nr}` : null, trim(r.felt?.adresse) || null, trim(r.felt?.orgnr) ? `Org.nr. ${trim(r.felt.orgnr)}` : null].filter(Boolean).join(' · ');

/**
 * Henter fra Tripletex på serveren (tripletex-hent) og leser lista (tripletex_kunder). «For ofte» = hentet nettopp: bruk det serveren
 * har. Gir feilteksten, eller null.
 */
let henter = null;
async function hentListe() {
  if (henter) return henter;
  henter = (async () => {
    let feil = null;
    try { await tripletexFunksjon('tripletex-hent', { bedrift_id: lager.bedrift.id, hva: 'kunder' }); } catch (e) {
      if (!(e instanceof ApiFeil && (e.kode === 'for_ofte' || e.status === 429))) feil = kundeFeil(e);
    }
    try { await hentTripletex({ kast: true }); } catch (e) { feil = `Fikk ikke lest kundelista fra Tripletex. ${kundeFeil(e)}`; }
    return feil;
  })();
  try { return await henter; } finally { henter = null; }
}

/** Felt som er tomme her fylles fra Tripletex, og like felt kvitteres (forrige) – bare hvis kunden ikke er endret imens. */
async function brukStille(rad, foer) {
  for (const h of stilleVedKobling(rad, foer)) {
    if (h.type === 'oppdater') {
      const naa = lager.kunder.get(foer.id);
      if (!naa || trim(naa[h.felt]) !== trim(foer[h.felt])) continue;
      await endreKunde(foer.id, { [h.felt]: h.verdi });
    }
    await rpc('tripletex_kunde_forrige', { p_bedrift: lager.bedrift.id, p_tripletex_id: rad.tripletex_id, p_felt: h.felt, p_verdi: h.verdi });
  }
  // Felt som er tomme begge steder kvitteres også (forrige = tomt): ellers regner serveren en telefon som legges inn senere som
  // «endret begge steder» fordi grunnlaget mangler (jobb 1495, samleprøven).
  for (const f of ['navn', 'adresse', 'telefon', 'epost']) {
    if (trim(rad.felt?.[f]) !== '' || trim(foer[f]) !== '' || Object.hasOwn(rad.forrige ?? {}, f)) continue;
    await rpc('tripletex_kunde_forrige', { p_bedrift: lager.bedrift.id, p_tripletex_id: rad.tripletex_id, p_felt: f, p_verdi: '' }).catch(() => {});
  }
}

/** Kobler kunden til Tripletex-raden. Kaster med appens tekst når Tripletex-kunden allerede er koblet til en annen. */
async function koble(k, r, forrige) {
  const svar = await rpc('tripletex_kunde_valg', {
    p_bedrift: lager.bedrift.id, p_tripletex_id: r.tripletex_id, p_kunde_id: k.id, p_valg: 'koblet', p_forrige: forrige,
  });
  if (!svar || typeof svar.tripletex_id !== 'number') throw new Error('Uventet svar fra serveren.');
  if (svar.kunde_id && svar.kunde_id.toLowerCase() !== k.id.toLowerCase()) {
    await hentTripletex().catch(() => {});
    throw new Error('Denne Tripletex-kunden er allerede koblet til en annen kunde.');
  }
  return svar;
}

// ---------------------------------------------------------------- kundekortet

/** Knappen på kundekortet (null når kunden er koblet, eller du ikke kan koble). */
export function kobleKnapp(k) {
  if (!kanKobleKunder() || tt.kunder.has(k.id)) return null;
  return el('button', { type: 'button', klasse: 'hoved', 'data-test': 'tt-koble', tekst: 'Koble til Tripletex', onclick: () => aapneKoble(k.id) });
}

let kobleTilstand = null; // { kundeId, sok, feil, henter, arbeider }

export async function aapneKoble(kundeId) {
  const d = $('dialog');
  kobleTilstand = { kundeId, sok: '', feil: null, henter: true, arbeider: false };
  const min = kobleTilstand;
  d.classList.remove('stor');
  // close-hendelsen kommer etter at dialogen er lukket; en forsinket hendelse fra forrige lukking (dialogen er åpen igjen) teller ikke.
  const vedLukk = () => { if (d.open) return; d.removeEventListener('close', vedLukk); if (kobleTilstand === min) kobleTilstand = null; };
  d.addEventListener('close', vedLukk);
  tegnKoble();
  if (!d.open) d.showModal();
  const feil = await hentListe();
  if (kobleTilstand !== min) return;
  min.henter = false; min.feil = feil; min.listeFeil = !!feil;
  tegnKoble({ fokus: document.activeElement?.id === 'tt-sok' });
}

function tegnKoble({ fokus = true } = {}) {
  const s = kobleTilstand;
  const d = $('dialog');
  if (!s) return;
  const k = lager.kunder.get(s.kundeId);
  if (!k) { d.close(); return; }
  const app = appKunde(k);
  const sok = el('input', {
    type: 'search', id: 'tt-sok', value: s.sok, placeholder: 'Søk på navn, kundenr., org.nr.', autocomplete: 'off', 'data-test': 'tt-sok',
    'aria-label': 'Søk i Tripletex-kundene',
  });
  sok.addEventListener('input', () => { s.sok = sok.value; tegnListe(); });
  const listeEl = el('div', { klasse: 'tt-liste', 'data-test': 'tt-liste' });
  const tegnListe = () => {
    const l = ledige(tt.rader, app, s.sok);
    fyll(listeEl, 
      ...(s.henter ? [el('div', { klasse: 'tom', 'data-test': 'tt-henter', tekst: 'Henter kundene fra Tripletex …' })]
        : !l.length ? [el('div', { klasse: 'tom', 'data-test': 'tt-ingen', tekst: s.sok ? `Ingen treff på «${s.sok}».` : 'Ingen ledige kunder i Tripletex.' })] : []),
      ...(s.henter ? [] : l).slice(0, 200).map((r) => el('button', {
        type: 'button', klasse: 'tt-valg', 'data-test': 'tt-velg', 'data-tt': String(r.tripletex_id), disabled: s.arbeider,
        onclick: () => velg(r),
      },
      poeng(r, app) > 0 ? el('span', { klasse: 'tt-treff', tekst: '★ Mulig treff' }) : null,
      el('span', { klasse: 'tt-navn', tekst: navnForNy(r.felt, r.nr, r.tripletex_id) }),
      detaljer(r) ? el('span', { klasse: 'liten', tekst: detaljer(r) }) : null)),
      !s.henter && l.length > 200 ? el('div', { klasse: 'liten', tekst: `Viser 200 av ${l.length}. Søk for å finne flere.` }) : null);
  };
  tegnListe();
  fyll(d, 
    el('div', { klasse: 'dialog-topp' }, el('h2', { tekst: 'Koble til Tripletex' }),
      el('button', { type: 'button', klasse: 'knapp', tekst: 'Avbryt', 'data-test': 'tt-lukk', onclick: () => d.close() })),
    el('p', { klasse: 'liten', tekst: `«${k.navn}» kobles én gang. Etter det sender du dokumentene rett til kunden i Tripletex.` }),
    s.feil ? el('p', { klasse: 'feil', role: 'alert', 'data-test': 'tt-feil', tekst: s.feil }) : null,
    el('button', { type: 'button', klasse: 'knapp', 'data-test': 'tt-opprett', disabled: s.arbeider || s.henter, tekst: '+ Opprett ny kunde i Tripletex', onclick: () => opprett() }),
    el('p', { klasse: 'liten', tekst: 'Finnes ikke kunden i Tripletex? Da lages den der med navn, adresse, telefon og e-post herfra.' }),
    el('h3', { klasse: 'tt-overskrift', tekst: 'Velg samme kunde i Tripletex' }),
    sok, listeEl,
    el('p', { klasse: 'liten', tekst: 'Endringer her går ikke til Tripletex.' }));
  if (fokus) sok.focus();
}

async function velg(r) {
  const s = kobleTilstand;
  if (!s || s.arbeider) return;
  const navn = navnForNy(r.felt, r.nr, r.tripletex_id);
  if (!(await bekreft(`Koble til «${navn}»?`, 'Det du har skrevet her beholdes. Tomme felt fylles fra Tripletex.', 'Koble'))) return;
  const k = lager.kunder.get(s.kundeId);
  if (!k || kobleTilstand !== s || s.arbeider) return;
  s.arbeider = true; s.feil = null; tegnKoble({ fokus: false });
  try {
    const foer = appKunde(k);
    const rad = await koble(foer, r, forrigeVedKobling(r, foer));
    await brukStille(rad, foer).catch((e) => console.error(e)); // koblingen står; utfyllingen tas igjen ved neste kobling i appen
    await hentTripletex().catch(() => {});
    if (kobleTilstand === s) $('dialog').close();
    vis(`«${k.navn}» er koblet til Tripletex${rad.nr ? ` (kundenr. ${rad.nr})` : ''}.`, { ms: 5000 });
    kontekst.tegn();
  } catch (e) {
    s.feil = e instanceof ApiFeil ? kundeFeil(e) : e.message;
    s.arbeider = false;
    if (kobleTilstand === s) tegnKoble({ fokus: false });
  }
}

async function opprett() {
  const s = kobleTilstand;
  if (!s || s.arbeider) return;
  const k = lager.kunder.get(s.kundeId);
  if (!k) return;
  const app = appKunde(k);
  const felt = nyKundeFelt(app);
  const linjer = [felt.adresse, felt.telefon, felt.epost, felt.orgnr ? `Org.nr. ${felt.orgnr}` : null].filter(Boolean);
  const treff = sterktTreff(tt.rader, app);
  // Lista kunne ikke leses: si fra at dubletter ikke er sjekket (kritiker 1191).
  const usjekket = s.listeFeil ? 'Obs: kundelista fra Tripletex kunne ikke leses, så det er ikke sjekket om kunden finnes der fra før.\n\n' : '';
  const advarsel = treff ? `Obs: «${navnForNy(treff.felt, treff.nr, treff.tripletex_id)}» i lista ser ut som samme kunde. Velg den i stedet hvis det stemmer.\n\n` : '';
  if (!(await bekreft(`Opprette «${trim(k.navn)}» i Tripletex?`, usjekket + advarsel + (linjer.length ? `Sendes med: ${linjer.join(' · ')}` : 'Bare navnet sendes.'), 'Opprett i Tripletex'))) return;
  if (kobleTilstand !== s || s.arbeider) return;
  if (tt.kunder.has(k.id)) { $('dialog').close(); vis(`«${k.navn}» er allerede koblet til Tripletex.`, { ms: 4000 }); kontekst.tegn(); return; }
  s.arbeider = true; s.feil = null; tegnKoble({ fokus: false });
  try {
    const svar = await tripletexFunksjon('tripletex-kunde', { bedrift_id: lager.bedrift.id, kunde_id: k.id, hva: 'opprett', felt });
    const rad = svar?.kunde;
    if (!rad || typeof rad.tripletex_id !== 'number') throw new Error('Uventet svar fra serveren.');
    await hentTripletex().catch(() => {});
    if (kobleTilstand === s) $('dialog').close();
    vis(`«${k.navn}» er opprettet i Tripletex og koblet${rad.nr ? ` (kundenr. ${rad.nr})` : ''}.`, { ms: 5000 });
    kontekst.tegn();
  } catch (e) {
    s.feil = kundeFeil(e);
    // Kanskje laget i Tripletex: lista hentes på nytt, så kunden kan velges når den dukker opp (aldri en til).
    if (e instanceof ApiFeil && e.kode === 'kanskje_laget') await hentListe();
    s.arbeider = false;
    if (kobleTilstand === s) tegnKoble({ fokus: false });
  }
}

// ---------------------------------------------------------------- «Nye i Tripletex»

/** Knappen i «Alle kunder» (null uten Tripletex eller lov). Antallet er fra lista slik den ble hentet sist. */
export function nyeKnapp() {
  if (!kanKobleKunder()) return null;
  return el('button', { type: 'button', klasse: 'knapp', 'data-test': 'tt-nye', tekst: 'Nye i Tripletex', onclick: () => aapneNye() });
}

let nyeTilstand = null; // { henter, feil, nye, arbeider: Set<tripletex_id>, lagtTil: Map<tripletex_id, kundeId> }

export async function aapneNye() {
  const d = $('dialog');
  nyeTilstand = { henter: true, feil: null, arbeider: new Set(), lagtTil: new Map(), koblet: new Set(), nye: [] };
  const min = nyeTilstand;
  d.classList.add('stor');
  const vedLukk = () => {
    if (d.open) return; // forsinket hendelse fra en tidligere lukking
    d.removeEventListener('close', vedLukk);
    if (nyeTilstand === min) { nyeTilstand = null; d.classList.remove('stor'); }
  };
  d.addEventListener('close', vedLukk);
  tegnNye();
  if (!d.open) d.showModal();
  min.feil = await hentListe();
  if (nyeTilstand !== min) return;
  try { await regnNye(min); } catch (e) { console.error(e); min.feil ??= 'Kunne ikke lese lista. Lukk og prøv igjen.'; }
  if (nyeTilstand !== min) return;
  min.henter = false;
  tegnNye();
}

async function regnNye(s) {
  // Ett øyeblikksbilde av lista, og bare siste utregning gjelder (flere «Legg til» kan bli ferdige samtidig).
  const nr = s.regnNr = (s.regnNr ?? 0) + 1;
  const rader = tt.rader, kunder = appKunder();
  const faste = await fasteIder(lager.bedrift.id, rader);
  if (s.regnNr !== nr) return;
  s.nye = nyeITripletex({ rader, kunder, faste });
}

function tegnNye() {
  const s = nyeTilstand;
  const d = $('dialog');
  if (!s) return;
  const sist = tt.status?.kunder_hentet ? new Date(tt.status.kunder_hentet) : null;
  const rader = [];
  for (const n of s.nye) rader.push(nyRad(s, n));
  for (const [tid, kid] of s.lagtTil) if (!s.nye.some((n) => n.rad.tripletex_id === tid)) rader.push(lagtTilRad(tid, kid, s.koblet.has(tid)));
  fyll(d, 
    el('div', { klasse: 'dialog-topp' }, el('h2', { tekst: 'Nye i Tripletex' }),
      el('button', { type: 'button', klasse: 'knapp', tekst: 'Lukk', 'data-test': 'tt-lukk', onclick: () => d.close() })),
    el('p', { klasse: 'liten', tekst: 'Kunder som finnes i Tripletex, men ikke her. «Legg til» lager kunden her, koblet til Tripletex. Ingenting slettes eller overskrives, og ingenting går til Tripletex.' }),
    s.feil ? el('p', { klasse: 'feil', role: 'alert', 'data-test': 'tt-feil', tekst: s.feil }) : null,
    s.henter ? el('div', { klasse: 'tom', 'data-test': 'tt-henter', tekst: 'Henter kunder fra Tripletex …' })
      : !rader.length ? el('div', { klasse: 'tom', 'data-test': 'tt-ingen-nye', tekst: 'Ingen nye kunder i Tripletex.' }) : null,
    el('div', { klasse: 'tt-liste' }, ...rader),
    !s.henter && sist ? el('p', { klasse: 'liten', 'data-test': 'tt-sist', tekst: `Sist hentet ${tidKort(sist)}` }) : null);
}

function nyRad(s, n) {
  const r = n.rad;
  const navn = navnForNy(r.felt, r.nr, r.tripletex_id);
  const opptatt = s.arbeider.has(r.tripletex_id);
  const knapper = el('div', { klasse: 'knapper' });
  let under = null;
  if (n.type === 'dublett') {
    under = el('div', { klasse: 'tt-dublett', 'data-test': 'tt-dublett' },
      el('strong', { tekst: 'Er dette samme kunde?' }),
      el('span', { tekst: ` Ligner «${n.treff?.navn ?? ''}» her (${GRUNN[n.grunn] ?? n.grunn}).` }));
    knapper.append(
      el('button', { type: 'button', klasse: 'hoved', 'data-test': 'tt-samme', disabled: opptatt, tekst: `Ja, samme kunde – koble «${n.treff?.navn ?? ''}»`, onclick: () => kobleSamme(n) }),
      el('button', { type: 'button', klasse: 'knapp', 'data-test': 'tt-legg-til', disabled: opptatt, tekst: 'Nei, legg til som ny', onclick: () => leggTil(n) }));
  } else if (n.type === 'koble') {
    under = el('div', { klasse: 'liten', tekst: 'Kunden er lagt til her fra før, men ikke koblet ferdig.' });
    knapper.append(el('button', { type: 'button', klasse: 'hoved', 'data-test': 'tt-legg-til', disabled: opptatt, tekst: 'Koble', onclick: () => leggTil(n) }));
  } else {
    knapper.append(el('button', { type: 'button', klasse: 'hoved', 'data-test': 'tt-legg-til', disabled: opptatt, tekst: 'Legg til', onclick: () => leggTil(n) }));
  }
  return el('div', { klasse: 'tt-ny', 'data-test': 'tt-ny', 'data-tt': String(r.tripletex_id) },
    el('div', { klasse: 'tt-navn', tekst: navn }),
    el('div', { klasse: 'liten', tekst: [detaljer(r), trim(r.felt?.telefon), trim(r.felt?.epost)].filter(Boolean).join(' · ') }),
    under, knapper);
}

function lagtTilRad(tid, kundeId, bareKoblet) {
  const k = lager.kunder.get(kundeId);
  return el('div', { klasse: 'tt-ny ferdig', 'data-test': 'tt-lagt-til', 'data-tt': String(tid) },
    el('div', { klasse: 'tt-navn', tekst: `${k?.navn ?? 'Kunden'} ✓` }),
    el('div', { klasse: 'liten', tekst: bareKoblet ? `Koblet til «${navnForNy(tt.rader.find((r) => r.tripletex_id === tid)?.felt, null, tid)}» i Tripletex. Ingen ny kunde laget.` : 'Lagt til og koblet til Tripletex.' }),
    el('div', { klasse: 'knapper' }, el('button', {
      type: 'button', klasse: 'knapp', tekst: 'Åpne kunden', onclick: () => { $('dialog').close(); kontekst.gaaTil({ type: 'kunde', id: kundeId }); },
    })));
}

async function ferdigMed(s, tid, kundeId, bareKoblet = false) {
  s.arbeider.delete(tid);
  if (kundeId) s.lagtTil.set(tid, kundeId);
  if (kundeId && bareKoblet) s.koblet.add(tid);
  try { await regnNye(s); } catch (e) { console.error(e); }
  if (nyeTilstand === s) tegnNye();
  kontekst.tegn();
}

/** «Legg til»: kunden lages her med fast id (samme som appene), så kobles den («ny»). Kom en annen først, fjernes vår igjen (myk). */
async function leggTil(n) {
  const s = nyeTilstand;
  const tid = n.rad.tripletex_id;
  if (!s || s.arbeider.has(tid)) return;
  s.arbeider.add(tid); s.feil = null; tegnNye();
  let kundeId = null;
  try {
    const f = {};
    for (const x of FELT) { const v = trim(n.rad.felt?.[x]); if (v) f[x] = v; }
    let { rad: k, laget } = await nyKundeMedId(n.fast, { ...f, navn: navnForNy(n.rad.felt, n.rad.nr, tid) });
    if (!k) throw new Error('Kunden ble ikke lagret. Prøv igjen.');
    if (k.slettet_tid) { k = await angreSlettKunde(k.id); laget = true; } // slettet her før: hentes tilbake (som «Angre»)
    const svar = await rpc('tripletex_kunde_valg', { p_bedrift: lager.bedrift.id, p_tripletex_id: tid, p_kunde_id: k.id, p_valg: 'ny', p_forrige: f });
    if (svar?.kunde_id && svar.kunde_id.toLowerCase() !== k.id.toLowerCase()) {
      // En annen (appen) koblet den først: kunden vi nettopp lagde, slettes igjen (myk sletting, kan angres i 30 dager).
      if (laget) await slettKunde(k.id).catch(() => {});
      throw new Error('Denne Tripletex-kunden er allerede koblet til en annen kunde.');
    }
    await hentTripletex().catch(() => {});
    kundeId = k.id;
    vis(`«${k.navn}» er lagt til og koblet til Tripletex.`, { ms: 4000 });
  } catch (e) {
    s.feil = `${navnForNy(n.rad.felt, n.rad.nr, tid)}: ${e instanceof ApiFeil ? kundeFeil(e) : e.message}`;
    await hentTripletex().catch(() => {});
  }
  await ferdigMed(s, tid, kundeId);
}

/** «Ja, samme kunde»: kobler kunden her til Tripletex-kunden. Det som er skrevet her, beholdes; tomme felt fylles. */
async function kobleSamme(n) {
  const s = nyeTilstand;
  const tid = n.rad.tripletex_id;
  const k = n.treff && lager.kunder.get(n.treff.id);
  if (!s || !k || s.arbeider.has(tid)) return;
  s.arbeider.add(tid); s.feil = null; tegnNye();
  let kundeId = null;
  try {
    const foer = appKunde(k);
    const rad = await koble(foer, n.rad, forrigeVedKobling(n.rad, foer));
    await brukStille(rad, foer).catch((e) => console.error(e));
    await hentTripletex().catch(() => {});
    kundeId = k.id;
    vis(`«${k.navn}» er koblet til Tripletex.`, { ms: 4000 });
  } catch (e) {
    s.feil = `${navnForNy(n.rad.felt, n.rad.nr, tid)}: ${e instanceof ApiFeil ? kundeFeil(e) : e.message}`;
  }
  await ferdigMed(s, tid, kundeId, true);
}
