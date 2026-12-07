// Ansatte (bare admin): inviter, rolle, farge, tilgang (Kunder, Tilbud) og innsyn i kollegers kalender, fjern.
// Innsynet håndheves på serveren (radon.ser i RLS); her velges det bare.
import { $, el, vis as melding, feiltekst, bekreft } from './ui.js';
import { gyldigEpost } from './tid.js';
import { S, hentMedlemmer, inviter, endreMedlem, fjernMedlem, visningsnavn, hentOppsett } from './data.js';

const ROLLER = [['admin', 'Admin'], ['kontor', 'Kontor'], ['montor', 'Montør']];
const ROLLENAVN = Object.fromEntries(ROLLER);
/** Standard tilgang når rollen velges. kalender = ser alle kalendere. */
const STANDARD = {
  admin: { kalender: true, kunder: true, tilbud: true },
  kontor: { kalender: true, kunder: true, tilbud: true },
  montor: { kalender: false, kunder: false, tilbud: false },
};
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
  if (m.rolle === 'admin' || m.kalender) return 'Alle';
  const andre = (m.ser ?? []).filter((id) => S.medlemmer.some((x) => x.id === id && x.status !== 'fjernet')).map(navnAv);
  return andre.length ? `Seg selv + ${andre.join(', ')}` : 'Seg selv';
}

function tegn() {
  const aktive = S.medlemmer.filter((m) => m.status !== 'fjernet');
  const fjernet = S.medlemmer.filter((m) => m.status === 'fjernet');
  rot.replaceChildren(
    el('div', { klasse: 'sidehode' },
      el('h1', { tekst: 'Ansatte' }),
      el('button', { type: 'button', klasse: 'knapp gul', id: 'inviter', tekst: '+ Inviter', onclick: () => inviterDialog() })),
    el('div', { klasse: 'liste', id: 'ansattliste' }, ...aktive.map(rad)),
    fjernet.length ? el('h2', { klasse: 'muted', tekst: 'Fjernet', stil: { margin: '22px 0 0' } }) : '',
    fjernet.length ? el('div', { klasse: 'liste' }, ...fjernet.map(rad)) : '');
}

function rad(m) {
  const fjernet = m.status === 'fjernet';
  const admin = m.rolle === 'admin';
  const merker = [ROLLENAVN[m.rolle], `Ser: ${innsynTekst(m)}`];
  if (admin || m.kunder) merker.push('Kunder');
  if (admin || m.tilbud) merker.push('Tilbud');
  return el('div', { klasse: `ansatt${fjernet ? ' fjernet' : ''}`, 'data-epost': m.epost, stil: { '--c': m.farge } },
    el('i', { klasse: 'fargeflate' }),
    el('div', { klasse: 'hvem' },
      el('b', {}, visningsnavn(m),
        m.eier ? el('span', { klasse: 'status eier', tekst: 'Eier' }) : '',
        m.status === 'invitert' ? el('span', { klasse: 'status invitert', tekst: 'Invitert' }) : ''),
      el('span', { klasse: 'muted liten', tekst: m.epost }),
      el('span', { klasse: 'tilgang', 'data-tilgang': '' }, ...merker.map((t) => el('span', { tekst: t })))),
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
  const v = { navn: m.navn, rolle: m.rolle, farge: m.farge, kalender: m.kalender, kunder: m.kunder, tilbud: m.tilbud, ser: [...(m.ser ?? [])] };
  const navn = el('input', { id: 'e-navn', maxlength: 80, autocomplete: 'off', verdi: m.navn });
  const rolle = el('select', { id: 'e-rolle', disabled: m.eier }, ...ROLLER.map(([k, t]) => el('option', { value: k, tekst: t, selected: k === m.rolle })));
  const fargeBoks = el('div', { klasse: 'fargevalg', role: 'group', 'aria-label': 'Farge' });
  const tilgangBoks = el('div', { klasse: 'tilgangvalg' });
  const innsynBoks = el('div', { klasse: 'tilgangvalg', id: 'e-innsyn' });

  const tegnFarger = () => fargeBoks.replaceChildren(...FARGER.map((f) => el('button', {
    type: 'button', 'aria-label': `Farge ${f}`, 'aria-pressed': String(v.farge === f), 'data-farge': f, stil: { '--c': f },
    onclick: () => { v.farge = f; tegnFarger(); },
  })));
  const tegnTilgang = () => {
    const a = v.rolle === 'admin';
    tilgangBoks.replaceChildren(
      bryter('e-kunder', 'Kunder', a || v.kunder, { disabled: a, onchange: (e) => { v.kunder = e.target.checked; } }),
      bryter('e-tilbud', 'Tilbud', a || v.tilbud, { disabled: a, onchange: (e) => { v.tilbud = e.target.checked; } }));
    const kolleger = S.medlemmer.filter((x) => x.id !== m.id && x.status !== 'fjernet');
    innsynBoks.replaceChildren(
      bryter('e-alle', 'Alle', a || v.kalender, { disabled: a, onchange: (e) => { v.kalender = e.target.checked; tegnTilgang(); } }),
      ...(a || v.kalender ? [] : kolleger.map((x) => bryter(`e-ser-${x.id}`, visningsnavn(x), v.ser.includes(x.id), {
        onchange: (e) => { v.ser = e.target.checked ? [...v.ser, x.id] : v.ser.filter((id) => id !== x.id); },
      }))));
  };
  rolle.addEventListener('change', (e) => { v.rolle = e.target.value; Object.assign(v, STANDARD[v.rolle]); tegnTilgang(); });
  tegnFarger(); tegnTilgang();

  const skjema = el('form', {
    novalidate: true,
    onsubmit: async (ev) => {
      ev.preventDefault();
      v.navn = navn.value.trim();
      if (!v.navn) { feil.textContent = 'Skriv navn.'; feil.hidden = false; return; }
      const endret = {};
      for (const k of ['navn', 'rolle', 'farge', 'kalender', 'kunder', 'tilbud']) if (v[k] !== m[k]) endret[k] = v[k];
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
    el('label', { for: 'e-rolle', tekst: 'Rolle' }), rolle,
    el('label', { tekst: 'Farge i kalenderen' }), fargeBoks,
    el('label', { tekst: 'Ser kalenderen til' }), innsynBoks,
    el('label', { tekst: 'Tilgang' }), tilgangBoks,
    feil,
    (m.eier || m.meg) ? '' : el('button', {
      type: 'button', klasse: 'lenke fare-lenke', tekst: `Fjern ${visningsnavn(m)}`, 'data-fjern': m.epost,
      onclick: async () => {
        if (!await bekreft(`Fjerne ${visningsnavn(m)}?`, '', 'Fjern', 'Avbryt', { fare: true })) return;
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
  let rolleV = forrige?.rolle ?? 'montor';
  const v = forrige ? { kalender: forrige.kalender, kunder: forrige.kunder, tilbud: forrige.tilbud } : { ...STANDARD[rolleV] };
  const boks = el('div', { klasse: 'tilgangvalg' });
  const tegnBrytere = () => {
    const a = rolleV === 'admin';
    boks.replaceChildren(
      bryter('i-kalender', 'Ser alle kalendere', a || v.kalender, { disabled: a, onchange: (e) => { v.kalender = e.target.checked; } }),
      bryter('i-kunder', 'Kunder', a || v.kunder, { disabled: a, onchange: (e) => { v.kunder = e.target.checked; } }),
      bryter('i-tilbud', 'Tilbud', a || v.tilbud, { disabled: a, onchange: (e) => { v.tilbud = e.target.checked; } }));
  };
  const rolle = el('select', { id: 'i-rolle', onchange: (e) => { rolleV = e.target.value; Object.assign(v, STANDARD[rolleV]); tegnBrytere(); } },
    ...ROLLER.map(([k, t]) => el('option', { value: k, tekst: t, selected: k === rolleV })));
  tegnBrytere();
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
        await inviter({ epost, navn, rolle: rolleV, ...v });
        d.close();
        melding(`${navn} er invitert.`, { ms: 9000 });
        await hentMedlemmer(); tegn();
      } catch (e) {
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
