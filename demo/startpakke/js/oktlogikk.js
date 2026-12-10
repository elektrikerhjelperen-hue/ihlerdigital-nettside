// Øktens lengde og hva som skjer når den går ut (jobb 1338). Ren logikk uten nettleser, så den kan testes.
// Lengden er firmaets oppsett (`okt_timer` i firma.json → FIRMA.oktTimer), standard 12 timer.
export const STANDARD_OKT_TIMER = 12;
export const VARSEL_MS = 30 * 60 * 1000; // «Du logges ut kl. …» vises fra 30 min før grensen
export const LAAS_MAKS_MS = 15 * 60 * 1000; // innloggingen oppå venter så lenge på samme bruker; så tømmes alt

/** Øktlengde i millisekunder. Ugyldig/manglende timer gir standarden. */
export function oktMs(timer) {
  return (Number.isFinite(timer) && timer > 0 ? timer : STANDARD_OKT_TIMER) * 3_600_000;
}

/** Når økta går ut (ms), eller null uten økt. */
export function utlopsTid(okt, timer) {
  return okt && Number.isFinite(okt.start) ? okt.start + oktMs(timer) : null;
}

/** 'tid' når økta har nådd grensen, ellers null. */
export function utloptGrunn(okt, naa = Date.now(), timer) {
  const t = utlopsTid(okt, timer);
  return t != null && naa >= t ? 'tid' : null;
}

const p2 = (n) => String(n).padStart(2, '0');

/** Varsellinjen: { kl: '19:00', minutter } fra 30 min før grensen til den er nådd, ellers null. */
export function varsel(okt, naa = Date.now(), timer) {
  const t = utlopsTid(okt, timer);
  if (t == null || naa >= t || t - naa > VARSEL_MS) return null;
  const d = new Date(t);
  return { kl: `${p2(d.getHours())}:${p2(d.getMinutes())}`, minutter: Math.max(1, Math.ceil((t - naa) / 60_000)) };
}

/** Er det samme bruker som logget inn igjen? Konto-id hvis begge har den, ellers e-posten (uavhengig av store/små bokstaver). */
export function sammeBruker(for_, na) {
  if (!for_ || !na) return false;
  if (for_.bruker && na.bruker) return for_.bruker === na.bruker;
  const a = String(for_.epost ?? '').trim().toLowerCase();
  const b = String(na.epost ?? '').trim().toLowerCase();
  return !!a && a === b;
}

/** Venter alt på at brukeren logger inn igjen? 401 = innloggingen er borte (økta ute, fornying nektet). */
export const venterPaInnlogging = (e) => e?.status === 401;
