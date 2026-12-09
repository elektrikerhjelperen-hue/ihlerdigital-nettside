// Tripletex-kunder på nettsiden (jobb 1191): rene funksjoner, samme regler som appene (jobb 1062/1136).
// Flettingen er en ordrett port av referansen ~/Apper-filer/Elektrikerhjelpen/tripletex-bygg/fletting-ref.mjs, og
// test/ttfletting.test.mjs kjører de felles vektorene (test/tripletex-vektorer.json) som iOS og Android også kjører.
// Koble-hjelperne (ledige, poeng, forrigeVedKobling, nyKundeFelt, navnForNy) følger TripletexKobleKunde i iOS 3.13.
// Ingen DOM, ingen nett: testes med node --test.

export const FELT = ['navn', 'adresse', 'telefon', 'epost'];

/** Fast kunde-id for en Tripletex-kunde (samme som appene): sha256 av «tripletex|<bedrift>|<id>», uuid versjon 5. */
export async function tripletexKundeId(bedrift, id) {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`tripletex|${String(bedrift).toLowerCase()}|${id}`)));
  const b = d.slice(0, 16);
  b[6] = (b[6] & 0x0f) | 0x50;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** Faste id-er for radene uten kobling (flett trenger dem synkront). */
export async function fasteIder(bedrift, rader) {
  const m = new Map();
  for (const r of rader) if (!r.kunde_id) m.set(r.tripletex_id, await tripletexKundeId(bedrift, r.tripletex_id));
  return m;
}

export const trim = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
export const sifre = (s) => String(s ?? '').replace(/\D/g, '');
export function norm(felt, s) {
  const t = trim(s);
  if (felt === 'telefon') { const d = sifre(t); return d.length >= 8 ? d.slice(-8) : d; }
  if (felt === 'epost') return t.toLowerCase();
  return t.toLocaleLowerCase('nb');
}
export const normNavn = (s) => trim(s).toLocaleLowerCase('nb').replace(/[^a-z0-9æøåäöüé]/g, '');
/** Org.nr. hos oss: 9 sifre i navn eller notater, sammenhengende eller 3-3-3 med mellomrom. */
export function orgnrIApp(k) {
  const tekst = `${k.navn ?? ''} ${k.notater ?? ''}`;
  return [...tekst.matchAll(/(?<!\d)(\d{3}) ?(\d{3}) ?(\d{3})(?!\d)/g)].map((x) => x[1] + x[2] + x[3]);
}
export function postnrIApp(adresse) {
  const m = [...trim(adresse).matchAll(/(?<!\d)(\d{4})(?!\d)/g)];
  return m.length ? m[m.length - 1][1] : '';
}

/**
 * Flettingen (referansen ordrett). rader = tripletex_kunder, kunder = { id, navn, adresse, telefon, epost, notater },
 * faste = Map tripletex_id → fast kunde-id (fasteIder). Gir handlingene kvitter/oppdater/forslag/inaktiv/koble/sporSamme/opprett.
 */
export function flett({ rader, kunder, faste }) {
  const handlinger = [];
  const kundeMap = new Map(kunder.map((k) => [k.id.toLowerCase(), k]));
  const koblet = new Set(rader.filter((r) => r.kunde_id).map((r) => r.kunde_id.toLowerCase()));
  const foreslatt = new Set();
  for (const r of [...rader].sort((a, b) => a.tripletex_id - b.tripletex_id)) {
    const felt = r.felt ?? {};
    if (r.valg === 'avvist') continue;
    if (r.kunde_id) {
      const k = kundeMap.get(r.kunde_id.toLowerCase());
      if (!k) continue;
      const forrige = r.forrige ?? {};
      for (const f of FELT) {
        const t = trim(felt[f]), a = trim(k[f]);
        const p = Object.hasOwn(forrige, f) ? trim(forrige[f]) : null;
        if (t === '') continue;
        const nt = norm(f, t), na = norm(f, a), np = p === null ? null : norm(f, p);
        if (nt === na) { if (np !== nt) handlinger.push({ type: 'kvitter', tripletex_id: r.tripletex_id, felt: f, verdi: t }); continue; }
        if (np !== null && nt === np) continue;
        if (a === '' || (np !== null && na === np)) {
          handlinger.push({ type: 'oppdater', tripletex_id: r.tripletex_id, kunde_id: k.id, felt: f, verdi: t });
        } else {
          handlinger.push({ type: 'forslag', tripletex_id: r.tripletex_id, kunde_id: k.id, felt: f, min: a, tripletex: t });
        }
      }
      if (r.inaktiv) handlinger.push({ type: 'inaktiv', tripletex_id: r.tripletex_id, kunde_id: k.id });
      continue;
    }
    if (r.inaktiv) continue;
    const fast = faste.get(r.tripletex_id);
    if (!fast) throw new Error(`Mangler fast id for ${r.tripletex_id}`);
    if (kundeMap.has(fast)) {
      handlinger.push({ type: 'koble', tripletex_id: r.tripletex_id, kunde_id: fast });
      koblet.add(fast);
      continue;
    }
    const ledige = kunder.filter((k) => !koblet.has(k.id.toLowerCase()) && !foreslatt.has(k.id.toLowerCase()));
    const orgnr = sifre(felt.orgnr);
    const tNavn = normNavn(felt.navn), tPost = trim(felt.postnr);
    const tTlf = norm('telefon', felt.telefon), tEpost = norm('epost', felt.epost);
    let treff = null, grunn = null;
    if (orgnr.length === 9) { treff = ledige.find((k) => orgnrIApp(k).includes(orgnr)); grunn = 'orgnr'; }
    if (!treff && tNavn) {
      treff = ledige.find((k) => normNavn(k.navn) === tNavn && (!tPost || !postnrIApp(k.adresse) || postnrIApp(k.adresse) === tPost));
      grunn = 'navn';
    }
    if (!treff && tTlf.length === 8) { treff = ledige.find((k) => norm('telefon', k.telefon) === tTlf); grunn = 'telefon'; }
    if (!treff && tEpost) { treff = ledige.find((k) => norm('epost', k.epost) === tEpost); grunn = 'epost'; }
    if (treff) {
      foreslatt.add(treff.id.toLowerCase());
      handlinger.push({ type: 'sporSamme', tripletex_id: r.tripletex_id, kunde_id: treff.id, grunn });
    } else {
      const nyeFelt = {};
      for (const f of FELT) if (trim(felt[f])) nyeFelt[f] = trim(felt[f]);
      handlinger.push({ type: 'opprett', tripletex_id: r.tripletex_id, kunde_id: fast, felt: nyeFelt });
    }
  }
  return handlinger;
}

// ---------------------------------------------------------------- koble én kunde (jobb 1136)

/** Navnet på en Tripletex-kunde: aldri tomt. */
export function navnForNy(felt, nr, tripletexId) {
  const n = trim(felt?.navn);
  if (n) return n;
  const t = trim(nr);
  return `Tripletex-kunde ${t || tripletexId}`;
}

/** Hvor godt raden passer kunden: 4 org.nr., 3 navn, 2 telefon, 1 e-post, 0 ingenting. */
export function poeng(r, k) {
  const f = r.felt ?? {};
  const org = sifre(f.orgnr);
  if (org.length === 9 && orgnrIApp(k).includes(org)) return 4;
  const n = normNavn(f.navn);
  if (n && n === normNavn(k.navn)) return 3;
  const t = norm('telefon', f.telefon);
  if (t.length === 8 && t === norm('telefon', k.telefon)) return 2;
  const e = norm('epost', f.epost);
  if (e && e === norm('epost', k.epost)) return 1;
  return 0;
}

/** Tripletex-kunder som kan velges: ikke koblet, ikke avvist, ikke inaktive. Beste treff først, så alfabetisk. `sok` filtrerer. */
export function ledige(rader, k, sok = '') {
  const s = trim(sok).toLowerCase();
  const sifreSok = sifre(sok);
  const l = rader.filter((r) => !r.kunde_id && r.valg !== 'avvist' && !r.inaktiv).filter((r) => {
    if (!s) return true;
    const f = r.felt ?? {};
    if ([f.navn, f.adresse, f.epost, r.nr].some((x) => x != null && String(x).toLowerCase().includes(s))) return true;
    return sifreSok.length >= 3 && [f.orgnr, f.telefon, r.nr].some((x) => sifre(x).includes(sifreSok));
  });
  return l.map((r) => ({ r, p: poeng(r, k) }))
    .sort((a, b) => (b.p - a.p) || String(a.r.felt?.navn ?? '').localeCompare(String(b.r.felt?.navn ?? ''), 'nb'))
    .map((x) => x.r);
}

/** `forrige` ved kobling: Tripletex-verdien for hvert felt kunden allerede har fylt ut (da kommer ingen forslag for det). */
export function forrigeVedKobling(r, k) {
  const f = {};
  for (const felt of FELT) {
    if (!trim(k[felt])) continue;
    const t = trim(r.felt?.[felt]);
    if (t) f[felt] = t;
  }
  return f;
}

/** Feltene som sendes når kunden opprettes i Tripletex. Org.nr. fra navnet/notatet. */
export function nyKundeFelt(k) {
  const f = { navn: trim(k.navn) };
  const adr = String(k.adresse ?? '').split(/\r?\n/).map(trim).filter(Boolean).join(', ');
  if (adr) f.adresse = adr;
  if (trim(k.telefon)) f.telefon = trim(k.telefon);
  if (trim(k.epost)) f.epost = trim(k.epost);
  const o = orgnrIApp(k)[0];
  if (o) f.orgnr = o;
  return f;
}

/** Sterkt treff (org.nr. eller samme navn) blant de ledige: dublettvarselet før «Opprett i Tripletex». */
export const sterktTreff = (rader, k) => ledige(rader, k).find((r) => poeng(r, k) >= 3) ?? null;

/**
 * «Nye i Tripletex»: Tripletex-kundene som ikke finnes hos oss. Hver får { rad, fast, type } der type er
 * 'ny' (ingen lik kunde), 'dublett' (mulig samme som `treff`, med `grunn`) eller 'koble' (kunden med fast id finnes allerede).
 */
export function nyeITripletex({ rader, kunder, faste }) {
  const perId = new Map(rader.map((r) => [r.tripletex_id, r]));
  const kundeMap = new Map(kunder.map((k) => [k.id.toLowerCase(), k]));
  const ut = [];
  for (const h of flett({ rader, kunder, faste })) {
    const rad = perId.get(h.tripletex_id);
    if (h.type === 'opprett') ut.push({ type: 'ny', rad, fast: h.kunde_id });
    else if (h.type === 'sporSamme') ut.push({ type: 'dublett', rad, fast: faste.get(h.tripletex_id), treff: kundeMap.get(h.kunde_id.toLowerCase()), grunn: h.grunn });
    else if (h.type === 'koble') ut.push({ type: 'koble', rad, fast: h.kunde_id, treff: kundeMap.get(h.kunde_id.toLowerCase()) });
  }
  return ut;
}

/** Ved kobling: felt som er tomme hos oss fylles fra Tripletex (oppdater), og like felt kvitteres (forrige). Som appen. */
export function stilleVedKobling(rad, k) {
  return flett({ rader: [rad], kunder: [k], faste: new Map() }).filter((h) => h.type === 'oppdater' || h.type === 'kvitter');
}

export const GRUNN = { orgnr: 'samme org.nr.', navn: 'samme navn', telefon: 'samme telefon', epost: 'samme e-post' };
