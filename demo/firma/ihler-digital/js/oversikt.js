// Oversikt (bare admin): hva som er gjort og ikke gjort denne uka/måneden – store tall, trykk = lista bak tallet.
// Bare tall per firma og avtale: ingen ansattnavn, ingen posisjon (overvåking av ansatte er ikke lov).
// Nederst: «Last ned alle data» (zip med regneark, data.json og bildene), laget i nettleseren og aldri lagret på serveren.
import { el, vis as melding, feiltekst, ikon, bekreft, gjor } from './ui.js';
import { S, hentMaler, hentOversikt, hentOversiktListe, hentEksport, hentEksportLogg, erLeder } from './data.js';
import { hentFil } from './api.js';
import { TYPER, TYPE_REKKE, datoKort, klokke, MND_LANG } from './tid.js';
import { typeIkon } from './typer.js';
import { SLAG } from './sjekklogikk.js';
import { periode, tekstfiler, bildeliste, zipNavn, GRENSE_STOR, GRENSE_MAKS, mb, eksportLoggTekst } from './eksportlogikk.js';
import { lagZip } from './zip.js';
import { tilbudTall, TILBUD_RADSTATUS } from './tilbudlogikk.js';
import { forsidePa } from './forside.js';

const O = { rot: null, slag: 'uke', forskyvning: 0, data: null, liste: null, nokkel: '' };
export function nullstill() { periodeNa = null; E.tekst = ''; E.logg = null; loggNr++; O.rot = null; O.slag = 'uke'; O.forskyvning = 0; O.data = null; O.liste = null; O.nokkel = ''; frigi(); }

const urler = new Set();
function frigi() { for (const u of urler) URL.revokeObjectURL(u); urler.clear(); }

// Perioden regnes ut når den velges og lagres, så tallene og lista bak alltid gjelder samme tidsrom (også over midnatt).
let periodeNa = null;
const P = () => (periodeNa ??= periode(O.slag, new Date(), O.forskyvning));

export async function vis(rot) {
  O.rot = rot;
  periodeNa = null; // «denne uka» regnes ut på nytt når Oversikt åpnes
  O.liste = null;
  await last();
  hentLogg();
}
export const oppfrisk = () => (O.liste ? undefined : last({ stille: true }));

let nr = 0;
async function last({ stille = false } = {}) {
  const mitt = ++nr;
  const p = P();
  const [data] = await Promise.all([hentOversikt(p.fra, p.til), hentMaler().catch(() => null)]); // malene gir navnet på sjekklisten
  if (mitt !== nr || !O.rot) return;
  const nokkel = JSON.stringify(data);
  if (stille && nokkel === O.nokkel) return;
  O.data = data; O.nokkel = nokkel;
  tegn();
}

function byttPeriode(slag, forskyvning) { periodeNa = null; O.slag = slag; O.forskyvning = forskyvning; O.liste = null; gjor(last); }

function hode() {
  const p = P();
  return [
    el('div', { klasse: 'sidehode' },
      el('h1', { tekst: forsidePa() ? 'Rapport' : 'Oversikt' }), // med forsiden på (jobb 1795) er «Oversikt» forsiden, og dette er rapporten
      el('div', { klasse: 'bryter', role: 'group', 'aria-label': 'Periode' },
        el('button', { type: 'button', klasse: O.slag === 'uke' ? 'aktiv' : '', id: 'o-uke', tekst: 'Uke', onclick: () => byttPeriode('uke', 0) }),
        el('button', { type: 'button', klasse: O.slag === 'maned' ? 'aktiv' : '', id: 'o-maned', tekst: 'Måned', onclick: () => byttPeriode('maned', 0) }))),
    el('div', { klasse: 'datonav o-nav' },
      el('button', { type: 'button', 'aria-label': 'Forrige', tekst: '‹', onclick: () => byttPeriode(O.slag, O.forskyvning - 1) }),
      el('button', { type: 'button', id: 'o-tittel', tekst: p.tittel, 'aria-label': `${p.tittel}. Trykk for ${O.slag === 'uke' ? 'denne uka' : 'denne måneden'}`, onclick: () => byttPeriode(O.slag, 0) }),
      el('button', { type: 'button', 'aria-label': 'Neste', tekst: '›', onclick: () => byttPeriode(O.slag, O.forskyvning + 1) })),
  ];
}

/** Ett stort tall som kan trykkes (åpner lista bak). */
function tall(n, navn, liste, klasse = '') {
  return el('button', {
    type: 'button', klasse: `flis ${klasse}`, 'data-tall': `${liste.del}:${liste.type ?? ''}:${liste.status ?? ''}`, disabled: n === 0 && liste.del !== 'avvik',
    onclick: () => (liste.del === 'avvik' ? (location.hash = 'avvik') : visListe({ ...liste, tittel: liste.tittel ?? navn })),
  }, el('b', { tekst: String(n) }), el('span', { tekst: navn }));
}

function seksjon(tittel, ...innhold) {
  return el('section', { klasse: 'o-seksjon' }, el('h2', { tekst: tittel }), ...innhold);
}

function tegn() {
  if (!O.rot || !O.data) return;
  frigi();
  const d = O.data;
  // Firmaets typer i rekkefølge, pluss skjulte typer som har avtaler i perioden (serveren teller alle).
  const typer = [...TYPE_REKKE, ...Object.keys(d.avtaler).filter((t) => !TYPE_REKKE.includes(t))].filter((t) => d.avtaler[t]?.planlagt > 0);
  const avtaler = typer.length ? typer.map((t) => {
    const a = d.avtaler[t];
    const navn = TYPER[t]?.navn ?? t;
    return el('div', { klasse: 'o-rad', 'data-type': t },
      el('div', { klasse: 'o-navn' }, ikon(typeIkon(t)), el('span', { tekst: navn })),
      el('div', { klasse: 'fliser tre' },
        tall(a.planlagt, 'I alt', { del: 'avtale', type: t, status: 'planlagt', tittel: `${navn} – i alt` }, 'i-alt'),
        tall(a.ferdig, 'Ferdig', { del: 'avtale', type: t, status: 'ferdig', tittel: `${navn} – ferdig` }, 'gronn'),
        tall(a.ikke_ferdig, 'Tiden er ute, ikke ferdig', { del: 'avtale', type: t, status: 'ikke_ferdig', tittel: `${navn} – tiden er ute, ikke ferdig` }, a.ikke_ferdig ? 'rod' : '')));
  }) : [el('p', { klasse: 'muted', tekst: 'Ingen avtaler i perioden.' })];

  const bilder = d.bilder.siste.map((b) => {
    const img = el('img', { alt: `Bilde hos ${b.kunde}`, loading: 'lazy' });
    hentFil(b.sti).then((blob) => { if (!img.isConnected && !O.rot) return; const u = URL.createObjectURL(blob); urler.add(u); img.src = u; }).catch(() => { img.alt = 'Får ikke hentet bildet'; img.classList.add('mangler'); });
    return el('button', { type: 'button', klasse: 'miniatyr', 'data-bilde': b.id, 'aria-label': `Bilde hos ${b.kunde}`, onclick: () => { location.hash = `kunder/${b.kunde_id}`; } }, img);
  });

  const tt = tilbudTall(d.tilbud);
  O.rot.replaceChildren(
    ...hode(),
    seksjon('Avtaler', ...avtaler),
    seksjon('Tilbud', el('div', { klasse: 'fliser tre' },
      tall(tt.sendt, 'Sendt', { del: 'tilbud', status: 'sendt', tittel: 'Tilbud sendt' }),
      tall(tt.apnet, 'Åpnet', { del: 'tilbud', status: 'apnet', tittel: 'Tilbud åpnet' }),
      tall(tt.akseptert, 'Godtatt', { del: 'tilbud', status: 'akseptert', tittel: 'Tilbud godtatt' }, 'gronn'))),
    seksjon(SLAG.sluttkontroll.navn, el('div', { klasse: 'fliser tre' },
      tall(d.kontroller.utfylt, 'Utfylt', { del: 'kontroll', status: 'utfylt', tittel: `${SLAG.sluttkontroll.navn} utfylt` }, 'gronn'),
      tall(d.kontroller.hoppet_over, 'Hoppet over', { del: 'kontroll', status: 'hoppet_over', tittel: `${SLAG.sluttkontroll.navn} hoppet over` }, d.kontroller.hoppet_over ? 'oransje' : ''))),
    seksjon('Avvik', el('div', { klasse: 'fliser tre' },
      tall(d.avvik.apne, 'Åpne nå', { del: 'avvik' }, d.avvik.apne ? 'rod' : ''),
      tall(d.avvik.meldt, 'Meldt', { del: 'avvik' }))),
    seksjon(`Bilder (${d.bilder.antall})`,
      bilder.length ? el('div', { klasse: 'bilderute o-bilder' }, ...bilder) : el('p', { klasse: 'muted', tekst: 'Ingen bilder i perioden.' }),
      d.bilder.antall > bilder.length ? el('button', { type: 'button', klasse: 'lenke', id: 'o-alle-bilder', tekst: `Vis alle ${d.bilder.antall}`, onclick: () => visListe({ del: 'bilde', tittel: 'Bilder' }) }) : ''),
    seksjon('Alle data', eksportBoks()));
}

// ---------------------------------------------------------------- lista bak et tall

async function visListe(l) {
  const p = P();
  O.liste = l;
  let rader = await gjor(() => hentOversiktListe(p.fra, p.til, l.del, l.type ?? null, l.status ?? null));
  if (!rader || O.liste !== l || !O.rot) return;
  // Tilbud: bare de som står på denne statusen nå (som tallet og Tilbud-filteret), ikke alle som har vært innom den.
  if (l.del === 'tilbud' && TILBUD_RADSTATUS[l.status]) rader = rader.filter((r) => r.status === TILBUD_RADSTATUS[l.status]);
  frigi();
  O.rot.replaceChildren(
    el('button', { type: 'button', klasse: 'lenke tilbake', id: 'o-tilbake', tekst: forsidePa() ? '‹ Rapporten' : '‹ Oversikten', onclick: () => { O.liste = null; tegn(); scrollTo(0, 0); } }),
    el('h1', { tekst: `${l.tittel} (${rader.length})` }),
    el('p', { klasse: 'muted', tekst: p.tittel }),
    el('div', { klasse: 'liste o-liste', id: 'o-liste' }, ...(rader.length ? rader.map((r) => {
      const d = new Date(r.dato);
      return el('button', { type: 'button', klasse: 'linje', 'data-rad': r.id, onclick: () => { location.hash = `kunder/${r.kunde_id}`; } },
        el('span', { klasse: 'o-dato', tekst: `${datoKort(d)} ${klokke(d)}` }),
        el('span', { klasse: 'o-kunde' }, el('b', { tekst: r.kunde }), r.adresse ? el('span', { klasse: 'muted liten', tekst: r.adresse }) : ''),
        el('span', { klasse: `chip o-status ${r.status === 'Ikke ferdig' ? 'rod' : ''}`, tekst: r.status }));
    }) : [el('p', { klasse: 'muted', tekst: 'Ingen.' })])));
  scrollTo(0, 0);
}

// ---------------------------------------------------------------- eksport

// Eksporten kan ta tid (bilder). Tilstanden ligger her, så en ny tegning av oversikten (oppfrisking) ikke mister den.
// logg = de siste eksportene fra serveren (hentes når Oversikt åpnes og etter en eksport, ikke ved hver oppfrisking).
const E = { pagar: false, tekst: '', logg: null };

/** «Eksportert av … den …» for de siste eksportene (lederen ser hvem som har tatt ut alle data). */
function tegnLogg() {
  const boks = document.getElementById('eksport-logg');
  if (!boks) return;
  const logg = E.logg ?? [];
  boks.replaceChildren(...(logg.length
    ? [el('h3', { tekst: 'Tidligere eksporter' }), el('ul', { klasse: 'eksport-logg' }, ...logg.slice(0, 5).map((r) => el('li', { tekst: eksportLoggTekst(r, MND_LANG) })))]
    : E.logg ? [el('p', { klasse: 'muted liten', tekst: 'Ingen har lastet ned alle data ennå.' })] : []));
}
let loggNr = 0; // bare svaret på siste henting brukes (to hentinger rett etter hverandre, eller utlogging underveis)
async function hentLogg() {
  if (!erLeder()) return; // bare lederen kan eksportere og se loggen
  const mitt = ++loggNr;
  try {
    const logg = await hentEksportLogg();
    if (mitt !== loggNr) return;
    E.logg = logg;
  } catch { return; } // loggen er bare til orientering; feil her skal ikke stoppe Oversikt (og gir ingen «ingen har …»)
  tegnLogg();
}
function eksportStatus(t) {
  E.tekst = t;
  const s = document.getElementById('eksport-status');
  if (s) s.textContent = t;
}

function eksportBoks() {
  const status = el('p', { klasse: 'muted liten', id: 'eksport-status', role: 'status', tekst: E.tekst });
  const knapp = el('button', { type: 'button', klasse: 'knapp lys', id: 'eksport', disabled: E.pagar }, ikon('nedlasting'), 'Last ned alle data (zip)');
  knapp.addEventListener('click', async () => {
    if (E.pagar) return;
    E.pagar = true; knapp.disabled = true;
    try { await eksporter(eksportStatus); } catch (e) { melding(feiltekst(e), { feil: true }); eksportStatus(''); } finally {
      E.pagar = false;
      const k = document.getElementById('eksport'); if (k) k.disabled = false;
      hentLogg(); // serveren logger eksporten når dataene hentes, også om nedlastingen ble avbrutt etterpå
    }
  });
  const logg = el('div', { id: 'eksport-logg' });
  queueMicrotask(tegnLogg);
  return el('div', { klasse: 'eksport' },
    el('p', { klasse: 'muted', tekst: 'Kunder, avtaler, tilbud, skjema, avvik og notater som regneark (Excel) og én datafil, pluss alle bildene. Hver nedlasting blir notert med navn og tid.' }),
    knapp, status, logg);
}

async function eksporter(vis) {
  const firma = S.firma?.firma_id;
  const sammeFirma = () => !!firma && S.firma?.firma_id === firma; // logget ut eller byttet firma underveis: avbryt
  vis('Henter data …');
  const data = await hentEksport();
  const bilder = bildeliste(data);
  const sum = bilder.reduce((n, b) => n + (b.bytes || 0), 0);
  if (sum > GRENSE_MAKS) throw new Error(`Bildene er ${mb(sum)} – for mye for nettleseren i én zip. Ta kontakt med Ihler Digital for eksport fra serveren.`);
  if (sum > GRENSE_STOR && !await bekreft('Stor nedlasting', `Bildene er ${mb(sum)}. Det kan ta lang tid og bruke mye mobildata. Fortsette?`, 'Last ned', 'Avbryt')) {
    vis('');
    return;
  }
  const filer = [];
  const mangler = [];
  for (const [i, b] of bilder.entries()) {
    if (!sammeFirma()) { vis(''); return; }
    vis(`Henter bilder: ${i + 1} av ${bilder.length} …`);
    try { filer.push({ navn: b.navn, data: new Uint8Array(await (await hentFil(b.sti)).arrayBuffer()) }); } catch { mangler.push(b.navn); }
  }
  const tekster = tekstfiler(data);
  if (mangler.length) {
    const les = tekster.find((f) => f.navn === 'LES-MEG.txt');
    les.tekst += `\r\nDisse bildene kunne ikke hentes (prøv igjen senere):\r\n${mangler.join('\r\n')}\r\n`;
  }
  if (!sammeFirma()) { vis(''); return; }
  vis('Lager zip-fila …');
  const deler = lagZip([...tekster.map((f) => ({ navn: f.navn, data: f.tekst })), ...filer]);
  const blob = new Blob(deler, { type: 'application/zip' });
  const url = URL.createObjectURL(blob);
  const a = el('a', { href: url, download: zipNavn(S.firma.firma_navn) });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000); // bare i minnet, frigis etter et minutt
  const ant = ['kunder', 'avtaler', 'tilbud', 'skjema', 'avvik'].map((n) => `${(data[n] ?? []).length} ${n}`).join(', ');
  vis(`Lastet ned: ${ant}, ${filer.length} bilder (${mb(blob.size)}).${mangler.length ? ` ${mangler.length} bilder manglet.` : ''}`);
  melding(mangler.length ? `Ferdig, men ${mangler.length} bilder kunne ikke hentes.` : 'Eksporten er lastet ned.', { feil: !!mangler.length });
}
