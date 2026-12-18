// Kundens dokumentasjonsside (jobb 2022): åpner d.html#nøkkel uten innlogging, viser sluttkontrollen og bildene kontoret har valgt,
// og lager PDF-en i nettleseren. Serveren gir bare det som hører til nøkkelen (<rpc>kundedokumentasjon); bildene hentes ett og ett fra
// bildelageret (lesepolicyen slipper bare gjennom de valgte filene på en aktiv lenke). Ingenting lagres i nettleseren.
import { SERVER } from './config.js';
import { FIRMA } from './firma.js';
import { $, el, vis as melding } from './ui.js';
import { kontaktBoks } from './tilbudvis.js';
import { datoNorsk } from './tilbudlogikk.js';
import { brukTema, merke, folgSystemetsModus, pdfUtseende } from './tema.js';
import { temaVariabler } from './temalogikk.js';
import { sjekklistePdf } from './pdf.js';
import { pdfJpeg } from './bildepdf.js';
import { nokkelFra, dokPdfData, dokFilnavn } from './dokumentlogikk.js';
import { osloDag } from './sjekklogikk.js';
import { utforerNavn } from './typer.js';

folgSystemetsModus();
const token = nokkelFra(location.hash);
let tema = null;

async function rpc(navn, p) {
  let r;
  try {
    r = await fetch(`${SERVER.url}/rest/v1/rpc/${FIRMA.rpc}${navn}`, {
      method: 'POST', cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer',
      headers: { apikey: SERVER.key, 'Content-Type': 'application/json' }, body: JSON.stringify(p),
    });
  } catch { const e = new Error('Får ikke kontakt.'); e.nett = true; throw e; }
  const t = await r.text();
  const data = t ? JSON.parse(t) : null;
  if (!r.ok) throw new Error(data?.message ?? `HTTP ${r.status}`);
  return data;
}

/** Ett bilde fra bildelageret (uten innlogging). Blob eller null. */
async function hentBilde(sti) {
  try {
    const r = await fetch(`${SERVER.url}/storage/v1/object/authenticated/${FIRMA.botte}/${sti.split('/').map(encodeURIComponent).join('/')}`, {
      cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', headers: { apikey: SERVER.key },
    });
    return r.ok ? await r.blob() : null;
  } catch { return null; }
}

const topp = (d) => [
  el('div', { klasse: 'kundetopp' }, ...(temaVariabler(tema).logo ? merke(tema, { bakgrunn: 'mork', under: d.firma_navn }) : merke(null, { bakgrunn: 'mork', reserveNavn: d.firma_navn ?? 'Dokumentasjon' }))),
  SERVER.test ? el('p', { klasse: 'testmerke', tekst: 'Testbasen – bare oppdiktede data' }) : '',
];

function ikkeFunnet(tittel, tekst) {
  $('dok').replaceChildren(el('div', { klasse: 'kort midtboks', id: 'dok-finnes-ikke' }, el('h1', { tekst: tittel }), el('p', { klasse: 'muted', tekst })));
}

function visUtilgjengelig(d) {
  $('dok').replaceChildren(...topp(d),
    el('div', { klasse: 'kort midtboks', id: 'dok-trukket' },
      el('h1', { tekst: 'Dokumentasjonen er ikke tilgjengelig' }),
      el('p', { tekst: 'Lenka er trukket tilbake eller ikke lenger i bruk.' }),
      el('p', { klasse: 'muted', tekst: `Ta kontakt med ${d.firma_navn ?? 'firmaet'} hvis du trenger den.` }),
      kontaktBoks(null, d.firma_kontakt)));
}

function vis(d) {
  document.title = `${d.tittel || 'Dokumentasjon'} – ${d.firma_navn}`;
  if (d.tema) { tema = d.tema; brukTema(tema); }
  if (d.tilgjengelig === false) { visUtilgjengelig(d); return; }
  const adresse = [d.kunde_adresse, [d.kunde_postnr, d.kunde_poststed].filter(Boolean).join(' ')].filter(Boolean).join(', ');
  const dato = osloDag(d.dato);
  const felt = (d.felt ?? []).filter((f) => String(f.verdi ?? '').trim());
  const bilder = d.bilder ?? [];
  // Bildene hentes én gang og gjøres ett og ett om til en mindre JPEG (høyst 1200 px): originalene fra telefonen kan være 12 MP, og
  // 12 slike tegnet samtidig tar for mye minne på en telefon. Både visningen og PDF-en bruker den mindre utgaven.
  const imgs = bilder.map((b, i) => el('img', { alt: b.tekst || `Bilde ${i + 1}`, width: b.bredde, height: b.hoyde }));
  const blobs = [];
  let kjede = Promise.resolve();
  for (const [i, b] of bilder.entries()) {
    blobs[i] = kjede = kjede.then(async () => {
      const bl = await hentBilde(b.sti);
      const liten = bl ? await pdfJpeg(bl, 1200).catch(() => null) : null;
      const ut = liten ? new Blob([liten.data], { type: 'image/jpeg' }) : null;
      if (ut) imgs[i].src = URL.createObjectURL(ut); else imgs[i].closest('figure')?.classList.add('mangler');
      return ut;
    });
  }
  const bildeRuter = bilder.map((b, i) => el('figure', { klasse: 'dok-bilde' }, imgs[i], b.tekst ? el('figcaption', { tekst: b.tekst }) : ''));
  const pdfKnapp = el('button', { type: 'button', klasse: 'knapp gul stor-knapp', id: 'dok-pdf', tekst: 'Last ned PDF', onclick: async () => {
    pdfKnapp.disabled = true; pdfKnapp.textContent = 'Lager PDF …';
    try {
      const jpg = [];
      for (let i = 0; i < bilder.length; i++) { // ett og ett, så minnet holdes lite på telefonen
        const bl = await blobs[i];
        const j = bl ? await pdfJpeg(bl).catch(() => null) : null;
        if (j) jpg.push({ ...j, tekst: bilder[i].tekst ?? '' });
      }
      const url = URL.createObjectURL(new Blob([sjekklistePdf(dokPdfData(d, jpg), pdfUtseende())], { type: 'application/pdf' }));
      const a = el('a', { href: url, download: dokFilnavn(d), target: '_blank', rel: 'noopener' });
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) { console.error(e); melding('Fikk ikke laget PDF-en. Prøv igjen.', { feil: true }); }
    pdfKnapp.disabled = false; pdfKnapp.textContent = 'Last ned PDF';
  } });
  // «Last ned PDF» står øverst: med mange bilder er bunnen langt nede på telefonen.
  $('dok').replaceChildren(...topp(d),
    el('div', { klasse: 'handlinger' }, pdfKnapp),
    el('article', { klasse: 'kort dok-ark' },
      el('h1', { tekst: d.tittel || 'Sluttkontroll' }),
      el('p', { klasse: 'dok-kunde' }, el('b', { tekst: d.kunde_navn ?? '' }), adresse ? el('span', { tekst: adresse }) : ''),
      el('p', { klasse: 'muted', tekst: [dato && `Dato ${datoNorsk(dato)}`, d.utforer && `${utforerNavn()}: ${d.utforer}`].filter(Boolean).join(' · ') }),
      d.hoppet_over ? el('div', { klasse: 'varsel', id: 'dok-begrunnelse' },
        el('b', { tekst: (d.punkter ?? []).some((p) => p.ok) ? 'Ikke alle punktene er krysset av.' : 'Kontrollen ble hoppet over.' }), el('p', { tekst: d.begrunnelse ?? '' })) : '',
      (d.punkter ?? []).length ? el('section', {}, el('h2', { tekst: 'Kontrollpunkter' }),
        el('ul', { klasse: 'dok-punkter' }, ...(d.punkter ?? []).map((p) => el('li', { klasse: p.ok ? 'ok' : 'ikke' },
          el('span', { klasse: 'merke', 'aria-hidden': 'true', tekst: p.ok ? '✓' : '–' }), el('span', { tekst: p.tekst }),
          el('span', { klasse: 'status', tekst: p.ok ? 'OK' : 'Ikke krysset av' }))))) : '',
      felt.length ? el('section', {}, el('h2', { tekst: 'Målinger og opplysninger' }),
        el('dl', { klasse: 'dok-felt' }, ...felt.flatMap((f) => [el('dt', { tekst: f.navn }), el('dd', { tekst: `${f.verdi}${f.enhet ? ` ${f.enhet}` : ''}` })]))) : '',
      d.notat ? el('section', {}, el('h2', { tekst: 'Merknad' }), el('p', { klasse: 'dok-notat', tekst: d.notat })) : '',
      bilder.length ? el('section', {}, el('h2', { tekst: 'Bilder' }), el('div', { klasse: 'dok-bilder', id: 'dok-bilder' }, ...bildeRuter)) : ''),
    kontaktBoks(d.firma_navn, d.firma_kontakt));
}

(async () => {
  if (!token) { ikkeFunnet('Fant ikke dokumentasjonen', 'Sjekk lenken, eller kontakt firmaet.'); return; }
  let d = null;
  try { d = await rpc('kundedokumentasjon', { p_token: token }); } catch (e) {
    $('dok').replaceChildren(el('div', { klasse: 'kort midtboks' }, el('h1', { tekst: 'Får ikke kontakt' }),
      el('button', { type: 'button', klasse: 'knapp gul', tekst: 'Prøv igjen', onclick: () => location.reload() })));
    console.error(e);
    return;
  }
  if (!d) { ikkeFunnet('Fant ikke dokumentasjonen', 'Sjekk lenken, eller kontakt firmaet.'); return; }
  vis(d);
})();
