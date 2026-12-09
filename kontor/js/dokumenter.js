// «Dokumenter» (jobb 1166, prototypen + kravlista punkt 3): alt på kundene – leverte skjema, bilder, tegninger (PDF med punkter)
// og kundens dokumentasjon (PDF laget her). Søk på kunde/adresse/filnavn med forslag (piltaster/Enter) og kundefilter med ×.
import { lager, synlig, harNivaa } from './data.js';
import { normaliser } from './hurtig.js';
import {
  bilderForKunde, erPdf, bildeKommentar, bildeTid, skjemaStatus, antallAvvik, lagSkjemaPdf, lagKundePdf,
} from './dok.js';
import { aapneSkjema, visBilde } from './kundeside.js';
import { mappeSti, mappeTekst, grupperBilder } from './mapper.js';
import { el, gjor, datoKort } from './ui.js';

const FILTRE = [
  { kode: 'alle', navn: 'Alle' }, { kode: 'skjema', navn: 'Skjemaer' }, { kode: 'tegning', navn: 'Tegninger' },
  { kode: 'bilde', navn: 'Bilder' }, { kode: 'dokumentasjon', navn: 'Dokumentasjon' },
];
const MERKE = { skjema: 'PDF', tegning: 'PDF', bilde: 'JPG', dokumentasjon: 'PDF' };

let filter = 'alle';
let kundeFilter = null; // kunde-id
let sok = '';
let valgtForslag = 0;

const kundeTekst = (k) => (k ? (k.adresse ? `${k.navn}, ${k.adresse}` : k.navn) : '');
const kunder = () => [...lager.kunder.values()].filter(synlig).sort((a, b) => a.navn.localeCompare(b.navn, 'nb'));
const ren = (s) => String(s ?? '').replace(/[\\/:*?"<>|]/g, '-').slice(0, 80);

function lastNed(blob, navn) {
  const a = el('a', { href: URL.createObjectURL(blob), download: navn });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30_000);
}

/** Alle dokumentene (uten filter). Rene data, så de kan telles og søkes i. */
export function alleDokumenter() {
  const ut = [];
  const se = harNivaa('kontroller', 'se');
  for (const k of kunder()) {
    if (se) {
      for (const u of lager.utfyllinger.values()) {
        if (u.kunde_id !== k.id || !synlig(u) || u.status === 'pagaar') continue;
        const a = antallAvvik(u);
        ut.push({ type: 'skjema', id: u.id, kunde: k, navn: `${u.tittel}.pdf`, tid: u.levert_tid ? new Date(u.levert_tid) : null,
          info: `${skjemaStatus(u).tekst}${a ? ` · ${a} avvik` : ''}`, apne: () => aapneSkjema(u.id), last: () => lagSkjemaPdf(u) });
      }
    }
    if (harNivaa('bilder', 'se')) {
      for (const b of bilderForKunde(k.id)) {
        const pdf = erPdf(b);
        const navn = bildeKommentar(b) || (pdf ? 'Tegning' : 'Bilde');
        const sti = mappeSti(b.mappe_id, lager.mapper);
        ut.push({ type: pdf ? 'tegning' : 'bilde', id: b.id, kunde: k, navn: pdf ? `${navn}.pdf` : navn, tid: bildeTid(b), mappeId: b.mappe_id,
          mappe: sti.length ? mappeTekst(sti) : '',
          info: b.storrelse ? `${Math.max(1, Math.round(b.storrelse / 1024))} kB` : '', apne: () => visBilde(b.id) });
      }
    }
    ut.push({ type: 'dokumentasjon', id: `dok-${k.id}`, kunde: k, navn: `Dokumentasjon – ${k.navn}.pdf`, tid: null,
      info: 'Lages nå: jobber, skjema og bilder', last: () => lagKundePdf(k.id) });
  }
  return ut.sort((a, b) => (b.tid?.getTime() ?? 0) - (a.tid?.getTime() ?? 0));
}

/** Antallet i menyen – telles uten å bygge lista (menyen tegnes ofte). */
export function antallDokumenter() {
  const kunder = new Set([...lager.kunder.values()].filter(synlig).map((k) => k.id));
  let n = 0;
  if (harNivaa('kontroller', 'se')) for (const u of lager.utfyllinger.values()) if (kunder.has(u.kunde_id) && synlig(u) && u.status !== 'pagaar') n++;
  if (harNivaa('bilder', 'se')) for (const b of lager.bilder.values()) if (kunder.has(b.kunde_id) && synlig(b) && b.fil_sti) n++;
  return n;
}

function passer(d) {
  if (filter !== 'alle' && d.type !== filter) return false;
  if (kundeFilter && d.kunde.id !== kundeFilter) return false;
  const q = normaliser(sok);
  return !q || normaliser(`${d.navn} ${kundeTekst(d.kunde)} ${d.mappe ?? ''}`).includes(q);
}

function dokRad(d) {
  return el('div', { klasse: 'dokrad', 'data-test': 'dok-rad', 'data-type': d.type },
    el('span', { klasse: `filmerke ${d.type}`, tekst: MERKE[d.type] }),
    el('button', { type: 'button', klasse: 'dokmidt', onclick: () => (d.apne ? d.apne() : gjor(async () => lastNed(await d.last(), ren(d.navn)))) },
      el('span', { klasse: 'doknavn', tekst: d.navn }),
      el('span', { klasse: 'liten', tekst: [kundeTekst(d.kunde), d.mappe ? `📁 ${d.mappe}` : null, d.tid ? datoKort(d.tid) : null, d.info].filter(Boolean).join(' · ') })),
    d.last && d.apne ? el('button', { type: 'button', klasse: 'knapp liten-knapp', tekst: 'Last ned', onclick: () => gjor(async () => lastNed(await d.last(), ren(d.navn))) }) : null,
    el('span', { klasse: 'brikke', tekst: FILTRE.find((f) => f.kode === d.type)?.navn ?? '' }));
}

/** Én kunde valgt (jobb 1192): bildene og tegningene gruppert per mappe som i appen, de andre dokumentene først. */
function perMappe(rader) {
  const bilder = rader.filter((d) => d.type === 'bilde' || d.type === 'tegning');
  const grupper = grupperBilder(bilder.map((d) => ({ ...d, mappe_id: d.mappeId })), lager.mapper);
  if (!grupper.some((g) => g.sti.length)) return rader.map(dokRad);
  return [
    ...rader.filter((d) => !bilder.includes(d)).map(dokRad),
    ...grupper.flatMap((g) => [
      el('div', { klasse: 'gruppe dokmappe', 'data-test': 'dok-mappe', tekst: `📁 ${g.navn} (${g.bilder.length})` }),
      ...g.bilder.map(dokRad)]),
  ];
}

/** Forslag til søket: kunder (navn/adresse) og dokumentnavn. */
function forslag(alle) {
  const q = normaliser(sok);
  if (!q) return [];
  const k = kunder().filter((x) => normaliser(kundeTekst(x)).includes(q)).slice(0, 5).map((x) => ({ type: 'kunde', kunde: x, tekst: kundeTekst(x) }));
  const d = alle.filter((x) => normaliser(x.navn).includes(q)).slice(0, 5).map((x) => ({ type: 'dok', dok: x, tekst: x.navn, under: kundeTekst(x.kunde) }));
  return [...k, ...d];
}

export function dokumenterVisning() {
  const alle = alleDokumenter();
  const liste = el('div', { klasse: 'dokliste', 'data-test': 'dok-liste' });
  const chips = el('div', { klasse: 'chips' });
  const fl = el('ul', { klasse: 'forslag dokforslag', role: 'listbox', hidden: true, 'data-test': 'dok-forslag' });
  const inp = el('input', { type: 'search', id: 'dok-sok', value: sok, placeholder: 'Søk kunde, adresse eller filnavn', autocomplete: 'off', 'aria-label': 'Søk i dokumenter', 'data-test': 'dok-sok' });
  const kundeBrikke = el('span', { klasse: 'kundefilter' });

  const tegnListe = () => {
    const rader = alle.filter(passer);
    liste.replaceChildren(...(kundeFilter ? perMappe(rader) : rader.map(dokRad)));
    if (!rader.length) liste.append(el('div', { klasse: 'tom', tekst: sok || kundeFilter ? 'Ingen dokumenter passer søket.' : 'Ingen dokumenter ennå. De kommer fra appen (skjema, bilder, tegninger).' }));
    chips.replaceChildren(...FILTRE.map((f) => {
      const n = alle.filter((d) => (f.kode === 'alle' || d.type === f.kode) && (!kundeFilter || d.kunde.id === kundeFilter)).length;
      return el('button', { type: 'button', klasse: `chip${filter === f.kode ? ' valgt' : ''}`, 'data-test': `dok-filter-${f.kode}`, onclick: () => { filter = f.kode; tegnListe(); } },
        f.navn, el('span', { klasse: 'antall', tekst: ` ${n}` }));
    }));
    const k = kundeFilter ? lager.kunder.get(kundeFilter) : null;
    kundeBrikke.replaceChildren(...(k ? [el('span', { klasse: 'chip valgt', 'data-test': 'dok-kundefilter' }, kundeTekst(k),
      el('button', { type: 'button', klasse: 'kryss', 'aria-label': 'Fjern kundefilteret', tekst: '×', onclick: () => { kundeFilter = null; tegnListe(); inp.focus(); } }))] : []));
  };
  const tegnForslag = () => {
    const f = forslag(alle);
    if (!f.length || document.activeElement !== inp) { fl.hidden = true; return f; }
    valgtForslag = Math.min(valgtForslag, f.length - 1);
    fl.replaceChildren(...f.map((x, i) => el('li', { role: 'option', 'aria-selected': i === valgtForslag ? 'true' : 'false', onmousedown: (e) => { e.preventDefault(); velg(x); } },
      el('span', { klasse: 'brikke', tekst: x.type === 'kunde' ? 'Kunde' : 'Fil' }), ' ', x.tekst, x.under ? el('span', { klasse: 'liten', tekst: ` · ${x.under}` }) : null)));
    fl.hidden = false;
    return f;
  };
  const velg = (x) => {
    if (x.type === 'kunde') { kundeFilter = x.kunde.id; sok = ''; inp.value = ''; } else { sok = x.dok.navn; inp.value = sok; }
    fl.hidden = true; valgtForslag = 0; tegnListe();
  };
  inp.addEventListener('input', () => { sok = inp.value; valgtForslag = 0; tegnListe(); tegnForslag(); });
  inp.addEventListener('focus', tegnForslag);
  inp.addEventListener('blur', () => { fl.hidden = true; });
  inp.addEventListener('keydown', (e) => {
    const f = forslag(alle);
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && f.length) {
      e.preventDefault();
      valgtForslag = (valgtForslag + (e.key === 'ArrowDown' ? 1 : -1) + f.length) % f.length;
      tegnForslag();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (!fl.hidden && f[valgtForslag]) velg(f[valgtForslag]);
    } else if (e.key === 'Escape') { fl.hidden = true; } else if (e.key === 'Backspace' && !inp.value && kundeFilter) { kundeFilter = null; tegnListe(); }
  });
  tegnListe();
  return [el('div', { klasse: 'doktopp' }, chips, el('div', { klasse: 'doksok' }, kundeBrikke, el('div', { klasse: 'sokfelt' }, inp, fl))), liste];
}

/** Fanen «Dokumenter» på kundekortet. */
export function kundeDokumenter(kundeId) {
  const rader = alleDokumenter().filter((d) => d.kunde.id === kundeId);
  return [el('div', { klasse: 'dokliste' }, ...perMappe(rader))];
}
