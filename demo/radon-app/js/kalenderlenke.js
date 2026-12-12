// Kalenderabonnement (jobb 1593): den ansatte legger jobbene sine inn i sin egen kalender med en privat lenke (iCalendar).
// Lenka vises bare rett etter «Lag lenke» (serveren har bare en sjekksum av den), og den lagres aldri i nettleseren.
// Lederen velger hva lenkene viser: jobbtype, tid og poststed (standard) eller også kundens navn og adresse.
// Bare når delen «kalenderabonnement» er på for firmaet (av som standard).
import { $, el, vis as melding, feiltekst, bekreft } from './ui.js';
import { S, hentKalenderlenke, nyKalenderlenke, stoppKalenderlenke, lagreKalenderabo } from './data.js';
import { SERVER } from './config.js';
import { FIRMA } from './firma.js';

export const kalenderlenkePa = () => S.firma?.oppsett?.moduler?.kalenderabonnement === true;

/** https-adressen kalenderprogrammet henter: <server>/functions/v1/<forstavelse>-kalender/<nøkkel>.ics */
export function abonnementsadresse(server, rpc, nokkel) {
  if (!/^[0-9a-f]{64}$/.test(String(nokkel))) throw new Error('ugyldig lenke');
  return `${String(server).replace(/\/+$/, '')}/functions/v1/${String(rpc).replace(/_$/, '').replaceAll('_', '-')}-kalender/${nokkel}.ics`;
}
/** webcal:// åpner kalenderappen (iPhone, Mac, Outlook) med abonnementet klart. */
export const webcal = (https) => https.replace(/^https?:\/\//, 'webcal://');
/** Google Kalender på nett: legg til fra adresse. */
export const googleLenke = (https) => `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal(https))}`;

const dato = (iso) => { const d = new Date(iso); const o = { timeZone: 'Europe/Oslo' }; return `${d.toLocaleDateString('nb-NO', { ...o, day: 'numeric', month: 'short' })}\u00a0kl.\u00a0${d.toLocaleTimeString('nb-NO', { ...o, hour: '2-digit', minute: '2-digit' })}`; };
const INNLEDNING = 'Se jobbene dine i kalenderen på telefonen.';
const FORSINKELSE = 'Google og Apple henter endringer selv, ofte med noen timers forsinkelse. Det som står i appen, gjelder.';

function lederdel(status, tegnPaNytt) {
  const valg = (verdi, tittel, under) => el('label', { klasse: 'kalabo-valg' },
    el('input', {
      type: 'radio', name: 'kalabo-innhold', value: verdi, checked: status.innhold === verdi,
      onchange: async () => {
        try { status.innhold = await lagreKalenderabo(verdi); melding('Lagret.'); } catch (e) { melding(feiltekst(e), { feil: true }); }
        tegnPaNytt();
      },
    }),
    el('span', {}, el('b', { tekst: tittel }), el('span', { klasse: 'muted liten', tekst: under })));
  return el('div', { klasse: 'kalabo-leder' },
    el('h3', { tekst: 'Hva de ansattes kalender viser' }),
    el('p', { klasse: 'muted liten', tekst: 'Gjelder alle i firmaet.' }),
    valg('enkel', 'Jobbtype, tid og poststed', 'For eksempel «Jobb: Service» i Fredrikstad.'),
    valg('full', 'Også kundens navn og adresse', 'Google eller Apple får da se kundens navn og adresse.'),
    el('p', { klasse: 'muted liten', tekst: 'Telefon, e-post, priser og notater kommer aldri med.' }));
}

/** Dialogen fra menyen. */
export async function kalenderlenkeDialog() {
  const d = $('dialog-kalenderlenke');
  if (!d) return;
  const status = await hentKalenderlenke();
  let nokkel = null; // bare i minnet, bare mens dialogen er åpen

  const tegn = () => {
    const deler = [el('h2', { tekst: 'Jobbene i min kalender' }), el('p', { tekst: INNLEDNING })];
    if (!status.pa) {
      deler.push(el('p', { tekst: 'Dette er ikke slått på for firmaet.' }));
    } else if (nokkel) {
      const https = abonnementsadresse(SERVER.url, FIRMA.rpc, nokkel);
      deler.push(
        el('div', { klasse: 'kalabo-knapper' },
          el('a', { klasse: 'knapp gul hoved', href: webcal(https), id: 'kalabo-legg-til', tekst: 'Legg til i min kalender' }),
          el('a', { klasse: 'knapp lys', href: googleLenke(https), target: '_blank', rel: 'noopener noreferrer', tekst: 'Legg til i Google Kalender' }),
          el('button', {
            type: 'button', klasse: 'knapp lys', id: 'kalabo-kopier', tekst: 'Kopier lenke',
            onclick: () => navigator.clipboard?.writeText(https).then(() => melding('Lenka er kopiert.'), () => {}),
          })),
        el('p', { tekst: 'Åpner ikke kalenderen seg? Trykk «Kopier lenke» og lim den inn: i Google Kalender på PC under «Andre kalendere» → «Fra nettadresse», på iPhone under Kalenderkontoer → Legg til konto → Annet → «Legg til abonnert kalender».' }),
        el('p', { klasse: 'kalabo-viktig', tekst: 'Lenka vises bare nå. Lukker du før den er lagt inn, må du lage en ny. Ikke del den: den som har lenka, ser jobbene dine.' }),
        el('details', { klasse: 'kalabo-vis' }, el('summary', { tekst: 'Vis lenka' }), el('code', { klasse: 'kalabo-adresse', id: 'kalabo-adresse', tekst: https })));
    } else if (status.lenke) {
      deler.push(el('p', { tekst: status.lenke.sist_hentet ? `Kalenderen din henter jobbene. Sist hentet ${dato(status.lenke.sist_hentet)}.` : 'Du har en lenke, men kalenderen har ikke hentet den ennå.' }));
    } else {
      deler.push(el('p', { klasse: 'liten', tekst: 'Du har ingen lenke ennå.' }));
    }
    if (status.pa) {
      const har = !!(nokkel || status.lenke);
      deler.push(el('div', { klasse: har ? 'kalabo-knapper kalabo-endre' : 'kalabo-knapper' },
        el('button', {
          type: 'button', klasse: har ? 'knapp lys' : 'knapp gul hoved', id: 'kalabo-ny', tekst: har ? 'Lag ny lenke' : 'Lag lenke',
          onclick: async () => {
            if (har && !(await bekreft('Lag ny lenke?', 'Den gamle lenka slutter å virke med en gang. Du må legge den nye inn i kalenderen.', 'Lag ny lenke'))) return;
            try { nokkel = await nyKalenderlenke(); status.lenke = { laget: new Date().toISOString(), sist_hentet: null }; } catch (e) { melding(feiltekst(e), { feil: true }); }
            tegn();
          },
        }),
        har ? el('button', {
          type: 'button', klasse: 'knapp lys', id: 'kalabo-stopp', tekst: 'Slå av lenka',
          onclick: async () => {
            if (!(await bekreft('Slå av lenka?', 'Kalenderen din slutter å få nye jobber. Du kan lage en ny lenke senere.', 'Slå av'))) return;
            try { await stoppKalenderlenke(); nokkel = null; status.lenke = null; melding('Lenka er slått av.'); } catch (e) { melding(feiltekst(e), { feil: true }); }
            tegn();
          },
        }) : null));
    }
    if (status.pa) deler.push(el('p', { klasse: 'muted liten', tekst: FORSINKELSE }));
    if (status.leder) deler.push(lederdel(status, tegn));
    d.replaceChildren(el('div', { klasse: 'innhold kalabo' }, ...deler),
      el('div', { klasse: 'knapper' }, el('button', { type: 'button', klasse: 'knapp lys', tekst: 'Lukk', onclick: () => d.close() })));
  };
  tegn();
  d.addEventListener('close', () => { nokkel = null; d.replaceChildren(); }, { once: true });
  if (!d.open) d.showModal();
}
