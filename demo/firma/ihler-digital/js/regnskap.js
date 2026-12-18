// Regnskap (G4): Tripletex. Vises bare når delen er på for firmaet (og rollen har den). Lederen kobler til/fra; den som har
// delen med «endre» sender en ferdig avtale som ordre (én gang – serveren gir kvittering ved nytt forsøk).
// Nøklene fra Tripletex er aldri i nettleseren: koblingen går via serverfunksjonen <forstavelse>-tripletex.
import { $, el, vis as melding, feiltekst, bekreft, ikon } from './ui.js';
import { S, hentRegnskap, regnskapSendinger, kobleTilTripletex, fullforTripletex, kobleFraTripletex, sendTilTripletex } from './data.js';
import { datoKort } from './tid.js';

const SVAR = {
  koblet: 'Tripletex er koblet til.',
  avbrutt: 'Koblingen til Tripletex ble avbrutt.',
  utlopt: 'Koblingen tok for lang tid. Prøv igjen.',
  'start-i-appen': 'Start koblingen fra menyen (Tripletex).',
};

/** Etter innloggingen i Tripletex kommer brukeren tilbake med #regnskap=<resultat>, eller #regnskap=fullfor&state&code: da fullfører
 *  appen koblingen med brukerens egen innlogging (serveren godtar bare den som startet, jobb 1968). Gir true hvis det var en av dem. */
export function visTilbakemelding() {
  const f = new URLSearchParams(location.hash.slice(1));
  if (f.get('regnskap') === 'fullfor') {
    history.replaceState(history.state, '', location.pathname + location.search); // koden skal ikke bli stående i adressen eller historikken
    const state = f.get('state') ?? ''; const code = f.get('code') ?? '';
    melding('Kobler til Tripletex …', { ms: 8000 });
    fullforTripletex(state, code)
      .then(async () => { await hentRegnskap().catch(() => {}); melding(SVAR.koblet, { ms: 8000 }); })
      .catch((e) => melding(feiltekst(e), { feil: true, ms: 12000 }));
    return true;
  }
  const m = /^#regnskap=([a-z_-]+)$/.exec(location.hash);
  if (!m) return false;
  history.replaceState(history.state, '', location.pathname + location.search);
  melding(SVAR[m[1]] ?? 'Kunne ikke koble til Tripletex. Prøv igjen.', { feil: m[1] !== 'koblet', ms: 8000 });
  return true;
}

/** «Send til Tripletex» på en ferdig avtale (eller status «Sendt»). Tomt når delen er av, ikke koblet eller ikke lov. */
export function tripletexKnapp(avtale) {
  const r = S.regnskap;
  const boks = el('div', { klasse: 'tripletexboks', hidden: true });
  if (!r?.pa || !r.koblet || !avtale?.ferdig_tid) return boks;
  const status = el('span', { klasse: 'muted liten', role: 'status' });
  const knapp = r.kan_sende ? el('button', {
    type: 'button', klasse: 'knapp lys', 'data-tripletex': avtale.id,
    onclick: async () => {
      knapp.disabled = true; status.textContent = 'Sender …';
      try {
        const s = await sendTilTripletex(avtale.id);
        status.textContent = `Sendt til Tripletex (ordre ${s.tripletex_id}).`;
        knapp.hidden = true;
        melding(s.fra_for ? 'Ordren var allerede sendt.' : 'Ordren er sendt til Tripletex.');
      } catch (e) {
        status.textContent = '';
        melding(feiltekst(e), { feil: true, ms: 10000 });
      } finally { knapp.disabled = false; }
    },
  }, ikon('opplasting'), 'Send til Tripletex') : '';
  boks.append(knapp, status);
  boks.hidden = false;
  regnskapSendinger(avtale.id).then((l) => {
    const s = l[0];
    if (s?.status === 'sendt') { status.textContent = `Sendt til Tripletex ${datoKort(new Date(s.sendt_tid))} (ordre ${s.tripletex_id}).`; if (knapp) knapp.hidden = true; }
    else if (s?.status === 'feil') status.textContent = `Ikke sendt: ${s.feil}`;
  }).catch(() => {});
  return boks;
}

/** Dialogen fra menyen: status, og koble til/fra for lederen. */
export async function regnskapDialog() {
  const r = await hentRegnskap();
  const d = $('dialog-bekreft');
  const lukk = el('button', { type: 'button', klasse: 'knapp lys', tekst: 'Lukk', onclick: () => d.close() });
  const knapper = el('div', { klasse: 'knapper' });
  if (r.kan_koble && !r.koblet) {
    knapper.append(el('button', {
      type: 'button', klasse: 'knapp gronn', id: 'tt-koble',
      onclick: async (ev) => {
        ev.currentTarget.disabled = true;
        try { const { url } = await kobleTilTripletex(); location.href = url; } catch (e) { melding(feiltekst(e), { feil: true, ms: 10000 }); ev.currentTarget.disabled = false; }
      },
    }, 'Koble til Tripletex'));
  }
  if (r.kan_koble && r.koblet) {
    knapper.append(el('button', {
      type: 'button', klasse: 'knapp lys', id: 'tt-koble-fra', tekst: 'Koble fra',
      onclick: async () => {
        d.close();
        if (!await bekreft('Koble fra Tripletex?', 'Ordrer kan ikke sendes før en leder kobler til igjen.', 'Koble fra', 'Avbryt', { fare: true })) return;
        try { await kobleFraTripletex(); await hentRegnskap(); melding('Tripletex er koblet fra.'); } catch (e) { melding(feiltekst(e), { feil: true }); }
      },
    }));
  }
  knapper.append(lukk);
  const tekst = r.koblet ? `Koblet til ${r.selskap || 'Tripletex'}${r.koblet_tid ? ` siden ${datoKort(new Date(r.koblet_tid))}` : ''}. Ferdige avtaler kan sendes som ordre.`
    : r.status === 'avvist' ? 'Tripletex har avvist koblingen. En leder må koble til på nytt.'
      : r.kan_koble ? 'Ikke koblet. Du logger inn i Tripletex og godtar, så kommer du tilbake hit.' : 'Ikke koblet. En leder kobler til.';
  d.replaceChildren(el('h2', { tekst: 'Tripletex' }), el('p', { 'data-tt-status': r.koblet ? 'koblet' : 'ikke', tekst }), knapper);
  d.showModal();
}
