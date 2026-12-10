// Nytt tilbud fra telefonen på under ett minutt: snakk inn (eller skriv), kunde, pakke + tillegg, forhåndsvis, send.
// «Lag lenke og send» lager lenken kunden åpner (t.html#nøkkel). Serveren sender ingenting: send-skjermen har ett trykk for
// SMS (sms:), e-post (mailto:) og Del (navigator.share) fra montørens egen telefon, så kunden faktisk får lenken (jobb 1337).
import { $, el, vis as melding, feiltekst, bekreft, debounce, ikon, erIos } from './ui.js';
import { SERVER } from './config.js';
import { S, hentKunder, lagreKunde, hentPrisliste, hentVilkar, hentKontakt, firmaKontakt, lagreTilbud, sendTilbud, forkastTilbud, trekkTilbud, kanTilbud } from './data.js';
import { tilbudFirma } from './demo.js';
import { kr, tolkTale, isoIdag, plussDager, tilbudDager, tilbudTekstForslag, status as tilbudStatus, STATUS, fordelLinjer, sammeLinjer, prisEndringer } from './tilbudlogikk.js';
import { smsLenke, smsTekst, sjekkTelefon, epostLenke, epostEmne, epostTekst } from './billogikk.js';
import { fullAdresse } from './tid.js';
import { tilbudArk, arkData, pdfKnapp } from './tilbudvis.js';
import { adresseForslag, varmAdresser, kunderSomLigner } from './taleretting.js';
import { hintTekst } from './adresselogikk.js';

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
  const nyFelt = el('div', { klasse: 'nykunde' },
    el('div', { klasse: 'kundevalg' }, felt('navn', 'Kunde', { maxlength: 160, required: true, enterkeyhint: 'next' }), forslag),
    kjent,
    felt('adresse', 'Adresse', { maxlength: 200 }),
    el('div', { klasse: 'to-felt' }, felt('postnr', 'Postnr', { inputmode: 'numeric', maxlength: 4 }), felt('poststed', 'Poststed', { maxlength: 80 })),
    adrForslag,
    el('div', { klasse: 'to-felt' }, felt('telefon', 'Telefon', { type: 'tel', maxlength: 40 }, tlfMerk), felt('epost', 'E-post', { type: 'email', maxlength: 200, inputmode: 'email' })));
  const sjekkTlf = () => { const m = sjekkTelefon(kf.telefon.value, { sms: true }); tlfMerk.textContent = m; tlfMerk.hidden = !m; };
  kf.telefon.addEventListener('input', sjekkTlf);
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
  const linjer = () => [...(pakkeId ? [{ vare_id: pakkeId, antall: 1 }] : []), ...ekstra.map((l) => ({ vare_id: l.vare_id, antall: l.antall })), ...tillegg.filter((x) => antall.get(x.id) > 0).map((x) => ({ vare_id: x.id, antall: antall.get(x.id) }))];
  const tegnVarer = () => {
    pakkeBoks.replaceChildren(...pakker.map((p) => el('button', {
      type: 'button', 'aria-pressed': String(p.id === pakkeId), 'data-vare': p.navn,
      onclick: () => { pakkeId = p.id === pakkeId ? null : p.id; tegnVarer(); },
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
    const pris = (l) => v.find((x) => x.id === l.vare_id)?.pris_ore ?? l.pris_ore ?? 0; // utgått vare: prisen i tilbudet
    const sum = [...(pakkeId ? [{ vare_id: pakkeId, antall: 1 }] : []), ...ekstra, ...tillegg.filter((x) => antall.get(x.id) > 0).map((x) => ({ vare_id: x.id, antall: antall.get(x.id) }))]
      .reduce((s, l) => s + l.antall * pris(l), 0);
    sumTekst.textContent = kr(sum);
    const fh = d.querySelector('#t-forhandsvis');
    if (fh) fh.textContent = sum ? `Forhåndsvis · ${kr(sum)}` : 'Forhåndsvis';
  };
  tegnVarer();

  // ---- tale → felt (fyller bare tomme felt, eller felt tale har fylt før)
  function brukTale(tekst) {
    const r = tolkTale(tekst, v);
    if (!valgt) {
      for (const [k, verdi] of Object.entries(r.kunde)) {
        if (kf[k] && (!kf[k].value.trim() || kf[k].dataset.auto)) { kf[k].value = verdi; kf[k].dataset.auto = '1'; }
      }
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
    if (p) pakkeId = p.vare_id;
    for (const l of r.linjer) if (v.find((x) => x.id === l.vare_id)?.slag === 'tillegg') antall.set(l.vare_id, l.antall);
    tegnVarer();
  }

  const gyldig = el('input', { id: 't-gyldig', type: 'date', verdi: t?.gyldig_til ?? plussDager(isoIdag(), tilbudDager(tilbudFirma())), min: isoIdag(), max: plussDager(isoIdag(), 365) }); // høyst ett år fram, som serveren (B4)
  const merknad = el('textarea', { id: 't-merknad', rows: 2, maxlength: 2000, verdi: t ? (t.notat ?? '') : tilbudTekstForslag(tilbudFirma()) }); // nytt tilbud: firmaets forslag til merknad

  // ---- lagre (utkast) og gå til forhåndsvisning
  const beholdPris = new Set(); // «Behold gammel pris» er svart for disse (vare:ny pris)
  const lagre = async () => {
    feil.hidden = true;
    if (!valgt) {
      const k = Object.fromEntries(Object.entries(kf).map(([n, i]) => [n, i.value.trim()]));
      if (!k.navn) throw new Error('Skriv kundens navn.');
      if (k.postnr && !/^\d{4}$/.test(k.postnr)) throw new Error('Postnummer er fire siffer.');
      const { rad } = await lagreKunde(null, k, { id: nyKundeId });
      valgt = rad; tegnKunde();
    }
    const l = linjer();
    if (!l.length) throw new Error('Velg en pakke eller et tillegg.');
    const alle = { kunde_id: valgt.id, linjer: l, notat: merknad.value.trim(), gyldig_til: gyldig.value || plussDager(isoIdag(), tilbudDager(tilbudFirma())) };
    if (!t) return lagreTilbud(null, alle, 0, { id: nyTilbudId });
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
      } catch (e) { feil.textContent = feiltekst(e); feil.hidden = false; feil.scrollIntoView({ block: 'nearest' }); } finally { knapp.disabled = false; }
    },
  },
  el('div', { klasse: 'innhold' },
    el('h2', { tekst: t ? `Tilbud ${t.nummer}` : 'Nytt tilbud' }),
    SERVER.test ? el('span', { klasse: 'testmerke', tekst: 'Test' }) : '',
    el('div', { klasse: 'talefelt' }, mik, tale),
    sjekk,
    kundeBoks,
    pakker.length ? el('label', { tekst: 'Pakke' }) : '', pakkeBoks,
    tillegg.length ? el('label', { tekst: 'Tillegg' }) : '', tilleggBoks,
    ekstraBoks,
    !v.length ? el('p', { klasse: 'varsel', tekst: 'Prislisten er tom.' }) : '',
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
      sjekkTlf();
      visKjent();
      visAdresse(utfylt.tale ?? '');
    }
    sjekk.hidden = !tale.value.trim();
  }
  tegnVarer();
  // «Avbryt» (og Esc) spør når noe er fylt ut eller snakket inn (M4). Ellers lukkes det som før.
  const tilstand = () => JSON.stringify([tale.value.trim(), valgt?.id ?? null, Object.values(kf).map((i) => i.value.trim()), linjer(), merknad.value.trim(), gyldig.value]);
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
  d.oncancel = null; // Esc lukker som før (utkastet er lagret)
  // Vilkårene kan være endret siden prislisten ble lastet: hent på nytt, så forhåndsvisningen viser det «Send» kopierer.
  hentVilkar().then((v) => { if (v !== vilkarNa) { vilkarNa = v ?? ''; if (d.open && d.querySelector('[data-ark]')) forhandsvis(d, t); } }).catch(() => {});
  const data = arkData({ ...t, vilkar: vilkarNa }, { firmaNavn: S.firma.firma_navn, kontakt: firmaKontakt() });
  const feil = el('p', { klasse: 'feiltekst', role: 'alert', hidden: true });
  d.replaceChildren(
    el('div', { klasse: 'innhold' },
      el('h2', { tekst: 'Forhåndsvisning' }),
      tilbudArk(data),
      feil),
    el('div', { klasse: 'knapper' },
      el('button', { type: 'button', klasse: 'knapp lys venstre', tekst: '‹ Endre', onclick: () => skjema(d, t, {}) }),
      pdfKnapp(data),
      el('button', {
        type: 'button', klasse: 'knapp gul lagre', id: 't-send', tekst: 'Lag lenke og send',
        onclick: async (ev) => {
          const knapp = ev.currentTarget; knapp.disabled = true; feil.hidden = true;
          try {
            const sendt = await sendTilbud(t);
            visSendt(sendt, d);
          } catch (e) { feil.textContent = feiltekst(e); feil.hidden = false; } finally { knapp.disabled = false; }
        },
      })));
  d.scrollTop = 0;
}

/**
 * Knappene som får lenken fram til kunden (M3): «Send på SMS» (mobilnummer), «Send på e-post» (e-post), «Del …»
 * (navigator.share) og «Kopier lenken». Serveren sender ingenting: SMS-/e-postappen på telefonen åpnes ferdig utfylt.
 */
export function sendKnapper(t, lenke, lenkeFelt, firmaNavn = S.firma.firma_navn) {
  const tlf = String(t.kunde_telefon ?? '').trim();
  const epost = String(t.kunde_epost ?? '').trim();
  const tlfMerk = sjekkTelefon(tlf, { sms: true });
  const tekst = smsTekst(firmaNavn, lenke);
  const kanDele = typeof navigator.share === 'function';
  const knapper = [];
  if (tlf) {
    knapper.push(el('a', { klasse: 'knapp gul', id: 't-sms', href: smsLenke(tlf, tekst, erIos()) },
      ikon('melding'), el('span', {}, 'Send på SMS', el('small', { tekst: tlf }))));
    if (tlfMerk) knapper.push(el('p', { klasse: 'feltmerk', id: 't-sms-merk', role: 'status', tekst: `${tlfMerk}. Se at det er kundens mobil før du sender.` }));
  }
  if (epost) {
    knapper.push(el('a', { klasse: `knapp ${tlf ? 'lys' : 'gul'}`, id: 't-epost', href: epostLenke(epost, epostEmne(firmaNavn, t.nummer), epostTekst(firmaNavn, lenke)) },
      ikon('send'), el('span', {}, 'Send på e-post', el('small', { tekst: epost }))));
  }
  if (kanDele) {
    knapper.push(el('button', {
      type: 'button', klasse: `knapp ${!tlf && !epost ? 'gul' : 'lys'}`, id: 't-del',
      onclick: async () => { try { await navigator.share({ text: tekst }); } catch (e) { if (e?.name !== 'AbortError') melding('Kunne ikke dele lenken.', { feil: true }); } },
    }, ikon('lenke'), 'Del …'));
  }
  if (!tlf && !epost) {
    knapper.unshift(el('p', { klasse: 'forslag-info', id: 't-ingen-kontakt', tekst: 'Kunden har verken telefon eller e-post i kundekortet. Kopier lenken og send den selv, eller legg inn nummeret på kunden.' }));
  }
  knapper.push(el('button', {
    type: 'button', klasse: `knapp ${!tlf && !epost && !kanDele ? 'gul' : 'lys'}`, id: 't-kopier', tekst: 'Kopier lenken',
    onclick: async () => {
      try { await navigator.clipboard.writeText(lenke); melding('Lenken er kopiert.'); } catch { lenkeFelt.select(); document.execCommand?.('copy'); melding('Lenken er kopiert.'); }
    },
  }));
  return el('div', { klasse: 'sendvalg', id: 't-sendvalg' }, ...knapper);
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
  const data = arkData(t, { firmaNavn: S.firma.firma_navn, lenke, kontakt: firmaKontakt() });
  const st = tilbudStatus(t);
  const lenkeFelt = el('input', { id: 't-lenke', readonly: true, verdi: lenke, 'aria-label': 'Lenken til kunden' });
  const feil = el('p', { klasse: 'feiltekst', role: 'alert', hidden: true });
  const trukket = t.status === 'trukket';
  d.replaceChildren(
    el('div', { klasse: 'innhold' },
      el('h2', {}, `Tilbud ${t.nummer} `, el('span', { klasse: `status ${st}`, tekst: STATUS[st] })),
      el('p', { klasse: 'muted', tekst: `${t.kunde_navn ?? ''} · ${kr(t.sum_ore)}` }),
      trukket ? el('p', { klasse: 'varsel', id: 't-trukket', tekst: `Trukket ${datoNorskKort(t.trukket_tid)}. Kunden ser at tilbudet er trukket.` }) : '',
      lenke && !trukket && ['sendt', 'apnet'].includes(st) ? el('div', { klasse: 'lenkeboks' },
        el('h3', { klasse: 'sendtittel', id: 't-sendtittel', tekst: 'Lenken er laget – send den til kunden' }),
        SERVER.test ? el('span', { klasse: 'testmerke', tekst: 'Test' }) : '',
        sendKnapper(t, lenke, lenkeFelt),
        lenkeFelt,
        el('div', { klasse: 'handlinger' }, pdfKnapp(data))) : '',
      lenke && !trukket && !['sendt', 'apnet'].includes(st) ? el('div', { klasse: 'lenkeboks' },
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
      trukket ? el('div', { klasse: 'handlinger' }, pdfKnapp(data)) : '',
      tilbudArk(data),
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
