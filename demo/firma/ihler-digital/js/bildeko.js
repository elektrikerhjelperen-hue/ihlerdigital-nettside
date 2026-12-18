// Bildekøen (jobb 1335): et bilde som ikke kommer fram, blir ikke borte. Hvert bilde legges i køen før det sendes:
//   - kom det fram: ut av køen (vanlig miniatyr fra serveren),
//   - nettfeil: står «Venter på nett» og prøves igjen ved «online» og hvert 15. sekund – med samme id (ny_foto gir samme rad
//     for samme id/fingeravtrykk på samme sted, så et forsøk der bare svaret ble borte gir aldri to bilder),
//   - serveren sier nei (for stort, ingen tilgang, …): står med grunnen til brukeren trykker «Prøv igjen» eller «Forkast».
// Mens noe står i køen advarer nettleseren før siden lukkes. Ved utlogging/bytte av firma tømmes køen (app.js spør først), og et
// bilde sendes alltid med firmaet det ble tatt i – aldri inn i et annet firma.
// Lageret er bare i minnet (ingen kundedata i nettleserens lager). Det kan byttes (brukLager) uten å endre skjermene.
import { S } from './data.js';
import { erNettfeil } from './notatlogikk.js';
import { meldPa } from './ulagret.js';

/** Lager i minnet. Et annet lager (f.eks. IndexedDB) må ha de samme fire funksjonene. */
export function minneLager() {
  const m = new Map();
  return { alle: () => [...m.values()], legg: (p) => { m.set(p.id, p); }, fjern: (id) => { m.delete(id); }, tom: () => { m.clear(); } };
}
let lager = minneLager();
export function brukLager(l) { lager = l; }

let sender = null; // (post, vedFramdrift) => Promise – settes av bilder.js (leggInnFoto med fast id og firma)
export function settSender(fn) { sender = fn; }

const lyttere = new Set();
/** fn({ type: 'endret' | 'sendt', post }) ved hver endring. Gir en funksjon som stopper lyttingen. */
export function lytt(fn) { lyttere.add(fn); return () => lyttere.delete(fn); }
const varsle = (type, post) => { for (const fn of [...lyttere]) { try { fn({ type, post }); } catch { /* en skjerm som feiler stopper ikke køen */ } } };

let ventMs = 15_000;
export function settVentetid(ms) { ventMs = ms; } // testene
let generasjon = 0; // økes ved glemBildeko: svar på gamle forsøk legges ikke tilbake
let nr = 0;
let tidtaker = null;

const finnes = (id) => lager.alle().some((p) => p.id === id);
/** Alt som ikke er sendt, i rekkefølgen det ble lagt inn. */
const alle = () => lager.alle().sort((a, b) => a.nr - b.nr);
export const antallUsendte = () => lager.alle().length;
export const antallVenter = () => lager.alle().filter((p) => p.status !== 'avvist').length;
export const antallAvvist = () => lager.alle().filter((p) => p.status === 'avvist').length;

// Automatisk utlogging (401: logget ut på alle enheter, fjernet, firmaets grense): bildene blir liggende i minnet og sendes når samme bruker logger inn igjen
// (bare til firmaet de ble tatt i). Logger en annen inn, tømmes køen.
let eier = null;
export function settEier(epost) {
  if (eier && epost && eier !== epost && antallUsendte()) glemBildeko();
  eier = epost ?? eier;
  if (epost) kjor();
}

/** Bildene i køen som hører til en bildeboks (samme nøkler som bildeBoks: skjema/punkt, ellers avtale, ellers kunde). */
export function usendte({ kunde = null, avtale = null, skjema = null, punkt = null } = {}) {
  const firma = S.firma?.firma_id;
  return alle().filter((p) => p.firma === firma && (skjema ? p.skjema === skjema && (p.punkt ?? null) === (punkt ?? null)
    : avtale ? p.avtale === avtale : p.kunde === kunde));
}

/** Teksten under bildene: «2 bilder venter på nett – ikke lukk siden». Tom når ingenting venter. */
export function ventetekst(n) {
  if (!n) return '';
  return `${n === 1 ? '1 bilde venter' : `${n} bilder venter`} på nett – ikke lukk siden, da går de tapt.`;
}

function lagUrl(bytes, type) {
  try { return URL.createObjectURL(new Blob([bytes], { type: type || 'image/jpeg' })); } catch { return ''; }
}
function frigi(p) { if (p.url) { try { URL.revokeObjectURL(p.url); } catch { /* */ } } }

// Ekte nettbrudd prøves til nettet er tilbake. En TypeError teller bare når den er fetch sin («Failed to fetch» o.l.), ellers er
// det en feil i koden/dataene som ikke må gå i evig «Venter på nett». 401 (utlogget) venter til samme bruker logger inn igjen.
const ekteBrudd = (e) => e?.kode === 'nett' || e?.status === 0 || e?.status === 401
  || (e instanceof TypeError && /failed to fetch|networkerror|load failed|network request failed/i.test(e.message ?? ''));
const grunnFor = (e) => e?.visGrunn || (e?.message?.trim() ? e.message : 'Serveren tok ikke imot bildet.'); // visGrunn: norsk tekst fra bilder.js

/** Ett forsøk på å sende post. Gir 'sendt' | 'venter' | 'avvist' | 'forkastet' (køen tømt/forkastet mens det gikk). */
async function prov(post, vedFramdrift) {
  if (post.sender) return post.sender;
  const gen = generasjon;
  post.sender = (async () => {
    if (S.firma?.firma_id !== post.firma) { // utlogget eller annet firma valgt: ikke send nå
      if (post.status === 'sender') { post.status = 'venter'; planlegg(); }
      return post.status;
    }
    post.status = 'sender'; post.grunn = '';
    varsle('endret', post);
    try {
      await sender(post, vedFramdrift);
      if (gen !== generasjon || !finnes(post.id)) return 'forkastet';
      lager.fjern(post.id); frigi(post);
      post.status = 'sendt';
      varsle('sendt', post);
      return 'sendt';
    } catch (e) {
      if (gen !== generasjon || !finnes(post.id)) return 'forkastet'; // forkastet/utlogget mens det gikk
      if (ekteBrudd(e) || (erNettfeil(e) && !(e instanceof TypeError) && ++post.serverfeil < 4)) {
        post.status = 'venter';
        planlegg();
      } else {
        post.status = 'avvist'; post.grunn = grunnFor(e);
      }
      lager.legg(post);
      varsle('endret', post);
      return post.status;
    }
  })();
  try { return await post.sender; } finally { post.sender = null; }
}

/** Prøver alt som venter, ett og ett i rekkefølge. Stopper ved første nettfeil (nettet er fortsatt borte). */
export async function provAlle() {
  for (const p of alle()) {
    if (p.status !== 'venter') continue;
    if ((await prov(p)) === 'venter') break;
  }
}

function planlegg() {
  if (tidtaker) return;
  tidtaker = setTimeout(kjor, ventMs);
}
/** Prøv alt som venter nå (hendelsen «online», tidtakeren). */
export function kjor() {
  if (tidtaker) { clearTimeout(tidtaker); tidtaker = null; }
  if (!lager.alle().some((p) => p.status === 'venter')) return;
  provAlle().finally(() => { if (lager.alle().some((p) => p.status === 'venter')) planlegg(); });
}
globalThis.addEventListener?.('online', kjor);
meldPa('bildekø', () => antallUsendte(), (n) => (n === 1 ? '1 bilde som ikke er sendt' : `${n} bilder som ikke er sendt`)); // felles vakt (jobb 1405)

/**
 * Legger et bilde i køen og prøver å sende det med en gang. Gir { status: 'sendt' | 'venter' | 'avvist', grunn, id }.
 * bytes = det som skal lagres (lesOriginal i bilder.js). Fast id fra start, så alle forsøk gjelder samme rad.
 */
export async function leggTil({ kunde, avtale = null, skjema = null, punkt = null, bytes, type = 'image/jpeg', vedFramdrift }) {
  if (!sender) throw new Error('Bildekøen er ikke klar.');
  const post = { id: crypto.randomUUID(), nr: ++nr, firma: S.firma?.firma_id, kunde, avtale, skjema, punkt, bytes, type,
    status: 'sender', grunn: '', serverfeil: 0, sender: null, url: lagUrl(bytes, type), lagt: new Date().toISOString() };
  lager.legg(post);
  const status = await prov(post, vedFramdrift);
  return { status, grunn: post.grunn, id: post.id };
}

/** «Prøv igjen» på et avvist (eller ventende) bilde. Gir status som leggTil. */
export async function provIgjen(id) {
  const post = lager.alle().find((p) => p.id === id);
  if (!post) return 'forkastet';
  post.serverfeil = 0;
  return prov(post);
}

/** «Forkast»: bildet tas ut av køen og sendes ikke. */
export function forkast(id) {
  const post = lager.alle().find((p) => p.id === id);
  if (!post) return;
  lager.fjern(id); frigi(post);
  post.status = 'forkastet';
  varsle('sendt', post);
}

/** Ved utlogging/bytte av firma: alt i køen glemmes og sendes aldri. */
export function glemBildeko() {
  generasjon++;
  for (const p of lager.alle()) frigi(p);
  lager.tom();
  if (tidtaker) { clearTimeout(tidtaker); tidtaker = null; }
  varsle('endret', null);
}
