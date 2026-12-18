// Utboks (jobb 1312): lagring som feiler fordi nettet er borte, prøves på nytt av seg selv når nettet er tilbake
// (hendelsen «online», ellers hvert 15. sekund; også etter at økta gikk ut og samme bruker logget inn igjen) – så det brukeren har skrevet ikke går tapt bare fordi de ikke trykket Lagre igjen.
// Bare i minnet, som notatkøen (notat.js): aldri kundedata i localStorage/IndexedDB. Mens noe venter, advarer nettleseren før
// fanen lukkes. Ved utlogging/skifte av firma avbrytes alt som venter (sendes aldri inn i feil firma).
import { S } from './data.js';
import { erNettfeil } from './notatlogikk.js';
import { venterPaInnlogging } from './oktlogikk.js';
import { meldPa } from './ulagret.js';

export const VENT_TEKST = 'Ingen nett. Lagres av seg selv når du får nett – ikke lukk siden.';

/** Kastes når ventingen er avbrutt (dialogen lukket, utlogget, annet firma). Ikke en feil å vise. */
export class Avbrutt extends Error {
  constructor() { super('Avbrutt.'); this.avbrutt = true; }
}

const ventende = new Set();
let felles = new AbortController(); // avbrytes ved utlogging/skifte av firma
export const antallVentende = () => ventende.size;
// Advarsel før siden lukkes / lastes på nytt, spørsmål før ny versjon og utlogging: den felles vakten (jobb 1405).
meldPa('utboks', antallVentende, (n) => (n === 1 ? '1 lagring som venter på nett' : `${n} lagringer som venter på nett`));

function vent(ms, signaler) {
  return new Promise((ok) => {
    if (signaler.some((s) => s.aborted)) { ok(); return; } // avbrutt mens kallet gikk: ikke vent
    const ferdig = () => {
      clearTimeout(t);
      globalThis.removeEventListener?.('online', ferdig);
      for (const s of signaler) s.removeEventListener('abort', ferdig);
      ok();
    };
    const t = setTimeout(ferdig, ms);
    globalThis.addEventListener?.('online', ferdig);
    for (const s of signaler) s.addEventListener('abort', ferdig, { once: true });
  });
}

/**
 * Kjører fn() og gir svaret. Feiler den med nettfeil, kalles vedVent() (én gang) og fn() prøves igjen når nettet er tilbake,
 * til den lykkes, feiler med en annen feil (kastes), eller `signal` avbrytes (kaster Avbrutt). fn får forsøk-nummeret (0, 1, …),
 * så den kan lese feltene på nytt og bruke samme id (ingen dobbel kunde/avtale når svaret ble borte).
 */
export async function lagreMedNett(fn, { vedVent, signal = null, ventMs = 15_000 } = {}) {
  const firma = S.firma?.firma_id;
  const minFelles = felles.signal;
  const post = {};
  let serverfeil = 0; // 5xx/408/429: serveren svarer, men feiler. Gi opp etter noen forsøk og vis feilen (ingen evig løkke).
  try {
    for (let forsok = 0; ; forsok++) {
      if (signal?.aborted || minFelles.aborted || S.firma?.firma_id !== firma) throw new Avbrutt();
      try {
        return await fn(forsok);
      } catch (e) {
        // 401: økta er ute og innloggingen vises oppå (app.js, jobb 1338) – det som ventet, sendes når samme bruker logger inn igjen.
        if (!erNettfeil(e) && !venterPaInnlogging(e)) throw e;
        const ekteBrudd = e?.kode === 'nett' || e?.status === 0 || e instanceof TypeError || venterPaInnlogging(e);
        if (!ekteBrudd && ++serverfeil >= 4) throw e;
        if (!ventende.has(post)) { ventende.add(post); vedVent?.(e); }
      }
      await vent(ventMs, [minFelles, ...(signal ? [signal] : [])]);
    }
  } finally { ventende.delete(post); }
}

/** Ved utlogging/skifte av firma: ingenting som venter sendes etterpå. */
export function glemUtboks() { felles.abort(); felles = new AbortController(); }
