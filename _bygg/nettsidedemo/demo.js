// Skjemaet i demoen. Ingen server: det går rett fra nettleseren til henvendelsesdelen på TESTBASEN (offentlig nøkkel).
import { sjekk, kvitteringHtml, normTelefon, tjenesteNavn, egne, esc } from './felles.js';
import { tilVerktoy, sendVerktoy } from './verktoy.js';
import { nummer } from './hjelp.js';

const ENV = { VERKTOY_URL: 'https://aqrhxkmywxbwmqhcybng.supabase.co', VERKTOY_NOKKEL: 'sb_publishable_jFUPaqoUxYzP5qepC5hQ4Q_8Q_IaO7g' };
const oppsett = document.getElementById('oppsett');

for (const skjema of oppsett ? document.querySelectorAll('[data-skjema]') : []) {
  const o = JSON.parse(oppsett.textContent), kode = oppsett.dataset.kode;
  const melding = skjema.querySelector('[data-melding]'), knapp = skjema.querySelector('button[type=submit]'), knapptekst = knapp.textContent;
  let opptatt = false, id = crypto.randomUUID();
  const vis = (html) => { melding.innerHTML = html; melding.hidden = !html; if (html) { melding.focus({ preventScroll: true }); melding.scrollIntoView({ block: 'center' }); } };
  const merk = (feil) => {
    let forste;
    for (const s of skjema.querySelectorAll('.feil')) {
      const k = s.id.slice(2), i = skjema.elements.namedItem(k); s.textContent = feil[k] ?? ''; s.hidden = !feil[k];
      if (feil[k]) { i?.setAttribute?.('aria-invalid', 'true'); forste ??= i; } else i?.removeAttribute?.('aria-invalid');
    }
    return forste;
  };
  skjema.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (opptatt) return;
    const inn = Object.fromEntries(new FormData(skjema)), { verdier, feil } = sjekk(o, inn);
    merk({}); vis('');
    if (Object.keys(feil).length) { const f = merk(feil); vis('<p>Den er ikke sendt ennå. Se på det som er merket.</p>'); (f?.focus ? f : melding).focus(); return; }
    opptatt = true; knapp.setAttribute('aria-disabled', 'true'); knapp.textContent = 'Sender …';
    const v = { ...verdier, telefon: normTelefon(verdier.telefon), tjenesteNavn: tjenesteNavn(o, verdier.tjeneste), egneNavn: Object.fromEntries(egne(o).map((f) => [f.nokkel, f.navn])), side: inn.side || '/', fra: 'demo' };
    const svar = String(inn.ekstra_adresse_2 ?? '').trim() ? { avvist: 'søppel' } : await sendVerktoy(ENV, kode, id, tilVerktoy(v, null));
    if (svar.ok) {
      const boks = document.createElement('div'); boks.innerHTML = kvitteringHtml({ ...o, takk: 'Dette er en demo, så ingen ringer deg. Forespørselen ligger nå i testverktøyet vårt.' }, v, await nummer(id));
      boks.querySelector('[data-kvittering] > p:last-child').remove();
      skjema.replaceWith(boks); const k = boks.querySelector('[data-kvittering]'), del = boks.closest('.del-skjema');
      for (const x of del?.querySelectorAll('h2, .innhold > p') ?? []) if (!boks.contains(x)) x.hidden = true; // som i fabrikken
      document.title = `Vi har fått den. ${document.title}`; boks.querySelector('[data-fokus]').focus({ preventScroll: true }); k.scrollIntoView({ block: 'start' });
      return;
    }
    vis(`<p><strong>${esc('Den ble ikke sendt. Det du skrev, står fortsatt.')}</strong></p><p>${svar.igjen === 'svar 429' ? 'Demoen tar imot tre forespørsler om dagen fra samme nummer, og seks i timen til sammen. Prøv et annet nummer, eller vent en time.' : 'Sjekk nettet og prøv en gang til.'}</p>`);
    opptatt = false; knapp.removeAttribute('aria-disabled'); knapp.textContent = knapptekst;
  });
  knapp.disabled = false;
}
