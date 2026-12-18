// Tilbud: oversikt (sendt / åpnet / akseptert / utløper), nytt tilbud med ett trykk («Snakk inn» eller «+ Nytt tilbud»),
// «Sett opp» for godtatte, og prislisten (bare admin).
import { $, el, vis as melding, feiltekst, ikon, bekreft, gjor } from './ui.js';
import { erLeder, erPlanlegger, hentVilkar, lagreVilkar, hentKontakt, lagreKontakt, hentTilbudListe, eksempelPrisliste, lagrePrisvare, medlem, visningsnavn, farge } from './data.js';
import { kr, status, utloperSnart, kanSendes, STATUS, datoNorsk, ikkeApnet, sisteHendelse } from './tilbudlogikk.js';
import { TYPER, TYPE_REKKE } from './tid.js';
import { arbeidsType } from './typer.js';
import { nyttTilbud, apneTilbud, lastVarer, prisliste, prislisteLastet, kanLytte } from './tilbudskjema.js';
import { oppdaterGodtatt } from './godtatt.js';
import { settOppTilbud } from './avtaledialog.js';

// «Ikke sendt» (lenke laget, ingen sendeknapp brukt; jobb 1783) vises bare når det finnes noen.
const FILTER = [['laget', 'Ikke sendt'], ['sendt', 'Sendt'], ['apnet', 'Åpnet'], ['akseptert', 'Godtatt'], ['utloper', 'Utløper'], ['trukket', 'Trukket']];
const T = { rot: null, liste: [], filter: null, nokkel: '' };

export function nullstill() { T.rot = null; T.liste = []; T.filter = null; T.nokkel = ''; }

export async function vis(rot) {
  T.rot = rot;
  byggRamme();
  await Promise.all([last(), lastVarerOgEksempel()]);
}

export const oppfrisk = () => last({ stille: true });

async function lastVarerOgEksempel() {
  let v = await lastVarer();
  // Testbasen: tom prisliste får eksempelpriser (serveren gjør det bare på testbasen).
  if (!v.length && erLeder()) { if (await eksempelPrisliste().catch(() => 0)) v = await lastVarer(); }
  return v;
}

const iFilter = (t, f) => {
  const s = status(t);
  if (f === 'akseptert') return s === 'akseptert' || s === 'planlagt';
  if (f === 'utloper') return utloperSnart(t) || s === 'utlopt';
  return s === f;
};

function byggRamme() {
  T.rot.replaceChildren(
    el('div', { klasse: 'sidehode' },
      el('h1', { tekst: 'Tilbud' }),
      erLeder() ? el('button', { type: 'button', klasse: 'lenke', id: 'prisliste', tekst: 'Prisliste', onclick: () => prislisteDialog() }) : ''),
    el('div', { klasse: 'storknapper' },
      kanLytte() ? el('button', {
        type: 'button', klasse: 'knapp gul', id: 'tilbud-snakk',
        // Talegjenkjenningen må startes i samme trykk (nettleserne krever det), så ingen venting før nyttTilbud.
        onclick: () => apneNy({ lytt: true }),
      }, ikon('mikrofon'), 'Snakk inn tilbud') : '',
      el('button', { type: 'button', klasse: `knapp ${kanLytte() ? 'lys' : 'gul'}`, id: 'nytt-tilbud', onclick: () => apneNy({}) }, ikon('pluss'), 'Nytt tilbud')),
    el('div', { klasse: 'fliser', id: 'tilbud-fliser', role: 'group', 'aria-label': 'Vis' }),
    el('div', { klasse: 'liste', id: 'tilbudliste' }));
}

async function apneNy(opts) {
  await nyttTilbud(opts);
  await last(); // også ved Avbryt: «Forhåndsvis» har allerede lagret utkastet
}

async function last({ stille = false } = {}) {
  const liste = await hentTilbudListe();
  if (!T.rot) return;
  const nokkel = JSON.stringify(liste.map((t) => [t.id, t.versjon]));
  if (stille && nokkel === T.nokkel) return;
  T.liste = liste; T.nokkel = nokkel;
  tegn();
}

function tegn() {
  const fliser = T.rot.querySelector('#tilbud-fliser');
  const synlig = FILTER.filter(([f]) => f !== 'laget' || T.filter === f || T.liste.some((t) => iFilter(t, f)));
  fliser.replaceChildren(...synlig.map(([f, navn]) => el('button', {
    type: 'button', klasse: `flis ${f}`, 'aria-pressed': String(T.filter === f), 'data-filter': f,
    onclick: () => { T.filter = T.filter === f ? null : f; tegn(); },
  }, el('b', { tekst: String(T.liste.filter((t) => iFilter(t, f)).length) }), el('span', { tekst: navn }))));
  const vis = T.filter ? T.liste.filter((t) => iFilter(t, T.filter)) : T.liste;
  T.rot.querySelector('#tilbudliste').replaceChildren(...(vis.length ? vis.map(linje) : [el('p', { klasse: 'muted', tekst: 'Ingen tilbud.' })]));
}

function linje(t) {
  const s = status(t);
  const pakke = t.linjer.find((l) => l.slag === 'pakke') ?? t.linjer[0];
  const snart = utloperSnart(t);
  return el('div', { klasse: 'tilbudlinje', 'data-tilbud': t.id, 'data-nummer': String(t.nummer), stil: { '--c': farge(t.laget_av) } },
    el('button', { type: 'button', klasse: 'linje', onclick: () => gjor(async () => { await apneTilbud(t); await last(); }) },
      el('div', {},
        el('b', { tekst: t.kunde_navn ?? 'Kunde' }),
        el('span', { klasse: 'muted', tekst: `${t.nummer} · ${pakke?.navn ?? ''}` }),
        el('span', { klasse: 'muted liten' }, el('i', { klasse: 'fargeprikk' }), visningsnavn(medlem(t.laget_av)),
          sisteHendelse(t) ? ` · ${sisteHendelse(t)}` : '', // når det ble sendt / åpnet / godtatt (jobb 1658)
          kanSendes(s) ? ` · til ${datoNorsk(t.gyldig_til)}` : '')),
      el('div', { klasse: 'hoyre' },
        el('b', { tekst: kr(t.sum_ore) }),
        el('span', { klasse: `status ${s}${snart ? ' snart' : ''}`, tekst: snart && s !== 'utlopt' ? 'Utløper snart' : STATUS[s] }),
        // Sendt for to døgn siden og aldri åpnet: kanskje kom lenken aldri fram (jobb 1337, bare visning).
        ikkeApnet(t) ? el('span', { klasse: 'ikkeapnet', 'data-ikke-apnet': '', tekst: 'Ikke åpnet – sendt på nytt?' }) : '')),
    s === 'akseptert' && erPlanlegger() ? el('button', {
      type: 'button', klasse: 'knapp gul sett-opp', tekst: 'Sett opp',
      onclick: () => gjor(async () => { const a = await settOppTilbud(t); if (a) { melding('Jobben er satt i kalenderen.'); oppdaterGodtatt(); await last(); } }),
    }) : '');
}

// ---------------------------------------------------------------- prisliste (admin)

function prislisteDialog() {
  const d = $('dialog-skjema');
  const tegnListe = () => {
    const v = prisliste();
    const rad = (x) => el('button', { type: 'button', klasse: 'linje', onclick: () => vareDialog(x) },
      el('div', {}, el('b', { tekst: x.navn }), x.beskrivelse ? el('span', { klasse: 'muted', tekst: x.beskrivelse }) : ''),
      el('b', { tekst: kr(x.pris_ore) }));
    d.replaceChildren(
      el('div', { klasse: 'innhold' },
        el('h2', { tekst: 'Prisliste' }),
        el('h3', { klasse: 'liten muted', tekst: 'Pakker (fast pris inkl. mva)' }),
        el('div', { klasse: 'liste' }, ...v.filter((x) => x.slag === 'pakke').map(rad)),
        v.some((x) => x.slag === 'pakke') ? '' : el('p', { klasse: 'muted liten', id: 'pakker-tom', tekst: 'Pakker er det kunden velger mellom, for eksempel en fast jobb til fast pris. Legg inn minst én pakke for å lage tilbud.' }),
        el('button', { type: 'button', klasse: 'knapp lys', tekst: '+ Ny pakke', onclick: () => vareDialog({ slag: 'pakke' }) }),
        el('h3', { klasse: 'liten muted', tekst: 'Tillegg' }),
        el('div', { klasse: 'liste' }, ...v.filter((x) => x.slag === 'tillegg').map(rad)),
        v.some((x) => x.slag === 'tillegg') ? '' : el('p', { klasse: 'muted liten', id: 'tillegg-tom', tekst: 'Tillegg legges oppå en pakke, for eksempel ekstra punkt eller timer.' }),
        el('button', { type: 'button', klasse: 'knapp lys', tekst: '+ Nytt tillegg', onclick: () => vareDialog({ slag: 'tillegg' }) }),
        el('h3', { klasse: 'liten muted', tekst: 'Vilkår på tilbudet' }),
        el('button', { type: 'button', klasse: 'knapp lys', id: 'vilkar-knapp', tekst: 'Vilkår …', onclick: () => vilkarDialog() }),
        el('h3', { klasse: 'liten muted', tekst: 'Firmaets kontaktinfo' }),
        el('button', { type: 'button', klasse: 'knapp lys', id: 'kontakt-knapp', tekst: 'Kontaktinfo …', onclick: () => kontaktDialog() })),
      el('div', { klasse: 'knapper' }, el('button', { type: 'button', klasse: 'knapp gul', tekst: 'Ferdig', onclick: () => d.close() })));
  };
  // Vilkår (jobb 1339): ren tekst som vises under linjene på kundesiden og i PDF-en. Tomt = ingen vilkår. Tilbud som allerede er
  // sendt beholder teksten de ble sendt med. Teksten er firmaets egen; kjernen har ingen.
  const vilkarDialog = async () => {
    const feil = el('p', { klasse: 'feiltekst', role: 'alert', hidden: true });
    const felt = el('textarea', { id: 'vilkar-tekst', maxlength: 4000, rows: 12, 'aria-label': 'Vilkår på tilbudet', disabled: true });
    const teller = el('p', { klasse: 'muted liten', id: 'vilkar-teller' });
    const oppdaterTeller = () => { teller.textContent = `${felt.value.length} av 4000 tegn`; };
    felt.addEventListener('input', oppdaterTeller);
    d.replaceChildren(
      el('form', { novalidate: true, onsubmit: async (ev) => {
        ev.preventDefault();
        feil.hidden = true;
        try { await lagreVilkar(felt.value); melding('Vilkårene er lagret.'); tegnListe(); } catch (e) { feil.textContent = feiltekst(e); feil.hidden = false; }
      } },
      el('div', { klasse: 'innhold' },
        el('h2', { tekst: 'Vilkår på tilbudet' }),
        el('p', { klasse: 'muted', tekst: 'Vises under linjene på kundesiden og i PDF-en når tilbudet sendes, og kunden må krysse av «Jeg har lest vilkårene» før «Godta». La feltet stå tomt hvis tilbudene ikke skal ha vilkår. Tilbud som allerede er sendt, endres ikke.' }),
        felt, teller, feil),
      el('div', { klasse: 'knapper' },
        el('button', { type: 'button', klasse: 'knapp lys', tekst: 'Avbryt', onclick: tegnListe }),
        el('button', { type: 'submit', klasse: 'knapp gul', id: 'vilkar-lagre', tekst: 'Lagre' }))));
    try { felt.value = (await hentVilkar()) ?? ''; felt.disabled = false; oppdaterTeller(); felt.focus(); } catch (e) { feil.textContent = feiltekst(e); feil.hidden = false; }
  };
  // Kontaktinfo (jobb 1408, B3): telefon, e-post, org.nr. og adresse nederst på kundesiden, tilbudet og sluttkontrollen, så kunden
  // kan ringe selv. Alle er valgfrie; tomt felt vises ikke. Gjelder med en gang, også tilbud som allerede er sendt.
  const kontaktDialog = async () => {
    const feil = el('p', { klasse: 'feiltekst', role: 'alert', hidden: true });
    // Lagre er av til det som er lagret, er hentet: ellers kunne tomme felt viske ut kontaktinfoen (kritiker 1408).
    const lagre = el('button', { type: 'submit', klasse: 'knapp gul', id: 'kontakt-lagre', tekst: 'Lagre', disabled: true });
    const felt = {};
    const rad = (n, lbl, attr) => {
      felt[n] = el('input', { id: `kontakt-${n}`, disabled: true, ...attr });
      return [el('label', { for: `kontakt-${n}`, tekst: lbl }), felt[n]];
    };
    d.replaceChildren(
      el('form', { novalidate: true, onsubmit: async (ev) => {
        ev.preventDefault();
        if (lagre.disabled) return;
        feil.hidden = true;
        const k = Object.fromEntries(Object.entries(felt).map(([n, f]) => [n, f.value.trim()]));
        try { await lagreKontakt(k); melding('Kontaktinfoen er lagret.'); tegnListe(); } catch (e) { feil.textContent = feiltekst(e); feil.hidden = false; }
      } },
      el('div', { klasse: 'innhold' },
        el('h2', { tekst: 'Firmaets kontaktinfo' }),
        el('p', { klasse: 'muted', tekst: 'Vises nederst på kundesiden, tilbudet og sluttkontrollen, så kunden kan ringe eller skrive selv. Felt du lar stå tomme, vises ikke.' }),
        ...rad('telefon', 'Telefon', { type: 'tel', inputmode: 'tel', maxlength: 30, autocomplete: 'tel', enterkeyhint: 'next' }),
        ...rad('epost', 'E-post', { type: 'email', inputmode: 'email', maxlength: 200, autocomplete: 'email', enterkeyhint: 'next' }),
        ...rad('orgnr', 'Org.nr.', { inputmode: 'numeric', maxlength: 40, enterkeyhint: 'next' }),
        ...rad('adresse', 'Adresse', { maxlength: 200, autocomplete: 'street-address', enterkeyhint: 'done' }),
        feil),
      el('div', { klasse: 'knapper' },
        el('button', { type: 'button', klasse: 'knapp lys', tekst: 'Avbryt', onclick: tegnListe }),
        lagre)));
    try {
      const k = await hentKontakt();
      for (const [n, f] of Object.entries(felt)) { f.value = k?.[n] ?? ''; f.disabled = false; }
      lagre.disabled = false;
      felt.telefon.focus();
    } catch (e) { feil.textContent = feiltekst(e); feil.hidden = false; }
  };
  const vareDialog = (x) => {
    const ny = !x.id;
    const nyId = ny ? crypto.randomUUID() : null; // fast id for dialogen: svaret ble borte + nytt trykk = én vare (jobb 1403)
    const feil = el('p', { klasse: 'feiltekst', role: 'alert', hidden: true });
    const f = (id, lbl, attr) => [el('label', { for: id, tekst: lbl }), el(attr.tag ?? 'input', { id, ...attr, tag: undefined })];
    const skjema = el('form', {
      novalidate: true,
      onsubmit: async (ev) => {
        ev.preventDefault();
        const verdi = (id) => skjema.querySelector(`#${id}`)?.value.trim() ?? '';
        const pris = Math.round(Number(verdi('v-pris').replace(/\s/g, '').replace(',', '.')) * 100);
        if (!verdi('v-navn')) { feil.textContent = 'Skriv navn.'; feil.hidden = false; return; }
        if (!Number.isFinite(pris) || pris < 0) { feil.textContent = 'Sjekk prisen.'; feil.hidden = false; return; }
        const alle = { slag: x.slag, navn: verdi('v-navn'), beskrivelse: verdi('v-beskrivelse'), pris_ore: pris, stikkord: verdi('v-stikkord') };
        if (x.slag === 'pakke') { alle.avtale_type = verdi('v-type'); alle.varighet_min = Number(verdi('v-varighet')) || null; }
        const felt = ny ? alle : Object.fromEntries(Object.entries(alle).filter(([k, val]) => k !== 'slag' && val !== (x[k] ?? (k === 'varighet_min' ? null : ''))));
        try {
          if (ny || Object.keys(felt).length) await lagrePrisvare(ny ? null : x, felt, { id: nyId });
          await lastVarer(); tegnListe();
        } catch (e) { feil.textContent = feiltekst(e); feil.hidden = false; }
      },
    },
    el('div', { klasse: 'innhold' },
      el('h2', { tekst: ny ? (x.slag === 'pakke' ? 'Ny pakke' : 'Nytt tillegg') : x.navn }),
      ...f('v-navn', 'Navn', { maxlength: 120, verdi: x.navn ?? '', autocomplete: 'off' }),
      ...f('v-beskrivelse', 'Beskrivelse', { maxlength: 400, verdi: x.beskrivelse ?? '', autocomplete: 'off' }),
      ...f('v-pris', 'Pris inkl. mva (kr)', { inputmode: 'decimal', verdi: x.pris_ore != null ? String(x.pris_ore / 100).replace('.', ',') : '', autocomplete: 'off' }),
      x.slag === 'pakke' ? el('div', { klasse: 'to-felt' },
        el('div', {}, el('label', { for: 'v-type', tekst: 'Type jobb ved godtatt tilbud' }),
          el('select', { id: 'v-type' }, ...TYPE_REKKE.map((t) => el('option', { value: t, tekst: TYPER[t].navn, selected: (x.avtale_type ?? arbeidsType()) === t })))),
        el('div', {}, ...f('v-varighet', 'Minutter', { inputmode: 'numeric', verdi: String(x.varighet_min ?? 240) }))) : '',
      ...f('v-stikkord', 'Stikkord for taleinnlegging', { maxlength: 200, verdi: x.stikkord ?? '', autocomplete: 'off' }),
      feil,
      ny ? '' : el('button', {
        type: 'button', klasse: 'lenke fare-lenke', tekst: 'Slett fra prislisten',
        onclick: async () => {
          if (!await bekreft(`Slette ${x.navn}?`, '', 'Slett', 'Avbryt', { fare: true })) return;
          try { await lagrePrisvare(x, { slettet: true }); await lastVarer(); tegnListe(); } catch (e) { feil.textContent = feiltekst(e); feil.hidden = false; }
        },
      })),
    el('div', { klasse: 'knapper' },
      el('button', { type: 'button', klasse: 'knapp lys', tekst: 'Avbryt', onclick: tegnListe }),
      el('button', { type: 'submit', klasse: 'knapp gul', tekst: 'Lagre' })));
    d.replaceChildren(skjema);
  };
  if (prislisteLastet()) tegnListe();
  else { // hentes ennå: ikke vis den som tom (jobb 1404)
    d.replaceChildren(el('div', { klasse: 'innhold' }, el('h2', { tekst: 'Prisliste' }), el('p', { klasse: 'muted', role: 'status', id: 'prisliste-henter', tekst: 'Henter prislisten …' })),
      el('div', { klasse: 'knapper' }, el('button', { type: 'button', klasse: 'knapp lys', tekst: 'Lukk', onclick: () => d.close() })));
    lastVarer().then(() => { if (d.open) tegnListe(); }, (e) => { if (d.open) d.querySelector('#prisliste-henter')?.replaceChildren(feiltekst(e)); });
  }
  d.showModal();
}
