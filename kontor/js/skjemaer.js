// «Skjemaer» (jobb 1166, prototypen): bedriftens maler lages på PC og synkes til appen (sjekkliste_mal via lagre_sjekkliste_mal).
// Per punkt: svartype Ja/Nei (= OK/Avvik i appen), Utdypende svar (tekst), Tall/måling, Signatur, og bryteren «Bilde påkrevd».
// Til høyre: slik montøren ser skjemaet i appen. Over: skjema som venter på godkjenning.
import { lager, synlig } from './data.js';
import {
  synligeMaler, tilGodkjenning, kanLageMaler, lagreMal, slettMal, hentMal, punktType, bildePakrevd, skjemaStatus,
} from './dok.js';
import { skjemaRad } from './kundeside.js';
import { ikon } from './ikoner.js';
import { el, vis, feiltekst, gjor, bekreft } from './ui.js';
import { flettLinjer, slaaSammenTekst, lik } from './flett.js';

let tegnPaaNytt = () => {};
export function settOppSkjemaer(fn) { tegnPaaNytt = fn; }

// Utkastet som redigeres (beholdes når siden tegnes på nytt hvert 15. sekund).
let valgtId = null; // mal-id, 'ny' eller null
let utkast = null; // { id, navn, beskrivelse, punkter, versjon, startmal }
let endret = false;
let lagrer = false;
// Jobb 1515 (B5): malen slik den var da du begynte å endre (grunnlaget for å legge endringene dine oppå en nyere utgave),
// og om lagringen ble stoppet fordi en annen har lagret malen i mellomtiden.
let grunn = null;
let konflikt = false;

const TYPER = [
  { kode: '', navn: 'Ja / Nei' }, { kode: 'tekst', navn: 'Utdypende svar' }, { kode: 'tall', navn: 'Tall / måling' }, { kode: 'signatur', navn: 'Signatur' },
  { kode: 'bilde', navn: 'Bare bilde' },
];
const nyId = () => crypto.randomUUID().toLowerCase();
const klon = (m) => ({
  id: m?.id ?? null, navn: m?.navn ?? '', beskrivelse: m?.beskrivelse ?? '', versjon: m?.versjon ?? null, startmal: m?.startmal ?? null,
  punkter: (m?.punkter ?? []).map((p) => ({ ...p })),
});

export function velgMal(id) {
  if (endret && valgtId !== id) {
    return bekreft('Forkaste endringene?', 'Skjemaet du holder på med, er ikke lagret.', 'Forkast', 'Fortsett å redigere').then((ja) => {
      if (ja) { endret = false; velgMal(id); }
    });
  }
  valgtId = id;
  utkast = id === 'ny' ? klon({ navn: '', punkter: [{ id: nyId(), tekst: '' }] }) : klon(lager.maler.get(id));
  grunn = id === 'ny' ? null : klon(utkast);
  endret = false; konflikt = false;
  tegnPaaNytt();
  return Promise.resolve();
}

function malKort(m) {
  const n = (m.punkter ?? []).length;
  return el('button', { type: 'button', klasse: `malkort${valgtId === m.id ? ' valgt' : ''}`, 'data-mal': m.id, onclick: () => velgMal(m.id) },
    el('span', { klasse: 'tittel', tekst: m.navn }),
    el('span', { klasse: 'liten', tekst: `${n} ${n === 1 ? 'punkt' : 'punkter'}` }),
    el('ul', {}, ...(m.punkter ?? []).slice(0, 3).map((p) => el('li', { tekst: p.tekst }))),
    n > 3 ? el('span', { klasse: 'liten', tekst: '…' }) : null);
}

function merkEndret() { endret = true; const k = document.querySelector('[data-test="mal-lagre"]'); if (k) k.disabled = false; tegnForhand(); }

function punktKort(p, i, les) {
  const t = punktType(p);
  const tekst = el('input', { value: p.tekst ?? '', maxlength: '300', placeholder: 'Hva skal sjekkes?', disabled: les, 'aria-label': `Punkt ${i + 1}`, 'data-test': 'mal-punkt-tekst' });
  tekst.addEventListener('input', () => { p.tekst = tekst.value; merkEndret(); });
  const flytt = (d) => { const j = i + d; [utkast.punkter[i], utkast.punkter[j]] = [utkast.punkter[j], utkast.punkter[i]]; merkEndret(); tegnPaaNytt(); };
  const typeKnapp = (ty) => el('button', {
    type: 'button', klasse: `seg${t === ty.kode ? ' valgt' : ''}`, disabled: les, 'aria-pressed': t === ty.kode ? 'true' : 'false',
    'data-test': `mal-type-${ty.kode || 'ok'}`,
    onclick: () => { if (ty.kode) p.type = ty.kode; else delete p.type; merkEndret(); tegnPaaNytt(); },
  }, ty.navn);
  const typer = [...TYPER];
  const krev = bildePakrevd(p);
  return el('li', { klasse: 'malpunkt', 'data-punkt': p.id },
    el('div', { klasse: 'rad1' },
      el('span', { klasse: 'nr', tekst: String(i + 1) }), tekst,
      les ? null : el('button', { type: 'button', klasse: 'mini', 'aria-label': 'Flytt opp', tekst: '▲', disabled: i === 0, onclick: () => flytt(-1) }),
      les ? null : el('button', { type: 'button', klasse: 'mini', 'aria-label': 'Flytt ned', tekst: '▼', disabled: i === utkast.punkter.length - 1, onclick: () => flytt(1) }),
      les ? null : el('button', { type: 'button', klasse: 'fjern', 'aria-label': 'Fjern punktet', tekst: '×', onclick: () => { utkast.punkter.splice(i, 1); merkEndret(); tegnPaaNytt(); } })),
    el('div', { klasse: 'rad2' },
      el('div', { klasse: 'segmenter', role: 'group', 'aria-label': 'Svartype' }, ...typer.map(typeKnapp)),
      t === 'bilde' ? null : el('button', {
        type: 'button', klasse: `bildebryter${krev ? ' paa' : ''}`, disabled: les, 'aria-pressed': krev ? 'true' : 'false', 'data-test': 'mal-bilde-pakrevd',
        onclick: () => { p.bildePakrevd = !krev; merkEndret(); tegnPaaNytt(); },
      }, ikon('kamera', { storrelse: 14 }), krev ? 'Bilde påkrevd' : 'Bilde: nei')));
}

function redigering() {
  const les = !kanLageMaler();
  const navn = el('input', { id: 'm-navn', klasse: 'malnavn', value: utkast.navn, maxlength: '120', placeholder: 'Navn på skjemaet, f.eks. Sluttkontroll bolig', disabled: les, 'aria-label': 'Navn på skjemaet' });
  navn.addEventListener('input', () => { utkast.navn = navn.value; merkEndret(); });
  const beskr = el('textarea', { id: 'm-beskrivelse', maxlength: '1000', placeholder: 'Beskrivelse (valgfritt)', disabled: les, rows: '2' });
  beskr.value = utkast.beskrivelse;
  beskr.addEventListener('input', () => { utkast.beskrivelse = beskr.value; merkEndret(); });
  const nytt = el('input', { klasse: 'nytt-punkt', placeholder: 'Nytt punkt … (Enter)', maxlength: '300', 'aria-label': 'Nytt punkt', 'data-test': 'mal-nytt-punkt-tekst' });
  const leggTil = () => {
    const t = nytt.value.trim();
    utkast.punkter.push({ id: nyId(), tekst: t });
    nytt.value = ''; merkEndret();
    // B9: feltet slippes før det tegnes på nytt (ellers venter tegningen på at fokus forlater feltet, og punktet vises ikke).
    nytt.blur(); tegnPaaNytt();
    setTimeout(() => {
      if (t) document.querySelector('.nytt-punkt')?.focus();
      else [...document.querySelectorAll('[data-test="mal-punkt-tekst"]')].pop()?.focus();
    }, 0);
  };
  nytt.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); leggTil(); } });
  const feil = konflikt
    ? el('div', { klasse: 'feil', id: 'm-feil', 'data-test': 'mal-konflikt', style: 'margin-bottom:14px' },
      el('p', { tekst: 'Skjemaet er lagret et annet sted (en annen fane eller en annen person) mens du endret det. Ingenting er skrevet over.' }),
      el('button', { type: 'button', klasse: 'hoved', 'data-test': 'mal-last-paa-nytt', tekst: 'Last inn på nytt og behold mine endringer', onclick: lastInnPaaNytt }))
    : el('p', { klasse: 'feil', id: 'm-feil', hidden: true });
  const m = utkast.id ? lager.maler.get(utkast.id) : null;
  return el('div', { klasse: 'malredigering', 'data-test': 'mal-redigering' },
    navn, beskr,
    el('ol', { klasse: 'malpunkter', 'data-test': 'mal-punkter' }, ...utkast.punkter.map((p, i) => punktKort(p, i, les))),
    les ? el('p', { klasse: 'liten', tekst: 'Bare installatøren kan lage og endre bedriftens skjemaer.' }) : el('div', { klasse: 'nytt-rad' }, nytt,
      el('button', { type: 'button', klasse: 'hoved', 'data-test': 'mal-nytt-punkt', tekst: 'Legg til', onclick: leggTil })),
    feil,
    les ? null : el('div', { klasse: 'knapper' },
      el('button', { type: 'button', klasse: 'hoved', 'data-test': 'mal-lagre', tekst: utkast.id ? 'Lagre endringer' : 'Lag skjemaet', disabled: !endret && !!utkast.id, onclick: lagre }),
      m ? el('button', { type: 'button', klasse: 'knapp fare', tekst: 'Slett skjema', onclick: async () => {
        if (!(await bekreft(`Slette skjemaet «${m.navn}»?`, 'Skjema som allerede er fylt ut, blir som de er. Skjemaet forsvinner fra appen for alle i bedriften.', 'Slett'))) return;
        await gjor(async () => { await slettMal(m); valgtId = null; utkast = null; endret = false; tegnPaaNytt(); vis('Skjemaet er slettet.', { ms: 4000 }); });
      } }) : null,
      endret ? el('span', { klasse: 'liten ulagret', tekst: 'Ikke lagret' }) : null),
    el('p', { klasse: 'liten', tekst: 'Montørene finner skjemaet i appen: Kunde → Skjema → Fyll ut skjema. Endringer gjelder nye utfyllinger; utfylte skjema har sin egen kopi.' }));
}

async function lagre() {
  if (lagrer) return;
  lagrer = true;
  const feil = document.getElementById('m-feil');
  if (feil) feil.hidden = true;
  // K1 (jobb 1519): tydelig at det lagres, og knappen er låst (tregt nett).
  const knapp = document.querySelector('[data-test="mal-lagre"]');
  const knappTekst = knapp?.textContent;
  if (knapp) { knapp.disabled = true; knapp.textContent = 'Lagrer …'; }
  try {
    const r = await lagreMal({ id: utkast.id, navn: utkast.navn, beskrivelse: utkast.beskrivelse, punkter: utkast.punkter, versjon: utkast.versjon, startmal: utkast.startmal });
    vis(utkast.id ? 'Skjemaet er lagret. Appen får endringen ved neste synk.' : 'Skjemaet er laget. Montørene finner det i appen under Bedriftens maler.', { ms: 5000 });
    endret = false; konflikt = false; valgtId = r.id; utkast = klon(r); grunn = klon(r);
    tegnPaaNytt();
  } catch (f) {
    if (f.status === 409 || f.kode === 'PT409') { konflikt = true; tegnPaaNytt(); return; }
    const t = feiltekst(f);
    const e = document.getElementById('m-feil');
    if (e) { e.textContent = t; e.hidden = false; } else vis(t, { feil: true });
  } finally {
    lagrer = false;
    const k = document.querySelector('[data-test="mal-lagre"]');
    if (k && k.textContent === 'Lagrer …') { k.textContent = knappTekst; k.disabled = !endret && !!utkast?.id; }
  }
}

/**
 * Treveis: grunnlaget (da du begynte), serverens nyere utgave og utkastet ditt. Det du endret, vinner; det den andre endret og
 * du ikke rørte, kommer med. Punktene flettes per punkt-id (nye punkter begge steder kommer med). Gir det nye utkastet.
 */
export function flettMal(g, der, mine) {
  const g0 = g ?? { navn: '', beskrivelse: '', punkter: [] };
  const felt = (k) => (lik(mine[k], g0[k]) ? der[k] ?? '' : lik(der[k], g0[k]) ? mine[k] : slaaSammenTekst(mine[k], der[k], '— Den andre utgaven'));
  // Navnet endret begge steder: ditt navn står, det andre navnet tas vare på i beskrivelsen.
  const navnBegge = !lik(mine.navn, g0.navn) && !lik(der.navn, g0.navn) && String(der.navn ?? '').trim() && String(der.navn).trim() !== String(mine.navn ?? '').trim();
  const beskrivelse = felt('beskrivelse');
  return {
    id: der.id, versjon: der.versjon, startmal: der.startmal ?? mine.startmal ?? null,
    navn: lik(mine.navn, g0.navn) ? der.navn : mine.navn,
    beskrivelse: navnBegge ? `${beskrivelse ? `${beskrivelse}\n\n` : ''}— Den andre utgaven het: ${der.navn}`.slice(0, 1000) : beskrivelse,
    punkter: flettLinjer(g0.punkter ?? [], der.punkter ?? [], mine.punkter ?? []).map((p) => ({ ...p })),
  };
}

/** B5: henter malen på nytt og legger endringene dine oppå (ingenting tapt), så du kan se over og lagre. */
async function lastInnPaaNytt() {
  if (!utkast?.id) return;
  await gjor(async () => {
    const der = await hentMal(utkast.id);
    if (!der || der.slettet_tid) { vis('Skjemaet er slettet et annet sted. Trykk «Lag skjemaet» for å lagre utkastet ditt som et nytt skjema.', { feil: true, ms: 10_000 }); utkast.id = null; utkast.versjon = null; konflikt = false; tegnPaaNytt(); return; }
    utkast = flettMal(grunn, klon(der), utkast);
    grunn = klon(der);
    konflikt = false; endret = true;
    tegnPaaNytt();
    vis('Skjemaet er lastet inn på nytt. Endringene dine er lagt oppå – se over og trykk «Lagre endringer».', { ms: 10_000 });
  });
}

// ---------------------------------------------------------------- slik ser montøren det i appen

let forhandBoks = null;
function tegnForhand() {
  if (!forhandBoks || !utkast) return;
  forhandBoks.replaceChildren(
    el('div', { klasse: 'tlf-tittel', tekst: utkast.navn || 'Uten navn' }),
    ...utkast.punkter.filter((p) => String(p.tekst ?? '').trim()).map((p, i) => {
      const t = punktType(p);
      const svar = t === 'tekst' ? el('div', { klasse: 'tlf-felt', tekst: 'Skriv svar …' })
        : t === 'tall' ? el('div', { klasse: 'tlf-felt smal', tekst: '0,0' })
          : t === 'signatur' ? el('div', { klasse: 'tlf-signatur', tekst: 'Signer med fingeren' })
            : t === 'bilde' ? el('div', { klasse: 'tlf-bilde' }, ikon('kamera', { storrelse: 13 }), 'Ta bilde')
              : el('div', { klasse: 'tlf-janei' }, el('span', { klasse: 'ja', tekst: 'OK' }), el('span', { klasse: 'nei', tekst: 'Avvik' }));
      return el('div', { klasse: 'tlf-punkt' }, el('div', { klasse: 'tlf-sp', tekst: `${i + 1}. ${p.tekst}` }), svar,
        bildePakrevd(p) ? el('div', { klasse: 'tlf-bilde maa', 'data-test': 'forhand-bilde-pakrevd' }, ikon('kamera', { storrelse: 13 }), 'Ta bilde (må)') : null);
    }),
    el('div', { klasse: 'tlf-ferdig', tekst: 'Lever skjema' }));
}

// ---------------------------------------------------------------- hele visningen

export function skjemaerVisning() {
  const deler = [];
  const tilG = tilGodkjenning();
  if (tilG.length) {
    deler.push(el('section', { klasse: 'kort godkjenning', 'data-test': 'til-godkjenning' },
      el('h2', { tekst: `Til godkjenning (${tilG.length})` }),
      el('p', { klasse: 'liten', tekst: 'Levert av montørene med avvik (eller av lærling). Åpne skjemaet for å se svarene og godkjenne.' }),
      ...tilG.map((u) => skjemaRad(u, { visKunde: true }))));
  }
  // Valgt mal borte (slettet et annet sted) og ikke endret her: lukk.
  if (valgtId && valgtId !== 'ny' && !endret) {
    const m = lager.maler.get(valgtId);
    if (!m || !synlig(m)) { valgtId = null; utkast = null; } else if (m.versjon !== utkast?.versjon) utkast = klon(m);
  }
  const maler = synligeMaler();
  // Første gang: vis det første skjemaet (som i prototypen).
  if (!valgtId && !utkast && maler.length) { valgtId = maler[0].id; utkast = klon(maler[0]); }
  const venstre = el('div', { klasse: 'malliste' }, ...maler.map(malKort),
    kanLageMaler() ? el('button', { type: 'button', klasse: 'malkort ny', 'data-test': 'ny-mal', onclick: () => velgMal('ny') }, '+ Nytt skjema') : null);
  if (!maler.length && !kanLageMaler()) venstre.append(el('div', { klasse: 'tom', tekst: 'Bedriften har ingen skjemaer ennå.' }));
  let midt;
  forhandBoks = null;
  if (utkast) {
    midt = el('div', { klasse: 'malmidt' }, redigering());
    forhandBoks = el('div', { klasse: 'tlf-innhold' });
  } else {
    midt = el('div', { klasse: 'malmidt tom-valg' }, el('p', { tekst: maler.length ? 'Velg et skjema til venstre for å se og endre det.' : 'Lag bedriftens første skjema med «+ Nytt skjema».' }));
  }
  const hoyre = forhandBoks ? el('div', { klasse: 'malforhand' }, el('div', { klasse: 'forhand-tittel', tekst: 'SLIK SER MONTØREN DET I APPEN' }), el('div', { klasse: 'telefon' }, forhandBoks)) : null;
  deler.push(el('div', { klasse: 'skjemaer' }, venstre, midt, hoyre));
  tegnForhand();
  // Siste utfylte skjema (alle kunder), så kontoret ser hva som er levert.
  const siste = [...lager.utfyllinger.values()].filter((u) => synlig(u) && u.status !== 'pagaar' && skjemaStatus(u).kode !== 'godkjenning')
    .sort((a, b) => String(b.levert_tid ?? '').localeCompare(String(a.levert_tid ?? ''))).slice(0, 15);
  if (siste.length) deler.push(el('section', { klasse: 'kort' }, el('h2', { tekst: 'Sist leverte skjema' }), ...siste.map((u) => skjemaRad(u, { visKunde: true }))));
  return deler;
}

export function malUlagret() { return endret; }

// B2 (jobb 1355): utkastet som er skrevet og ikke lagret (for utloggingsvarselet og for å legge det tilbake etter ny innlogging).
export const malUtkastUlagret = () => (endret && utkast ? { valgtId, utkast: klon(utkast), grunn: grunn ? klon(grunn) : null } : null);
export async function lagreMalUtkast() { await lagre(); if (endret) throw new Error('Skjemaet ble ikke lagret.'); }
export function settMalUtkast(d) {
  valgtId = d.valgtId; utkast = klon(d.utkast); endret = true; konflikt = false;
  const m = d.utkast?.id ? lager.maler.get(d.utkast.id) : null;
  grunn = m && m.versjon === d.utkast.versjon ? klon(m) : (d.grunn ? klon(d.grunn) : null);
  tegnPaaNytt();
}
export function tomSkjemaer() { valgtId = null; utkast = null; endret = false; grunn = null; konflikt = false; }
