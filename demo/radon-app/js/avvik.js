// Avvik: «Meld avvik» for alle (meny, Min dag, bil-modus) og lista for admin (lukk med tiltak).
// Den som meldte ser sine egne under «Mine avvik» i dialogen. Ingen egen fane for ansatte.
import { $, el, vis as melding, feiltekst, ikon, gjor } from './ui.js';
import { S, niva, hentAvvik, lukkAvvik, meldAvvik, hentAvtaler, medlem, visningsnavn } from './data.js';
import { lagreMedNett, VENT_TEKST } from './utboks.js';
import { nedskaler } from './bilder.js';
import { hentFil } from './api.js';
import { dagStart, pluss, datoKort, klokke } from './tid.js';

/** Ser alle avvik og lukker dem (Avvik = endre i rollen); ellers bare sine egne. */
const alleAvvik = () => niva('avvik') === 2;

import { stillhetsvakt } from './talestopp.js';
const SR = globalThis.SpeechRecognition ?? globalThis.webkitSpeechRecognition ?? null;
let lytter = null;
function stoppLytting() { try { lytter?.stop(); } catch { /* */ } lytter = null; }

const erMobil = () => matchMedia('(pointer: coarse)').matches;
const tidTekst = (iso) => { const d = new Date(iso); return `${datoKort(d)} ${klokke(d)}`; };

// ---------------------------------------------------------------- bilder (blob: fra minnet, frigis når dialogen lukkes)

// To egne sett: dialogens forhåndsvisning og lista, så det ene ikke frigir bildene til det andre.
const urlerDialog = new Set();
const urlerListe = new Set();
function lagUrl(blob, sett) { const u = URL.createObjectURL(blob); sett.add(u); return u; }
function frigi(sett) { for (const u of sett) URL.revokeObjectURL(u); sett.clear(); }
function bildeAv(sti) {
  const img = el('img', { alt: 'Bilde fra avviket', klasse: 'avvikbilde', loading: 'lazy' });
  const gen = L.gen;
  hentFil(sti).then((b) => { if (gen !== L.gen) return; img.src = lagUrl(b, urlerListe); }).catch(() => { img.alt = 'Får ikke hentet bildet'; img.classList.add('mangler'); });
  return img;
}

// ---------------------------------------------------------------- Meld avvik (dialog)

/** Kundene fra mine avtaler siste uke og i dag (valgfritt å velge). */
async function mineKunder() {
  const i = dagStart(new Date());
  const rader = await hentAvtaler(pluss(i, -7), pluss(i, 1), { bareMine: true }).catch(() => []);
  const sett = new Map();
  for (const a of rader.sort((x, y) => y.start - x.start)) if (a.kunde_id && !sett.has(a.kunde_id)) sett.set(a.kunde_id, a.kunde_navn ?? 'Kunde');
  return [...sett.entries()];
}

/**
 * Åpner «Meld avvik». kunde/avtale = forhåndsvalgt (kan brukes fra en jobb; Min dag og menyen sender ingen). Gir true når avviket er meldt.
 * «Send» ligger øverst, så den synes også med skjermtastaturet oppe.
 */
export async function meldAvvikDialog({ kunde = null, kundeNavn = '', avtale = null } = {}) {
  const d = $('dialog-avvik');
  const forsok = { id: crypto.randomUUID(), meldt: false };
  let bilde = null; // { blob, url }
  let svar;
  const ferdig = new Promise((r) => { svar = r; });

  const tekst = el('textarea', { id: 'avvik-tekst', rows: 5, maxlength: 2000, required: true, 'aria-label': 'Hva skjedde?', placeholder: 'Hva skjedde? Hvor? Skrev du noe galt, skriv bare videre.', enterkeyhint: 'enter' });
  const feil = el('p', { klasse: 'feiltekst', role: 'alert', hidden: true });
  const venter = el('p', { klasse: 'sjekktale', role: 'status', id: 'avvik-venter', hidden: true, tekst: VENT_TEKST });
  const avbrytNett = new AbortController();
  const send = el('button', { type: 'submit', klasse: 'knapp gul', id: 'avvik-send' }, ikon('send'), 'Send');
  const mik = SR ? el('button', { type: 'button', klasse: 'knapp lys mik', id: 'avvik-mik', 'aria-label': 'Snakk inn' }, ikon('mikrofon'), el('span', { tekst: 'Snakk' })) : '';
  const settMik = (pa) => { if (!mik) return; mik.classList.toggle('lytter', pa); mik.querySelector('span').textContent = pa ? 'Ferdig – trykk her' : 'Snakk'; };
  if (mik) {
    mik.addEventListener('click', () => {
      if (lytter) { stoppLytting(); settMik(false); return; }
      const r = new SR();
      r.lang = 'nb-NO'; r.interimResults = true; r.continuous = true; r.maxAlternatives = 1;
      const for_ = tekst.value.trim();
      const vakt = stillhetsvakt(r);
      r.onresult = (e) => { vakt.puls(); let s = ''; for (const x of e.results) s += x[0].transcript; tekst.value = [for_, s].filter((x) => x.trim()).join(' ').replace(/\s+/g, ' '); };
      r.onerror = (e) => {
        if (e.error === 'no-speech' || e.error === 'aborted') return;
        melding(e.error === 'not-allowed' ? 'Mikrofonen er ikke tillatt. Skriv i feltet.' : 'Fikk ikke tak i talen. Skriv i feltet.', { feil: true });
        tekst.focus();
      };
      r.onend = () => { vakt.slutt(); if (lytter === r) lytter = null; settMik(false); };
      try { r.start(); lytter = r; settMik(true); } catch { tekst.focus(); }
    });
  }

  // Bilde (valgfritt): kamera på mobil, fil på PC. Nedskalert og uten EXIF/posisjon før det sendes.
  const forhand = el('div', { klasse: 'avvik-forhand', hidden: true });
  const bildeInput = el('input', { type: 'file', accept: 'image/*', hidden: true, 'data-bildeinput': 'avvik', ...(erMobil() ? { capture: 'environment' } : {}) });
  const bildeKnapp = el('button', { type: 'button', klasse: 'knapp lys', id: 'avvik-bilde', onclick: () => bildeInput.click() }, ikon('kamera'), 'Bilde');
  const visBilde = () => {
    forhand.hidden = !bilde;
    forhand.replaceChildren(...(bilde ? [el('img', { src: bilde.url, alt: 'Valgt bilde' }),
      forsok.meldt ? '' : el('button', { type: 'button', klasse: 'knapp lys', id: 'avvik-fjern-bilde', tekst: 'Ta bort bildet', onclick: () => { bilde = null; visBilde(); } })] : []));
    bildeKnapp.hidden = !!bilde || forsok.meldt;
  };
  bildeInput.addEventListener('change', async () => {
    const f = bildeInput.files?.[0];
    bildeInput.value = '';
    if (!f) return;
    bildeKnapp.disabled = true;
    try { const n = await nedskaler(f); bilde = { blob: n.blob, url: lagUrl(n.blob, urlerDialog) }; visBilde(); } catch (e) { melding(e?.message || 'Kunne ikke lese bildet.', { feil: true }); } finally { bildeKnapp.disabled = false; }
  });

  // Kunde (valgfritt)
  const kundeValg = el('select', { id: 'avvik-kunde', 'aria-label': 'Kunde (valgfritt)' }, el('option', { value: '', tekst: 'Ingen kunde' }));
  if (kunde) kundeValg.append(el('option', { value: kunde, tekst: kundeNavn || 'Kunden', selected: true }));
  mineKunder().then((liste) => {
    for (const [id, navn] of liste) if (id !== kunde) kundeValg.append(el('option', { value: id, tekst: navn }));
  });

  const lukk = (v) => { avbrytNett.abort(); stoppLytting(); if (d.open) d.close(); frigi(urlerDialog); svar(v); };
  const skjema = el('form', {
    id: 'avvik-skjema',
    onsubmit: async (ev) => {
      ev.preventDefault();
      if (send.disabled) return;
      feil.hidden = true;
      const t = tekst.value.trim();
      if (t.length < 3) { feil.textContent = 'Skriv hva som skjedde.'; feil.hidden = false; tekst.focus(); return; }
      stoppLytting(); settMik(false);
      send.disabled = true;
      const kundeId = kundeValg.value || null;
      try {
        // Uten nett (jobb 1335): dialogen blir stående med teksten og bildet og sender selv når nettet er tilbake (samme id,
        // så et forsøk der bare svaret ble borte gir ett avvik). Lukkes dialogen, sendes ingenting.
        await lagreMedNett(() => meldAvvik(forsok, { tekst: t, kunde: kundeId, avtale: kundeId && kundeId === kunde ? avtale : null, bilde }),
          { signal: avbrytNett.signal, vedVent: () => { venter.hidden = false; } });
        venter.hidden = true;
        melding('Avviket er meldt.');
        lukk(true);
      } catch (e) {
        venter.hidden = true;
        if (e?.avbrutt) return;
        send.disabled = false;
        if (forsok.meldt) {
          // Teksten er meldt, bildet kom ikke fram. Nytt trykk prøver bare bildet (samme avvik).
          tekst.readOnly = true; kundeValg.disabled = true; visBilde();
          feil.textContent = 'Avviket er meldt, men bildet kom ikke med. Trykk «Prøv igjen», eller Lukk uten bildet.';
          send.replaceChildren(ikon('send'), 'Prøv igjen');
          avbryt.textContent = 'Lukk';
        } else feil.textContent = feiltekst(e);
        feil.hidden = false;
      }
    },
  });
  const avbryt = el('button', { type: 'button', klasse: 'knapp lys', id: 'avvik-avbryt', tekst: 'Avbryt', onclick: () => lukk(forsok.meldt) });
  skjema.append(
    el('div', { klasse: 'avvik-topp' }, el('h2', { tekst: 'Meld avvik' }), avbryt, send),
    el('div', { klasse: 'innhold' },
      el('div', { klasse: 'avvik-felt' }, tekst, mik),
      feil, venter,
      el('div', { klasse: 'avvik-valg' }, bildeKnapp, bildeInput, kundeValg),
      forhand,
      el('button', { type: 'button', klasse: 'knapp lys', id: 'avvik-mine', tekst: alleAvvik() ? 'Alle avvik' : 'Mine avvik', onclick: () => { lukk(false); location.hash = 'avvik'; } })));
  skjema.vaktUlagret = () => tekst.value.trim() !== '' || skjema.dataset.ulagret === '1'; // også snakket inn (jobb 1405)
  d.replaceChildren(skjema);
  d.addEventListener('cancel', (e) => { e.preventDefault(); lukk(forsok.meldt); }, { once: true });
  d.showModal();
  tekst.focus();
  return ferdig;
}

// ---------------------------------------------------------------- lista (#avvik): admin ser alle, andre sine egne

const L = { rot: null, liste: [], nokkel: '', vis: 'apen', gen: 0 };
export function nullstill() { L.rot = null; L.liste = []; L.nokkel = ''; L.vis = 'apen'; L.gen++; frigi(urlerListe); frigi(urlerDialog); }

export async function vis(rot) {
  L.rot = rot;
  await last();
}
export const oppfrisk = () => last({ stille: true });

async function last({ stille = false, tving = false } = {}) {
  const liste = await hentAvvik();
  if (!L.rot) return;
  const nokkel = JSON.stringify(liste.map((v) => [v.id, v.versjon, v.bilde_sti]));
  if (stille && nokkel === L.nokkel) return;
  if (!tving && L.rot.contains(document.activeElement) && document.activeElement.tagName === 'TEXTAREA') return; // skriver tiltak
  L.liste = liste; L.nokkel = nokkel;
  tegn();
}

function tegn() {
  L.gen++;
  frigi(urlerListe);
  const apne = L.liste.filter((v) => v.status === 'apen');
  const lukket = L.liste.filter((v) => v.status === 'lukket');
  const valgt = L.vis === 'apen' ? apne : lukket;
  L.rot.replaceChildren(
    el('div', { klasse: 'sidehode' },
      el('h1', { tekst: alleAvvik() ? 'Avvik' : 'Mine avvik' }),
      el('button', { type: 'button', klasse: 'knapp gul', id: 'avvik-ny', onclick: async () => { if (await meldAvvikDialog()) await gjor(last); } }, ikon('pluss'), 'Meld avvik')),
    el('div', { klasse: 'fliser to', role: 'group', 'aria-label': 'Vis' },
      el('button', { type: 'button', klasse: 'flis', 'data-filter': 'apen', 'aria-pressed': String(L.vis === 'apen'), onclick: () => { L.vis = 'apen'; tegn(); } }, el('b', { tekst: String(apne.length) }), el('span', { tekst: 'Åpne' })),
      el('button', { type: 'button', klasse: 'flis', 'data-filter': 'lukket', 'aria-pressed': String(L.vis === 'lukket'), onclick: () => { L.vis = 'lukket'; tegn(); } }, el('b', { tekst: String(lukket.length) }), el('span', { tekst: 'Lukket' }))),
    el('div', { klasse: 'liste', id: 'avvikliste' }, ...(valgt.length ? valgt.map(kort) : [el('p', { klasse: 'muted', tekst: L.vis === 'apen' ? 'Ingen åpne avvik.' : 'Ingen lukkede avvik.' })])));
}

function kort(v) {
  const hvem = alleAvvik() && !v.egen ? visningsnavn(medlem(v.meldt_av)) : '';
  const linje2 = [tidTekst(v.opprettet), hvem, v.kunde_navn, v.kunde_adresse].filter(Boolean).join(' · ');
  const art = el('article', { klasse: `kort avvik ${v.status}`, 'data-avvik': v.id },
    el('div', { klasse: 'muted liten', tekst: linje2 }),
    el('p', { klasse: 'avvik-tekst', tekst: v.tekst }),
    v.bilde_sti ? bildeAv(v.bilde_sti) : '');
  if (v.status === 'lukket') {
    art.append(el('div', { klasse: 'avvik-tiltak' }, el('b', { tekst: `Lukket ${tidTekst(v.lukket_tid)}` }), el('p', { tekst: v.tiltak })));
  } else if (alleAvvik()) {
    const tiltak = el('textarea', { rows: 2, maxlength: 2000, 'aria-label': 'Tiltak', placeholder: 'Tiltak (hva er gjort, minst 5 tegn)', 'data-tiltak': v.id });
    const feil = el('p', { klasse: 'feiltekst', role: 'alert', hidden: true });
    tiltak.addEventListener('input', () => { feil.hidden = true; });
    const knapp = el('button', {
      type: 'button', klasse: 'knapp gronn', 'data-lukk': v.id,
      onclick: async () => {
        feil.hidden = true;
        if (tiltak.value.trim().length < 5) { feil.textContent = 'Skriv tiltaket (minst 5 tegn).'; feil.hidden = false; tiltak.focus(); return; }
        knapp.disabled = true;
        try { await lukkAvvik(v, tiltak.value.trim()); melding('Avviket er lukket.'); tiltak.blur(); L.nokkel = ''; await last(); } catch (e) {
          if (e?.kode === 'PT409' || e?.kode === 'P0002') {
            // Endret eller lukket av en annen admin: hent lista på nytt (tiltaket som er skrevet, beholdes i feltet hvis avviket fortsatt er åpent).
            const tekst = tiltak.value;
            L.nokkel = '';
            await gjor(() => last({ tving: true }));
            // Var det vårt eget forrige trykk som kom fram (svaret ble borte), er avviket lukket med vårt tiltak (jobb 1403).
            const fersk = (await hentAvvik().catch(() => L.liste)).find((x) => x.id === v.id);
            if (fersk && fersk.status === 'lukket' && String(fersk.tiltak ?? '').trim() === tekst.trim()) { melding('Avviket er lukket.'); return; }
            const ny = L.rot?.querySelector(`[data-tiltak="${v.id}"]`);
            if (ny) { ny.value = tekst; ny.focus(); }
            melding('En annen admin har endret avviket. Lista er oppdatert.', { feil: true });
            return;
          }
          feil.textContent = feiltekst(e); feil.hidden = false; knapp.disabled = false;
        }
      },
    }, ikon('hake'), 'Lukk med tiltak');
    art.append(el('div', { klasse: 'avvik-lukk' }, tiltak, feil, knapp));
  } else art.append(el('p', { klasse: 'chip', tekst: 'Åpen' }));
  return art;
}

