// Bilder per kunde/avtale/skjema: ta bilde (mobil) eller last opp (PC). G4: originalen lagres uten posisjon/kamerainfo
// (bildefil.js), med fingeravtrykk (samme bilde to ganger = én fil), store bilder i deler. HEIC o.l. gjøres om til JPEG. Vist som
// miniatyrer. Bildene hentes med innlogging og vises fra minnet (blob:), aldri lagret i nettleserens lager.
import { el, vis as melding, feiltekst, bekreft, ikon } from './ui.js';
import { hentFil } from './api.js';
import { S, kanSe, hentBilder, hentFotoer, leggInnFoto, skjulFoto, erPlanlegger, medlem, visningsnavn } from './data.js';
import { filtype } from './bildefil.js';
import { sjekkFil, nyStorrelse, FORSOK, MAKS_BYTES } from './bildelogikk.js';
import { datoKort, klokke } from './tid.js';

// ---------------------------------------------------------------- nedskalering (fjerner EXIF/GPS)

async function lesBilde(fil) {
  // createImageBitmap snur bildet etter EXIF-retningen. Lerretet får bare pikslene – ingen EXIF blir med videre.
  try { return await createImageBitmap(fil, { imageOrientation: 'from-image' }); } catch { /* Safari eldre: via <img> */ }
  const url = URL.createObjectURL(fil);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    return img;
  } catch {
    throw new Error('Kunne ikke lese bildet. Ta bildet på nytt, eller bruk JPG eller PNG.');
  } finally { URL.revokeObjectURL(url); }
}

/** Bytene som skal lagres: originalen (JPEG/PNG, metadata fjernes i leggInnFoto), ellers (HEIC o.l.) en JPEG fra lerretet. */
export async function lesOriginal(fil) {
  const feil = sjekkFil(fil);
  if (feil) throw new Error(feil);
  const bytes = new Uint8Array(await fil.arrayBuffer());
  if (filtype(bytes)) return bytes;
  const { blob } = await nedskaler(fil);
  return new Uint8Array(await blob.arrayBuffer());
}

/** Gir { blob (JPEG < 1 MB, uten EXIF), bredde, hoyde }. */
export async function nedskaler(fil) {
  const feil = sjekkFil(fil);
  if (feil) throw new Error(feil);
  const bilde = await lesBilde(fil);
  const b0 = bilde.width || bilde.naturalWidth; const h0 = bilde.height || bilde.naturalHeight;
  if (!b0 || !h0) throw new Error('Kunne ikke lese bildet.');
  for (const [maks, kval] of FORSOK) {
    const { b, h } = nyStorrelse(b0, h0, maks);
    const lerret = document.createElement('canvas');
    lerret.width = b; lerret.height = h;
    const ctx = lerret.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, b, h); // gjennomsiktig PNG → hvit bakgrunn
    ctx.drawImage(bilde, 0, 0, b, h);
    const blob = await new Promise((ok) => lerret.toBlob(ok, 'image/jpeg', kval));
    if (blob && blob.size <= MAKS_BYTES) { bilde.close?.(); return { blob, bredde: b, hoyde: h }; }
  }
  bilde.close?.();
  throw new Error('Bildet ble for stort. Prøv et annet bilde.');
}

// ---------------------------------------------------------------- visning (blob: fra minnet)

const urler = new Map(); // sti → Promise<blob:-adresse> (bare i minnet, tømmes ved utlogging)
const ferdige = new Set(); // blob:-adressene som er laget (for å frigi dem)
let generasjon = 0;
export function glemBilder() {
  generasjon++;
  for (const u of ferdige) URL.revokeObjectURL(u);
  ferdige.clear(); urler.clear();
}

async function bildeUrl(sti) {
  if (!urler.has(sti)) {
    const gen = generasjon;
    urler.set(sti, hentFil(sti).then((b) => {
      const u = URL.createObjectURL(b);
      if (gen !== generasjon) { URL.revokeObjectURL(u); throw new Error('logget ut'); } // utlogget mens den ble hentet
      ferdige.add(u);
      return u;
    }).catch((e) => { if (gen === generasjon) urler.delete(sti); throw e; }));
  }
  return urler.get(sti);
}

function miniatyr(b, vedKlikk) {
  const img = el('img', { alt: `Bilde ${datoKort(new Date(b.opprettet))}`, loading: 'lazy', decoding: 'async' });
  bildeUrl(b.sti).then((u) => { img.src = u; }).catch(() => { img.alt = 'Får ikke hentet bildet'; img.classList.add('mangler'); });
  return el('button', { type: 'button', klasse: 'miniatyr', 'data-bilde': b.id, 'aria-label': 'Vis bildet', onclick: () => vedKlikk(b) }, img);
}

/** Stort bilde med hvem/når, og «Skjul bildet» for den som tok det eller admin/kontor. */
async function visStort(b, vedEndring) {
  const d = document.getElementById('dialog-bilde');
  const img = el('img', { alt: 'Bilde', klasse: 'stort-bilde' });
  bildeUrl(b.sti).then((u) => { img.src = u; }).catch((e) => melding(feiltekst(e), { feil: true }));
  const hvem = visningsnavn(medlem(b.medlem_id));
  const tid = new Date(b.opprettet);
  d.replaceChildren(
    img,
    el('div', { klasse: 'knapper' },
      el('span', { klasse: 'muted venstre', tekst: `${datoKort(tid)} ${klokke(tid)} · ${b.medlem_id ? hvem : ''}` }),
      b.egen || erPlanlegger() ? el('button', {
        type: 'button', klasse: 'knapp lys', id: 'skjul-bilde', tekst: 'Skjul bildet',
        onclick: async () => {
          if (!await bekreft('Skjule bildet?', 'Bildet forsvinner for alle i firmaet.', 'Skjul', 'Avbryt', { fare: true })) return;
          try { await skjulFoto(b.id); d.close(); melding('Bildet er skjult.'); vedEndring?.(); } catch (e) { melding(feiltekst(e), { feil: true }); }
        },
      }) : '',
      el('button', { type: 'button', klasse: 'knapp gul', tekst: 'Lukk', onclick: () => d.close() })));
  d.showModal();
}

// ---------------------------------------------------------------- legge inn

const erMobil = () => matchMedia('(pointer: coarse)').matches;

/**
 * Knappene «Ta bilde» (mobil: kamera) og «Last opp» (flere). Laster opp ett og ett og kaller vedLagt etterpå.
 * Gir { knapper, apneKamera } – apneKamera() åpner kameraet direkte (Min dag).
 */
export function bildeKnapper({ kunde, avtale = null, skjema = null, punkt = null, vedLagt, kompakt = false }) {
  if (!kanSe('bilder')) return { knapper: '', apneKamera: () => {} }; // delen Bilder er av i firmaet
  const status = el('span', { klasse: 'muted liten bildestatus', role: 'status' });
  const lastOpp = async (filer) => {
    const liste = [...filer];
    if (!liste.length) return;
    let ok = 0;
    const feil = [];
    for (const [i, fil] of liste.entries()) {
      status.textContent = liste.length > 1 ? `Laster opp ${i + 1} av ${liste.length} …` : 'Laster opp …';
      try {
        const bytes = await lesOriginal(fil);
        await leggInnFoto({ kunde, avtale, skjema, punkt, bytes,
          vedFramdrift: (a) => { status.textContent = `Laster opp ${liste.length > 1 ? `${i + 1} av ${liste.length} ` : ''}… ${Math.round(a * 100)} %`; } });
        ok++;
      } catch (e) {
        feil.push(e?.status != null ? feiltekst(e) : (e?.message || 'Kunne ikke lagre bildet.'));
      }
    }
    status.textContent = '';
    if (ok) vedLagt?.();
    // Én samlet melding til slutt, så ingen feil blir skjult av en senere melding.
    if (feil.length) {
      const hvor = liste.length > 1 ? `${feil.length} av ${liste.length} bilder ble ikke lagret: ` : '';
      melding(`${hvor}${[...new Set(feil)].join(' ')}`, { feil: true, ms: 10000 });
    } else if (ok) melding(ok === 1 ? 'Bildet er lagret.' : `${ok} bilder er lagret.`);
  };
  const lagInput = (kamera) => {
    const inp = el('input', { type: 'file', accept: 'image/*', hidden: true, ...(kamera ? { capture: 'environment' } : { multiple: true }), 'data-bildeinput': kamera ? 'kamera' : 'fil' });
    inp.addEventListener('change', () => { const f = inp.files; lastOpp(f).finally(() => { inp.value = ''; }); });
    return inp;
  };
  const kamera = lagInput(true);
  const fil = lagInput(false);
  const knapper = el('div', { klasse: `bildeknapper${kompakt ? ' kompakt' : ''}` },
    erMobil() ? el('button', { type: 'button', klasse: 'knapp lys', 'data-ta-bilde': '', onclick: () => kamera.click() }, ikon('kamera'), 'Ta bilde') : '',
    el('button', { type: 'button', klasse: 'knapp lys', 'data-last-opp': '', onclick: () => fil.click() }, ikon('opplasting'), erMobil() ? 'Fra galleri' : 'Last opp bilde'),
    kamera, fil, status);
  return { knapper, apneKamera: () => kamera.click(), lastOpp };
}

/**
 * Boks med «Bilder (n)», miniatyrer og evt. knapper for å legge inn. Henter selv. kanLeggeInn = vis knappene.
 * Gir elementet; elementet.oppdater() henter på nytt.
 */
export function bildeBoks({ kunde, avtale = null, skjema = null, punkt = null, kanLeggeInn = false, tittel = 'Bilder', vedEndring = null, skjulTom = false }) {
  if (!kanSe('bilder')) return Object.assign(el('section', { klasse: 'bildeboks', hidden: true }), { oppdater: () => {} });
  const overskrift = el('h3', { klasse: 'bildetittel', tekst: tittel });
  const rute = el('div', { klasse: 'bilderute' });
  const boks = el('section', { klasse: 'bildeboks', 'data-bildeboks': skjema ? `${skjema}${punkt ? `/${punkt}` : ''}` : avtale ?? kunde, hidden: skjulTom }, overskrift, rute);
  let nr = 0;
  const oppdater = async () => {
    const mitt = ++nr;
    let rader;
    try { rader = skjema ? (await hentFotoer({ skjema })).filter((b) => (b.punkt_id ?? null) === punkt) : await hentBilder(avtale ? { avtale } : { kunde }); } catch (e) { rute.replaceChildren(el('p', { klasse: 'muted', tekst: feiltekst(e) })); return; }
    if (mitt !== nr) return;
    overskrift.textContent = rader.length ? `${tittel} (${rader.length})` : tittel;
    boks.hidden = skjulTom && !rader.length;
    rute.replaceChildren(...(rader.length ? rader.map((b) => miniatyr(b, (x) => visStort(x, () => { oppdater(); vedEndring?.(); })))
      : [el('p', { klasse: 'muted liten', tekst: 'Ingen bilder ennå.' })]));
  };
  if (kanLeggeInn) boks.append(bildeKnapper({ kunde, avtale, skjema, punkt, kompakt: !!punkt, vedLagt: () => { oppdater(); vedEndring?.(); } }).knapper);
  boks.oppdater = oppdater;
  oppdater();
  return boks;
}

/** Kan jeg ta bilde på avtalen? Egen avtale, eller en jeg kan planlegge for (samme regel som serveren). */
export const kanTaBilde = (a, kanPlanlegge) => a.montor_id === S.firma?.medlem_id || kanPlanlegge(a.montor_id);
