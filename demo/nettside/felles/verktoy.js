// Til verktøyet: grunnmur_send_henvendelse, slik den er i dag. Svar: { ok } | { avvist } | { igjen }.
import { hvaTil, alTekst } from './felles.js';
export function tilVerktoy(v, bildelenke) {
  const e = { tjeneste: v.tjenesteNavn, sted: v.sted, kilde: `nettside ${v.side}${v.fra ? ` (${v.fra})` : ''}`, ...v.egne };
  if (bildelenke) e.bilder = bildelenke;
  return { hva: hvaTil(v.tjeneste), navn: v.navn, telefon: v.telefon, tekst: alTekst(v), egne: Object.fromEntries(Object.entries(e).filter(([, x]) => x).map(([k, x]) => [k, [...String(x)].slice(0, 200).join('')])) };
}
export async function sendVerktoy(env, kode, id, felt, ms = 8000) {
  try {
    const r = await (env.HENT ?? fetch)(`${env.VERKTOY_URL}/rest/v1/rpc/grunnmur_send_henvendelse`, {
      method: 'POST', signal: AbortSignal.timeout(ms), headers: { apikey: env.VERKTOY_NOKKEL, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_kode: kode, p_id: id, p_felt: felt }),
    });
    const d = await r.json().catch(() => null);
    if (r.status === 200) return d?.ok === true ? { ok: true } : { avvist: d?.finnes === false ? 'verktøyet kjenner ikke koden, eller delen er slått av' : 'verktøyet svarte ikke ok' };
    if (d?.code === '22023') return { avvist: `verktøyet godtok ikke feltene (${r.status})` };
    return { igjen: `svar ${r.status}` };
  } catch (e) { return { igjen: e?.name === 'TimeoutError' ? 'tidsavbrudd' : 'nettfeil' }; }
}
