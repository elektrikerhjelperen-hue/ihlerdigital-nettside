// «Tale med AI» (jobb 1693, tilbygg til modul 8 «Tilbud med tale») – VALG SOM ER AV (firma.json: tale.stt = true, og på serveren
// GRUNNMUR_TALE_STT=pa med nøkkel). Opptak fra mikrofonen → god transkribering på serveren → (valgfritt) rydding av «eh» og selvretting.
// Gjenbrukbar for ethvert tekstfelt (tilbud, henvendelse, notat, avvik): `taleAi()` gir et opptak, `opptakTilTekst()` gir teksten.
// Faller alltid tilbake til nettleserens/Apples tale (SpeechRecognition) når valget er av, mikrofonen ikke kan tas opp, det er uten nett
// eller serveren ikke svarer: da gir funksjonene null og kalleren bruker det den hadde fra før.
// Lyden holdes bare i minnet til den er sendt (aldri localStorage/IndexedDB/cookies/service worker); den sendes ikke noe annet sted.
import { FIRMA } from './firma.js';
import { funksjon } from './api.js';
import { kanSkrive } from './data.js';

export const MAKS_OPPTAK_MS = 75_000;
const lydTyper = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
export const velgLydtype = (stotter = (t) => globalThis.MediaRecorder?.isTypeSupported?.(t)) => lydTyper.find((t) => stotter(t)) ?? '';

/** Er «Tale med AI» på og mulig akkurat nå? (firmavalg, rollen har skrivetilgang til delen via niva(), opptak finnes, nett). `del` = delen teksten hører til. */
export function taleAiPa(del = 'tilbud') {
  if (FIRMA.tale?.stt !== true) return false;
  if (!kanSkrive(del)) return false;
  if (!globalThis.MediaRecorder || !globalThis.navigator?.mediaDevices?.getUserMedia) return false;
  if (globalThis.navigator.onLine === false) return false;
  return !!velgLydtype();
}

const tilBase64 = (blob) => new Promise((ok, feil) => {
  const l = new FileReader();
  l.onload = () => ok(String(l.result).split(',')[1] ?? '');
  l.onerror = () => feil(l.error);
  l.readAsDataURL(blob);
});

/**
 * Starter opptak. Må kalles direkte fra trykket. Gir { stopp(): Promise<Blob|null>, abort() } eller null (mikrofon nektet / feilet).
 * `abort()` kaster lyden; `stopp()` gir den. Stopper selv etter MAKS_OPPTAK_MS (da gir stopp() lyden som er tatt opp).
 */
export async function taleAi() {
  let strom;
  try { strom = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); } catch { return null; }
  const type = velgLydtype();
  let rec; const deler = [];
  try { rec = new MediaRecorder(strom, type ? { mimeType: type } : undefined); } catch { strom.getTracks().forEach((s) => s.stop()); return null; }
  const ferdig = new Promise((ok) => { rec.onstop = () => ok(); });
  rec.ondataavailable = (e) => { if (e.data?.size) deler.push(e.data); };
  const slipp = () => strom.getTracks().forEach((s) => s.stop());
  const tid = setTimeout(() => { try { if (rec.state !== 'inactive') rec.stop(); } catch { /* */ } }, MAKS_OPPTAK_MS);
  let kastet = false;
  rec.start(1000);
  return {
    async stopp() {
      clearTimeout(tid);
      try { if (rec.state !== 'inactive') rec.stop(); } catch { /* */ }
      await ferdig; slipp();
      return kastet || !deler.length ? null : new Blob(deler, { type: rec.mimeType || type });
    },
    abort() { kastet = true; clearTimeout(tid); try { if (rec.state !== 'inactive') rec.stop(); } catch { /* */ } slipp(); deler.length = 0; },
  };
}

/** Lyd → tekst fra serveren. Null når noe feiler (av, uten nett, tregt, tomt). Aldri et unntak. `ord` = firmaets egne ord (varenavn) som hint. */
export async function transkriber(blob, ord = []) {
  if (!blob || blob.size < 100) return null;
  try {
    const r = await funksjon('grunnmur-tale-stt', 'tekst', { lyd: await tilBase64(blob), type: blob.type || 'audio/webm', ord: ord.slice(0, 40) });
    return typeof r?.tekst === 'string' && r.tekst.trim() ? r.tekst.trim() : null;
  } catch { return null; }
}

/** Rå avskrift → ryddet tekst («eh» borte, «nei vent» fulgt). Gir råteksten når rydding ikke er mulig. Aldri et unntak. */
export async function rydd(tekst) {
  if (!tekst || tekst.length > 2000) return tekst;
  try {
    const r = await funksjon('grunnmur-tale-stt', 'rydd', { tekst });
    return r?.ryddet && typeof r.tekst === 'string' && r.tekst.trim() ? r.tekst.trim() : tekst;
  } catch { return tekst; }
}

/** Opptak → ferdig tekst: stopper opptaket, transkriberer og rydder. Null når transkriberingen feilet (kalleren faller tilbake). */
export async function opptakTilTekst(opptak, ord = []) {
  const blob = await opptak.stopp();
  const rå = await transkriber(blob, ord);
  return rå ? { tekst: await rydd(rå), rå } : null;
}
