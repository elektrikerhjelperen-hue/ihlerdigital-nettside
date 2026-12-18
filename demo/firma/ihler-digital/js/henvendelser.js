// Henvendelser fra skjemaet (jobb 1657): det folk sendte i stedet for å ringe. «Henvendelser (n)» i menyen og en linje øverst på
// Min dag, Kalender og Kunder når noe er nytt (hentes med den vanlige oppfriskingen). Dialogen viser de nye med «Ring», «Legg i
// kunden» (kjent kunde: øverst i notatet; ellers ny kunde) og «Ferdig», og de ferdige siste 30 dager. Lenka til skjemaet står
// nederst (til SMS-en), og lederen kan lage en ny. Bare når delen «henvendelse» er på og rollen ser den.
import { $, el, vis as melding, feiltekst, bekreft } from './ui.js';
import { S, henvendelsePa, hentHenvendelser, hentHenvendelserNye, henvendelseFerdig, henvendelseTilKunde, henvendelseNyLenke } from './data.js';
import { FIRMA } from './firma.js';
import { HVA_KORT, visTelefon, naarTekst, lenke, varselTekst, egneLinjer } from './henvendelselogikk.js';

export { henvendelsePa };
let antall = 0;
let firma = null;
let nr = 0;
let sist = null; // tallet ved forrige henting (null = ikke hentet ennå for dette firmaet)

/** Nettleservarsel (jobb 2021): bare når brukeren selv har sagt ja på denne enheten, og bare med «Ny henvendelse» – aldri navn eller tekst. */
const varselMulig = () => typeof Notification !== 'undefined' && !!S.firma;
function varsle(forrige, ny) {
  const tekst = varselTekst(forrige, ny);
  if (!tekst || !varselMulig() || Notification.permission !== 'granted') return;
  try {
    const v = new Notification(tekst, { tag: 'henvendelse', body: 'Åpne appen for å se dem.' });
    v.onclick = () => { try { window.focus(); } catch { /* */ } v.close(); };
  } catch { /* enheten tillater ikke varsel */ }
}

export const nullstillHenvendelser = () => { antall = 0; sist = null; firma = null; nr++; $('henvendelse-linje')?.remove(); };

/** Teksten i menyknappen og linja øverst på Min dag/Kalender/Kunder. aktiv = visningen. */
export function tegnHenvendelser(aktiv) {
  const mh = document.getElementById('meny-henvendelser');
  if (mh) {
    mh.hidden = !S.firma || !henvendelsePa();
    mh.textContent = mh.hidden ? '' : antall ? `Henvendelser (${antall} nye)` : 'Henvendelser';
  }
  let linje = $('henvendelse-linje');
  const vis = antall > 0 && henvendelsePa() && ['mindag', 'kalender', 'kunder'].includes(aktiv);
  if (!vis) { linje?.remove(); return; }
  if (!linje) {
    linje = el('button', { type: 'button', klasse: 'godtatt-linje henvendelse-linje', id: 'henvendelse-linje', role: 'status', onclick: () => henvendelserDialog() });
    $('hoved').prepend(linje);
  }
  linje.textContent = antall === 1 ? '1 ny henvendelse fra skjemaet' : `${antall} nye henvendelser fra skjemaet`;
}

/** Henter tallet og tegner. Feil (ingen nett) lar forrige tall stå. */
export async function oppdaterHenvendelser(aktiv = location.hash.replace(/^#/, '').split('/')[0]) {
  if (!S.firma || !henvendelsePa()) { nr++; antall = 0; tegnHenvendelser(aktiv); return; }
  if (firma !== S.firma.firma_id) { firma = S.firma.firma_id; antall = 0; sist = null; tegnHenvendelser(aktiv); }
  const mitt = ++nr;
  let n;
  try { n = await hentHenvendelserNye(); } catch { return; }
  if (mitt !== nr) return;
  antall = Number(n) || 0;
  const forrige = sist; sist = antall;
  tegnHenvendelser(aktiv);
  varsle(forrige, antall);
}

/** Dialogen med lista. */
export async function henvendelserDialog() {
  const d = $('dialog-henvendelser');
  if (!d) return;
  let data = await hentHenvendelser();
  const last = async () => { data = await hentHenvendelser(); antall = data.nye.length; sist = antall; tegnHenvendelser(location.hash.replace(/^#/, '').split('/')[0]); };

  const rad = (h, ny) => {
    const knapper = [];
    if (ny) {
      knapper.push(el('a', { klasse: 'knapp gul', href: `tel:${h.telefon}`, 'data-ring': h.id, tekst: 'Ring' }));
      if (data.endre && data.kunder) {
        knapper.push(el('button', {
          type: 'button', klasse: 'knapp lys', 'data-til-kunde': h.id,
          tekst: h.kunde_id ? 'Legg i notatet' : 'Lag kunde', title: h.kunde_id ? `Øverst i notatet til ${h.kunde_navn}` : 'Ny kunde med navn og telefon',
          onclick: async () => {
            try {
              const r = await henvendelseTilKunde(h.id, h.kunde_id ?? null);
              melding(h.kunde_id ? `Lagt øverst i notatet til ${h.kunde_navn}.` : `${h.navn} er lagt inn som kunde.`);
              await last(); tegn();
              if (r?.kunde_id) {
                const ga = await bekreft('Åpne kunden?', `${r.kunde_navn ?? h.navn} står nå i kundelista.`, 'Åpne kunden', 'Bli her');
                if (ga) { d.close(); location.hash = `kunder/${r.kunde_id}`; }
              }
            } catch (e) { melding(feiltekst(e), { feil: true }); }
          },
        }));
      }
      if (data.endre) {
        knapper.push(el('button', {
          type: 'button', klasse: 'knapp lys', 'data-ferdig': h.id, tekst: 'Ferdig',
          onclick: async () => { try { await henvendelseFerdig(h.id, true); await last(); tegn(); } catch (e) { melding(feiltekst(e), { feil: true }); } },
        }));
      }
    } else if (data.endre && !h.i_kunde) {
      knapper.push(el('button', {
        type: 'button', klasse: 'lenke', 'data-ikke-ferdig': h.id, tekst: 'Ikke ferdig likevel',
        onclick: async () => { try { await henvendelseFerdig(h.id, false); await last(); tegn(); } catch (e) { melding(feiltekst(e), { feil: true }); } },
      }));
    }
    const kunde = h.kunde_id
      ? el('p', { klasse: 'hv-kunde' }, ny ? 'Kjent kunde: ' : 'Kunde: ',
        el('a', { href: `#kunder/${h.kunde_id}`, onclick: () => d.close(), tekst: h.kunde_navn ?? 'åpne' }))
      : '';
    return el('li', { klasse: ny ? 'hv-rad' : 'hv-rad hv-ferdig', 'data-henvendelse': h.id },
      el('div', { klasse: 'hv-hode' }, el('b', { tekst: h.navn }), el('span', { klasse: 'muted', tekst: naarTekst(h.opprettet) })),
      el('p', { klasse: 'hv-linje' }, el('span', { klasse: 'hv-hva', tekst: HVA_KORT[h.hva] ?? h.hva }), ' · ', el('a', { href: `tel:${h.telefon}`, tekst: visTelefon(h.telefon) })),
      h.tekst ? el('p', { klasse: 'hv-tekst', tekst: h.tekst }) : '',
      egneLinjer(FIRMA.henvendelse?.felt, h.egne).length
        ? el('dl', { klasse: 'hv-egne' }, ...egneLinjer(FIRMA.henvendelse?.felt, h.egne).flatMap((l) => [el('dt', { tekst: l.navn }), el('dd', { tekst: l.verdi })])) : '',
      kunde,
      !ny ? el('p', { klasse: 'muted liten', tekst: `Ferdig ${naarTekst(h.behandlet_tid)}${h.behandlet_av ? ` (${h.behandlet_av})` : ''}${h.i_kunde ? ', lagt i kunden' : ''}` }) : '',
      knapper.length ? el('div', { klasse: 'hv-knapper' }, ...knapper) : '');
  };

  const tegn = () => {
    const url = lenke(data.kode, location.href);
    d.replaceChildren(
      el('div', { klasse: 'innhold henvendelser' },
        el('h2', { tekst: 'Henvendelser' }),
        el('p', { klasse: 'muted', tekst: 'Det folk har sendt fra skjemaet i stedet for å ringe.' }),
        data.nye.length ? el('ul', { klasse: 'hv-liste', id: 'hv-nye' }, ...data.nye.map((h) => rad(h, true)))
          : el('p', { id: 'hv-ingen', tekst: 'Ingen nye henvendelser.' }),
        data.ferdige.length ? el('details', { klasse: 'hv-ferdige' },
          el('summary', { tekst: `Ferdige siste 30 dager (${data.ferdige.length})` }),
          el('ul', { klasse: 'hv-liste' }, ...data.ferdige.map((h) => rad(h, false)))) : '',
        varselMulig() ? varselBlokk(tegn) : '',
        el('div', { klasse: 'hv-lenke' },
          el('h3', { tekst: 'Lenka til skjemaet' }),
          el('p', { klasse: 'muted liten', tekst: 'Send den i SMS til folk som ringer når dere ikke kan svare, eller legg den på nettsiden.' }),
          el('input', { id: 'hv-lenke', readonly: true, verdi: url, 'aria-label': 'Lenka til skjemaet', onfocus: (e) => e.target.select() }),
          el('div', { klasse: 'hv-knapper' },
            el('button', { type: 'button', klasse: 'knapp lys', tekst: 'Kopier', onclick: async () => {
              try { await navigator.clipboard.writeText(url); } catch { $('hv-lenke').select(); document.execCommand?.('copy'); }
              melding('Lenka er kopiert.');
            } }),
            data.leder ? el('button', { type: 'button', klasse: 'lenke', id: 'hv-ny-lenke', tekst: 'Lag ny lenke', onclick: async () => {
              if (!await bekreft('Lage ny lenke?', 'Den gamle lenka slutter å virke med en gang, også i SMS-er som alt er sendt.', 'Lag ny lenke', 'Avbryt', { fare: true })) return;
              try { await henvendelseNyLenke(); await last(); tegn(); melding('Ny lenke er laget.'); } catch (e) { melding(feiltekst(e), { feil: true }); }
            } }) : ''))),
      el('div', { klasse: 'knapper' }, el('button', { type: 'button', klasse: 'knapp lys', tekst: 'Lukk', onclick: () => d.close() })));
  };
  tegn();
  d.addEventListener('close', () => { d.replaceChildren(); }, { once: true });
  if (!d.open) d.showModal();
}

/** «Varsel på denne enheten»: nettleseren spør selv; valget ligger i nettleseren, ikke i appen eller basen. Virker mens appen er åpen. */
function varselBlokk(tegnPaaNytt) {
  const p = Notification.permission;
  return el('div', { klasse: 'hv-varsel', id: 'hv-varsel' },
    el('h3', { tekst: 'Varsel' }),
    p === 'granted' ? el('p', { klasse: 'muted liten', id: 'hv-varsel-pa', tekst: 'Varsel er på her. Du får beskjed når det kommer en ny henvendelse mens appen er åpen. Varselet sier aldri hvem eller hva.' })
      : p === 'denied' ? el('p', { klasse: 'muted liten', id: 'hv-varsel-nei', tekst: 'Varsel er slått av for denne siden i nettleseren. Slå det på i nettleserens innstillinger for siden.' })
        : el('div', {},
          el('p', { klasse: 'muted liten', tekst: 'Få beskjed på denne enheten når det kommer en ny henvendelse mens appen er åpen. Varselet sier aldri hvem eller hva.' }),
          el('button', { type: 'button', klasse: 'knapp lys', id: 'hv-varsel-knapp', tekst: 'Slå på varsel',
            onclick: async () => { try { await Notification.requestPermission(); } catch { /* */ } tegnPaaNytt(); } })));
}
