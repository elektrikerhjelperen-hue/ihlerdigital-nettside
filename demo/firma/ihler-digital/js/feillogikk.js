// Feiltekst til brukeren – alltid norsk (jobb 1403, funn M3/B7). Databasens, PostgRESTs og nettleserens egne engelske
// tekster (RLS, «Could not find the function», TypeError …) vises aldri; våre egne meldinger fra serveren er norske og vises.
// Ren logikk (ingen DOM), så den kan testes i node.
import { BASE_GAMMEL } from './baselogikk.js';

/** Tekst som kommer fra Postgres/PostgREST/nettleseren, ikke fra oss. */
const ENGELSK = /violates|row-level|policy|permission denied|could not find|schema cache|function|duplicate key|constraint|syntax error|invalid input|relation |column |null value|cannot read|undefined|is not a|is not defined|unexpected token|json|failed to fetch|networkerror|load failed|network request|serveren svarte \d|^http \d/i;

const stor = (t) => t[0].toUpperCase() + t.slice(1);
const punktum = (t) => t + (/[.!?»]$/.test(t) ? '' : '.');

export function feiltekst(e) {
  const t = String(e?.message ?? '').trim();
  if (e?.kode === 'base_gammel') return BASE_GAMMEL; // basen er eldre enn nettsiden (jobb 1351)
  if (e?.kode === 'nett' || e?.status === 0 || (e instanceof TypeError && /failed to fetch|networkerror|load failed|network request|network connection|internet connection/i.test(t))) {
    return 'Får ikke kontakt med serveren. Sjekk nettet.';
  }
  if (e?.kode === '42501' || e?.status === 403) {
    if (!t || /^(bare admin|ingen tilgang)$/.test(t) || ENGELSK.test(t)) return 'Du har ikke lov til dette.';
    return punktum(stor(t));
  }
  if (e?.kode === 'PT409' && t === 'versjon') return 'En annen har endret dette samtidig. Det du har skrevet, står her – trykk Lagre igjen.';
  if (e?.kode === 'PT409' && t === 'dobbeltbooking') return 'Opptatt da: velg en annen tid eller person.';
  if (e?.kode === 'P0002') return 'Finnes ikke lenger (slettet av en annen?).';
  if (e?.kode === '23505') return 'Finnes allerede.';
  // Appen er eldre (eller nyere) enn databasen: funksjonen finnes ikke med disse feltene.
  if (e?.kode === 'PGRST202' || e?.kode === '42883' || /could not find the function/i.test(t)) return 'Appen er utdatert – se linja øverst.';
  if (e?.kode === '23514') return !t || ENGELSK.test(t) || /new row|check/i.test(t) ? 'Sjekk feltene.' : punktum(stor(t));
  if (e?.status === 429) return 'For mange forsøk. Vent litt og prøv igjen.';
  if (e?.status === 401) return 'Du er logget ut. Logg inn på nytt.';
  if (typeof e?.status === 'number' && e.status >= 500) return 'Serveren svarer ikke nå. Prøv igjen om litt.';
  // Programfeil (TypeError, ReferenceError …) og alt som er engelsk: aldri vist ordrett.
  if (!t || e instanceof TypeError || e instanceof ReferenceError || e instanceof SyntaxError || ENGELSK.test(t)) return 'Noe gikk galt. Prøv igjen.';
  return stor(t);
}
