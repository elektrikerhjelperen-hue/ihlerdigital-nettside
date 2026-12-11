// Opplasting i deler (TUS, Supabase Storage «resumable»), for store bilder på dårlig nett (G4).
// Brytes forbindelsen, spør vi serveren hvor langt den kom (HEAD) og fortsetter derfra – ingenting sendes dobbelt.
// Ingen DOM: brukes av nettsiden (bilder.js) og testene (test/db/g4.test.mjs).

export const DEL = 6 * 1024 * 1024; // Supabase krever 6 MB-deler (unntatt den siste)
const b64 = (t) => btoa(unescape(encodeURIComponent(t)));

/**
 * o = { url, apikey, token, botte, sti, bytes (Uint8Array), type, fetchFn = fetch, forsok = 5, vedFramdrift(andel), vent(ms) }
 * Gir { finnes: true } når fila alt lå der (samme fingeravtrykk), ellers { lastet: bytes.length }.
 */
export async function lastOppIDeler(o) {
  const f = o.fetchFn ?? fetch;
  const vent = o.vent ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  const hode = { apikey: o.apikey, Authorization: `Bearer ${o.token}`, 'Tus-Resumable': '1.0.0' };
  const total = o.bytes.length;
  let r;
  for (let n = 0; ; n++) {
    try {
      r = await f(`${o.url}/storage/v1/upload/resumable`, {
        method: 'POST',
        headers: { ...hode, 'Upload-Length': String(total), 'x-upsert': 'false',
          'Upload-Metadata': `bucketName ${b64(o.botte)},objectName ${b64(o.sti)},contentType ${b64(o.type)},cacheControl ${b64('3600')}` },
      });
      break;
    } catch (e) {
      if (n + 1 >= (o.forsok ?? 5)) throw nettFeil();
      await vent(500 * 2 ** n);
    }
  }
  if (r.status === 409) return { finnes: true }; // samme fil (samme fingeravtrykk) finnes alt
  if (r.status !== 201) throw await svarFeil(r);
  let sted = r.headers.get('Location');
  if (!sted) throw new Error('Serveren ga ingen adresse for opplastingen.');
  if (sted.startsWith('/')) sted = new URL(sted, o.url).href;

  let offset = 0;
  let brudd = 0; // forsøk på rad uten framgang
  while (offset < total) {
    const del = o.bytes.subarray(offset, Math.min(total, offset + DEL));
    try {
      const p = await f(sted, { method: 'PATCH', headers: { ...hode, 'Upload-Offset': String(offset), 'Content-Type': 'application/offset+octet-stream' }, body: del });
      const ny = Number(p.headers.get('Upload-Offset') ?? NaN);
      if (p.status === 204 && Number.isFinite(ny) && ny > offset && ny <= total) { offset = ny; brudd = 0; o.vedFramdrift?.(offset / total); continue; }
      if (p.status !== 204 && p.status !== 409 && p.status < 500) throw await svarFeil(p); // 409 = feil offset: spør serveren
    } catch (e) {
      if (e?.status && e.status < 500) throw e;
    }
    // Brudd, 5xx, feil offset eller ingen framgang: vent litt (stadig lenger), og gi opp etter noen forsøk.
    if (++brudd > (o.forsok ?? 5)) throw nettFeil();
    await vent(500 * 2 ** Math.min(brudd, 5));
    // Brudd eller feil offset: hvor langt kom serveren?
    for (let n = 0; ; n++) {
      try {
        const h = await f(sted, { method: 'HEAD', headers: hode });
        if (h.status === 404 || h.status === 410) throw Object.assign(new Error('Opplastingen gikk ut på tid. Prøv igjen.'), { status: h.status });
        const ny = Number(h.headers.get('Upload-Offset'));
        if (Number.isFinite(ny)) { offset = ny; break; }
      } catch (e) {
        if (e?.status) throw e;
      }
      if (n + 1 >= (o.forsok ?? 5)) throw nettFeil();
      await vent(500 * 2 ** n);
    }
  }
  return { lastet: total };
}

const nettFeil = () => Object.assign(new Error('Får ikke kontakt med serveren. Bildet ble ikke lastet opp – prøv igjen når du har nett.'), { status: 0 });

async function svarFeil(r) {
  let t = '';
  try { t = await r.text(); } catch { /* */ }
  const e = new Error(r.status === 413 ? 'Bildet er for stort.' : r.status === 403 ? 'Du har ikke lov til å laste opp her.' : `Opplastingen feilet (${r.status}).`);
  e.status = r.status;
  e.detalj = t.slice(0, 200);
  return e;
}
