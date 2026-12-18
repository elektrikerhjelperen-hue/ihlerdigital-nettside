// Nytt tilbud fra telefonen på under ett minutt: snakk inn (eller skriv), kunde, pakke + tillegg, forhåndsvis, send.
// «Lag lenke og send» lager lenken kunden åpner (t.html#nøkkel). Serveren sender ingenting: send-skjermen har ett trykk for
// SMS (sms:), e-post (mailto:) og Del (navigator.share) fra montørens egen telefon, så kunden faktisk får lenken (jobb 1337).
import { $, el, vis as melding, feiltekst, bekreft, debounce, ikon, erIos } from './ui.js';
import { SERVER } from './config.js';
import { S, hentKunder, hentKunde, lagreKunde, hentTilbudListe, hentPrisliste, hentVilkar, hentKontakt, firmaKontakt, lagreTilbud, sendTilbud, forkastTilbud, trekkTilbud, merkTilbudDelt, kanTilbud, erLeder, medlem, visningsnavn } from './data.js';
import { tilbudFirma } from './demo.js';
import { kr, tolkTale, isoIdag, plussDager, tilbudDager, tilbudTekstForslag, status as tilbudStatus, STATUS, kanSendes, fordelLinjer, sammeLinjer, prisEndringer, linjeForm, lesPris, hendelser, hendelseTekst, kopiId, sammeKunde, utkastFraFor, datoNorsk } from './tilbudlogikk.js';
import { kundeMedKontakt, kontaktNotat } from './talesjekk.js';
import { sumTilbud, malForPakke, nyttInnhold, medBlokk, paLagret, REDIGER, tilSkjema, fraSkjema, bildevalg, ukjentePlasser, plassVerdier, fyllInn, renTekst } from './tilbudmal.js';
import { blokkNavn, fasteDeler } from './tilbuddok.js';
import { lagreMedNett, VENT_TEKST } from './utboks.js';
import { meldPa } from './ulagret.js';
import { smsLenke, smsTekst, sjekkTelefon, epostLenke, epostEmne, epostTekst } from './billogikk.js';
import { fullAdresse, gyldigEpost } from './tid.js';
import { visTilbud, arkData, pdfKnapp, lagPdf } from './tilbudvis.js';
import { adresseForslag, varmAdresser, kunderSomLigner, poststedFor } from './taleretting.js';
import { hintTekst, fyllPoststed } from './adresselogikk.js';

import { stillhetsvakt } from './talestopp.js';
/** «9. desember» (Oslo-tid i nettleseren). */
const datoNorskKort = (iso) => new Date(iso).toLocaleDateString('nb-NO', { day: 'numeric', month: 'long' });
const SR = globalThis.SpeechRecognition ?? globalThis.webkitSpeechRecognition ?? null;
export const kanLytte = () => !!SR;

let varer = null; // prislisten (lastes når Tilbud vises, så «Snakk inn» kan starte med en gang)
let vilkarNa = '';
/** Prislisten (og firmaets vilkår, som forhåndsvisningen viser før «Send» kopierer dem til tilbudet). */
export async function lastVarer() {
  [varer, vilkarNa] = await Promise.all([hentPrisliste(), hentVilkar().catch(() => vilkarNa), hentKontakt().catch(() => {})]);
  return varer;
}
/** Firmabytte/utlogging: prisliste og vilkår fra forrige firma skal ikke bli stående. */
export function glemVarer() { varer = null; vilkarNa = ''; }
export const prisliste = () => varer ?? [];
/** Er prislisten hentet? (Mens den hentes, skal den ikke se tom ut.) */
export const prislisteLastet = () => varer !== null;

/** Lenken kunden får. Samme sted som appen ligger. */
export const kundeLenke = (token) => `${location.origin}${location.pathname.replace(/[^/]*$/, '')}t.html#${token}`;

let ferdigSvar = null;

/**
 * Nytt tilbud. { kunde } = valgt kunde (fra kundekortet). { lytt: true } = start talegjenkjenning med en gang
 * (må kalles direkte fra et trykk). { utfylt } = ferdig utfylt fra bil-modus («Rett»): { kunde (valgt eller null),
 * tolket (kundefeltene fra talen), linjer [{ vare_id, antall }], tale }. Gir Promise som løses når dialogen lukkes
 * (med tilbudet, eller null).
 */
export async function nyttTilbud({ kunde = null, lytt = false, utfylt = null } = {}) {
  // Prislisten er vanligvis lastet (Tilbud-skjermen). Da er det ingen venting her, og «Snakk inn» starter i samme trykk.
  if (varer === null) {
    try { await lastVarer(); } catch (e) { melding(feiltekst(e), { feil: true }); return null; }
  }
  return apne(null, { kunde: utfylt?.kunde ?? kunde, lytt, utfylt });
}

/** Åpne et tilbud: utkast kan endres, sendte vises med lenke og PDF. */
export async function apneTilbud(t) {
  if (t.status === 'utkast' && varer === null) { // prislisten ikke hentet ennå: ikke vis utkastet uten priser
    try { await lastVarer(); } catch (e) { melding(feiltekst(e), { feil: true }); return null; }
  }
  return t.status === 'utkast' ? apne(t, {}) : visSendt(t);
}

function dialog() {
  const d = $('dialog-tilbud');
  d.dataset.tilbake = 'selv'; // tilbake-knappen (tilbake.js): tilbudet spør selv («Forkaste tilbudet?»)
  return d;
}

function lukkMed(d, verdi) {
  const svar = ferdigSvar; ferdigSvar = null;
  if (d.open) d.close();
  svar?.(verdi);
}

function apne(t, { kunde = null, lytt = false, utfylt = null }) {
  return new Promise((los) => {
    ferdigSvar = los;
    const d = dialog();
    d.addEventListener('close', () => { stoppLytting(); d.oncancel = null; if (ferdigSvar === los) { ferdigSvar = null; los(null); } }, { once: true });
    if (!d.open) d.showModal();
    skjema(d, t, { kunde, lytt, utfylt });
  });
}

// ---------------------------------------------------------------- tale

let lytter = null;
function stoppLytting() { try { lytter?.stop(); } catch { /* */ } lytter = null; }

// ---------------------------------------------------------------- skjema

function skjema(d, t, { kunde = null, lytt = false, utfylt = null }) {
  const v = prisliste();
  let valgt = kunde ?? (t ? { id: t.kunde_id, navn: t.kunde_navn, adresse: t.kunde_adresse, postnr: t.kunde_postnr, poststed: t.kunde_poststed, telefon: t.kunde_telefon, epost: t.kunde_epost } : null);
  // Fast id per forsøk: kom forrige «Forhåndsvis» fram selv om svaret ble borte, lages ikke kunden eller tilbudet en gang til (K4).
  // Fra bil-modus («Rett»): samme id-er som der, så et forsøk som kom fram før «Rett», ikke lager kunde/tilbud to ganger.
  const nyKundeId = utfylt?.kundeId ?? crypto.randomUUID();
  const nyTilbudId = utfylt?.tilbudId ?? crypto.randomUUID();
  const pakker = v.filter((x) => x.slag === 'pakke');
  const tillegg = v.filter((x) => x.slag === 'tillegg');
  // Linjer skjemaet ikke kan vise som pakke/tillegg (to pakker, utgått vare …) blir med uendret til brukeren fjerner dem (jobb 1312).
  const fordelt = fordelLinjer(t?.linjer ?? utfylt?.linjer ?? [], v);
  let pakkeId = fordelt.pakkeId;
  const antall = fordelt.antall;
  const ekstra = fordelt.ekstra;
  // Egen pris, rabatt og tilvalg per vare (jobb 1644): Map(vare_id → { pris_ore?, rabatt?, tilvalg? }).
  const juster = fordelt.juster;
  // Firmaets tilbudsmaler (jobb 1644). «enkelt» = det enkle arket uten mal.
  const maler = tilbudFirma().tilbudmaler ?? [];
  const feil = el('p', { klasse: 'feiltekst', role: 'alert', hidden: true });

  // ---- tale
  const tale = el('textarea', { id: 't-tale', rows: 2, maxlength: 1000, placeholder: 'Kunde, adresse, telefon, pakke …', 'aria-label': 'Snakk inn eller skriv' });
  const mik = el('button', { type: 'button', klasse: 'knapp gul mik', id: 't-mik' }, ikon('mikrofon'), el('span', { tekst: 'Snakk inn' }));
  const settMik = (pa) => { mik.classList.toggle('lytter', pa); mik.querySelector('span').textContent = pa ? 'Ferdig – trykk her' : 'Snakk inn'; };
  const sjekk = el('p', { klasse: 'sjekktale', id: 't-sjekk', role: 'status', hidden: true, tekst: 'Sjekk at dette stemmer' });
  const startLytting = () => {
    if (!SR) { tale.focus(); return; } // ingen talegjenkjenning: tastaturets mikrofon (diktering) i feltet
    if (lytter) { stoppLytting(); settMik(false); return; }
    const r = new SR();
    r.lang = 'nb-NO'; r.interimResults = true; r.continuous = true; r.maxAlternatives = 1;
    const for_ = tale.value.trim();
    const vakt = stillhetsvakt(r);
    r.onresult = (e) => {
      vakt.puls();
      let fast = ''; let midl = '';
      for (const res of e.results) (res.isFinal ? (fast += res[0].transcript) : (midl += res[0].transcript));
      tale.value = [for_, fast, midl].filter((s) => s.trim()).join(' ').replace(/\s+/g, ' ');
      if (fast) brukTale(tale.value);
    };
    r.onerror = (e) => { if (e.error !== 'no-speech' && e.error !== 'aborted') melding(e.error === 'not-allowed' ? 'Mikrofonen er ikke tillatt.' : 'Fikk ikke tak i talen.', { feil: true }); };
    r.onend = () => { vakt.slutt(); if (lytter === r) lytter = null; settMik(false); brukTale(tale.value); if (tale.value.trim()) sjekk.hidden = false; };
    try { r.start(); lytter = r; settMik(true); } catch (e) { console.error(e); tale.focus(); }
  };
  mik.addEventListener('click', () => { varmAdresser(); startLytting(); });
  tale.addEventListener('input', debounce(() => brukTale(tale.value), 500));

  // ---- kunde
  const kundeBoks = el('div', { klasse: 'kundevalg', id: 't-kunde' });
  const kf = {};
  const felt = (navn, lbl, attr = {}, etter = '') => {
    kf[navn] = el('input', { id: `tk-${navn}`, name: navn, autocomplete: 'off', ...attr });
    kf[navn].addEventListener('input', () => { delete kf[navn].dataset.auto; });
    return el('div', {}, el('label', { for: `tk-${navn}`, tekst: lbl }), kf[navn], etter);
  };
  const forslag = el('div', { klasse: 'forslag', hidden: true });
  // Kjent kunde ut fra navnet som ble sagt: forslag rett under navnet, aldri valgt av seg selv (M4, som iPhone-appen i jobb 1284).
  const kjent = el('div', { klasse: 'kjentkunde', id: 't-kjent', hidden: true });
  // Adresse som ikke finnes: «Mente du Kvednavegen 12, 3570 Ål?» fra Kartverket (modulen «tale», jobb 1485). Ett trykk fyller
  // feltene; ellers står det som ble sagt. Bare adresseteksten sendes.
  const adrForslag = el('div', { klasse: 'kjentkunde', id: 't-adresse-forslag', hidden: true });
  // Telefonen sjekkes (8 sifre, mobil for SMS), men stopper ingenting (M4).
  const tlfMerk = el('p', { klasse: 'feltmerk', id: 't-tlf-merk', role: 'status', hidden: true });
  // E-posten sjekkes før tilbudet lages (jobb 1658): «Send på e-post» til en feil adresse kommer aldri fram.
  const epostMerk = el('p', { klasse: 'feltmerk', id: 't-epost-merk', role: 'status', hidden: true });
  // Kontaktperson (jobb 1775): bare når talen hørte en («… AS kontaktperson Håkon Haugen»). Lagres i kundens notat, ikke som eget felt –
  // også når kunden er valgt (kjent telefonnummer i talen velger kunden av seg selv). Står under kunden, så den ses i begge tilfeller.
  const kontaktBoks = felt('kontakt', 'Kontaktperson (legges i kundens notat)', { maxlength: 120 });
  kontaktBoks.id = 't-kontakt'; kontaktBoks.hidden = true;
  const visKontakt = () => { kontaktBoks.hidden = !kf.kontakt.value.trim(); };
  const nyFelt = el('div', { klasse: 'nykunde' },
    el('div', { klasse: 'kundevalg' }, felt('navn', 'Kunde', { maxlength: 160, required: true, enterkeyhint: 'next' }), forslag),
    kjent,
    felt('adresse', 'Adresse', { maxlength: 200 }),
    el('div', { klasse: 'to-felt' }, felt('postnr', 'Postnr', { inputmode: 'numeric', maxlength: 4 }), felt('poststed', 'Poststed', { maxlength: 80 })),
    adrForslag,
    el('div', { klasse: 'to-felt' }, felt('telefon', 'Telefon', { type: 'tel', maxlength: 40 }, tlfMerk), felt('epost', 'E-post', { type: 'email', maxlength: 200, inputmode: 'email' }, epostMerk)));
  fyllPoststed(kf.postnr, kf.poststed, poststedFor);
  const sjekkTlf = () => { const m = sjekkTelefon(kf.telefon.value, { sms: true }); tlfMerk.textContent = m; tlfMerk.hidden = !m; };
  kf.telefon.addEventListener('input', sjekkTlf);
  const sjekkEpost = () => { const v = kf.epost.value.trim(); const m = v && !gyldigEpost(v) ? 'Sjekk e-postadressen (som navn@firma.no).' : ''; epostMerk.textContent = m; epostMerk.hidden = !m; return !m; };
  kf.epost.addEventListener('blur', sjekkEpost);
  kf.epost.addEventListener('input', () => { if (!epostMerk.hidden) sjekkEpost(); });
  let alleKunder = null; // hentes én gang (for nesten likt navn), bare når talen har gitt et navn
  let forslagNr = 0;
  const visKjent = async () => {
    const mitt = ++forslagNr;
    const navn = kf.navn.value.trim();
    if (valgt || !navn || !kf.navn.dataset.auto) { kjent.hidden = true; return; }
    let treff = []; // [{ kunde, grunner }]
    try {
      const medNavn = await hentKunder(navn, 20);
      const like = medNavn.filter((k) => k.navn.trim().toLowerCase() === navn.toLowerCase());
      if (like.length) treff = like.map((kunde) => ({ kunde }));
      else {
        alleKunder ??= await hentKunder('', 500);
        // Navnet hørt litt feil: kunder som ligner på navn (lyd og stavemåte), sammen med adresse og telefon når det er sagt
        treff = kunderSomLigner({ navn, adresse: kf.adresse.value.trim(), telefon: kf.telefon.value.trim() }, alleKunder);
      }
    } catch { /* uten nett: ingen forslag */ }
    if (mitt !== forslagNr || valgt || kf.navn.value.trim() !== navn) return;
    kjent.replaceChildren(...treff.slice(0, 3).map(({ kunde: k, grunner }) => el('button', { type: 'button', klasse: 'knapp lys', 'data-kunde': k.id, onclick: () => velgKunde(k) },
      el('span', {}, el('b', { tekst: grunner ? `Mente du ${k.navn}?` : `Bruk ${k.navn}` }), ' (kunde fra før)',
        el('small', { tekst: [grunner ? hintTekst(grunner) : '', fullAdresse(k)].filter(Boolean).join(' · ') })))));
    kjent.hidden = !treff.length;
  };
  let adrNr = 0;
  const visAdresse = async (tekst) => {
    const mitt = ++adrNr;
    adrForslag.hidden = true;
    const auto = ['adresse', 'postnr', 'poststed'].every((f) => !kf[f].value.trim() || kf[f].dataset.auto);
    const sagt = { adresse: kf.adresse.value.trim(), postnr: kf.postnr.value.trim(), poststed: kf.poststed.value.trim(), tekst };
    if (valgt || !sagt.adresse || !auto) return;
    const f = await adresseForslag(sagt);
    if (!f || mitt !== adrNr || valgt || kf.adresse.value.trim() !== sagt.adresse) return;
    adrForslag.replaceChildren(el('button', { type: 'button', klasse: 'knapp lys', id: 't-adresse-bruk', onclick: () => {
      for (const k of ['adresse', 'postnr', 'poststed']) { kf[k].value = f[k]; delete kf[k].dataset.auto; } // valgt av brukeren: tale overskriver ikke
      adrForslag.hidden = true; visKjent();
    } }, el('span', {}, el('b', { tekst: `Mente du ${f.tekst}?` }), el('small', { tekst: `Trykk for å bruke. Ellers står det du sa. Adresse fra ${f.kilde}` }))));
    adrForslag.hidden = false;
  };
  for (const k of ['adresse', 'postnr', 'poststed']) kf[k].addEventListener('input', () => { adrForslag.hidden = true; adrNr++; });
  kf.navn.addEventListener('input', () => { kjent.hidden = true; forslagNr++; });
  const visForslag = debounce(async () => {
    const q = kf.navn.value.trim();
    let rader = [];
    try { rader = q.length >= 2 ? await hentKunder(q, 6) : []; } catch { /* */ }
    forslag.replaceChildren(...rader.map((k) => el('button', { type: 'button', onclick: () => { velgKunde(k); } },
      el('b', { tekst: k.navn }), el('span', { klasse: 'muted liten', tekst: fullAdresse(k) }))));
    forslag.hidden = !rader.length;
  }, 250);
  kf.navn.addEventListener('input', visForslag);
  kf.navn.addEventListener('blur', () => setTimeout(() => { forslag.hidden = true; }, 200));
  const velgKunde = (k) => { valgt = k; forslag.hidden = true; kjent.hidden = true; adrForslag.hidden = true; adrNr++; tegnKunde(); };
  const tegnKunde = () => {
    if (valgt) {
      kundeBoks.replaceChildren(el('label', { tekst: 'Kunde' }), el('div', { klasse: 'valgt-kunde' },
        el('div', {}, el('b', { tekst: valgt.navn }), el('span', { klasse: 'muted liten', tekst: [fullAdresse(valgt), valgt.telefon].filter(Boolean).join(' · ') })),
        el('button', { type: 'button', klasse: 'knapp lys', tekst: 'Bytt', onclick: () => { valgt = null; tegnKunde(); kf.navn.focus(); } })));
    } else kundeBoks.replaceChildren(nyFelt);
  };
  tegnKunde();

  // ---- pakker og tillegg
  const pakkeBoks = el('div', { klasse: 'pakker', role: 'group', 'aria-label': 'Pakke' });
  const tilleggBoks = el('div', { klasse: 'tillegg' });
  const ekstraBoks = el('div', { klasse: 'tillegg ekstralinjer', id: 't-ekstra' });
  const sumTekst = el('b', { id: 't-sum' });
  const justerBoks = el('div', { klasse: 'juster', id: 't-juster' });
  let visJuster = [...juster.values()].some((j) => Object.keys(j).length);
  let justerFeil = null; // { id, tekst }: meldingen står under linja den gjelder (jobb 1655), ikke bare nederst i skjemaet
  const kroner = (o) => (Number.isInteger(o) ? String(o / 100).replace('.', ',') : '');
  const tegnJuster = () => {
    const valgte = [...(pakkeId ? [pakker.find((p) => p.id === pakkeId)] : []), ...tillegg.filter((x) => antall.get(x.id) > 0)].filter(Boolean);
    if (!valgte.length) { justerBoks.replaceChildren(); return; }
    const knapp = el('button', { type: 'button', klasse: 'lenke', id: 't-juster-knapp', 'aria-expanded': String(visJuster), tekst: visJuster ? 'Skjul pris, rabatt og tilvalg' : 'Endre pris, rabatt eller tilvalg',
      onclick: () => { visJuster = !visJuster; tegnJuster(); } });
    if (!visJuster) { justerBoks.replaceChildren(knapp); return; }
    justerBoks.replaceChildren(knapp, ...valgte.map((x) => {
      const j = juster.get(x.id) ?? {};
      const radFeil = justerFeil?.id === x.id ? el('p', { klasse: 'feiltekst', role: 'alert', 'data-juster-feil': x.navn, tekst: justerFeil.tekst }) : '';
      const sett = (k, verdi) => { const n = { ...(juster.get(x.id) ?? {}) }; if (verdi === undefined) delete n[k]; else n[k] = verdi; juster.set(x.id, n); if (radFeil) radFeil.hidden = true; oppdaterSum(); };
      const pris = el('input', { id: `tj-pris-${x.id}`, inputmode: 'decimal', autocomplete: 'off', verdi: j.pris_feil ? (j.pris_tekst ?? '') : kroner(j.pris_ore), placeholder: kroner(x.pris_ore), 'aria-label': `Pris inkl. mva for ${x.navn}`, 'data-juster-pris': x.navn });
      pris.addEventListener('input', () => {
        const { ore, feil: pf } = lesPris(pris.value);
        pris.setCustomValidity(pf ? `Sjekk prisen: ${pf}` : '');
        sett('pris_feil', pf);
        sett('pris_tekst', pf ? pris.value : undefined); // det som ble skrevet, står igjen når skjemaet tegnes på nytt
        sett('pris_ore', pf ? NaN : ore);
      });
      if (j.pris_feil) pris.setCustomValidity(`Sjekk prisen: ${j.pris_feil}`);
      const rabatt = el('input', { id: `tj-rabatt-${x.id}`, inputmode: 'numeric', autocomplete: 'off', verdi: j.rabatt ? String(j.rabatt) : '', placeholder: '0', 'aria-label': `Rabatt i prosent for ${x.navn}`, 'data-juster-rabatt': x.navn });
      rabatt.addEventListener('input', () => {
        const r = rabatt.value.trim() === '' ? 0 : Number(rabatt.value.replace('%', '').trim());
        const ok = Number.isInteger(r) && r >= 0 && r <= 100;
        rabatt.setCustomValidity(ok ? '' : 'Rabatt 0–100 %');
        sett('rabatt', ok ? (r || undefined) : NaN);
      });
      const tilvalg = el('input', { type: 'checkbox', id: `tj-tilvalg-${x.id}`, 'data-juster-tilvalg': x.navn });
      tilvalg.checked = j.tilvalg === true;
      tilvalg.addEventListener('change', () => sett('tilvalg', tilvalg.checked || undefined));
      return el('div', { klasse: 'justerrad', 'data-juster': x.navn },
        el('b', { tekst: x.navn }),
        el('div', { klasse: 'to-felt' },
          el('div', {}, el('label', { for: `tj-pris-${x.id}`, tekst: 'Pris inkl. mva (kr)' }), pris),
          el('div', {}, el('label', { for: `tj-rabatt-${x.id}`, tekst: 'Rabatt %' }), rabatt)),
        radFeil,
        el('label', { klasse: 'avkryss', for: `tj-tilvalg-${x.id}` }, tilvalg, ' Tilvalg – kunden velger selv, ikke med i summen'));
    }));
  };
  const oppdaterSum = () => {
    const sum = sumTilbud(prisa().map((l) => ({ ...l, pris_ore: Number.isFinite(l.pris_ore) ? l.pris_ore : 0, rabatt: Number.isInteger(l.rabatt) ? l.rabatt : 0 })));
    sumTekst.textContent = kr(sum);
    const fh = d.querySelector('#t-forhandsvis');
    if (fh) fh.textContent = sum ? `Forhåndsvis · ${kr(sum)}` : 'Forhåndsvis';
    // Uten pakke eller tillegg er det ikke noe å forhåndsvise (jobb 1692).
    const tomt = !linjer().length;
    if (fh) { fh.disabled = tomt; fh.title = tomt ? 'Velg en pakke først' : ''; }
    const hint = d.querySelector('#t-velg-pakke');
    if (hint) hint.hidden = !tomt || !v.length;
  };
  /** Egen pris / rabatt / tilvalg for en vare, slik serveren vil ha dem. */
  const justert = (id) => {
    const j = juster.get(id) ?? {};
    const ut = {};
    // Ugyldig verdi (NaN) blir med, så lagringen stopper med en melding i stedet for å sende tilbudet uten rabatten/prisen.
    if (j.pris_ore !== undefined) { ut.pris_ore = j.pris_ore; ut.egen_pris = true; }
    if (j.rabatt !== undefined && j.rabatt !== 0) ut.rabatt = j.rabatt;
    if (j.tilvalg === true) ut.tilvalg = true;
    return ut;
  };
  const linjer = () => [...(pakkeId ? [{ vare_id: pakkeId, antall: 1, ...justert(pakkeId) }] : []), ...ekstra.map(linjeForm), ...tillegg.filter((x) => antall.get(x.id) > 0).map((x) => ({ vare_id: x.id, antall: antall.get(x.id), ...justert(x.id) }))];
  /** Linjene med pris (egen pris, ellers prislisten, ellers prisen i tilbudet) – til summen i skjemaet. */
  const prisa = () => linjer().map((l) => ({ ...l, pris_ore: l.egen_pris ? l.pris_ore : (v.find((x) => x.id === l.vare_id)?.pris_ore ?? ekstra.find((e) => e.vare_id === l.vare_id)?.pris_ore ?? 0) }));
  const tegnVarer = () => {
    pakkeBoks.replaceChildren(...pakker.map((p) => el('button', {
      type: 'button', 'aria-pressed': String(p.id === pakkeId), 'data-vare': p.navn,
      onclick: () => { pakkeId = p.id === pakkeId ? null : p.id; foreslaMal(); tegnVarer(); },
    }, el('b', { tekst: p.navn }), el('span', { tekst: kr(p.pris_ore) }))));
    tilleggBoks.replaceChildren(...tillegg.map((x) => {
      const n = antall.get(x.id) ?? 0;
      const sett = (ny) => { antall.set(x.id, Math.max(0, Math.min(ny, 999))); tegnVarer(); };
      return el('div', { klasse: `tilleggrad${n ? ' valgt' : ''}`, 'data-vare': x.navn },
        el('div', { klasse: 'hvem' }, el('b', { tekst: x.navn }), el('span', { klasse: 'muted', tekst: kr(x.pris_ore) })),
        el('div', { klasse: 'teller' },
          el('button', { type: 'button', 'aria-label': `Færre ${x.navn}`, disabled: !n, onclick: () => sett(n - 1) }, ikon('minus')),
          el('span', { tekst: String(n) }),
          el('button', { type: 'button', 'aria-label': `Flere ${x.navn}`, onclick: () => sett(n + 1) }, ikon('pluss'))));
    }));
    ekstraBoks.replaceChildren(...(ekstra.length ? [
      el('label', { tekst: 'Andre linjer i tilbudet' }),
      el('p', { klasse: 'muted liten', tekst: 'Disse blir med som de er. Fjern dem du ikke vil ha.' }),
      ...ekstra.map((l) => {
        const x = v.find((y) => y.id === l.vare_id);
        const navn = x?.navn ?? l.navn ?? 'Ukjent vare';
        return el('div', { klasse: 'tilleggrad valgt', 'data-ekstra': navn },
          el('div', { klasse: 'hvem' }, el('b', { tekst: `${l.antall} × ${navn}` }),
            el('span', { klasse: 'muted', tekst: x ? kr(x.pris_ore) : `${kr(l.pris_ore ?? 0)} · ikke i prislisten lenger` })),
          el('button', { type: 'button', klasse: 'knapp lys liten', 'aria-label': `Fjern ${navn}`, tekst: 'Fjern', onclick: () => { ekstra.splice(ekstra.indexOf(l), 1); tegnVarer(); } }));
      })] : []));
    ekstraBoks.hidden = !ekstra.length;
    tegnJuster();
    oppdaterSum();
  };
  tegnVarer();

  // ---- tale → felt (fyller bare tomme felt, eller felt tale har fylt før)
  function brukTale(tekst) {
    const r = tolkTale(tekst, v);
    if (!valgt) {
      for (const [k, verdi] of Object.entries(r.kunde)) {
        if (kf[k] && (!kf[k].value.trim() || kf[k].dataset.auto)) { kf[k].value = verdi; kf[k].dataset.auto = '1'; }
      }
      visKontakt();
      sjekkTlf();
      visKjent();
      visAdresse(tekst);
      // Kjent telefonnummer: bruk kunden som finnes.
      if (r.kunde.telefon) {
        const sifre = r.kunde.telefon.replace(/\D/g, '');
        hentKunder(sifre, 3).then((rader) => {
          const treff = rader.filter((k) => k.telefon.replace(/\D/g, '').endsWith(sifre));
          if (treff.length === 1 && !valgt) { velgKunde(treff[0]); melding(`Kjent kunde: ${treff[0].navn}`); }
        }).catch(() => {});
      }
    }
    const p = r.linjer.find((l) => v.find((x) => x.id === l.vare_id)?.slag === 'pakke');
    if (p) { pakkeId = p.vare_id; foreslaMal(); }
    for (const l of r.linjer) if (v.find((x) => x.id === l.vare_id)?.slag === 'tillegg') antall.set(l.vare_id, l.antall);
    tegnVarer();
  }

  // ---- mal (jobb 1644): foreslås ut fra pakken til selgeren velger selv
  let malValgt = false;
  const malVelger = el('select', { id: 't-mal', 'aria-label': 'Oppsett' },
    ...maler.map((m) => el('option', { value: m.id, tekst: m.navn })), el('option', { value: 'enkelt', tekst: 'Enkelt tilbud (uten mal)' }));
  malVelger.value = t ? (t.innhold?.mal && maler.some((m) => m.id === t.innhold.mal) ? t.innhold.mal : (t.innhold ? 'beholde' : 'enkelt')) : 'enkelt';
  if (t?.innhold && !maler.some((m) => m.id === t.innhold.mal)) {
    malVelger.prepend(el('option', { value: 'beholde', tekst: t.innhold.navn || 'Malen tilbudet ble laget med' }));
    malVelger.value = 'beholde';
  }
  malVelger.addEventListener('change', () => { malValgt = true; });
  function foreslaMal() {
    if (malValgt || !maler.length || t?.innhold) return;
    const p = pakker.find((x) => x.id === pakkeId);
    malVelger.value = (p && malForPakke(maler, p.navn)?.id) || 'enkelt';
  }
  if (!t) foreslaMal();

  const gyldig = el('input', { id: 't-gyldig', type: 'date', verdi: t?.gyldig_til ?? plussDager(isoIdag(), tilbudDager(tilbudFirma())), min: isoIdag(), max: plussDager(isoIdag(), 365) }); // høyst ett år fram, som serveren (B4)
  const merknad = el('textarea', { id: 't-merknad', rows: 2, maxlength: 2000, verdi: t ? (t.notat ?? '') : tilbudTekstForslag(tilbudFirma()) }); // nytt tilbud: firmaets forslag til merknad

  // ---- lagre (utkast) og gå til forhåndsvisning
  const beholdPris = new Set(); // «Behold gammel pris» er svart for disse (vare:ny pris)
  let utkastSvart = false; // «Utkast fra før» er spurt om i dette skjemaet (jobb 1775)
  const lagre = async () => {
    feil.hidden = true;
    if (!valgt) {
      const k = Object.fromEntries(Object.entries(kf).map(([n, i]) => [n, i.value.trim()]));
      // Et halvskrevet navn skal ikke bli en ny kunde: velg en kunde fra lista, eller skriv navn og adresse eller telefon.
      if (!k.navn || !(k.adresse || k.telefon)) throw new Error('Velg en kunde fra lista, eller skriv kundens navn og adresse eller telefon.');
      if (k.postnr && !/^\d{4}$/.test(k.postnr)) throw new Error('Postnummer er fire siffer.');
      if (!sjekkEpost()) {
        kf.epost.scrollIntoView({ block: 'center' }); kf.epost.focus({ preventScroll: true });
        throw Object.assign(new Error(epostMerk.textContent), { vedFeltet: true });
      }
      // Samme navn og telefon som en kunde som finnes (f.eks. lagret av en tidligere «Forhåndsvis», jobb 1775): bruk den, og fyll
      // bare inn det som mangler på den. Ellers ny kunde.
      const ny = kundeMedKontakt(k);
      const fins = sammeKunde(ny, await hentKunder(ny.navn, 20).catch(() => []));
      if (fins && fins.id !== nyKundeId) {
        const tomme = Object.fromEntries(Object.entries(ny).filter(([f, verdi]) => verdi && !String(fins[f] ?? '').trim()));
        valgt = Object.keys(tomme).length ? (await lagreKunde(fins, { ...fins, ...tomme })).rad : fins;
        melding(`${valgt.navn} finnes fra før. Tilbudet lages på den kunden.`, { ms: 6000 });
      } else valgt = (await lagreKunde(null, ny, { id: nyKundeId })).rad;
      tegnKunde();
    }
    // Kontaktpersonen fra talen på en kunde som finnes (valgt, eller funnet over): øverst i notatet, det gamle står (jobb 1775).
    const kontakt = !t && kontaktNotat(kf.kontakt.value);
    if (kontakt && !String(valgt.notat ?? '').includes(kontakt)) {
      const fersk = await hentKunde(valgt.id);
      if (fersk && !String(fersk.notat ?? '').includes(kontakt)) valgt = (await lagreKunde(fersk, { notat: fersk.notat?.trim() ? `${kontakt}\n${fersk.notat}` : kontakt })).rad;
    }
    // Det ligger et utkast til kunden fra før (jobb 1775): si det, og la brukeren åpne det i stedet for å lage et nytt.
    if (!t && !utkastSvart) {
      const [u] = utkastFraFor(valgt.id, await hentTilbudListe().catch(() => []), nyTilbudId);
      if (u) {
        utkastSvart = true;
        const svar = await bekreft('Utkast fra før', `Det ligger et utkast til ${valgt.navn} fra før: tilbud ${u.nummer ?? ''}${u.opprettet ? `, laget ${datoNorsk(u.opprettet)}` : ''}. Vil du lage et nytt tilbud likevel?`, 'Lag nytt likevel', 'Åpne utkastet', { lukket: null });
        if (svar === null) { utkastSvart = false; throw Object.assign(new Error(''), { avbrutt: true }); } // Esc: bli i skjemaet, ingenting forkastes
        if (!svar) throw Object.assign(new Error('Åpner utkastet.'), { apneUtkast: u });
      }
    }
    const l = linjer();
    if (!l.length) throw new Error('Velg en pakke eller et tillegg.');
    const feilJ = l.find((x) => (x.egen_pris && !Number.isInteger(x.pris_ore)) || (x.rabatt !== undefined && !Number.isInteger(x.rabatt)));
    if (feilJ) {
      const navnJ = v.find((x) => x.id === feilJ.vare_id)?.navn ?? 'linja';
      const prisFeil = juster.get(feilJ.vare_id)?.pris_feil;
      const erPris = feilJ.egen_pris && !Number.isInteger(feilJ.pris_ore);
      const tekst = erPris ? `Sjekk prisen på ${navnJ}: ${prisFeil ?? 'skriv prisen i kroner, bare tall'}.` : `Sjekk rabatten på ${navnJ}: skriv en hel prosent fra 0 til 100.`;
      visJuster = true; justerFeil = { id: feilJ.vare_id, tekst }; tegnJuster(); justerFeil = null;
      // Selgeren skal se meldingen der feilen er: feltet midt på skjermen, med meldingen under (nederst i skjemaet skjules den av knappene).
      const felt = justerBoks.querySelector(`#${erPris ? 'tj-pris' : 'tj-rabatt'}-${CSS.escape(String(feilJ.vare_id))}`);
      felt?.scrollIntoView({ block: 'center' }); felt?.focus({ preventScroll: true });
      throw Object.assign(new Error(tekst), { vedFeltet: true });
    }
    const alle = { kunde_id: valgt.id, linjer: l, notat: merknad.value.trim(), gyldig_til: gyldig.value || plussDager(isoIdag(), tilbudDager(tilbudFirma())) };
    // Malen: nytt innhold når tilbudet får en mal (eller en annen), null når det blir et enkelt tilbud. Ellers står innholdet.
    const mal = maler.find((m) => m.id === malVelger.value);
    if (mal && t?.innhold?.mal !== mal.id) alle.innhold = nyttInnhold(mal);
    else if (malVelger.value === 'enkelt' && t?.innhold) alle.innhold = null;
    if (!t) return lagreTilbud(null, alle, 0, { id: nyTilbudId });
    if ('innhold' in alle && t.innhold && !await bekreft(alle.innhold ? 'Bytte mal?' : 'Fjerne malen?', 'Tekstene du har endret i tilbudet, blir borte.', alle.innhold ? 'Bytt' : 'Fjern', 'Avbryt', { fare: true })) {
      malVelger.value = t.innhold.mal && maler.some((m) => m.id === t.innhold.mal) ? t.innhold.mal : 'beholde';
      throw new Error('Malen er ikke byttet.');
    }
    // Bare det som er endret.
    const endret = {};
    if (alle.kunde_id !== t.kunde_id) endret.kunde_id = alle.kunde_id;
    if (!sammeLinjer(alle.linjer, t.linjer)) {
      // Linjene sendes på nytt (prises fra prislisten): en vare som er tatt ut av prislisten kan ikke være med.
      const borte = ekstra.find((l) => !v.some((x) => x.id === l.vare_id));
      if (borte) throw new Error(`«${borte.navn ?? 'En vare'}» står ikke i prislisten lenger. Fjern linjen under «Andre linjer i tilbudet» først.`);
      endret.linjer = alle.linjer;
    }
    if (alle.notat !== t.notat) endret.notat = alle.notat;
    if (alle.gyldig_til !== t.gyldig_til) endret.gyldig_til = alle.gyldig_til;
    if ('innhold' in alle) endret.innhold = alle.innhold;
    // Prisen endret i prislisten siden utkastet ble laget (jobb 1404): si det, og spør om tilbudet skal få ny pris.
    const naa = await hentPrisliste().catch(() => v);
    const prisNy = prisEndringer(t.linjer, naa).filter((p) => !beholdPris.has(`${p.vare_id}:${p.til}`));
    if (prisNy.length) {
      const tekst = prisNy.map((p) => `Prisen på ${p.navn} er endret fra ${kr(p.fra)} til ${kr(p.til)}.`).join(' ');
      if (endret.linjer) melding(`${tekst} Tilbudet får ny pris.`, { ms: 10000 }); // linjene sendes uansett: serveren priser dem på nytt
      else if (await bekreft('Prisen er endret', `${tekst} Vil du oppdatere tilbudet med ny pris?`, 'Bruk ny pris', 'Behold gammel pris')) endret.linjer = alle.linjer;
      else for (const p of prisNy) beholdPris.add(`${p.vare_id}:${p.til}`); // ikke spør igjen om samme pris i dette skjemaet
    }
    return Object.keys(endret).length ? lagreTilbud(t, endret) : t;
  };

  // Tom prisliste: lederen kommer til prislista med ett trykk (lukker dette skjemaet først); andre får vite hvem som legger den inn.
  const tomPrisliste = () => (erLeder()
    ? el('button', { type: 'button', klasse: 'varsel lenke', id: 't-prisliste-tom', tekst: 'Prislisten er tom. Legg inn pakker i prislista.',
      onclick: async () => { await avbryt(); if (!d.open) document.querySelector('#prisliste')?.click(); } })
    : el('p', { klasse: 'varsel', tekst: 'Prislisten er tom. Be en leder legge inn pakker i prislista.' }));

  const skjemaEl = el('form', {
    novalidate: true,
    onsubmit: async (ev) => {
      ev.preventDefault();
      stoppLytting(); settMik(false);
      const knapp = ev.submitter ?? skjemaEl.querySelector('[type=submit]');
      knapp.disabled = true;
      try {
        const lagret = await lagre();
        forhandsvis(d, lagret);
      } catch (e) {
        if (e?.apneUtkast) { lukkMed(d, null); apneTilbud(e.apneUtkast); return; }
        if (e?.avbrutt) return; feil.textContent = feiltekst(e); feil.hidden = false; if (!e?.vedFeltet) feil.scrollIntoView({ block: 'nearest' }); } finally { knapp.disabled = false; oppdaterSum(); }
    },
  },
  el('div', { klasse: 'innhold' },
    el('h2', { tekst: t ? `Tilbud ${t.nummer}` : 'Nytt tilbud' }),
    SERVER.test ? el('span', { klasse: 'testmerke', tekst: 'Test' }) : '',
    el('div', { klasse: 'talefelt' }, mik, tale),
    sjekk,
    kundeBoks,
    kontaktBoks,
    pakker.length ? el('label', { tekst: 'Pakke' }) : '', pakkeBoks,
    tillegg.length ? el('label', { tekst: 'Tillegg' }) : '', tilleggBoks,
    ekstraBoks,
    justerBoks,
    !v.length ? tomPrisliste() : '',
    el('p', { klasse: 'muted liten', id: 't-velg-pakke', hidden: true, tekst: 'Velg en pakke for å forhåndsvise tilbudet.' }),
    maler.length ? el('div', {}, el('label', { for: 't-mal', tekst: 'Oppsett' }), malVelger) : '',
    el('div', { klasse: 'to-felt' },
      el('div', {}, el('label', { for: 't-gyldig', tekst: 'Gyldig til' }), gyldig),
      el('div', { klasse: 'sumboks' }, el('label', { tekst: 'Sum inkl. mva' }), sumTekst)),
    el('label', { for: 't-merknad', tekst: 'Merknad til kunden' }), merknad,
    feil,
    t ? el('button', {
      type: 'button', klasse: 'lenke fare-lenke', tekst: 'Forkast utkastet',
      onclick: async () => {
        if (!await bekreft('Forkaste utkastet?', '', 'Forkast', 'Avbryt', { fare: true })) return;
        try { await forkastTilbud(t); melding('Utkastet er forkastet.'); lukkMed(d, { forkastet: t }); } catch (e) { feil.textContent = feiltekst(e); feil.hidden = false; }
      },
    }) : ''),
  el('div', { klasse: 'knapper' },
    el('button', { type: 'button', klasse: 'knapp lys', id: 't-avbryt', tekst: 'Avbryt', onclick: () => avbryt() }),
    el('button', { type: 'submit', klasse: 'knapp gul lagre', id: 't-forhandsvis', tekst: 'Forhåndsvis' })));
  d.replaceChildren(skjemaEl);
  // Utfylt fra bil-modus: kunden og det som ble sagt står i feltene, så ett feil ord kan rettes med tastaturet.
  if (utfylt) {
    tale.value = utfylt.tale ?? '';
    if (!valgt) {
      for (const [k, verdi] of Object.entries(utfylt.tolket ?? {})) if (kf[k] && verdi) { kf[k].value = verdi; kf[k].dataset.auto = '1'; }
      visKontakt();
      sjekkTlf();
      visKjent();
      visAdresse(utfylt.tale ?? '');
    }
    sjekk.hidden = !tale.value.trim();
  }
  tegnVarer();
  // «Avbryt» (og Esc) spør når noe er fylt ut eller snakket inn (M4). Ellers lukkes det som før.
  const tilstand = () => JSON.stringify([tale.value.trim(), valgt?.id ?? null, Object.values(kf).map((i) => i.value.trim()), linjer(), merknad.value.trim(), gyldig.value, malVelger.value]);
  const start = tilstand();
  const endret = () => !!utfylt || tilstand() !== start;
  skjemaEl.vaktUlagret = endret; // felles vakt: også det som er snakket inn (jobb 1405)
  let spor = false;
  async function avbryt() {
    if (spor) return;
    if (endret()) {
      spor = true;
      const ja = await bekreft(t ? 'Forkaste endringene?' : 'Forkaste tilbudet?',
        t ? 'Utkastet blir som det var sist du trykket Forhåndsvis.' : 'Det du har fylt ut eller snakket inn, blir ikke lagret.', 'Forkast', 'Fortsett', { fare: true });
      spor = false;
      if (!ja) return;
    }
    stoppLytting();
    lukkMed(d, null);
  }
  d.oncancel = (e) => { e.preventDefault(); avbryt(); };
  d.scrollTop = 0;
  if (lytt) startLytting();
  else if (!valgt && !t) setTimeout(() => { if (!lytter) kf.navn.focus(); }, 30);
}

// ---------------------------------------------------------------- forhåndsvisning og send

function forhandsvis(d, t) {
  if (t.innhold) { forhandsvisMal(d, t); return; }
  d.oncancel = null; // Esc lukker som før (utkastet er lagret)
  // Vilkårene kan være endret siden prislisten ble lastet: hent på nytt, så forhåndsvisningen viser det «Send» kopierer.
  hentVilkar().then((v) => { if (v !== vilkarNa) { vilkarNa = v ?? ''; if (d.open && d.querySelector('[data-ark]')) forhandsvis(d, t); } }).catch(() => {});
  const data = arkData({ ...t, vilkar: vilkarNa }, { firmaNavn: S.firma.firma_navn, kontakt: firmaKontakt() });
  const feil = el('p', { klasse: 'feiltekst', role: 'alert', hidden: true });
  d.replaceChildren(
    el('div', { klasse: 'innhold' },
      el('h2', { tekst: 'Forhåndsvisning' }),
      visTilbud(data),
      feil),
    el('div', { klasse: 'knapper' },
      el('button', { type: 'button', klasse: 'knapp lys venstre', tekst: '‹ Endre', onclick: () => skjema(d, t, {}) }),
      pdfKnapp(data),
      el('button', {
        type: 'button', klasse: 'knapp gul lagre', id: 't-send', tekst: 'Lag lenke og send',
        onclick: async (ev) => {
          const knapp = ev.currentTarget; knapp.disabled = true; feil.hidden = true;
          try {
            if (!await nullprisOk(t)) return;
            const sendt = await sendTilbud(t);
            visSendt(sendt, d);
          } catch (e) { sendFeil(feil, e); } finally { knapp.disabled = false; }
        },
      })));
  d.scrollTop = 0;
}

/**
 * Sendingen feilet (uten nett o.l.): meldingen står under dokumentet, men det er langt (tilbud med mal), så på telefonen ville
 * selgeren aldri sett den. Den vises derfor også øverst på skjermen (jobb 1658).
 */
function sendFeil(feil, e) {
  const tekst = feiltekst(e);
  feil.textContent = tekst; feil.hidden = false;
  melding(tekst, { feil: true, ms: 10000 });
}

/** Prisen er 0 kr (jobb 1655): spør før sending, men stopp ikke – det kan være riktig (gratis kontroll o.l.). true = send. */
const nullprisOk = async (t) => (t?.sum_ore ?? 0) > 0
  || bekreft('Prisen er 0 kr', 'Tilbudet står til 0 kr. Kunden får et tilbud uten pris. Vil du sende det likevel?', 'Send likevel', 'Avbryt', { fare: true });

/** Navnet på den som laget tilbudet («Vår ref.person» i malen). */
const selgerNavn = (t) => visningsnavn(medlem(t.laget_av));

/**
 * Lagring av innholdet (jobb 1644): hver endring legges i kø og sendes etter hverandre med versjon (siste endring vinner aldri
 * over en annens uten fletting, se lagreTilbud). Uten nett venter den og sender selv når nettet er tilbake (utboks); mens noe
 * venter, advarer appen før siden lukkes. Ingenting lagres på enheten.
 */
function innholdLagring(t) {
  const st = { lagret: t, inn: t.innhold };
  // o.vis = statuslinja på skjermen som vises nå (forhåndsvisningen eller skjemaet for en del); settes av den som viser.
  let o = null;
  const vis = (...a) => o?.vis?.(...a);
  let neste = null; let kjorer = null; let feil = null;
  const avmeld = meldPa('tilbudsinnhold', () => (neste || kjorer ? 1 : 0), () => 'tekst i tilbudet som ikke er lagret');
  async function kjor() {
    while (neste) {
      const inn = neste; neste = null;
      vis('Lagrer …');
      try {
        st.lagret = await lagreMedNett(() => lagreTilbud(st.lagret, { innhold: inn }), { vedVent: () => vis(VENT_TEKST, true) });
        // Neste endring kom mens denne var på vei: bygg den på det lagrede, så en kollegas endring som ble flettet inn, står (jobb 1645).
        if (neste) neste = paLagret(neste, inn, st.lagret.innhold);
        st.inn = neste ?? st.lagret.innhold;
        feil = null;
        vis(neste ? 'Lagrer …' : 'Lagret');
      } catch (e) {
        neste ??= inn; feil = e; // også ved avbrutt (utlogget/annet firma): ikke si «lagret» om det som ikke er det
        if (e?.avbrutt) return;
        vis(`Ikke lagret: ${feiltekst(e)}`, true);
        return;
      }
    }
  }
  o = {
    vis: () => {},
    get t() { return { ...st.lagret, innhold: st.inn }; },
    get lagret() { return st.lagret; },
    sett(inn) { st.inn = inn; neste = inn; if (!kjorer) kjorer = kjor().finally(() => { kjorer = null; if (neste && !feil) this.sett(neste); }); },
    /** Venter til alt er lagret. Kaster hvis siste lagring feilet (da er det ikke trygt å sende). */
    async ferdig() { if (neste && !kjorer) this.sett(neste); while (kjorer) await kjorer; if (feil || neste) throw feil ?? new Error('Tilbudet er ikke lagret ennå.'); return st.lagret; },
    avmeld,
  };
  return o;
}

/** Forhåndsvisning av et tilbud med mal: dokumentet som kunden får, med «Endre» og «Skjul/Vis» på hver del. */
function forhandsvisMal(d, t, { lagring = null, rull = null } = {}) {
  d.oncancel = null;
  const status = el('p', { klasse: 'lagrestatus muted liten', id: 't-lagrestatus', role: 'status' });
  const vis = (tekst, varsel = false) => { status.textContent = tekst; status.classList.toggle('varsel', varsel); };
  const lg = lagring ?? innholdLagring(t);
  lg.vis = vis;
  d.addEventListener('close', () => lg.avmeld(), { once: true });
  hentVilkar().then((v) => { if (v !== vilkarNa) { vilkarNa = v ?? ''; if (d.open && d.querySelector('[data-tilbuddok]') && !d.querySelector('#t-blokkskjema')) tegn(); } }).catch(() => {});
  const feil = el('p', { klasse: 'feiltekst', role: 'alert', hidden: true });
  const visning = el('div', { id: 't-dok' });
  // Faste deler lagt sammen (jobb 1783); valget følger lagringen, så det står likt når man kommer tilbake fra «Endre».
  lg.lukket ??= new Set(fasteDeler(lg.t.innhold));
  const lukk = (id) => { if (lg.lukket.has(id)) lg.lukket.delete(id); else lg.lukket.add(id); tegn(id === 'vilkar' ? null : id); oppdaterAlle(); };
  const alleKnapp = el('button', { type: 'button', klasse: 'lenke', id: 't-apne-alle', onclick: () => {
    if (lg.lukket.size) lg.lukket.clear(); else for (const id of fasteDeler(lg.t.innhold)) lg.lukket.add(id);
    tegn(); oppdaterAlle();
  } });
  const oppdaterAlle = () => { alleKnapp.textContent = lg.lukket.size ? 'Vis hele tilbudet' : 'Legg sammen faste tekster'; };
  oppdaterAlle();
  const veksle = (b) => {
    const naa = lg.t.innhold.blokker.find((x) => x.id === b.id) ?? b;
    lg.sett(medBlokk(lg.t.innhold, b.id, { ...naa, av: !naa.av }));
    tegn(b.id);
  };
  function tegn(rullTil = null) {
    const naa = lg.t;
    const data = arkData({ ...naa, vilkar: vilkarNa }, { firmaNavn: S.firma.firma_navn, kontakt: firmaKontakt(), selger: selgerNavn(naa) });
    // En del som endres, står åpen etterpå, så endringen ses (jobb 1783).
    visning.replaceChildren(visTilbud(data, { rediger: { endre: (b) => { lg.lukket.delete(b.id); blokkSkjema(d, lg, b); }, veksle, lukket: lg.lukket, lukk } }));
    if (rullTil) visning.querySelector(`[data-blokk="${CSS.escape(rullTil)}"]`)?.scrollIntoView({ block: 'start' });
  }
  d.replaceChildren(
    el('div', { klasse: 'innhold' },
      el('h2', { tekst: 'Forhåndsvisning' }),
      el('p', { klasse: 'muted', tekst: 'Slik ser kunden tilbudet. Trykk «Endre» for å skrive om en del, «Skjul» for å ta den bort fra dette tilbudet. Faste tekster er lagt sammen her; kunden ser dem.' }),
      el('p', { klasse: 'liten' }, alleKnapp),
      status,
      visning,
      feil),
    el('div', { klasse: 'knapper' },
      el('button', { type: 'button', klasse: 'knapp lys venstre', id: 't-tilbake-skjema', tekst: '‹ Kunde og priser', onclick: async () => {
        try { const rad = await lg.ferdig(); lg.avmeld(); skjema(d, rad, {}); } catch (e) { feil.textContent = feiltekst(e); feil.hidden = false; }
      } }),
      el('button', { type: 'button', klasse: 'knapp lys', 'data-pdf': '', tekst: 'PDF', onclick: async () => {
        try {
          const rad = await lg.ferdig();
          const data = arkData({ ...rad, vilkar: vilkarNa }, { firmaNavn: S.firma.firma_navn, kontakt: firmaKontakt(), selger: selgerNavn(rad) });
          const url = URL.createObjectURL(new Blob([await lagPdf(data)], { type: 'application/pdf' }));
          const a = el('a', { href: url, download: `tilbud-${rad.nummer ?? 'utkast'}.pdf`, target: '_blank', rel: 'noopener' });
          document.body.append(a); a.click(); a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 60_000);
        } catch (e) { feil.textContent = feiltekst(e); feil.hidden = false; }
      } }),
      el('button', {
        type: 'button', klasse: 'knapp gul lagre hel', id: 't-send', tekst: 'Lag lenke og send',
        onclick: async (ev) => {
          const knapp = ev.currentTarget; knapp.disabled = true; feil.hidden = true;
          try {
            const rad = await lg.ferdig(); // ingenting sendes før alt er lagret
            if (!await nullprisOk(rad)) return;
            const sendt = await sendTilbud(rad);
            lg.avmeld();
            visSendt(sendt, d);
          } catch (e) { sendFeil(feil, e); } finally { knapp.disabled = false; }
        },
      })));
  tegn(rull);
  if (!rull) d.scrollTop = 0;
}

/** Skjemaet for én del av tilbudet. Lagres fortløpende (litt etter at du slutter å skrive), så ingenting går tapt. */
function blokkSkjema(d, lg, b) {
  const start = structuredClone(b);
  const arbeid = structuredClone(b);
  const valg = bildevalg(tilbudFirma().tilbudmaler ?? [], lg.t.innhold);
  const naa = lg.t;
  const verdier = plassVerdier(arkData(naa, { selger: selgerNavn(naa) }));
  const status = el('p', { klasse: 'lagrestatus muted liten', id: 't-lagrestatus', role: 'status' });
  lg.vis = (tekst, varsel = false) => { status.textContent = tekst; status.classList.toggle('varsel', varsel); };
  const advarsel = el('p', { klasse: 'feltmerk', id: 't-plassmerk', role: 'status', hidden: true });
  let tid = null;
  const lagreNa = () => { clearTimeout(tid); tid = null; lg.sett(medBlokk(lg.t.innhold, b.id, structuredClone(arbeid))); };
  const endret = () => {
    clearTimeout(tid); tid = setTimeout(lagreNa, 1200);
    const ukjente = [...new Set(ukjentePlasser(JSON.stringify(arbeid), verdier, naa.linjer ?? []))];
    advarsel.textContent = ukjente.length ? `Fylles ikke ut: ${ukjente.join(', ')} (finnes ikke i tilbudet).` : '';
    advarsel.hidden = !ukjente.length;
  };
  const felt = [];
  let nr = 0;
  const lagFelt = (obj, [nokkel, navn, slag], forelder = '') => {
    if (Array.isArray(slag)) {
      if (!Array.isArray(obj[nokkel])) return;
      obj[nokkel].forEach((x, i) => {
        if (!x || typeof x !== 'object') return;
        felt.push(el('h3', { klasse: 'liten muted blokkgruppe', tekst: `${navn} ${i + 1}` }));
        for (const f of slag) if (f[0] in x || ['tittel', 'tekst'].includes(f[0])) lagFelt(x, f, `${forelder}${nokkel}-${i}-`);
      });
      return;
    }
    if (!(nokkel in obj) && !['bilde', 'bildetekst'].includes(nokkel)) return;
    if (nokkel === 'bildetekst' && !('bilde' in obj) && !('bildetekst' in obj)) return;
    const id = `tb-${forelder}${nokkel}-${nr++}`;
    let inp;
    if (slag === 'bilde') {
      if (!valg.length && !obj.bilde) return;
      inp = el('select', { id }, el('option', { value: '', tekst: 'Uten bilde' }), ...valg.map((x) => el('option', { value: x.bilde, tekst: x.alt })));
      inp.value = obj.bilde ?? '';
      inp.addEventListener('change', () => {
        if (inp.value) { obj.bilde = inp.value; const v = valg.find((x) => x.bilde === inp.value); if (v && !obj.alt) obj.alt = v.alt; } else obj.bilde = null;
        endret();
      });
    } else {
      const lang = slag !== 'linje';
      inp = el(lang ? 'textarea' : 'input', { id, verdi: tilSkjema(obj[nokkel], slag), maxlength: slag === 'avsnitt' || slag === 'linjer' ? 20000 : 5000, autocomplete: 'off', spellcheck: 'true', 'data-felt': `${forelder}${nokkel}` });
      if (lang) inp.rows = Math.min(14, Math.max(slag === 'avsnitt' ? 6 : 3, Math.ceil(tilSkjema(obj[nokkel], slag).length / 45)));
      // Kunden ser plassholderne fylt ut («Hei {fornavn}» → «Hei Kari»): vis det under feltet så selgeren slipper å gjette.
      const ser = el('p', { klasse: 'muted liten kunden-ser', 'data-ser': `${forelder}${nokkel}` });
      const visSer = () => {
        const t = [].concat(obj[nokkel] ?? []).join(' ');
        const ut = renTekst(fyllInn(t, verdier, naa.linjer ?? []));
        ser.textContent = /\{[a-z_]+(:[^{}]*)?\}/.test(t) ? `Kunden ser: ${ut.length > 140 ? `${ut.slice(0, 138)}…` : ut}` : '';
        ser.hidden = !ser.textContent;
      };
      visSer();
      inp.addEventListener('input', () => { obj[nokkel] = fraSkjema(inp.value, slag); endret(); visSer(); });
      felt.push(el('label', { for: id, tekst: navn }), inp, ser);
      return;
    }
    felt.push(el('label', { for: id, tekst: navn }), inp);
  };
  for (const f of REDIGER[b.type] ?? []) lagFelt(arbeid, f);
  const tilbake = (rull) => { forhandsvisMal(d, lg.t, { lagring: lg, rull }); };
  const skjemaEl = el('div', { klasse: 'innhold', id: 't-blokkskjema', 'data-blokkskjema': b.id },
    el('h2', { tekst: blokkNavn(b) }),
    el('p', { klasse: 'muted liten', tekst: 'Lagres mens du skriver. Der det står {fornavn} eller {pris}, setter verktøyet inn kundens fornavn og prisen. Fet skrift: to stjerner på hver side, **slik**.' }),
    status, advarsel, ...felt);
  skjemaEl.vaktUlagret = () => tid !== null;
  d.replaceChildren(skjemaEl,
    el('div', { klasse: 'knapper' },
      el('button', { type: 'button', klasse: 'knapp lys', id: 't-angre', tekst: 'Angre endringene', onclick: () => {
        clearTimeout(tid); tid = null;
        lg.sett(medBlokk(lg.t.innhold, b.id, start));
        tilbake(b.id);
      } }),
      el('button', { type: 'button', klasse: 'knapp gul', id: 't-blokk-ferdig', tekst: 'Ferdig', onclick: () => { if (tid !== null) lagreNa(); tilbake(b.id); } })));
  d.scrollTop = 0;
  skjemaEl.querySelector('textarea, input, select')?.focus({ preventScroll: true });
}

/**
 * Knappene som får lenken fram til kunden (M3): «Send SMS til <kunden>» (med nummeret), «Send e-post til <kunden>», «Del …»
 * (navigator.share) og «Kopier lenken». Serveren sender ingenting: SMS-/e-postappen på telefonen åpnes ferdig utfylt.
 * vedDelt() kalles når en av dem er brukt (jobb 1783: først da er tilbudet «Sendt»).
 */
const erPekeskjerm = () => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
export function sendKnapper(t, lenke, lenkeFelt, firmaNavn = S.firma.firma_navn, { vedDelt = () => {} } = {}) {
  const navn = String(t.kunde_navn ?? '').trim() || 'kunden'; // samme kundekort som nummeret
  const tlf = String(t.kunde_telefon ?? '').trim();
  const epost = String(t.kunde_epost ?? '').trim();
  const tlfMerk = sjekkTelefon(tlf, { sms: true });
  const tekst = smsTekst(firmaNavn, lenke);
  const kanDele = typeof navigator.share === 'function';
  const knapper = [];
  if (tlf) {
    knapper.push(el('a', { klasse: 'knapp gul', id: 't-sms', href: smsLenke(tlf, tekst, erIos()), onclick: () => vedDelt() },
      ikon('melding'), el('span', {}, `Send SMS til ${navn}`, el('small', { tekst: tlf }))));
    if (tlfMerk) knapper.push(el('p', { klasse: 'feltmerk', id: 't-sms-merk', role: 'status', tekst: `${tlfMerk}. Se at det er kundens mobil før du sender.` }));
    // PC (jobb 1847, R2): SMS-lenka åpner bare noe når maskinen kan sende SMS (Mac koblet til en iPhone). Ellers skjer ingenting
    // synlig, men tilbudet merkes «Sendt» – si det rett under knappen, så kontoret ikke tror kunden har fått det.
    if (!erPekeskjerm()) knapper.push(el('p', { klasse: 'muted liten', id: 't-sms-pc', tekst: 'På PC virker SMS bare hvis maskinen er koblet til telefonen din. Kom det ikke opp en melding: send e-post eller kopier lenken.' }));
  }
  if (epost) {
    knapper.push(el('a', { klasse: `knapp ${tlf ? 'lys' : 'gul'}`, id: 't-epost', href: epostLenke(epost, epostEmne(firmaNavn, t.nummer), epostTekst(firmaNavn, lenke)), onclick: () => vedDelt() },
      ikon('send'), el('span', {}, `Send e-post til ${navn}`, el('small', { tekst: epost }))));
  }
  if (kanDele) {
    knapper.push(el('button', {
      type: 'button', klasse: `knapp ${!tlf && !epost ? 'gul' : 'lys'}`, id: 't-del',
      onclick: async () => { try { await navigator.share({ text: tekst }); vedDelt(); } catch (e) { if (e?.name !== 'AbortError') melding('Kunne ikke dele lenken.', { feil: true }); } },
    }, ikon('lenke'), 'Del …'));
  }
  if (!tlf && !epost) {
    knapper.unshift(el('p', { klasse: 'forslag-info', id: 't-ingen-kontakt', tekst: 'Kunden har verken telefon eller e-post i kundekortet. Kopier lenken og send den selv, eller legg inn nummeret på kunden.' }));
  }
  knapper.push(el('button', {
    type: 'button', klasse: `knapp ${!tlf && !epost && !kanDele ? 'gul' : 'lys'}`, id: 't-kopier', tekst: 'Kopier lenken',
    onclick: async () => {
      try { await navigator.clipboard.writeText(lenke); melding('Lenken er kopiert.'); } catch { lenkeFelt.select(); document.execCommand?.('copy'); melding('Lenken er kopiert.'); }
      vedDelt(); // kopiert = han sender den selv (vi kan ikke se hvor)
    },
  }));
  return el('div', { klasse: 'sendvalg', id: 't-sendvalg' }, ...knapper);
}

/** Nytt utkast med det samme som `t` (kunde, linjer, merknad, innholdet etter malen), ny gyldighet fra i dag (jobb 1658). */
function kopiAv(t) {
  const felt = { kunde_id: t.kunde_id, linjer: (t.linjer ?? []).map(linjeForm), notat: t.notat ?? '', gyldig_til: plussDager(isoIdag(), tilbudDager(tilbudFirma())) };
  if (t.innhold) felt.innhold = t.innhold;
  return kopiId(t.id).then((id) => lagreTilbud(null, felt, 0, { id }));
}

/** Sendt/åpnet/akseptert/trukket tilbud: send-knappene (sendt/åpnet), lenken, PDF, arket og «Trekk tilbake» (sendt, ikke godtatt). */
function visSendt(t, dEnd = null, { beskjed = 'Lenken er laget.' } = {}) {
  const d = dEnd ?? dialog();
  d.oncancel = null;
  const ny = !dEnd;
  const p = ny ? new Promise((los) => {
    ferdigSvar = los;
    d.addEventListener('close', () => { if (ferdigSvar === los) { ferdigSvar = null; los(null); } }, { once: true });
  }) : null;
  const lenke = t.token ? kundeLenke(t.token) : '';
  const data = arkData(t, { firmaNavn: S.firma.firma_navn, lenke, kontakt: firmaKontakt(), selger: selgerNavn(t) });
  const st = tilbudStatus(t);
  const lenkeFelt = el('input', { id: 't-lenke', readonly: true, verdi: lenke, 'aria-label': 'Lenken til kunden' });
  // En sendeknapp er brukt (jobb 1783): «Lenke laget – ikke sendt» blir «Sendt» her og i lista. Feiler kallet (nett), står det
  // som før til neste trykk – sendingen selv skjer i SMS-/e-postappen og stoppes ikke av dette.
  const vedDelt = () => {
    if (t.lenke_delt_tid !== null || !kanTilbud()) return;
    merkTilbudDelt(t).then((tid) => {
      if (!tid) return;
      t.lenke_delt_tid = tid;
      const ny = tilbudStatus(t);
      const chip = d.querySelector('#t-status');
      if (chip) { chip.className = `status ${ny}`; chip.textContent = STATUS[ny]; }
      const h = d.querySelector('#t-hendelser');
      if (h) h.textContent = hendelseTekst(t);
    }).catch(() => {});
  };
  const feil = el('p', { klasse: 'feiltekst', role: 'alert', hidden: true });
  const trukket = t.status === 'trukket';
  // Endre pris/innhold etter sending (jobb 1658): et sendt tilbud kan ikke endres, så det trekkes og blir et nytt utkast med det
  // samme (kunde, linjer med egen pris/rabatt/tilvalg, tekstene i malen). Kunden får ny lenke når det nye sendes.
  const endreKnapp = (t.status === 'sendt' || trukket) && kanTilbud() ? el('button', {
    type: 'button', klasse: 'knapp lys', id: trukket ? 't-kopier-tilbud' : 't-endre-sendt', tekst: trukket ? 'Lag nytt tilbud med samme innhold' : 'Endre tilbudet',
    onclick: async (ev) => {
      const knapp = ev.currentTarget;
      if (!trukket && !await bekreft('Endre tilbudet?', 'Et sendt tilbud kan ikke endres. Det trekkes tilbake, og du får et nytt utkast med det samme innholdet. Kunden får en ny lenke når du sender det nye.', 'Trekk og endre', 'Avbryt')) return;
      knapp.disabled = true; feil.hidden = true;
      let gammel = t;
      try {
        if (!trukket) gammel = await trekkTilbud(t);
        const ny = await kopiAv(gammel);
        if (ny.status === 'utkast') skjema(d, ny, {});
        else visSendt(ny, d, { beskjed: 'Det nye tilbudet er alt laget.' }); // laget og sendt før (samme faste id)
      } catch (e) {
        const tekst = e?.message === 'Kunden har alt godtatt tilbudet' ? 'Kunden har alt godtatt tilbudet. Det kan ikke endres.'
          : gammel !== t ? `Tilbudet er trukket, men det nye ble ikke laget. ${feiltekst(e)} Trykk «Lag nytt tilbud med samme innhold».` : feiltekst(e);
        if (gammel !== t) visSendt(gammel, d, { beskjed: 'Tilbudet er trukket tilbake.' }); // nå med knappen som lager kopien
        const f = d.querySelector('.innhold > .feiltekst') ?? feil;
        f.textContent = tekst; f.hidden = false;
        melding(tekst, { feil: true, ms: 10000 });
        knapp.disabled = false;
      }
    },
  }) : '';
  d.replaceChildren(
    el('div', { klasse: 'innhold' },
      el('h2', {}, `Tilbud ${t.nummer} `, el('span', { klasse: `status ${st}`, id: 't-status', tekst: STATUS[st] })),
      el('p', { klasse: 'muted', tekst: `${data.kunde_navn ?? ''} · ${kr(t.sum_ore)}` }),
      hendelser(t).length ? el('p', { klasse: 'muted liten', id: 't-hendelser', tekst: hendelseTekst(t) }) : '', // når (jobb 1658)
      trukket ? el('p', { klasse: 'varsel', id: 't-trukket', tekst: `Trukket ${datoNorskKort(t.trukket_tid)}. Kunden ser at tilbudet er trukket.` }) : '',
      lenke && !trukket && kanSendes(st) ? el('div', { klasse: 'lenkeboks' },
        el('h3', { klasse: 'sendtittel', id: 't-sendtittel', tekst: 'Lenken er laget – send den til kunden' }),
        SERVER.test ? el('span', { klasse: 'testmerke', tekst: 'Test' }) : '',
        sendKnapper(t, lenke, lenkeFelt, undefined, { vedDelt }),
        lenkeFelt,
        el('div', { klasse: 'handlinger' }, pdfKnapp(data), endreKnapp)) : '',
      lenke && !trukket && !kanSendes(st) ? el('div', { klasse: 'lenkeboks' },
        SERVER.test ? el('span', { klasse: 'testmerke', tekst: 'Test' }) : '',
        lenkeFelt,
        el('div', { klasse: 'handlinger' },
          el('button', {
            type: 'button', klasse: 'knapp gul', id: 't-kopier', tekst: 'Kopier lenken',
            onclick: async () => {
              try { await navigator.clipboard.writeText(lenke); melding('Lenken er kopiert.'); } catch { lenkeFelt.select(); document.execCommand?.('copy'); melding('Lenken er kopiert.'); }
            },
          }),
          pdfKnapp(data))) : '',
      trukket ? el('div', { klasse: 'handlinger' }, pdfKnapp(data), endreKnapp) : '',
      visTilbud(data),
      feil,
      t.status === 'sendt' && kanTilbud() ? el('button', {
        type: 'button', klasse: 'lenke fare-lenke', id: 't-trekk', tekst: 'Trekk tilbake',
        onclick: async (ev) => {
          const knapp = ev.currentTarget; // før await: currentTarget er null etterpå
          if (!await bekreft('Trekke tilbake tilbudet?', 'Kunden kan ikke lenger godta det, og lenken sier at det er trukket. Det kan ikke angres – lag et nytt tilbud om det trengs.', 'Trekk tilbake', 'Avbryt', { fare: true })) return;
          knapp.disabled = true; feil.hidden = true;
          try {
            const rad = await trekkTilbud(t);
            visSendt(rad, d, { beskjed: 'Tilbudet er trukket tilbake.' });
          } catch (e) {
            feil.textContent = e?.message === 'Kunden har alt godtatt tilbudet' ? 'Kunden har alt godtatt tilbudet. Det kan ikke trekkes.' : feiltekst(e);
            feil.hidden = false; knapp.disabled = false;
          }
        },
      }) : ''),
    el('div', { klasse: 'knapper' },
      el('button', { type: 'button', klasse: 'knapp gul lagre', tekst: 'Ferdig', onclick: () => lukkMed(d, { tilbud: t }) })));
  if (ny && !d.open) d.showModal();
  d.scrollTop = 0;
  if (!ny) melding(beskjed);
  return p;
}
