// Fravær og fridager (jobb 1596): «Fravær og fri» i menyen (mitt kommende fravær, og alles for lederen) og dialogen for å legge
// inn, endre og slette. Den ansatte styrer sitt eget, lederen alles. Andre ser bare «Borte» i kalenderen (serveren sender ikke
// type eller merknad til dem). Uten nett: dialogen blir stående og lagrer selv når nettet er tilbake (utboks.js), som avtalene.
// Bare når delen «fravaer» er på for firmaet (av som standard).
import { $, el, vis as melding, feiltekst, bekreft } from './ui.js';
import { S, erLeder, personer, medlem, visningsnavn, fravaerPa, hentFravaerOppsett, hentFravaer, lagreFravaer, slettFravaer, kanEndreFravaer } from './data.js';
import { lagreMedNett, VENT_TEKST } from './utboks.js';
import { typeNavn, periodeTekst, tidFraSkjema, endredeFelt } from './fravaerlogikk.js';
import { dagStart, pluss, isoDag, klokke } from './tid.js';

export { fravaerPa };
const MERKNAD_HJELP = 'Valgfri. Bare du og lederen ser den. Ikke skriv noe om helse eller sykdom her.';
const ANDRE_SER = 'Andre i firmaet ser bare at du er borte.';

/**
 * Dialogen for nytt eller endret fravær. fravaer = raden (endre) eller null (nytt). forslag = { medlem_id, dag }.
 * Gir Promise med { lagret } | { slettet } | null.
 */
export async function fravaerDialog({ fravaer = null, forslag = {} } = {}) {
  const d = $('dialog-fravaer');
  if (!d) return null;
  const { typer } = await hentFravaerOppsett();
  const leder = erLeder();
  const meg = S.firma.medlem_id;
  return new Promise((ferdig) => {
    let resultat = null;
    const avbryt = new AbortController();
    const nyId = crypto.randomUUID();
    const start0 = fravaer?.start ?? forslag.dag ?? dagStart(new Date());
    const hel0 = fravaer ? fravaer.hele_dag : true;
    let type = fravaer?.type ?? (typer.find((t) => t.nokkel === 'fri') ?? typer[0])?.nokkel;

    const hvem = el('select', { id: 'fr-hvem' });
    const valgbare = leder ? personer().filter((m) => m.status !== 'fjernet') : [medlem(meg) ?? { id: meg, navn: S.firma.navn ?? 'Meg', epost: '' }];
    const hvem0 = fravaer?.medlem_id ?? (valgbare.some((m) => m.id === forslag.medlem_id) ? forslag.medlem_id : meg);
    const liste = [...valgbare];
    if (hvem0 && !liste.some((m) => m.id === hvem0)) liste.push(medlem(hvem0) ?? { id: hvem0, navn: 'Ukjent', epost: '' });
    hvem.replaceChildren(...liste.map((m) => el('option', { value: m.id, tekst: m.id === meg ? `${visningsnavn(m)} (meg)` : visningsnavn(m), selected: m.id === hvem0 })));

    const typeBoks = el('div', { klasse: 'typevalg fravaer-typer', role: 'group', 'aria-label': 'Type' });
    const tegnTyper = () => {
      const vis = typer.some((t) => t.nokkel === type) || !type ? typer : [...typer, { nokkel: type, navn: typeNavn(fravaer, typer) }];
      typeBoks.replaceChildren(...vis.map((t) => el('button', {
        type: 'button', 'aria-pressed': String(t.nokkel === type), 'data-fravaerstype': t.nokkel, tekst: t.navn,
        onclick: () => { type = t.nokkel; tegnTyper(); },
      })));
    };
    tegnTyper();

    const hel = el('input', { id: 'fr-hel', type: 'checkbox', checked: hel0 });
    const fraDato = el('input', { id: 'fr-fra-dato', type: 'date', required: true, verdi: fravaer?.hele_dag ? fravaer.fra : isoDag(start0) });
    const tilDato = el('input', { id: 'fr-til-dato', type: 'date', required: true, verdi: fravaer?.hele_dag ? fravaer.til : isoDag(start0) });
    const dato = el('input', { id: 'fr-dato', type: 'date', required: true, verdi: isoDag(start0) });
    const fraKl = el('input', { id: 'fr-fra-kl', type: 'time', step: 900, verdi: fravaer && !fravaer.hele_dag ? klokke(fravaer.start) : '08:00' });
    const tilKl = el('input', { id: 'fr-til-kl', type: 'time', step: 900, verdi: fravaer && !fravaer.hele_dag ? klokke(fravaer.slutt) : '12:00' });
    // Til-dagen følger med når fra-dagen flyttes forbi den.
    fraDato.addEventListener('change', () => { if (!tilDato.value || tilDato.value < fraDato.value) tilDato.value = fraDato.value; });
    const dager = el('div', { klasse: 'to-felt' },
      el('div', {}, el('label', { for: 'fr-fra-dato', tekst: 'Fra og med' }), fraDato),
      el('div', {}, el('label', { for: 'fr-til-dato', tekst: 'Til og med' }), tilDato));
    const timer = el('div', { klasse: 'tre-felt fravaer-timer' },
      el('div', {}, el('label', { for: 'fr-dato', tekst: 'Dag' }), dato),
      el('div', {}, el('label', { for: 'fr-fra-kl', tekst: 'Fra' }), fraKl),
      el('div', {}, el('label', { for: 'fr-til-kl', tekst: 'Til' }), tilKl));
    const visTid = () => { dager.hidden = !hel.checked; timer.hidden = hel.checked; };
    hel.addEventListener('change', visTid);
    visTid();

    const merknad = el('textarea', { id: 'fr-merknad', maxlength: 300, rows: 2, verdi: fravaer?.merknad ?? '', 'aria-describedby': 'fr-merknad-hjelp' });
    const venter = el('p', { klasse: 'sjekktale', role: 'status', hidden: true, tekst: VENT_TEKST });
    const feil = el('p', { klasse: 'feiltekst', role: 'alert', hidden: true });
    const visFeil = (t) => { feil.textContent = t; feil.hidden = false; feil.scrollIntoView?.({ block: 'nearest' }); };

    const slett = fravaer ? el('button', {
      type: 'button', klasse: 'lenke fare-lenke', id: 'fr-slett', tekst: 'Slett fraværet',
      onclick: async () => {
        if (!await bekreft('Slette fraværet?', `${typeNavn(fravaer, typer)} ${periodeTekst(fravaer)}`, 'Slett', 'Avbryt', { fare: true })) return;
        try { await slettFravaer(fravaer); resultat = { slettet: fravaer }; d.close(); melding('Fraværet er slettet.'); } catch (e) { visFeil(feiltekst(e)); }
      },
    }) : '';

    const skjema = el('form', {
      novalidate: true,
      onsubmit: async (ev) => {
        ev.preventDefault();
        feil.hidden = true;
        if (!type) { visFeil('Velg type.'); return; }
        const t0 = tidFraSkjema({ hele_dag: hel.checked, fraDato: fraDato.value, tilDato: tilDato.value, dato: dato.value, fraKl: fraKl.value, tilKl: tilKl.value });
        if (t0.feil) { visFeil(t0.feil); return; }
        const knapp = ev.submitter ?? skjema.querySelector('[type=submit]');
        knapp.disabled = true;
        try {
          const svar = await lagreMedNett(async () => {
            const t = tidFraSkjema({ hele_dag: hel.checked, fraDato: fraDato.value, tilDato: tilDato.value, dato: dato.value, fraKl: fraKl.value, tilKl: tilKl.value });
            if (t.feil) throw new Error(t.feil);
            const felt = endredeFelt(fravaer, { medlem_id: hvem.value, type, merknad: merknad.value, ...t });
            if (fravaer && !Object.keys(felt).length) return { ingen: true };
            return { lagret: await lagreFravaer(fravaer, felt, { id: nyId }) };
          }, { signal: avbryt.signal, vedVent: () => { venter.hidden = false; } });
          if (svar.ingen) { d.close(); return; }
          resultat = svar;
          d.close();
          melding(fravaer ? 'Fraværet er endret.' : 'Fraværet er lagt inn.');
        } catch (e) {
          if (!e.avbrutt) visFeil(feiltekst(e));
        } finally { knapp.disabled = false; venter.hidden = true; }
      },
    },
    el('div', { klasse: 'innhold fravaer' },
      el('h2', { tekst: fravaer ? 'Fravær' : 'Legg inn fravær' }),
      leder ? [el('label', { for: 'fr-hvem', tekst: 'Hvem' }), hvem] : '',
      el('label', { tekst: 'Type' }), typeBoks,
      el('label', { klasse: 'fravaer-hel', for: 'fr-hel' }, hel, 'Hele dager'),
      dager, timer,
      el('label', { for: 'fr-merknad', tekst: 'Merknad' }), merknad,
      el('p', { klasse: 'muted liten', id: 'fr-merknad-hjelp', tekst: MERKNAD_HJELP }),
      el('p', { klasse: 'muted liten', tekst: ANDRE_SER }),
      venter, feil, slett),
    el('div', { klasse: 'knapper' },
      el('button', { type: 'button', klasse: 'knapp lys', tekst: 'Avbryt', onclick: () => d.close() }),
      el('button', { type: 'submit', klasse: 'knapp gul lagre', tekst: 'Lagre' })));

    d.replaceChildren(skjema);
    d.addEventListener('close', () => { avbryt.abort(); d.replaceChildren(); ferdig(resultat); }, { once: true });
    d.showModal();
  });
}

/** «Fravær og fri» fra menyen: kommende fravær (mitt; lederen ser alle), med «Legg inn fravær». vedEndring() etter lagring. */
export async function fravaerListe({ vedEndring = null } = {}) {
  const d = $('dialog-fravaerliste');
  if (!d) return;
  const { typer } = await hentFravaerOppsett();
  const leder = erLeder();
  const meg = S.firma.medlem_id;
  const fra = dagStart(new Date());
  let rader = [];
  const last = async () => {
    rader = (await hentFravaer(fra, pluss(fra, 365))).filter((f) => leder || f.medlem_id === meg);
  };
  const apne = async (opt) => {
    const r = await fravaerDialog(opt);
    if (!r) return;
    await last(); tegn();
    vedEndring?.();
  };
  const tegn = () => {
    const linjer = rader.map((f) => el('li', {},
      el('button', {
        type: 'button', klasse: 'fravaer-rad', 'data-fravaer': f.id, disabled: !kanEndreFravaer(f),
        onclick: () => apne({ fravaer: f }),
      },
      el('b', { tekst: typeNavn(f, typer) }),
      el('span', { tekst: periodeTekst(f) }),
      leder && f.medlem_id !== meg ? el('span', { klasse: 'muted', tekst: visningsnavn(medlem(f.medlem_id)) }) : '',
      f.merknad ? el('span', { klasse: 'muted liten', tekst: f.merknad }) : '')));
    d.replaceChildren(
      el('div', { klasse: 'innhold fravaerliste' },
        el('h2', { tekst: 'Fravær og fri' }),
        el('p', { tekst: leder ? 'Ferie, fridager og annet fravær for alle i firmaet. Kalenderen viser det, og du får beskjed hvis du legger en jobb på en dag noen er borte.' : 'Legg inn ferie, fridager og annet fravær. Kalenderen viser det, og kontoret får beskjed hvis de legger en jobb på en dag du er borte.' }),
        el('button', { type: 'button', klasse: 'knapp gul', id: 'fr-ny', tekst: 'Legg inn fravær', onclick: () => apne({}) }),
        linjer.length ? el('ul', { klasse: 'fravaer-liste' }, ...linjer) : el('p', { klasse: 'muted', tekst: leder ? 'Ingen har lagt inn fravær framover.' : 'Du har ikke lagt inn noe fravær framover.' }),
        el('p', { klasse: 'muted liten', tekst: `${ANDRE_SER.replace('du', leder ? 'den ansatte' : 'du')} Typen og merknaden ser bare den det gjelder og lederen.` })),
      el('div', { klasse: 'knapper' }, el('button', { type: 'button', klasse: 'knapp lys', tekst: 'Lukk', onclick: () => d.close() })));
  };
  await last();
  tegn();
  d.addEventListener('close', () => { d.replaceChildren(); }, { once: true });
  if (!d.open) d.showModal();
}
