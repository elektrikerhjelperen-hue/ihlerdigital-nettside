// Kontorets forside (jobb 1795): det kontoret må se først om morgenen, på én skjerm (PC og nettbrett).
//   «I dag»      – dagens jobber per person på en tidslinje (hvem er hvor, hva er ferdig).
//   «Følg opp»   – det som venter på kontoret: godtatte tilbud som ikke er satt opp, henvendelser, forfalte påminnelser,
//                  jobber som ikke er merket ferdig, etterkontroll som ikke er satt opp, åpne avvik. Én knapp per rad.
//   «Tilbud»     – tilbudene som er ute hos kunder der de står nå (sendt – åpnet – godtatt – ikke svart på X dager), med purring i ett trykk.
//   «Uka»        – ukas tall på én linje.
// Slås på i firma.json («forside») og vises for dem som planlegger kalenderen. Alt hentes med de funksjonene de andre skjermene bruker:
// ingen nye data lagres, og hver del vises bare når rollen har tilgang til den.
import { FIRMA } from './firma.js';
import { el, vis as melding, feiltekst, ikon, gjor, erIos, erAndroid, erMac } from './ui.js';
import {
  S, kanSe, kanTilbud, erPlanlegger, personer, erUtforer, visningsnavn, medlem, farge, hentAvtaler, hentTilbudListe, hentAvvik, hentOversikt,
  hentPaaminnelser, hentPaaminnelseOppsett, paaminnelserPa, paaminnelserKanAlle, utforPaaminnelse, henvendelsePa, hentHenvendelserNye,
} from './data.js';
import { TYPER, dagStart, pluss, datoLang, datoKort, klokke, tidsrom, ukeStart, ukenr, fraMin } from './tid.js';
import { typeIkon, typeNavn } from './typer.js';
import { kr, datoKortOslo } from './tilbudlogikk.js';
import { forfallTekst, grupper } from './paaminnelselogikk.js';
import { smsLenke } from './billogikk.js';
import { apneAvtale, settOppTilbud } from './avtaledialog.js';
import { apneTilbud, kundeLenke } from './tilbudskjema.js';
import { paaminnelserDialog } from './paaminnelser.js';
import { henvendelserDialog } from './henvendelser.js';
import { oppdaterGodtatt } from './godtatt.js';
import { forsideOppsett, tilbudTrinn, purreTekst, dagPlan, naStrek, etterkontroll, ikkeFerdige, ukeTall, sidenTekst, dagerSiden } from './forsidelogikk.js';

const OPPSETT = forsideOppsett(FIRMA);
/** Delen er på i firmaets oppsett, og jeg planlegger kalenderen (kontor og leder). */
export const forsidePa = () => !!OPPSETT && !!S.firma && kanSe('kalender') && erPlanlegger();

const MAKS = 5; // rader per gruppe under «Følg opp» før «Vis alle»
const FRISK_MS = 60_000; // den stille oppfriskingen henter mye: høyst én gang i minuttet

const F = { rot: null, dato: dagStart(new Date()), d: null, nokkel: '', trinn: null, hentet: 0, apne: new Set() };
export function nullstill() { F.rot = null; F.dato = dagStart(new Date()); F.d = null; F.nokkel = ''; F.trinn = null; F.hentet = 0; F.apne = new Set(); nr++; }

export async function vis(rot) {
  F.rot = rot;
  F.dato = dagStart(new Date());
  if (F.d) tegn(); // det forrige står mens det nye hentes
  await last();
}
export const oppfrisk = () => (Date.now() - F.hentet < FRISK_MS ? undefined : last({ stille: true }));

// En del som feiler (ingen tilgang, eldre base) skal ikke stoppe de andre: den blir bare borte.
const trygt = (p) => p.catch((e) => { if (e?.status === 0) throw e; return null; });

let nr = 0;
async function last({ stille = false } = {}) {
  const mitt = ++nr;
  const na = new Date(); const idag = dagStart(na);
  const uke = ukeStart(idag);
  const regler = OPPSETT?.etterkontroll ?? [];
  const lengst = Math.max(0, ...regler.map((r) => r.dager));
  const pm = paaminnelserPa();
  const [avtaler, lang, tilbud, avvik, oversikt, pmListe, pmOppsett, henv] = await Promise.all([
    hentAvtaler(F.dato < pluss(idag, -14) ? F.dato : pluss(idag, -14), pluss(F.dato > idag ? F.dato : idag, 1)), // også dagen det er bladd til
    regler.length ? trygt(hentAvtaler(pluss(idag, -(lengst + 180)), pluss(idag, 365))) : null,
    kanTilbud() ? trygt(hentTilbudListe()) : null,
    kanSe('avvik') ? trygt(hentAvvik('apen')) : null,
    kanSe('oversikt') ? trygt(hentOversikt(uke, pluss(uke, 7))) : null,
    pm ? trygt(hentPaaminnelser(paaminnelserKanAlle() ? 'alle' : 'mine')) : null,
    pm ? trygt(hentPaaminnelseOppsett()) : null,
    henvendelsePa() ? trygt(hentHenvendelserNye()) : null,
  ]);
  if (mitt !== nr || !F.rot) return;
  F.hentet = Date.now();
  const d = { na, uke, avtaler, lang, tilbud, avvik, oversikt, pmListe, pmIdag: pmOppsett?.idag ?? null, henv: Number(henv) || 0 };
  const nokkel = JSON.stringify([avtaler.map((a) => [a.id, a.versjon]), (lang ?? []).map((a) => [a.id, a.versjon]), (tilbud ?? []).map((t) => [t.id, t.versjon]),
    (avvik ?? []).map((v) => [v.id, v.versjon]), oversikt, (pmListe ?? []).map((p) => [p.id, p.versjon]), d.henv, F.dato.getTime(), idag.getTime()]);
  if (stille && nokkel === F.nokkel) return;
  F.d = d; F.nokkel = nokkel;
  tegn();
}
const hentIgjen = () => gjor(() => last());
/** app.js: noe er laget fra «Ny» i toppen – hent på nytt nå. */
export const lastPaNytt = () => last();

function tegn() {
  if (!F.rot || !F.d) return;
  const d = F.d;
  const dagTekst = datoLang(d.na);
  const tt = d.tilbud ? tilbudTrinn(d.tilbud, d.na, OPPSETT.purreDager) : null;
  const folg = folgOppDel(d, tt);
  // Øverst: hva som venter på kontoret, på én linje. Hvert punkt går til stedet det står.
  const venter = [...folg.venter, ...(tt?.purres.length ? [[tt.purres.length === 1 ? '1 tilbud uten svar' : `${tt.purres.length} tilbud uten svar`, 'f-tilbud']] : [])];
  const tilDel = (id) => { if (id === 'f-tilbud') { F.trinn = 'purres'; tegn(); } document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  F.rot.replaceChildren(
    el('div', { klasse: 'sidehode f-hode' },
      el('div', {}, el('h1', { tekst: 'Oversikt' }), el('p', { klasse: 'muted f-dato', tekst: `${dagTekst[0].toUpperCase()}${dagTekst.slice(1)} · uke ${ukenr(d.na)}` }))),
    el('p', { klasse: 'f-venter', id: 'f-venter' }, ...(venter.length
      ? [el('b', { tekst: 'Venter på kontoret: ' }), ...venter.flatMap(([tekst, id], i) => [i ? ' · ' : '', el('button', { type: 'button', klasse: 'f-venter-lenke', tekst, onclick: () => tilDel(id) })])]
      : ['Ingenting venter på kontoret nå.'])),
    el('div', { klasse: 'f-to' }, idagDel(d), folg.del),
    tt ? tilbudDel(d, tt) : '',
    ukeDel(d));
}

// ---------------------------------------------------------------- I dag

function bla(n) { F.dato = n === 0 ? dagStart(new Date()) : pluss(F.dato, n); hentIgjen(); }

function idagDel(d) {
  const idag = dagStart(d.na);
  const erIdag = F.dato.getTime() === idag.getTime();
  const folk = personer();
  // Radene: de som utfører jobber, og alle andre som har en jobb denne dagen.
  const dagens = d.avtaler.filter((a) => a.start < pluss(F.dato, 1) && a.slutt > F.dato);
  const medJobb = new Set(dagens.map((a) => a.montor_id));
  const plan = dagPlan(d.avtaler, folk.filter((m) => erUtforer(m) || medJobb.has(m.id)).map((m) => ({ id: m.id, navn: visningsnavn(m) })), F.dato);
  const na = naStrek(plan, F.dato, d.na);
  const timer = [];
  for (let m = plan.fraMin; m <= plan.tilMin; m += 60) timer.push(m);
  const lengde = plan.tilMin - plan.fraMin;
  const jobb = ({ a, venstre, bredde }) => {
    const sted = a.kunde_poststed || a.kunde_adresse || '';
    const tittel = `${tidsrom(a.start, a.slutt)} ${typeNavn(a.type)} – ${a.kunde_navn ?? 'Kunde'}${sted ? `, ${sted}` : ''}${a.ferdig_tid ? ' (ferdig)' : ''}`;
    return el('button', {
      type: 'button', klasse: `avt f-jobb${a.ferdig_tid ? ' ferdig' : ''}${bredde < 14 ? ' smal' : ''}`, 'data-jobb': a.id, title: tittel, 'aria-label': tittel,
      stil: { '--c': TYPER[a.type]?.farge ?? farge(a.montor_id), left: `${venstre}%`, width: `${bredde}%` },
      onclick: async () => { if (await apneAvtale({ avtale: a })) hentIgjen(); },
    },
    el('span', { klasse: 't' }, ikon(typeIkon(a.type)), klokke(a.start), el('span', { klasse: 'f-type', tekst: ` ${typeNavn(a.type)}` })),
    el('b', { tekst: a.kunde_navn ?? 'Kunde' }),
    sted ? el('span', { klasse: 's', tekst: sted }) : '');
  };
  const rad = (r) => el('div', { klasse: 'f-rad-person', 'data-person': r.person.id },
    el('div', { klasse: 'f-navn' },
      el('b', { tekst: r.person.navn }),
      el('span', { klasse: 'muted liten', tekst: r.antall ? (r.ferdig ? `${r.ferdig} av ${r.antall} ferdig` : `${r.antall} ${r.antall === 1 ? 'jobb' : 'jobber'}`) : 'Ledig' })),
    el('div', { klasse: 'f-spor' },
      ...timer.slice(1, -1).map((m) => el('i', { klasse: 'f-time', stil: { left: `${((m - plan.fraMin) / lengde) * 100}%` } })),
      ...r.jobber.map(jobb),
      na != null ? el('i', { klasse: 'f-na', stil: { left: `${na}%` } }) : ''));
  const nyJobb = erPlanlegger() ? el('button', { type: 'button', klasse: 'knapp lys', id: 'f-ny-jobb', onclick: async () => {
    const start = erIdag ? undefined : new Date(F.dato.getFullYear(), F.dato.getMonth(), F.dato.getDate(), 8);
    if (await apneAvtale({ forslag: start ? { start } : {} })) hentIgjen();
  } }, ikon('pluss'), 'Ny jobb') : '';
  return el('section', { klasse: 'f-del f-idag', id: 'f-idag' },
    el('div', { klasse: 'f-delhode' },
      el('h2', { tekst: erIdag ? 'I dag' : `${datoKort(F.dato)[0].toUpperCase()}${datoKort(F.dato).slice(1)}` }),
      el('span', { klasse: 'muted', id: 'f-idag-antall', tekst: plan.antall ? `${plan.antall} ${plan.antall === 1 ? 'jobb' : 'jobber'}${plan.ferdig ? `, ${plan.ferdig} ferdig` : ''}` : '' }),
      el('div', { klasse: 'datonav f-nav' },
        el('button', { type: 'button', 'aria-label': 'Forrige dag', tekst: '‹', onclick: () => bla(-1) }),
        erIdag ? '' : el('button', { type: 'button', id: 'f-til-idag', tekst: 'Til i dag', onclick: () => bla(0) }),
        el('button', { type: 'button', 'aria-label': 'Neste dag', tekst: '›', onclick: () => bla(1) }))),
    plan.rader.length ? el('div', { klasse: 'f-tidslinje' },
      el('div', { klasse: 'f-rad-person f-akse', 'aria-hidden': 'true' }, el('div', { klasse: 'f-navn' }),
        el('div', { klasse: 'f-spor' }, ...timer.slice(0, -1).map((m) => el('span', { stil: { left: `${((m - plan.fraMin) / lengde) * 100}%` }, tekst: fraMin(m).slice(0, 2) })))),
      ...plan.rader.map(rad))
      : el('p', { klasse: 'muted', tekst: 'Ingen å vise jobber for. Legg inn de ansatte under Ansatte.' }),
    plan.rader.length && !plan.antall ? el('p', { klasse: 'muted f-tom', id: 'f-idag-tom', tekst: erIdag ? 'Ingen jobber i dag.' : 'Ingen jobber denne dagen.' }) : '',
    el('div', { klasse: 'f-delfot' }, nyJobb, el('a', { klasse: 'lenke', href: '#kalender', tekst: 'Åpne kalenderen' })));
}

// ---------------------------------------------------------------- Følg opp

/** Én rad: hva det gjelder, en linje under, og knappen. */
const folgRad = (id, tittel, under, handling, { fare = false } = {}) => el('li', { klasse: `f-folg-rad${fare ? ' fare' : ''}`, 'data-folg': id },
  el('div', { klasse: 'f-folg-tekst' }, el('b', { tekst: tittel }), under ? el('span', { klasse: 'muted', tekst: under }) : ''), handling ?? '');
const knapp = (tekst, fn, { gul = false, id = null } = {}) => el('button', {
  type: 'button', klasse: `knapp ${gul ? 'gul' : 'lys'} f-knapp`, ...(id ? { id } : {}), tekst,
  onclick: async (ev) => { const k = ev.currentTarget; k.disabled = true; try { await gjor(fn); } finally { k.disabled = false; } },
});

function folgOppDel(d, tt) {
  const grupper_ = []; const venter = []; // venter = [tekst, id] til linja øverst
  /** En gruppe med overskrift; over MAKS rader: «Vis alle n» (åpner resten her). */
  const gruppe = (nokkel, tittel, rader, alle = null, kort = null) => {
    if (!rader.length) return;
    if (kort) venter.push([kort(rader.length), `f-gruppe-${nokkel}`]);
    const apen = F.apne.has(nokkel);
    const vist = apen ? rader : rader.slice(0, MAKS);
    grupper_.push(el('div', { klasse: 'f-gruppe', id: `f-gruppe-${nokkel}`, 'data-gruppe': nokkel },
      el('h3', { tekst: `${tittel} (${rader.length})` }),
      el('ul', { klasse: 'f-folg-liste' }, ...vist),
      rader.length > vist.length ? el('button', { type: 'button', klasse: 'lenke', tekst: `Vis alle ${rader.length}`, onclick: () => { F.apne.add(nokkel); tegn(); } }) : '',
      alle ?? ''));
  };
  const linjer = (t) => (t.linjer?.find((l) => l.slag === 'pakke') ?? t.linjer?.[0])?.navn ?? '';

  // 1. Godtatte tilbud som ikke står i kalenderen: kunden venter på en dato.
  if (tt) {
    gruppe('godtatt', 'Godtatt – ikke satt opp', tt.godtatt.map((t) => folgRad(`godtatt:${t.id}`, t.kunde_navn ?? 'Kunde',
      [linjer(t), kr(t.sum_ore), `godtatt ${sidenTekst(t.dager)}`].filter(Boolean).join(' · '),
      erPlanlegger() ? knapp('Sett opp', async () => { if (await settOppTilbud(t)) { melding('Jobben er satt i kalenderen.'); oppdaterGodtatt(); await last(); } }, { gul: true }) : '')),
    null, (n) => (n === 1 ? '1 godtatt tilbud å sette opp' : `${n} godtatte tilbud å sette opp`));
  }
  // 2. Nye henvendelser fra skjemaet på nettsiden.
  if (d.henv > 0) {
    gruppe('henvendelse', 'Henvendelser', [folgRad('henvendelse', d.henv === 1 ? '1 ny henvendelse fra skjemaet' : `${d.henv} nye henvendelser fra skjemaet`, 'Noen har skrevet i stedet for å ringe.',
      knapp('Se', async () => { await henvendelserDialog(); document.getElementById('dialog-henvendelser')?.addEventListener('close', hentIgjen, { once: true }); }, { gul: true }))],
    null, () => (d.henv === 1 ? '1 ny henvendelse' : `${d.henv} nye henvendelser`));
  }
  // 3. Påminnelser som er forfalt eller gjelder i dag.
  if (d.pmListe && d.pmIdag) {
    const g = grupper(d.pmListe, d.pmIdag);
    gruppe('paaminnelse', 'Påminnelser', [...g.forfalt, ...g.idag].map((p) => folgRad(`paaminnelse:${p.id}`, p.tekst,
      [p.kunde_navn, forfallTekst(p.forfall, d.pmIdag), paaminnelserKanAlle() && p.medlem_navn ? p.medlem_navn : ''].filter(Boolean).join(' · '),
      knapp('Utført', async () => { try { await utforPaaminnelse(p); melding('Utført.'); } catch (e) { melding(feiltekst(e), { feil: true }); } await last(); }),
      { fare: g.forfalt.includes(p) })),
    el('button', { type: 'button', klasse: 'lenke', id: 'f-alle-paaminnelser', tekst: 'Alle påminnelser', onclick: () => gjor(() => paaminnelserDialog({ vedEndring: () => last() })) }),
    (n) => (n === 1 ? '1 påminnelse' : `${n} påminnelser`));
  }
  // 4. Jobber som er over og ikke merket ferdig (siste 14 dager).
  gruppe('ikkeferdig', 'Ikke merket ferdig', ikkeFerdige(d.avtaler, d.na).map((a) => folgRad(`ikkeferdig:${a.id}`, `${typeNavn(a.type)} hos ${a.kunde_navn ?? 'kunde'}`,
    `${datoKort(a.start)} · ${visningsnavn(medlem(a.montor_id))}`,
    knapp('Åpne', async () => { if (await apneAvtale({ avtale: a })) await last(); }))),
  null, (n) => (n === 1 ? '1 jobb ikke merket ferdig' : `${n} jobber ikke merket ferdig`));
  // 5. Etterkontroll som ikke er satt opp (firmaets regel, f.eks. kontrollmåling etter montering).
  for (const [i, regel] of OPPSETT.etterkontroll.entries()) {
    if (!d.lang || !TYPER[regel.type]) continue;
    const navn = typeNavn(regel.type);
    gruppe(`etterkontroll${i || ''}`, `${navn} som ikke er satt opp`, etterkontroll(d.lang, regel, d.na).map((k) => folgRad(`etterkontroll:${k.kunde_id}`, k.kunde_navn ?? 'Kunde',
      `${typeNavn(regel.etter)} ${datoKort(k.utfort)} · ${sidenTekst(k.dager)}${k.kunde_poststed ? ` · ${k.kunde_poststed}` : ''}`,
      erPlanlegger() ? knapp('Sett opp', async () => {
        const kunde = { id: k.kunde_id, navn: k.kunde_navn, adresse: k.kunde_adresse, postnr: k.kunde_postnr, poststed: k.kunde_poststed, telefon: k.kunde_telefon };
        if (await apneAvtale({ forslag: { kunde, type: regel.type, montor_id: k.montor_id, notat: `${navn} etter ${typeNavn(regel.etter).toLowerCase()} ${datoKort(k.utfort)}` } })) await last();
      }, { gul: k.forfalt }) : '', { fare: k.forfalt })),
    null, (n) => `${n} ${navn.toLowerCase()} å sette opp`);
  }
  // 6. Åpne avvik.
  if (d.avvik) {
    gruppe('avvik', 'Åpne avvik', d.avvik.map((v) => folgRad(`avvik:${v.id}`, v.tekst,
      [v.kunde_navn, `meldt ${sidenTekst(dagerSiden(v.opprettet, d.na))}`].filter(Boolean).join(' · '),
      el('a', { klasse: 'knapp lys f-knapp', href: '#avvik', tekst: 'Åpne' }))),
    null, (n) => (n === 1 ? '1 åpent avvik' : `${n} åpne avvik`));
  }
  const antall = grupper_.reduce((n, g) => n + g.querySelectorAll('.f-folg-rad').length, 0);
  return { venter, del: el('section', { klasse: 'f-del f-folg', id: 'f-folg' },
    el('div', { klasse: 'f-delhode' }, el('h2', { tekst: 'Følg opp' })),
    antall ? grupper_ : el('p', { klasse: 'muted f-tom', id: 'f-folg-tom', tekst: 'Ingenting å følge opp.' })) };
}

// ---------------------------------------------------------------- Tilbud

const kanSms = () => erIos() || erAndroid() || erMac();

/** Purring i ett trykk: SMS-appen (telefon, nettbrett, Mac), ellers e-post, ellers teksten på utklippstavla. */
function purreKnapp(t, { gul }) {
  // Samme ord på alle («Purr»), og hvordan den går står etter: på SMS, på e-post, eller teksten kopieres.
  if (!t.token) return knapp('Åpne', async () => { await apneTilbud(t); await last(); });
  const tekst = purreTekst(S.firma.firma_navn, t.kunde_navn, kundeLenke(t.token));
  const tlf = String(t.kunde_telefon ?? '').trim(); const epost = String(t.kunde_epost ?? '').trim();
  const klasse = `knapp ${gul ? 'gul' : 'lys'} f-knapp`;
  if (tlf && kanSms()) return el('a', { klasse, 'data-purr': 'sms', href: smsLenke(tlf, tekst, erIos()), tekst: 'Purr på SMS' });
  if (epost) {
    return el('a', { klasse, 'data-purr': 'epost', tekst: 'Purr på e-post',
      href: `mailto:${encodeURIComponent(epost).replace(/%40/g, '@')}?subject=${encodeURIComponent(`Tilbud ${t.nummer} fra ${S.firma.firma_navn}`)}&body=${encodeURIComponent(tekst)}` });
  }
  return el('button', { type: 'button', klasse, 'data-purr': 'kopier', tekst: 'Purr – kopier tekst', onclick: async () => {
    try { await navigator.clipboard.writeText(tekst); melding(`Purringen til ${t.kunde_navn ?? 'kunden'} er kopiert. Lim den inn i en SMS${tlf ? ` til ${tlf}` : ''}.`); } catch { melding('Fikk ikke kopiert. Åpne tilbudet og bruk «Kopier lenken».', { feil: true }); }
  } });
}

// Rekkefølgen tilbudet går: ikke sendt → sendt → åpnet → godtatt. Hvert tilbud står ett sted. «Ikke svart» står for seg til slutt:
// det er de av de sendte og åpnede som har ventet lenge.
const TRINN = [['ikkeSendt', 'Ikke sendt'], ['sendt', 'Sendt, ikke åpnet'], ['apnet', 'Åpnet, ikke svart'], ['godtatt', 'Godtatt, ikke satt opp'], ['purres', 'Ikke svart']];

function tilbudDel(d, tt) {
  const navn = (k, n) => (k === 'purres' ? `Ikke svart på ${OPPSETT.purreDager} dager` : n);
  const synlige = TRINN.filter(([k]) => k !== 'ikkeSendt' || tt.ikkeSendt.length);
  // Første gang: det som haster mest og har noe i seg.
  if (!F.trinn || !synlige.some(([k]) => k === F.trinn)) F.trinn = tt.purres.length ? 'purres' : (synlige.find(([k]) => tt[k].length) ?? synlige[0])[0];
  const valgt = tt[F.trinn];
  const pakke = (t) => (t.linjer?.find((l) => l.slag === 'pakke') ?? t.linjer?.[0])?.navn ?? '';
  const handling = (t) => {
    if (t.trinn === 'akseptert') return erPlanlegger() ? knapp('Sett opp', async () => { if (await settOppTilbud(t)) { melding('Jobben er satt i kalenderen.'); oppdaterGodtatt(); await last(); } }, { gul: true }) : '';
    if (t.trinn === 'laget') return knapp('Send', async () => { await apneTilbud(t); await last(); }, { gul: true });
    return purreKnapp(t, { gul: F.trinn === 'purres' });
  };
  const tlf = (t) => (t.kunde_telefon ? el('a', { klasse: 'f-tlf', href: `tel:${String(t.kunde_telefon).replace(/[^\d+]/g, '')}`, tekst: t.kunde_telefon }) : '');
  const nar = (t) => (t.trinn === 'akseptert' ? `Godtatt ${datoKortOslo(t.akseptert_tid, d.na)}`
    : t.trinn === 'laget' ? 'Lenke laget' : `Sendt ${sidenTekst(t.dager)}${t.apnet_tid ? `, åpnet ${datoKortOslo(t.apnet_tid, d.na)}` : ', ikke åpnet'}`);
  const rad = (t) => el('tr', { 'data-tilbud': t.id },
    el('td', { klasse: 'f-kunde' },
      el('button', { type: 'button', klasse: 'f-apne', tekst: t.kunde_navn ?? 'Kunde', onclick: () => gjor(async () => { await apneTilbud(t); await last(); }) }), tlf(t)),
    el('td', {}, el('span', { tekst: pakke(t) }), el('span', { klasse: 'muted liten', tekst: `Nr. ${t.nummer} · ${visningsnavn(medlem(t.laget_av))}` })),
    el('td', { klasse: 'f-sum', tekst: kr(t.sum_ore) }),
    el('td', {}, el('span', { tekst: nar(t) })),
    el('td', { klasse: 'f-handling' }, handling(t)));
  return el('section', { klasse: 'f-del f-tilbud', id: 'f-tilbud' },
    el('div', { klasse: 'f-delhode' }, el('h2', { tekst: 'Tilbud ute hos kunder' }), el('a', { klasse: 'lenke', href: '#tilbud', tekst: 'Alle tilbud' })),
    el('div', { klasse: 'f-trinn', role: 'group', 'aria-label': 'Vis tilbud' }, ...synlige.map(([k, n]) => el('button', {
      type: 'button', klasse: `f-trinnknapp f-t-${k}${tt[k].length ? ' har' : ''}`, 'data-trinn': k, 'aria-pressed': String(F.trinn === k), onclick: () => { F.trinn = k; tegn(); },
    }, el('b', { tekst: String(tt[k].length) }), el('span', { tekst: navn(k, n) }), el('small', { tekst: tt[k].length ? `${k === 'purres' ? 'av sendt og åpnet · ' : ''}${kr(tt.sum[k])}` : '' })))),
    valgt.length ? el('table', { klasse: 'f-tabell', id: 'f-tilbudliste' },
      el('thead', {}, el('tr', {}, ...['Kunde', 'Tilbud', 'Sum', 'Sendt', ''].map((h) => el('th', { scope: 'col', tekst: h })))),
      el('tbody', {}, ...valgt.map(rad)))
      : el('p', { klasse: 'muted f-tom', tekst: F.trinn === 'purres' ? `Ingen har ventet mer enn ${OPPSETT.purreDager} dager på svar.` : 'Ingen tilbud her nå.' }));
}

// ---------------------------------------------------------------- Uka

function ukeDel(d) {
  if (!d.oversikt) return '';
  const u = ukeTall(d.oversikt, d.tilbud, d.uke, pluss(d.uke, 7));
  const tall = (n, tekst, id) => el('span', { 'data-uketall': id }, el('b', { tekst: String(n) }), ` ${tekst}`);
  const deler = [
    tall(`${u.ferdig} av ${u.jobber}`, 'jobber ferdig', 'jobber'),
    d.tilbud ? tall(u.sendt, 'tilbud sendt', 'sendt') : null,
    d.tilbud ? tall(u.godtatt, u.godtatt ? `godtatt denne uka (${kr(u.godtattOre)})` : 'godtatt denne uka', 'godtatt') : null,
    tall(u.avvik, u.avvik === 1 ? 'åpent avvik' : 'åpne avvik', 'avvik'),
  ].filter(Boolean);
  return el('section', { klasse: 'f-del f-uke', id: 'f-uke' },
    el('div', { klasse: 'f-delhode' }, el('h2', { tekst: `Uke ${ukenr(d.na)}` }), el('a', { klasse: 'lenke', id: 'f-rapport', href: '#oversikt', tekst: 'Rapport og eksport' })),
    el('p', { klasse: 'f-ukelinje' }, ...deler.flatMap((x, i) => (i ? [' · ', x] : [x]))));
}
