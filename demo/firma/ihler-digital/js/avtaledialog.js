// Dialogen for ny avtale / endre avtale (kunde, type, dag, tid, varighet, montør, notat) med varsel om dobbeltbooking.
import { $, el, vis, feiltekst, bekreft, erIos, erMac, erAndroid, debounce, ikon, gjor } from './ui.js';
import { poststedFor } from './taleretting.js';
import { fyllPoststed } from './adresselogikk.js';
import { standardType, arbeidsType, typeIkon, utforerSmaa } from './typer.js';
import { TYPER, TYPE_REKKE, isoDag, fraIsoDag, klokke, tilMin, vedMin, minutter, tidsrom, finnKonflikt, varighetTekst, kartLenke, fullAdresse, dagStart, pluss, datoKort, forslagForTilbud, nesteHeleTime } from './tid.js';
import { ferdigKnappTrykket, apneSjekkliste, slagForAvtale, ferdigTekst } from './sjekkliste.js';
import { bildeBoks, kanTaBilde } from './bilder.js';
import { SLAG } from './sjekklogikk.js';
import { skjemaBoks } from './skjema.js';
import { tripletexKnapp } from './regnskap.js';
import { S, erUtforer, kanSkrive, erPlanlegger, kanPlanlegge, planbare, medlem, visningsnavn, hentKunder, lagreKunde, hentAvtaler, lagreAvtale, slettAvtale, Dobbeltbooking, tilbudIKalender, hentTilbud, fravaerPa, hentFravaer, hentFravaerOppsett, fravaerTyper } from './data.js';
import { borteVed, typeNavn, periodeTekst } from './fravaerlogikk.js';
import { lagreMedNett, VENT_TEKST } from './utboks.js';
import { jobbNotatBoks } from './notat.js';

const VARIGHETER = [15, 30, 45, 60, 90, 120, 180, 240, 300, 360, 420, 480];

/** «Jonas Rud har Berg 09:00–10:00 (tir 8. des)» */
export function konfliktTekst(montorId, annen) {
  const d = annen.start;
  const dag = dagStart(d).getTime() === dagStart(new Date()).getTime() ? '' : ` (${datoKort(d)})`;
  return `${visningsnavn(medlem(montorId))} har ${annen.kunde_navn ?? 'en avtale'} ${tidsrom(annen.start, annen.slutt)}${dag}.`;
}

/**
 * Lagrer og spør ved dobbeltbooking («Lagre likevel»). Gir lagret avtale, eller null hvis brukeren avbrøt.
 */
export async function lagreMedSjekk(gammel, felt, { id = null, varsletId = null } = {}) {
  try {
    return await lagreAvtale(gammel, felt, { id });
  } catch (e) {
    if (!(e instanceof Dobbeltbooking)) throw e;
    const montor = felt.montor_id ?? gammel?.montor_id;
    // Dialogen har allerede vist varselet om akkurat denne avtalen, og knappen sa «Lagre likevel»: ikke spør en gang til (jobb 1407).
    const ja = (varsletId && e.annen?.id === varsletId) || await bekreft('Dobbeltbooking', konfliktTekst(montor, e.annen), 'Lagre likevel', 'Avbryt');
    if (!ja) return null;
    return lagreAvtale(gammel, felt, { tillat: true, id });
  }
}

/**
 * Åpner dialogen. avtale = eksisterende (eller null for ny). forslag = { kunde, montor_id, start } for ny.
 * Gir Promise med { lagret } | { slettet } | { ferdig } | null (lukket uten endring).
 */
export function apneAvtale({ avtale = null, forslag = {} } = {}) {
  return new Promise((ferdigLos) => {
    const d = $('dialog-avtale');
    const skriv = avtale ? kanPlanlegge(avtale.montor_id) : erPlanlegger();
    const egen = avtale && avtale.montor_id === S.firma.medlem_id;
    let resultat = null;
    let kunde = avtale ? { id: avtale.kunde_id, navn: avtale.kunde_navn, adresse: avtale.kunde_adresse, postnr: avtale.kunde_postnr, poststed: avtale.kunde_poststed, telefon: avtale.kunde_telefon } : (forslag.kunde ?? null);
    let nyKunde = null; // { navn } når en ny kunde lages i dialogen
    let type = avtale?.type ?? forslag.type ?? standardType();
    const start0 = avtale?.start ?? forslag.start ?? nesteHeleTime();
    const varighet0 = avtale ? Math.round((avtale.slutt - avtale.start) / 60000) : (forslag.varighet ?? TYPER[type]?.min ?? 60);
    let varighetRort = !!avtale || !!forslag.varighet;

    // ---- felt
    const kundeBoks = el('div', { klasse: 'kundevalg' });
    const typeBoks = el('div', { klasse: 'typevalg', role: 'group', 'aria-label': 'Type' });
    const dag = el('input', { id: 'a-dag', type: 'date', required: true, verdi: isoDag(start0), disabled: !skriv });
    const fra = el('input', { id: 'a-fra', type: 'time', step: 900, required: true, verdi: klokke(start0), disabled: !skriv });
    const varighet = el('select', { id: 'a-varighet', disabled: !skriv });
    const montor = el('select', { id: 'a-montor', required: true, disabled: !skriv });
    const notat = el('textarea', { id: 'a-notat', maxlength: 2000, rows: 2, disabled: !skriv, verdi: avtale?.notat ?? forslag.notat ?? '' });
    const varsel = el('div', { klasse: 'varsel', role: 'alert', hidden: true });
    // Fravær (jobb 1596): den ansatte er borte da – advarsel, ikke sperre.
    const borteVarsel = el('div', { klasse: 'varsel borte-varsel', id: 'a-borte', role: 'status', hidden: true });
    const venter = el('p', { klasse: 'sjekktale', role: 'status', id: 'avtale-venter', hidden: true, tekst: VENT_TEKST });
    const avbryt = new AbortController();
    const nyKundeId = crypto.randomUUID(); const nyAvtaleId = crypto.randomUUID();
    const feil = el('p', { klasse: 'feiltekst', role: 'alert', hidden: true });

    const fyllVarighet = (min) => {
      const liste = [...new Set([...VARIGHETER, min])].sort((a, b) => a - b);
      varighet.replaceChildren(...liste.map((m) => el('option', { value: m, tekst: varighetTekst(m), selected: m === min })));
    };
    fyllVarighet(varighet0);
    varighet.addEventListener('change', () => { varighetRort = true; sjekkKonflikt(); });

    const valgbare = planbare();
    const montorId0 = avtale?.montor_id ?? (valgbare.some((m) => m.id === forslag.montor_id) ? forslag.montor_id : valgbare[0]?.id) ?? '';
    const ider = new Set(valgbare.map((m) => m.id));
    const liste = [...valgbare];
    if (montorId0 && !ider.has(montorId0) && medlem(montorId0)) liste.push(medlem(montorId0));
    montor.replaceChildren(...liste.map((m) => el('option', { value: m.id, tekst: visningsnavn(m) + (m.status === 'fjernet' ? ' (fjernet)' : ''), selected: m.id === montorId0 })));
    if (!liste.length) montor.append(el('option', { value: '', tekst: 'Ingen å velge' }));

    // Firmaets synlige typer; en avtale med en type som senere er skjult, viser sin egen type i tillegg.
    const tegnTyper = () => typeBoks.replaceChildren(...(TYPE_REKKE.includes(type) || !TYPER[type] ? TYPE_REKKE : [...TYPE_REKKE, type]).map((t) => el('button', {
      type: 'button', 'aria-pressed': String(t === type), disabled: !skriv, 'data-type': t,
      onclick: () => {
        type = t;
        if (!varighetRort) fyllVarighet(TYPER[t].min);
        tegnTyper(); sjekkKonflikt();
      },
    }, ikon(typeIkon(t)), TYPER[t].navn)));
    tegnTyper();

    // ---- kunde
    const tegnKunde = () => {
      if (kunde) {
        kundeBoks.replaceChildren(el('div', { klasse: 'valgt-kunde' },
          el('div', {}, el('b', { tekst: kunde.navn }), el('span', { klasse: 'muted liten', tekst: fullAdresse(kunde) })),
          skriv ? el('button', { type: 'button', klasse: 'knapp lys', tekst: 'Bytt', onclick: () => { kunde = null; nyKunde = null; tegnKunde(); kundeBoks.querySelector('input')?.focus(); } }) : ''));
        return;
      }
      if (nyKunde) {
        const f = (id, lbl, attr = {}) => [el('label', { for: id, tekst: lbl }), el('input', { id, ...attr })];
        kundeBoks.replaceChildren(
          el('div', { klasse: 'valgt-kunde' }, el('div', {}, el('b', { tekst: 'Ny kunde' })),
            el('button', { type: 'button', klasse: 'knapp lys', tekst: 'Bytt', onclick: () => { nyKunde = null; tegnKunde(); } })),
          ...f('nk-navn', 'Navn', { required: true, maxlength: 160, verdi: nyKunde.navn, autocomplete: 'off' }),
          ...f('nk-adresse', 'Adresse', { maxlength: 200, autocomplete: 'off' }),
          el('div', { klasse: 'to-felt' },
            el('div', {}, ...f('nk-postnr', 'Postnr', { inputmode: 'numeric', maxlength: 4, pattern: '[0-9]{4}', autocomplete: 'off' })),
            el('div', {}, ...f('nk-poststed', 'Poststed', { maxlength: 80, autocomplete: 'off' }))),
          ...f('nk-telefon', 'Telefon', { type: 'tel', maxlength: 40, autocomplete: 'off' }));
        fyllPoststed(kundeBoks.querySelector('#nk-postnr'), kundeBoks.querySelector('#nk-poststed'), poststedFor);
        return;
      }
      const sok = el('input', { id: 'a-kunde', type: 'search', placeholder: 'Søk navn, adresse eller telefon', autocomplete: 'off', required: true, enterkeyhint: 'search' });
      const forslagBoks = el('div', { klasse: 'forslag', hidden: true });
      const visForslag = debounce(async () => {
        const q = sok.value.trim();
        let rader = [];
        try { rader = q ? await hentKunder(q, 8) : []; } catch (e) { console.error(e); }
        const knapper = rader.map((k) => el('button', { type: 'button', onclick: () => { kunde = k; tegnKunde(); } },
          el('b', { tekst: k.navn }), el('span', { klasse: 'muted liten', tekst: fullAdresse(k) })));
        if (q && kanSkrive('kunder')) knapper.push(el('button', { type: 'button', onclick: () => { nyKunde = { navn: q }; tegnKunde(); d.querySelector('#nk-adresse')?.focus(); } },
          el('b', { tekst: `+ Ny kunde «${q}»` })));
        forslagBoks.replaceChildren(...knapper);
        forslagBoks.hidden = !knapper.length;
      }, 200);
      sok.addEventListener('input', visForslag);
      kundeBoks.replaceChildren(sok, forslagBoks);
    };
    tegnKunde();

    // ---- dobbeltbooking (varsel mens man fyller ut)
    let sjekkNr = 0; let varsletId = null;
    const sjekkKonflikt = debounce(async () => {
      const nr = ++sjekkNr;
      const s = beregnStart(); const m = Number(varighet.value);
      if (!s || !montor.value || !skriv) { varsel.hidden = true; borteVarsel.hidden = true; varsletId = null; return; }
      const ny = { id: avtale?.id ?? 'ny', montor_id: montor.value, start: s, slutt: new Date(s.getTime() + m * 60000) };
      if (fravaerPa()) {
        Promise.all([hentFravaerOppsett(), hentFravaer(dagStart(s), pluss(dagStart(s), 2))]).then(([, fr]) => {
          if (nr !== sjekkNr) return;
          const f = borteVed(fr, ny.montor_id, ny.start, ny.slutt);
          const navn = f ? typeNavn(f, fravaerTyper()) : '';
          borteVarsel.replaceChildren(...(f ? [el('b', { tekst: 'Borte: ' }), `${visningsnavn(medlem(f.medlem_id))} er borte${navn === 'Borte' ? '' : ` (${navn})`} ${periodeTekst(f)}. Du kan lagre likevel.`] : []));
          borteVarsel.hidden = !f;
        }, () => { borteVarsel.hidden = true; });
      }
      try {
        const rader = await hentAvtaler(dagStart(s), pluss(dagStart(s), 2));
        if (nr !== sjekkNr) return;
        const annen = finnKonflikt(rader, ny);
        varsletId = annen?.id ?? null;
        varsel.replaceChildren(...(annen ? [el('b', { tekst: '⚠ Dobbeltbooking: ' }), konfliktTekst(montor.value, annen)] : []));
        varsel.hidden = !annen;
        const lagreK = d.querySelector('button[type=submit]');
        if (lagreK) lagreK.textContent = annen ? 'Lagre likevel' : 'Lagre';
      } catch { varsel.hidden = true; varsletId = null; }
    }, 250);
    // Varselet gjelder bare tidspunktet det ble vist for: ved endring nullstilles det med en gang (før debounce).
    for (const f of [dag, fra, montor, varighet]) for (const h of ['change', 'input']) f.addEventListener(h, () => { varsletId = null; });
    for (const f of [dag, fra, montor]) f.addEventListener('change', sjekkKonflikt);
    fra.addEventListener('input', sjekkKonflikt);
    // «Foreslått: …» gjelder bare så lenge feltene står som foreslått; endres dag, tid eller hvem, skjules teksten.
    const forslagInfo = el('p', { klasse: 'forslag-info', role: 'status', tekst: forslag.info ?? '', hidden: !forslag.info });
    for (const f of [dag, fra, montor]) for (const h of ['change', 'input']) f.addEventListener(h, () => { forslagInfo.hidden = true; });

    const beregnStart = () => {
      const dd = fraIsoDag(dag.value); const mm = tilMin(fra.value);
      return dd && mm != null ? vedMin(dd, mm) : null;
    };

    // ---- knapper: nederst bare Avbryt/Lagre. Naviger og Ferdig øverst i dialogen, Slett for seg selv nederst.
    const adr = kunde ? fullAdresse(kunde) : '';
    const handlinger = el('div', { klasse: 'handlinger' });
    if (avtale && adr) handlinger.append(el('a', { klasse: 'knapp gul', href: kartLenke(adr, erIos() || erMac(), erAndroid()), target: '_blank', rel: 'noopener' }, ikon('naviger'), 'Naviger'));
    if (avtale?.kunde_telefon) handlinger.append(el('a', { klasse: 'knapp lys', href: `tel:${avtale.kunde_telefon.replace(/[^\d+]/g, '')}` }, ikon('tlf'), 'Ring'));
    if (avtale && (egen || skriv)) {
      handlinger.append(el('button', {
        type: 'button', klasse: `knapp ferdigknapp ${avtale.ferdig_tid ? 'lys' : 'gronn'}`, 'data-ferdig': avtale.id,
        onclick: async () => {
          // Montering: sluttkontrollen åpnes oppå (Ferdig der = avtalen ferdig).
          if (await gjor(() => ferdigKnappTrykket(avtale))) { resultat = { ferdig: avtale }; d.close(); }
        },
      }, ...(avtale.ferdig_tid ? ['Ikke ferdig'] : [ikon('hake'), ferdigTekst(avtale)])));
    }
    // Bilder og sjekkliste på avtalen (etappe 3).
    const dokumentasjon = avtale ? el('div', { klasse: 'avtaledok' },
      bildeBoks({ kunde: avtale.kunde_id, avtale: avtale.id, kanLeggeInn: kanTaBilde(avtale, kanPlanlegge) }),
      skjemaBoks(avtale), tripletexKnapp(avtale)) : '';
    if (avtale) {
      slagForAvtale(avtale).then((slag) => {
        if (!slag || !dokumentasjon.isConnected) return;
        if (!avtale.ferdig_tid && ferdigTekst(avtale) !== 'Ferdig') return; // «Ferdig – sjekkliste» åpner kontrollen (jobb 1692)
        dokumentasjon.prepend(el('button', {
          type: 'button', klasse: 'knapp lys', 'data-sjekk': avtale.id,
          onclick: async () => { const r = await apneSjekkliste(avtale, slag); if (r?.ferdig && slag === 'sluttkontroll') { resultat = { ferdig: avtale }; d.close(); } },
        }, ikon('sjekk'), slag === 'sluttkontroll' ? SLAG.sluttkontroll.navn : 'Sjekkliste'));
      }).catch(() => {});
    }
    const slett = avtale && skriv ? el('button', {
      type: 'button', klasse: 'lenke fare-lenke', tekst: 'Slett avtalen',
      onclick: async () => {
        if (!await bekreft('Slette avtalen?', `${avtale.kunde_navn} ${tidsrom(avtale.start, avtale.slutt)}`, 'Slett', 'Avbryt', { fare: true })) return;
        try { await slettAvtale(avtale); resultat = { slettet: avtale }; d.close(); vis('Avtalen er slettet.'); } catch (e) { feil.textContent = feiltekst(e); feil.hidden = false; }
      },
    }) : '';
    // Den som bare skal se (ikke kan endre): ren tekst i stedet for felt.
    const lesVisning = () => {
      const rad = (n, v) => (v ? [el('dt', { tekst: n }), el('dd', { tekst: v })] : []);
      return el('dl', { klasse: 'avtale-les' },
        ...rad('Kunde', [kunde?.navn, kunde && fullAdresse(kunde)].filter(Boolean).join(' – ')),
        ...rad('Type', TYPER[type]?.navn ?? type),
        ...rad('Dag', datoKort(start0)), ...rad('Fra', klokke(start0)),
        ...rad('Varighet', varighetTekst(varighet0)),
        ...rad('Hvem', visningsnavn(medlem(avtale.montor_id))),
        ...rad('Notat', avtale.notat));
    };
    const knapper = el('div', { klasse: 'knapper' },
      el('button', { type: 'button', klasse: 'knapp lys', tekst: skriv ? 'Avbryt' : 'Lukk', onclick: () => d.close() }),
      skriv ? el('button', { type: 'submit', klasse: 'knapp gul lagre', tekst: 'Lagre' }) : '');

    const skjema = el('form', {
      novalidate: true,
      onsubmit: async (ev) => {
        ev.preventDefault();
        if (!skriv) return;
        feil.hidden = true;
        const s = beregnStart();
        const mangler = !kunde && !(nyKunde && d.querySelector('#nk-navn')?.value.trim()) ? 'Velg kunde.' : !s ? 'Velg dag og tid.' : !montor.value ? `Velg ${utforerSmaa()}.` : '';
        if (mangler) { feil.textContent = mangler; feil.hidden = false; return; }
        const lagreKnapp = ev.submitter ?? skjema.querySelector('[type=submit]');
        lagreKnapp.disabled = true;
        try {
          // Uten nett (jobb 1312): dialogen blir stående og lagrer selv når nettet er tilbake. Faste id-er, så et forsøk der
          // bare svaret ble borte ikke gir to kunder/avtaler. Lukkes dialogen (Avbryt), lagres ingenting.
          const svar = await lagreMedNett(async () => {
            if (!kunde && nyKunde) {
              const v = (id) => d.querySelector(id)?.value.trim() ?? '';
              const { rad } = await lagreKunde(null, { navn: v('#nk-navn'), adresse: v('#nk-adresse'), postnr: v('#nk-postnr'), poststed: v('#nk-poststed'), telefon: v('#nk-telefon') }, { id: nyKundeId });
              kunde = rad; nyKunde = null; tegnKunde();
            }
            const st = beregnStart() ?? s; // dag/tid kan være endret mens den ventet på nett
            const alle = {
              kunde_id: kunde.id, type, montor_id: montor.value, start: st,
              slutt: new Date(st.getTime() + Number(varighet.value) * 60000), notat: notat.value,
            };
            // Endring: send bare feltene som er endret, så en annens samtidige endring i andre felt ikke overskrives.
            const lik = (a, b) => (a instanceof Date ? a.getTime() === b?.getTime?.() : a === b);
            const felt = avtale ? Object.fromEntries(Object.entries(alle).filter(([k, v]) => !lik(v, avtale[k] ?? (k === 'notat' ? '' : avtale[k])))) : alle;
            if (avtale && !Object.keys(felt).length) return { ingen: true };
            return { lagret: await lagreMedSjekk(avtale, felt, { id: nyAvtaleId, varsletId: varsel.hidden ? null : varsletId }) };
          }, { signal: avbryt.signal, vedVent: () => { venter.hidden = false; } });
          if (svar.ingen) { d.close(); return; }
          const { lagret } = svar;
          if (!lagret) return;
          resultat = { lagret };
          d.close();
          vis(avtale ? 'Avtalen er endret.' : 'Avtalen er satt opp.');
        } catch (e) {
          if (!e.avbrutt) { feil.textContent = feiltekst(e); feil.hidden = false; feil.scrollIntoView({ block: 'nearest' }); }
        } finally { lagreKnapp.disabled = false; venter.hidden = true; }
      },
    },
    el('div', { klasse: 'innhold' },
      el('h2', { tekst: avtale ? (avtale.kunde_navn ?? 'Avtale') : 'Ny avtale' }),
      avtale ? el('p', { klasse: 'muted liten', tekst: [adr, avtale.ferdig_tid ? `Ferdig ${datoKort(avtale.ferdig_tid)} ${klokke(avtale.ferdig_tid)}` : ''].filter(Boolean).join(' · ') }) : '',
      handlinger.childElementCount ? handlinger : '',
      dokumentasjon,
      // Notat på jobben (jobb 1406): den som bare ser avtalen (montøren) kan skrive eller snakke inn notat på kunden herfra.
      ...(avtale && !skriv ? [lesVisning(), avtale.kunde_id ? jobbNotatBoks(avtale, TYPER[type]?.navn ?? type, { ny: true }) : ''] : [
        el('label', { for: 'a-kunde', tekst: 'Kunde' }), kundeBoks,
        el('label', { tekst: 'Type' }), typeBoks,
        el('div', { klasse: 'to-felt' },
          el('div', {}, el('label', { for: 'a-dag', tekst: 'Dag' }), dag),
          el('div', {}, el('label', { for: 'a-fra', tekst: 'Fra' }), fra)),
        varsel,
        borteVarsel,
        forslagInfo,
        el('div', { klasse: 'to-felt' },
          el('div', {}, el('label', { for: 'a-varighet', tekst: 'Varighet' }), varighet),
          el('div', {}, el('label', { for: 'a-montor', tekst: 'Hvem' }), montor)),
        el('label', { for: 'a-notat', tekst: 'Notat' }), notat]),
      venter, feil, slett),
    knapper);

    d.replaceChildren(skjema);
    d.addEventListener('close', () => { avbryt.abort(); ferdigLos(resultat); }, { once: true });
    d.showModal();
    sjekkKonflikt();
    if (!avtale && !kunde) setTimeout(() => d.querySelector('#a-kunde')?.focus(), 30);
  });
}

/**
 * Godtatt tilbud → foreslå første ledige tid (montører først) med pakkens type og varighet, og åpne avtaledialogen.
 * Når avtalen er lagret, kobles den til tilbudet (vises ikke lenger som «Godtatt» øverst i kalenderen).
 * Gir den lagrede avtalen, eller null.
 */
export async function settOppTilbud(t) {
  const pakke = t.linjer.find((l) => l.slag === 'pakke' && l.avtale_type) ?? t.linjer.find((l) => l.avtale_type) ?? null;
  const type = pakke?.avtale_type && TYPER[pakke.avtale_type] && !TYPER[pakke.avtale_type].skjult ? pakke.avtale_type : arbeidsType();
  const varighet = pakke?.varighet_min ?? TYPER[type]?.min ?? 60;
  const folk = planbare();
  const fra = new Date();
  let forslag = null;
  try {
    const avtaler = await hentAvtaler(dagStart(fra), pluss(dagStart(fra), 32));
    // De som utfører jobbene (rollen planlegger ikke) først, over alle dager, så de andre.
    // Først den som laget tilbudet (hvis hen er aktiv montør vi kan planlegge for), ellers første ledige montør.
    forslag = forslagForTilbud(avtaler, {
      lagetAv: t.laget_av, utforere: folk.filter((m) => erUtforer(m)).map((m) => m.id), andre: folk.filter((m) => !erUtforer(m)).map((m) => m.id),
    }, varighet, fra);
  } catch (e) { console.error(e); }
  const kunde = { id: t.kunde_id, navn: t.kunde_navn, adresse: t.kunde_adresse, postnr: t.kunde_postnr, poststed: t.kunde_poststed, telefon: t.kunde_telefon };
  const r = await apneAvtale({
    forslag: {
      kunde, type, varighet, montor_id: forslag?.montor_id, start: forslag?.start,
      info: forslag ? `Foreslått: ${visningsnavn(medlem(forslag.montor_id))}, ${datoKort(forslag.start)} kl. ${klokke(forslag.start)}${forslag.avLager ? ' (har laget tilbudet)' : ' (første ledige)'}. Trykk Lagre.` : '',
      notat: `Tilbud ${t.nummer}: ${t.linjer.map((l) => (l.antall > 1 ? `${l.antall} × ${l.navn}` : l.navn)).join(', ')}`.slice(0, 2000),
    },
  });
  if (!r?.lagret) return null;
  // Koble avtalen til tilbudet (prøv én gang til ved nettfeil, så «Sett opp» ikke lager en avtale til).
  // Kom koblingen fram selv om svaret ble borte, er alt i orden (jobb 1403): sjekk tilbudet før brukeren får feil.
  try { await tilbudIKalender(t, r.lagret.id); } catch {
    try { await tilbudIKalender(t, r.lagret.id); } catch (e) {
      const fersk = await hentTilbud(t.id).catch(() => null);
      if (fersk?.avtale_id !== r.lagret.id) vis(`Jobben er satt opp, men ikke koblet til tilbudet: ${feiltekst(e)}`, { feil: true });
    }
  }
  return r.lagret;
}
