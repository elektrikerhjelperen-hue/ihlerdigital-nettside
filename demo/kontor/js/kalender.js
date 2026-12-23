// Kalender på kontorsiden (tillegg til jobb 1166, Kristian 7.12 kl. 14:17; format fra jobb 1178).
// Dag: én kolonne per montør med klokkeslett. Uke: én rad per montør, mandag–søndag.
// Dra en jobb for å flytte dag/tid og montør; trykk i en tom rute for å lage en ny jobb der.
// Lagring: oppgave.data.frist (dag), data.tidFra/tidTil (minutter fra midnatt), oppgave_tildeling (montør) – se kalendertid.js.
// All tekst med textContent (el()).
import {
  lager, synlig, erFerdig, frist, tildeltTil, montor, endreOppgave, tildel, nyOppgave,
} from './data.js';
import { dagStart } from './flett.js';
import { $, el, DAG, DAG_LANG, MND, MND_LANG, idag, pluss, sammeDag, isoDag, fraIsoDag, vis, gjor, datoKort, registrerDialog, naarFerdigSkrevet, gyldigDato } from './ui.js';
import { tidFor, tidTekst, klokkeslett, tidFraSkjema, rund, flyttetTid, ukeStart, ukenummer, spor, timeSpenn, STANDARD_LENGDE } from './kalendertid.js';

const TIME_PX = 56; // høyde per time i dagsvisningen
const UTEN = '__uten'; // kolonnen/raden for jobber uten montør

let ctx = null;
/** app.js gir: aapnePanel(id), valgt() → id, montorer() → medlemmer, kunder() → kunder, tegn(). */
export function settOppKalender(c) { ctx = c; }
// Jobb 1517: kalenderens «Ny jobb» med skrevet tekst legges tilbake etter ny innlogging (Esc spør, F5 varsler: ui.js vaktDialog).
registrerDialog('kal-ny', () => { if (lager.kanEndre) nyJobbDialog({ dag: idag(), rad: null }); });

// Hvor man står i kalenderen (bare i minnet, nullstilles ved utlogging).
let modus = 'uke';
let dato = idag();
let rull = null; // rulleposisjon i dagsvisningen, så en ny tegning (hvert 15. s) ikke hopper
let utenAapen = false; // «Åpne jobber uten dag» åpen/lukket (huskes mellom tegningene)
let grepMin = 0; // hvor langt ned i jobben man tok tak (minutter), så jobben havner der den slippes
export function tomKalender() { modus = 'uke'; dato = idag(); rull = null; utenAapen = false; }

const p = (s) => s.replace(/^./, (c) => c.toUpperCase());

/** Jobbene i kalenderen: synlige, med dag. Ferdige vises dempet. */
function jobber() {
  return [...lager.oppgaver.values()].filter((o) => synlig(o) && frist(o));
}

function radIder() {
  const m = ctx.montorer().map((x) => x.medlem_id);
  // Tildelt en som ikke er med lenger: egen rad, så jobben ikke forsvinner fra kalenderen.
  for (const o of jobber()) { const t = tildeltTil(o); if (t && !m.includes(t)) m.push(t); }
  return [...m, UTEN];
}
const radNavn = (id) => (id === UTEN ? 'Ikke tildelt' : (montor(id)?.navn ?? 'Ukjent montør') + (montor(id) && !montor(id).aktiv ? ' (ikke med lenger)' : ''));
const iRad = (o, id) => (tildeltTil(o) ?? UTEN) === id;

export function kalenderTittel() {
  if (modus === 'dag') return { tittel: 'Kalender', under: `${datoLang(dato)}` };
  const s = ukeStart(dato); const e = pluss(s, 6);
  const periode = s.getMonth() === e.getMonth() ? `${s.getDate()}.–${e.getDate()}. ${MND[e.getMonth()]}` : `${s.getDate()}. ${MND[s.getMonth()]} – ${e.getDate()}. ${MND[e.getMonth()]}`;
  return { tittel: 'Kalender', under: `uke ${ukenummer(s)} · ${periode}` };
}
const datoLang = (d) => `${DAG_LANG[d.getDay()]} ${d.getDate()}. ${MND_LANG[d.getMonth()]}`;

export function kalenderVisning() {
  const kan = lager.kanEndre;
  const bytt = (n) => { dato = modus === 'dag' ? pluss(dato, n) : pluss(dato, 7 * n); rull = null; ctx.tegn(); };
  const verktoy = el('div', { klasse: 'kal-verktoy' },
    el('div', { klasse: 'segment', role: 'group', 'aria-label': 'Visning' },
      el('button', { type: 'button', klasse: modus === 'dag' ? 'valgt' : '', 'aria-pressed': String(modus === 'dag'), 'data-test': 'kal-dag', tekst: 'Dag', onclick: () => { modus = 'dag'; ctx.tegn(); } }),
      el('button', { type: 'button', klasse: modus === 'uke' ? 'valgt' : '', 'aria-pressed': String(modus === 'uke'), 'data-test': 'kal-uke', tekst: 'Uke', onclick: () => { modus = 'uke'; ctx.tegn(); } })),
    el('button', { type: 'button', klasse: 'knapp', 'aria-label': modus === 'dag' ? 'Forrige dag' : 'Forrige uke', 'data-test': 'kal-forrige', tekst: '‹', onclick: () => bytt(-1) }),
    el('button', { type: 'button', klasse: 'knapp', 'data-test': 'kal-idag', tekst: 'I dag', onclick: () => { dato = idag(); rull = null; ctx.tegn(); } }),
    el('button', { type: 'button', klasse: 'knapp', 'aria-label': modus === 'dag' ? 'Neste dag' : 'Neste uke', 'data-test': 'kal-neste', tekst: '›', onclick: () => bytt(1) }),
    gaaTilDato(),
    kan ? el('button', { type: 'button', klasse: 'hoved', 'data-test': 'kal-ny-knapp', tekst: '+ Ny jobb', onclick: () => nyJobbDialog({ dag: dagStart(dato), rad: undefined }) }) : null,
    el('span', { klasse: 'fyll' }),
    el('span', { klasse: 'liten', tekst: kan ? 'Dra jobbene for å flytte. Trykk i en tom rute for ny jobb.' : 'Bare lesing.' }));
  return [verktoy, utenDag(), modus === 'dag' ? dagVisning() : ukeVisning()];
}

// K2: kalenderen bytter først når datoen er ferdig skrevet (ellers tegnes siden på nytt etter to siffer).
function gaaTilDato() {
  const felt = el('input', { type: 'date', klasse: 'kal-dato', 'aria-label': 'Gå til dato', value: isoDag(dato) });
  return naarFerdigSkrevet(felt, () => {
    if (!gyldigDato(felt.value) || felt.value === isoDag(dato)) return;
    dato = fraIsoDag(felt.value); rull = null;
    felt.blur(); // står markøren her, tegnes ikke hovedfeltet
    ctx.tegnSnart();
  });
}

// ---------------------------------------------------------------- jobb uten dag (kan dras inn)

function utenDag() {
  const aapne = [...lager.oppgaver.values()].filter((o) => synlig(o) && !erFerdig(o) && !frist(o))
    .sort((a, b) => (b.data?.opprettet ?? 0) - (a.data?.opprettet ?? 0));
  if (!aapne.length) return null;
  return el('details', { klasse: 'kal-uten', 'data-test': 'kal-uten-dag', open: utenAapen, ontoggle: (e) => { utenAapen = e.target.open; } },
    el('summary', { tekst: `Åpne jobber uten dag (${aapne.length})${lager.kanEndre ? ' – dra dem inn i kalenderen' : ''}` }),
    el('div', { klasse: 'kal-uten-liste' }, ...aapne.map((o) => brikke(o, { visTid: false }))));
}

// ---------------------------------------------------------------- en jobb

function brikke(o, { visTid = true, stil = '' } = {}) {
  const k = o.kunde_id ? lager.kunder.get(o.kunde_id) : null;
  const ferdig = erFerdig(o);
  const forfalt = !ferdig && frist(o) && frist(o) < idag();
  const kan = lager.kanEndre && !ferdig;
  const b = el('div', {
    klasse: `kal-jobb${ferdig ? ' ferdig' : ''}${forfalt ? ' forfalt' : ''}${ctx.valgt() === o.id ? ' valgt' : ''}`,
    'data-oppgave': o.id, 'data-test': 'kal-jobb', role: 'button', tabindex: '0', style: stil,
    title: [tidTekst(o), o.tekst, k?.navn, k?.adresse, ferdig ? 'Ferdig' : null].filter(Boolean).join(' · '),
    onclick: (e) => { e.stopPropagation(); ctx.aapnePanel(o.id); },
    onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ctx.aapnePanel(o.id); } },
  },
  // I uka står bare klokkeslettet på jobber med tid (jobb uten tid = hele dagen, trenger ikke merke).
  visTid && !(modus === 'uke' && tidFor(o).heleDagen) ? el('span', { klasse: 'kal-tid', tekst: ferdig ? `✓ ${tidTekst(o)}` : tidTekst(o) })
    : ferdig ? el('span', { klasse: 'kal-tid', tekst: '✓ Ferdig' }) : null,
  el('span', { klasse: 'kal-tekst', tekst: o.tekst || '(uten tekst)' }),
  k ? el('span', { klasse: 'kal-kunde', tekst: k.adresse ? `${k.navn}, ${k.adresse}` : k.navn }) : null);
  if (kan) {
    b.draggable = true;
    b.addEventListener('dragstart', (e) => {
      e.dataTransfer.setData('text/x-oppgave', o.id); e.dataTransfer.effectAllowed = 'move';
      // Tatt tak midt i en jobb i dagsvisningen: hold samme avstand til toppen når den slippes.
      const t = tidFor(o);
      grepMin = modus === 'dag' && !t.heleDagen && visTid ? Math.max(0, ((e.clientY - b.getBoundingClientRect().top) / TIME_PX) * 60) : 0;
      b.classList.add('drar');
    });
    b.addEventListener('dragend', () => b.classList.remove('drar'));
  }
  return b;
}

// ---------------------------------------------------------------- slipp

function slippbar(node, { naarSlipp, overKlasse = 'slipp' }) {
  if (!lager.kanEndre) return;
  node.addEventListener('dragover', (e) => {
    if (!e.dataTransfer.types.includes('text/x-oppgave')) return;
    e.preventDefault(); e.dataTransfer.dropEffect = 'move'; node.classList.add(overKlasse);
  });
  node.addEventListener('dragleave', (e) => { if (!node.contains(e.relatedTarget)) node.classList.remove(overKlasse); });
  node.addEventListener('drop', (e) => {
    e.preventDefault(); e.stopPropagation(); node.classList.remove(overKlasse);
    const id = e.dataTransfer.getData('text/x-oppgave');
    if (id && lager.oppgaver.has(id)) naarSlipp(id, e);
  });
}

/**
 * Flytter en jobb: ny dag, ev. ny tid ({tidFra,tidTil} eller 'hele' = uten tid, undefined = som før) og ev. ny montør.
 * Bare feltene som faktisk endres sendes (K8), med «Angre».
 */
export async function flyttJobb(id, { dag, tid, rad }) {
  const o = lager.oppgaver.get(id);
  if (!o) return;
  const for_ = { frist: frist(o), tidFra: o.data?.tidFra ?? null, tidTil: o.data?.tidTil ?? null, montor: tildeltTil(o) };
  const e = {};
  if (dag && !sammeDag(for_.frist, dag)) e.frist = dag;
  if (tid === 'hele') { if (for_.tidFra != null || for_.tidTil != null) { e.tidFra = null; e.tidTil = null; } }
  else if (tid) {
    if (tid.tidFra !== for_.tidFra) e.tidFra = tid.tidFra;
    if (tid.tidTil !== for_.tidTil) e.tidTil = tid.tidTil;
  }
  const nyMontor = rad === undefined ? for_.montor : (rad === UTEN ? null : rad);
  const montorEndres = nyMontor !== for_.montor;
  if (!Object.keys(e).length && !montorEndres) return;
  await gjor(async () => {
    if (Object.keys(e).length) await endreOppgave(id, e);
    if (montorEndres) {
      try { await tildel(id, nyMontor); } catch (f) {
        // Dag/tid er lagret, montøren ikke: si det rett ut (ellers tror man at ingenting ble flyttet).
        if (Object.keys(e).length) { f.message = `Dag/tid er flyttet, men montøren ble ikke byttet: ${f.message || 'feil'}`; }
        throw f;
      }
    }
    const o2 = lager.oppgaver.get(id);
    const satt = { frist: frist(o2)?.getTime() ?? null, tidFra: o2.data?.tidFra ?? null, tidTil: o2.data?.tidTil ?? null, montor: tildeltTil(o2) };
    const hvor = [datoKort(frist(o2)), tidFor(o2).heleDagen ? null : tidTekst(o2), montorEndres ? (nyMontor ? montor(nyMontor)?.navn : 'ikke tildelt') : null].filter(Boolean).join(', ');
    vis(`Flyttet: ${hvor}.${montorEndres && nyMontor ? ' Varsel sendes.' : ''}`, {
      // Angre setter bare tilbake felt som fortsatt har verdien flyttingen satte (en annen kan ha endret dem siden).
      angre: async () => {
        const n = lager.oppgaver.get(id);
        if (!n) return;
        const tilbake = {};
        if ('frist' in e && (frist(n)?.getTime() ?? null) === satt.frist) tilbake.frist = for_.frist;
        if ('tidFra' in e && (n.data?.tidFra ?? null) === satt.tidFra) tilbake.tidFra = for_.tidFra;
        if ('tidTil' in e && (n.data?.tidTil ?? null) === satt.tidTil) tilbake.tidTil = for_.tidTil;
        if (Object.keys(tilbake).length) await endreOppgave(id, tilbake);
        if (montorEndres && tildeltTil(n) === satt.montor) await tildel(id, for_.montor);
      },
    });
  });
}

// ---------------------------------------------------------------- dag

function dagVisning() {
  const d = dagStart(dato);
  const rader = radIder();
  const dagens = jobber().filter((o) => sammeDag(frist(o), d));
  const medTid = dagens.filter((o) => !tidFor(o).heleDagen);
  const spenn = timeSpenn(medTid.map((o) => tidFor(o)));
  const hoyde = ((spenn.til - spenn.fra) / 60) * TIME_PX;
  const iDag = sammeDag(d, idag());
  // «Hele dagen» står fast øverst (sticky) og har samme høyde i alle kolonnene, så klokkeslettene står på linje.
  const flestHele = Math.max(0, ...rader.map((rid) => dagens.filter((o) => iRad(o, rid) && tidFor(o).heleDagen).length));
  const heleStil = `height:${Math.max(44, 8 + flestHele * 39)}px`;

  const timer = el('div', { klasse: 'kal-timer', style: `height:${hoyde}px` },
    ...Array.from({ length: (spenn.til - spenn.fra) / 60 }, (_, i) => el('div', { klasse: 'kal-time', style: `top:${i * TIME_PX}px`, tekst: klokkeslett(spenn.fra + i * 60) })));

  const kolonner = rader.map((rid) => {
    const mine = dagens.filter((o) => iRad(o, rid));
    const hele = mine.filter((o) => tidFor(o).heleDagen);
    const tidde = mine.filter((o) => !tidFor(o).heleDagen);
    const plass = spor(tidde.map((o) => ({ id: o.id, ...tidFor(o) })));
    const heleCelle = el('div', { klasse: 'kal-hele', style: heleStil, 'data-test': `kal-hele-${rid === UTEN ? 'uten' : rid}`, title: 'Hele dagen' }, ...hele.map((o) => brikke(o, { visTid: false })));
    slippbar(heleCelle, { naarSlipp: (id) => flyttJobb(id, { dag: d, tid: 'hele', rad: rid }) });
    if (lager.kanEndre) heleCelle.addEventListener('click', (e) => { if (e.target === heleCelle) nyJobbDialog({ dag: d, rad: rid }); });

    const kropp = el('div', { klasse: 'kal-kropp', 'data-test': `kal-kol-${rid === UTEN ? 'uten' : rid}`, 'data-rad': rid, style: `height:${hoyde}px` },
      ...tidde.map((o) => {
        const t = tidFor(o);
        const s = plass.get(o.id);
        const topp = ((t.fra - spenn.fra) / 60) * TIME_PX;
        const h = Math.max(((t.til - t.fra) / 60) * TIME_PX - 2, 24);
        return brikke(o, { stil: `top:${topp}px;height:${h}px;left:calc(${(s.spor / s.antall) * 100}% + 2px);width:calc(${100 / s.antall}% - 4px)` });
      }));
    if (iDag) {
      const naa = new Date(); const m = naa.getHours() * 60 + naa.getMinutes();
      if (m >= spenn.fra && m <= spenn.til) kropp.append(el('div', { klasse: 'kal-naa', style: `top:${((m - spenn.fra) / 60) * TIME_PX}px`, 'aria-hidden': 'true' }));
    }
    const minUt = (e) => {
      const y = e.clientY - kropp.getBoundingClientRect().top;
      return spenn.fra + (y / TIME_PX) * 60;
    };
    slippbar(kropp, { naarSlipp: (id, e) => flyttJobb(id, { dag: d, tid: flyttetTid(lager.oppgaver.get(id), rund(minUt(e) - grepMin)), rad: rid }) });
    if (lager.kanEndre) {
      kropp.addEventListener('click', (e) => {
        if (e.target !== kropp) return;
        const fra = Math.floor(minUt(e) / 30) * 30;
        nyJobbDialog({ dag: d, rad: rid, fra, til: Math.min(1440, fra + STANDARD_LENGDE) });
      });
    }
    return el('div', { klasse: 'kal-kol' },
      el('div', { klasse: `kal-kolhode${rid === UTEN ? ' uten' : ''}`, tekst: radNavn(rid) }),
      heleCelle, kropp);
  });

  const rammeKropp = el('div', { klasse: 'kal-dagramme', 'data-test': 'kal-dagvisning' },
    el('div', { klasse: 'kal-kol kal-timekol' }, el('div', { klasse: 'kal-kolhode', tekst: '' }), el('div', { klasse: 'kal-hele kal-hele-navn', style: heleStil, tekst: 'Hele dagen' }), timer),
    ...kolonner);
  rammeKropp.addEventListener('scroll', () => { rull = { x: rammeKropp.scrollLeft, y: rammeKropp.scrollTop }; });
  // Etter tegning: samme rulleplass som før (eller 07:00 første gang).
  requestAnimationFrame(() => {
    if (!rammeKropp.isConnected) return;
    if (rull) { rammeKropp.scrollLeft = rull.x; rammeKropp.scrollTop = rull.y; }
    else rammeKropp.scrollTop = Math.max(0, ((7 * 60 - spenn.fra) / 60) * TIME_PX);
  });
  return el('div', { klasse: 'kal' }, el('h2', { klasse: `kal-dagnavn${iDag ? ' idag' : ''}`, tekst: p(datoLang(d)) + (iDag ? ' · i dag' : '') }), rammeKropp);
}

// ---------------------------------------------------------------- uke

function ukeVisning() {
  const s = ukeStart(dato);
  const dager = Array.from({ length: 7 }, (_, i) => pluss(s, i));
  const alle = jobber().filter((o) => frist(o) >= s && frist(o) < pluss(s, 7));
  const rekkefolge = (a, b) => {
    const ta = tidFor(a); const tb = tidFor(b);
    return Number(!ta.heleDagen) - Number(!tb.heleDagen) || (ta.fra ?? 0) - (tb.fra ?? 0) || (a.data?.opprettet ?? 0) - (b.data?.opprettet ?? 0);
  };
  const hode = el('tr', {}, el('th', { klasse: 'kal-rad-navn', scope: 'col', tekst: 'Montør' }),
    ...dager.map((d) => el('th', { scope: 'col', klasse: sammeDag(d, idag()) ? 'idag' : '' },
      el('button', { type: 'button', klasse: 'lenke', title: 'Vis dagen', onclick: () => { dato = d; modus = 'dag'; rull = null; ctx.tegn(); } },
        el('span', { klasse: 'kal-ukedag', tekst: p(DAG[d.getDay()]) }), ' ', el('span', { tekst: `${d.getDate()}.${d.getMonth() + 1}.` })))));
  const rader = radIder().map((rid) => el('tr', { 'data-rad': rid },
    el('th', { scope: 'row', klasse: `kal-rad-navn${rid === UTEN ? ' uten' : ''}`, tekst: radNavn(rid) }),
    ...dager.map((d) => {
      const her = alle.filter((o) => iRad(o, rid) && sammeDag(frist(o), d)).sort(rekkefolge);
      const celle = el('td', { klasse: `kal-celle${sammeDag(d, idag()) ? ' idag' : ''}`, 'data-test': `kal-celle-${rid === UTEN ? 'uten' : rid}-${isoDag(d)}` },
        ...her.map((o) => brikke(o)));
      slippbar(celle, { naarSlipp: (id) => flyttJobb(id, { dag: d, rad: rid }) });
      if (lager.kanEndre) celle.addEventListener('click', (e) => { if (e.target === celle) nyJobbDialog({ dag: d, rad: rid }); });
      return celle;
    })));
  return el('div', { klasse: 'kal kal-ukeramme', 'data-test': 'kal-ukevisning' },
    el('table', { klasse: 'kal-uke' }, el('thead', {}, hode), el('tbody', {}, ...rader)));
}

// ---------------------------------------------------------------- ny jobb fra kalenderen

function nyJobbDialog({ dag, rad, fra = null, til = null }) {
  const d = $('dialog');
  const tekst = el('input', { id: 'k-tekst', maxlength: '500', autocomplete: 'off', required: true, placeholder: 'F.eks. Bytte jordfeilbryter' });
  const kunde = el('select', { id: 'k-kunde' }, el('option', { value: '', tekst: 'Ingen kunde' }),
    ...ctx.kunder().map((k) => el('option', { value: k.id, tekst: k.adresse ? `${k.navn}, ${k.adresse}` : k.navn })));
  const mont = el('select', { id: 'k-montor' }, el('option', { value: '', tekst: 'Ikke tildelt' }),
    ...ctx.montorer().map((m) => el('option', { value: m.medlem_id, tekst: m.navn, selected: m.medlem_id === rad })));
  const dagInp = el('input', { id: 'k-dag', type: 'date', required: true, value: isoDag(dag) });
  const fraInp = el('input', { id: 'k-fra', type: 'time', step: '900', value: fra != null ? klokkeslett(fra) : '' });
  const tilInp = el('input', { id: 'k-til', type: 'time', step: '900', value: til != null ? klokkeslett(til) : '' });
  const feil = el('p', { klasse: 'feil', role: 'alert', hidden: true });
  const skjema = el('form', { method: 'dialog', klasse: 'kal-ny', 'data-test': 'kal-ny', 'data-skjema': 'kal-ny' },
    el('h2', { tekst: 'Ny jobb i kalenderen' }),
    el('label', { for: 'k-tekst', tekst: 'Jobb' }), tekst,
    el('label', { for: 'k-kunde', tekst: 'Kunde / adresse' }), kunde,
    el('label', { for: 'k-montor', tekst: 'Montør' }), mont,
    el('div', { klasse: 'to-kol' },
      el('div', {}, el('label', { for: 'k-dag', tekst: 'Dag' }), dagInp),
      el('div', {}, el('label', { for: 'k-fra', tekst: 'Tid (tom = hele dagen)' }),
        el('div', { klasse: 'tid-fra-til' }, fraInp, el('span', { tekst: '–' }), tilInp))),
    feil,
    el('div', { klasse: 'knapper' }, el('button', { type: 'submit', klasse: 'hoved', 'data-test': 'kal-ny-lagre', tekst: 'Lag jobb' }),
      el('button', { type: 'button', klasse: 'knapp', tekst: 'Avbryt', onclick: () => d.close() })));
  skjema.addEventListener('submit', async (e) => {
    e.preventDefault();
    const t = tidFraSkjema(fraInp.value, tilInp.value);
    if (t.feil) { feil.textContent = t.feil; feil.hidden = false; return; }
    const dg = fraIsoDag(dagInp.value);
    if (!tekst.value.trim() || !dg) return;
    const knapp = skjema.querySelector('.hoved'); knapp.disabled = true;
    const o = await gjor(() => nyOppgave({ tekst: tekst.value, kundeId: kunde.value || null, frist: dg, medlemId: mont.value || null, tidFra: t.tidFra, tidTil: t.tidTil }));
    knapp.disabled = false;
    if (!o) return;
    d.close();
    if (o.tildelFeil) vis('Jobben er laget, men montøren ble ikke tildelt. Velg montør i jobben.', { feil: true });
    else vis(`Jobben er lagt inn ${datoKort(dg)}${t.tidFra != null ? ` ${tidTekst(o)}` : ''}.`, { ms: 4000 });
    ctx.tegn();
  });
  $('melding').hidden = true; // en gammel melding (f.eks. feil i et annet skjema) skal ikke stå bak dialogen
  d.replaceChildren(skjema); d.showModal(); tekst.focus();
}
