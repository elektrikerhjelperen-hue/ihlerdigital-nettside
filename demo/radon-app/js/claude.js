// Claude-connectoren (jobb 1277): firmaets egen Claude kan lese og lage UTKAST via MCP-serveren <forstavelse>-mcp.
// Her i appen: (1) samtykket når Claude ber om tilgang (#claude-tilgang=<id>), (2) «Utkast fra Claude» – brukeren ser hvert
// utkast og trykker Bekreft eller Forkast, (3) tilkoblingene, som kan kobles fra. Bare når delen «claude» er på for rollen.
// All tekst fra utkastene settes med textContent (el), aldri som HTML. Ingen nøkler her: Claude får egne tokens fra serveren.
import { $, el, vis as melding, feiltekst, bekreft } from './ui.js';
import { S, niva, erLeder, claudeForesporsel, claudeGodkjenn, claudeAvvis, claudeUtkast, claudeBekreft, claudeForkast, claudeKoblinger, claudeKobleFra } from './data.js';
import { SERVER } from './config.js';
import { FIRMA } from './firma.js';

const ID = /^#claude-tilgang=([0-9a-f-]{36})$/;
/** Adressen brukeren limer inn i Claude (Innstillinger → Connectors → Legg til egendefinert). */
export const mcpAdresse = () => `${SERVER.url}/functions/v1/${FIRMA.rpc.replace(/_$/, '').replaceAll('_', '-')}-mcp`;
export const claudePa = () => niva('claude') >= 1;

const kr = (ore) => `${(Number(ore) / 100).toLocaleString('nb-NO', { maximumFractionDigits: 2 })} kr`;
const tid = (iso) => new Date(iso).toLocaleString('nb-NO', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Oslo' });
const kl = (iso) => new Date(iso).toLocaleTimeString('nb-NO', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Oslo' });

function tilbakeTil(s) {
  const u = new URL(s.redirect_uri);
  for (const k of ['code', 'error', 'state']) if (s[k] != null) u.searchParams.set(k, s[k]);
  location.href = u.toString();
}

/** Etter innlogging: ber Claude om tilgang (#claude-tilgang=<id>)? Viser samtykket. Gir true hvis det var det. */
export async function visForesporsel(hash = location.hash) {
  const m = ID.exec(hash);
  if (!m) return false;
  if (location.hash === hash) history.replaceState(history.state, '', location.pathname + location.search);
  const id = m[1];
  const d = $('dialog-claude');
  const knapper = el('div', { klasse: 'knapper' });
  let f;
  try { f = await claudeForesporsel(id); } catch (e) {
    d.replaceChildren(el('div', { klasse: 'innhold' }, el('h2', { tekst: 'Koble til Claude' }), el('p', { tekst: feiltekst(e) })),
      el('div', { klasse: 'knapper' }, el('button', { type: 'button', klasse: 'knapp lys', tekst: 'Lukk', onclick: () => d.close() })));
    d.showModal();
    return true;
  }
  const firma = S.firma.firma_navn;
  const avbryt = el('button', {
    type: 'button', klasse: 'knapp lys', id: 'claude-avbryt', tekst: claudePa() ? 'Avbryt' : 'Tilbake til Claude',
    onclick: async () => { try { tilbakeTil(await claudeAvvis(id)); } catch (e) { d.close(); melding(feiltekst(e), { feil: true }); } },
  });
  if (!claudePa()) {
    d.replaceChildren(el('div', { klasse: 'innhold' }, el('h2', { tekst: 'Claude er ikke slått på' }),
      el('p', { tekst: `Claude er ikke slått på for deg i ${firma}. Spør lederen i firmaet.` })), el('div', { klasse: 'knapper' }, avbryt));
    d.showModal();
    return true;
  }
  const skriv = niva('claude') >= 2;
  const gi = el('button', {
    type: 'button', klasse: 'knapp gul hoved', id: 'claude-gi', tekst: 'Gi tilgang',
    onclick: async () => {
      gi.disabled = true;
      try { tilbakeTil(await claudeGodkjenn(id)); } catch (e) { gi.disabled = false; melding(feiltekst(e), { feil: true, ms: 10000 }); }
    },
  });
  knapper.append(avbryt, gi);
  const flere = (S.oppsett?.medlemskap ?? []).length > 1;
  d.replaceChildren(
    el('div', { klasse: 'innhold claude-samtykke' },
      el('h2', { tekst: 'Gi Claude tilgang?' }),
      el('p', { tekst: `${f.klient_navn || 'Claude'} ber om tilgang til ${firma} som deg.` }),
      el('p', { klasse: 'claude-ja' }, el('b', { tekst: 'Claude kan: ' }),
        skriv ? 'lese kunder, avtaler, tilbud, avvik og sluttkontroller som du selv har lov til å se, og lage utkast til kunde, avtale og tilbud. '
          + 'Utkast blir ikke lagret før du bekrefter dem under «Claude» i menyen.'
          : 'lese kunder, avtaler, tilbud, avvik og sluttkontroller som du selv har lov til å se.'),
      el('p', { klasse: 'claude-nei' }, el('b', { tekst: 'Claude kan aldri: ' }), 'sende tilbud eller e-post, slette, endre priser eller endre roller.'),
      el('p', { klasse: 'muted liten' }, 'Tilgangen sendes til ', el('b', { tekst: f.vert || '?' }), '. Du kan koble fra når som helst under «Claude» i menyen.'
        + (flere ? ' Gjelder bare dette firmaet – bytt firma i menyen først hvis du mente et annet.' : ''))),
    knapper);
  d.showModal();
  gi.focus();
  return true;
}

function linjerFor(u) {
  const d = u.data ?? {};
  if (u.slag === 'kunde') {
    return [
      el('b', { tekst: `Ny kunde: ${d.navn ?? ''}` }),
      [d.adresse, [d.postnr, d.poststed].filter(Boolean).join(' ')].filter(Boolean).join(', ') || null,
      [d.telefon, d.epost].filter(Boolean).join(' · ') || null,
      d.notat ? `Notat: ${d.notat}` : null,
    ];
  }
  const kunde = `${u.kunde_navn ?? 'Ukjent kunde'}${u.kunde_utkast_status === 'venter' ? ' (ny kunde – bekreftes samtidig)' : ''}`;
  if (u.slag === 'avtale') {
    return [
      el('b', { tekst: `Ny avtale: ${u.type_navn ?? d.type ?? ''} – ${kunde}` }),
      `${tid(d.start)}–${kl(d.slutt)}${u.montor_navn ? ` · ${u.montor_navn}` : ''}`,
      d.notat ? `Notat: ${d.notat}` : null,
    ];
  }
  const sum = (u.linjer ?? []).reduce((s, l) => s + Number(l.pris_ore) * l.antall, 0);
  return [
    el('b', { tekst: `Nytt tilbud: ${kunde}` }),
    ...(u.linjer ?? []).map((l) => `${l.antall} × ${l.navn} (${kr(l.pris_ore)})`),
    `Sum ${kr(sum)} – prisene fra prislisten`,
    d.notat ? `Notat: ${d.notat}` : null,
    'Blir et vanlig tilbudsutkast. Det sendes ikke før du sender det selv.',
  ];
}

async function behandle(u, hva, etter) {
  try {
    if (hva === 'forkast') {
      await claudeForkast(u);
      melding('Utkastet er forkastet.');
    } else {
      try {
        await claudeBekreft(u);
      } catch (e) {
        if (e?.kode !== 'PT409' || e?.message !== 'dobbeltbooking') throw e;
        if (!await bekreft('Opptatt da', 'Personen har en annen avtale samtidig. Legge inn avtalen likevel?', 'Legg inn likevel', 'Avbryt')) { await lastPaNytt(); return; }
        await claudeBekreft(u, true);
      }
      melding(u.slag === 'kunde' ? 'Kunden er lagt inn.' : u.slag === 'avtale' ? 'Avtalen er lagt i kalenderen.' : 'Tilbudet er lagret som utkast (ikke sendt).');
    }
    await etter?.();
  } catch (e) { melding(feiltekst(e), { feil: true, ms: 10000 }); }
  await lastPaNytt();
}
/** Henter lista på nytt; feiler det (f.eks. ingen dekning), lukkes dialogen med en melding så ingen trykker på et gammelt kort. */
async function lastPaNytt() {
  try { await claudeDialog(); } catch (e) { $('dialog-claude').close(); melding(feiltekst(e), { feil: true, ms: 10000 }); }
}

let etterEndring = null;
/** Kalles når et utkast er bekreftet (visningen som er åpen, hentes på nytt). */
export const vedEndring = (fn) => { etterEndring = fn; };

/** Antall utkast som venter (til menyen). */
export async function antallVenter() {
  if (!claudePa()) return 0;
  try { return (await claudeUtkast('venter')).length; } catch { return 0; }
}

/** Dialogen fra menyen: utkast som venter, og tilkoblingene. */
export async function claudeDialog() {
  const d = $('dialog-claude');
  const [utkast, koblinger] = await Promise.all([claudeUtkast('venter'), claudeKoblinger()]);
  const leder = erLeder();
  const kort = utkast.map((u) => el('div', { klasse: 'kort claude-utkast', 'data-utkast': u.id, 'data-slag': u.slag },
    ...linjerFor(u).filter(Boolean).map((l) => (l instanceof Node ? el('div', {}, l) : el('div', { klasse: 'liten', tekst: l }))),
    el('div', { klasse: 'muted liten', tekst: `Fra Claude${leder && u.laget_av !== S.firma.medlem_id ? ` (${u.laget_av_navn})` : ''} · ${tid(u.opprettet)}${u.begrunnelse ? ` · ${u.begrunnelse}` : ''}` }),
    el('div', { klasse: 'rad claude-knapper' },
      el('button', { type: 'button', klasse: 'knapp lys', tekst: 'Forkast', 'data-forkast': u.id, onclick: () => behandle(u, 'forkast', etterEndring) }),
      el('button', { type: 'button', klasse: 'knapp gronn', tekst: 'Bekreft', 'data-bekreft': u.id, onclick: () => behandle(u, 'bekreft', etterEndring) }))));
  const adresse = mcpAdresse();
  const kobl = koblinger.map((k) => el('div', { klasse: 'rad claude-kobling', 'data-kobling': k.id },
    el('div', { klasse: 'liten' }, el('b', { tekst: k.klient_navn || 'Claude' }),
      el('span', { klasse: 'muted', tekst: `${k.meg ? '' : ` · ${k.navn}`} · koblet til ${tid(k.opprettet)}${k.sist_brukt ? ` · sist brukt ${tid(k.sist_brukt)}` : ''}` })),
    el('button', {
      type: 'button', klasse: 'knapp lys', tekst: 'Koble fra', 'data-koble-fra': k.id,
      onclick: async () => {
        try { await claudeKobleFra(k.id); melding('Claude er koblet fra.'); } catch (e) { melding(feiltekst(e), { feil: true }); }
        await lastPaNytt();
      },
    })));
  d.replaceChildren(
    el('div', { klasse: 'innhold' },
      el('h2', { tekst: 'Utkast fra Claude' }),
      el('p', { klasse: 'muted liten', tekst: 'Claude kan lese og lage utkast, aldri sende, slette eller endre priser. Ingenting her er lagret før du trykker Bekreft.' }),
      el('div', { klasse: 'liste', id: 'claude-utkast' }, ...(kort.length ? kort : [el('p', { klasse: 'muted', id: 'claude-ingen', tekst: 'Ingen utkast venter.' })])),
      el('h2', { klasse: 'claude-under', tekst: 'Tilkoblet Claude' }),
      el('div', { klasse: 'liste' }, ...(kobl.length ? kobl : [el('p', { klasse: 'muted liten', tekst: 'Ingen tilkoblinger.' })])),
      el('p', { klasse: 'liten' }, 'Legg til i Claude (Innstillinger → Connectors → Legg til egendefinert) med adressen:'),
      el('div', { klasse: 'rad' }, el('code', { klasse: 'claude-adresse', tekst: adresse }),
        el('button', { type: 'button', klasse: 'knapp lys', tekst: 'Kopier', onclick: () => navigator.clipboard?.writeText(adresse).then(() => melding('Adressen er kopiert.'), () => {}) }))),
    el('div', { klasse: 'knapper' }, el('button', { type: 'button', klasse: 'knapp lys', tekst: 'Lukk', onclick: () => d.close() })));
  if (!d.open) d.showModal();
  return utkast.length;
}
