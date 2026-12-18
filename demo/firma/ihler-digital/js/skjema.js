// Skjema (G4): utfylling på en avtale – ja/nei, tall og tekst, bilder per spørsmål («bilde påkrevd»), Lever.
// Lederen godkjenner eller sender tilbake (med hva som må rettes). Levert/godkjent kan ikke endres (serveren sier nei).
// Sluttkontroll/befaring har sin egen dialog (sjekkliste.js); her er de frie skjemaene firmaet lager selv.
import { $, el, vis as melding, feiltekst, bekreft, ikon, gjor, lastNedFil } from './ui.js';
import { S, kanSe, kanPlanlegge, erLeder, niva, medlem, visningsnavn, hentSkjemaer, hentSkjema, hentSkjemamaler, nyttSkjema, lagreSkjema, leverSkjema, godkjennSkjema, sendTilbakeSkjema, hentKunde, hentKontakt, hentFotoer } from './data.js';
import { bildeBoks, pdfBilder } from './bilder.js';
import { sjekklistePdf } from './pdf.js';
import { pdfUtseende } from './tema.js';
import { datoKort, klokke } from './tid.js';
import { sjekkVerdier, skjemaPdfData } from './sjekklogikk.js';

const nyIder = new Map(); // «avtale:mal» → id for skjemaet som lages
export const STATUS = { utkast: 'Utkast', levert: 'Levert', godkjent: 'Godkjent' };
const kanFylle = (a) => niva('sjekkliste') === 2 && (a.montor_id === S.firma?.medlem_id || kanPlanlegge(a.montor_id));
const statusChip = (s) => el('span', { klasse: `chip status-${s.status}`, 'data-status': s.status, tekst: STATUS[s.status] ?? s.status });

/** Mangler bilde på et spørsmål med «bilde påkrevd»? Gir tekstene. */
export const manglerBilde = (s) => s.punkter.filter((p) => p.bilde === true && !(s.bilder?.[p.id] > 0)).map((p) => p.tekst);

/**
 * Boks på avtalen: skjemaene (utenom sluttkontroll/befaring) med status, og «+ Skjema» for den som kan fylle ut.
 * Gir elementet (tomt og skjult når delen er av).
 */
export function skjemaBoks(avtale) {
  const boks = el('section', { klasse: 'skjemaboks', 'data-skjemaboks': avtale.id, hidden: true });
  if (!kanSe('sjekkliste')) return boks;
  const oppdater = async () => {
    let [liste, maler] = [[], []];
    try {
      [liste, maler] = await Promise.all([hentSkjemaer({ avtale: avtale.id }), kanFylle(avtale) ? hentSkjemamaler() : []]);
    } catch { return; } // firmaet har ikke skjema-delen på serveren ennå
    liste = liste.filter((s) => !s.slag);
    maler = maler.filter((m) => !m.slag && m.aktiv);
    boks.hidden = !liste.length && !maler.length;
    const velg = maler.length ? el('select', { 'aria-label': 'Velg skjema', 'data-velg-skjema': '' },
      el('option', { value: '', tekst: '+ Skjema …' }), ...maler.map((m) => el('option', { value: m.id, tekst: m.navn }))) : '';
    if (velg) {
      velg.addEventListener('change', async () => {
        const id = velg.value; velg.value = '';
        if (!id) return;
        // Fast id til det lykkes: nytt trykk etter nettbrudd gir det samme skjemaet, aldri to (jobb 1500).
        const nokkel = `${avtale.id}:${id}`;
        if (!nyIder.has(nokkel)) nyIder.set(nokkel, crypto.randomUUID());
        try { const s = await nyttSkjema(avtale.id, id, { id: nyIder.get(nokkel) }); nyIder.delete(nokkel); await apneSkjema(s, avtale); oppdater(); } catch (e) { melding(feiltekst(e), { feil: true }); }
      });
    }
    boks.replaceChildren(
      el('h3', { tekst: liste.length ? `Skjema (${liste.length})` : 'Skjema' }),
      ...liste.map((s) => el('button', { type: 'button', klasse: 'skjemarad', 'data-skjema': s.id, onclick: () => gjor(async () => { await apneSkjema(s, avtale); oppdater(); }) },
        ikon('sjekk'), el('span', { klasse: 'navn', tekst: s.navn }), statusChip(s))),
      velg);
  };
  boks.oppdater = oppdater;
  oppdater();
  return boks;
}

/** PDF av et levert/godkjent skjema: kunden, firmaets kontaktinfo og bildene i skjemaet (inntil 6) hentes ferskt; feiler noe, uten. */
async function skjemaPdf(s, a) {
  try {
    const [k, kontakt, fotoer] = await Promise.all([
      hentKunde(s.kunde_id ?? a?.kunde_id).catch(() => null),
      hentKontakt().catch(() => ({})),
      kanSe('bilder') ? hentFotoer({ skjema: s.id }).catch(() => []) : [],
    ]);
    const bilder = await pdfBilder((fotoer ?? []).filter((f) => f.skjema_id === s.id), 6).catch(() => []);
    const kunde = k ?? { navn: s.kunde_navn ?? a?.kunde_navn };
    const data = skjemaPdfData(s, kunde, visningsnavn(medlem(s.levert_av ?? s.montor_id ?? a?.montor_id)), S.firma.firma_navn, { kontakt, bilder });
    const del = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9æøå]+/g, '-').replace(/^-|-$/g, '');
    lastNedFil(sjekklistePdf(data, pdfUtseende()), `${del(s.navn) || 'skjema'}-${del(kunde.navn) || 'kunde'}-${data.dato || data.utfylt || 'levert'}.pdf`);
  } catch (e) { melding(feiltekst(e), { feil: true }); }
}

/** Åpner skjemaet. Gir den siste versjonen når dialogen lukkes. */
export async function apneSkjema(rad, avtale = null) {
  let s = await hentSkjema(rad.id) ?? rad;
  const a = avtale ?? { id: s.avtale_id, montor_id: s.montor_id, kunde_id: s.kunde_id, kunde_navn: s.kunde_navn, start: s.avtale_start };
  const d = $('dialog-sjekk');
  d.dataset.tilbake = 'selv'; // tilbake-knappen (tilbake.js): skjemaet spør selv («Lukke uten å lagre?»)
  return new Promise((ferdig) => {
    let endret = false;
    const tegn = () => {
      const skriv = s.status === 'utkast' && kanFylle(a);
      const leder = erLeder() && niva('sjekkliste') === 2;
      const feil = el('p', { klasse: 'feiltekst', role: 'alert', hidden: true });
      // Feilen vises i skjemaet og som melding nederst (på mobil kan den ellers ligge bak knapperaden).
      const visFeil = (t) => { feil.textContent = t; feil.hidden = !t; if (t) { feil.scrollIntoView({ block: 'center' }); melding(t, { feil: true, ms: 8000 }); } };
      const merker = new Map();
      const merk = (p) => {
        const n = s.bilder?.[p.id] ?? 0;
        const c = merker.get(p.id) ?? el('span', { 'data-pakrevd': p.id });
        c.className = `chip ${n ? 'ok' : 'mangler'}`;
        c.textContent = n ? `Bilde ✓ (${n})` : 'Bilde påkrevd';
        merker.set(p.id, c);
        return c;
      };
      // Nytt/skjult bilde: bare tellingen oppdateres (ulagrede svar i skjemaet blir stående).
      const pakrevde = s.punkter.filter((p) => p.bilde === true);
      const teller = el('span', { klasse: 'chip', 'data-bildeteller': '' });
      const tell = () => {
        const n = pakrevde.filter((p) => s.bilder?.[p.id] > 0).length;
        teller.textContent = `Bilder: ${n} av ${pakrevde.length} påkrevd`;
        teller.className = `chip ${n === pakrevde.length ? 'ok' : 'mangler'}`;
      };
      const bilderEndret = async () => { try { s.bilder = (await hentSkjema(s.id)).bilder; for (const p of pakrevde) merk(p); tell(); } catch { /* */ } };
      tell();
      const punkter = s.punkter.map((p) => el('div', { klasse: 'skjemapunkt', 'data-skjemapunkt': p.id },
        el('label', { klasse: 'sjekkpunkt' },
          el('input', { type: 'checkbox', 'data-punkt': p.id, checked: s.svar?.[p.id] === true, disabled: !skriv }),
          el('span', { tekst: p.tekst }),
          p.bilde ? merk(p) : ''),
        // Bildeknapper bare der bilde kreves (kortere skjema); andre bilder legges i den felles boksen nederst.
        p.bilde ? bildeBoks({ kunde: s.kunde_id, avtale: s.avtale_id, skjema: s.id, punkt: p.id, kanLeggeInn: skriv, tittel: 'Bilder', skjulTom: !skriv,
          vedEndring: bilderEndret }) : ''));
      const felt = s.felt.map((f) => el('div', { klasse: 'sjekkfelt' },
        el('label', { for: `sf-${f.id}`, tekst: f.enhet ? `${f.navn} (${f.enhet})` : f.navn }),
        el('input', { id: `sf-${f.id}`, 'data-felt': f.id, verdi: s.verdier?.[f.id] ?? '', disabled: !skriv, autocomplete: 'off', maxlength: 200,
          enterkeyhint: 'done', ...(f.type === 'tall' ? { inputmode: 'decimal' } : {}) })));
      const notat = el('textarea', { id: 'sf-notat', rows: 3, maxlength: 2000, verdi: s.notat ?? '', disabled: !skriv, 'aria-label': 'Merknad' });
      const les = (form) => ({
        svar: Object.fromEntries([...form.querySelectorAll('[data-punkt]')].map((i) => [i.dataset.punkt, i.checked])),
        verdier: Object.fromEntries([...form.querySelectorAll('[data-felt]')].map((i) => [i.dataset.felt, i.value.trim()])),
        notat: notat.value,
      });
      const lagre = async (form) => {
        const v = les(form);
        const m = sjekkVerdier(s, v.verdier);
        if (m) throw new Error(m);
        // Bare det som er endret.
        const svar = Object.fromEntries(Object.entries(v.svar).filter(([k, x]) => x !== (s.svar?.[k] === true)));
        const verdier = Object.fromEntries(Object.entries(v.verdier).filter(([k, x]) => x !== (s.verdier?.[k] ?? '')));
        const kropp = { ...(Object.keys(svar).length ? { svar } : {}), ...(Object.keys(verdier).length ? { verdier } : {}), ...(v.notat !== (s.notat ?? '') ? { notat: v.notat } : {}) };
        if (Object.keys(kropp).length) s = await lagreSkjema(s, kropp);
        endret = false;
      };
      const levertTekst = s.levert_tid ? `Levert ${datoKort(new Date(s.levert_tid))} ${klokke(new Date(s.levert_tid))} av ${visningsnavn(medlem(s.levert_av))}` : '';
      const tilstand = s.status === 'godkjent' ? el('p', { klasse: 'info ok-info', tekst: `${levertTekst}. Godkjent ${datoKort(new Date(s.godkjent_tid))} av ${visningsnavn(medlem(s.godkjent_av))}.` })
        : s.status === 'levert' ? el('p', { klasse: 'info', tekst: `${levertTekst}. Venter på godkjenning.` })
          : s.tilbake_grunn ? el('p', { klasse: 'varsel', 'data-tilbake': '', tekst: `Sendt tilbake: ${s.tilbake_grunn}` }) : '';

      const knapper = el('div', { klasse: 'knapper skjemaknapper' },
        el('button', { type: 'button', klasse: 'knapp lys', tekst: skriv ? 'Avbryt' : 'Lukk', onclick: () => d.close() }),
        skriv ? el('button', { type: 'submit', klasse: 'knapp lys', id: 'sf-lagre', tekst: 'Lagre' }) : '',
        skriv ? el('button', { type: 'button', klasse: `knapp ${leder ? 'lys' : 'gronn'}`, id: 'sf-lever' }, ikon('hake'), 'Lever') : '',
        // Jobb 1877 (W12): lederen som leverer eget skjema godkjenner det i samme trykk (loggen viser levert av og godkjent av).
        skriv && leder ? el('button', { type: 'button', klasse: 'knapp gronn', id: 'sf-lever-godkjenn' }, ikon('hake'), 'Lever og godkjenn') : '',
        leder && s.status !== 'utkast' ? el('button', { type: 'button', klasse: 'knapp lys', id: 'sf-tilbake', tekst: 'Send tilbake' }) : '',
        leder && s.status === 'levert' ? el('button', { type: 'button', klasse: 'knapp gronn', id: 'sf-godkjenn' }, ikon('hake'), 'Godkjenn') : '',
        // Levert/godkjent: PDF til kunden (jobb 1847, f.eks. måleresultatet). Utkast har ingen – det er ikke ferdig.
        s.status !== 'utkast' ? el('button', { type: 'button', klasse: 'knapp lys', id: 'sf-pdf', tekst: 'PDF', onclick: () => skjemaPdf(s, a) }) : '');

      const form = el('form', {
        novalidate: true, klasse: 'skjemadialog',
        oninput: (ev) => { if (ev.target.type !== 'file') endret = true; },
        onsubmit: async (ev) => {
          ev.preventDefault();
          const k = ev.submitter; if (k) k.disabled = true; visFeil('');
          try { await lagre(form); d.close(); melding('Lagret.'); } catch (e) { visFeil(e?.status != null ? feiltekst(e) : e.message); } finally { if (k) k.disabled = false; }
        },
      },
      el('div', { klasse: 'innhold' },
        el('h2', {}, `${s.navn} `, statusChip(s)),
        pakrevde.length && s.status === 'utkast' ? el('p', {}, teller) : '',
        el('p', { klasse: 'muted liten', tekst: [s.kunde_navn ?? a.kunde_navn, s.avtale_start ? datoKort(new Date(s.avtale_start)) : ''].filter(Boolean).join(' · ') }),
        tilstand,
        el('div', { klasse: 'sjekkpunkter' }, ...punkter),
        felt.length ? el('div', { klasse: 'sjekkfelter' }, ...felt) : '',
        el('label', { for: 'sf-notat', tekst: 'Merknad' }), notat,
        bildeBoks({ kunde: s.kunde_id, avtale: s.avtale_id, skjema: s.id, kanLeggeInn: skriv, tittel: 'Andre bilder', skjulTom: !skriv }),
        feil),
      knapper);

      const levere = async (ev, ogGodkjenn) => {
        const k = ev.currentTarget; k.disabled = true; visFeil('');
        try {
          await lagre(form);
          const mangler = manglerBilde(s);
          if (mangler.length) {
            // Vis det ved spørsmålet: marker de som mangler og bla til det første.
            for (const p of pakrevde) form.querySelector(`[data-skjemapunkt="${p.id}"]`)?.classList.toggle('mangler-bilde', !(s.bilder?.[p.id] > 0));
            visFeil(`Ta bilde før du leverer: «${mangler.join('», «')}».`);
            form.querySelector('.mangler-bilde')?.scrollIntoView({ block: 'center' });
            return;
          }
          s = await leverSkjema(s.id);
          if (ogGodkjenn) {
            // Levert står fast selv om godkjenningen skulle feile: da er det bare «Godkjenn» som gjenstår.
            try { s = await godkjennSkjema(s.id); d.close(); melding('Levert og godkjent.'); } catch (e) { d.close(); melding(`Levert, men ikke godkjent: ${feiltekst(e)}`, { feil: true }); }
            return;
          }
          d.close(); melding('Levert. Lederen får det til godkjenning.');
        } catch (e) { visFeil(e?.status != null ? feiltekst(e) : e.message); } finally { k.disabled = false; }
      };
      form.querySelector('#sf-lever')?.addEventListener('click', (ev) => levere(ev, false));
      form.querySelector('#sf-lever-godkjenn')?.addEventListener('click', (ev) => levere(ev, true));
      form.querySelector('#sf-godkjenn')?.addEventListener('click', async (ev) => {
        const k = ev.currentTarget; k.disabled = true; visFeil('');
        try { s = await godkjennSkjema(s.id); d.close(); melding('Godkjent.'); } catch (e) { visFeil(feiltekst(e)); } finally { k.disabled = false; }
      });
      form.querySelector('#sf-tilbake')?.addEventListener('click', () => {
        const grunn = el('textarea', { id: 'sf-grunn', rows: 3, maxlength: 1000, placeholder: 'Hva må rettes?', 'aria-label': 'Hva må rettes' });
        const boks = el('div', { klasse: 'hoppboks' }, el('label', { for: 'sf-grunn', tekst: 'Hva må rettes?' }), grunn,
          el('button', { type: 'button', klasse: 'knapp fare', id: 'sf-tilbake-bekreft', tekst: 'Send tilbake',
            onclick: async (ev) => {
              if (grunn.value.trim().length < 3) { visFeil('Skriv hva som må rettes.'); grunn.focus(); return; }
              const k = ev.currentTarget; k.disabled = true;
              try { s = await sendTilbakeSkjema(s.id, grunn.value.trim()); d.close(); melding('Sendt tilbake.'); } catch (e) { visFeil(feiltekst(e)); } finally { k.disabled = false; }
            } }));
        feil.before(boks); grunn.focus();
      });
      form.vaktUlagret = () => endret; // jobb 1405: felles vakt (beforeunload, ny versjon, logg ut)
      return form;
    };
    d.replaceChildren(tegn());
    // Esc / tilbake-gest: stopp lukkingen med en gang, spør, og lukk selv hvis svaret er ja.
    const lukk = (ev) => {
      if (!endret) return;
      ev.preventDefault();
      bekreft('Lukke uten å lagre?', 'Endringene blir ikke lagret.', 'Lukk', 'Tilbake').then((ja) => { if (ja) { endret = false; d.close(); } else if (!d.open) d.showModal(); });
    };
    d.addEventListener('cancel', lukk);
    d.addEventListener('close', () => { d.removeEventListener('cancel', lukk); ferdig(s); }, { once: true });
    d.showModal();
  });
}

/** Lederens liste: skjema som venter på godkjenning. Gir elementet (tomt når ingen). */
export async function tilGodkjenning(vedEndring) {
  const boks = el('section', { klasse: 'kort godkjenning', 'data-til-godkjenning': '' });
  if (!erLeder() || niva('sjekkliste') < 2) return boks;
  let liste = [];
  try { liste = await hentSkjemaer({ status: 'levert' }); } catch { return boks; }
  if (!liste.length) { boks.hidden = true; return boks; }
  boks.append(el('h2', { tekst: `Til godkjenning (${liste.length})` }),
    ...liste.map((s) => el('button', { type: 'button', klasse: 'skjemarad', 'data-skjema': s.id, onclick: () => gjor(async () => { await apneSkjema(s); vedEndring?.(); }) },
      el('span', { klasse: 'navn', tekst: `${s.navn} · ${s.kunde_navn ?? ''}` }),
      el('span', { klasse: 'muted liten', tekst: `${datoKort(new Date(s.levert_tid))} · ${visningsnavn(medlem(s.levert_av))}` }), statusChip(s))));
  return boks;
}
