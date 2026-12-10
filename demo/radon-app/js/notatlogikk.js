// Kundenotater (jobb 1285): ren logikk uten nettleser (testes i test/notat.test.mjs).
// Et notat = tekst + hvem + når, nyeste øverst. Serveren er fasit; notater som ikke er sendt ennå (nettbrudd) vises merket
// «venter» øverst og sendes på nytt med samme id (serveren gir da samme notat, ikke to).

export const MAKS_TEKST = 4000;

/** Teksten slik den lagres: ekstra mellomrom og tomme linjer fjernet, linjeskift beholdt. */
export function rensTekst(t) {
  return String(t ?? '').replace(/\r\n?/g, '\n').replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

/** Feilmelding (norsk) eller '' når notatet kan lagres. */
export function sjekkNotat(t) {
  const r = rensTekst(t);
  if (!r) return 'Skriv eller snakk inn et notat.';
  if (r.length > MAKS_TEKST) return `Notatet er for langt (maks ${MAKS_TEKST} tegn).`;
  return '';
}

/** Nyeste først; lik tid sorteres på id så rekkefølgen er stabil. */
export const sorter = (liste) => [...liste].sort((a, b) => new Date(b.opprettet) - new Date(a.opprettet) || String(a.id).localeCompare(String(b.id)));

/** Serverlista + ventende (ikke sendt). Ventende som alt står på serveren (svaret ble borte) vises ikke to ganger. */
export function medVentende(server, ventende, kunde) {
  const ids = new Set(server.map((n) => n.id));
  const venter = ventende.filter((v) => v.kunde === kunde && !ids.has(v.id))
    .map((v) => ({ id: v.id, kunde_id: v.kunde, tekst: v.tekst, navn: v.navn ?? '', opprettet: v.tid, egen: true, kan_endre: false, venter: true, avvist: v.avvist ?? null, versjon: null,
      avtale_id: v.avtale ?? null, avtale_type: v.avtaleType ?? null }));
  return sorter([...server, ...venter]);
}

/** Feil som betyr «ingen nett» (prøv igjen senere), ikke «serveren sa nei». */
export function erNettfeil(e) {
  if (!e) return false;
  if (e.kode === 'nett' || e.status === 0) return true; // api.js: fetch feilet (ApiFeil 0 «nett»)
  if (typeof e.status === 'number' && e.status > 0) return e.status >= 500 || e.status === 408 || e.status === 429;
  // Bare nettleserens egne nettfeil – en programfeil (TypeError «Cannot read properties …») er ikke nett og prøves ikke igjen (jobb 1403).
  return /failed to fetch|networkerror|load failed|network request failed|network connection was lost|internet connection appears to be offline|offline|internet_disconnected/i.test(String(e.message ?? e));
}

/** Hvem/når-linja over et notat. Skrevet på en jobb (jobb 1406): «Fra Tor Tekniker» + tid + avtaletypen, så kontoret ser hvor det kom fra. */
export function notatHode(n) {
  const navn = n.navn || 'Ukjent';
  return n.avtale_id ? { navn: `Fra ${navn}`, tid: notatTid(n.opprettet), type: n.avtale_type || 'Jobb' } : { navn, tid: notatTid(n.opprettet), type: '' };
}

const MND = ['januar', 'februar', 'mars', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'desember'];
const p2 = (n) => String(n).padStart(2, '0');
/** «9. desember 2026 kl. 14:05» (lokal tid). */
export function notatTid(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getDate()}. ${MND[d.getMonth()]} ${d.getFullYear()} kl. ${p2(d.getHours())}:${p2(d.getMinutes())}`;
}

/** Data til kundekortet som PDF (pdf.kundekortPdf): kunden, firmanavn og notatene (nyeste øverst). */
export function kundekortData(kunde, notater, firmaNavn, naa = new Date()) {
  return {
    firma_navn: firmaNavn ?? '', dato: naa.toISOString(),
    kunde_navn: kunde.navn ?? '', kunde_adresse: kunde.adresse ?? '', kunde_postnr: kunde.postnr ?? '', kunde_poststed: kunde.poststed ?? '',
    kunde_telefon: kunde.telefon ?? '', kunde_epost: kunde.epost ?? '', kunde_notat: kunde.notat ?? '',
    notater: sorter(notater).filter((n) => !n.venter).map((n) => ({ tekst: n.tekst, navn: n.navn || '', tid: notatTid(n.opprettet) })),
  };
}
