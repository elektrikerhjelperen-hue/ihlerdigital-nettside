// Totrinnsinnlogging på kontorsiden (jobb 1732, TOTP via Supabase Auth MFA, migrering 068 på serveren).
// Av som standard (SERVER.totrinn i config.js): da kalles ingenting her, og siden er lik som før.
// På:
//  • Kortet «Totrinnsinnlogging» under Montører (bare installatør/eier, totrinn_status.gjelder_meg): sett opp (QR-kode og
//    hemmelig kode fra Supabase, bekreft med 6 sifre) og bryteren «Krev totrinn for installatører» (bare når egen faktor er
//    bekreftet; serveren krever aal2 for å endre den, så ingen låser seg ute).
//  • Ved innlogging: har brukeren en bekreftet faktor, spørres det om koden før bedriften åpnes (ny økt med aal2).
// Ingenting lagres i nettleseren: QR-koden og den hemmelige koden står bare i minnet til oppsettet er ferdig eller avbrutt.
// All tekst settes med textContent (el()).
import { SERVER } from './config.js';
import { rpc, hentBruker, meldPaaTotp, fjernFaktor, bekreftTotp, tilgangstoken } from './api.js';
import { lager } from './data.js';
import { $, el, vis, bekreft, feiltekst } from './ui.js';
import * as R from './totrinnregler.js';

export const totrinnPaa = () => SERVER.totrinn === true;

let kontekst = { tegn: () => {}, loggUt: () => {}, videre: async () => {} };
export function settOppTotrinn(k) { kontekst = { ...kontekst, ...k }; }

const tt = {
  finnes: null, // false = serveren mangler migrering 068 (da vises ingenting)
  status: null, // svaret fra totrinn_status
  bruker: null, // GET /auth/v1/user (faktorene)
  brukerFeil: false, // faktorene kunne ikke hentes (da vises ikke «Sett opp» til noen som kanskje har satt det opp)
  oppsett: null, // { faktorId, qr, hemmelig } mens QR-koden vises
  kode: '',
  feil: '',
  sender: false,
  bytter: false,
};
let generasjon = 0;

export function tomTotrinn() {
  const id = tt.oppsett?.faktorId;
  Object.assign(tt, { finnes: null, status: null, bruker: null, brukerFeil: false, oppsett: null, kode: '', feil: '', sender: false, bytter: false });
  generasjon++;
  return id;
}

/** Status for bedriften og (for installatør/eier) faktorene. Hver gang bedriften eller Montører åpnes. */
export async function hentTotrinn() {
  if (!totrinnPaa() || !lager.bedrift || tt.finnes === false) return;
  const gen = generasjon;
  let status;
  try {
    status = await rpc('totrinn_status', { p_bedrift: lager.bedrift.id });
  } catch (e) {
    if (e.kode === 'PGRST202') { if (gen === generasjon) { tt.finnes = false; tt.status = null; } return; } // migrering 068 mangler
    throw e;
  }
  let bruker = null;
  let brukerFeil = false;
  if (status?.gjelder_meg) { try { bruker = await hentBruker(); } catch { brukerFeil = true; } }
  if (gen !== generasjon) return;
  tt.finnes = true; tt.status = status;
  if (bruker) tt.bruker = bruker;
  tt.brukerFeil = brukerFeil && !tt.bruker;
}

// ---------------------------------------------------------------- kortet under Montører

async function startOppsett() {
  if (tt.sender) return;
  tt.sender = true; tt.feil = ''; kontekst.tegn();
  const gen = generasjon;
  try {
    // Et oppsett som ble avbrutt tidligere (ikke bekreftet) fjernes først, ellers nekter Supabase samme navn.
    const bruker = await hentBruker();
    for (const f of R.ubekreftede(bruker)) await fjernFaktor(f.id).catch(() => {});
    const svar = await meldPaaTotp();
    if (gen !== generasjon) return;
    tt.oppsett = { faktorId: svar.id, qr: R.qrAdresse(svar?.totp?.qr_code), hemmelig: svar?.totp?.secret ?? '' };
    tt.kode = '';
  } catch (e) { vis(feiltekst(e), { feil: true }); } finally { tt.sender = false; kontekst.tegn(); }
  setTimeout(() => $('totrinn-oppsett-kode')?.focus(), 0);
}

async function bekreftOppsett() {
  const kode = R.rensKode(tt.kode);
  if (!R.gyldigKode(kode)) { tt.feil = 'Skriv inn de 6 sifrene som appen viser.'; kontekst.tegn(); return; }
  if (tt.sender || !tt.oppsett) return;
  tt.sender = true; tt.feil = ''; kontekst.tegn();
  try {
    await bekreftTotp(tt.oppsett.faktorId, kode);
    tt.oppsett = null; tt.kode = '';
    await hentTotrinn().catch(() => {});
    vis(R.TEKST.klar, { ms: 8000 });
  } catch (e) { tt.feil = R.kodeFeilTekst(e); tt.kode = ''; } finally { tt.sender = false; kontekst.tegn(); }
}

function avbrytOppsett() {
  const id = tt.oppsett?.faktorId;
  tt.oppsett = null; tt.kode = ''; tt.feil = '';
  kontekst.tegn();
  if (id) fjernFaktor(id).catch(() => {}); // ikke bekreftet: kan alltid fjernes
}

async function settKrav(paa) {
  if (tt.bytter) return;
  const ja = await bekreft(paa ? R.TEKST.slaaPaaTittel : R.TEKST.slaaAvTittel, paa ? R.TEKST.slaaPaa : R.TEKST.slaaAv, paa ? 'Krev totrinn' : 'Slå av');
  if (!ja) { kontekst.tegn(); return; }
  tt.bytter = true; kontekst.tegn();
  try {
    await rpc('sett_krev_totrinn', { p_bedrift: lager.bedrift.id, p_paa: paa });
    await hentTotrinn().catch(() => {});
    vis(paa ? 'Totrinn er nå påkrevd for installatører i bedriften.' : 'Totrinn er ikke lenger påkrevd.', { ms: 6000 });
  } catch (e) { vis(feiltekst(e), { feil: true }); } finally { tt.bytter = false; kontekst.tegn(); }
}

function oppsettDeler() {
  const o = tt.oppsett;
  const felt = el('input', {
    id: 'totrinn-oppsett-kode', 'data-test': 'totrinn-oppsett-kode', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 7,
    value: tt.kode, 'aria-describedby': 'totrinn-oppsett-hjelp', disabled: tt.sender,
    oninput: (e) => { tt.kode = e.target.value; },
  });
  return [
    el('p', { tekst: R.TEKST.skann }),
    o.qr ? el('img', { klasse: 'totrinn-qr', src: o.qr, alt: 'QR-kode for autentiseringsappen', width: 180, height: 180, 'data-test': 'totrinn-qr' })
      : el('p', { klasse: 'liten', tekst: 'QR-koden kunne ikke vises. Bruk koden under.' }),
    el('p', { klasse: 'liten', tekst: R.TEKST.skrivAv }),
    el('p', { klasse: 'totrinn-hemmelig', 'data-test': 'totrinn-hemmelig', tekst: R.iGrupper(o.hemmelig) }),
    el('form', { klasse: 'totrinn-skjema', onsubmit: (e) => { e.preventDefault(); bekreftOppsett(); } },
      el('label', { for: 'totrinn-oppsett-kode', tekst: 'Kode fra appen' }),
      el('p', { id: 'totrinn-oppsett-hjelp', klasse: 'liten', tekst: R.TEKST.bekreft }),
      felt,
      tt.feil ? el('p', { klasse: 'feil-tekst', role: 'alert', 'data-test': 'totrinn-feil', tekst: tt.feil }) : null,
      el('div', { klasse: 'knapper' },
        el('button', { type: 'submit', klasse: 'hoved', 'data-test': 'totrinn-bekreft', disabled: tt.sender, tekst: tt.sender ? 'Sjekker …' : 'Bekreft' }),
        el('button', { type: 'button', klasse: 'knapp', tekst: 'Avbryt', onclick: avbrytOppsett }))),
  ];
}

export function totrinnKort() {
  if (!totrinnPaa() || tt.finnes !== true || !tt.status?.gjelder_meg) return null;
  const harFaktor = R.bekreftede(tt.bruker).length > 0;
  const krav = tt.status.krev_totrinn === true;
  const deler = [el('h2', { tekst: 'Totrinnsinnlogging' })];
  if (tt.oppsett) {
    deler.push(...oppsettDeler());
  } else if (tt.brukerFeil) {
    deler.push(el('p', { tekst: 'Fikk ikke hentet om du har satt opp totrinnsinnlogging.' }),
      el('div', { klasse: 'knapper' }, el('button', { type: 'button', klasse: 'knapp', 'data-test': 'totrinn-prov-igjen', tekst: 'Prøv igjen',
        onclick: () => hentTotrinn().then(kontekst.tegn).catch(() => kontekst.tegn()) })));
  } else if (!harFaktor) {
    deler.push(el('p', { tekst: R.TEKST.forklaring }));
    if (krav) deler.push(el('p', { klasse: 'totrinn-krav', 'data-test': 'totrinn-krav-uten', tekst: 'Bedriften krever totrinn for installatører. Sett det opp for å kunne invitere, endre tilganger og se adgangskoder.' }));
    deler.push(el('div', { klasse: 'knapper' },
      el('button', { type: 'button', klasse: 'hoved', 'data-test': 'totrinn-sett-opp', disabled: tt.sender, tekst: tt.sender ? 'Henter …' : 'Sett opp totrinnsinnlogging', onclick: startOppsett })));
  } else {
    const mangler = Array.isArray(tt.status.mangler_faktor) ? tt.status.mangler_faktor : [];
    // Kravet kan ikke slås på før alle installatører og eieren har satt opp totrinn (serveren sjekker det samme).
    const kanEndre = tt.status.kan_endre === true && (krav || !mangler.length);
    deler.push(el('p', { 'data-test': 'totrinn-satt-opp', tekst: 'Satt opp for deg. Du logger inn med koden fra e-posten og koden fra appen.' }));
    const bryter = el('input', {
      type: 'checkbox', id: 'totrinn-bryter', role: 'switch', 'data-test': 'totrinn-bryter', checked: krav, disabled: !kanEndre || tt.bytter,
      onchange: (e) => { e.target.blur(); settKrav(e.target.checked); },
    });
    deler.push(el('label', { klasse: 'ml-bryter', for: 'totrinn-bryter' }, bryter, el('span', { tekst: 'Krev totrinn for installatører' })),
      el('p', { klasse: 'liten', tekst: krav ? R.TEKST.paa : R.TEKST.av }));
    if (tt.status.kan_endre !== true) deler.push(el('p', { klasse: 'liten', tekst: R.TEKST.maaLoggeInn }));
    else if (!krav && mangler.length) deler.push(el('p', { klasse: 'liten', 'data-test': 'totrinn-mangler', tekst: R.manglerTekst(mangler) }));
  }
  return el('section', { klasse: 'kort ml-bedrift totrinn-kort', 'data-test': 'totrinn-kort' }, ...deler);
}

// ---------------------------------------------------------------- kodespørsmålet ved innlogging

/** Etter e-postkoden (og ved omlasting med en økt): faktoren som må bekreftes, eller null når ingen kode trengs. */
export async function faktorSomMaaBekreftes() {
  if (!totrinnPaa()) return null;
  let bruker;
  try { bruker = await hentBruker(); } catch (e) {
    if (e.status === 401) throw e;
    return null; // nett/5xx: siden går videre; serveren stopper uansett det som krever totrinn
  }
  return R.maaSporeOmKode(bruker, tilgangstoken()) ? R.bekreftede(bruker)[0] : null;
}

function kodeSkjema() {
  let s = $('skjema-totrinn');
  if (s) return s;
  // Lages først når det trengs, så innloggingssiden er uendret når totrinn er av.
  s = el('form', { id: 'skjema-totrinn', hidden: true, 'data-test': 'skjema-totrinn' },
    el('label', { for: 'totrinn-kode', tekst: 'Kode fra autentiseringsappen' }),
    el('p', { klasse: 'liten', tekst: 'Åpne appen på telefonen og skriv inn koden på 6 sifre for Elektrikerhjelpen.' }),
    el('input', { id: 'totrinn-kode', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 7, required: true }),
    el('button', { type: 'submit', klasse: 'hoved', tekst: 'Bekreft' }),
    el('p', { klasse: 'liten', tekst: R.TEKST.mistet }),
    el('button', { type: 'button', id: 'totrinn-avbryt', klasse: 'lenke', tekst: 'Avbryt og logg ut', onclick: () => kontekst.loggUt() }));
  $('inn-feil').before(s);
  s.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const feil = (t) => { $('inn-feil').textContent = t; $('inn-feil').hidden = !t; };
    feil('');
    const kode = R.rensKode($('totrinn-kode').value);
    if (!R.gyldigKode(kode)) { feil('Skriv inn de 6 sifrene som appen viser.'); $('totrinn-kode').focus(); return; }
    const knapp = s.querySelector('button[type=submit]');
    knapp.disabled = true;
    try {
      await bekreftTotp(s.dataset.faktor, kode);
    } catch (e) {
      $('totrinn-kode').value = '';
      feil(R.kodeFeilTekst(e));
      $('totrinn-kode').focus();
      knapp.disabled = false;
      return;
    }
    $('totrinn-kode').value = '';
    s.hidden = true;
    // Koden var riktig: feil herfra gjelder å åpne bedriften (nett o.l.), ikke koden.
    try { await kontekst.videre(); } catch (e) { feil(feiltekst(e)); } finally { knapp.disabled = false; }
  });
  return s;
}

/** Viser kodespørsmålet i innloggingsboksen (e-post- og e-postkode-skjemaet skjules). */
export function visKodeSporsmal(faktor) {
  const s = kodeSkjema();
  s.dataset.faktor = faktor.id;
  $('hoved').hidden = true; $('velg').hidden = true; $('innlogging').hidden = false;
  $('skjema-epost').hidden = true; $('skjema-kode').hidden = true; s.hidden = false;
  $('inn-feil').textContent = ''; $('inn-feil').hidden = true;
  $('totrinn-kode').value = '';
  $('totrinn-kode').focus();
}

/** Skjuler kodespørsmålet (når innloggingen vises på nytt). */
export function skjulKodeSporsmal() {
  const s = $('skjema-totrinn');
  if (s) { s.hidden = true; delete s.dataset.faktor; }
}
