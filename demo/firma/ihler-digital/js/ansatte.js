// Ansatte (rollen har Ansatte = endre): inviter, rolle, farge, tilgang (valgfrie deler) og innsyn i kollegers kalender, fjern.
// Rollene og hvilke deler som er valgfrie per ansatt, står i firmaoppsettet (serveren). Alt håndheves på serveren.
import { $, el, vis as melding, feiltekst, bekreft } from './ui.js';
import { gyldigEpost } from './tid.js';
import { erNettfeil } from './notatlogikk.js';
import { S, hentMedlemmer, inviter, endreMedlem, fjernMedlem, loggUtAlleEnheter, visningsnavn, hentOppsett, roller, rolle as finnRolle, rolleNavn, erLeder, hentSupportLogg } from './data.js';
import { erSupport, hendelseTekst, tidTekst } from './supportlogikk.js';

/** Navnene på delene (modulene) i kjernen. */
export const DELNAVN = { kalender: 'Kalender', kunder: 'Kunder', tilbud: 'Tilbud', sjekkliste: 'Sjekklister', bilder: 'Bilder', avvik: 'Avvik', oversikt: 'Oversikt', ansatte: 'Ansatte' };
const delPa = (d) => S.firma?.oppsett?.moduler?.[d] !== false;
/** Delene som kan slås av/på per ansatt (valgfrie i minst én synlig rolle, og på i firmaet). */
const valgbareDeler = () => [...new Set(roller().filter((r) => !r.skjult).flatMap((r) => r.valgfrie ?? []))].filter(delPa);
/** Har en ansatt med rollen r og valgt tilgang `tilgang` delen d? */
function harDel(r, d, tilgang) {
  if (!r) return false;
  if (r.leder) return true;
  const n = r.rettigheter?.[d] ?? 'av';
  if (n === 'av') return false;
  return (r.valgfrie ?? []).includes(d) ? tilgang.includes(d) : true;
}
/** Kan delen velges for rollen (ellers står bryteren fast)? */
const kanVelges = (r, d) => !!r && !r.leder && (r.valgfrie ?? []).includes(d) && (r.rettigheter?.[d] ?? 'av') !== 'av';
const serAlleAlltid = (r) => !!r && (r.leder || r.innsyn === 'alle');
/** Standard tilgang når rollen velges. kalender = ser alle kalendere. */
function standardFor(nokkel) {
  const st = finnRolle(nokkel)?.standard ?? {};
  return { kalender: !!st.ser_alle, tilgang: [...(st.tilgang ?? [])] };
}
/** Rollen nye ansatte får: den siste synlige rollen som ikke er leder. */
const standardRolle = () => roller().filter((r) => !r.skjult && !r.leder).at(-1)?.nokkel ?? roller().find((r) => !r.skjult)?.nokkel;
const rolleValg = (valgt) => roller().filter((r) => !r.skjult || r.nokkel === valgt)
  .map((r) => el('option', { value: r.nokkel, tekst: r.navn, selected: r.nokkel === valgt }));
const FARGER = ['#2f5fd0', '#1f8a4c', '#d9601a', '#8a3fc2', '#0f8aa3', '#c2367a', '#a87b00', '#c93636', '#4a4fc9', '#5b8a12'];

let rot = null;
export function nullstill() { rot = null; }

export async function vis(r) {
  rot = r;
  await hentMedlemmer();
  tegn();
}

export async function oppfrisk() {
  if (!rot) return;
  const for_ = JSON.stringify(S.medlemmer);
  try { await hentMedlemmer(); } catch { return; }
  if (JSON.stringify(S.medlemmer) !== for_) tegn();
}

const navnAv = (id) => visningsnavn(S.medlemmer.find((m) => m.id === id));

/** «Alle» / «Seg selv» / «Seg selv + Jonas, Emilie» */
export function innsynTekst(m) {
  if (serAlleAlltid(finnRolle(m.rolle)) || m.kalender) return 'Alle';
  const andre = (m.ser ?? []).filter((id) => S.medlemmer.some((x) => x.id === id && x.status !== 'fjernet')).map(navnAv);
  return andre.length ? `Seg selv + ${andre.join(', ')}` : 'Seg selv';
}

function tegn() {
  const ansatte = S.medlemmer.filter((m) => !erSupport(m));
  const aktive = ansatte.filter((m) => m.status !== 'fjernet');
  const fjernet = ansatte.filter((m) => m.status === 'fjernet');
  const support = S.medlemmer.filter((m) => erSupport(m) && m.status !== 'fjernet');
  rot.replaceChildren(
    el('div', { klasse: 'sidehode' },
      el('h1', { tekst: 'Ansatte' }),
      el('button', { type: 'button', klasse: 'knapp gul', id: 'inviter', tekst: '+ Inviter', onclick: () => inviterDialog() })),
    el('div', { klasse: 'liste', id: 'ansattliste' }, ...aktive.map(rad)),
    fjernet.length ? el('h2', { klasse: 'muted', tekst: 'Fjernet', stil: { margin: '22px 0 0' } }) : '',
    fjernet.length ? el('div', { klasse: 'liste' }, ...fjernet.map(rad)) : '',
    support.length || (erLeder() && S.medlemmer.some(erSupport)) ? supportBolk(support) : '');
}

/** Leverandørens support (jobb 1845): ikke en ansatt. Lederne ser loggen og kan fjerne tilgangen. */
function supportBolk(liste) {
  return el('section', { klasse: 'support-bolk', id: 'support-bolk' },
    el('h2', { tekst: 'Support fra leverandøren' }),
    el('p', { klasse: 'muted', tekst: liste.length
      ? 'Leverandøren av appen kan logge inn og se og rette alt i firmaet når noe må feilsøkes. De kan ikke endre eller fjerne ledere. Hver gang de åpner firmaet, og alt de endrer, føres i loggen.'
      : 'Leverandøren har ikke lenger tilgang til firmaet. Loggen over det de gjorde, står fortsatt her.' }),
    liste.length ? el('div', { klasse: 'liste' }, ...liste.map(supportRad)) : '',
    erLeder() ? el('button', { type: 'button', klasse: 'knapp lys', id: 'vis-supportlogg', tekst: 'Vis loggen', onclick: () => supportLogg() }) : '');
}

function supportRad(m) {
  return el('div', { klasse: 'ansatt support', 'data-epost': m.epost },
    el('div', { klasse: 'hvem' },
      el('b', {}, visningsnavn(m), m.status === 'invitert' ? el('span', { klasse: 'status invitert', tekst: 'Ikke logget inn ennå' }) : ''),
      el('span', { klasse: 'muted liten epostlinje', title: m.epost, tekst: m.epost })),
    erLeder() ? el('button', {
      type: 'button', klasse: 'knapp lys', tekst: 'Fjern tilgangen', 'data-fjern-support': m.epost,
      onclick: async () => {
        if (!await bekreft(`Fjerne tilgangen for ${visningsnavn(m)}?`, 'Leverandøren mister tilgangen til firmaet med en gang og får den ikke tilbake av seg selv. Loggen blir stående.', 'Fjern tilgangen', 'Avbryt', { fare: true })) return;
        try { await fjernMedlem(m.id); melding('Supporttilgangen er fjernet.'); } catch (e) { melding(feiltekst(e), { feil: true }); return; }
        await hentMedlemmer().catch(() => {}); tegn();
      },
    }) : '');
}

/** Loggen i en dialog: nyeste først, med tid, hvem og hva. */
async function supportLogg() {
  const d = $('dialog-skjema');
  const innhold = el('div', { klasse: 'innhold' }, el('h2', { tekst: 'Logg over support fra leverandøren' }), el('p', { klasse: 'muted', tekst: 'Henter …' }));
  d.replaceChildren(el('form', { method: 'dialog' }, innhold,
    el('div', { klasse: 'knapper' }, el('button', { type: 'submit', klasse: 'knapp lys', tekst: 'Lukk' }))));
  d.showModal();
  let rader;
  try { rader = await hentSupportLogg(); } catch (e) { innhold.replaceChildren(innhold.firstChild, el('p', { klasse: 'feiltekst', tekst: feiltekst(e) })); return; }
  innhold.replaceChildren(innhold.firstChild, rader.length
    ? el('ul', { klasse: 'support-logg', id: 'support-logg' }, ...rader.map((r) => el('li', {},
      el('span', { klasse: 'muted', tekst: tidTekst(r.tid) }), el('span', { tekst: `${r.navn}: ${hendelseTekst(r)}` }))))
    : el('p', { tekst: 'Ingenting ført ennå.' }));
}

function rad(m) {
  const fjernet = m.status === 'fjernet';
  const r = finnRolle(m.rolle);
  const merker = [rolleNavn(m.rolle), `Ser: ${innsynTekst(m)}`];
  for (const d of valgbareDeler()) if (harDel(r, d, m.tilgang ?? [])) merker.push(DELNAVN[d] ?? d);
  return el('div', { klasse: `ansatt${fjernet ? ' fjernet' : ''}`, 'data-epost': m.epost, stil: { '--c': m.farge } },
    el('i', { klasse: 'fargeflate' }),
    el('div', { klasse: 'hvem' },
      el('b', {}, visningsnavn(m),
        m.eier ? el('span', { klasse: 'status eier', tekst: 'Eier' }) : '',
        m.status === 'invitert' ? el('span', { klasse: 'status invitert', tekst: 'Invitert' }) : ''),
      el('span', { klasse: 'tilgang', 'data-tilgang': '' }, ...merker.map((t) => el('span', { tekst: t }))),
      el('span', { klasse: 'muted liten epostlinje', title: m.epost, tekst: m.epost })),
    fjernet
      ? el('button', { type: 'button', klasse: 'knapp lys inviter-igjen', tekst: 'Inviter igjen', onclick: () => inviterDialog(m) })
      : el('button', { type: 'button', klasse: 'knapp lys', tekst: 'Endre', 'data-endre': m.epost, onclick: () => endreDialog(m) }));
}

function bryter(id, tekst, verdi, { disabled = false, onchange } = {}) {
  const inp = el('input', { type: 'checkbox', role: 'switch', id, checked: verdi, disabled, onchange });
  return el('label', { klasse: 'bryterboks', for: id }, inp, tekst);
}

/** Endre én ansatt: navn, rolle, farge, tilgang og innsyn. Lagrer bare det som er endret. */
function endreDialog(m) {
  const d = $('dialog-skjema');
  const feil = el('p', { klasse: 'feiltekst', role: 'alert', hidden: true });
  const v = { navn: m.navn, rolle: m.rolle, farge: m.farge, kalender: m.kalender, tilgang: [...(m.tilgang ?? [])], ser: [...(m.ser ?? [])] };
  const navn = el('input', { id: 'e-navn', maxlength: 80, autocomplete: 'off', verdi: m.navn });
  const lasEgen = m.meg && !erLeder(); // bare en leder kan endre sin egen rolle, tilgang og innsyn (serveren sjekker det samme)
  const rolle = el('select', { id: 'e-rolle', disabled: m.eier || lasEgen }, ...rolleValg(m.rolle));
  const fargeBoks = el('div', { klasse: 'fargevalg', role: 'group', 'aria-label': 'Farge' });
  const tilgangBoks = el('div', { klasse: 'tilgangvalg' });
  const innsynBoks = el('div', { klasse: 'tilgangvalg', id: 'e-innsyn' });

  const tegnFarger = () => fargeBoks.replaceChildren(...FARGER.map((f) => el('button', {
    type: 'button', 'aria-label': `Farge ${f}`, 'aria-pressed': String(v.farge === f), 'data-farge': f, stil: { '--c': f },
    onclick: () => { v.farge = f; tegnFarger(); },
  })));
  const tegnTilgang = () => {
    const r = finnRolle(v.rolle);
    const a = serAlleAlltid(r);
    tilgangBoks.replaceChildren(...valgbareDeler().map((d) => bryter(`e-${d}`, DELNAVN[d] ?? d, harDel(r, d, v.tilgang), {
      disabled: lasEgen || !kanVelges(r, d), onchange: (e) => { v.tilgang = e.target.checked ? [...v.tilgang, d] : v.tilgang.filter((x) => x !== d); },
    })));
    const kolleger = S.medlemmer.filter((x) => x.id !== m.id && x.status !== 'fjernet' && !erSupport(x));
    innsynBoks.replaceChildren(
      bryter('e-alle', 'Alle', a || v.kalender, { disabled: a || lasEgen, onchange: (e) => { v.kalender = e.target.checked; tegnTilgang(); } }),
      ...(a || v.kalender ? [] : kolleger.map((x) => bryter(`e-ser-${x.id}`, visningsnavn(x), v.ser.includes(x.id), {
        disabled: lasEgen, onchange: (e) => { v.ser = e.target.checked ? [...v.ser, x.id] : v.ser.filter((id) => id !== x.id); },
      }))));
  };
  rolle.addEventListener('change', (e) => { v.rolle = e.target.value; Object.assign(v, standardFor(v.rolle)); tegnTilgang(); });
  tegnFarger(); tegnTilgang();

  const skjema = el('form', {
    novalidate: true,
    onsubmit: async (ev) => {
      ev.preventDefault();
      v.navn = navn.value.trim();
      if (!v.navn) { feil.textContent = 'Skriv navn.'; feil.hidden = false; return; }
      const endret = {};
      for (const k of ['navn', 'rolle', 'farge', 'kalender']) if (v[k] !== m[k]) endret[k] = v[k];
      // Bare de valgfrie delene den nye rollen faktisk har; sendes alltid når rollen byttes (gamle valg skal ikke henge igjen).
      const r = finnRolle(v.rolle);
      const tilgang = [...new Set(v.tilgang)].filter((d) => kanVelges(r, d));
      if (v.rolle !== m.rolle || tilgang.sort().join() !== (m.tilgang ?? []).filter((d) => kanVelges(r, d)).sort().join()) endret.tilgang = tilgang;
      if ([...v.ser].sort().join() !== [...(m.ser ?? [])].sort().join()) endret.ser = v.ser;
      const knapp = ev.submitter; knapp.disabled = true;
      try {
        if (Object.keys(endret).length) await endreMedlem(m.id, endret);
        d.close();
        await hentMedlemmer();
        if (m.meg) await hentOppsett();
        melding('Lagret.');
        tegn();
      } catch (e) { feil.textContent = feiltekst(e); feil.hidden = false; } finally { knapp.disabled = false; }
    },
  },
  el('div', { klasse: 'innhold' },
    el('h2', { tekst: visningsnavn(m) }),
    el('label', { for: 'e-navn', tekst: 'Navn' }), navn,
    lasEgen ? el('p', { klasse: 'varsel', id: 'e-egen', tekst: 'Du kan endre navn og farge. Bare en leder kan endre din rolle, tilgang og hvem du ser.' }) : '',
    el('label', { for: 'e-rolle', tekst: 'Rolle' }), rolle,
    el('label', { tekst: 'Farge i kalenderen' }), fargeBoks,
    el('label', { tekst: 'Ser kalenderen til' }), innsynBoks,
    el('label', { tekst: 'Tilgang' }), tilgangBoks,
    feil,
    // Mistet telefon (jobb 1778): innloggingen varer til man logger ut, så lederen kan logge den ansatte ut overalt. Eieren og en selv: menyen.
    (m.eier || m.meg || m.status !== 'aktiv') ? '' : el('button', {
      type: 'button', klasse: 'lenke', id: 'e-logg-ut-alle', tekst: `Logg ut ${visningsnavn(m)} på alle enheter`,
      onclick: async () => {
        if (!await bekreft(`Logge ut ${visningsnavn(m)} på alle enheter?`, 'For eksempel når telefonen er mistet. Den ansatte må logge inn igjen med en ny kode på e-post. Ingenting slettes.', 'Logg ut', 'Avbryt')) return;
        try { await loggUtAlleEnheter(m.id); melding(`${visningsnavn(m)} er logget ut på alle enheter.`); } catch (e) { feil.textContent = feiltekst(e); feil.hidden = false; }
      },
    }),
    (m.eier || m.meg) ? '' : el('button', {
      type: 'button', klasse: 'lenke fare-lenke', tekst: `Fjern ${visningsnavn(m)}`, 'data-fjern': m.epost,
      onclick: async () => {
        if (!await bekreft(`Fjerne ${visningsnavn(m)}?`, 'Den ansatte mister tilgangen med en gang. Er hen ikke med i et annet firma her, logges hen også ut på alle enheter.', 'Fjern', 'Avbryt', { fare: true })) return;
        try { await fjernMedlem(m.id); d.close(); melding(`${visningsnavn(m)} er fjernet.`); } catch (e) { feil.textContent = feiltekst(e); feil.hidden = false; return; }
        await hentMedlemmer().catch(() => {}); tegn();
      },
    })),
  el('div', { klasse: 'knapper' },
    el('button', { type: 'button', klasse: 'knapp lys', tekst: 'Avbryt', onclick: () => d.close() }),
    el('button', { type: 'submit', klasse: 'knapp gul lagre', tekst: 'Lagre' })));
  d.replaceChildren(skjema);
  d.showModal();
}

function inviterDialog(forrige = null) {
  const d = $('dialog-skjema');
  const feil = el('p', { klasse: 'feiltekst', role: 'alert', hidden: true });
  let rolleV = forrige && finnRolle(forrige.rolle) && !finnRolle(forrige.rolle).skjult ? forrige.rolle : standardRolle();
  const v = forrige ? { kalender: forrige.kalender, tilgang: [...(forrige.tilgang ?? [])] } : standardFor(rolleV);
  const boks = el('div', { klasse: 'tilgangvalg' });
  const tegnBrytere = () => {
    const r = finnRolle(rolleV);
    const a = serAlleAlltid(r);
    boks.replaceChildren(
      bryter('i-kalender', 'Ser alle kalendere', a || v.kalender, { disabled: a, onchange: (e) => { v.kalender = e.target.checked; } }),
      ...valgbareDeler().map((d) => bryter(`i-${d}`, DELNAVN[d] ?? d, harDel(r, d, v.tilgang), {
        disabled: !kanVelges(r, d), onchange: (e) => { v.tilgang = e.target.checked ? [...v.tilgang, d] : v.tilgang.filter((x) => x !== d); },
      })));
  };
  const rolle = el('select', { id: 'i-rolle', onchange: (e) => { rolleV = e.target.value; Object.assign(v, standardFor(rolleV)); tegnBrytere(); } },
    ...rolleValg(rolleV));
  tegnBrytere();
  let usikker = false; // et trykk i denne dialogen kan ha kommet fram uten svar (nettfeil)
  const skjema = el('form', {
    novalidate: true,
    onsubmit: async (ev) => {
      ev.preventDefault();
      const navn = skjema.querySelector('#i-navn').value.trim();
      const epost = skjema.querySelector('#i-epost').value.trim().toLowerCase();
      if (!navn) { feil.textContent = 'Skriv navn.'; feil.hidden = false; return; }
      if (!gyldigEpost(epost)) { feil.textContent = 'Sjekk e-posten.'; feil.hidden = false; return; }
      const knapp = ev.submitter; knapp.disabled = true;
      try {
        const r = finnRolle(rolleV);
        await inviter({ epost, navn, rolle: rolleV, kalender: !!v.kalender, tilgang: [...new Set(v.tilgang)].filter((d) => kanVelges(r, d)) });
        d.close();
        await hentMedlemmer(); tegn();
        beskjedDialog(navn, epost);
      } catch (e) {
        // Vårt eget forrige trykk kom fram, men ikke svaret (jobb 1403): da er hen invitert, ikke «allerede med».
        if (e?.message === 'finnes allerede' && usikker) {
          const m = (await hentMedlemmer().catch(() => [])).find((x) => x.epost === epost && x.status !== 'fjernet');
          if (m && m.navn === navn) { d.close(); tegn(); beskjedDialog(navn, epost); return; }
        }
        if (erNettfeil(e)) usikker = true;
        feil.textContent = e?.message === 'finnes allerede' ? 'Denne e-posten er allerede med.' : feiltekst(e);
        feil.hidden = false;
      } finally { knapp.disabled = false; }
    },
  },
  el('div', { klasse: 'innhold' },
    el('h2', { tekst: forrige ? `Inviter ${visningsnavn(forrige)} igjen` : 'Inviter ansatt' }),
    el('label', { for: 'i-navn', tekst: 'Navn' }), el('input', { id: 'i-navn', required: true, maxlength: 80, autocomplete: 'off', verdi: forrige?.navn ?? '' }),
    el('label', { for: 'i-epost', tekst: 'E-post' }), el('input', { id: 'i-epost', type: 'email', inputmode: 'email', required: true, maxlength: 200, autocomplete: 'off', verdi: forrige?.epost ?? '', readonly: !!forrige }),
    el('label', { for: 'i-rolle', tekst: 'Rolle' }), rolle,
    el('label', { tekst: 'Tilgang' }), boks,
    feil),
  el('div', { klasse: 'knapper' },
    el('button', { type: 'button', klasse: 'knapp lys', tekst: 'Avbryt', onclick: () => d.close() }),
    el('button', { type: 'submit', klasse: 'knapp gul', tekst: 'Inviter' })));
  d.replaceChildren(skjema);
  d.showModal();
  skjema.querySelector(forrige ? '#i-rolle' : '#i-navn').focus();
}

/** Adressen den ansatte skal åpne (appen uten #-delen). */
export const appAdresse = () => location.origin + location.pathname;

/** Ferdig beskjed til den inviterte. Ingenting sendes fra appen (B2): lederen sender den selv. */
export function beskjedTekst(navn, epost, adresse = appAdresse()) {
  const fornavn = String(navn).trim().split(/\s+/)[0] || navn;
  return `Hei ${fornavn}! Du er lagt inn i firmaet. Åpne ${adresse} og logg inn med ${epost}.`;
}

/** «Ingen e-post sendes»: forklaring + Kopier beskjed / Del. */
function beskjedDialog(navn, epost) {
  melding(`${navn} er invitert.`, { ms: 9000 });
  const d = $('dialog-skjema');
  const tekst = beskjedTekst(navn, epost);
  const kanDele = typeof navigator.share === 'function';
  const felt = el('textarea', { id: 'beskjed-tekst', readonly: true, rows: 4 });
  felt.value = tekst;
  const kopier = async () => {
    try { await navigator.clipboard.writeText(tekst); } catch { felt.select(); document.execCommand?.('copy'); }
    melding('Beskjeden er kopiert.');
  };
  d.replaceChildren(el('form', { onsubmit: (ev) => ev.preventDefault() },
    el('div', { klasse: 'innhold', id: 'invitert-beskjed' },
      el('h2', { tekst: `${navn} er lagt inn` }),
      el('p', { id: 'invitert-forklaring', tekst: `Ingen e-post sendes. Si fra til ${navn} at hen åpner ${appAdresse()} og logger inn med ${epost}.` }),
      felt),
    el('div', { klasse: 'knapper' },
      el('button', { type: 'button', klasse: 'knapp lys', id: 'beskjed-lukk', tekst: 'Lukk', onclick: () => d.close() }),
      kanDele ? el('button', { type: 'button', klasse: 'knapp lys', id: 'beskjed-del', tekst: 'Del', onclick: async () => { try { await navigator.share({ text: tekst }); } catch (e) { if (e?.name !== 'AbortError') melding('Kunne ikke dele.', { feil: true }); } } }) : '',
      el('button', { type: 'button', klasse: 'knapp gul', id: 'beskjed-kopier', tekst: 'Kopier beskjed', onclick: kopier }))));
  if (!d.open) d.showModal();
}
