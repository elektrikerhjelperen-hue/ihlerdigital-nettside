// Startpakke-demoen (jobb 1374): demolinja øverst for et firma som er en demo (serveren sier det: <rpc>demo gir null for alle
// andre firma). Bryter mellom utgavene, «Vis som» (rollebytte), «Slik blir det hos dere» og «Nullstill demo».
// «Slik blir det hos dere» lever bare i minnet: navnet, fargen og logoen (blob:-adresse) forsvinner når den lukkes, ved utlogging
// og ved firmabytte. Ingenting lagres i nettleseren eller på serveren.
import { S } from './data.js';
import { rpc, demoStatus } from './api.js';
import { FIRMA } from './firma.js';
import { $, el, vis, bekreft, gjor } from './ui.js';
import { forhandsTema, sjekkLogo, kontrastTekst, rentNavn } from './demologikk.js';

const D = { demo: null, forhand: null, ventendeUrl: null };
let oppfriskAlt = async () => {};
let tegnTema = () => {};

/** app.js: oppfrisk = hent oppsettet på nytt og tegn alt (etter bytte av utgave/rolle/nullstilling); tema = tegn toppen/temaet på nytt. */
export function kobl({ oppfrisk, tema }) { oppfriskAlt = oppfrisk; tegnTema = tema; }

/**
 * Henter demoen for valgt firma. Serveren svarer null for alle som ikke er en demo, og ingenting vises. Feiler kallet (uten nett,
 * eller en eldre base uten funksjonen), står det som var (null ved start) – en kort nettfeil skal ikke ta bort demolinja i et møte.
 * Gir true når noe er endret (utgave, rolle, grunnlaget), så app.js kan tegne på nytt.
 */
export async function hent() {
  const for_ = D.demo;
  const firma = S.firma?.firma_id ?? null;
  let ny;
  try { ny = firma ? await demoStatus(firma) : null; } catch (e) {
    if (e?.kode === 'PGRST202' || e?.code === 'PGRST202') { D.demo = null; return false; } // ingen demo-funksjon i basen
    return false;
  }
  if (firma !== (S.firma?.firma_id ?? null)) return false; // byttet firma mens vi ventet
  D.demo = ny;
  if (!D.demo) avsluttForhand({ tegn: false });
  else if (for_ && D.forhand && JSON.stringify(for_.forhand) !== JSON.stringify(D.demo.forhand)) byggForhand(D.forhand.valg);
  return JSON.stringify(for_) !== JSON.stringify(D.demo);
}
export const erDemo = () => !!D.demo;
/** Temaet som skal vises: forhåndsvisningen når den er på, ellers firmaets. */
export const tema = (serverTema) => D.forhand?.tema ?? serverTema;
/** Firmanavnet som vises: forhåndsvisningens, så utgavens, ellers firmaets. */
export const firmanavn = (navn) => D.forhand?.navn ?? D.demo?.firmanavn ?? navn;
/** FIRMA med utgavens tilbudsmal (merknad og gyldighet) – nye tilbud i demoen. */
export const tilbudFirma = () => (D.demo?.tilbud ? { ...FIRMA, tilbudTekst: D.demo.tilbud.tekst ?? '', tilbudDager: D.demo.tilbud.gyldig_dager } : FIRMA);

/** Utlogging/firmabytte: alt om demoen glemmes. */
export function glem() {
  avsluttForhand({ tegn: false });
  D.demo = null;
  $('demolinje')?.remove();
  $('dialog-forhand')?.close();
}

// ---------------------------------------------------------------- demolinja
function bryter(valg, valgt, navn, vedValg) {
  return el('div', { klasse: 'bryter demo-bryter', role: 'group', 'aria-label': navn },
    ...valg.map((v) => el('button', {
      type: 'button', 'data-valg': v.nokkel, 'aria-pressed': String(v.nokkel === valgt), klasse: v.nokkel === valgt ? 'aktiv' : null,
      tekst: v.navn, onclick: () => (v.nokkel === valgt ? undefined : gjor(() => vedValg(v.nokkel))),
    })));
}

/** Tegner (eller fjerner) demolinja over innholdet. */
export function tegn() {
  $('demolinje')?.remove();
  if (!D.demo) return;
  const d = D.demo;
  const linje = el('div', { id: 'demolinje', klasse: 'demolinje', role: 'region', 'aria-label': 'Demo av startpakken' },
    // Én utgave (Ihler Digital demo): ingenting å bytte mellom, og ingen rad. «Demo» står i toppen (byttfirma.js).
    (d.utgaver ?? []).length > 1 ? el('div', { klasse: 'demo-rad' }, bryter(d.utgaver, D.forhand ? null : d.utgave, 'Utgave', byttUtgave)) : null,
    el('div', { klasse: 'demo-rad' },
      (d.roller ?? []).length > 1 ? el('span', { klasse: 'demo-etikett', tekst: 'Vis som' }) : null,
      (d.roller ?? []).length > 1 ? bryter(d.roller, d.rolle, 'Vis som', byttRolle) : null,
      el('button', { type: 'button', id: 'demo-forhand', klasse: 'knapp lys', tekst: 'Slik blir det hos dere', onclick: () => apneForhand() }),
      el('button', { type: 'button', id: 'demo-nullstill', klasse: 'lenke demo-nullstill', tekst: 'Nullstill demo', onclick: () => nullstill() })));
  if (D.forhand) {
    linje.append(el('div', { id: 'forhand-linje', klasse: 'forhand-linje', role: 'status' },
      el('span', { tekst: `Forhåndsvisning: ${D.forhand.navn ?? 'deres farge og logo'}` }),
      el('small', { tekst: `Deres navn, farge og logo i ${d.utgaver?.find((u) => u.nokkel === d.forhand_utgave)?.navn ?? 'startpakken'}${d.levert_av ? ` · ${d.levert_av}` : ''}` }),
      el('button', { type: 'button', id: 'forhand-lukk', klasse: 'knapp lys', tekst: 'Lukk forhåndsvisning', onclick: () => avsluttForhand() })));
  }
  (document.getElementById('okt-varsel') ?? $('hoved')).before(linje);
}

async function byttUtgave(nokkel) {
  const t0 = performance.now();
  const firma = S.firma.firma_id;
  const svar = await rpc('demo_utgave', { p_firma: firma, p_utgave: nokkel });
  if (S.firma?.firma_id !== firma) return;
  D.demo = svar;
  await oppfriskAlt();
  const ms = Math.round(performance.now() - t0);
  document.documentElement.dataset.demoByttMs = String(ms); // testene leser tiden (K3)
  vis(`Viser ${D.demo.utgaver.find((u) => u.nokkel === nokkel)?.navn ?? nokkel}.`);
}

async function byttRolle(nokkel) {
  const firma = S.firma.firma_id;
  const svar = await rpc('demo_rolle', { p_firma: firma, p_rolle: nokkel });
  if (S.firma?.firma_id !== firma) return;
  D.demo = svar;
  await oppfriskAlt();
  vis(`Du ser nå appen som ${D.demo.roller.find((r) => r.nokkel === nokkel)?.navn ?? nokkel}.`);
}

async function nullstill() {
  if (!await bekreft('Nullstill demo?', 'Kunder, avtaler, tilbud og skjema blir slik de var da demoen ble laget. Det som er lagt inn siden, blir borte – bare i dette demofirmaet.', 'Nullstill', 'Avbryt', { fare: true })) return;
  await gjor(async () => {
    const r = await rpc('demo_nullstill', { p_firma: S.firma.firma_id });
    await oppfriskAlt();
    vis(`Demoen er nullstilt: ${r.kunder} kunder, ${r.avtaler} avtaler og ${r.tilbud} tilbud.`);
  });
}

// ---------------------------------------------------------------- «Slik blir det hos dere»
const FORSLAG = ['#C8102E', '#0B6E4F', '#1D4ED8', '#B45309', '#6D28D9', '#111827', '#FACC15'];

function byggForhand(valg) {
  const { tema: t } = forhandsTema(D.demo?.forhand ?? S.firma?.tema ?? {}, valg);
  D.forhand = { tema: t, navn: rentNavn(valg.navn), url: valg.logo ?? null, valg };
}

function avsluttForhand({ tegn: tegnNa = true } = {}) {
  const url = D.forhand?.url;
  const var_ = !!D.forhand;
  D.forhand = null;
  if (url) URL.revokeObjectURL(url);
  if (D.ventendeUrl) { URL.revokeObjectURL(D.ventendeUrl); D.ventendeUrl = null; }
  delete document.documentElement.dataset.forhand;
  if (var_ && tegnNa) { tegnTema(); tegn(); }
}

function apneForhand() {
  let d = $('dialog-forhand');
  if (!d) { d = el('dialog', { id: 'dialog-forhand', klasse: 'dialog', 'aria-labelledby': 'fh-tittel' }); document.body.append(d); }
  const v = D.forhand?.valg ?? {};
  let logo = v.logo ?? null; // blob:-adressen som brukes nå (ny fil gir ny adresse)
  const navn = el('input', { id: 'fh-navn', maxlength: 40, autocomplete: 'off', enterkeyhint: 'done', placeholder: 'F.eks. Bakken Rør AS', verdi: v.navn ?? '' });
  const farge = el('input', { id: 'fh-farge', type: 'color', verdi: (v.farge ?? D.demo?.forhand?.hoved ?? '#1D4ED8').toLowerCase(), 'aria-label': 'Merkefarge' });
  const kontrast = el('p', { id: 'fh-kontrast', klasse: 'muted', 'aria-live': 'polite' });
  const prove = el('span', { id: 'fh-prove', klasse: 'fh-prove' });
  const fil = el('input', { id: 'fh-logo', type: 'file', accept: 'image/png,image/jpeg,image/svg+xml,image/webp' });
  const filFeil = el('p', { id: 'fh-logo-feil', klasse: 'feiltekst', role: 'alert', hidden: true });
  const filInfo = el('p', { id: 'fh-logo-info', klasse: 'muted', tekst: logo ? 'Logoen dere valgte, brukes.' : 'Uten logo vises forbokstaven og navnet.' });
  const oppdater = () => {
    const { tema: t, tekst } = forhandsTema(D.demo?.forhand ?? S.firma?.tema ?? {}, { navn: navn.value, farge: farge.value });
    prove.textContent = rentNavn(navn.value) ?? 'Knapp';
    prove.style.setProperty('background', t.hoved);
    prove.style.setProperty('color', t.hoved_tekst);
    kontrast.textContent = `Tekst på fargen: ${tekst.farge === '#FFFFFF' ? 'hvit' : 'svart'} (kontrast ${kontrastTekst(tekst.kontrast)})${tekst.byttet ? ' – valgt automatisk så teksten kan leses' : ''}.`;
  };
  navn.addEventListener('input', oppdater);
  farge.addEventListener('input', oppdater);
  fil.addEventListener('change', () => {
    const f = fil.files?.[0];
    filFeil.hidden = true;
    if (!f) return;
    const feil = sjekkLogo(f);
    if (feil) { filFeil.textContent = feil; filFeil.hidden = false; fil.value = ''; return; }
    if (D.ventendeUrl) URL.revokeObjectURL(D.ventendeUrl);
    D.ventendeUrl = URL.createObjectURL(f);
    logo = D.ventendeUrl;
    filInfo.textContent = `Valgt: ${f.name}`;
  });
  const forslag = el('div', { klasse: 'fh-forslag', role: 'group', 'aria-label': 'Forslag til farger' },
    ...FORSLAG.map((x) => el('button', { type: 'button', klasse: 'fh-farge', 'aria-label': `Farge ${x}`, stil: { '--c': x }, onclick: () => { farge.value = x.toLowerCase(); oppdater(); } })));
  const lukk = () => { if (D.ventendeUrl && D.ventendeUrl !== D.forhand?.url) { URL.revokeObjectURL(D.ventendeUrl); } D.ventendeUrl = null; d.close(); };
  const skjema = el('form', {
    klasse: 'innhold', id: 'fh-skjema',
    onsubmit: (ev) => {
      ev.preventDefault();
      const gammel = D.forhand?.url;
      byggForhand({ navn: navn.value, farge: farge.value, logo });
      if (gammel && gammel !== logo) URL.revokeObjectURL(gammel);
      D.ventendeUrl = null;
      document.documentElement.dataset.forhand = '1';
      d.close();
      tegnTema();
      tegn();
    },
  },
  el('h2', { id: 'fh-tittel', tekst: 'Slik blir det hos dere' }),
  el('p', { klasse: 'muted', tekst: 'Skriv firmanavnet, velg farge og logo. Ingenting lagres – det vises bare her til dere lukker forhåndsvisningen.' }),
  el('label', { for: 'fh-navn', tekst: 'Firmanavn' }), navn,
  el('label', { for: 'fh-farge', tekst: 'Merkefarge' }), el('div', { klasse: 'fh-fargerad' }, farge, forslag), prove, kontrast,
  el('label', { for: 'fh-logo', tekst: 'Logo (PNG, JPG, SVG eller WebP, høyst 5 MB)' }), fil, filFeil, filInfo,
  el('div', { klasse: 'knapper fh-knapper' },
    el('button', { type: 'button', klasse: 'knapp lys', tekst: 'Avbryt', onclick: lukk }),
    el('button', { type: 'submit', id: 'fh-bruk', klasse: 'knapp gul hoved', tekst: 'Vis appen i deres drakt' })));
  d.replaceChildren(skjema);
  d.oncancel = (ev) => { ev.preventDefault(); lukk(); }; // én handler (dialogen gjenbrukes)
  oppdater();
  d.showModal();
  navn.focus();
}

