// Sjekklister (admin): firmaets mal for sluttkontrollen og befaringssjekklisten. Punkter (avkrysning) og felt (tall/tekst).
// G4: «Til godkjenning» (leverte skjema) og «Egne skjemaer» – firmaets egne maler med ja/nei, tall, tekst og «bilde påkrevd».
// Endringer gjelder nye lister; utfylte kontroller beholder punktene de ble fylt ut med.
import { el, vis as melding, feiltekst, bekreft } from './ui.js';
import { lagret } from './ulagret.js';
import { hentMaler, lagreMal, hentSkjemamaler, lagreSkjemamal } from './data.js';
import { tilGodkjenning } from './skjema.js';
import { SLAG, nyId, sjekkMal } from './sjekklogikk.js';

/** Tilfeldig del av id-en til et nytt punkt: to som legger til et punkt samtidig, får ikke samme id (jobb 1404). */
const unik = () => crypto.randomUUID().slice(0, 8);
import { klone, lik } from './flett.js';

const M = { rot: null };
export function nullstill() { M.rot = null; }

export async function vis(rot) {
  M.rot = rot;
  const maler = await hentMaler({ fersk: true });
  if (!M.rot) return;
  let egne = null;
  try { egne = (await hentSkjemamaler({ alle: true })).filter((m) => !m.slag); } catch { /* firmaet har ikke skjema-delen på serveren ennå */ }
  const godkjenning = egne ? await tilGodkjenning(() => vis(M.rot)) : '';
  if (!M.rot) return;
  rot.replaceChildren(
    el('div', { klasse: 'sidehode' }, el('h1', { tekst: 'Sjekklister' })),
    godkjenning,
    el('div', { klasse: 'malgrid' }, ...Object.keys(SLAG).map((slag) => malKort(slag, maler[slag]))),
    egne ? el('div', { klasse: 'sidehode' }, el('h2', { tekst: 'Egne skjemaer' }),
      el('button', { type: 'button', klasse: 'knapp gul', 'data-nytt-skjema': '', tekst: '+ Nytt skjema',
        onclick: (ev) => { const k = skjemaKort(null); ev.currentTarget.closest('.sidehode').after(k); k.querySelector('input')?.focus(); } })) : '',
    egne ? el('div', { klasse: 'malgrid' }, ...egne.map((m) => skjemaKort(m))) : '');
}

/** Tekstfeltet vokser med teksten (punkttekster brytes over flere linjer i stedet for å kuttes). */
function autoHoyde(t) { t.style.height = 'auto'; t.style.height = `${t.scrollHeight + 2}px`; }
/** Etter at radene står i dokumentet: sett riktig høyde på alle punktfeltene (ikke i dokumentet = scrollHeight 0). */
const tilpass = (rot) => requestAnimationFrame(() => rot.querySelectorAll('textarea[data-malpunkt]').forEach(autoHoyde));

/** Ett eget skjema (mal): navn, spørsmål (ja/nei, «bilde påkrevd»), felt (tall/tekst), på/av og skjul. */
function skjemaKort(grunnlag) {
  const mal = klone(grunnlag ?? { navn: '', aktiv: true, punkter: [{ id: 'punkt-1', tekst: '' }], felt: [] });
  const feil = el('p', { klasse: 'feiltekst', role: 'alert', hidden: true });
  const punktListe = el('div', { klasse: 'malliste' });
  const feltListe = el('div', { klasse: 'malliste' });
  const malId = crypto.randomUUID(); // fast id for en ny mal: nytt trykk på Lagre gir ikke to (jobb 1500)
  const kort = el('form', { klasse: `kort malkort${grunnlag?.skjult ? ' skjult-mal' : ''}`, 'data-skjemamal': grunnlag?.id ?? 'ny', novalidate: true });
  const tegnPunkter = () => { punktListe.replaceChildren(...mal.punkter.map((p, i) => el('div', { klasse: 'malrad' },
    el('textarea', { verdi: p.tekst, rows: 1, maxlength: 200, 'aria-label': `Spørsmål ${i + 1}`, 'data-malpunkt': i, oninput: (e) => { e.target.value = e.target.value.replace(/\n/g, ' '); p.tekst = e.target.value; autoHoyde(e.target); } }),
    el('label', { klasse: 'liten bildevalg' },
      el('input', { type: 'checkbox', 'data-bilde-pakrevd': i, checked: p.bilde === true, onchange: (e) => { if (e.target.checked) p.bilde = true; else delete p.bilde; } }),
      ' Bilde påkrevd'),
    el('button', { type: 'button', klasse: 'knapp lys liten-knapp', 'aria-label': 'Flytt opp', tekst: '↑', disabled: i === 0, onclick: () => { [mal.punkter[i - 1], mal.punkter[i]] = [mal.punkter[i], mal.punkter[i - 1]]; tegnPunkter(); } }),
    el('button', { type: 'button', klasse: 'knapp lys liten-knapp', 'aria-label': 'Fjern spørsmålet', tekst: '×', onclick: () => { mal.punkter.splice(i, 1); tegnPunkter(); } })))); tilpass(punktListe); };
  const tegnFelt = () => feltListe.replaceChildren(...mal.felt.map((f, i) => el('div', { klasse: 'malrad feltrad' },
    el('input', { verdi: f.navn, maxlength: 60, 'aria-label': `Felt ${i + 1}`, 'data-malfelt': i, oninput: (e) => { f.navn = e.target.value; } }),
    el('input', { verdi: f.enhet ?? '', maxlength: 12, klasse: 'enhet', placeholder: 'Enhet', 'aria-label': 'Enhet', oninput: (e) => { f.enhet = e.target.value; } }),
    el('select', { 'aria-label': 'Type', onchange: (e) => { f.type = e.target.value; } },
      el('option', { value: 'tall', tekst: 'Tall', selected: f.type === 'tall' }), el('option', { value: 'tekst', tekst: 'Tekst', selected: f.type === 'tekst' })),
    el('button', { type: 'button', klasse: 'knapp lys liten-knapp', 'aria-label': 'Fjern feltet', tekst: '×', onclick: () => { mal.felt.splice(i, 1); tegnFelt(); } }))));
  tegnPunkter(); tegnFelt();
  const navn = el('input', { verdi: mal.navn, maxlength: 60, id: `sm-navn-${grunnlag?.id ?? 'ny'}`, 'data-skjemanavn': '', placeholder: 'F.eks. Kontroll av anlegg', oninput: (e) => { mal.navn = e.target.value; } });
  const aktiv = el('input', { type: 'checkbox', id: `sm-aktiv-${grunnlag?.id ?? 'ny'}`, checked: mal.aktiv !== false, onchange: (e) => { mal.aktiv = e.target.checked; } });
  const lagre = async (felt, melding_) => {
    const ny = await lagreSkjemamal(grunnlag, felt, { id: malId });
    melding(melding_);
    if (grunnlag) Object.assign(grunnlag, ny);
    await vis(M.rot);
  };
  kort.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    feil.hidden = true;
    mal.navn = mal.navn.trim();
    for (const p of mal.punkter) p.tekst = p.tekst.trim();
    for (const f of mal.felt) { f.navn = f.navn.trim(); f.enhet = (f.enhet ?? '').trim(); }
    const m = !mal.navn ? 'Skriv et navn på skjemaet.' : sjekkMal(mal);
    if (m) { feil.textContent = m; feil.hidden = false; return; }
    const felt = grunnlag ? Object.fromEntries(['navn', 'aktiv', 'punkter', 'felt'].filter((k) => !lik(mal[k], grunnlag[k])).map((k) => [k, mal[k]]))
      : { navn: mal.navn, aktiv: mal.aktiv !== false, punkter: mal.punkter, felt: mal.felt };
    if (!Object.keys(felt).length) { lagret(ev.currentTarget); melding('Ingen endringer.'); return; }
    const k = ev.submitter; k.disabled = true;
    try { await lagre(felt, grunnlag ? 'Lagret. Gjelder nye skjema – de som er fylt ut, er uendret.' : 'Skjemaet er laget.'); } catch (e) { feil.textContent = feiltekst(e); feil.hidden = false; } finally { k.disabled = false; }
  });
  kort.append(
    el('label', { for: navn.id, tekst: 'Navn' }), navn,
    el('label', { klasse: 'sjekkpunkt', for: aktiv.id }, aktiv, el('span', { tekst: 'I bruk (kan velges på avtaler)' })),
    el('h3', { tekst: 'Spørsmål (ja/nei)' }), punktListe,
    el('button', {
      type: 'button', klasse: 'knapp lys', 'data-nytt-sporsmal': '', tekst: '+ Spørsmål',
      onclick: () => { mal.punkter.push({ id: nyId(`punkt-${unik()}`, mal.punkter.map((p) => p.id)), tekst: '' }); tegnPunkter(); punktListe.querySelector('.malrad:last-child textarea')?.focus(); },
    }),
    el('h3', { tekst: 'Felt (tall og tekst)' }), feltListe,
    el('button', {
      type: 'button', klasse: 'knapp lys', tekst: '+ Felt',
      onclick: () => { mal.felt.push({ id: nyId(`felt-${unik()}`, mal.felt.map((f) => f.id)), navn: '', enhet: '', type: 'tall' }); tegnFelt(); feltListe.querySelector('.malrad:last-child input')?.focus(); },
    }),
    feil,
    el('div', { klasse: 'handlinger' },
      el('button', { type: 'submit', klasse: 'knapp gul', 'data-lagre-skjemamal': grunnlag?.id ?? 'ny', tekst: 'Lagre' }),
      grunnlag ? el('button', {
        type: 'button', klasse: 'knapp lys', tekst: grunnlag.skjult ? 'Vis igjen' : 'Skjul',
        onclick: async () => {
          if (!grunnlag.skjult && !await bekreft('Skjule skjemaet?', 'Det kan ikke velges på nye avtaler. Skjema som er fylt ut, blir stående.', 'Skjul', 'Avbryt')) return;
          try { await lagre({ skjult: !grunnlag.skjult }, grunnlag.skjult ? 'Skjemaet vises igjen.' : 'Skjemaet er skjult.'); } catch (e) { melding(feiltekst(e), { feil: true }); }
        },
      }) : el('button', { type: 'button', klasse: 'knapp lys', tekst: 'Avbryt', onclick: () => kort.remove() })));
  return kort;
}

function malKort(slag, grunnlag) {
  const mal = klone({ aktiv: grunnlag.aktiv, punkter: grunnlag.punkter, felt: grunnlag.felt });
  const feil = el('p', { klasse: 'feiltekst', role: 'alert', hidden: true });
  const punktListe = el('div', { klasse: 'malliste' });
  const feltListe = el('div', { klasse: 'malliste' });
  const kort = el('form', { klasse: 'kort malkort', 'data-mal': slag, novalidate: true });

  const tegnPunkter = () => { punktListe.replaceChildren(...mal.punkter.map((p, i) => el('div', { klasse: 'malrad' },
    el('textarea', { verdi: p.tekst, rows: 1, maxlength: 200, 'aria-label': `Punkt ${i + 1}`, 'data-malpunkt': i, oninput: (e) => { e.target.value = e.target.value.replace(/\n/g, ' '); p.tekst = e.target.value; autoHoyde(e.target); } }),
    el('button', { type: 'button', klasse: 'knapp lys liten-knapp', 'aria-label': 'Flytt opp', tekst: '↑', disabled: i === 0, onclick: () => { [mal.punkter[i - 1], mal.punkter[i]] = [mal.punkter[i], mal.punkter[i - 1]]; tegnPunkter(); } }),
    el('button', { type: 'button', klasse: 'knapp lys liten-knapp', 'aria-label': 'Fjern punktet', tekst: '×', onclick: () => { mal.punkter.splice(i, 1); tegnPunkter(); } })))); tilpass(punktListe); };
  const tegnFelt = () => feltListe.replaceChildren(...mal.felt.map((f, i) => el('div', { klasse: 'malrad feltrad' },
    el('input', { verdi: f.navn, maxlength: 60, 'aria-label': `Felt ${i + 1}`, 'data-malfelt': i, oninput: (e) => { f.navn = e.target.value; } }),
    el('input', { verdi: f.enhet ?? '', maxlength: 12, klasse: 'enhet', placeholder: 'Enhet', 'aria-label': 'Enhet', oninput: (e) => { f.enhet = e.target.value; } }),
    el('select', { 'aria-label': 'Type', onchange: (e) => { f.type = e.target.value; } },
      el('option', { value: 'tall', tekst: 'Tall', selected: f.type === 'tall' }), el('option', { value: 'tekst', tekst: 'Tekst', selected: f.type === 'tekst' })),
    el('button', { type: 'button', klasse: 'knapp lys liten-knapp', 'aria-label': 'Fjern feltet', tekst: '×', onclick: () => { mal.felt.splice(i, 1); tegnFelt(); } }))));
  tegnPunkter(); tegnFelt();

  const aktiv = el('input', { type: 'checkbox', id: `mal-aktiv-${slag}`, checked: mal.aktiv, disabled: slag === 'sluttkontroll', onchange: (e) => { mal.aktiv = e.target.checked; } });

  kort.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    feil.hidden = true;
    for (const p of mal.punkter) p.tekst = p.tekst.trim();
    for (const f of mal.felt) { f.navn = f.navn.trim(); f.enhet = (f.enhet ?? '').trim(); }
    const m = sjekkMal(mal);
    if (m) { feil.textContent = m; feil.hidden = false; return; }
    // Bare feltene som er endret, så en annens samtidige endring i et annet felt ikke overskrives.
    const felt = Object.fromEntries(['aktiv', 'punkter', 'felt'].filter((k) => !lik(mal[k], grunnlag[k])).map((k) => [k, mal[k]]));
    if (!Object.keys(felt).length) { lagret(ev.currentTarget); melding('Ingen endringer.'); return; }
    const k = ev.submitter; k.disabled = true;
    try {
      const ny = await lagreMal(slag, grunnlag, felt);
      Object.assign(grunnlag, ny);
      melding('Lagret. Gjelder nye sjekklister.');
      await vis(M.rot);
    } catch (e) { feil.textContent = feiltekst(e); feil.hidden = false; } finally { k.disabled = false; }
  });

  kort.append(
    el('h2', { tekst: SLAG[slag].navn }),
    el('p', { klasse: 'muted liten', tekst: slag === 'sluttkontroll' ? 'Fylles ut før jobben meldes ferdig.' : 'På befaringer, når den er slått på.' }),
    slag === 'befaring' ? el('label', { klasse: 'sjekkpunkt', for: `mal-aktiv-${slag}` }, aktiv, el('span', { tekst: 'Bruk befaringssjekkliste' })) : '',
    el('h3', { tekst: 'Punkter' }), punktListe,
    el('button', {
      type: 'button', klasse: 'knapp lys', 'data-nytt-punkt': slag, tekst: '+ Punkt',
      onclick: () => { mal.punkter.push({ id: nyId(`punkt-${unik()}`, mal.punkter.map((p) => p.id)), tekst: '' }); tegnPunkter(); punktListe.querySelector('.malrad:last-child textarea')?.focus(); },
    }),
    el('h3', { tekst: 'Felt (tall og tekst)' }), feltListe,
    el('button', {
      type: 'button', klasse: 'knapp lys', tekst: '+ Felt',
      onclick: () => { mal.felt.push({ id: nyId(`felt-${unik()}`, mal.felt.map((f) => f.id)), navn: '', enhet: '', type: 'tall' }); tegnFelt(); feltListe.querySelector('.malrad:last-child input')?.focus(); },
    }),
    feil,
    el('div', { klasse: 'handlinger' },
      el('button', { type: 'submit', klasse: 'knapp gul', 'data-lagre-mal': slag, tekst: 'Lagre' }),
      el('button', {
        type: 'button', klasse: 'knapp lys', tekst: 'Angre',
        onclick: async () => { if (await bekreft('Angre endringene?', '', 'Angre', 'Tilbake')) vis(M.rot); },
      })));
  return kort;
}
