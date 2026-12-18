// Kunder: søk, liste, ny kunde, kundens side (endre, avtaler, ring/e-post/naviger).
import { $, el, vis as melding, feiltekst, bekreft, erIos, erMac, erAndroid, debounce, ikon, typeMerke, gjor } from './ui.js';
import { poststedFor } from './taleretting.js';
import { fyllPoststed } from './adresselogikk.js';
import { lagret } from './ulagret.js';
import { TYPER, klokke, datoKort, fullAdresse, kartLenke, gyldigEpost } from './tid.js';
import { S, firmaKontakt, hentKontakt, hentTilbudListe, kanSkrive, erPlanlegger, kanTilbud, hentArkiv, hentKunde, hentKunder, lagreKunde, slettKunde, hentAvtaler, medlem, visningsnavn, farge, KUNDEFELT } from './data.js';
import { dobbeltKunder } from './adresselogikk.js';
import { apneAvtale } from './avtaledialog.js';
import { nyttTilbud, apneTilbud } from './tilbudskjema.js';
import { arkData, pdfKnapp } from './tilbudvis.js';
import { SLAG } from './sjekklogikk.js';
import { kr, status as tilbudStatus, STATUS as TILBUDSTATUS, datoNorsk, sisteHendelse } from './tilbudlogikk.js';
import { bildeBoks } from './bilder.js';
import { sjekklisteBoks } from './sjekkliste.js';
import { notatBoks, lastNedKundekort, glemNotater } from './notat.js';
import { lagreMedNett, VENT_TEKST } from './utboks.js';

/** Ventende lagring av kundekortet per kunde-id: et nytt Lagre på samme kunde avbryter det gamle (eldre verdier vinner aldri). */
const ventKunde = new Map();
const T = { rot: null, sok: '', ferdige: false, kunde: null, liste: [] };

export function nullstill() { glemNotater(); T.rot = null; T.sok = ''; T.ferdige = false; T.kunde = null; T.liste = []; }

export async function vis(rot, { param = [] } = {}) {
  T.rot = rot;
  if (param[0]) await visKunde(param[0]);
  else await visListe();
}

export async function oppfrisk() {
  if (!T.rot) return;
  if (T.kunde) {
    // Ikke tegn skjemaet på nytt mens noen skriver i det.
    if (T.rot.querySelector('form.kundeskjema')?.dataset.endret === '1') return;
    await visKunde(T.kunde.id, { stille: true });
  } else await fyllListe();
}

// ---------------------------------------------------------------- liste

async function visListe() {
  T.kunde = null;
  const sok = el('input', { type: 'search', klasse: 'sok', id: 'kunde-sok', placeholder: 'Søk navn, adresse, telefon, notat', 'aria-label': 'Søk', verdi: T.sok, enterkeyhint: 'search', autocomplete: 'off' });
  const filter = el('div', { klasse: 'bryter', role: 'group', 'aria-label': 'Vis' },
    ...[[false, 'Alle'], [true, 'Ferdige jobber']].map(([v, t]) => el('button', {
      type: 'button', klasse: T.ferdige === v ? 'aktiv' : '', 'aria-pressed': String(T.ferdige === v), 'data-filter': v ? 'ferdige' : 'alle', tekst: t,
      onclick: (ev) => {
        T.ferdige = v;
        for (const b of filter.children) { const p = b === ev.currentTarget; b.classList.toggle('aktiv', p); b.setAttribute('aria-pressed', String(p)); }
        fyllListe().catch((e) => melding(feiltekst(e), { feil: true }));
      },
    })));
  sok.addEventListener('input', debounce(() => { T.sok = sok.value; fyllListe().catch((e) => melding(feiltekst(e), { feil: true })); }, 200));
  T.rot.replaceChildren(
    el('div', { klasse: 'sidehode' },
      el('h1', { tekst: 'Kunder' }),
      kanSkrive('kunder') ? el('button', { type: 'button', klasse: 'knapp gul', id: 'ny-kunde', tekst: '+ Ny kunde', onclick: nyKunde }) : ''),
    el('div', { klasse: 'rad arkivrad' }, sok, filter),
    el('div', { klasse: 'liste', id: 'kundeliste' }));
  await fyllListe();
}

let listeNr = 0;
async function fyllListe() {
  const nr = ++listeNr;
  const rader = await hentArkiv(T.sok.trim(), T.ferdige);
  if (nr !== listeNr || !T.rot || T.kunde) return;
  T.liste = rader;
  const boks = T.rot.querySelector('#kundeliste');
  if (!boks) return;
  boks.replaceChildren(...(rader.length ? rader.map((k) => el('button', { type: 'button', klasse: 'linje', 'data-kunde': k.id, onclick: () => { location.hash = `kunder/${k.id}`; } },
    el('div', {}, el('b', { tekst: k.navn }), el('span', { klasse: 'muted', tekst: fullAdresse(k) || ' ' })),
    el('div', { klasse: 'arkivtall' },
      k.telefon ? el('span', { klasse: 'muted', tekst: k.telefon }) : '',
      k.antall_bilder ? el('span', { klasse: 'chip', title: 'Bilder', 'data-antall-bilder': k.antall_bilder }, ikon('kamera'), String(k.antall_bilder)) : '',
      k.antall_kontroller ? el('span', { klasse: 'chip ok', title: SLAG.sluttkontroll.navn, 'data-antall-kontroller': k.antall_kontroller }, ikon('sjekk'), String(k.antall_kontroller)) : '')))
    : [el('p', { klasse: 'muted', tekst: T.sok || T.ferdige ? 'Ingen treff.' : 'Ingen kunder ennå.' })]));
}

// ---------------------------------------------------------------- skjema (ny og endre)

function kundeFelt(k, skriv) {
  const f = (navn, lbl, attr = {}) => el('div', {}, el('label', { for: `k-${navn}`, tekst: lbl }),
    el(navn === 'notat' ? 'textarea' : 'input', { id: `k-${navn}`, name: navn, verdi: k?.[navn] ?? '', disabled: !skriv, ...attr }));
  const postnr = f('postnr', 'Postnr', { inputmode: 'numeric', maxlength: 4, pattern: '[0-9]{4}', autocomplete: 'off' });
  const poststed = f('poststed', 'Poststed', { maxlength: 80, autocomplete: 'off' });
  if (skriv) fyllPoststed(postnr.querySelector('input'), poststed.querySelector('input'), poststedFor);
  return [
    f('navn', 'Navn', { required: true, maxlength: 160, autocomplete: 'off' }),
    f('adresse', 'Adresse', { maxlength: 200, autocomplete: 'off' }),
    el('div', { klasse: 'to-felt' }, postnr, poststed),
    el('div', { klasse: 'to-felt' },
      f('telefon', 'Telefon', { type: 'tel', maxlength: 40, autocomplete: 'off' }),
      f('epost', 'E-post', { type: 'email', maxlength: 200, autocomplete: 'off' })),
    f('notat', 'Fast info om kunden', { maxlength: 4000, rows: 3 }),
  ];
}

function lesFelt(skjema) {
  return Object.fromEntries(KUNDEFELT.map((n) => [n, (skjema.querySelector(`[name=${n}]`)?.value ?? '').trim()]));
}

function sjekkFelt(v) {
  if (!v.navn) return 'Skriv navn.';
  if (v.postnr && !/^\d{4}$/.test(v.postnr)) return 'Postnummer er fire siffer.';
  if (v.epost && !gyldigEpost(v.epost)) return 'Sjekk e-posten.';
  return '';
}

export function nyKunde() {
  let likevel = false; // «Lagre likevel» er svart: ikke spør igjen i dette skjemaet
  const d = $('dialog-skjema');
  const feil = el('p', { klasse: 'feiltekst', role: 'alert', hidden: true });
  const venter = el('p', { klasse: 'sjekktale', role: 'status', id: 'ny-kunde-venter', hidden: true, tekst: VENT_TEKST });
  const dobbelt = el('div', { klasse: 'varsel', id: 'ny-kunde-dobbelt', role: 'alert', hidden: true });
  const id = crypto.randomUUID(); // samme id ved nytt forsøk: aldri to like kunder om svaret ble borte
  const avbryt = new AbortController();
  d.addEventListener('close', () => avbryt.abort(), { once: true });
  const skjema = el('form', {
    novalidate: true,
    onsubmit: async (ev) => {
      ev.preventDefault();
      const m = sjekkFelt(lesFelt(skjema));
      if (m) { feil.textContent = m; feil.hidden = false; return; }
      const knapp = ev.submitter ?? skjema.querySelector('[type=submit]'); knapp.disabled = true; feil.hidden = true; dobbelt.hidden = true;
      try {
        // Samme navn og adresse som en kunde vi har fra før: advarsel, ikke sperre (jobb 1692).
        if (!likevel) {
          const v0 = lesFelt(skjema);
          const lik = v0.adresse ? dobbeltKunder(v0, await hentKunder(v0.navn, 50).catch(() => [])) : [];
          if (lik.length) {
            dobbelt.replaceChildren(
              el('p', { tekst: `Det finnes allerede en kunde som heter ${lik[0].navn} på ${fullAdresse(lik[0])}.` }),
              el('div', { klasse: 'handlinger' },
                el('button', { type: 'button', klasse: 'knapp lys', id: 'dobbel-apne', tekst: 'Åpne eksisterende', onclick: () => { d.close(); location.hash = `kunder/${lik[0].id}`; } }),
                el('button', { type: 'button', klasse: 'knapp gul', id: 'dobbel-likevel', tekst: 'Lagre likevel', onclick: () => { likevel = true; skjema.requestSubmit(); } })));
            dobbelt.hidden = false;
            return;
          }
        }
        // Uten nett: dialogen blir stående og lagrer selv når nettet er tilbake (med det som står i feltene da).
        const { rad } = await lagreMedNett(() => {
          const v = lesFelt(skjema);
          const m2 = sjekkFelt(v);
          if (m2) throw new Error(m2);
          return lagreKunde(null, v, { id });
        }, { signal: avbryt.signal, vedVent: () => { venter.hidden = false; } });
        d.close();
        melding('Kunden er lagret.');
        location.hash = `kunder/${rad.id}`;
      } catch (e) { if (!e.avbrutt) { feil.textContent = feiltekst(e); feil.hidden = false; } } finally { knapp.disabled = false; venter.hidden = true; }
    },
  },
  el('div', { klasse: 'innhold' }, el('h2', { tekst: 'Ny kunde' }), ...kundeFelt(null, true), venter, dobbelt, feil),
  el('div', { klasse: 'knapper' },
    el('button', { type: 'button', klasse: 'knapp lys', tekst: 'Avbryt', onclick: () => d.close() }),
    el('button', { type: 'submit', klasse: 'knapp gul', tekst: 'Lagre' })));
  d.replaceChildren(skjema);
  d.showModal();
  skjema.querySelector('#k-navn').focus();
}

// ---------------------------------------------------------------- kundens side

async function visKunde(id, { stille = false } = {}) {
  const [k, avtaler, tilbudene] = await Promise.all([
    hentKunde(id),
    hentAvtaler(new Date(Date.now() - 864e5 * 730), new Date(Date.now() + 864e5 * 730), { kunde: id }).catch(() => []),
    kanTilbud() ? hentTilbudListe().then((l) => l.filter((t) => t.kunde_id === id), () => []) : [],
    kanTilbud() ? hentKontakt().catch(() => {}) : null, // firmaets kontaktinfo til tilbuds-PDF-en (jobb 1408)
  ]);
  if (!T.rot) return;
  if (!k || k.slettet_tid) {
    T.kunde = null;
    T.rot.replaceChildren(el('button', { type: 'button', klasse: 'tilbake', tekst: '‹ Kunder', onclick: () => { location.hash = 'kunder'; } }), el('p', { tekst: 'Fant ikke kunden.' }));
    return;
  }
  if (stille && T.kunde && T.kunde.versjon === k.versjon && T.avtaleNokkel === JSON.stringify(avtaler.map((a) => [a.id, a.versjon]))) return;
  T.kunde = k;
  T.avtaleNokkel = JSON.stringify(avtaler.map((a) => [a.id, a.versjon]));
  const skriv = kanSkrive('kunder');
  const adr = fullAdresse(k);
  const feil = el('p', { klasse: 'feiltekst', role: 'alert', hidden: true });
  const venter = el('p', { klasse: 'sjekktale', role: 'status', id: 'kunde-venter', hidden: true, tekst: VENT_TEKST });
  const skjema = el('form', {
    klasse: 'kort kundeskjema', novalidate: true,
    oninput: () => { skjema.dataset.endret = '1'; },
    onsubmit: async (ev) => {
      ev.preventDefault();
      const m = sjekkFelt(lesFelt(skjema));
      if (m) { feil.textContent = m; feil.hidden = false; return; }
      const knapp = ev.submitter; knapp.disabled = true; feil.hidden = true;
      const grunnlag = T.kunde; // kunden slik vi sist hentet den (flettes mot ferskere ved 409)
      let sendt = null; let forsok = 0;
      ventKunde.get(id)?.abort();
      const stopp = new AbortController();
      ventKunde.set(id, stopp);
      try {
        // Uten nett (jobb 1312): endringen lagres av seg selv når nettet er tilbake, også om brukeren har gått til en annen side.
        const { rad, flettet } = await lagreMedNett((n) => {
          forsok = n;
          sendt = lesFelt(skjema);
          const m2 = sjekkFelt(sendt);
          if (m2) throw new Error(m2);
          return lagreKunde(grunnlag, sendt);
        }, { signal: stopp.signal, vedVent: () => { venter.hidden = false; } });
        const her = skjema.isConnected && T.kunde?.id === id;
        if (!her) { melding(`Endringen på ${rad?.navn || 'kunden'} er lagret.`); if (T.kunde?.id === id) await oppfrisk(); return; }
        melding(flettet && !forsok ? 'Lagret (flettet med endringer fra en annen).' : 'Lagret.');
        // Skrevet mer mens den ventet? Behold det i feltene (lagres med neste Lagre); ellers tegn kunden på nytt.
        if (JSON.stringify(lesFelt(skjema)) !== JSON.stringify(sendt)) { if (rad) T.kunde = rad; return; }
        skjema.dataset.endret = ''; lagret(skjema);
        await visKunde(id);
      } catch (e) {
        if (e.avbrutt) return; // nytt Lagre på samme kunde, utlogget eller annet firma
        if (skjema.isConnected) { feil.textContent = feiltekst(e); feil.hidden = false; } else melding(feiltekst(e), { feil: true });
      } finally { if (ventKunde.get(id) === stopp) ventKunde.delete(id); knapp.disabled = false; venter.hidden = true; }
    },
  },
  el('h2', { tekst: 'Kunde' }),
  ...kundeFelt(k, skriv),
  venter,
  feil,
  skriv ? el('div', { klasse: 'handlinger' },
    el('button', { type: 'submit', klasse: 'knapp gul', tekst: 'Lagre' }),
    el('button', {
      type: 'button', klasse: 'knapp lys', tekst: 'Slett kunde',
      onclick: async () => {
        if (!await bekreft('Slette kunden?', k.navn, 'Slett', 'Avbryt', { fare: true })) return;
        try { await slettKunde(k.id); melding('Kunden er slettet.'); location.hash = 'kunder'; } catch (e) { melding(feiltekst(e), { feil: true }); }
      },
    })) : '');

  const naa = Date.now();
  const kommende = avtaler.filter((a) => a.slutt >= naa);
  const tidligere = avtaler.filter((a) => a.slutt < naa).reverse();
  const avtLinje = (a) => el('button', { type: 'button', klasse: 'linje', onclick: () => gjor(async () => { const r = await apneAvtale({ avtale: a }); if (r) await visKunde(id); }) },
    el('div', {}, el('b', { tekst: `${datoKort(a.start)} ${klokke(a.start)}–${klokke(a.slutt)}` }),
      el('span', { klasse: 'muted' }, el('i', { klasse: 'fargeprikk', stil: { '--c': farge(a.montor_id) } }), `${visningsnavn(medlem(a.montor_id))}${a.ferdig_tid ? ' · ferdig' : ''}`)),
    typeMerke(a.type, TYPER[a.type]?.navn ?? a.type));

  T.rot.replaceChildren(
    el('button', { type: 'button', klasse: 'tilbake', tekst: '‹ Kunder', onclick: () => { location.hash = 'kunder'; } }),
    el('div', { klasse: 'sidehode' }, el('div', {}, el('h1', { tekst: k.navn }), el('div', { klasse: 'muted', tekst: adr }))),
    el('div', { klasse: 'handlinger' },
      kanTilbud() ? el('button', {
        type: 'button', klasse: 'knapp gul', id: 'kunde-tilbud', tekst: '+ Tilbud',
        onclick: () => nyttTilbud({ kunde: k }),
      }) : '',
      erPlanlegger() ? el('button', {
        type: 'button', klasse: 'knapp gul', id: 'kunde-ny-avtale', tekst: '+ Ny avtale',
        onclick: () => gjor(async () => { const r = await apneAvtale({ forslag: { kunde: k } }); if (r?.lagret) await visKunde(id); }),
      }) : '',
      k.telefon ? el('a', { klasse: 'knapp lys', href: `tel:${k.telefon.replace(/[^\d+]/g, '')}` }, ikon('tlf'), 'Ring') : '',
      k.epost ? el('a', { klasse: 'knapp lys', href: `mailto:${k.epost}` }, 'E-post') : '',
      el('button', { type: 'button', klasse: 'knapp lys', id: 'kunde-pdf', tekst: 'Kundekort (PDF)', onclick: () => lastNedKundekort(k) }),
      adr ? el('a', { klasse: 'knapp lys', href: kartLenke(adr, erIos() || erMac(), erAndroid()), target: '_blank', rel: 'noopener' }, ikon('naviger'), 'Naviger') : ''),
    el('div', { klasse: 'kort notatkort' }, notatBoks(k)),
    kanTilbud() && tilbudene.length ? el('div', { klasse: 'kort', id: 'kunde-tilbudliste' },
      el('h2', { tekst: 'Tilbud' }),
      el('div', { klasse: 'liste' }, ...tilbudene.map((t) => el('div', { klasse: 'tilbudlinje', 'data-tilbud': t.id, 'data-nummer': String(t.nummer) },
        el('button', { type: 'button', klasse: 'linje', onclick: () => gjor(async () => { await apneTilbud(t); await visKunde(id); }) },
          el('div', {}, el('b', { tekst: `Tilbud ${t.nummer}` }), el('span', { klasse: 'muted', tekst: [TILBUDSTATUS[tilbudStatus(t)] ?? '', sisteHendelse(t)].filter(Boolean).join(' · ') })),
          el('div', { klasse: 'hoyre' }, el('b', { tekst: kr(t.sum_ore) }), el('span', { klasse: 'muted liten', tekst: 'Åpne' }))),
        pdfKnapp(arkData(t, { firmaNavn: S.firma?.firma_navn, kontakt: firmaKontakt() }), { klasse: 'knapp lys liten' }))))) : '',
    el('div', { klasse: 'kundegrid' },
      skjema,
      el('div', { klasse: 'kort' },
        el('h2', { tekst: 'Avtaler' }),
        el('div', { klasse: 'avtliste' },
          ...(kommende.length ? kommende.map(avtLinje) : [el('p', { klasse: 'muted', tekst: 'Ingen avtaler fremover.' })]),
          ...(tidligere.length ? [el('h3', { klasse: 'muted liten', tekst: 'Tidligere' }), ...tidligere.map(avtLinje)] : [])))),
    el('div', { klasse: 'kort dokkort', id: 'kunde-dok' },
      el('h2', { tekst: 'Dokumentasjon' }),
      sjekklisteBoks(k.id, avtaler, () => visKunde(id, { stille: true })),
      bildeBoks({ kunde: k.id, kanLeggeInn: skriv })));
}
