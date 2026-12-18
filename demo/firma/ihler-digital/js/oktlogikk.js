// Øktens lengde og hva som skjer når den går ut (jobb 1338). Ren logikk uten nettleser, så den kan testes.
// Standard (jobb 1778, Kristian 15.12.2026): innlogget til man logger ut selv – ingen grense. Et firma som vil ha en grense,
// setter `okt_timer` i firma.json (→ FIRMA.oktTimer, 1–72 timer).
export const STANDARD_OKT_TIMER = null;
export const VARSEL_MS = 30 * 60 * 1000; // «Du logges ut kl. …» vises fra 30 min før grensen
export const LAAS_MAKS_MS = 15 * 60 * 1000; // innloggingen oppå venter så lenge på samme bruker; så tømmes alt

/** Øktlengde i millisekunder, eller null = ingen grense (standard; ugyldig/manglende timer). */
export function oktMs(timer) {
  return Number.isFinite(timer) && timer > 0 ? timer * 3_600_000 : null;
}

/** Når økta går ut (ms), eller null uten økt eller uten grense. */
export function utlopsTid(okt, timer) {
  const ms = oktMs(timer);
  return okt && ms != null && Number.isFinite(okt.start) ? okt.start + ms : null;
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
