// Kundens side: åpner tilbudet fra lenken (t.html#nøkkel) uten innlogging, viser det og lar kunden trykke «Godta».
// Bare den offentlige nøkkelen brukes; serveren gir bare tilbudet som hører til nøkkelen (<rpc>kundetilbud).
// Ingenting lagres i nettleseren.
import { SERVER } from './config.js';
import { FIRMA } from './firma.js';
import { $, el, bekreft, vis as melding } from './ui.js';
import { visTilbud, arkData, pdfKnapp, kontaktBoks, belopFor } from './tilbudvis.js';
import { datoNorsk, klokkeOslo } from './tilbudlogikk.js';
import { brukTema, merke, folgSystemetsModus } from './tema.js';
import { temaVariabler } from './temalogikk.js';

let tema = null; // firmaets tema fra <rpc>kundetilbud (svaret på «Godta» har det ikke)
folgSystemetsModus();

const token = location.hash.replace(/^#/, '').trim().toLowerCase();

async function rpc(navn, p) {
  let r;
  try {
    r = await fetch(`${SERVER.url}/rest/v1/rpc/${FIRMA.rpc}${navn}`, {
      method: 'POST', cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer',
      headers: { apikey: SERVER.key, 'Content-Type': 'application/json' },
      body: JSON.stringify(p),
    });
  } catch { const e = new Error('Får ikke kontakt.'); e.nett = true; throw e; }
  const t = await r.text();
  const data = t ? JSON.parse(t) : null;
  if (!r.ok) { const e = new Error(data?.message ?? `HTTP ${r.status}`); e.kode = data?.code; throw e; }
  return data;
}

function vis(t) {
  const hoved = $('kunde');
  if (!t) {
    hoved.replaceChildren(el('div', { klasse: 'kort midtboks' }, el('h1', { tekst: 'Fant ikke tilbudet' }), el('p', { klasse: 'muted', tekst: 'Sjekk lenken, eller kontakt firmaet.' })));
    return;
  }
  document.title = `Tilbud ${t.nummer} – ${t.firma_navn}`;
  if ('tema' in t) { tema = t.tema; brukTema(tema); }
  if (t.tilgjengelig === false) { visUtilgjengelig(t); return; }
  const data = arkData(t, { lenke: location.href });
  let topp;
  let bunn = ''; // tilbud med mal er langt: «Godta» også nederst, etter prisene
  if (t.status === 'akseptert') {
    topp = el('div', { klasse: 'kvittering', id: 'godtatt' }, el('b', { tekst: '✓ Tilbudet er godtatt' }),
      // Nummer, sum og når (jobb 1658): kunden skal kunne se nøyaktig hva som ble godtatt, også senere fra samme lenke.
      el('span', { tekst: `Tilbud nr. ${t.nummer} på ${belopFor(t, t.sum_ore ?? 0)} inkl. mva. Godtatt ${datoNorsk(new Date(t.akseptert_tid).toLocaleDateString('sv-SE', { timeZone: 'Europe/Oslo' }))} ${klokkeOslo(t.akseptert_tid)}.` }),
      el('span', { tekst: `${t.firma_navn} tar kontakt for å avtale tid.` }),
      naKontakt(t.firma_kontakt));
  } else if (t.utlopt) {
    topp = el('div', { klasse: 'varsel', tekst: `Tilbudet gikk ut ${datoNorsk(t.gyldig_til)}. Kontakt ${t.firma_navn} for et nytt.` });
  } else {
    const godta = async (ev) => {
        const knapp = ev.currentTarget;
        // Nummer og sum står i spørsmålet (jobb 1408, B3), så kunden ser hva som godtas.
        if (!await bekreft('Godta tilbudet?', `Tilbud nr. ${t.nummer} på ${belopFor(t, t.sum_ore ?? 0)} inkl. mva. ${t.firma_navn} tar kontakt for å avtale tid.`, 'Godta', 'Avbryt', t.vilkar ? { avkryss: 'Jeg har lest vilkårene' } : {})) return;
        for (const k of document.querySelectorAll('[data-godta]')) k.disabled = true;
        try { vis(await rpc('godta_tilbud', { p_token: token })); } catch (e) {
          if (e.message === 'tilbudet er trukket tilbake') { vis({ ...t, status: 'trukket', tilgjengelig: false }); return; }
          // Svaret kan ha blitt borte selv om «Godta» kom fram (jobb 1403, B7): hent tilbudet på nytt før kunden får feil.
          const fersk = await rpc('kundetilbud', { p_token: token }).catch(() => null);
          if (fersk?.status === 'akseptert') { vis(fersk); return; }
          const nett = !!e.nett;
          melding(e.message === 'tilbudet er utløpt' ? 'Tilbudet er utløpt.'
            : nett ? 'Får ikke kontakt. Sjekk nettet og trykk «Godta tilbudet» igjen.' : 'Det gikk ikke. Prøv igjen.', { feil: true });
          for (const k of document.querySelectorAll('[data-godta]')) k.disabled = false;
          knapp.focus?.();
        }
    };
    topp = el('button', { type: 'button', klasse: 'knapp gul stor-knapp', id: 'godta', 'data-godta': '', tekst: 'Godta tilbudet', onclick: godta });
    if (t.innhold) bunn = el('button', { type: 'button', klasse: 'knapp gul stor-knapp', id: 'godta-nederst', 'data-godta': '', tekst: 'Godta tilbudet', onclick: godta });
  }
  hoved.replaceChildren(
    ...kundetopp(t),
    topp,
    visTilbud(data),
    bunn,
    el('div', { klasse: 'handlinger' }, pdfKnapp(data, { tekst: 'Last ned PDF' })));
}

/** «Spørsmål? Ring 32 08 00 00 eller skriv til post@…» i kvitteringen (jobb 1783): uten kontaktinfo ingenting. */
function naKontakt(k) {
  const s = (v) => (typeof v === 'string' ? v.trim() : '');
  const tlf = s(k?.telefon); const epost = s(k?.epost);
  if (!tlf && !epost) return '';
  return el('span', { 'data-na-kontakt': '' }, 'Spørsmål? ',
    tlf ? ['Ring ', el('a', { href: `tel:${tlf.replace(/[^0-9+]/g, '')}`, tekst: tlf })] : '',
    tlf && epost ? ' eller skriv til ' : (epost ? 'Skriv til ' : ''),
    epost ? el('a', { href: `mailto:${epost}`, tekst: epost }) : '', '.');
}

/** Firmaets merke øverst (og testmerket på testbasen). Tilbud med mal har firmaets egen topp med logo i dokumentet (jobb 1644). */
const kundetopp = (t) => [
  t.innhold && t.tilgjengelig !== false ? '' : el('div', { klasse: 'kundetopp' }, ...(temaVariabler(tema).logo ? merke(tema, { bakgrunn: 'mork', under: t.firma_navn }) : merke(null, { bakgrunn: 'mork', reserveNavn: t.firma_navn ?? 'Tilbud' }))),
  SERVER.test ? el('p', { klasse: 'testmerke', tekst: 'Testbasen – bare oppdiktede data' }) : '',
];

/** Trukket tilbud, eller lenken er for gammel: bare firmanavn og tilbudsnummer (serveren gir ikke mer). */
function visUtilgjengelig(t) {
  const trukket = t.status === 'trukket';
  $('kunde').replaceChildren(
    ...kundetopp(t),
    el('div', { klasse: 'kort midtboks', id: trukket ? 'trukket' : 'utilgjengelig' },
      el('h1', { tekst: `Tilbud ${t.nummer}` }),
      el('p', { tekst: trukket ? 'Tilbudet er trukket tilbake.' : 'Tilbudet er ikke lenger tilgjengelig.' }),
      el('p', { klasse: 'muted', tekst: `Ta kontakt med ${t.firma_navn}.` }),
      kontaktBoks(null, t.firma_kontakt)));
}

(async () => {
  let t = null;
  try { t = /^[0-9a-f]{64}$/.test(token) ? await rpc('kundetilbud', { p_token: token }) : null; } catch (e) {
    $('kunde').replaceChildren(el('div', { klasse: 'kort midtboks' }, el('h1', { tekst: 'Får ikke kontakt' }),
      el('button', { type: 'button', klasse: 'knapp gul', tekst: 'Prøv igjen', onclick: () => location.reload() })));
    console.error(e);
    return;
  }
  vis(t);
  // «Åpnet» merkes når siden faktisk vises (ikke når en SMS-/chat-app lager forhåndsvisning av lenken).
  if (t?.status === 'sendt' && t.tilgjengelig !== false) rpc('merk_apnet', { p_token: token }).catch(() => {});
})();
