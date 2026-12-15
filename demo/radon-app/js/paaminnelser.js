// Påminnelser og oppfølging (jobb 1688, modul 28): «Ring kunden om 3 måneder», service hvert år. Bare visning (ingen SMS/e-post/push).
//   * «Mine påminnelser» øverst på Min dag (forfalt, i dag og de neste 7 dagene) med Utført og Utsett.
//   * «Påminnelser» i menyen: kontoret (nivå endre) ser alles, «Forfalt» først; de andre ser sine egne. Tallet i menyen = forfalt.
//   * «Ny påminnelse»: tekst, dato (eller «om 1/3/6/12 måneder»), én gang eller hvert år, hvem (kontoret), valgfri kunde/jobb.
// Tekst fra data settes med textContent (el). Bare når delen «paaminnelser» er på og rollen har den.
import { $, el, vis as melding, feiltekst, bekreft } from './ui.js';
import { S, paaminnelserPa, paaminnelserKanAlle, hentPaaminnelseOppsett, hentPaaminnelser, hentPaaminnelseAntall, lagrePaaminnelse,
  utforPaaminnelse, utsettPaaminnelse, slettPaaminnelse, personer, visningsnavn } from './data.js';
import { GJENTAKELSE, forfallTekst, utsettValg, grupper, skjemaFeil, endredeFelt, omMaaneder, gyldigDato } from './paaminnelselogikk.js';

export { paaminnelserPa };
let tall = { mine: 0, alle: 0 };
let firma = null;
let nr = 0;
let idagServer = null;

export const nullstillPaaminnelser = () => { tall = { mine: 0, alle: 0 }; firma = null; nr++; idagServer = null; };

/** Teksten i menyknappen. */
export function tegnPaaminnelser() {
  const kn = document.getElementById('meny-paaminnelser');
  if (!kn) return;
  kn.hidden = !S.firma || !paaminnelserPa();
  const n = paaminnelserKanAlle() ? tall.alle : tall.mine;
  kn.textContent = kn.hidden ? '' : n ? `Påminnelser (${n} forfalt)` : 'Påminnelser';
}

/** Henter tallet (menyen) og tegner. Feil (ingen nett) lar forrige tall stå. */
export async function oppdaterPaaminnelser() {
  if (!S.firma || !paaminnelserPa()) { nr++; tall = { mine: 0, alle: 0 }; tegnPaaminnelser(); return; }
  if (firma !== S.firma.firma_id) { firma = S.firma.firma_id; tall = { mine: 0, alle: 0 }; tegnPaaminnelser(); }
  const mitt = ++nr;
  let t;
  try { t = await hentPaaminnelseAntall(); } catch { return; }
  if (mitt !== nr) return;
  tall = { mine: Number(t?.mine) || 0, alle: Number(t?.alle) || 0 };
  tegnPaaminnelser();
}

const idag = async () => (idagServer ??= (await hentPaaminnelseOppsett()).idag);

/** Én rad: tekst, hvem/kunde, forfall, og knappene. vedEndring() etter utført/utsett/slett. */
function rad(p, dag, { visHvem, vedEndring, endre }) {
  const kunde = p.kunde_navn ? el('a', { href: `#kunder/${p.kunde_id}`, klasse: 'pm-kunde', tekst: p.kunde_navn }) : '';
  const hvem = visHvem && p.medlem_navn ? el('span', { klasse: 'muted', tekst: p.medlem_navn }) : '';
  const utfor = el('button', { type: 'button', klasse: 'knapp gronn', 'data-utfort': p.id, tekst: 'Utført',
    onclick: async (ev) => {
      ev.currentTarget.disabled = true;
      try {
        const r = await utforPaaminnelse(p);
        melding(r.utfort_tid ? 'Utført.' : `Utført. Neste gang: ${forfallTekst(r.forfall, dag)}.`);
        await vedEndring();
      } catch (e) { melding(feiltekst(e), { feil: true }); await vedEndring().catch(() => {}); }
    } });
  const utsett = el('button', { type: 'button', klasse: 'knapp lys', 'data-utsett': p.id, tekst: 'Utsett',
    onclick: () => utsettDialog(p, dag, vedEndring) });
  return el('li', { klasse: `pm-rad${p.forfalt ? ' pm-forfalt' : ''}`, 'data-paaminnelse': p.id },
    el('div', { klasse: 'pm-topp' },
      el('b', { klasse: 'pm-forfall', tekst: forfallTekst(p.forfall, dag) }),
      p.gjentakelse === 'aarlig' ? el('span', { klasse: 'pm-aarlig muted', tekst: 'hvert år' }) : '', hvem),
    el('p', { klasse: 'pm-tekst', tekst: p.tekst }),
    kunde ? el('p', { klasse: 'pm-linje' }, kunde) : '',
    el('div', { klasse: 'pm-knapper' }, utfor, utsett,
      endre ? el('button', { type: 'button', klasse: 'lenke', 'data-endre': p.id, tekst: 'Endre',
        onclick: () => paaminnelseSkjema({ gammel: p }).then((r) => r && vedEndring()) }) : ''));
}

/** Utsett: fire faste valg og en egen dato. */
function utsettDialog(p, dag, vedEndring) {
  const d = $('dialog-paaminnelse');
  if (!d) return;
  const gaa = async (dato) => {
    try { await utsettPaaminnelse(p, dato); d.close(); melding(`Utsatt til ${forfallTekst(dato, dag)}.`); await vedEndring(); }
    catch (e) { melding(feiltekst(e), { feil: true }); }
  };
  const egen = el('input', { type: 'date', id: 'pm-utsett-dato', min: utsettValg(dag)[0].dato });
  d.replaceChildren(el('div', { klasse: 'innhold paaminnelse' },
    el('h2', { tekst: 'Utsett' }), el('p', { klasse: 'muted', tekst: p.tekst }),
    el('div', { klasse: 'pm-valg' }, ...utsettValg(dag).map((v) => el('button', { type: 'button', klasse: 'knapp lys', 'data-utsett-dato': v.dato, tekst: v.navn, onclick: () => gaa(v.dato) }))),
    el('label', { for: 'pm-utsett-dato', tekst: 'Eller velg dato' }), egen),
  el('div', { klasse: 'knapper' },
    el('button', { type: 'button', klasse: 'knapp lys', tekst: 'Avbryt', onclick: () => d.close() }),
    el('button', { type: 'button', klasse: 'knapp gul', id: 'pm-utsett-ok', tekst: 'Utsett',
      onclick: () => { if (gyldigDato(egen.value) && egen.value > dag) gaa(egen.value); else melding('Velg en dato etter i dag.', { feil: true }); } })));
  d.addEventListener('close', () => d.replaceChildren(), { once: true });
  if (!d.open) d.showModal();
}

/**
 * Ny påminnelse eller endring. kunde = { id, navn } og avtale = id når den lages fra en kunde/jobb. Gir den lagrede raden, null ved avbrutt.
 * (Slettes fra «Endre».)
 */
export async function paaminnelseSkjema({ gammel = null, kunde = null, avtale = null } = {}) {
  const d = $('dialog-paaminnelse');
  if (!d) return null;
  const dag = await idag();
  const kanAlle = paaminnelserKanAlle();
  const nyId = crypto.randomUUID();
  return new Promise((ferdig) => {
    let resultat = null;
    const tekst = el('textarea', { id: 'pm-tekst', rows: 3, maxlength: 300, verdi: gammel?.tekst ?? '', placeholder: 'For eksempel: Ring og hør om alt fungerer' });
    const dato = el('input', { type: 'date', id: 'pm-dato', verdi: gammel?.forfall ?? '', min: gammel ? undefined : dag });
    const hurtig = el('div', { klasse: 'pm-valg' }, ...[[1, '1 måned'], [3, '3 måneder'], [6, '6 måneder'], [12, '1 år']].map(([n, navn]) =>
      el('button', { type: 'button', klasse: 'knapp lys', 'data-om-maaneder': n, tekst: `Om ${navn}`, onclick: () => { dato.value = omMaaneder(dag, n); } })));
    const gjent = el('select', { id: 'pm-gjentakelse' }, ...Object.entries(GJENTAKELSE).map(([k, v]) => el('option', { value: k, tekst: v, selected: (gammel?.gjentakelse ?? 'engang') === k })));
    const meg = S.firma.medlem_id;
    const hvem = kanAlle ? el('select', { id: 'pm-hvem' }, ...personer().map((m) =>
      el('option', { value: m.id, tekst: visningsnavn(m), selected: (gammel?.medlem_id ?? meg) === m.id }))) : null;
    const kobling = gammel?.kunde_navn ?? kunde?.navn;
    const feil = el('p', { klasse: 'feiltekst', role: 'alert', hidden: true });
    const visFeil = (t) => { feil.textContent = t; feil.hidden = false; };
    const slett = gammel ? el('button', { type: 'button', klasse: 'lenke fare-lenke', id: 'pm-slett', tekst: 'Slett påminnelsen', onclick: async () => {
      if (!await bekreft('Slette påminnelsen?', gammel.tekst, 'Slett', 'Avbryt', { fare: true })) return;
      try { await slettPaaminnelse(gammel); resultat = { slettet: true }; d.close(); melding('Påminnelsen er slettet.'); } catch (e) { visFeil(feiltekst(e)); }
    } }) : '';
    const skjema = el('form', { novalidate: true, onsubmit: async (ev) => {
      ev.preventDefault(); feil.hidden = true;
      const f = skjemaFeil({ tekst: tekst.value, forfall: dato.value });
      if (f) { visFeil(f); return; }
      const knapp = ev.submitter ?? skjema.querySelector('[type=submit]');
      knapp.disabled = true;
      try {
        const felt = endredeFelt(gammel, { tekst: tekst.value.trim(), forfall: dato.value, gjentakelse: gjent.value,
          ...(hvem ? { medlem_id: hvem.value } : {}), ...(!gammel && kunde ? { kunde_id: kunde.id } : {}), ...(!gammel && avtale ? { avtale_id: avtale } : {}) });
        if (gammel && !Object.keys(felt).length) { d.close(); return; }
        resultat = await lagrePaaminnelse(gammel, felt, { id: nyId });
        d.close();
        melding(gammel ? 'Påminnelsen er endret.' : 'Påminnelsen er lagt inn.');
      } catch (e) { visFeil(feiltekst(e)); } finally { knapp.disabled = false; }
    } },
    el('div', { klasse: 'innhold paaminnelse' },
      el('h2', { tekst: gammel ? 'Påminnelse' : 'Ny påminnelse' }),
      kobling ? el('p', { klasse: 'muted', id: 'pm-kobling', tekst: `Gjelder ${kobling}` }) : '',
      el('label', { for: 'pm-tekst', tekst: 'Hva vil du bli minnet på?' }), tekst,
      el('label', { for: 'pm-dato', tekst: 'Når' }), dato, hurtig,
      el('label', { for: 'pm-gjentakelse', tekst: 'Gjentas' }), gjent,
      hvem ? [el('label', { for: 'pm-hvem', tekst: 'Hvem' }), hvem] : '',
      el('p', { klasse: 'muted liten', tekst: 'Du får ingen SMS eller e-post. Påminnelsen vises i appen.' }),
      feil, slett),
    el('div', { klasse: 'knapper' },
      el('button', { type: 'button', klasse: 'knapp lys', tekst: 'Avbryt', onclick: () => d.close() }),
      el('button', { type: 'submit', klasse: 'knapp gul lagre', tekst: 'Lagre' })));
    d.replaceChildren(skjema);
    d.addEventListener('close', () => { d.replaceChildren(); ferdig(resultat); }, { once: true });
    d.showModal();
  });
}

/** Menyvalget «Påminnelser»: kontoret ser alles (Forfalt først), andre sine egne. */
export async function paaminnelserDialog({ vedEndring = null } = {}) {
  const d = $('dialog-paaminnelser');
  if (!d) return;
  const dag = await idag();
  const alle = paaminnelserKanAlle();
  let liste = [];
  const last = async () => { liste = await hentPaaminnelser(alle ? 'alle' : 'mine'); await oppdaterPaaminnelser(); };
  await last();
  const endring = async () => { await last(); tegn(); await vedEndring?.(); };
  const gruppe = (tittel, rader, id, apen = true) => (rader.length
    ? el('section', { klasse: 'pm-gruppe', id }, el('h3', { tekst: `${tittel} (${rader.length})` }),
      el('ul', { klasse: 'pm-liste' }, ...rader.map((p) => rad(p, dag, { visHvem: alle, vedEndring: endring, endre: alle || p.medlem_id === S.firma.medlem_id })))) : (apen ? '' : ''));
  const tegn = () => {
    const g = grupper(liste, dag);
    d.replaceChildren(el('div', { klasse: 'innhold paaminnelser' },
      el('h2', { tekst: 'Påminnelser' }),
      el('p', { klasse: 'muted', tekst: alle ? 'Alles påminnelser. Ingenting sendes på SMS eller e-post.' : 'Dine påminnelser. Ingenting sendes på SMS eller e-post.' }),
      liste.length ? [gruppe('Forfalt', g.forfalt, 'pm-forfalt-liste'), gruppe('I dag', g.idag, 'pm-idag'), gruppe('Neste 7 dager', g.snart, 'pm-snart'), gruppe('Senere', g.senere, 'pm-senere')]
        : el('p', { id: 'pm-ingen', tekst: 'Ingen påminnelser.' }),
      el('div', { klasse: 'knapper' },
        el('button', { type: 'button', klasse: 'knapp gul', id: 'pm-ny', tekst: 'Ny påminnelse', onclick: async () => { if (await paaminnelseSkjema()) await endring(); } }),
        el('button', { type: 'button', klasse: 'knapp lys', tekst: 'Lukk', onclick: () => d.close() }))));
  };
  tegn();
  d.addEventListener('close', () => d.replaceChildren(), { once: true });
  if (!d.open) d.showModal();
}

/**
 * «Mine påminnelser» på Min dag: forfalt, i dag og neste 7 dager. Gir et element (eller null når delen er av eller lista er tom).
 * vedEndring() tegner Min dag på nytt.
 */
export async function minePaaminnelser({ vedEndring }) {
  if (!S.firma || !paaminnelserPa()) return null;
  const dag = await idag();
  const g = grupper(await hentPaaminnelser('mine'), dag);
  const med = [...g.forfalt, ...g.idag, ...g.snart];
  if (!med.length) return null;
  return el('section', { klasse: 'pm-mindag', id: 'mine-paaminnelser' },
    el('h2', { tekst: `Mine påminnelser (${med.length})` }),
    el('ul', { klasse: 'pm-liste' }, ...med.map((p) => rad(p, dag, { visHvem: false, vedEndring, endre: true }))));
}
