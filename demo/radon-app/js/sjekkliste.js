// Sluttkontroll (montering) og befaringssjekkliste: dialogen montøren fyller ut, «Ferdig» som krever kontrollen
// (eller en begrunnelse), og PDF til kunden.
import { $, el, vis as melding, feiltekst, bekreft, lastNedFil, ikon } from './ui.js';
import { kreverSluttkontroll } from './typer.js';
import { S, kanSe, kanPlanlegge, medlem, visningsnavn, hentMaler, hentSjekklister, lagreSjekkliste, fullforSjekkliste, merkFerdig, hentKunde } from './data.js';
import { SLAG, slagFor, tomListe, somStier, endringer, flett, ikkeKrysset, sjekkVerdier, gyldigBegrunnelse, MIN_BEGRUNNELSE, pdfData, status } from './sjekklogikk.js';
import { sjekklistePdf } from './pdf.js';
import { pdfUtseende } from './tema.js';
import { bildeBoks, kanTaBilde } from './bilder.js';
import { datoKort, klokke, fullAdresse } from './tid.js';

/** Kan jeg fylle ut lista på avtalen? (kan_fylle i firmaskjemaet) */
const kanFylle = (a) => a.montor_id === S.firma?.medlem_id || kanPlanlegge(a.montor_id);

/** Teksten på «Ferdig»-knappen: åpner den sluttkontrollen, sier den det («Ferdig – sjekkliste»). */
export const ferdigTekst = (a) => (!a.ferdig_tid && kreverSluttkontroll(a.type) && kanSe('sjekkliste') ? 'Ferdig – sjekkliste' : 'Ferdig');

/**
 * «Ferdig» på en avtale (Min dag og avtaledialogen). Typer med sluttkontroll: åpner sluttkontrollen først (Ferdig der = avtalen
 * ferdig). Ellers rett til ferdig. Angre ferdig går alltid. Gir true når noe ble endret.
 */
export async function ferdigKnappTrykket(a) {
  if (!a.ferdig_tid && kreverSluttkontroll(a.type) && kanSe('sjekkliste')) {
    const r = await apneSjekkliste(a, 'sluttkontroll', { ferdig: true });
    return !!r?.ferdig; // bare Lagre = ikke ferdig ennå
  }
  if (a.ferdig_tid && !await bekreft('Ikke ferdig likevel?', a.kunde_navn ?? '', 'Ikke ferdig', 'Avbryt')) return false;
  try {
    await merkFerdig(a, !a.ferdig_tid);
  } catch (e) {
    // Serveren krever sluttkontroll (f.eks. gammel app): åpne den.
    if (e?.kode === 'PT428') return !!(await apneSjekkliste(a, 'sluttkontroll', { ferdig: true }))?.ferdig;
    melding(feiltekst(e), { feil: true });
    return false;
  }
  melding(a.ferdig_tid ? 'Ikke ferdig likevel.' : 'Ferdig!');
  return true;
}

/** Hvilken sjekkliste (slag) hører til avtalen nå? null = ingen. */
export async function slagForAvtale(a) {
  if (!kanSe('sjekkliste')) return null; // delen Sjekkliste er av i firmaet
  return slagFor(a.type, await hentMaler());
}

/**
 * Åpner sjekklisten for avtalen. ferdig = åpnet fra «Ferdig» (Ferdig-knappen markerer avtalen ferdig).
 * Gir { lagret } / { ferdig } / null (lukket uten endring).
 */
export async function apneSjekkliste(a, slag, { ferdig = false } = {}) {
  const lister = await hentSjekklister({ avtale: a.id });
  // Ny liste: fersk mal (serveren kopierer inn malen slik den er nå når lista lagres første gang).
  let liste = lister.find((l) => l.slag === slag) ?? tomListe((await hentMaler({ fersk: true }))[slag], slag, a.id);
  const skriv = kanFylle(a);
  const d = $('dialog-sjekk');
  let resultat = null;
  let endret = false;
  let sistFlettet = false; // siste lagring ble flettet med en annens samtidige endring

  const feil = el('p', { klasse: 'feiltekst', role: 'alert', hidden: true });
  const visFeil = (t) => { feil.textContent = t; feil.hidden = !t; if (t) feil.scrollIntoView({ block: 'nearest' }); };

  const punkter = liste.punkter.map((p) => el('label', { klasse: 'sjekkpunkt' },
    el('input', { type: 'checkbox', name: `p-${p.id}`, 'data-punkt': p.id, checked: !!liste.svar?.[p.id], disabled: !skriv }),
    el('span', { tekst: p.tekst })));
  const teller = el('span', { klasse: 'chip teller' });
  const oppdaterTeller = () => {
    const n = d.querySelectorAll('[data-punkt]:checked').length;
    teller.textContent = `${n} av ${liste.punkter.length}`;
    teller.classList.toggle('alle', n === liste.punkter.length);
  };
  const felt = liste.felt.map((f) => el('div', { klasse: 'sjekkfelt' },
    el('label', { for: `f-${f.id}`, tekst: f.enhet ? `${f.navn} (${f.enhet})` : f.navn }),
    el('input', {
      id: `f-${f.id}`, 'data-felt': f.id, verdi: liste.verdier?.[f.id] ?? '', disabled: !skriv, autocomplete: 'off', maxlength: 200,
      ...(f.type === 'tall' ? { inputmode: 'decimal', enterkeyhint: 'next' } : { enterkeyhint: 'next' }),
    })));
  const notat = el('textarea', { id: 's-notat', rows: 3, maxlength: 2000, verdi: liste.notat ?? '', disabled: !skriv, 'aria-label': 'Merknad' });

  const les = () => ({
    svar: Object.fromEntries([...d.querySelectorAll('[data-punkt]')].map((i) => [i.dataset.punkt, i.checked])),
    verdier: Object.fromEntries([...d.querySelectorAll('[data-felt]')].map((i) => [i.dataset.felt, i.value.trim()])),
    notat: notat.value,
  });

  /** Lagrer det som er endret (lager lista første gang). Gir den lagrede lista. */
  const lagre = async () => {
    const v = les();
    const m = sjekkVerdier(liste, v.verdier);
    if (m) throw new Error(m);
    const { ny, stier, kropp } = endringer(liste, somStier(liste, v));
    if (!stier.length && liste.id) return liste;
    const { rad, flettet } = await lagreSjekkliste(liste, kropp, (fersk) => flett(liste, ny, fersk, stier).kropp);
    liste = rad;
    endret = false;
    sistFlettet = flettet;
    return rad;
  };

  // ---- hoppe over (bare sluttkontrollen, med begrunnelse)
  const grunn = el('textarea', { id: 's-begrunnelse', rows: 3, maxlength: 1000, placeholder: `Hvorfor? (minst ${MIN_BEGRUNNELSE} tegn)`, 'aria-label': 'Begrunnelse' });
  const hoppTekst = el('label', { for: 's-begrunnelse', tekst: 'Hvorfor hoppes kontrollen over?' });
  const hoppBoks = el('div', { klasse: 'hoppboks', hidden: true },
    hoppTekst, grunn,
    el('button', {
      type: 'button', klasse: 'knapp fare', id: 's-hopp-bekreft', tekst: 'Ferdig med begrunnelse',
      onclick: async (ev) => {
        if (!gyldigBegrunnelse(grunn.value)) { visFeil(`Skriv en begrunnelse på minst ${MIN_BEGRUNNELSE} tegn.`); grunn.focus(); return; }
        const k = ev.currentTarget; k.disabled = true; visFeil('');
        try {
          if (endret) await lagre();
          liste = await fullforSjekkliste(a.id, slag, grunn.value.trim());
          resultat = { ferdig: liste };
          d.close();
          melding('Ferdig! Begrunnelsen er lagret.');
        } catch (e) { visFeil(e?.status != null ? feiltekst(e) : e.message); } finally { k.disabled = false; }
      },
    }));
  const visHopp = (tekst) => {
    hoppTekst.textContent = tekst;
    hoppBoks.hidden = false;
    grunn.focus();
    hoppBoks.scrollIntoView({ block: 'center' });
  };
  const hoppKnapp = skriv && (ferdig || !liste.ferdig_tid) && !(liste.ferdig_tid && !liste.hoppet_over) ? el('button', {
    type: 'button', klasse: 'knapp lys hoppknapp', id: 's-hopp', tekst: 'Hopp over kontrollen',
    onclick: () => visHopp('Hvorfor hoppes kontrollen over?'),
  }) : '';

  const tilstand = liste.ferdig_tid
    ? el('p', { klasse: liste.hoppet_over ? 'varsel' : 'info ok-info' },
      liste.hoppet_over ? `Hoppet over ${datoKort(new Date(liste.ferdig_tid))}: ${liste.begrunnelse}` : `Utfylt ${datoKort(new Date(liste.ferdig_tid))} ${klokke(new Date(liste.ferdig_tid))} av ${visningsnavn(medlem(liste.ferdig_av))}`)
    : '';

  const adr = fullAdresse({ adresse: a.kunde_adresse, postnr: a.kunde_postnr, poststed: a.kunde_poststed });
  const knappFerdig = skriv && (ferdig || !liste.ferdig_tid) ? el('button', { type: 'button', klasse: 'knapp gronn', id: 's-ferdig' }, ikon('hake'), 'Ferdig') : '';
  const knappLagre = skriv ? el('button', { type: 'submit', klasse: 'knapp lys lagre', id: 's-lagre', tekst: 'Lagre' }) : '';
  const knappPdf = liste.ferdig_tid ? el('button', { type: 'button', klasse: 'knapp lys venstre', 'data-pdf': '', tekst: 'PDF', onclick: () => gjorPdf(liste, a) }) : '';

  const skjema = el('form', {
    novalidate: true,
    oninput: (ev) => { if (ev.target.type === 'file') return; endret = true; oppdaterTeller(); }, // bilder lagres for seg
    onsubmit: async (ev) => {
      ev.preventDefault();
      if (!skriv) return;
      const k = ev.submitter ?? knappLagre; k.disabled = true; visFeil('');
      try {
        await lagre();
        resultat = resultat ?? { lagret: liste };
        d.close();
        melding(sistFlettet ? 'Lagret (flettet med endringer fra en annen).' : 'Lagret.');
      } catch (e) { visFeil(e?.status != null ? feiltekst(e) : e.message); } finally { k.disabled = false; }
    },
  },
  el('div', { klasse: 'innhold' },
    el('h2', {}, `${SLAG[slag].navn} `, teller),
    el('p', { klasse: 'muted liten', tekst: [a.kunde_navn, adr, datoKort(a.start)].filter(Boolean).join(' · ') }),
    tilstand,
    el('div', { klasse: 'sjekkpunkter' }, ...punkter),
    felt.length ? el('div', { klasse: 'sjekkfelter' }, ...felt) : '',
    el('label', { for: 's-notat', tekst: 'Merknad' }), notat,
    bildeBoks({ kunde: a.kunde_id, avtale: a.id, kanLeggeInn: kanTaBilde(a, kanPlanlegge) }),
    hoppKnapp, hoppBoks, feil),
  el('div', { klasse: 'knapper' },
    knappPdf,
    el('button', { type: 'button', klasse: 'knapp lys', tekst: skriv ? 'Avbryt' : 'Lukk', onclick: () => lukk() }),
    knappLagre, knappFerdig));

  if (knappFerdig) {
    knappFerdig.addEventListener('click', async () => {
      visFeil('');
      const v = les();
      const m = sjekkVerdier(liste, v.verdier);
      if (m) { visFeil(m); return; }
      const mangler = ikkeKrysset(liste, v.svar);
      // Ikke alt krysset av: kryss av, eller skriv hvorfor (lagres som begrunnelse sammen med det som er krysset av).
      const allerede = liste.ferdig_tid && !liste.hoppet_over;
      if (mangler.length && !allerede) {
        visHopp(`${mangler.length} ${mangler.length === 1 ? 'punkt er' : 'punkter er'} ikke krysset av. Kryss av, eller skriv hvorfor:`);
        return;
      }
      knappFerdig.disabled = true;
      try {
        await lagre();
        liste = await fullforSjekkliste(a.id, slag, null);
        resultat = { ferdig: liste };
        d.close();
        melding(slag === 'sluttkontroll' ? 'Ferdig! Sluttkontrollen er lagret.' : 'Sjekklisten er fullført.');
      } catch (e) { visFeil(e?.status != null ? feiltekst(e) : e.message); } finally { knappFerdig.disabled = false; }
    });
  }

  async function lukk() {
    if (endret && skriv && !await bekreft('Forkaste endringene?', 'Det du har krysset av og skrevet, blir ikke lagret.', 'Forkast', 'Tilbake', { fare: true })) return;
    d.close();
  }

  return new Promise((ferdigLos) => {
    d.replaceChildren(skjema);
    d.oncancel = (e) => { if (endret && skriv) { e.preventDefault(); lukk(); } };
    d.addEventListener('close', () => ferdigLos(resultat), { once: true });
    oppdaterTeller();
    d.showModal();
  });
}

/** PDF av en utfylt liste. Kundens adresse hentes fersk (kan være endret siden avtalen). */
export async function gjorPdf(liste, a) {
  try {
    const k = await hentKunde(liste.kunde_id ?? a?.kunde_id).catch(() => null);
    const kunde = k ?? { navn: a?.kunde_navn, adresse: a?.kunde_adresse, postnr: a?.kunde_postnr, poststed: a?.kunde_poststed };
    const montor = visningsnavn(medlem(liste.ferdig_av ?? liste.montor_id ?? a?.montor_id));
    const data = pdfData({ ...liste, avtale_start: liste.avtale_start ?? a?.start?.toISOString?.() ?? a?.start }, kunde, montor, S.firma.firma_navn);
    const navn = `${slagNavnFil(liste.slag)}-${(kunde.navn || 'kunde').toLowerCase().replace(/[^a-z0-9æøå]+/g, '-').replace(/^-|-$/g, '')}-${data.dato}.pdf`;
    lastNedFil(sjekklistePdf(data, pdfUtseende()), navn);
  } catch (e) { melding(feiltekst(e), { feil: true }); }
}
const slagNavnFil = (slag) => (slag === 'befaring' ? 'befaring' : 'sluttkontroll');

/**
 * Sjekklistene til en kunde (kundekortet): dato, type, status, montør, begrunnelse når den er hoppet over, Vis og PDF.
 * Gir elementet; elementet.oppdater() henter på nytt.
 */
export function sjekklisteBoks(kundeId, avtaler, vedEndring) {
  if (!kanSe('sjekkliste')) return '';
  const innhold = el('div', { klasse: 'avtliste' });
  const boks = el('section', { klasse: 'sjekklisteboks' }, el('h3', { tekst: 'Sluttkontroller og sjekklister' }), innhold);
  const oppdater = async () => {
    let rader;
    try { rader = await hentSjekklister({ kunde: kundeId }); } catch (e) { innhold.replaceChildren(el('p', { klasse: 'muted', tekst: feiltekst(e) })); return; }
    innhold.replaceChildren(...(rader.length ? rader.map((l) => {
      const a = avtaler.find((x) => x.id === l.avtale_id);
      const st = status(l);
      return el('div', { klasse: 'linje sjekklinje', 'data-sjekkliste': l.id },
        el('div', {},
          el('b', { tekst: `${SLAG[l.slag]?.navn ?? 'Sjekkliste'} ${datoKort(new Date(l.avtale_start))}` }),
          el('span', { klasse: 'muted' }, el('span', { klasse: `chip status ${st === 'Utfylt' ? 'ok' : st === 'Hoppet over' || st === 'Med avvik' ? 'hoppet' : ''}`, tekst: st }),
            ` ${visningsnavn(medlem(l.ferdig_av ?? l.montor_id))}`),
          l.hoppet_over ? el('span', { klasse: 'begrunnelse', tekst: `Begrunnelse: ${l.begrunnelse}` }) : ''),
        el('div', { klasse: 'rad' },
          a ? el('button', { type: 'button', klasse: 'knapp lys', tekst: 'Vis', onclick: async () => { const r = await apneSjekkliste(a, l.slag); if (r) { oppdater(); vedEndring?.(); } } }) : '',
          l.ferdig_tid ? el('button', { type: 'button', klasse: 'knapp lys', 'data-pdf': l.id, tekst: 'PDF', onclick: () => gjorPdf(l, a) }) : ''));
    }) : [el('p', { klasse: 'muted liten', tekst: 'Ingen ennå.' })]));
  };
  boks.oppdater = oppdater;
  oppdater();
  return boks;
}
