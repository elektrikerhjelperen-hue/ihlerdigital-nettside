// Materialliste til Tripletex (jobb 1292, kontrakt ~/Apper-filer/Elektrikerhjelpen/materialliste/FORMAT.md): rene funksjoner,
// testet i test/materialliste.test.mjs. Tekstene er de samme på iOS, Android og kontorsiden (FORMAT §1 og §2 «Svar og feil»).

export const MAKS_LINJER = 300;
export const MAKS_ANTALL = 100000;
export const MAKS_NAVN = 200;
export const MAKS_MERKNAD = 500;

// ---------------------------------------------------------------- normalisering (FORMAT §2, vektorene i test/ml-normalisering-vektorer.json)

/** Tabulator, linjeskift, CR og hardt mellomrom → mellomrom; flere mellomrom → ett; trim; små bokstaver. */
export function norm(s) {
  return String(s ?? '').replace(/[\t\n\r ]/g, ' ').replace(/ {2,}/g, ' ').trim().toLocaleLowerCase('nb');
}

/** Samme vare: «t:<tripletex_id>», fritekst «f:<navn>|<enhet>» (normalisert). */
export function nokkel(l) {
  return l?.tripletex_id != null ? `t:${l.tripletex_id}` : `f:${norm(l?.navn)}|${norm(l?.enhet)}`;
}

/** Navnet slik serveren renser det (store/små bokstaver beholdes). */
export function rensNavn(s) {
  // eslint-disable-next-line no-control-regex
  return String(s ?? '').replace(/[\t\n\r ]/g, ' ').replace(/[\u0000-\u001f\u007f]/g, '').replace(/ {2,}/g, ' ').trim().slice(0, MAKS_NAVN);
}

// ---------------------------------------------------------------- status og feil

export const STATUS = {
  kladd: 'Kladd',
  venter_nett: 'Venter på nett',
  sendt: 'Sendt inn',
  godkjent: 'Godkjent',
  tripletex: 'Sendt til Tripletex',
  feil: 'Tripletex avviste lista',
  sender: 'Sendes til Tripletex …',
  uviss: 'Usikkert om lista kom fram – sjekk i Tripletex',
  avvist: 'Kunne ikke sendes inn',
};

/** Statusteksten (FORMAT §1). `koblet` = bedriften er koblet til Tripletex. */
export function statusTekst(rad, { koblet = true } = {}) {
  const s = rad?.status;
  if (s === 'godkjent' && !koblet) return 'Godkjent – ikke sendt til Tripletex ennå';
  return STATUS[s] ?? String(s ?? '');
}

/** Klasse til statusmerket: «vent» (sjefen må gjøre noe), «ok», «feil», «info». */
export function statusKlasse(s) {
  if (s === 'sendt') return 'vent';
  if (s === 'tripletex') return 'ok';
  if (s === 'feil' || s === 'uviss') return 'feil';
  return 'info';
}

/** Ventende for sjefen = det han må gjøre noe med (FORMAT Endringer 8). */
export const erVentende = (r) => ['sendt', 'feil', 'uviss'].includes(r?.status);
/** Sjefen kan endre linjene (materialliste_endre). */
export const kanEndres = (r) => ['sendt', 'feil', 'godkjent'].includes(r?.status);

export const FEIL_TEKST = {
  ikke_innlogget: 'Logg inn på nytt',
  ikke_tilgang: 'Du har ikke tilgang til denne lista',
  ikke_paa: 'Materialliste er slått av i bedriften',
  ukjent_kunde: 'Fant ikke kunden',
  endret_av_andre: 'Lista er endret et annet sted – last inn på nytt',
  feil_status: 'Lista kan ikke endres nå',
  opptatt: 'En annen liste til samme kunde sendes nå – prøv igjen om litt',
  kunde_ikke_koblet: 'Kunden er ikke koblet til Tripletex',
  ikke_koblet: 'Bedriften er ikke koblet til Tripletex',
  ugyldig: 'Noe i lista er ugyldig',
  ikke_satt_opp: 'Tripletex er ikke satt opp på serveren',
  serverfeil: 'Noe gikk galt på serveren – prøv igjen',
  ingen_nett: 'Venter på nett',
};

/** Feilkoden fra et ApiFeil: Edge Function gir den i `kode` ({feil}), RPC-ene i `message` (raise exception '<kode>'). */
export function feilKode(e) {
  if (!e) return null;
  if (e.status === 0) return 'ingen_nett';
  for (const k of [e.kode, e.message]) if (typeof k === 'string' && FEIL_TEKST[k]) return k;
  if (e.status === 401) return 'ikke_innlogget';
  return null;
}

export function feilTekst(e) {
  const k = feilKode(e);
  return k ? FEIL_TEKST[k] : (e?.message || 'Noe gikk galt.');
}

// ---------------------------------------------------------------- antall

/** «2,5» / «4» → tall, eller null hvis ugyldig (> 0, ≤ 100000, maks 3 desimaler). */
export function tolkAntall(v) {
  const t = String(v ?? '').trim().replace(/\s/g, '').replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  const n = Number(t);
  if (!Number.isFinite(n) || n <= 0 || n > MAKS_ANTALL) return null;
  if (Math.round(n * 1000) / 1000 !== n) return null;
  return n;
}

/** 2.5 → «2,5». */
export const antallTekst = (n) => String(n).replace('.', ',');

// ---------------------------------------------------------------- linjer

const uuid = () => crypto.randomUUID();

/** Ny linje fra en Tripletex-vare / favoritt / ofte brukt (tripletex_id kan være null = fritekst). */
export function lagLinje(v, kilde, antall = 1, nyId = uuid) {
  const navn = rensNavn(v.navn);
  return {
    id: nyId(),
    tripletex_id: v.tripletex_id ?? null,
    varenr: String(v.varenr ?? '').trim().slice(0, 50),
    elnr: String(v.elnr ?? '').trim().slice(0, 50),
    navn,
    enhet: String(v.enhet ?? '').trim().slice(0, 20) || 'stk',
    antall,
    kilde: v.tripletex_id == null && kilde === 'register' ? 'fritekst' : kilde,
  };
}

/** Legg til en vare: står den der fra før (samme nøkkel), økes antallet med 1. Gir ny liste. */
export function leggTilVare(linjer, v, kilde, nyId = uuid) {
  const ny = lagLinje(v, kilde, 1, nyId);
  if (!ny.navn) return linjer;
  const k = nokkel(ny);
  const i = linjer.findIndex((l) => nokkel(l) === k);
  if (i >= 0) {
    const ut = [...linjer];
    ut[i] = { ...ut[i], antall: Math.min(MAKS_ANTALL, Math.round((Number(ut[i].antall) + 1) * 1000) / 1000) };
    return ut;
  }
  if (linjer.length >= MAKS_LINJER) return linjer;
  return [...linjer, ny];
}

/**
 * «Hent forslag fra romkart» (FORMAT §2): forslagene kommer som fritekst med kilde «romkart». Står samme normaliserte
 * navn+enhet (fritekst) der fra før, hoppes forslaget over – ingenting fjernes og ingenting telles dobbelt.
 * `forslag` = [{ navn, antall, enhet }]. Gir { linjer, lagtTil, hoppetOver }.
 */
export function leggTilRomkart(linjer, forslag, nyId = uuid) {
  const ut = [...linjer];
  const finnes = new Set(ut.filter((l) => l.tripletex_id == null).map(nokkel));
  let lagtTil = 0; let hoppetOver = 0;
  for (const f of forslag) {
    const antall = Math.round(Number(f.antall) * 1000) / 1000;
    const l = lagLinje({ navn: f.navn, enhet: f.enhet }, 'romkart', antall, nyId);
    const k = nokkel(l);
    if (!l.navn || !(antall > 0) || antall > MAKS_ANTALL || finnes.has(k) || ut.length >= MAKS_LINJER) { hoppetOver++; continue; }
    finnes.add(k);
    ut.push(l);
    lagtTil++;
  }
  return { linjer: ut, lagtTil, hoppetOver };
}

/** Alle linjene fra kundens materialliste (materiell.js `kundeMateriell().deler`), i rekkefølge. */
export const romkartForslag = (deler) => deler.flatMap((d) => d.linjer.map((l) => ({ navn: l.navn, antall: l.antall, enhet: l.enhet })));

// ---------------------------------------------------------------- søk i Tripletex-varene

/** Søk på navn, varenummer eller elnummer (minst 1 tegn). Treff som begynner med søket først, så navn. Inaktive tas ikke med. */
export function sokVarer(varer, sok, maks = 20) {
  const q = norm(sok);
  if (!q) return [];
  const ut = [];
  for (const v of varer) {
    if (v.inaktiv) continue;
    const felt = [norm(v.navn), norm(v.varenr), norm(v.elnr)];
    if (!felt.some((f) => f.includes(q))) continue;
    const start = felt.some((f) => f.startsWith(q)) || norm(v.navn).split(' ').some((o) => o.startsWith(q));
    ut.push({ v, start });
  }
  ut.sort((a, b) => Number(b.start) - Number(a.start) || String(a.v.navn).localeCompare(String(b.v.navn), 'nb'));
  return ut.slice(0, maks).map((x) => x.v);
}

// ---------------------------------------------------------------- endringer og konflikt

const linjeLik = (a, b) => a.antall === b.antall && a.navn === b.navn && a.enhet === b.enhet && a.tripletex_id === b.tripletex_id;

/** Er linjene/merknaden endret fra utgangspunktet? */
export function erEndret(base, linjer, merknad) {
  if ((base.merknad ?? '') !== (merknad ?? '')) return true;
  if (base.linjer.length !== linjer.length) return true;
  return base.linjer.some((l, i) => l.id !== linjer[i].id || !linjeLik(l, linjer[i]));
}

/**
 * Versjonskonflikt (`endret_av_andre`): legg sjefens endringer (fra `base` til `mine`) oppå den nye versjonen fra serveren,
 * så ingenting av det han har gjort går tapt. Per linje-id: nye linjer legges til (om de ikke finnes), fjernede tas bort,
 * endrede felt settes; en linje endret her men fjernet der, tas med igjen (`tilbake` = navnene). Merknaden: endret her = vår, ellers serverens. Gir { linjer, merknad }.
 */
export function flettEndringer(base, mine, server) {
  const baseMap = new Map(base.linjer.map((l) => [l.id, l]));
  const mineMap = new Map(mine.linjer.map((l) => [l.id, l]));
  const ut = [];
  for (const s of server.linjer) {
    const b = baseMap.get(s.id);
    const m = mineMap.get(s.id);
    if (b && !m) continue; // fjernet her
    if (b && m && !linjeLik(b, m)) {
      const l = { ...s };
      for (const f of ['antall', 'navn', 'enhet']) if (b[f] !== m[f]) l[f] = m[f];
      ut.push(l);
    } else ut.push({ ...s });
  }
  const iServer = new Set(server.linjer.map((l) => l.id));
  // Linje endret her, men fjernet et annet sted: tas med igjen (endringen skal ikke forsvinne stille).
  const tilbake = [];
  for (const m of mine.linjer) {
    const b = baseMap.get(m.id);
    if (b && !iServer.has(m.id) && !linjeLik(b, m)) { ut.push(m); tilbake.push(m.navn); }
  }
  const iUt = new Set(ut.map((l) => l.id));
  for (const m of mine.linjer) {
    if (baseMap.has(m.id) || iUt.has(m.id) || iServer.has(m.id)) continue;
    // Ny linje her: samme vare lagt til på serveren imens → slå sammen antall i stedet for to linjer.
    const j = ut.findIndex((l) => !baseMap.has(l.id) && nokkel(l) === nokkel(m));
    if (j >= 0) ut[j] = { ...ut[j], antall: Math.max(ut[j].antall, m.antall) };
    else ut.push(m);
  }
  const merknad = (base.merknad ?? '') !== (mine.merknad ?? '') ? mine.merknad : server.merknad;
  return { linjer: ut.slice(0, MAKS_LINJER), merknad: merknad ?? '', tilbake, kuttet: Math.max(0, ut.length - MAKS_LINJER) };
}

/** Kort oppsummering til lista: «3 varer · 1 fritekst». */
export function linjeSammendrag(linjer) {
  const fri = linjer.filter((l) => l.tripletex_id == null).length;
  const varer = linjer.length - fri;
  const d = [];
  if (varer) d.push(`${varer} ${varer === 1 ? 'vare' : 'varer'}`);
  if (fri) d.push(`${fri} fritekst`);
  return d.join(' · ') || 'tom';
}

/** Kladd til materialliste_send_inn (fast id: samme liste sendt to ganger = samme rad). */
export function innsending({ id, bedriftId, kundeId, linjer, merknad, naa = new Date() }) {
  return {
    id, bedrift_id: bedriftId, kunde_id: kundeId,
    linjer: linjer.map((l) => ({ id: l.id, tripletex_id: l.tripletex_id ?? null, varenr: l.varenr ?? '', elnr: l.elnr ?? '', navn: l.navn, enhet: l.enhet || 'stk', antall: l.antall, kilde: l.kilde })),
    merknad: String(merknad ?? '').trim().slice(0, MAKS_MERKNAD) || null,
    sendt_tid: naa.toISOString(),
  };
}
