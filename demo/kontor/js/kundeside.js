// Kundesiden (jobb 1135): faner for oppgaver, skjema, bilder/tegninger og Tripletex; visningene «Alle kunder», «Til godkjenning»
// og «Skjemamaler»; panel for ett skjema og for en mal; visning av ett bilde med punktene. All tekst med textContent.
import { ikon } from './ikoner.js';
import { $, el, vis, gjor, feiltekst, bekreft, tidKort, registrerUlagret } from './ui.js';
import { lager, synlig, antallAapne, harNivaa } from './data.js';
import {
  PUNKTTYPER, punktType, bildePakrevd, svarFor, navnPaa, antallAvvik, skjemaStatus, skjemaForKunde, tilGodkjenning, synligeMaler,
  kanGodkjenne, kanLageMaler, godkjenn, lagreMal, slettMal,
  bilderForKunde, erPdf, bildeKommentar, bildeTid, filAdresse, fil,
  tt, tripletexKoblet, kundeITripletex, kanSende, hentSendinger, sendingerFor, send, kvittering, tripletexFeil,
  skjemaDok, bildeDok, kundeDok, dokumenterForKunde, lagSkjemaPdf, kanSendesSkjema, kanSendesKomplett, manglendeBilder, manglendeKravBilder, manglerBilder,
} from './dok.js';
import { kobleKnapp, nyeKnapp, kanKobleKunder } from './ttkunder.js';
import { valgtLinje } from './ttprosjekt.js';
import { lesPunkter, telling, tellingTekst, SYMBOLER, kursFarge } from './punkter.js';
import { grupperBilder } from './mapper.js';

let kontekst = { tegn: () => {}, gaaTil: () => {}, lukkOppgavePanel: () => {} };
export function settOpp(k) { kontekst = { ...kontekst, ...k }; }

const tid = (iso) => (iso ? tidKort(new Date(iso)) : '');
const flertall = (n, en, fler) => `${n} ${n === 1 ? en : fler}`;

// ---------------------------------------------------------------- små byggeklosser

function lastNed(blob, filnavn) {
  const a = el('a', { href: URL.createObjectURL(blob), download: filnavn });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
}

/** <img> som henter fila fra bøtta med innloggingen (blob:). */
function bildeEl(sti, alt, klasse = '') {
  const img = el('img', { alt, klasse, loading: 'lazy', decoding: 'async' });
  if (sti) filAdresse(sti).then((a) => { img.src = a; }).catch(() => { img.replaceWith(el('div', { klasse: `${klasse} mangler`, tekst: 'Fant ikke fila' })); });
  return img;
}

/** «Koble kunden til Tripletex først»: lenke til kundekortet, der «Koble til Tripletex» får fokus. */
function tilKundekortet(kundeId) {
  return el('button', {
    type: 'button', klasse: 'lenke tt-send-grunn', 'data-test': 'tt-send-grunn', tekst: 'Koble kunden til Tripletex først',
    onclick: (e) => {
      e.stopPropagation();
      lukkDokPanel();
      kontekst.gaaTil({ type: 'kunde', id: kundeId });
      requestAnimationFrame(() => {
        const mal = document.querySelector('[data-test="tt-koble"]') ?? document.querySelector('[data-test="tt-kunde"]');
        mal?.scrollIntoView({ block: 'center' });
        if (mal?.tagName === 'BUTTON') mal.focus();
      });
    },
  });
}

/** Status/knapp for «Send til Tripletex» på ett dokument. */
function sendKnapp(dok, { stor = false } = {}) {
  const boks = el('span', { klasse: 'tt-send', 'data-test': 'tt-send' });
  if (!tripletexKoblet()) return boks;
  const koblet = kundeITripletex(dok.kundeId);
  const tegnKnapp = (tekst = 'Send til Tripletex', sporFor = null) => {
    const b = el('button', {
      type: 'button', klasse: stor ? 'hoved' : 'knapp liten-knapp', tekst,
      disabled: !koblet || !kanSende(),
      title: !koblet ? 'Kunden er ikke koblet til Tripletex (koble den med «Koble til Tripletex» på kundekortet)' : !kanSende() ? 'Du har ikke lov til å sende dokumenter' : 'Last opp til kundens dokumentarkiv i Tripletex',
      onclick: async (e) => {
        e.stopPropagation();
        if (sporFor && !(await bekreft('Sende dokumentet på nytt?', sporFor, 'Send på nytt'))) return;
        b.disabled = true; b.textContent = 'Sender …';
        try {
          const k = await send(dok);
          boks.replaceChildren(el('span', { klasse: 'brikke ferdig', 'data-status': 'sendt', tekst: `Sendt ${tid(k.sendt_tid)} ✓` }));
          vis(`Sendt til Tripletex: ${dok.filnavn}`, { ms: 4000 });
        } catch (f) {
          vis(tripletexFeil(f), { feil: true });
          boks.replaceChildren(el('span', { klasse: 'brikke ingen', 'data-status': 'ikke-sendt', tekst: 'Ikke sendt' }), tegnKnapp('Prøv igjen'));
        }
      },
    });
    return b;
  };
  boks.append(tegnKnapp());
  // Jobb 1773 (P12): grunnen til at knappen er grå står synlig under den, ikke bare i musepekerteksten.
  if (!koblet) boks.append(tilKundekortet(dok.kundeId));
  else if (!kanSende()) boks.append(el('span', { klasse: 'liten tt-send-grunn', 'data-test': 'tt-send-grunn', tekst: 'Du har ikke lov til å sende dokumenter.' }));
  kvittering(dok).then(({ egen, annen }) => {
    if (egen?.status === 'sendt') boks.replaceChildren(el('span', { klasse: 'brikke ferdig', 'data-status': 'sendt', tekst: `Sendt ${tid(egen.sendt_tid)} ✓` }));
    else if (annen) {
      // Sendt før (f.eks. fra appen, som lager PDF-en på sin måte): vis det, og send bare på nytt etter et ja.
      boks.replaceChildren(el('span', { klasse: 'brikke ferdig', 'data-status': 'sendt-annen', title: annen.filnavn, tekst: `Sendt ${tid(annen.sendt_tid)} ✓ (annen utgave)` }),
        tegnKnapp('Send på nytt', `«${annen.filnavn}» ble sendt ${tid(annen.sendt_tid)}. Det som er her nå, er en annen utgave. Den legges i Tripletex i tillegg.`));
    } else if (egen?.status === 'feil') boks.prepend(el('span', { klasse: 'brikke ingen', 'data-status': 'ikke-sendt', tekst: 'Ikke sendt' }));
  }).catch(() => {});
  return boks;
}

function statusBrikke(u) {
  const s = skjemaStatus(u);
  const klasse = { godkjent: 'ferdig', godkjenning: 'ingen', levert: 'tatt', pagaar: 'aapen' }[s.kode];
  return el('span', { klasse: `brikke ${klasse}`, 'data-status': s.kode, tekst: s.tekst });
}

// ---------------------------------------------------------------- kundekortet (Tripletex + én knapp)

export function kundeTillegg(k) {
  const deler = [];
  if (tt.finnes && tripletexKoblet()) {
    const kt = kundeITripletex(k.id);
    deler.push(el('p', { klasse: 'tt-linje', 'data-test': 'tt-kunde' },
      el('span', { klasse: `brikke ${kt ? 'ferdig' : 'aapen'}`, tekst: kt ? `Tripletex${kt.nr ? ` kundenr. ${kt.nr}` : ''}${kt.inaktiv ? ' (inaktiv)' : ''}` : 'Ikke koblet til Tripletex' }),
      kt ? null : el('span', { klasse: 'liten', tekst: kanKobleKunder() ? ' Koble kunden én gang, så kan dokumentene sendes herfra.' : ' Installatøren kobler kunden med «Koble til Tripletex», så kan dokumentene sendes herfra.' })));
  } else if (tt.finnes && lager.erInstallator) {
    deler.push(el('p', { klasse: 'liten', tekst: 'Tripletex er ikke koblet. Installatøren kobler bedriften i appen under Konto → Logg inn for bedrift → Tripletex.' }));
  }
  const knapper = el('div', { klasse: 'knapper' });
  const koble = kobleKnapp(k);
  if (koble) knapper.append(koble);
  if (tripletexKoblet() && kanSende() && kundeITripletex(k.id)) {
    knapper.append(el('button', { type: 'button', klasse: 'hoved', 'data-test': 'send-alt', tekst: 'Send alt til Tripletex', onclick: () => sendAlt(k) }));
  }
  knapper.append(el('button', {
    type: 'button', klasse: 'knapp', 'data-test': 'last-ned-dok', tekst: 'Last ned dokumentasjon (PDF)',
    onclick: () => gjor(async () => { const d = kundeDok(k.id); lastNed(await d.lag(), d.filnavn); }),
  }));
  deler.push(knapper);
  return deler;
}

/** Én knapp: sender alt for kunden som ikke er sendt fra nettsiden før (skjema, bilder og en oversikt). */
async function sendAlt(k) {
  await hentSendinger(k.id).catch(() => {});
  const alle = [...dokumenterForKunde(k.id), kundeDok(k.id)];
  const usendt = []; const sendtFor = [];
  // Ikke sendt: verken denne utgaven eller en annen utgave av dokumentet (f.eks. fra appen). Det sendes én for én med «Send på nytt».
  for (const d of alle) { const { egen, annen } = await kvittering(d); if (egen?.status !== 'sendt' && !annen) usendt.push(d); else sendtFor.push(d); }
  const venter = skjemaForKunde(k.id).filter((u) => u.status !== 'pagaar' && !kanSendesSkjema(u));
  // B1 (jobb 1355): skjema som mangler bilde eller signatur sendes ikke; de andre dokumentene går som før.
  const venterBilder = skjemaForKunde(k.id).filter((u) => kanSendesSkjema(u) && manglerBilder(u));
  if (!usendt.length) { vis(`Alt som kan sendes, er sendt til Tripletex fra før.${venter.length ? ` ${flertall(venter.length, 'skjema venter', 'skjema venter')} på godkjenning.` : ''}${venterBilder.length ? ` ${flertall(venterBilder.length, 'skjema venter', 'skjema venter')} på bilder.` : ''}`, { ms: 5000 }); return; }
  const tekst = [`Sendes nå til kundens dokumentarkiv i Tripletex:\n${usendt.map((d) => `• ${d.filnavn}`).join('\n')}`,
    sendtFor.length ? `Sendt fra før (sendes ikke igjen):\n${sendtFor.map((d) => `• ${d.filnavn}`).join('\n')}` : '',
    venter.length ? `Venter på godkjenning (sendes ikke):\n${venter.map((u) => `• ${u.tittel}`).join('\n')}` : '',
    venterBilder.length ? `Venter på bilder (sendes ikke):\n${venterBilder.map((u) => `• ${u.tittel}`).join('\n')}` : ''].filter(Boolean).join('\n\n');
  if (!(await bekreft(`Sende ${flertall(usendt.length, 'dokument', 'dokumenter')} til Tripletex?`, tekst, 'Send'))) return;
  let ok = 0; const feil = [];
  for (const d of usendt) {
    vis(`Sender ${ok + feil.length + 1} av ${usendt.length} …`, { ms: 60_000 });
    try { await send(d); ok++; } catch (e) { feil.push(`${d.filnavn}: ${tripletexFeil(e)}`); if (e.kode === 'ikke_satt_opp' || e.kode === 'mangler_tilgang' || e.status === 0) break; }
  }
  const ikkeForsokt = usendt.length - ok - feil.length;
  if (ikkeForsokt > 0) feil.push(`${flertall(ikkeForsokt, 'dokument', 'dokumenter')} til ble ikke forsøkt`);
  await hentSendinger(k.id).catch(() => {});
  kontekst.tegn();
  if (!feil.length) vis(`${flertall(ok, 'dokument', 'dokumenter')} sendt til Tripletex ✓`, { ms: 6000 });
  else vis(`${ok} sendt. Ikke sendt: ${feil.join(' · ')}`, { feil: true, ms: 15_000 });
}

// ---------------------------------------------------------------- faner på kunden

export function faner(k, fane, ekstra = []) {
  const aapne = antallAapne(k.id);
  const skjema = skjemaForKunde(k.id);
  const bilder = bilderForKunde(k.id);
  const tilG = skjema.filter((u) => skjemaStatus(u).kode === 'godkjenning').length;
  const f = (kode, tekst, antall, varsel = false) => el('button', {
    type: 'button', role: 'tab', klasse: `fane${fane === kode ? ' valgt' : ''}`, 'aria-selected': fane === kode ? 'true' : 'false', 'data-test': `fane-${kode}`,
    onclick: () => kontekst.gaaTil({ type: 'kunde', id: k.id, fane: kode }),
  }, tekst, antall ? el('span', { klasse: `antall${varsel ? ' varsel' : ''}`, tekst: String(antall) }) : null);
  return el('div', { klasse: 'faner', role: 'tablist' },
    f('oppgaver', 'Jobber', aapne),
    harNivaa('kontroller', 'se') ? f('skjema', 'Skjemaer', tilG || skjema.length, tilG > 0) : null,
    f('dokumenter', 'Dokumenter', null),
    harNivaa('bilder', 'se') ? f('bilder', 'Bilder og tegninger', bilder.length) : null,
    ...ekstra.map((e) => f(e.kode, e.tekst, e.antall, e.varsel)),
    tripletexKoblet() ? f('tripletex', 'Sendt til Tripletex', sendingerFor(k.id).filter((s) => s.status === 'sendt').length) : null);
}

export function skjemaRad(u, { visKunde = false } = {}) {
  const k = lager.kunder.get(u.kunde_id);
  const a = antallAvvik(u);
  const under = [visKunde && k ? `# ${k.navn}` : null, u.sted || null,
    u.levert_tid ? `levert ${tid(u.levert_tid)}${u.levert_av ? ` av ${navnPaa(u.levert_av)}` : ''}` : `startet ${tid(u.laget_tid)}`].filter(Boolean).join(' · ');
  return el('div', { klasse: `rad${aapentSkjema === u.id ? ' valgt' : ''}`, 'data-skjema': u.id, onclick: () => aapneSkjema(u.id) },
    ikon('skjemaer'),
    el('div', { klasse: 'midt' }, el('div', { klasse: 'tekst', tekst: u.tittel }), el('div', { klasse: 'under', tekst: under })),
    el('div', { klasse: 'hoyre' },
      a ? el('span', { klasse: 'avvik', tekst: `${a} AVVIK` }) : null,
      statusBrikke(u),
      kanSendesKomplett(u) ? sendKnapp(skjemaDok(u)) : null));
}

export function skjemaFane(k) {
  const liste = skjemaForKunde(k.id);
  if (!liste.length) return [el('div', { klasse: 'tom', tekst: 'Ingen skjema på denne kunden ennå. Montørene fyller ut skjema i appen (Kunde → Skjema → Fyll ut skjema).' })];
  return liste.map((u) => skjemaRad(u));
}

export function bildeFane(k) {
  const liste = bilderForKunde(k.id);
  if (!liste.length) return [el('div', { klasse: 'tom', tekst: 'Ingen bilder eller tegninger på denne kunden ennå. De tas og legges inn i appen.' })];
  const grupper = grupperBilder(liste, lager.mapper);
  // Jobb 1192: gruppert per mappe som i appen. Bare bilder uten mappe: ingen overskrift (som før).
  if (grupper.length === 1 && grupper[0].sti.length === 0) return [el('div', { klasse: 'bilderutenett' }, ...liste.map(bildeKort))];
  return grupper.map((g) => el('section', { klasse: 'bildemappe', 'data-test': 'bildemappe', 'data-mappe': g.navn },
    el('h3', { klasse: 'gruppe' }, el('span', { 'aria-hidden': 'true', tekst: '📁 ' }), g.navn, el('span', { klasse: 'antall', tekst: ` ${g.bilder.length}` })),
    el('div', { klasse: 'bilderutenett' }, ...g.bilder.map(bildeKort))));
}

function bildeKort(b) {
  const t = telling(b.data);
  const pdf = erPdf(b);
  const d = bildeTid(b);
  return el('div', { klasse: 'bildekort', 'data-bilde': b.id },
    el('button', { type: 'button', klasse: 'miniatyr', 'aria-label': `Åpne ${pdf ? 'tegning' : 'bilde'}`, onclick: () => visBilde(b.id) },
      bildeEl(b.miniatyr_sti || (pdf ? null : b.fil_sti), pdf ? 'Tegning (PDF), side 1' : 'Bilde'),
      pdf ? el('span', { klasse: 'merke-pdf', tekst: 'PDF' }) : null,
      t.total ? el('span', { klasse: 'merke-punkter', tekst: `✏️ ${t.total}` }) : null),
    el('div', { klasse: 'bildetekst' },
      el('div', { tekst: bildeKommentar(b) || (pdf ? 'Tegning' : 'Bilde') }),
      el('div', { klasse: 'liten', tekst: [d ? tidKort(d) : '', t.total ? tellingTekst(t) : ''].filter(Boolean).join(' · ') }),
      sendKnapp(bildeDok(b))));
}

export function tripletexFane(k) {
  const liste = sendingerFor(k.id);
  if (!liste.length) return [el('div', { klasse: 'tom', tekst: 'Ingenting er sendt til Tripletex for denne kunden ennå.' })];
  const TYPE = { kundepdf: 'Dokumentasjon', kursfortegnelse: 'Kursfortegnelse', sjekkliste: 'Skjema', bilde: 'Bilde/tegning', samsvar: 'Samsvarserklæring' };
  return liste.map((s) => el('div', { klasse: 'rad', 'data-sending': s.id },
    el('span', { 'aria-hidden': 'true', tekst: '📄' }),
    el('div', { klasse: 'midt' }, el('div', { klasse: 'tekst', tekst: s.filnavn }), el('div', { klasse: 'under', tekst: TYPE[s.type] ?? s.type })),
    el('div', { klasse: 'hoyre' }, s.status === 'sendt'
      ? el('span', { klasse: 'brikke ferdig', tekst: `Sendt ${tid(s.sendt_tid)} ✓` })
      : s.status === 'feil' ? el('span', { klasse: 'brikke ingen', tekst: `Ikke sendt${s.feil ? ` (${s.feil})` : ''}` }) : el('span', { klasse: 'brikke tatt', tekst: 'Sendes …' }))));
}

// ---------------------------------------------------------------- visninger i hovedfeltet

let kundeFilter = 'alle';
const FILTRE = [
  ['alle', 'Alle'], ['aapne', 'Med åpne oppgaver'], ['godkjenning', 'Til godkjenning'], ['avvik', 'Har avvik'], ['stille', 'Uten åpne oppgaver'],
];
export function kunderVisning(kunder) {
  const info = (k) => {
    const skjema = skjemaForKunde(k.id);
    return {
      k, aapne: antallAapne(k.id), skjema: skjema.length,
      tilG: skjema.filter((u) => skjemaStatus(u).kode === 'godkjenning').length,
      avvik: skjema.reduce((n, u) => n + antallAvvik(u), 0), bilder: bilderForKunde(k.id).length, prosjekt: valgtLinje(k.id),
    };
  };
  const alle = kunder.map(info);
  const pass = { alle: () => true, aapne: (i) => i.aapne > 0, godkjenning: (i) => i.tilG > 0, avvik: (i) => i.avvik > 0, stille: (i) => i.aapne === 0 };
  const rader = alle.filter(pass[kundeFilter] ?? pass.alle);
  const chips = el('div', { klasse: 'chips', role: 'group', 'aria-label': 'Filter' }, ...FILTRE.map(([kode, navn]) => el('button', {
    type: 'button', klasse: `chip${kundeFilter === kode ? ' valgt' : ''}`, 'aria-pressed': kundeFilter === kode ? 'true' : 'false', 'data-test': `filter-${kode}`,
    onclick: () => { kundeFilter = kode; kontekst.tegn(); },
  }, `${navn} (${alle.filter(pass[kode]).length})`)));
  const nye = nyeKnapp();
  const deler = [nye ? el('div', { klasse: 'kunder-topp' }, chips, nye) : chips];
  deler.push(...rader.map((i) => el('div', { klasse: 'rad', 'data-test': 'kunde-rad', 'data-kunde': i.k.id, onclick: () => kontekst.gaaTil({ type: 'kunde', id: i.k.id }) },
    ikon('kunde'),
    el('div', { klasse: 'midt' }, el('div', { klasse: 'tekst', tekst: i.k.navn }), el('div', { klasse: 'under', tekst: i.k.adresse || '' })),
    el('div', { klasse: 'hoyre' },
      el('span', { klasse: `brikke ${i.aapne ? 'tatt' : 'aapen'}`, tekst: i.aapne ? `${i.aapne} ${i.aapne === 1 ? 'åpen' : 'åpne'}` : 'Ingen åpne' }),
      i.tilG ? el('button', { type: 'button', klasse: 'brikke ingen knapp-brikke', tekst: `${i.tilG} til godkjenning →`, onclick: (e) => { e.stopPropagation(); kontekst.gaaTil({ type: 'kunde', id: i.k.id, fane: 'skjema' }); } }) : null,
      i.avvik ? el('span', { klasse: 'avvik', tekst: `${i.avvik} AVVIK` }) : null,
      i.skjema ? el('span', { klasse: 'liten', tekst: flertall(i.skjema, 'skjema', 'skjema') }) : null,
      i.bilder ? el('span', { klasse: 'liten', tekst: flertall(i.bilder, 'bilde', 'bilder') }) : null,
      i.prosjekt ? el('span', { klasse: 'liten', 'data-test': 'kunde-prosjekt', title: 'Valgt prosjekt i Tripletex', tekst: `Prosjekt ${i.prosjekt}` }) : null,
      tripletexKoblet() && kundeITripletex(i.k.id) ? el('span', { klasse: 'liten', title: 'Koblet til Tripletex', tekst: 'Tripletex ✓' }) : null))));
  if (!rader.length) deler.push(el('div', { klasse: 'tom', tekst: 'Ingen kunder passer filteret.' }));
  return deler;
}

export function godkjenningVisning() {
  const liste = tilGodkjenning();
  if (!liste.length) return [el('div', { klasse: 'tom', tekst: 'Ingen skjema venter på godkjenning.' })];
  return liste.map((u) => skjemaRad(u, { visKunde: true }));
}

export function malerVisning() {
  const deler = [];
  if (kanLageMaler()) deler.push(el('div', { klasse: 'knapper' }, el('button', { type: 'button', klasse: 'hoved', 'data-test': 'ny-mal', tekst: '+ Ny mal', onclick: () => aapneMal(null) })));
  else deler.push(el('p', { klasse: 'liten', tekst: 'Bare installatøren kan lage og endre bedriftens maler.' }));
  const liste = synligeMaler();
  deler.push(...liste.map((m) => el('div', { klasse: `rad${aapenMal === m.id ? ' valgt' : ''}`, 'data-mal': m.id, onclick: () => aapneMal(m.id) },
    ikon('skjemaer'),
    el('div', { klasse: 'midt' }, el('div', { klasse: 'tekst', tekst: m.navn }), el('div', { klasse: 'under', tekst: [flertall((m.punkter ?? []).length, 'punkt', 'punkter'), m.beskrivelse].filter(Boolean).join(' · ') })),
    el('div', { klasse: 'hoyre' }, el('span', { klasse: 'liten', tekst: `endret ${tid(m.endret_tid)}` })))));
  if (!liste.length) deler.push(el('div', { klasse: 'tom', tekst: 'Bedriften har ingen skjemamaler ennå.' }));
  deler.push(el('p', { klasse: 'liten', tekst: 'Bedriftens maler brukes av alle i bedriften. Montørene velger malen i appen: Kunde → Skjema → Fyll ut skjema.' }));
  return deler;
}

// ---------------------------------------------------------------- panel: ett skjema

let aapentSkjema = null;
let aapenMal = null;
let skjemaAvtrykk = '';

function visPanel(innhold) {
  kontekst.lukkOppgavePanel();
  const p = $('panel');
  p.replaceChildren(el('button', { type: 'button', klasse: 'lenke lukk', tekst: 'Lukk', onclick: lukkDokPanel }), ...innhold);
  p.hidden = false;
  $('hoved').classList.add('med-panel');
}

export function lukkDokPanel() {
  if (!aapentSkjema && !aapenMal) return;
  aapentSkjema = null; aapenMal = null;
  $('panel').hidden = true;
  $('hoved').classList.remove('med-panel');
  document.querySelectorAll('.rad.valgt').forEach((r) => r.classList.remove('valgt'));
}

// Med antall bilder som mangler: når bildet kommer, tegnes skjemaet på nytt og merkingen forsvinner av seg selv.
const avtrykk = (u) => `${u.versjon}|${(u.punkter ?? []).map((p) => svarFor(u, p.id)?.versjon ?? 0).join('.')}|${manglendeBilder(u)}`;

/** Kalles etter hver henting: tegner skjemaet på nytt bare når det er endret, og ikke mens noen skriver merknad. */
export function oppdaterDokPanel() {
  if (!aapentSkjema) return;
  const u = lager.utfyllinger.get(aapentSkjema);
  if (!u || !synlig(u)) { lukkDokPanel(); return; }
  if (avtrykk(u) !== skjemaAvtrykk && document.activeElement?.id !== 's-merknad') {
    // Merknaden som er skrevet, beholdes når skjemaet tegnes på nytt.
    const merknad = $('s-merknad')?.value ?? '';
    aapneSkjema(u.id);
    if (merknad && $('s-merknad')) $('s-merknad').value = merknad;
  }
}

export function aapneSkjema(id) {
  const u = lager.utfyllinger.get(id);
  if (!u) return;
  const lukketFor = aapentSkjema !== id;
  aapenMal = null;
  aapentSkjema = id; skjemaAvtrykk = avtrykk(u);
  const k = lager.kunder.get(u.kunde_id);
  const a = antallAvvik(u);
  const info = el('dl', { klasse: 'info' },
    ...[['Kunde', k ? [k.navn, k.adresse].filter(Boolean).join(', ') : '–'], ['Sted', u.sted],
      ['Levert', u.levert_tid ? `${tid(u.levert_tid)}${u.levert_av ? ` av ${navnPaa(u.levert_av)}` : ''}` : 'Ikke levert ennå (fylles ut)'],
      ['Godkjent', u.godkjent_tid ? `${tid(u.godkjent_tid)}${u.godkjent_av ? ` av ${navnPaa(u.godkjent_av)}` : ''}` : null],
      ['Merknad', u.godkjent_merknad || null]]
      .filter(([, v]) => v).flatMap(([n, v]) => [el('dt', { tekst: n }), el('dd', { tekst: v })]));
  const punkter = (u.punkter ?? []).map((p, i) => punktVisning(u, p, i + 1));
  const handling = el('div', { klasse: 'knapper' });
  if (kanGodkjenne(u)) {
    const merknad = el('textarea', { id: 's-merknad', placeholder: 'Merknad (valgfritt)', maxlength: '1000' });
    handling.append(el('label', { for: 's-merknad', tekst: 'Merknad' }), merknad,
      el('button', { type: 'button', klasse: 'hoved', 'data-test': 'godkjenn', tekst: a ? `Godkjenn med ${flertall(a, 'avvik', 'avvik')}` : 'Godkjenn skjemaet', onclick: async (e) => {
        if (manglerBilder(u) && !(await bekreft('Bildene er ikke kommet. Godkjenn likevel?', `${mangelTekst(u)} Godkjenner du nå, blir PDF-en laget uten dem.`, 'Godkjenn likevel', 'Vent', { standardNei: true }))) return;
        e.target.disabled = true;
        try {
          await godkjenn(u, merknad.value.trim());
          vis('Skjemaet er godkjent.', { ms: 4000 });
          aapneSkjema(u.id); kontekst.tegn();
        } catch (f) {
          vis(f.status === 409 || f.kode === 'PT409' ? 'Skjemaet er endret av montøren. Se gjennom det på nytt og godkjenn igjen.' : feiltekst(f), { feil: true });
          e.target.disabled = false;
        }
      } }));
  } else if (skjemaStatus(u).kode === 'godkjenning') {
    handling.append(el('p', { klasse: 'liten', tekst: 'Skjema med avvik godkjennes av installatøren.' }));
  }
  // Uten Tripletex-knapp/-tekst er siste ledd null: DOM-ens append ville skrevet «null» (jobb 1173), så filtrer.
  handling.append(...[
    el('button', { type: 'button', klasse: 'knapp', 'data-test': 'skjema-pdf', tekst: 'Last ned PDF', onclick: () => gjor(async () => lastNed(new Blob([await lagSkjemaPdf(u)], { type: 'application/pdf' }), skjemaDok(u).filnavn)) }),
    kanSendesSkjema(u) && manglerBilder(u) && tripletexKoblet() ? el('span', { klasse: 'liten', 'data-test': 'venter-bilder', tekst: 'Venter på bilder før det kan sendes til Tripletex.' }) : kanSendesKomplett(u) ? sendKnapp(skjemaDok(u)) : u.status === 'levert' && tripletexKoblet() ? el('span', { klasse: 'liten', tekst: 'Kan sendes til Tripletex når det er godkjent.' }) : null].filter(Boolean));
  const mangel = manglerBilder(u) ? el('p', { klasse: 'feil', role: 'status', 'data-test': 'mangler-bilder', tekst: mangelTekst(u) }) : null;
  visPanel([
    el('h2', { tekst: u.tittel }),
    ...(mangel ? [mangel] : []),
    el('p', {}, statusBrikke(u), ' ', a ? el('span', { klasse: 'avvik', tekst: `${a} AVVIK` }) : el('span', { klasse: 'liten', tekst: 'Ingen avvik' })),
    info, handling, el('h3', { tekst: 'Punkter' }), el('ol', { klasse: 'punkter' }, ...punkter)]);
  document.querySelectorAll('.rad.valgt').forEach((r) => r.classList.remove('valgt'));
  document.querySelector(`.rad[data-skjema="${CSS.escape(id)}"]`)?.classList.add('valgt');
  if (lukketFor) $('panel').scrollTop = 0;
}

function mangelTekst(u) {
  const n = manglendeBilder(u); const m = manglendeKravBilder(u);
  return [n ? `${flertall(n, 'bilde er', 'bilder er')} ikke kommet fra telefonen ennå.` : null, m ? `${flertall(m, 'påkrevd bilde eller signatur', 'påkrevde bilder eller signaturer')} mangler.` : null].filter(Boolean).join(' ');
}

function punktVisning(u, p, nr) {
  const sv = svarFor(u, p.id);
  const t = punktType(p);
  const li = el('li', { 'data-punkt': p.id });
  li.append(el('div', { klasse: 'ptekst', tekst: p.tekst }));
  if (p.henvisning) li.append(el('div', { klasse: 'liten', tekst: p.henvisning }));
  if (t === '') {
    const s = sv?.svar;
    li.append(el('div', { klasse: `svar ${s ?? 'ingen'}`, 'data-svar': s ?? 'ingen', tekst: s === 'ok' ? 'OK' : s === 'avvik' ? 'AVVIK' : s === 'ikke_aktuelt' ? 'Ikke relevant' : 'Ikke svart' }));
  } else if (t === 'tekst' || t === 'tall') {
    li.append(el('div', { klasse: `svar ${sv?.kommentar ? 'tekst' : 'ingen'}`, tekst: sv?.kommentar || 'Ikke svart' }));
  } else if (!(sv?.bilder ?? []).length) {
    li.append(el('div', { klasse: 'svar ingen', tekst: t === 'signatur' ? 'Ikke signert' : 'Ikke svart' }));
  }
  if (sv?.kommentar && t !== 'tekst' && t !== 'tall') li.append(el('div', { klasse: `kommentar${sv.svar === 'avvik' ? ' avvik-tekst' : ''}`, tekst: sv.kommentar }));
  const bilder = (sv?.bilder ?? []).map((id) => lager.bilder.get(id)).filter((b) => b?.fil_sti && !b.slettet_tid);
  if (bilder.length) {
    li.append(el('div', { klasse: 'smaabilder' }, ...bilder.map((b) => el('button', { type: 'button', klasse: `smaabilde${t === 'signatur' ? ' signatur' : ''}`, 'aria-label': t === 'signatur' ? 'Signatur' : 'Bilde', onclick: () => visBilde(b.id) },
      bildeEl(b.miniatyr_sti || b.fil_sti, t === 'signatur' ? 'Signatur' : 'Bilde')))));
  } else if ((sv?.bilder ?? []).length) {
    li.append(el('div', { klasse: 'liten', tekst: 'Bildet er ikke kommet fra telefonen ennå.' }));
  }
  // «Bilde påkrevd» (jobb 1166): eldre apper krever ikke bildet, så kontoret ser det her før godkjenning.
  if (bildePakrevd(p) && !(sv?.bilder ?? []).length) li.append(el('div', { klasse: 'svar avvik', 'data-test': 'mangler-pakrevd-bilde', tekst: 'Påkrevd bilde mangler' }));
  else if (bildePakrevd(p)) li.append(el('div', { klasse: 'liten', tekst: 'Bilde påkrevd ✓' }));
  if (sv?.svart_av || sv?.enhet_tid) li.append(el('div', { klasse: 'liten', tekst: [navnPaa(sv.svart_av), tid(sv.enhet_tid)].filter(Boolean).join(' · ') }));
  return li;
}

// ---------------------------------------------------------------- panel: en mal

// B2 (jobb 1355): merknaden som er skrevet ved godkjenning, så det kan advares om, lagres og legges tilbake etter ny innlogging.
registrerUlagret('merknad', {
  hent: () => (aapentSkjema && $('s-merknad')?.value ? { id: aapentSkjema, tekst: $('s-merknad').value } : null),
  gjenopprett: (d) => { if (lager.utfyllinger.has(d.id)) { aapneSkjema(d.id); if ($('s-merknad')) $('s-merknad').value = d.tekst; } },
});

export function aapneMal(id) {
  const m = id ? lager.maler.get(id) : null;
  aapentSkjema = null;
  aapenMal = id ?? 'ny';
  const les = !kanLageMaler();
  let punkter = (m?.punkter ?? []).map((p) => ({ ...p }));
  if (!m) punkter = [{ id: crypto.randomUUID().toLowerCase(), tekst: '' }];
  const liste = el('ol', { klasse: 'malpunkter', 'data-test': 'mal-punkter' });
  const tegnPunkter = () => {
    liste.replaceChildren(...punkter.map((p, i) => {
      const tekst = el('input', { value: p.tekst ?? '', 'aria-label': `Punkt ${i + 1}`, placeholder: 'Hva skal sjekkes?', maxlength: '300', disabled: les, 'data-test': 'mal-punkt-tekst' });
      tekst.addEventListener('input', () => { p.tekst = tekst.value; });
      const type = el('select', { 'aria-label': `Type for punkt ${i + 1}`, disabled: les, 'data-test': 'mal-punkt-type' },
        ...PUNKTTYPER.map((t) => el('option', { value: t.kode, tekst: t.navn, selected: punktType(p) === t.kode })));
      type.addEventListener('change', () => { p.type = type.value || undefined; if (!type.value) delete p.type; });
      return el('li', {}, tekst, type, les ? null : el('span', { klasse: 'flytt' },
        el('button', { type: 'button', klasse: 'knapp liten-knapp', 'aria-label': 'Flytt opp', tekst: '↑', disabled: i === 0, onclick: () => { [punkter[i - 1], punkter[i]] = [punkter[i], punkter[i - 1]]; tegnPunkter(); } }),
        el('button', { type: 'button', klasse: 'knapp liten-knapp', 'aria-label': 'Flytt ned', tekst: '↓', disabled: i === punkter.length - 1, onclick: () => { [punkter[i + 1], punkter[i]] = [punkter[i], punkter[i + 1]]; tegnPunkter(); } }),
        el('button', { type: 'button', klasse: 'knapp liten-knapp fare', 'aria-label': 'Fjern punktet', tekst: '✕', onclick: () => { punkter.splice(i, 1); tegnPunkter(); } })));
    }));
  };
  tegnPunkter();
  const navn = el('input', { id: 'm-navn', value: m?.navn ?? '', maxlength: '120', required: true, disabled: les, placeholder: 'F.eks. Sluttkontroll bolig' });
  const beskr = el('textarea', { id: 'm-beskrivelse', maxlength: '1000', disabled: les }); beskr.value = m?.beskrivelse ?? '';
  const feil = el('p', { klasse: 'feil', hidden: true });
  const skjema = el('form', { autocomplete: 'off', onsubmit: async (e) => {
    e.preventDefault();
    const knapp = e.submitter ?? skjema.querySelector('button[type=submit]');
    knapp.disabled = true; feil.hidden = true;
    try {
      const r = await lagreMal({ id: m?.id ?? null, navn: navn.value, beskrivelse: beskr.value, punkter, versjon: m?.versjon ?? null, startmal: m?.startmal ?? null });
      vis(m ? 'Malen er lagret.' : 'Malen er laget. Montørene finner den i appen under Bedriftens maler.', { ms: 5000 });
      aapneMal(r.id); kontekst.tegn();
    } catch (f) {
      feil.textContent = f.status === 409 || f.kode === 'PT409' ? 'Malen er endret et annet sted. Lukk og åpne den på nytt.' : feiltekst(f);
      feil.hidden = false; knapp.disabled = false;
    }
  } },
    el('label', { for: 'm-navn', tekst: 'Navn' }), navn,
    el('label', { for: 'm-beskrivelse', tekst: 'Beskrivelse (valgfritt)' }), beskr,
    el('label', { tekst: 'Punkter' }), liste,
    les ? null : el('button', { type: 'button', klasse: 'lenke', 'data-test': 'mal-nytt-punkt', tekst: '+ Nytt punkt', onclick: () => {
      punkter.push({ id: crypto.randomUUID().toLowerCase(), tekst: '' }); tegnPunkter(); liste.lastElementChild?.querySelector('input')?.focus();
    } }),
    feil,
    el('div', { klasse: 'knapper' },
      les ? null : el('button', { type: 'submit', klasse: 'hoved', 'data-test': 'mal-lagre', tekst: 'Lagre mal' }),
      !les && m ? el('button', { type: 'button', klasse: 'knapp fare', tekst: 'Slett mal', onclick: async () => {
        if (!(await bekreft(`Slette malen «${m.navn}»?`, 'Skjema som allerede er fylt ut med malen, blir som de er. Malen forsvinner fra appen for alle i bedriften.', 'Slett'))) return;
        await gjor(async () => { await slettMal(m); lukkDokPanel(); kontekst.tegn(); vis('Malen er slettet.', { ms: 4000 }); });
      } }) : null));
  visPanel([el('h2', { tekst: m ? 'Skjemamal' : 'Ny skjemamal' }), skjema,
    el('p', { klasse: 'liten', tekst: 'Typer: OK/Avvik (montøren velger OK, Avvik eller Ikke relevant), tekst, tall, bilde og signatur. Endringer gjelder nye skjema; skjema som er fylt ut, har sin egen kopi.' })]);
  document.querySelectorAll('.rad.valgt').forEach((r) => r.classList.remove('valgt'));
  if (m) document.querySelector(`.rad[data-mal="${CSS.escape(m.id)}"]`)?.classList.add('valgt');
  if (!m) navn.focus();
}

// ---------------------------------------------------------------- ett bilde / en tegning med punktene

const SVG = 'http://www.w3.org/2000/svg';
function svgEl(tag, attr = {}, tekst = null) {
  const e = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attr)) e.setAttribute(k, String(v));
  if (tekst != null) e.textContent = tekst;
  return e;
}

/** Punktlaget for én side som SVG (koordinater 0–1 av siden slik den vises). */
function punktLag(data, side, b, h) {
  const svg = svgEl('svg', { viewBox: `0 0 ${b} ${h}`, class: 'punktlag', 'aria-hidden': 'true' });
  const r = Math.max(8, Math.min(60, Math.max(b, h) * 0.014));
  for (const s of lesPunkter(data)) {
    if (s.side !== side) continue;
    for (const p of s.punkter) {
      const x = p.x * b; const y = p.y * h; const farge = kursFarge(p.kurs);
      const g = svgEl('g', { 'data-symbol': p.symbol });
      if (p.symbol === 'tekst') {
        const t = (p.tekst || 'Tekst').slice(0, 60);
        g.append(svgEl('rect', { x: x - r * 0.3, y: y - r, width: t.length * r * 0.62 + r * 0.6, height: r * 2, rx: r * 0.35, fill: '#fff', stroke: farge, 'stroke-width': r * 0.14 }),
          svgEl('text', { x: x, y: y + r * 0.35, 'font-size': r, fill: '#000' }, t));
      } else {
        g.append(svgEl('circle', { cx: x, cy: y, r, fill: farge, stroke: '#fff', 'stroke-width': r * 0.12 }),
          svgEl('text', { x, y: y + r * 0.38, 'font-size': r * 1.05, 'font-weight': 700, 'text-anchor': 'middle', fill: '#fff' }, SYMBOLER[p.symbol]?.kort ?? '?'));
        if (p.kurs) g.append(svgEl('text', { x: x + r * 1.1, y: y - r * 0.7, 'font-size': r * 0.95, 'font-weight': 700, fill: farge, stroke: '#fff', 'stroke-width': r * 0.08 }, String(p.kurs)));
      }
      svg.append(g);
    }
  }
  return svg;
}

export async function visBilde(id) {
  const b = lager.bilder.get(id);
  if (!b) return;
  const d = $('dialog');
  const pdf = erPdf(b);
  const t = telling(b.data);
  const sider = lesPunkter(b.data).map((s) => s.side);
  const ramme = el('div', { klasse: 'tegning' });
  const img = bildeEl(pdf ? b.miniatyr_sti : b.fil_sti, pdf ? 'Tegning, side 1' : 'Bilde', 'stort');
  ramme.append(img);
  img.addEventListener('load', () => { if (t.total) ramme.append(punktLag(b.data, 0, img.naturalWidth, img.naturalHeight)); }, { once: true });
  const lukk = () => d.close();
  d.classList.add('stor');
  d.replaceChildren(...[
    el('div', { klasse: 'dialog-topp' }, el('h2', { tekst: bildeKommentar(b) || (pdf ? 'Tegning' : 'Bilde') }), el('button', { type: 'button', klasse: 'lenke', tekst: 'Lukk', onclick: lukk })),
    el('p', { klasse: 'liten', tekst: [bildeTid(b) ? tidKort(bildeTid(b)) : '', lager.kunder.get(b.kunde_id)?.navn].filter(Boolean).join(' · ') }),
    ramme,
    t.total ? el('div', { klasse: 'telling', 'data-test': 'telling' }, el('strong', { tekst: 'Telling: ' }), tellingTekst(t),
      pdf && sider.some((s) => s > 0) ? el('div', { klasse: 'liten', tekst: 'Side 1 vises her. Punkter på de andre sidene er med i tellingen; åpne tegningen i appen for å se dem.' }) : null) : null,
    el('div', { klasse: 'knapper' },
      el('button', { type: 'button', klasse: 'knapp', tekst: pdf ? 'Åpne PDF' : 'Åpne original', onclick: () => gjor(async () => {
        const f = await fil(b.fil_sti);
        // Bare PDF og bilder åpnes i en ny fane; alt annet lastes ned (aldri HTML/SVG i nettsidens opprinnelse).
        if (!/^(application\/pdf|image\/(jpeg|png|heic|webp))$/.test(f.type)) { lastNed(f, bildeDok(b).filnavn); return; }
        const u = URL.createObjectURL(f); window.open(u, '_blank', 'noopener'); setTimeout(() => URL.revokeObjectURL(u), 120_000);
      }) }),
      el('button', { type: 'button', klasse: 'knapp', tekst: 'Last ned', onclick: () => gjor(async () => { const dk = bildeDok(b); lastNed(await fil(b.fil_sti), `${dk.filnavn.replace(/\.[a-z0-9]+$/i, '')}.${b.fil_sti.split('.').pop()}`); }) }),
      sendKnapp(bildeDok(b), { stor: true })),
    !pdf && t.total ? el('p', { klasse: 'liten', tekst: 'Til Tripletex sendes bildet som PDF med punktene og tellingen.' }) : null].filter(Boolean));
  d.addEventListener('close', () => d.classList.remove('stor'), { once: true });
  if (!d.open) d.showModal();
}

