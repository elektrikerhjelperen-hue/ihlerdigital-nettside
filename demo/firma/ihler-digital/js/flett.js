// Rene hjelpefunksjoner for lagring uten tap (K8) og konflikter. Ingen DOM, ingen nett – testet i test/flett.test.mjs.
//
// Regel: nettsiden sender bare kolonnene som er endret (+ hele `data` når et felt i `data` er endret, med alle ukjente felt
// fra serverens rad). Kolonner nettsiden aldri henter (rom_id, besok_id, postnr …) sendes aldri og blir derfor urørt.

export function klone(x) {
  return x === undefined ? undefined : JSON.parse(JSON.stringify(x));
}

/** Kanonisk JSON (sorterte nøkler), så like objekter sammenlignes likt uansett rekkefølge. */
export function kanonisk(v) {
  if (Array.isArray(v)) return `[${v.map(kanonisk).join(',')}]`;
  if (v && typeof v === 'object') {
    return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${kanonisk(v[k])}`).join(',')}}`;
  }
  return JSON.stringify(v ?? null);
}

export const lik = (a, b) => kanonisk(a) === kanonisk(b);

/** Felt-stier: 'tekst' eller 'data.notat'. */
export function hentSti(rad, sti) {
  const [a, b] = sti.split('.');
  return b === undefined ? rad?.[a] : rad?.[a]?.[b];
}

export function settSti(rad, sti, verdi) {
  const [a, b] = sti.split('.');
  if (b === undefined) { rad[a] = verdi; return; }
  if (!rad[a] || typeof rad[a] !== 'object') rad[a] = {};
  rad[a][b] = verdi;
}

/**
 * Bruker `endringer` ({sti: verdi}) på en kopi av `rad`. Gir { ny, felt } der felt = stiene som faktisk endret seg.
 * Ukjente felt i `data` og alle andre kolonner beholdes.
 */
export function brukEndringer(rad, endringer) {
  const ny = klone(rad);
  const felt = [];
  for (const [sti, verdi] of Object.entries(endringer)) {
    if (!lik(hentSti(rad, sti), verdi)) { settSti(ny, sti, verdi); felt.push(sti); }
  }
  return { ny, felt };
}

/** PATCH-kroppen: bare endrede kolonner; `data` hel (alle nøkler fra raden) når noe i den er endret. */
export function patchKropp(ny, felt, versjon) {
  const kropp = {};
  for (const sti of felt) {
    const [a] = sti.split('.');
    kropp[a] = klone(ny[a]);
  }
  kropp.versjon = versjon;
  return kropp;
}

/**
 * 409: serveren har en nyere versjon (`fersk`). Vi endret `felt` fra `grunnlag` til `ny`.
 * Gir { rad, kollisjon }: `rad` = fersk med våre felt lagt oppå (ingenting annet fra serveren går tapt).
 * kollisjon = serveren har endret minst ett av de samme feltene til noe annet → serverens versjon skal lagres som kopi
 * (nyeste vinner: endringen her ble gjort nå, etter serverens).
 */
export function flettKonflikt(grunnlag, ny, fersk, felt) {
  const rad = klone(fersk);
  let kollisjon = false;
  for (const sti of felt) {
    const der = hentSti(fersk, sti);
    if (!lik(der, hentSti(grunnlag, sti)) && !lik(der, hentSti(ny, sti))) kollisjon = true;
    settSti(rad, sti, klone(hentSti(ny, sti)));
  }
  return { rad, kollisjon };
}

/** «Konfliktkopi 4.12. 14:05» som i appen (d.M. HH:mm). */
export function konfliktMerke(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `Konfliktkopi ${d.getDate()}.${d.getMonth() + 1}. ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** Sekunder siden 1970 (som appene skriver datoer i `data`). */
export const sekunder = (d) => (d == null ? null : d.getTime() / 1000);
export const fraSekunder = (s) => (typeof s === 'number' ? new Date(s * 1000) : null);

/** Midnatt lokal tid (frist = startOfDay i appen). */
export function dagStart(d) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

// ---------------------------------------------------------------- treveis-fletting (jobb 1404, funn M2)
// Når to retter det samme samtidig: grunnlag = det vi åpnet, vår = det vi vil lagre, fersk = serverens nå. Per felt:
//   bare én har endret → den endringen. Begge likt → det. Begge ulikt →
//   lister med id (tilbudslinjer, malpunkter): slås sammen per element; bare elementer begge har endret ulikt, blir spørsmål.
//   tekst (notat): spørsmål «Behold min / <navn> sin / begge». Andre felt (tid, montør …): vår vinner (nyeste), som før.

const tekstLik = (a, b) => String(a ?? '').trim() === String(b ?? '').trim();

/** «Behold begge»: deres først (lagret først), så vår under. Har begge skrevet videre på samme tekst, står den felles delen én gang. */
export function beggeTekster(grunnlag, min, deres) {
  const g = String(grunnlag ?? '').trim(); const m = String(min ?? '').trim(); const d = String(deres ?? '').trim();
  if (!d) return m;
  if (!m) return d;
  if (d.includes(m)) return d;
  if (m.includes(d)) return m;
  if (g && m.startsWith(g) && d.startsWith(g)) return `${d}\n${m.slice(g.length).trim()}`;
  return `${d}\n${m}`;
}

/**
 * To lange tekster i spørsmålet «endret mens du skrev» (jobb 1655): begge kuttes fra samme sted, rett før der de begynner å bli
 * ulike, så forskjellen synes. Høyst `maks` tegn hver; «…» der noe er tatt bort. Gir [a, b].
 */
export function utdragForskjell(a, b, maks = 300) {
  const x = String(a ?? ''); const y = String(b ?? '');
  if (x.length <= maks && y.length <= maks) return [x, y];
  let i = 0;
  while (i < x.length && i < y.length && x[i] === y[i]) i++;
  // Litt av det felles foran (en tredjedel), fra starten av et ord.
  let start = Math.max(0, i - Math.floor(maks / 3));
  if (start > 0) { const ord = x.lastIndexOf(' ', start); start = ord > 0 && i - ord <= maks / 2 ? ord + 1 : start; }
  const kutt = (t) => `${start > 0 ? '…' : ''}${t.slice(start, start + maks - 2)}${t.length > start + maks - 2 ? '…' : ''}`;
  return [kutt(x), kutt(y)];
}

/**
 * Lister med id, flettet per element. nokkel(x) = id, form(x) = det som sammenlignes/sendes (f.eks. { vare_id, antall }).
 * Gir { verdi, konflikter: [{ id, min, deres }] }; i `verdi` står vårt element der det er konflikt (til brukeren har valgt).
 * Ingenting forsvinner uten spørsmål: slettet av én og endret av den andre → det endrede beholdes.
 */
export function flettListe(grunnlag, min, deres, { nokkel = (x) => x.id, form = (x) => x } = {}) {
  const f = (l) => (Array.isArray(l) ? l.map(form) : []);
  const g = f(grunnlag); const v = f(min); const d = f(deres);
  if (lik(v, g)) return { verdi: d, konflikter: [] };
  if (lik(d, g) || lik(v, d)) return { verdi: v, konflikter: [] };
  const kart = (l) => new Map(l.map((x) => [nokkel(x), x]));
  const G = kart(g); const V = kart(v); const D = kart(d);
  const valgt = new Map(); const konflikter = [];
  for (const k of new Set([...D.keys(), ...V.keys(), ...G.keys()])) {
    const gi = G.get(k) ?? null; const vi = V.get(k) ?? null; const di = D.get(k) ?? null;
    let r;
    if (lik(vi, gi)) r = di; // vi rørte den ikke
    else if (lik(di, gi) || lik(vi, di)) r = vi; // bare vi, eller begge likt
    else if (vi === null) r = di; // vi tok den bort, de endret den: behold deres
    else if (di === null) r = vi; // de tok den bort, vi endret den: behold vår
    else { r = vi; konflikter.push({ id: k, min: vi, deres: di }); }
    valgt.set(k, r);
  }
  // Rekkefølge: serverens, med våre nye elementer satt inn etter elementet foran dem hos oss (etter deres nye på samme sted).
  const ut = d.map(nokkel).filter((k) => valgt.get(k) != null);
  let forrige = null;
  for (const x of v) {
    const k = nokkel(x);
    if (valgt.get(k) == null) continue;
    if (!ut.includes(k)) {
      let i = forrige === null ? 0 : ut.indexOf(forrige) + 1;
      while (i < ut.length && !G.has(ut[i]) && !V.has(ut[i])) i++; // deres nye her først
      ut.splice(i, 0, k);
    }
    forrige = k;
  }
  return { verdi: ut.map((k) => valgt.get(k)), konflikter };
}

/**
 * Treveis per felt. var_ = { sti: verdi } (bare feltene vi har endret). tekst = stier som er fritekst; lister = { sti: { nokkel, form } }.
 * Gir { felt, konflikter }: felt = det som skal sendes (med vår verdi der det er spørsmål), konflikter =
 *   [{ sti, slag: 'tekst', min, deres, begge }] og [{ sti, slag: 'element', id, min, deres }].
 */
export function flettFelt(grunnlag, var_, fersk, { tekst = [], lister = {} } = {}) {
  const felt = {}; const konflikter = [];
  for (const [sti, v] of Object.entries(var_)) {
    const g = hentSti(grunnlag, sti); const d = hentSti(fersk, sti);
    if (lister[sti]) {
      const r = flettListe(g, v, d, lister[sti]);
      felt[sti] = r.verdi;
      for (const k of r.konflikter) konflikter.push({ sti, slag: 'element', ...k });
    } else if (tekst.includes(sti) && !tekstLik(v, d) && !tekstLik(d, g) && !tekstLik(v, g)) {
      felt[sti] = v;
      konflikter.push({ sti, slag: 'tekst', min: v, deres: d, begge: beggeTekster(g, v, d) });
    } else felt[sti] = klone(v);
  }
  return { felt, konflikter };
}

/**
 * Brukerens valg på konfliktene: valg[i] = 'min' | 'deres' | 'begge'. Gir nye felt (kopi). For elementer gir «begge» vårt som
 * nytt element (nyId(min) = kopi med ny id) rett etter deres; uten nyId (f.eks. tilbudslinjer: én linje per vare) er «begge» = «min».
 */
export function brukValg(felt, konflikter, valg, { lister = {} } = {}) {
  const ut = klone(felt);
  konflikter.forEach((k, i) => {
    const v = valg[i] ?? 'begge';
    if (k.slag === 'tekst') { ut[k.sti] = v === 'min' ? k.min : v === 'deres' ? k.deres : k.begge; return; }
    const { nokkel = (x) => x.id, nyId = null } = lister[k.sti] ?? {};
    const l = ut[k.sti]; const j = l.findIndex((x) => nokkel(x) === k.id);
    if (j < 0) return;
    if (v === 'deres') l[j] = klone(k.deres);
    else if (v === 'begge' && nyId) l.splice(j, 1, klone(k.deres), nyId(klone(k.min)));
  });
  return ut;
}

/** Ingenting igjen å sende: alle felt er like serverens. */
export const sammeSomServer = (felt, fersk) => Object.entries(felt).every(([sti, v]) => lik(v, hentSti(fersk, sti)));
