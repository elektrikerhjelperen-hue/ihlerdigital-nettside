// Skjemaet for publikum (h.html#<kode>, jobb 1657): «Hva gjelder det?», navn, telefon og en valgfri linje. Uten innlogging.
// Serveren gir bare firmanavn og utseende for koden (<rpc>henvendelse_side) og tar imot én henvendelse (<rpc>send_henvendelse);
// den gir aldri noe tilbake om kunder. Ingenting lagres i nettleseren. Nytt trykk etter nettbrudd bruker samme id (ingen dobbel).
import { SERVER } from './config.js';
import { FIRMA } from './firma.js';
import { $, el } from './ui.js';
import { brukTema, merke, folgSystemetsModus } from './tema.js';
import { temaVariabler } from './temalogikk.js';
import { HVA, oppsett, sjekk, sjekkEgne, egneTilServer, takkTekster, normTelefon, visTelefon } from './henvendelselogikk.js';

folgSystemetsModus();
const O = oppsett(FIRMA.henvendelse);
// #<kode>, eller #<kode>/<telefon> når SMS-en ved tapt anrop legger inn nummeret til den som ringte (fylles ut, kan rettes).
const [kode, tlfFraLenke = ''] = decodeURIComponent(location.hash.replace(/^#/, '')).trim().toLowerCase().split('/');
let tema = null;
let firmanavn = FIRMA.navn;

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
  let data = null; try { data = t ? JSON.parse(t) : null; } catch { data = null; }
  if (!r.ok) { const e = new Error(data?.message ?? `HTTP ${r.status}`); e.kode = data?.code; e.status = r.status; throw e; }
  return data;
}

const topp = () => [
  el('div', { klasse: 'kundetopp' }, ...(temaVariabler(tema).logo ? merke(tema, { bakgrunn: 'mork', under: firmanavn }) : merke(null, { bakgrunn: 'mork', reserveNavn: firmanavn }))),
  SERVER.test ? el('p', { klasse: 'testmerke', tekst: 'Testbasen – bare oppdiktede data' }) : '',
];

function boks(tittel, tekst, ...mer) {
  $('henvendelse').replaceChildren(...topp(), el('div', { klasse: 'hv-boks' }, el('h1', { tekst: tittel }), tekst ? el('p', { tekst }) : '', ...mer));
}

function visSkjema() {
  const id = crypto.randomUUID(); // samme id ved nytt trykk: serveren lager aldri to
  let hva = null;
  const feilEl = {};
  const feilP = (n) => (feilEl[n] = el('p', { klasse: 'feiltekst', id: `hv-feil-${n}`, role: 'alert', hidden: true }));
  const valg = el('div', { klasse: 'hv-valg', role: 'radiogroup', 'aria-labelledby': 'hv-hva-tittel', 'aria-describedby': 'hv-feil-hva' });
  const tegnValg = () => valg.replaceChildren(...HVA.map((k) => el('button', {
    type: 'button', role: 'radio', 'aria-checked': String(k === hva), 'data-hva': k, tekst: O.valg[k],
    onclick: () => { hva = k; tegnValg(); vis('hva', null); valg.querySelector(`[data-hva="${k}"]`)?.focus(); },
  })));
  tegnValg();
  const navn = el('input', { id: 'hv-navn', name: 'navn', autocomplete: 'name', maxlength: 100, required: true, 'aria-describedby': 'hv-feil-navn' });
  const telefon = el('input', { id: 'hv-telefon', name: 'telefon', type: 'tel', inputmode: 'tel', autocomplete: 'tel', maxlength: 20, required: true, 'aria-describedby': 'hv-feil-telefon' });
  if (normTelefon(tlfFraLenke)) telefon.value = visTelefon(normTelefon(tlfFraLenke));
  const tekst = el('textarea', { id: 'hv-tekst', name: 'tekst', rows: 3, maxlength: 1000, autocomplete: 'street-address', 'aria-describedby': 'hv-feil-tekst' });
  // Honningfelt: usynlig for folk (og skjermlesere), roboter fyller det ut.
  const nettside = el('input', { id: 'hv-nettside', name: 'nettside', tabindex: '-1', autocomplete: 'off' });
  // Firmaets egne felt (jobb 2020): tekst, valg eller tall, alle valgfrie.
  const egneEl = {};
  const egneRader = O.felt.map((f) => {
    const id = `hv-egen-${f.nokkel}`;
    const hjelp = f.hjelp ? el('span', { klasse: 'hv-valgfritt', id: `${id}-hjelp`, tekst: f.hjelp }) : null;
    const beskr = [hjelp ? `${id}-hjelp` : '', `hv-feil-egen-${f.nokkel}`].filter(Boolean).join(' ');
    const inn = f.type === 'valg'
      ? el('select', { id, name: f.nokkel, 'aria-describedby': beskr }, el('option', { value: '', tekst: '' }), ...f.valg.map((v) => el('option', { value: v, tekst: v })))
      : el('input', { id, name: f.nokkel, 'aria-describedby': beskr, ...(f.type === 'tall' ? { type: 'text', inputmode: 'decimal' } : { maxlength: f.maks ?? 200 }) });
    egneEl[f.nokkel] = inn;
    feilP(`egen-${f.nokkel}`);
    return [el('label', { for: id }, `${f.navn} `, el('span', { klasse: 'hv-valgfritt', tekst: '(valgfritt)' })), hjelp ?? '', inn, feilEl[`egen-${f.nokkel}`]];
  });
  const sendFeil = el('p', { klasse: 'feiltekst', id: 'hv-sendfeil', role: 'alert', hidden: true });
  const felt = { navn, telefon, tekst };
  const vis = (n, t) => { const p = feilEl[n]; if (!p) return; p.textContent = t ?? ''; p.hidden = !t; (felt[n] ?? egneEl[n.replace(/^egen-/, '')])?.setAttribute('aria-invalid', String(!!t)); };

  const form = el('form', { id: 'hv-skjema', novalidate: true, onsubmit: async (ev) => {
    ev.preventDefault();
    sendFeil.hidden = true;
    const f = { hva, navn: navn.value, telefon: telefon.value, tekst: tekst.value };
    const verdier = Object.fromEntries(O.felt.map((x) => [x.nokkel, egneEl[x.nokkel].value]));
    const feil = { ...sjekk(f) };
    for (const [k, m] of Object.entries(sjekkEgne(O.felt, verdier))) feil[`egen-${k}`] = m;
    const rekkefolge = ['hva', 'navn', 'telefon', 'tekst', ...O.felt.map((x) => `egen-${x.nokkel}`)];
    for (const n of rekkefolge) vis(n, feil[n]);
    const forste = rekkefolge.find((n) => feil[n]);
    if (forste) {
      const m = forste === 'hva' ? valg : forste.startsWith('egen-') ? egneEl[forste.slice(5)] : felt[forste];
      m.scrollIntoView?.({ block: 'center' });
      (forste === 'hva' ? valg.querySelector('button') : m).focus?.();
      return;
    }
    try {
      const svar = await rpc('send_henvendelse', { p_kode: kode, p_id: id, p_felt: { ...f, egne: egneTilServer(O.felt, verdier), nettside: nettside.value } });
      if (svar?.ok === false) { sendFeil.textContent = 'Skjemaet er ikke i bruk lenger.'; sendFeil.hidden = false; return; }
      visTakk(hva);
    } catch (e) {
      sendFeil.textContent = e.nett ? 'Får ikke kontakt. Sjekk nettet og trykk «Send» igjen. Det du skrev, står.'
        : e.kode === 'PT429' ? e.message.replace(/^./, (c) => c.toUpperCase())
        : e.status === 429 ? 'For mange meldinger akkurat nå. Prøv igjen om en time.'
        : e.kode === '22023' ? e.message
        : 'Det gikk ikke å sende. Prøv igjen om litt.';
      sendFeil.hidden = false;
      sendFeil.scrollIntoView?.({ block: 'center' });
    }
  } },
  el('h2', { id: 'hv-hva-tittel', tekst: 'Hva gjelder det?' }), valg, feilP('hva'),
  el('label', { for: 'hv-navn', tekst: 'Navn' }), navn, feilP('navn'),
  el('label', { for: 'hv-telefon', tekst: 'Telefon' }), telefon, feilP('telefon'),
  el('label', { for: 'hv-tekst' }, 'Adresse eller kort om saken ', el('span', { klasse: 'hv-valgfritt', tekst: '(valgfritt)' })), tekst, feilP('tekst'),
  ...egneRader.flat(),
  el('div', { klasse: 'hv-hp', 'aria-hidden': 'true' }, el('label', { for: 'hv-nettside', tekst: 'Nettside (la stå tomt)' }), nettside),
  sendFeil,
  el('button', { type: 'submit', klasse: 'knapp gul stor-knapp', id: 'hv-send', tekst: 'Send' }),
  el('p', { klasse: 'hv-personvern' },
    `Det du skriver her, går bare til ${firmanavn} og brukes til å ta kontakt med deg om saken. `,
    O.personvern_url ? el('a', { href: O.personvern_url, rel: 'noopener', target: '_blank', tekst: 'Personvern' }) : 'Vi deler det ikke med andre.'));

  $('henvendelse').replaceChildren(...topp(), el('div', { klasse: 'hv-boks' }, el('h1', { tekst: 'Skriv til oss' }), O.ingress ? el('p', { klasse: 'hv-ingress', tekst: O.ingress }) : '', form));
}

function visTakk(hva) {
  const [takk, ...mer] = takkTekster(hva, O);
  boks('Takk', takk, ...mer.map((t) => el('p', { klasse: 'hv-annet', id: 'hv-annet-svar', tekst: t })));
  $('henvendelse').querySelector('h1')?.setAttribute('tabindex', '-1');
  $('henvendelse').querySelector('h1')?.focus();
  window.scrollTo?.(0, 0);
}

(async () => {
  let s = null;
  try { s = /^[a-z2-9]{10}$/.test(kode) ? await rpc('henvendelse_side', { p_kode: kode }) : null; } catch (e) {
    boks('Får ikke kontakt', e.kode === 'PT429' ? 'For mange forsøk. Prøv igjen senere.' : 'Sjekk nettet og prøv igjen.',
      el('button', { type: 'button', klasse: 'knapp gul', tekst: 'Prøv igjen', onclick: () => location.reload() }));
    return;
  }
  if (!s) { boks('Fant ikke skjemaet', 'Sjekk lenken. Skjemaet kan også være tatt bort.'); return; }
  firmanavn = s.firma ?? firmanavn;
  tema = s.tema ?? null;
  if (tema) brukTema(tema);
  document.title = `Kontakt ${firmanavn}`;
  visSkjema();
})();
