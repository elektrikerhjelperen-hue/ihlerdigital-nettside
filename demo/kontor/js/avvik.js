// Avvik og skader på kontorsiden (jobb 1451, kontrakt ~/Apper-filer/Elektrikerhjelpen/avvik/FORMAT.md §4).
// Installatøren (siden slipper bare inn installatør og kontor): bryter «Avvik og skader» og «Faglig ansvarlig for avvik» under
// Bedriften, «Registrer avvik» på kunde og jobb, lista «Avvik» (Åpne / Alle) med notater og «Lukket internt».
// Kontor ser ingenting av dette (serveren sender ikke radene, og knappene vises ikke). Av som standard: da vises ingenting nytt.
// Køen (avvik som ikke er bekreftet av serveren) ligger bare i minnet – aldri i nettleserens lager (regelen for kundedata på siden) –
// og beholder den faste id-en, så samme avvik aldri blir to. Fanen advares før den lukkes mens noe venter.
// All tekst settes med textContent (el()). Modul i grunnmuren: prefiks avvik, ingen firmanavn.
import { lager, synlig } from './data.js';
import { rpc, sendPush } from './api.js';
import { el, $, vis, bekreft, tidKort, registrerUlagret } from './ui.js';
import { ikon } from './ikoner.js';
import * as R from './avvikregler.js';
import { SERVER } from './config.js';

let kontekst = { tegn: () => {}, gaaTil: () => {} };
export function settOppAvvik(k) { kontekst = { ...kontekst, ...k }; }

const av = {
  finnes: null, // false = migrering 059 mangler på serveren (da vises ingenting)
  oppsett: null, // svaret fra avvik_oppsett
  liste: new Map(), // id → avvik
  hentet: false,
  filter: 'apne',
  bytter: false,
  kandidater: null, // medlemmer som kan velges som faglig ansvarlig (bare installatøren)
};
// Avvik som ikke er bekreftet av serveren ennå (id → { id, bedriftId, type, kundeId, oppgaveId, hvaGalt, hvaGjort, tid, status, feil }).
const ko = new Map();
// Notater som ikke er bekreftet (id → { id, avvikId, tekst, status }) og tekst som er skrevet, men ikke sendt (avvikId → tekst).
const notatKo = new Map();
const notatUtkast = new Map();
let generasjon = 0;
let oppsettSeq = 0; // økes når bryteren/ansvarlige endres her, så et eldre svar fra hentAvvik aldri skriver over det nye

export function tomAvvik() {
  av.finnes = null; av.oppsett = null; av.liste = new Map(); av.hentet = false; av.filter = 'apne'; av.bytter = false; av.kandidater = null;
  ko.clear(); notatKo.clear(); notatUtkast.clear(); aapenDialog = null; hentEnId = null; generasjon++;
}

export const avvikPaa = () => av.finnes === true && av.oppsett?.paa === true;
const erSjef = () => av.oppsett?.er_sjef === true;
/** Viser «Avvik» i menyen og knappene: bare når funksjonen er på og rollen kan registrere/se (kontor: aldri). */
export const kanRegistrere = () => avvikPaa() && av.oppsett?.kan_registrere === true;
export const kanSeAvvik = () => avvikPaa() && av.oppsett?.ser_alle === true;
export const antallApneAvvik = () => (kanSeAvvik() ? R.antallApne([...av.liste.values()]) : 0);
export const harUlagretAvvik = () => ko.size > 0 || notatKo.size > 0;

const tid = (iso) => (iso ? tidKort(new Date(iso)) : '');
const kundeNavn = (id) => lager.kunder.get(id)?.navn ?? 'Ukjent kunde';

// ---------------------------------------------------------------- henting

/** Av/på og rettigheter (hver gang bedriften åpnes og minst hvert minutt) og, når på, lista. Kaster ikke nettfeil videre. */
export async function hentAvvik({ lista = true } = {}) {
  if (av.finnes === false || !lager.bedrift) return;
  const gen = generasjon;
  const b = lager.bedrift.id;
  const seq = oppsettSeq;
  try {
    const o = R.medSperre(await rpc('avvik_oppsett', { p_bedrift: b }), SERVER.test);
    if (gen !== generasjon || seq !== oppsettSeq) return;
    av.oppsett = o; av.finnes = true;
  } catch (e) {
    if (e.kode === 'PGRST202') { av.finnes = false; av.oppsett = null; return; } // migrering 059 mangler
    throw e;
  }
  if (!avvikPaa()) { av.liste = new Map(); av.hentet = false; return; }
  hentKandidater(); // bare installatøren; klar før «Bedriften» åpnes
  if (lista && av.oppsett.ser_alle) {
    let svar;
    try { svar = (await rpc('avvik_liste', { p_bedrift: b, p_bare_apne: false })) ?? []; } catch (e) { if (gen === generasjon) proevKoen(); throw e; } // køen prøves selv om lista feilet
    if (gen !== generasjon) return;
    // Raden går aldri tilbake i tid, og et avvik vi nettopp la inn (svaret startet før) forsvinner ikke.
    av.liste = R.flettInn(av.liste, svar);
    av.hentet = true;
  }
  proevKoen();
}

// ---------------------------------------------------------------- køen (aldri tapt, aldri dobbelt)

let kaller = false;
/** Sender det som venter, med samme id som før. Kalles ved henting (hvert 30. s), når nettet er tilbake og når fanen kommer fram. */
export async function proevKoen({ ogsaaFeilet = false } = {}) {
  if (kaller || !lager.bedrift || !avvikPaa()) return;
  kaller = true;
  try {
    for (const k of [...ko.values()]) if (!k.opptatt && (k.status === 'venter' || (ogsaaFeilet && k.status === 'feil'))) await sendKo(k, { stille: true });
    for (const n of [...notatKo.values()]) if (!n.opptatt && n.status === 'venter') await sendNotat(n, { stille: true });
  } finally { kaller = false; }
}
if (typeof window !== 'undefined') {
  window.addEventListener('online', () => { proevKoen(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') proevKoen(); });
}

async function sendKo(k, { stille = false } = {}) {
  if (k.opptatt) return;
  k.opptatt = true;
  const gen = generasjon;
  try {
    const rad = await rpc('avvik_registrer', { p_avvik: R.innsending({ id: k.id, bedriftId: k.bedriftId, type: k.type, kundeId: k.kundeId, oppgaveId: k.oppgaveId, hvaGalt: k.hvaGalt, hvaGjort: k.hvaGjort, tid: k.tid }) });
    if (gen !== generasjon) return;
    ko.delete(k.id); // slettes først når serveren har svart OK
    if (rad?.id) av.liste = R.flettInn(av.liste, [rad]);
    if (!stille) vis('Avviket er registrert.', { ms: 4000 }); else vis('Avviket som ventet på nett er registrert.', { ms: 4000 });
    sendPush({ hvem: 'faglig ansvarlige' }); // varselet «Nytt avvik registrert»; feil her stopper ingenting (klokka sender også)
  } catch (e) {
    if (gen !== generasjon) return;
    if (R.erMidlertidig(e)) { k.status = 'venter'; k.feil = null; } else if (e.status === 401) { k.status = 'venter'; } else { k.status = 'feil'; k.feil = R.feilTekst(e); if (!stille) vis(`Avviket ble ikke sendt: ${k.feil}. Det er beholdt her.`, { feil: true }); }
  } finally { k.opptatt = false; kontekst.tegn(); }
}

async function sendNotat(n, { stille = false } = {}) {
  if (n.opptatt) return;
  n.opptatt = true;
  const gen = generasjon;
  try {
    const rad = await rpc('avvik_skriv_notat', { p_avvik: n.avvikId, p_id: n.id, p_tekst: n.tekst });
    if (gen !== generasjon) return;
    notatKo.delete(n.id);
    if (rad?.id) av.liste = R.flettInn(av.liste, [rad]);
    if (!stille) vis('Notatet er lagret.', { ms: 3000 });
  } catch (e) {
    if (gen !== generasjon) return;
    if (R.erMidlertidig(e) || e.status === 401) n.status = 'venter';
    else { n.status = 'feil'; n.feil = R.feilTekst(e); vis(`Notatet ble ikke lagret: ${n.feil}`, { feil: true }); }
  } finally { n.opptatt = false; kontekst.tegn(); }
}

/** «Send» i dialogen: lagres i køen med fast id først, så sendes det. */
async function registrer(utkast) {
  const k = { id: crypto.randomUUID(), bedriftId: lager.bedrift.id, ...utkast, tid: new Date(), status: 'sender', feil: null, opptatt: false };
  ko.set(k.id, k);
  kontekst.tegn();
  await sendKo(k);
  if (ko.has(k.id) && k.status === 'venter') vis('Venter på nett – avviket sendes av seg selv når nettet er tilbake. La fanen stå åpen.', { ms: 10_000 });
}

// ---------------------------------------------------------------- «Registrer avvik»

let aapenDialog = null; // { verdier } – det som står i dialogen (for «bevart tekst» etter utlogging)

/** Knappen på kunde og jobb. null når funksjonen er av eller rollen ikke kan registrere. */
export function registrerKnapp({ kundeId = null, oppgaveId = null } = {}) {
  if (!kanRegistrere() || (!kundeId && !oppgaveId)) return null;
  return el('button', { type: 'button', klasse: 'knapp', 'data-test': 'avvik-registrer', tekst: 'Registrer avvik', onclick: () => aapneRegistrering({ kundeId, oppgaveId }) });
}

/** Knapper i et panel som allerede er åpent skjules når funksjonen slås av (kalles ved hver tegning). */
export function oppdaterAvvikKnapper() {
  const paa = kanRegistrere();
  for (const b of document.querySelectorAll('[data-test="avvik-registrer"]')) b.hidden = !paa;
}

export function aapneRegistrering({ kundeId = null, oppgaveId = null, verdier = null } = {}) {
  if (!kanRegistrere()) { vis(R.FEIL_TEKST.av, { feil: true }); return; }
  const d = $('dialog');
  const o = oppgaveId ? lager.oppgaver.get(oppgaveId) : null;
  if (!kundeId && o?.kunde_id) kundeId = o.kunde_id;
  const v = { type: 'anlegg', hvaGalt: '', hvaGjort: '', ...(verdier ?? {}) };
  aapenDialog = { kundeId, oppgaveId, verdier: v };
  const feil = el('p', { klasse: 'feil', role: 'alert', 'data-test': 'avvik-feil', hidden: true });
  const tekstfelt = el('div', { id: 'avvik-tekstfelt' },
    el('label', { for: 'avvik-galt', tekst: 'Hva er galt?' }),
    el('textarea', { id: 'avvik-galt', 'data-test': 'avvik-galt', maxlength: String(R.MAKS_TEKST), rows: '3', autocomplete: 'off', oninput: (e) => { v.hvaGalt = e.target.value; } }),
    el('label', { for: 'avvik-gjort', tekst: 'Hva er gjort?' }),
    el('textarea', { id: 'avvik-gjort', 'data-test': 'avvik-gjort', maxlength: String(R.MAKS_TEKST), rows: '3', autocomplete: 'off', oninput: (e) => { v.hvaGjort = e.target.value; } }));
  const velg = el('select', { id: 'avvik-type', 'data-test': 'avvik-type', onchange: (e) => { v.type = e.target.value; tekstfelt.hidden = !R.harTekst(v.type); } },
    ...R.TYPER.map((t) => el('option', { value: t.kode, tekst: t.navn })));
  const stedTekst = oppgaveId && o ? `Jobb: ${o.tekst || 'Jobb'}${kundeId ? ` · ${kundeNavn(kundeId)}` : ''}` : `Kunde: ${kundeNavn(kundeId)}`;
  const send = el('button', { type: 'submit', klasse: 'hoved', 'data-test': 'avvik-send', tekst: 'Send' });
  const skjema = el('form', { id: 'avvik-skjema', autocomplete: 'off', onsubmit: async (e) => {
    e.preventDefault();
    const m = R.valider({ ...v, kundeId, oppgaveId });
    if (m) { feil.textContent = m; feil.hidden = false; return; }
    if (!kanRegistrere()) { feil.textContent = R.FEIL_TEKST.av; feil.hidden = false; return; }
    send.disabled = true;
    const ut = { type: v.type, kundeId, oppgaveId, hvaGalt: R.harTekst(v.type) ? v.hvaGalt : '', hvaGjort: R.harTekst(v.type) ? v.hvaGjort : '' };
    aapenDialog = null; d.close();
    await registrer(ut);
  } },
    el('h2', { tekst: 'Registrer avvik' }),
    el('label', { for: 'avvik-type', tekst: 'Type' }), velg,
    tekstfelt,
    el('p', { klasse: 'liten', 'data-test': 'avvik-sted', tekst: stedTekst }),
    el('p', { klasse: 'liten', 'data-test': 'avvik-fast-linje', tekst: R.FAST_LINJE }),
    feil,
    el('div', { klasse: 'knapper' }, send, el('button', { type: 'button', klasse: 'knapp', tekst: 'Avbryt', onclick: () => { aapenDialog = null; d.close(); } })));
  d.replaceChildren(skjema);
  velg.value = v.type; tekstfelt.hidden = !R.harTekst(v.type);
  $('avvik-galt').value = v.hvaGalt; $('avvik-gjort').value = v.hvaGjort;
  d.addEventListener('close', () => { aapenDialog = null; }, { once: true });
  d.showModal();
  velg.focus();
}

// Tekst som er skrevet i dialogen eller i et notat, men ikke sendt, og avvik/notater som venter: bevares i minnet hvis innloggingen går ut.
/** Det som er skrevet eller venter (dialog, kø, notater), eller null. Brukes også ved utlogging uansett grunn. */
export const samleAvvikUlagret = () => {
    const ut = {};
    if (aapenDialog && $('avvik-skjema') && (aapenDialog.verdier.hvaGalt.trim() || aapenDialog.verdier.hvaGjort.trim())) ut.dialog = { kundeId: aapenDialog.kundeId, oppgaveId: aapenDialog.oppgaveId, verdier: { ...aapenDialog.verdier } };
    const vent = [...ko.values()].map(({ id, bedriftId, type, kundeId, oppgaveId, hvaGalt, hvaGjort, tid: t }) => ({ id, bedriftId, type, kundeId, oppgaveId, hvaGalt, hvaGjort, tid: new Date(t).toISOString() }));
    if (vent.length) ut.ko = vent;
    const notater = [...notatKo.values()].map(({ id, avvikId, tekst }) => ({ id, avvikId, tekst }));
    if (notater.length) ut.notater = notater;
    return Object.keys(ut).length ? ut : null;
  };

registrerUlagret('avvik', {
  hent: samleAvvikUlagret,
  lagre: async (d) => {
    for (const k of d.ko ?? []) { const x = ko.get(k.id); if (x) await sendKo(x, { stille: true }); }
    for (const n of d.notater ?? []) { const x = notatKo.get(n.id); if (x) await sendNotat(x, { stille: true }); }
    if (d.ko?.some((k) => ko.get(k.id) && !ko.get(k.id).opptatt) || d.notater?.some((n) => notatKo.get(n.id) && !notatKo.get(n.id).opptatt)) throw new Error('Avvik venter på nett og er ikke sendt.'); // ikke «Lagret» når noe står igjen
  },
  gjenopprett: async (d) => {
    for (const k of d.ko ?? []) if (!ko.has(k.id)) ko.set(k.id, { ...k, tid: new Date(k.tid), status: 'venter', feil: null, opptatt: false });
    for (const n of d.notater ?? []) if (!notatKo.has(n.id)) notatKo.set(n.id, { ...n, status: 'venter', opptatt: false });
    if (d.dialog) aapneRegistrering({ ...d.dialog });
    await proevKoen();
    kontekst.tegn();
  },
});

// ---------------------------------------------------------------- bryter og faglig ansvarlig («Bedriften»-kortet, bare installatøren)

async function settOppsett({ paa = null, ansvarlige = null }) {
  if (av.bytter) return;
  if (paa === false && !(await bekreft('Slå av Avvik og skader?', 'Knappene og lista forsvinner for alle i bedriften. Ingenting slettes – avvikene kommer tilbake når den slås på igjen.', 'Slå av'))) { kontekst.tegn(); return; }
  av.bytter = true; kontekst.tegn();
  try {
    av.oppsett = R.medSperre(await rpc('avvik_sett_oppsett', { p_bedrift: lager.bedrift.id, p_paa: paa, p_faglig_ansvarlige: ansvarlige }), SERVER.test);
    oppsettSeq++;
    if (paa === true) { await hentAvvik().catch(() => {}); vis('Avvik og skader er slått på for alle i bedriften.', { ms: 5000 }); }
    else if (paa === false) vis('Avvik og skader er slått av.', { ms: 5000 });
    else vis('Faglig ansvarlige er lagret.', { ms: 3000 });
  } catch (e) { vis(R.feilTekst(e), { feil: true }); } finally { av.bytter = false; kontekst.tegn(); }
}

async function hentKandidater() {
  if (av.kandidater !== null || !erSjef()) return;
  av.kandidater = []; // hindrer dobbel henting
  try {
    const l = await rpc('medlemsliste', { p_bedrift: lager.bedrift.id });
    av.kandidater = R.kandidater(l?.medlemmer);
  } catch { av.kandidater = null; }
  kontekst.tegn();
}

export function avvikBedriftKort() {
  if (av.finnes !== true || !erSjef()) return null;
  const paa = avvikPaa();
  const bryter = el('input', { type: 'checkbox', id: 'avvik-bryter', role: 'switch', 'data-test': 'avvik-bryter', checked: paa, disabled: av.bytter, onchange: (e) => { e.target.blur(); settOppsett({ paa: e.target.checked }); } });
  const deler = [el('label', { klasse: 'ml-bryter', for: 'avvik-bryter' }, bryter, el('span', { tekst: 'Avvik og skader' }))];
  if (paa) {
    hentKandidater();
    const valgt = new Set((av.oppsett.faglig_ansvarlige ?? []).map((m) => m.bruker_id));
    const alle = av.kandidater ?? [];
    deler.push(el('h3', { klasse: 'avvik-h3', tekst: 'Faglig ansvarlig for avvik' }),
      el('div', { klasse: 'avvik-ansvarlige', 'data-test': 'avvik-ansvarlige' },
        ...alle.map((m) => el('label', { klasse: 'avvik-valg' },
          el('input', { type: 'checkbox', 'data-test': 'avvik-ansvarlig', 'data-bruker': m.bruker_id, checked: valgt.has(m.bruker_id), disabled: av.bytter,
            onchange: (e) => { e.target.blur(); const ny = new Set(valgt); if (e.target.checked) ny.add(m.bruker_id); else ny.delete(m.bruker_id); settOppsett({ ansvarlige: [...ny] }); } }),
          el('span', { tekst: `${m.navn} (${m.rolle === 'installator' ? 'installatør' : 'montør'})` }))),
        av.kandidater === null ? el('span', { klasse: 'liten', tekst: 'Henter …' }) : null),
      valgt.size ? null : el('p', { klasse: 'liten', 'data-test': 'avvik-ansvarlig-hjelp', tekst: R.ANSVARLIG_HJELP }));
  }
  return el('section', { klasse: 'kort ml-bedrift avvik-bedrift', 'data-test': 'avvik-bedrift' },
    ...deler,
    paa ? null : el('p', { klasse: 'liten', tekst: 'Av: ingen nye knapper i appen eller her. Slå på for at montørene skal kunne registrere avvik og skader.' }));
}

// ---------------------------------------------------------------- lista «Avvik» og ett avvik

export function avvikTittel(id) {
  if (id) return { tittel: R.typeNavn(av.liste.get(id)?.type), under: 'Avvik' };
  return { tittel: 'Avvik', under: 'Registrert i firmaet. Bare intern registrering – ingenting sendes til myndigheter.' };
}

/** Første linje av «Hva er galt?» (maks 90 tegn), så to avvik av samme type kan skilles i lista – som på iPhone. */
const galtLinje = (tekst) => { const l = String(tekst ?? '').split('\n').map((x) => x.trim()).find(Boolean) ?? ''; return l.length > 90 ? `${l.slice(0, 89)}…` : l; };

function koRad(k) {
  const sted = k.kundeId ? kundeNavn(k.kundeId) : 'Jobb';
  return el('div', { klasse: 'rad avvik-rad', 'data-test': 'avvik-ko', 'data-id': k.id },
    ikon('notat'),
    el('div', { klasse: 'midt' }, el('div', { klasse: 'tekst', tekst: R.typeNavn(k.type) }),
      el('div', { klasse: 'under', tekst: [sted, tid(k.tid), k.status === 'feil' ? k.feil : null].filter(Boolean).join(' · ') }),
      R.harTekst(k.type) && galtLinje(k.hvaGalt) ? el('div', { klasse: 'under', 'data-test': 'avvik-galt-linje', tekst: galtLinje(k.hvaGalt) }) : null),
    el('div', { klasse: 'hoyre' },
      el('span', { klasse: `brikke ${k.status === 'feil' ? 'ingen' : 'ml-vent'}`, tekst: k.status === 'feil' ? R.STATUS.kunne_ikke : R.STATUS.venter_nett }),
      k.status === 'feil' ? el('button', { type: 'button', klasse: 'knapp liten-knapp', tekst: 'Prøv igjen', onclick: () => { k.status = 'venter'; kontekst.tegn(); proevKoen({ ogsaaFeilet: true }); } }) : null,
      k.status === 'feil' ? el('button', { type: 'button', klasse: 'knapp liten-knapp', tekst: 'Kopier tekst', onclick: () => kopier(k) }) : null));
}

async function kopier(k) {
  const tekst = [R.typeNavn(k.type), k.hvaGalt ? `Hva er galt: ${k.hvaGalt}` : null, k.hvaGjort ? `Hva er gjort: ${k.hvaGjort}` : null].filter(Boolean).join('\n');
  try { await navigator.clipboard.writeText(tekst); vis('Teksten er kopiert.', { ms: 3000 }); } catch { vis('Kunne ikke kopiere. Marker teksten i avviket og kopier selv.', { feil: true }); }
}

function listeRad(a) {
  const under = [R.stedTekst(a, a.kunde_id ? kundeNavn(a.kunde_id) : ''), `registrert ${tid(a.registrert_tid)}`, `av ${R.navnEllerTidligere(a.registrert_av_navn, a.registrert_av, lager.epostNavn)}`].filter(Boolean).join(' · ');
  return el('div', { klasse: 'rad avvik-rad', 'data-test': 'avvik-rad', 'data-avvik': a.id, onclick: () => kontekst.gaaTil({ type: 'avvik', id: a.id }) },
    ikon('notat'),
    el('div', { klasse: 'midt' }, el('div', { klasse: 'tekst', tekst: R.typeNavn(a.type) }), el('div', { klasse: 'under', tekst: under }),
      R.harTekst(a.type) && galtLinje(a.hva_galt) ? el('div', { klasse: 'under', 'data-test': 'avvik-galt-linje', tekst: galtLinje(a.hva_galt) }) : null),
    el('div', { klasse: 'hoyre' }, el('span', { klasse: `brikke ${R.erApent(a) ? 'ml-vent' : 'ferdig'}`, 'data-test': 'avvik-status', tekst: R.statusTekst(a) })));
}

export function avvikVisning(id = null) {
  if (!kanSeAvvik()) return [el('div', { klasse: 'tom', tekst: 'Avvik og skader er slått av.' })];
  if (id) return enAvvik(id);
  const alle = R.sorter([...av.liste.values()]);
  const apne = R.antallApne(alle);
  const vist = R.filtrer(alle, av.filter === 'apne');
  const fane = (kode, tekst) => el('button', { type: 'button', klasse: `knapp${av.filter === kode ? ' valgt' : ''}`, 'data-test': `avvik-filter-${kode}`, 'aria-pressed': String(av.filter === kode), tekst,
    onclick: () => { av.filter = kode; kontekst.tegn(); } });
  return [
    el('div', { klasse: 'knapper avvik-filter' }, fane('apne', `Åpne (${apne})`), fane('alle', 'Alle')),
    ...[...ko.values()].map(koRad),
    ...vist.map(listeRad),
    !vist.length && !ko.size ? el('div', { klasse: 'tom', tekst: av.hentet ? (av.filter === 'apne' ? 'Ingen åpne avvik.' : 'Ingen avvik er registrert.') : 'Henter …' }) : null,
  ];
}

function enAvvik(id) {
  const a = av.liste.get(id);
  const topp = el('div', { klasse: 'ml-topp' }, el('button', { type: 'button', klasse: 'knapp', 'data-test': 'avvik-tilbake', tekst: '← Tilbake', onclick: () => kontekst.gaaTil({ type: 'avvik' }) }));
  if (!a) {
    if (!av.hentet) { hentAvvik().then(kontekst.tegn).catch(() => {}); return [topp, el('div', { klasse: 'tom', tekst: 'Henter …' })]; }
    // Varselet kan peke på et avvik som ikke er i lista ennå: hent det enkeltvis.
    hentEn(id);
    return [topp, el('div', { klasse: 'tom', tekst: 'Fant ikke avviket. Det kan være borte eller du har ikke tilgang.' })];
  }
  topp.append(el('span', { klasse: `brikke ${R.erApent(a) ? 'ml-vent' : 'ferdig'}`, 'data-test': 'avvik-status', tekst: R.statusTekst(a) }));
  const k = a.kunde_id ? lager.kunder.get(a.kunde_id) : null;
  const info = [
    ['Type', R.typeNavn(a.type)],
    ['Sted', a.kunde_fjernet ? 'Kunde fjernet' : (a.kunde_id ? kundeNavn(a.kunde_id) : null)],
    ['Jobb', a.oppgave_id ? (a.oppgave_fjernet ? 'Jobb fjernet' : (lager.oppgaver.get(a.oppgave_id)?.tekst || 'Jobb')) : null],
    ['Registrert', `${tid(a.registrert_tid)} av ${R.navnEllerTidligere(a.registrert_av_navn, a.registrert_av, lager.epostNavn)}`],
  ].filter(([, v]) => v);
  const kort = el('section', { klasse: 'kort ml-detalj avvik-detalj', 'data-test': 'avvik-detalj' },
    R.erApent(a) ? null : el('div', { klasse: 'ml-melding ok', 'data-test': 'avvik-lukket-banner', tekst: `Lukket internt${a.lukket_tid ? ` ${tid(a.lukket_tid)} av ${R.navnEllerTidligere(a.lukket_av_navn, a.lukket_av, lager.epostNavn)}` : ''}. Notater kan fortsatt skrives.` }),
    el('dl', {}, ...info.flatMap(([n, v]) => [el('dt', { tekst: n }), el('dd', { tekst: v })])));
  if (k && synlig(k) && !a.kunde_fjernet) kort.append(el('p', {}, el('button', { type: 'button', klasse: 'lenke', tekst: `Åpne ${k.navn}`, onclick: () => kontekst.gaaTil({ type: 'kunde', id: k.id }) })));
  if (R.harTekst(a.type)) {
    kort.append(el('h3', { klasse: 'avvik-h3', tekst: 'Hva er galt?' }), el('p', { klasse: 'avvik-tekst', 'data-test': 'avvik-hva-galt', tekst: a.hva_galt ?? '' }));
    if (a.hva_gjort) kort.append(el('h3', { klasse: 'avvik-h3', tekst: 'Hva er gjort?' }), el('p', { klasse: 'avvik-tekst', 'data-test': 'avvik-hva-gjort', tekst: a.hva_gjort }));
    kort.append(el('h3', { klasse: 'avvik-h3', tekst: 'Notater' }));
    const notater = a.notater ?? [];
    if (!notater.length) kort.append(el('p', { klasse: 'liten', tekst: 'Ingen notater ennå.' }));
    for (const n of notater) {
      kort.append(el('div', { klasse: 'avvik-notat', 'data-test': 'avvik-notat' },
        el('div', { klasse: 'liten' }, `${R.navnEllerTidligere(n.skrevet_av_navn, n.skrevet_av, lager.epostNavn)} · ${tid(n.tid)}`),
        el('div', { klasse: 'avvik-tekst', tekst: n.tekst })));
    }
    for (const n of [...notatKo.values()].filter((x) => x.avvikId === a.id)) {
      kort.append(el('div', { klasse: 'avvik-notat', 'data-test': 'avvik-notat-ko' },
        el('div', { klasse: 'liten', tekst: n.status === 'feil' ? `Kunne ikke lagres: ${n.feil}` : R.STATUS.venter_nett }), el('div', { klasse: 'avvik-tekst', tekst: n.tekst }),
        n.status === 'feil' ? el('button', { type: 'button', klasse: 'knapp liten-knapp', tekst: 'Prøv igjen', onclick: () => { n.status = 'venter'; kontekst.tegn(); proevKoen(); } }) : null,
        n.status === 'feil' ? el('button', { type: 'button', klasse: 'knapp liten-knapp', tekst: 'Kopier tekst', onclick: () => navigator.clipboard?.writeText(n.tekst).then(() => vis('Teksten er kopiert.', { ms: 3000 })).catch(() => {}) }) : null));
    }
    if (R.kanNotat(a, av.oppsett)) kort.append(notatSkjema(a));
  } else {
    kort.append(el('p', { klasse: 'liten', 'data-test': 'avvik-person-info', tekst: 'Denne typen har ingen tekst og ingen notater. Bare dato, sted, hvem som registrerte og status.' }));
  }
  if (R.kanLukke(a, av.oppsett)) {
    kort.append(el('h3', { klasse: 'avvik-h3', tekst: 'Er avviket håndtert?' }),
      el('p', { klasse: 'liten', tekst: 'Lagre over gjelder bare notatet. Lukket internt setter hele avviket til lukket, og det kan ikke åpnes igjen.' }),
      el('div', { klasse: 'knapper' }, el('button', { type: 'button', klasse: 'knapp', 'data-test': 'avvik-lukk', tekst: 'Lukket internt', onclick: () => lukk(a.id) })));
  }
  return [topp, kort];
}

function notatSkjema(a) {
  let u = notatUtkast.get(a.id);
  const felt = el('textarea', { id: 'avvik-notat-tekst', 'data-test': 'avvik-notat-tekst', maxlength: String(R.MAKS_TEKST), rows: '3', 'aria-label': 'Skriv notat', placeholder: 'Skriv notat',
    oninput: (e) => { u = { id: u?.id ?? crypto.randomUUID(), tekst: e.target.value }; notatUtkast.set(a.id, u); } });
  felt.value = u?.tekst ?? '';
  return el('form', { klasse: 'avvik-notatskjema', onsubmit: (e) => {
    e.preventDefault();
    const tekst = R.rens(felt.value);
    if (!tekst) { vis('Skriv et notat først.', { feil: true, ms: 4000 }); return; }
    const id = notatUtkast.get(a.id)?.id ?? crypto.randomUUID();
    const n = { id, avvikId: a.id, tekst, status: 'sender', feil: null, opptatt: false };
    u = undefined; notatKo.set(id, n); notatUtkast.delete(a.id); // tekstfeltet tømmes (neste notat får ny id), notatet ligger i køen til serveren har svart
    sendNotat(n).then(() => { if (n.status === 'venter') vis('Venter på nett – notatet sendes av seg selv. La fanen stå åpen.', { ms: 8000 }); });
    kontekst.tegn();
  } },
    felt,
    el('div', { klasse: 'knapper' }, el('button', { type: 'submit', klasse: 'hoved', 'data-test': 'avvik-notat-lagre', tekst: 'Lagre' })));
}

async function lukk(id) {
  if (!(await bekreft('Sette avviket til «Lukket internt»?', 'Et lukket avvik kan ikke åpnes igjen. Notater kan fortsatt skrives.', 'Lukket internt'))) return;
  try {
    const rad = await rpc('avvik_lukk', { p_id: id });
    if (rad?.id) av.liste = R.flettInn(av.liste, [rad]);
    vis('Avviket er lukket internt.', { ms: 4000 });
  } catch (e) { vis(R.feilTekst(e), { feil: true }); }
  kontekst.tegn();
}

async function hentEn(id) {
  if (hentEnId === id) return;
  hentEnId = id;
  try {
    const rad = await rpc('avvik_hent', { p_id: id });
    if (rad?.id) { av.liste = R.flettInn(av.liste, [rad]); kontekst.tegn(); }
  } catch (e) { if (R.erMidlertidig(e)) setTimeout(() => { hentEnId = null; }, 30_000); /* ellers: ikke tilgang / finnes ikke, meldingen står */ }
}
let hentEnId = null;
