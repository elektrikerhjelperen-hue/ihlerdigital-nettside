// Min dag (montør på mobil): egne avtaler for dagen med adresse, Naviger, ring og ferdig-markering.
import { el, vis as melding, feiltekst, erIos, erMac, erAndroid, ikon, gjor, typeMerke } from './ui.js';
import { TYPER, dagStart, pluss, datoLang, tidsrom, fullAdresse, kartLenke, vedMin } from './tid.js';
import { S, paaminnelserPa as paaminnelsePa, kanSe, erPlanlegger, hentAvtaler, medlem, visningsnavn, farge, hentMaler } from './data.js';
import { ferdigKnappTrykket, apneSjekkliste, ferdigTekst, vedSjekkEndring, sjekkVenterTekst } from './sjekkliste.js';
import { skjemaBoks } from './skjema.js';
import { bildeKnapper, bildeBoks } from './bilder.js';
import { slagFor, SLAG } from './sjekklogikk.js';
import { jobbNotatBoks } from './notat.js';
import { minePaaminnelser, paaminnelseSkjema, oppdaterPaaminnelser } from './paaminnelser.js';
import { apneAvtale } from './avtaledialog.js';

const M = { rot: null, dato: dagStart(new Date()), avtaler: [], nokkel: '', notatApne: new Set(), pm: null, pmNokkel: '' };

export function nullstill() { M.rot = null; M.dato = dagStart(new Date()); M.avtaler = []; M.nokkel = ''; M.notatApne = new Set(); M.pm = null; M.pmNokkel = ''; }

export async function vis(rot) {
  M.rot = rot;
  await last();
}

export const oppfrisk = () => last({ stille: true });

let tilBil = null;
/** app.js: slå på bil-modus. */
export function vedBil(fn) { tilBil = fn; }
let tilAvvik = null;
/** app.js: åpne «Meld avvik» (med kunden når den meldes fra en jobb). */
export function vedAvvik(fn) { tilAvvik = fn; }

// Sluttkontroll som venter på nett (jobb 1336): merket på jobbkortet følger med; fullført = hent jobbene på nytt.
vedSjekkEndring((id, hva) => {
  if (!M.rot) return;
  if (hva === 'fullfort') { gjor(last); return; }
  const merke = M.rot.querySelector(`[data-sjekkvent="${CSS.escape(id)}"]`);
  if (merke) { const t = sjekkVenterTekst(id); merke.textContent = t; merke.hidden = !t; }
});

let nr = 0;
async function last({ stille = false } = {}) {
  const mitt = ++nr;
  const [rader, maler, pm] = await Promise.all([hentAvtaler(M.dato, pluss(M.dato, 1), { bareMine: true }), hentMaler().catch(() => null),
    minePaaminnelser({ vedEndring: () => gjor(last) }).catch(() => null)]); // «Mine påminnelser» (jobb 1688): ingen feil her stopper jobbene
  if (mitt !== nr || !M.rot) return;
  M.maler = maler;
  const pmNokkel = pm ? [...pm.querySelectorAll('[data-paaminnelse]')].map((x) => x.dataset.paaminnelse).join(',') : '';
  const nokkel = JSON.stringify(rader.map((a) => [a.id, a.versjon]));
  if (stille && nokkel === M.nokkel && pmNokkel === M.pmNokkel) return;
  M.avtaler = rader; M.nokkel = nokkel; M.pm = pm; M.pmNokkel = pmNokkel;
  oppdaterPaaminnelser();
  tegn();
}

function bla(n) { M.dato = pluss(M.dato, n); gjor(last); }

function tegn() {
  const meg = medlem(S.firma.medlem_id);
  const fornavn = visningsnavn(meg).split(' ')[0];
  const idag = dagStart(new Date()).getTime() === M.dato.getTime();
  const igjen = M.avtaler.filter((a) => !a.ferdig_tid).length;
  const datoTekst = datoLang(M.dato);
  M.rot.replaceChildren(
    el('div', { klasse: 'mhode' },
      el('div', { klasse: 'dato', tekst: datoTekst[0].toUpperCase() + datoTekst.slice(1) }),
      el('h1', { tekst: `Hei, ${fornavn}` }),
      el('div', { klasse: 'muted', id: 'mindag-antall', hidden: !M.avtaler.length, tekst: M.avtaler.length ? `${M.avtaler.length} ${M.avtaler.length === 1 ? 'jobb' : 'jobber'}${igjen < M.avtaler.length ? ` · ${igjen} igjen` : ''}` : '' }), // tom dag: teksten under sier det
      el('div', { klasse: 'rad' }, el('div', { klasse: 'datonav' },
        el('button', { type: 'button', 'aria-label': 'Forrige dag', tekst: '‹', onclick: () => bla(-1) }),
        el('button', { type: 'button', tekst: idag ? 'I dag' : 'Til i dag', onclick: () => { M.dato = dagStart(new Date()); gjor(last); } }),
        el('button', { type: 'button', 'aria-label': 'Neste dag', tekst: '›', onclick: () => bla(1) })),
        el('div', { klasse: 'rad' },
          kanSe('avvik') ? el('button', { type: 'button', klasse: 'knapp lys', id: 'mindag-avvik', onclick: () => tilAvvik?.({}) }, ikon('avvik'), 'Meld avvik') : '',
          el('button', { type: 'button', klasse: 'knapp lys', id: 'bil-pa', onclick: () => tilBil?.() }, ikon('bil'), 'Bil-modus')))),
    M.pm ?? '',
    M.avtaler.length ? '' : tomDag(idag),
    ...M.avtaler.map(jobbKort));
}

// Ingen jobber (jobb 1783, Marcus' første dag: bare en tom mørk boks): si det rett ut og hva man kan gjøre. Den som planlegger
// får «Ny jobb» (på seg selv, denne dagen) og kalenderen; de andre får vite hvor jobbene kommer fra.
function tomDag(idag) {
  const planlegger = erPlanlegger();
  const nyJobb = async () => {
    const start = idag ? undefined : vedMin(M.dato, 8 * 60);
    if (await apneAvtale({ forslag: { montor_id: S.firma.medlem_id, ...(start ? { start } : {}) } })) await gjor(last);
  };
  return el('section', { klasse: 'tomdag', id: 'mindag-tom' },
    el('p', { klasse: 'tomdag-tittel', tekst: idag ? 'Ingen jobber på deg i dag.' : 'Ingen jobber på deg denne dagen.' }),
    el('p', { klasse: 'muted', tekst: planlegger ? 'Sett opp en jobb her, eller se hva de andre har i kalenderen.' : 'Jobbene du blir satt opp på, kommer hit med adresse og Naviger.' }),
    planlegger ? el('div', { klasse: 'rad' },
      el('button', { type: 'button', klasse: 'knapp gul', id: 'mindag-ny-jobb', onclick: nyJobb }, ikon('pluss'), 'Ny jobb'),
      kanSe('kalender') ? el('a', { klasse: 'knapp lys', id: 'mindag-kalender', href: '#kalender' }, ikon('kalender'), 'Kalenderen') : '') : '');
}

function jobbKort(a) {
  const t = TYPER[a.type] ?? { navn: a.type };
  const slag = kanSe('sjekkliste') ? slagFor(a.type, M.maler) : null;
  // Bildene på jobben: miniatyrer + «Ta bilde» (kamera) rett på kortet.
  const bilder = bildeBoks({ kunde: a.kunde_id, avtale: a.id, tittel: 'Bilder', skjulTom: true });
  const bilde = bildeKnapper({ kunde: a.kunde_id, avtale: a.id, vedLagt: () => bilder.oppdater() });
  const adr = fullAdresse({ adresse: a.kunde_adresse, postnr: a.kunde_postnr, poststed: a.kunde_poststed });
  // Notat på jobben (jobb 1406): også for den som ikke har Kunder. Boksen gjenbrukes når kortene tegnes på nytt.
  const notatApen = M.notatApne.has(a.id);
  const notat = a.kunde_id ? jobbNotatBoks(a, t.navn) : null;
  const notatPlass = el('div', { klasse: 'jobbnotatplass', hidden: !notatApen }, notat ?? '');
  if (notat && notatApen) notat.vis();
  const notatKnapp = notat ? el('button', {
    type: 'button', klasse: 'knapp lys', 'data-notat-apne': a.id, 'aria-expanded': String(notatApen),
    onclick: (ev) => {
      const apen = !M.notatApne.has(a.id);
      if (apen) M.notatApne.add(a.id); else M.notatApne.delete(a.id);
      ev.currentTarget.setAttribute('aria-expanded', String(apen));
      notatPlass.hidden = !apen;
      if (apen) { notat.vis(); notat.querySelector('[data-snakk-notat]')?.scrollIntoView({ block: 'nearest' }); }
    },
  }, ikon('melding'), 'Notat') : '';
  const ferdigKnapp = el('button', {
    type: 'button', klasse: `knapp ferdigknapp ${a.ferdig_tid ? 'lenke' : 'gronn'}`, 'data-ferdig': a.id,
    onclick: async (ev) => {
      const knapp = ev.currentTarget;
      knapp.disabled = true;
      try {
        if (await gjor(() => ferdigKnappTrykket(a))) await gjor(last);
      } finally { knapp.disabled = false; }
    },
  }, a.ferdig_tid ? 'Angre ferdig' : [ikon('hake'), ferdigTekst(a)]);
  return el('article', { klasse: `jobb${a.ferdig_tid ? ' ferdig' : ''}`, 'data-id': a.id, stil: { '--c': farge(a.montor_id) } },
    el('div', { klasse: 'topplinje' },
      el('span', { klasse: 'tid', tekst: tidsrom(a.start, a.slutt) }),
      typeMerke(a.type, t.navn)),
    el('h2', { tekst: a.kunde_navn ?? 'Kunde' }),
    adr ? el('div', { klasse: 'adr' }, ikon('pin'), el('span', { tekst: adr })) : '',
    a.notat ? el('p', { klasse: 'notat', tekst: a.notat }) : '',
    el('p', { klasse: 'sjekktale sjekkvent', role: 'status', 'data-sjekkvent': a.id, tekst: sjekkVenterTekst(a.id), hidden: !sjekkVenterTekst(a.id) }),
    // Ikke ferdig: «Ferdig» rett under Naviger/Ring (det viktigste). Ferdig: «Angre ferdig» nederst og liten.
    el('div', { klasse: 'knapper' },
      adr ? el('a', { klasse: 'knapp gul', href: kartLenke(adr, erIos() || erMac(), erAndroid()), target: '_blank', rel: 'noopener' }, ikon('naviger'), 'Naviger')
        : '',
      a.kunde_telefon ? el('a', { klasse: 'knapp lys', href: `tel:${a.kunde_telefon.replace(/[^\d+]/g, '')}` }, ikon('tlf'), 'Ring') : '',
      a.ferdig_tid ? '' : ferdigKnapp,
      bilde.knapper,
      notatKnapp,
      paaminnelsePa() && a.kunde_id ? el('button', { type: 'button', klasse: 'knapp lys', 'data-minn-meg': a.id,
        onclick: async () => { if (await paaminnelseSkjema({ kunde: { id: a.kunde_id, navn: a.kunde_navn }, avtale: a.id })) await gjor(last); } }, 'Minn meg på') : '',
      // Sluttkontroll som kreves: «Ferdig – sjekkliste» åpner den. Ingen egen knapp som gjør det samme (jobb 1692).
      slag && (a.ferdig_tid || ferdigTekst(a) === 'Ferdig') ? el('button', {
        type: 'button', klasse: 'knapp lys hel', 'data-sjekk': a.id,
        onclick: async () => { const r = await apneSjekkliste(a, slag); if (r?.lagret || r?.ferdig) await gjor(last); },
      }, ikon('sjekk'), `${a.ferdig_tid ? 'Vis ' : ''}${slag === 'sluttkontroll' ? (a.ferdig_tid ? SLAG.sluttkontroll.navn.toLowerCase() : SLAG.sluttkontroll.navn) : (a.ferdig_tid ? 'sjekkliste' : 'Sjekkliste')}`) : ''),
    notatPlass,
    skjemaBoks(a), // G4: skjemaene på jobben (+ Skjema, Lever)
    bilder,
    a.ferdig_tid ? el('div', { klasse: 'angre' }, ferdigKnapp) : '');
}
