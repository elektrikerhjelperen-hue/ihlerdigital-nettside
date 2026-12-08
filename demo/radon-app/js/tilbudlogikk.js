// Rene funksjoner for tilbud: kroner, mva, status og tolking av det som er snakket inn.
// Ingen DOM, ingen nett – testet i test/tilbud.test.mjs.

/** Øre → «24 900 kr» (med hardt mellomrom), «450,50 kr» når det er øre. */
export function kr(ore) {
  const neg = ore < 0;
  const n = Math.abs(Math.round(ore));
  const hele = String(Math.floor(n / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  const rest = n % 100;
  return `${neg ? '−' : ''}${hele}${rest ? `,${String(rest).padStart(2, '0')}` : ''} kr`;
}

/** Mva-delen av en pris inkl. 25 % mva (= 1/5 av prisen). */
export const mvaAv = (oreInklMva) => Math.round(oreInklMva / 5);

/** Sum av linjer [{ antall, pris_ore }]. */
export const sumLinjer = (linjer) => linjer.reduce((s, l) => s + l.antall * l.pris_ore, 0);

export const isoIdag = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const plussDager = (iso, n) => {
  const [y, m, d] = iso.split('-').map(Number);
  return isoIdag(new Date(y, m - 1, d + n));
};
/** «2026-12-24» → «24.12.2026» */
export const datoNorsk = (iso) => (iso ? iso.slice(0, 10).split('-').reverse().join('.') : '');

export const STATUS = Object.freeze({
  utkast: 'Utkast', sendt: 'Sendt', apnet: 'Åpnet', akseptert: 'Godtatt', utlopt: 'Utløpt', planlagt: 'I kalenderen',
});

/** Status slik oversikten viser den: utkast, sendt, apnet, akseptert, planlagt (akseptert + avtale), utlopt. */
export function status(t, idag = isoIdag()) {
  if (t.status === 'akseptert') return t.avtale_id ? 'planlagt' : 'akseptert';
  if (t.status === 'utkast') return 'utkast';
  if (t.gyldig_til < idag) return 'utlopt';
  return t.apnet_tid ? 'apnet' : 'sendt';
}

/**
 * Oversiktens tilbudstall (serveren teller «sendt» = alle sendte, «apnet» = åpnet eller godtatt) gjort om til samme
 * inndeling som filtrene i Tilbud: hvert tilbud telles én gang, der det står nå (G6: like tall og ett ord, «Godtatt»).
 */
export function tilbudTall(c = {}) {
  const n = (x) => Math.max(0, Number(x) || 0);
  return { sendt: Math.max(0, n(c.sendt) - n(c.apnet)), apnet: Math.max(0, n(c.apnet) - n(c.akseptert)), akseptert: n(c.akseptert) };
}
/** Statusteksten serveren gir radene i lista bak et tilbudstall. */
export const TILBUD_RADSTATUS = Object.freeze({ sendt: 'Sendt', apnet: 'Åpnet', akseptert: 'Godtatt' });

/** Sendt/åpnet og går ut innen `dager` dager (i dag teller med). */
export const utloperSnart = (t, idag = isoIdag(), dager = 3) => ['sendt', 'apnet'].includes(status(t, idag)) && t.gyldig_til <= plussDager(idag, dager);

// ---------------------------------------------------------------- tolking av tale

const TALLORD = { en: 1, ett: 1, én: 1, ei: 1, to: 2, tre: 3, fire: 4, fem: 5, seks: 6, sju: 7, syv: 7, åtte: 8, ni: 9, ti: 10, elleve: 11, tolv: 12, femten: 15, tjue: 20 };
const GATE = '(?:veien|vegen|vei|veg|gata|gate|gaten|plassen|bakken|stien|svingen|lia|åsen|tunet|haugen|jordet|alle|allé|torget|kroken|løkka|myra|grenda|brekka|lunden|ringen|terrassen|toppen|kollen|dalen|berget|holmen|stranda|nes|vika|skogen|tråkket)';
const STORE = (s) => s.toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase());
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Tolker det som er snakket inn, f.eks. «Kari Nordmann, Fjellveien 12, 1400 Ski, telefon 900 11 222, pakke A og to ekstra punkt».
 * varer = prislisten [{ id, slag, navn, stikkord }]. Gir { kunde: { navn, adresse, postnr, poststed, telefon, epost }, linjer: [{ vare_id, antall }] }
 * (bare det som ble funnet). Én pakke; tillegg så mange som nevnes.
 */
export function tolkTale(tekst, varer = []) {
  let t = ` ${String(tekst ?? '').replace(/\s+/g, ' ').trim()} `
    .replace(/\s*(?:krøllalfa|alfakrøll|krøll-alfa)\s*/gi, '@');
  const kunde = {};
  const fjern = (m) => { t = t.replace(m, ' '.repeat(m.length)); };
  let forste = t.length; // der det første gjenkjente står: navnet står foran
  const merk = (i) => { if (i >= 0 && i < forste) forste = i; };

  const ep = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/.exec(t);
  if (ep) { kunde.epost = ep[0].toLowerCase(); merk(ep.index); fjern(ep[0]); }

  // Telefon: etter «telefon/tlf/mobil/nummer», ellers 8 sifre (med mellomrom) for seg selv.
  const tlfOrd = /\b(?:telefon(?:nummer|nr)?|tlf|mobil(?:nummer)?|nummer)\b[\s.:]*((?:\+47\s*)?(?:\d[\s-]?){8})/i.exec(t)
    ?? /(?<![\d,])((?:\+47\s*)?\d{2,3}(?:[\s-]?\d{2,3}){2,3})(?![\d])/.exec(t);
  if (tlfOrd) {
    const sifre = tlfOrd[1].replace(/\D/g, '').replace(/^47(?=\d{8}$)/, '');
    if (sifre.length === 8) { kunde.telefon = `${sifre.slice(0, 3)} ${sifre.slice(3, 5)} ${sifre.slice(5)}`; merk(tlfOrd.index); fjern(tlfOrd[0]); }
  }

  const adr = new RegExp(`(?<![\\p{L}])([\\p{L}][\\p{L}.-]*${GATE}|[\\p{L}][\\p{L}.-]*\\s${GATE})\\s+(\\d{1,4}\\s?[a-hA-H]?)(?![\\p{L}\\d])`, 'iu').exec(t);
  if (adr) { kunde.adresse = `${STORE(adr[1])} ${adr[2].replace(/\s/g, '').toUpperCase()}`; merk(adr.index); fjern(adr[0]); }

  const post = /(?<!\d)(\d{4})\s*,?\s+(\p{L}[\p{L}-]*(?:\s(?!og\b|med\b|telefon\b|tlf\b)\p{Lu}[\p{L}-]*)?)/u.exec(t);
  if (post) { kunde.postnr = post[1]; kunde.poststed = STORE(post[2]); merk(post.index); fjern(post[0]); }

  // Varer: lengste stikkord først, og det som er funnet tas bort (så «kontrollmåling» ikke også blir «måling»).
  const ord = [];
  for (const v of varer) {
    for (const s of [v.navn, ...String(v.stikkord ?? '').split(',')]) {
      const k = s.trim().toLowerCase().replace(/\s*\(.*\)$/, '');
      if (k.length >= 3) ord.push({ k, v });
    }
  }
  ord.sort((a, b) => b.k.length - a.k.length);
  const linjer = [];
  let pakke = false;
  for (const { k, v } of ord) {
    const re = new RegExp(`(?:(?<![\\p{L}\\d])(\\d{1,3}|${Object.keys(TALLORD).join('|')})\\s+(?:\\p{L}+\\s+)?)?(?<![\\p{L}])${esc(k)}\\p{L}{0,3}(?![\\p{L}])`, 'iu');
    const m = re.exec(t);
    if (!m) continue;
    merk(m.index);
    fjern(m[0]);
    if (linjer.some((l) => l.vare_id === v.id)) continue;
    if (v.slag === 'pakke') { if (pakke) continue; pakke = true; }
    const antall = m[1] ? (Number(m[1]) || TALLORD[m[1].toLowerCase()] || 1) : 1;
    linjer.push({ vare_id: v.id, antall: v.slag === 'pakke' ? 1 : Math.max(1, Math.min(antall, 999)), pakke: v.slag === 'pakke', i: m.index });
  }

  // Navnet: det som står foran det første vi kjente igjen (uten «tilbud til», «kunde» o.l.).
  const navn = t.slice(0, forste)
    .replace(/^\s*(?:(?:nytt\s+)?tilbud\s+(?:til|for)|ny\s+kunde|kunde(?:n)?|navn|til)\b[\s:,]*/i, '')
    .replace(/[\s,.:;-]+$/, '').trim();
  if (navn && /\p{L}/u.test(navn) && navn.split(/\s+/).length <= 5 && !/\d/.test(navn)) kunde.navn = STORE(navn);
  // Ingen navn foran: prøv «… navn Kari Nordmann» / «kunde Kari Nordmann» et annet sted.
  if (!kunde.navn) {
    const n = /\b(?:navn|kunde(?:n)?\s+heter|heter)\s+(\p{L}+(?:\s\p{L}+){0,3}?)(?=\s*(?:,|\.|$|\s{2}))/iu.exec(t);
    if (n) kunde.navn = STORE(n[1].trim());
  }
  // Pakken først, så tilleggene i den rekkefølgen de ble sagt.
  linjer.sort((a, b) => b.pakke - a.pakke || a.i - b.i);
  return { kunde, linjer: linjer.map(({ vare_id, antall }) => ({ vare_id, antall })) };
}
