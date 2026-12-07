// Lister og jobbsjekkliste (jobb 1166). Rene funksjoner, testet i test/meny-lister.test.mjs.
// - Liste: oppgave.data.liste (tekst, f.eks. «Hemsedal»). Appen beholder ukjente data-nøkler (Bedriftslager huskEkstra),
//   så feltet overlever når montøren lagrer i appen. Ingen liste = Innboks-kolonnen på tavla.
// - Sjekkliste på jobben: oppgave.data.sjekkliste = [{ id, tekst, type: 'punkt'|'tekst'|'overskrift', ferdig }].
//   Notatet er eget felt (oppgave.data.notat, samme som «Notat» i appen).

export const FAKTURA = 'Klar til fakturering';
export const MAKS_LISTENAVN = 60;
export const MAKS_SJEKKPUNKTER = 100;

const FARGER = ['#2563EB', '#16A34A', '#9333EA', '#0891B2', '#DB2777', '#4F46E5', '#65A30D', '#B45309'];

export function rensListenavn(s) {
  return String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAKS_LISTENAVN);
}

export const listeFor = (o) => rensListenavn(typeof o?.data?.liste === 'string' ? o.data.liste : '');
/** Samme liste uansett store/små bokstaver («hemsedal» = «Hemsedal»), som i alleLister. */
export const sammeListe = (a, b) => rensListenavn(a).toLocaleLowerCase('nb') === rensListenavn(b).toLocaleLowerCase('nb');

export function listeFarge(navn) {
  if (navn === FAKTURA) return '#EA580C';
  if (!navn) return '#71717A';
  let h = 0;
  for (const c of navn.toLocaleLowerCase('nb')) h = (h * 31 + c.codePointAt(0)) >>> 0;
  return FARGER[h % FARGER.length];
}

/** Alle lister: de som er i bruk på synlige oppgaver + egne (tomme) lister, sortert, «Klar til fakturering» sist. */
export function alleLister(oppgaver, egne = []) {
  const sett = new Map();
  const legg = (n) => { const r = rensListenavn(n); if (r && !sett.has(r.toLocaleLowerCase('nb'))) sett.set(r.toLocaleLowerCase('nb'), r); };
  for (const o of oppgaver) legg(listeFor(o));
  for (const n of egne) legg(n);
  sett.delete(FAKTURA.toLocaleLowerCase('nb'));
  return [...[...sett.values()].sort((a, b) => a.localeCompare(b, 'nb')), FAKTURA];
}

// ---------------------------------------------------------------- sjekkliste på jobben

const TYPER = new Set(['punkt', 'tekst', 'overskrift']);

export function lesSjekkliste(o) {
  const r = o?.data?.sjekkliste;
  if (!Array.isArray(r)) return [];
  return r.filter((p) => p && typeof p === 'object' && typeof p.tekst === 'string')
    .map((p) => ({ ...p, id: String(p.id || ''), type: TYPER.has(p.type) ? p.type : 'punkt', ferdig: p.ferdig === true }));
}

/** Klar til lagring: tomme linjer tas bort, maks antall, ukjente felt på punktene beholdes. */
export function rensSjekkliste(liste) {
  const ut = [];
  for (const p of liste) {
    const tekst = String(p.tekst ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 300);
    if (!tekst) continue;
    const r = { ...p, id: p.id || crypto.randomUUID().toLowerCase(), tekst, type: TYPER.has(p.type) ? p.type : 'punkt' };
    if (r.type === 'punkt') r.ferdig = p.ferdig === true; else delete r.ferdig;
    ut.push(r);
  }
  if (ut.length > MAKS_SJEKKPUNKTER) throw new Error(`Høyst ${MAKS_SJEKKPUNKTER} linjer i sjekklista.`);
  return ut;
}

export function sjekkTelling(liste) {
  const p = liste.filter((x) => x.type === 'punkt');
  return { ferdig: p.filter((x) => x.ferdig).length, alle: p.length };
}

/** Punktene fra en skjemamal som linjer i jobbens sjekkliste (overskrift = malens navn). */
export function fraMal(mal) {
  return [
    { id: crypto.randomUUID().toLowerCase(), type: 'overskrift', tekst: String(mal?.navn ?? 'Skjema').slice(0, 300) },
    ...(mal?.punkter ?? []).map((p) => ({ id: crypto.randomUUID().toLowerCase(), type: 'punkt', tekst: String(p.tekst ?? '').slice(0, 300), ferdig: false })),
  ];
}

/**
 * Treveis fletting av sjekklista (to på kontoret endrer samtidig): `grunn` = lista slik den var da vi begynte, `server` = lista
 * på serveren nå, `lokal` = vår. Per linje-id: endret her → vår; ellers serverens. Slettet her → borte; ny på serveren → med (til slutt).
 */
export function flettSjekkliste(grunn, server, lokal) {
  const lik = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const g = new Map(grunn.map((x) => [x.id, x]));
  const sv = new Map(server.map((x) => [x.id, x]));
  const ut = [];
  for (const x of lokal) {
    const for_ = g.get(x.id);
    if (!for_) { ut.push(x); continue; } // ny her
    if (!sv.has(x.id) && lik(for_, x)) continue; // slettet der, ikke endret her
    ut.push(lik(for_, x) && sv.has(x.id) ? sv.get(x.id) : x);
  }
  const lokaleId = new Set(lokal.map((x) => x.id));
  for (const x of server) if (!g.has(x.id) && !lokaleId.has(x.id)) ut.push(x); // ny der
  return ut;
}
