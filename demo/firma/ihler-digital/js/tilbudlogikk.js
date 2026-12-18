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

/** Høyeste egne pris på en tilbudslinje (øre) – samme grense som serveren (lagre_tilbud). */
export const MAKS_PRIS_ORE = 10_000_000_000;

/**
 * Egen pris skrevet i skjemaet («33 500», «450,50») → { ore } (undefined = tomt felt: prislistens pris) eller { feil } med en
 * melding selgeren forstår (jobb 1655: en for høy pris skal ikke gi en melding om rabatt).
 */
export function lesPris(tekst) {
  const t = String(tekst ?? '').replace(/\s/g, '').replace(/kr$/i, '').replace(',', '.');
  if (t === '') return { ore: undefined };
  const ore = Math.round(Number(t) * 100);
  if (!Number.isFinite(ore)) return { feil: 'skriv prisen i kroner, bare tall' };
  if (ore < 0) return { feil: 'prisen kan ikke være under 0' };
  if (ore > MAKS_PRIS_ORE) return { feil: `prisen er for høy (høyst ${kr(MAKS_PRIS_ORE)})` };
  return { ore };
}

/** Mva-delen av en pris inkl. 25 % mva (= 1/5 av prisen). */
export const mvaAv = (oreInklMva) => Math.round(oreInklMva / 5);

/** Sum av linjer [{ antall, pris_ore }]. */
export const sumLinjer = (linjer) => linjer.reduce((s, l) => s + l.antall * l.pris_ore, 0);

export const isoIdag = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/** Hvor mange dager et nytt tilbud gjelder: firmaets tilbud.gyldig_dager (FIRMA.tilbudDager), ellers 30. */
export const tilbudDager = (firma) => (Number.isInteger(firma?.tilbudDager) && firma.tilbudDager >= 1 && firma.tilbudDager <= 365 ? firma.tilbudDager : 30);
/** Forslag til merknaden på et nytt tilbud: firmaets tilbud.tekst (FIRMA.tilbudTekst), ellers tom. */
export const tilbudTekstForslag = (firma) => (typeof firma?.tilbudTekst === 'string' ? firma.tilbudTekst : '');
export const plussDager = (iso, n) => {
  const [y, m, d] = iso.split('-').map(Number);
  return isoIdag(new Date(y, m - 1, d + n));
};
/** «2026-12-24» → «24.12.2026» */
export const datoNorsk = (iso) => (iso ? iso.slice(0, 10).split('-').reverse().join('.') : '');
/** Firmaets kontaktinfo som korte linjer (tomme felt tas bort): «Telefon 22 33 44 55», «E-post …», «Org.nr. …», adressen. */
export function kontaktLinjer(k) {
  const s = (v) => (typeof v === 'string' ? v.trim() : '');
  return [s(k?.telefon) && `Telefon ${s(k.telefon)}`, s(k?.epost) && `E-post ${s(k.epost)}`,
    s(k?.orgnr) && `Org.nr. ${s(k.orgnr)}`, s(k?.adresse)].filter(Boolean);
}

export const STATUS = Object.freeze({
  utkast: 'Utkast', laget: 'Lenke laget – ikke sendt', sendt: 'Sendt', apnet: 'Åpnet', akseptert: 'Godtatt', utlopt: 'Utløpt', planlagt: 'I kalenderen', trukket: 'Trukket',
});

/**
 * Kunden som finnes fra før med samme navn og telefon (jobb 1775: «Forhåndsvis» lagrer kunden; begynner brukeren på nytt med samme
 * navn og telefon, skal det ikke bli en kunde til). Uten telefon: samme navn og adresse. Navnet sammenlignes uten store/små bokstaver
 * og doble mellomrom, telefonen på de åtte siste sifrene (færre enn åtte sifre: ingen treff). Gir kunden (den nyeste hvis flere), eller null.
 */
export function sammeKunde(k, kunder = []) {
  const lik = (s) => String(s ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
  const tlf = (s) => String(s ?? '').replace(/\D/g, '').slice(-8);
  if (!lik(k?.navn)) return null;
  const nr = tlf(k.telefon);
  if (nr && nr.length < 8) return null; // et halvt nummer kan ikke sammenlignes
  const treff = kunder.filter((c) => !c.slettet_tid && lik(c.navn) === lik(k.navn) && (nr
    ? tlf(c.telefon) === nr
    : !tlf(c.telefon) && !!lik(k.adresse) && lik(c.adresse) === lik(k.adresse)));
  return treff.sort((a, b) => String(b.opprettet ?? '').localeCompare(String(a.opprettet ?? '')))[0] ?? null;
}

/** Utkast til kunden som ligger fra før (nyeste først), uten tilbudet som lages nå (id). */
export const utkastFraFor = (kundeId, tilbud = [], unntatt = null) => tilbud
  .filter((t) => t.kunde_id === kundeId && t.status === 'utkast' && t.id !== unntatt)
  .sort((a, b) => String(b.opprettet ?? '').localeCompare(String(a.opprettet ?? '')));

/**
 * Lenka er laget, men ingen sendeknapp er brukt (jobb 1783): serveren gir lenke_delt_tid = null. Mangler feltet (eldre base),
 * vet vi ikke, og tilbudet står som «Sendt» slik det alltid har gjort.
 */
export const ikkeDelt = (t) => t?.status === 'sendt' && !t.apnet_tid && t.lenke_delt_tid === null;

/** Status slik oversikten viser den: utkast, laget (lenke laget, ikke sendt), sendt, apnet, akseptert, planlagt (akseptert + avtale), utlopt, trukket. */
export function status(t, idag = isoIdag()) {
  if (t.status === 'akseptert') return t.avtale_id ? 'planlagt' : 'akseptert';
  if (t.status === 'utkast' || t.status === 'trukket') return t.status;
  if (t.gyldig_til < idag) return 'utlopt';
  if (t.apnet_tid) return 'apnet';
  return ikkeDelt(t) ? 'laget' : 'sendt';
}
/** Lenka finnes og kunden kan fortsatt godta: send-knappene vises (laget, sendt, åpnet). */
export const kanSendes = (s) => ['laget', 'sendt', 'apnet'].includes(s);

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
export const utloperSnart = (t, idag = isoIdag(), dager = 3) => kanSendes(status(t, idag)) && t.gyldig_til <= plussDager(idag, dager);

// ---------------------------------------------------------------- tolking av tale

const TALLORD = { en: 1, ett: 1, én: 1, ei: 1, to: 2, tre: 3, fire: 4, fem: 5, seks: 6, sju: 7, syv: 7, åtte: 8, ni: 9, ti: 10, elleve: 11, tolv: 12, femten: 15, tjue: 20 };
const GATE = '(?:veien|vegen|vei|veg|gata|gate|gaten|plassen|bakken|stien|svingen|lia|åsen|tunet|gutu|haugen|jordet|alle|allé|torget|kroken|løkka|myra|grenda|brekka|lunden|ringen|terrassen|toppen|kollen|dalen|berget|holmen|stranda|nes|vika|skogen|tråkket)';
const STORE = (s) => s.toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase());
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Tall sagt med ord («trettifem femti», «ni null null», «førtifem seksti») → sifre. Tallord som står rett etter hverandre blir
// ett tall («trettifem femti» → 3550, «tretti fjorten» → 3014, «sytti fem» → 75, «fjorten hundre» → 1400); komma og punktum skiller.
// «en/ei/et/ett» alene står urørt (kan like gjerne være ordet «en»).
const TIERE = { tjue: 20, tyve: 20, tretti: 30, tredve: 30, førti: 40, femti: 50, seksti: 60, sytti: 70, åtti: 80, nitti: 90 };
const ENKLE = { null: 0, en: 1, ett: 1, et: 1, én: 1, ei: 1, to: 2, tre: 3, fire: 4, fem: 5, seks: 6, sju: 7, syv: 7, åtte: 8, ni: 9, ti: 10, elleve: 11, tolv: 12, tretten: 13, fjorten: 14, femten: 15, seksten: 16, sytten: 17, atten: 18, nitten: 19 };
const TALLORD_RE = '(?:(?:tjue|tyve|tretti|tredve|førti|femti|seksti|sytti|åtti|nitti)(?:en|ett|én|to|tre|fire|fem|seks|sju|syv|åtte|ni)?|null|en|ett|et|én|ei|to|tre|fire|fem|seks|sju|syv|åtte|ni|ti|elleve|tolv|tretten|fjorten|femten|seksten|sytten|atten|nitten|hundre(?:\\s+og)?)';
const TALLREKKE = new RegExp(`(?<![\\p{L}\\d])${TALLORD_RE}(?:\\s+${TALLORD_RE})*(?![\\p{L}])`, 'giu');
function ordTilTall(o) {
  if (o in ENKLE) return ENKLE[o];
  for (const [t, v] of Object.entries(TIERE)) if (o.startsWith(t)) return v + (ENKLE[o.slice(t.length)] ?? 0);
  return null;
}
export function tallFraOrd(tekst) {
  return String(tekst)
    .replace(/(?<=\d\s)(?:en|ett|et|én)(?=\s\d)/giu, '1') // «936 en 4725»: talegjenkjenningen skriver sifferet 1 som «en»
    .replace(TALLREKKE, (rekke) => {
    const ord = rekke.toLowerCase().split(/\s+/).filter((o) => o !== 'og');
    if (ord.length === 1 && ['en', 'ei', 'et', 'ett', 'én'].includes(ord[0])) return rekke;
    if (ord.length === 1 && /^\p{Lu}/u.test(rekke)) return rekke; // «Tre Nordmann», «Per Ti Hansen»: et navn, ikke et tall
    // «to tre ekstra sugepunkt» er to eller tre, ikke 23: to enere (uten null) slås ikke sammen
    if (ord.length === 2 && ord.every((o) => ENKLE[o] >= 1 && ENKLE[o] <= 9)) return ord.map((o) => ENKLE[o]).join(' ');
    const tall = []; // { v, tier, hundre }
    for (const o of ord) {
      const f = tall[tall.length - 1];
      if (o === 'hundre') { if (f) { f.v *= 100; f.hundre = true; f.tier = false; } else tall.push({ v: 100, hundre: true }); continue; }
      const v = ordTilTall(o);
      if (f?.tier && v >= 1 && v <= 9) { f.v += v; f.tier = false; continue; } // «sytti fem» → 75
      if (f?.hundre && v < 100) { f.v += v; f.hundre = false; continue; } // «fjorten hundre og femti» → 1450
      tall.push({ v, tier: o in TIERE });
    }
    return tall.map((x) => x.v).join('');
  });
}

// Småord som ikke er en del av et navn (fyllord, omstarter, innledning). Står de først eller sist i navnet, tas de bort.
const IKKE_NAVN = new Set(('eh ehm øh hm hmm ja nei ok okei vent så da og men altså han hun det den er var har vi skal vil bor bur i på '
  + 'oppi nedi borti fra til for tilbud tilbudet nytt ny nye et en mitt kunde kunden kunder navn navnet heter hva igjen henvendelse '
  + 'ringer ringte som med fikk firma firmaet sa').split(' '));
// Firmaets selskapsform sist i navnet (jobb 1775): «Geilo og Fjellhytter AS» er ett navn, «og» inni står.
// De korte formene som også er vanlige ord («sa», «da», «ba») godtas bare med store bokstaver, slik talegjenkjenningen skriver dem.
const SELSKAP = /^(?:[Aa][Ss][Aa]?|ANS|DA|BA|SA|NUF|ENK|[Ss]ameie|[Bb]orettslag|[Bb]rl)$/u;
// Kontaktperson (jobb 1775): «… AS kontaktperson Håkon Haugen …» / «person Eva Sletten». Kunden er firmaet foran; personen legges i notatet.
const KONTAKT = /(?<![\p{L}])(kontaktperson(?:en)?|kontakt|person)(?:\s+(?:er|hos\s+dem))?[\s,:]+/giu;
// Ord som avslutter navnet («Halvor Sletto telefon …»).
const ETTER_NAVN = /^(?:telefon\p{L}*|tlf|mobil\p{L}*|nummer\p{L}*|e-?post\p{L}*|e-?mail\p{L}*|mail\p{L}*|adresse\p{L}*|bor|bur)$/iu;
const TLD = '(?:no|com|net|org|se|dk|nu|io|eu|info|biz)';
const PKT = '(?:\\.|\\bpunktum\\b|\\bprikk\\b|\\bdott?\\b)';
// «telefonnummeret hans er …», «mobilen til henne er …» (jobb 1729)
const EIER = '(?:\\s+(?:hans|hennes|hennar|til\\s+(?:han|henne|ho)))?';
// Selvretting av antall: <tall> <ord> nei [bare] <tall> <samme ord> (jobb 1729). Gruppe 2 = ordene, 3 = det nye antallet.
const SELVRETT = new RegExp(`(?<![\\p{L}\\d])(\\d{1,3}|${Object.keys(TALLORD).join('|')}|et)\\s+(\\p{L}+(?:\\s+\\p{L}+){0,2}?)[\\s,.]+(?:eller\\s+)?(?:nei|feil|unnskyld)(?![\\p{L}])[\\s,.]*(?:(?:vent|bare|det\\s+var|jeg\\s+mener)[\\s,.]+)?(\\d{1,3}|${Object.keys(TALLORD).join('|')}|et)\\s+\\2(?![\\p{L}])`, 'giu');
const HULL = '¦'; // det som er funnet, byttes med dette tegnet (samme lengde): ingen regel kan hoppe over et hull
const fold = (s) => s.toLowerCase().replace(/å/g, 'a');

/** Levenshtein-avstand (antall bokstaver som må byttes, settes inn eller tas bort). */
export function avstand(x, y) {
  const d = Array.from({ length: y.length + 1 }, (_, j) => j);
  for (let i = 1; i <= x.length; i++) {
    let forrige = d[0]; d[0] = i;
    for (let j = 1; j <= y.length; j++) { const tmp = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, forrige + (x[i - 1] === y[j - 1] ? 0 : 1)); forrige = tmp; }
  }
  return d[y.length];
}

/**
 * Tolker det som er snakket inn, f.eks. «Kari Nordmann, Fjellveien 12, 1400 Ski, telefon 900 11 222, pakke A og to ekstra punkt».
 * varer = prislisten [{ id, slag, navn, stikkord }]. Gir { kunde: { navn, adresse, postnr, poststed, telefon, epost }, linjer: [{ vare_id, antall }] }
 * (bare det som ble funnet). Én pakke; tillegg så mange som nevnes. Tall kan være sagt med ord («trettifem femti Gol»), og teksten
 * kan komme uten komma (slik talegjenkjenningen gir den).
 */
export function tolkTale(tekst, varer = []) {
  const { kunde, linjer } = tolkTaleDetalj(tekst, varer);
  return { kunde, linjer };
}

/**
 * Som tolkTale, men med det sjekk-skjermen trenger (jobb 1690): rest = teksten med alt som er brukt byttet ut med «¦» (navnet står igjen),
 * gjettet = id til varer som ble funnet bare ved gjetting (ikke nøyaktig stikkord): de må sjekkes.
 */
export function tolkTaleDetalj(tekst, varer = []) {
  const gjettet = new Set();
  let t = ` ${tallFraOrd(String(tekst ?? '').replace(/[\s¦]+/g, ' ').trim())} `
    .replace(/\s*(?:krøllalfa|alfakrøll|krøll-alfa)\s*/gi, '@')
    .replace(/,?\s*(?<![\p{L}])(?:eh+m?|øh+|hm+)(?![\p{L}])[,.]?/giu, ' ')
    .replace(/(?<![\d\p{L}])(\d{4})(\p{L}{2,})/gu, '$1 $2') // «3575hol»
    .replace(/(?<=\d)\s?m(?![\p{L}\d²³])/gu, ' meter') // «4 m»: talegjenkjenningen skriver «fire meter» slik (jobb 1729)
    .replace(/(?<!\d\s?)(?<![\p{L}])E(?![\p{L}\d.]|-(?:post|mail))[,]?/gu, ' ') // talegjenkjenningen skriver «eh» som «E» (husbokstav etter tall, «E6», «Ola E. Hansen» og «E-post» står)
    .replace(/ {2,}/g, ' ');
  const kunde = {};
  const fjern = (i, lengde) => { t = t.slice(0, i) + HULL.repeat(lengde) + t.slice(i + lengde); };
  // Selvretting av antall (jobb 1729): «to ekstra sugepunkt, nei, bare ett ekstra sugepunkt», «fire meter. Nei, seks meter».
  // Det første tas bort; det som står igjen er rettet og må sjekkes (varer som finnes der, regnes som gjettet).
  const rettet = [];
  for (const x of [...t.matchAll(SELVRETT)]) {
    const kept = x[0].length - x[3].length - 1 - x[2].length;
    fjern(x.index, kept); rettet.push([x.index + kept, x.index + x[0].length]);
  }
  let forste = t.length; // der det første gjenkjente står: navnet står foran
  const merk = (i) => { if (i >= 0 && i < forste) forste = i; };

  // Stikkordene i prislisten (lengste først), brukt både til varer og for å vite at et vareord ikke er et sted.
  const ord = [];
  for (const v of varer) {
    for (const s of [v.navn, ...String(v.stikkord ?? '').split(',')]) {
      const k = s.trim().toLowerCase().replace(/\s*\(.*\)$/, '');
      if (k.length >= 3) ord.push({ k, v });
    }
  }
  ord.sort((a, b) => b.k.length - a.k.length);
  // Korte stikkord (under 5 bokstaver) må stå helt alene, så «Rørvik» ikke regnes som «rør».
  const erVareord = (w) => ord.some(({ k }) => (k.length >= 5 ? fold(w).startsWith(fold(k)) && fold(w).length - k.length <= 3 : fold(w) === fold(k)));
  // Ligner starten på et vareord (jobb 1775): «varme»/«Varrme» er starten på «Varmepumpe» hørt uten resten.
  // Bare vareordet selv eller starten på et lengre vareord: «Malin» (nesten «måling») kan være et navn og står.
  const bareVare = (n) => String(n).split(/[\s-]+/).every((w) => lignerVare(w, ord, { delvis: true })
    || ord.some(({ k }) => k.split(/\s+/).some((kw) => fold(kw) === fold(w))));

  // E-post: «ola punktum hansen krøllalfa gmail punktum com» / «Ola. Hansen@gmail.com». Navnedelen er ordene etter «e-post»
  // (ellers bare ordet foran @), domenet slutter på et kjent toppdomene (et ord som har hengt seg på, blir stående).
  const at = t.indexOf('@');
  if (at > 0) {
    const domRe = (slutt) => new RegExp(`^@\\s*((?:[\\w-]+(?:\\s*${PKT}\\s*|\\s+))*?[\\w-]+\\s*${PKT}\\s*)(${TLD})${slutt}`, 'iu');
    const dom = domRe('(?![\\p{L}\\d])').exec(t.slice(at)) ?? domRe('').exec(t.slice(at));
    const foran = t.slice(0, at);
    const nokkel = /(?:^|[\s,.])(e-?post(?:en)?|e-?mail(?:en)?|mail(?:en)?|epostadresse(?:n)?)(?:\s+(?:er|adresse))?[\s:,]+/giu;
    let start = -1; let nStart = -1; let n;
    while ((n = nokkel.exec(foran))) { start = n.index + n[0].length; nStart = n.index + n[0].indexOf(n[1]); }
    const medNokkel = start >= 0 && at - start <= 40 && !foran.slice(start).includes(HULL);
    const lokal = medNokkel ? foran.slice(start) : (/[\w.+-]+\s*$/u.exec(foran)?.[0] ?? '');
    const ren = (s) => s.replace(new RegExp(`\\s*${PKT}\\s*`, 'giu'), '.').replace(/\s+/g, '').toLowerCase();
    const lokalRen = ren(lokal);
    if (dom && /^[\w.+-]+$/u.test(lokalRen)) {
      kunde.epost = `${lokalRen}@${ren(dom[1] + dom[2])}`;
      const i = medNokkel ? nStart : at - lokal.length;
      merk(i); fjern(i, at + dom[0].length - i);
    }
  }

  // Telefon: etter «telefon/tlf/mobil/nummer», ellers 8 sifre (med mellomrom) for seg selv. Komma, punktum og kolon kan stå
  // mellom sifrene («9:00 11 222», tall i ord blir «900, 11222»). «… nei vent, <nytt nummer>» retter nummeret.
  const SIF = '(?:\\+?47[\\s,.]*)?(?:\\d[\\s,.:-]{0,2}){7}\\d';
  const sifre = (s) => s.replace(/\D/g, '').replace(/^47(?=\d{8}$)/, '');
  const tlf = new RegExp(`(?<![\\p{L}])(?:telefon(?:en|nummer(?:et)?|nr)?|tlf|mobil(?:en|nummer(?:et)?)?|nummer(?:et)?)${EIER}(?:\\s+er)?[\\s.:,]*(?:pluss\\s*)?(${SIF})(?!\\d)`, 'iu').exec(t)
    ?? [...t.matchAll(/(?<![\d,])((?:\+47\s*)?\d{2,3}(?:[\s-]?\d{2,3}){2,3})(?![\d])/g)].find((x) => sifre(x[1]).length === 8);
  if (tlf && sifre(tlf[1]).length === 8) {
    let nr = tlf[1]; let lengde = tlf[0].length;
    const rett = new RegExp(`^[\\s,.]*(?:\\p{L}{1,3}\\s+)?(?:nei|feil|unnskyld)(?![\\p{L}])[\\s,.]*(?:vent(?![\\p{L}])|det\\s+var|jeg\\s+mener)?[\\s,.]*(?:pluss\\s*)?(${SIF})(?!\\d)`, 'iu')
      .exec(t.slice(tlf.index + lengde));
    if (rett && sifre(rett[1]).length === 8) { nr = rett[1]; lengde += rett[0].length; }
    const s = sifre(nr);
    kunde.telefon = `${s.slice(0, 3)} ${s.slice(3, 5)} ${s.slice(5)}`; merk(tlf.index); fjern(tlf.index, lengde);
  } else {
    // «telefon» er sagt, men nummeret har ikke 8 sifre (talegjenkjenningen mistet eller la til et siffer): behold det slik
    // det ble hørt, så skjemaet og bekreftelsen kan si «Sjekk nummeret» (jobb 1337). Ikke rettet, ikke gjettet.
    const halv = new RegExp(`(?<![\\p{L}])(?:telefon(?:en|nummer(?:et)?|nr)?|tlf|mobil(?:en|nummer(?:et)?)?)${EIER}(?:\\s+er)?[\\s.:,]*((?:\\d(?:,?\\s|-)?){5,8}\\d)(?!\\d)`, 'iu').exec(t);
    // Fire sifre rett foran et stedsnavn kan være postnummeret («91234 1400 Ski»): da tas det bort fra nummeret, og blir det
    // for lite igjen, er det ingen telefon (som før) – postnummeret skal aldri spises.
    let grupper = halv ? halv[1].trim().split(/[\s,-]+/) : [];
    const etter = halv ? t.slice(halv.index + halv[0].length) : '';
    let n = grupper.join('').length;
    if (grupper.length > 1 && /^\s+(?!(?:så|og|da|er|det|nei|e-?post\p{L}*)(?!\p{L}))\p{L}/iu.test(etter) && /^\d{4}$/.test(grupper.at(-1))) { grupper = grupper.slice(0, -1); n = grupper.join('').length < 6 ? 0 : grupper.join('').length; }
    if (halv && n >= 6 && n <= 9 && n !== 8) {
      const tekst = grupper.join(' ');
      kunde.telefon = tekst;
      const slutt = halv[0].indexOf(grupper.at(-1), halv[0].length - halv[1].length) + grupper.at(-1).length;
      merk(halv.index); fjern(halv.index, slutt);
    }
  }

  // Adresse: «Fjellvegen 12B», «Gamle Hemsedalsvegen 12», «Sunde veien 21 a» (talegjenkjenningen deler ordet: blir «Sundeveien»).
  // Husnummer og postnummer som har vokst sammen («Hagenveien 42200 Lillestrøm») deles.
  const FORLEDD = '(?:(?:gamle|nedre|øvre|søndre|nordre|store|lille|vestre|østre|indre|ytre)\\s)?';
  const adr = new RegExp(`(?<![\\p{L}])(${FORLEDD}(?:[\\p{L}][\\p{L}.-]*${GATE}|[\\p{L}][\\p{L}.-]*\\s${GATE}))\\s+(\\d{1,3}(?=\\d{4}\\s+\\p{L})|\\d{1,4}(?:\\s?[a-hA-H])?(?![\\p{L}\\d]))`, 'iu').exec(t);
  if (adr) {
    const gate = adr[1].replace(new RegExp(`^(${FORLEDD})?([\\p{L}][\\p{L}.-]*)\\s(?!(?:gate|gata|gaten|alle|allé)(?![\\p{L}]))(${GATE})$`, 'iu'), '$1$2$3');
    kunde.adresse = `${STORE(gate)} ${adr[2].replace(/\s/g, '').toUpperCase()}`; merk(adr.index); fjern(adr.index, adr[0].length);
  }

  // Postnummer og sted: «3550 Gol», «Gol, 3550», «13 83 Asker». Ellers sted rett etter adressen («Storgata 5 i Drammen») eller «bor på Geilo».
  const STOPP = '(?!(?:og|med|telefon\\p{L}*|tlf|mobil\\p{L}*|han|hun|det|som|bor|bur|har|er|e-?post|mail\\p{L}*|tilbud\\p{L}*)(?![\\p{L}]))';
  const sted = (w) => w && !erVareord(w);
  let post = new RegExp(`(?<![\\d\\p{L}])(\\d{4}|\\d{2}\\s\\d{2}),?\\s{1,2}${STOPP}(\\p{L}[\\p{L}-]*(?:\\s(?!og\\b|med\\b|telefon\\b|tlf\\b)\\p{Lu}[\\p{L}-]*)?)`, 'u').exec(t);
  // Andre ord i stedet godtas ikke når det sammen med neste ord er et varenavn: «3540 Nesbyen Varme pumpe» er Nesbyen + «varmepumpe»
  // delt i to (jobb 1729). «1440 Drøbak Sentrum varmepumpe» står.
  const nesteVare = (p) => {
    const w = fold(`${p[2].split(' ')[1]}${/^[\s,]*(\p{L}+)/u.exec(t.slice(p.index + p[0].length))?.[1] ?? ''}`);
    return ord.some(({ k }) => { const kk = fold(k).replace(/\s/g, ''); return kk.length >= 6 && avstand(w, kk) <= (kk.length >= 8 ? 2 : 1); });
  };
  if (post && !sted(post[2].split(' ')[0])) post = null;
  else if (post && post[2].includes(' ') && (!sted(post[2].split(' ')[1]) || nesteVare(post))) post = { ...post, 0: post[0].slice(0, post[0].lastIndexOf(' ')), 2: post[2].split(' ')[0], index: post.index };
  if (!post) {
    const p2 = new RegExp(`(?<![\\p{L}])${STOPP}(\\p{Lu}[\\p{L}-]*),?\\s{1,2}(\\d{4}|\\d{2}\\s\\d{2})(?![\\d])`, 'u').exec(t);
    if (p2 && sted(p2[1])) post = { index: p2.index, 0: p2[0], 1: p2[2], 2: p2[1] };
  }
  if (post) {
    kunde.postnr = post[1].replace(/\s/g, ''); kunde.poststed = STORE(post[2]); merk(post.index); fjern(post.index, post[0].length);
  } else {
    // Postnummer rett etter adressen uten et sted vi kan bruke («Grøthebakken 2 3570 og telefon …»)
    const fra0 = adr ? adr.index + adr[0].length : -1;
    const nr = adr ? /^[\s,]{1,2}(\d{4})(?!\d)/.exec(t.slice(fra0)) : null;
    if (nr) { kunde.postnr = nr[1]; fjern(fra0, nr[0].length); }
    const fra = adr ? adr.index + adr[0].length : -1;
    const etter = adr ? new RegExp(`^[\\s,]{0,2}(?:(?:i|på)\\s+)?${STOPP}(\\p{Lu}[\\p{L}-]+)(?=[\\s,.${HULL}]|$)`, 'u').exec(t.slice(fra)) : null;
    const bor = /(?<![\p{L}])(?:bor|bur)\s+(?:i|på)\s+(\p{Lu}[\p{L}-]+)/u.exec(t);
    if (etter && sted(etter[1])) { kunde.poststed = STORE(etter[1]); fjern(fra + etter.index, etter[0].length); }
    else if (bor && sted(bor[1])) { kunde.poststed = STORE(bor[1]); fjern(bor.index, bor[0].length); }
  }

  // Varer: lengste stikkord først, og det som er funnet tas bort (så «kontrollmåling» ikke også blir «måling»). a og å regnes like.
  // Finnes ikke ordet slik det står, prøves ordene i teksten ett og ett (og to–tre sammen, «varme pumpe» → «varmepumpe»):
  // stikkord på 6–7 bokstaver godtar én feil bokstav («malling» → «måling»), lengre to («varne pumpa» → «varmepumpe»).
  const linjer = [];
  let pakke = false;
  const tallord = Object.keys(TALLORD).join('|');
  for (const { k, v } of ord) {
    const tf = fold(t);
    // Treff som bare passer med a for å eller en feil bokstav, godtas ikke på et ord med stor forbokstav: det er trolig et navn
    // («Malin Hansen» mot stikkordet «måling»). Står ordet nøyaktig som stikkordet («Varmepumpe»), godtas det.
    const godta = (i, eksakt) => eksakt || !/^\p{Lu}/u.test(t[i]);
    const re = new RegExp(`(?:(?<![\\p{L}\\d])(\\d{1,3}|${tallord}|et)\\s(?:\\p{L}+\\s)?)?(?<![\\p{L}])(${esc(fold(k))}\\p{L}{0,3})(?![\\p{L}])`, 'giu');
    let m = null; let gjett = false;
    for (const x of tf.matchAll(re)) {
      const i = x.index + x[0].length - x[2].length;
      const eksakt = t.slice(i, i + x[2].length).toLowerCase() === k;
      if (godta(i, t.slice(i, i + k.length).toLowerCase() === k)) { m = x; gjett = !eksakt; break; }
    }
    if (!m && k.replace(/\s/g, '').length >= 6) { m = naerVare(tf, fold(k).replace(/\s/g, ''), k.split(' ').length, tallord, (i) => godta(i, false)); gjett = !!m; }
    if (!m && k.includes(' ')) { m = avkortet(tf, fold(k), tallord, (i) => godta(i, false)); gjett = !!m; }
    if (!m) continue;
    if (gjett || rettet.some(([a, b]) => m.index + m[0].length > a && m.index < b)) gjettet.add(v.id);
    merk(m.index);
    fjern(m.index, m[0].length);
    const a = m[1]?.toLowerCase();
    const antall = Math.max(1, Math.min(a ? (Number(a) || TALLORD[a] || 1) : 1, 999));
    // Samme tillegg nevnt to ganger, bare den andre med antall («ekstra rør, seks meter»): antallet fra den andre (jobb 1729).
    const før = linjer.find((l) => l.vare_id === v.id);
    if (før) { if (a && !før.sagt && v.slag !== 'pakke') { før.antall = antall; før.sagt = true; } continue; }
    if (v.slag === 'pakke') { if (pakke) continue; pakke = true; }
    linjer.push({ vare_id: v.id, antall: v.slag === 'pakke' ? 1 : antall, pakke: v.slag === 'pakke', i: m.index, sagt: !!a });
  }

  // Kontaktperson (jobb 1775): navnet etter ordet (til neste hull, tall eller komma) er personen, ikke kunden. Det tas bort fra teksten,
  // så kunden blir det som står foran («Geilo Fjellhytter AS»). Etter «kontakt»/«person» må navnet ha stor forbokstav.
  for (const x of t.matchAll(KONTAKT)) {
    const bit = /^[^,.;:¦\d]*/u.exec(t.slice(x.index + x[0].length))[0];
    const p = finnNavn(bit, !/^kontaktperson/i.test(x[1]));
    if (!p || bareVare(p)) continue;
    kunde.kontakt = p;
    const slutt = x.index + x[0].length + bit.length;
    merk(x.index); fjern(x.index, slutt - x.index);
    break;
  }

  // Navnet: helst det som står foran det første vi kjente igjen; ellers første bit (mellom komma/punktum/hull) som ser ut som et navn.
  // «… til Ivar Hagaseth» vinner over ett enkelt ord foran («Men bra og to ekstra suge til Ivar Hagaseth»).
  // Et navn som bare er ord som ligner en vare («Varrme», «varme»), er en vare talegjenkjenningen hørte feil, aldri en kunde (jobb 1775).
  // Står starten på et lengre vareord sist i navnet («Ola Nordmann Varrme»), tas det bort.
  const ok = (n) => {
    if (!n || bareVare(n)) return undefined;
    const o = n.split(' ');
    while (o.length > 1 && !SELSKAP.test(o.at(-1)) && lignerVare(o.at(-1), ord, { delvis: true })) o.pop();
    return o.join(' ');
  };
  const foran = ok(finnNavn(t.slice(0, forste)));
  const tilNavn = /(?<![\p{L}])til\s+(\p{Lu}[\p{L}-]*(?:\s\p{Lu}[\p{L}-]*){1,3})(?![\p{L}])/u.exec(t);
  const navn = (foran && (foran.includes(' ') || !tilNavn) ? foran : undefined) ?? (tilNavn ? ok(finnNavn(tilNavn[1])) : undefined) ?? foran
    ?? t.split(/[,.;:¦]+/).map((b) => ok(finnNavn(b, true))).find(Boolean); // et navn et annet sted: bare med stor forbokstav («og bra jobb» er ikke et navn)
  if (navn) kunde.navn = navn;
  // Pakken først, så tilleggene i den rekkefølgen de ble sagt.
  linjer.sort((a, b) => b.pakke - a.pakke || a.i - b.i);
  return { kunde, linjer: linjer.map(({ vare_id, antall }) => ({ vare_id, antall })), rest: t, gjettet: [...gjettet] };
}

/** Et stikkord som er feilstavet eller delt i flere ord. Gir et treff som RegExp.exec (index, [0] = hele, [1] = antall) eller null. */
function naerVare(tf, k, antOrd, tallord, godta = () => true) {
  const maks = k.length >= 8 ? 2 : 1;
  const ordene = [...tf.matchAll(/\p{L}+/gu)];
  for (let i = 0; i < ordene.length; i++) {
    if (!godta(ordene[i].index)) continue;
    for (let n = 1; n <= antOrd + 1 && i + n <= ordene.length; n++) {
      const siste = ordene[i + n - 1];
      const bit = tf.slice(ordene[i].index, siste.index + siste[0].length);
      if (n > 1 && !/^[\p{L}\s]+$/u.test(bit)) break; // bare mellomrom mellom ordene, ikke hull eller komma
      const w = bit.replace(/\s/g, '');
      if (w.length > k.length + maks + 3) break; // lengre ord gir ikke treff (og flere ord blir bare lengre)
      if (w.length < k.length - maks) continue;
      let best = 99;
      for (let s = 0; s <= 3 && w.length - s >= k.length - maks; s++) best = Math.min(best, avstand(k, w.slice(0, w.length - s)));
      if (best > maks) continue;
      const foran = new RegExp(`(?:(?<![\\p{L}\\d])(\\d{1,3}|${tallord}|et)\\s(?:\\p{L}+\\s)?)$`, 'iu').exec(tf.slice(0, ordene[i].index));
      const start = foran ? foran.index : ordene[i].index;
      return { index: start, 0: tf.slice(start, siste.index + siste[0].length), 1: foran?.[1] };
    }
  }
  return null;
}

/**
 * Et stikkord på flere ord der det siste ordet er sagt avkortet: «ekstra suge» → «ekstra sugepunkt» (jobb 1729). Ordene foran må stå
 * nøyaktig; det siste må være minst 4 bokstaver og starten på stikkordets siste ord. Gir et treff som naerVare, eller null.
 */
function avkortet(tf, k, tallord, godta = () => true) {
  const ordK = k.split(' '); const sist = ordK.pop();
  const re = new RegExp(`(?:(?<![\\p{L}\\d])(\\d{1,3}|${tallord}|et)\\s)?(?<![\\p{L}])${esc(ordK.join(' ')).replace(/ /g, '\\s+')}\\s+(\\p{L}{4,})(?![\\p{L}])`, 'giu');
  for (const x of tf.matchAll(re)) {
    const i = x.index + (x[1] ? x[1].length + 1 : 0);
    if (x[2].length < sist.length && sist.startsWith(x[2]) && godta(i)) return { index: x.index, 0: x[0], 1: x[1] };
  }
  return null;
}

/**
 * Et ord som er et vareord, eller starten på et vareord på minst fem bokstaver med høyst én feil («varme», «Varrme» mot «varmepumpe»,
 * «malin» mot «måling»). delvis: bare starten på et lengre vareord (et etternavn som «Maling» står). Brukes så et feilhørt vareord aldri blir kundenavn eller kontaktperson (jobb 1775). ord = [{ k }] fra prislisten.
 */
export function lignerVare(w, ord, { delvis = false } = {}) {
  const f = fold(String(w ?? '')).replace(/[^\p{L}]/gu, '');
  if (f.length < 3) return false;
  return ord.some(({ k }) => k.split(/\s+/).some((kw) => {
    const kf = fold(kw);
    if (kf.length < 3) return false;
    if (!delvis && (f === kf || (kf.length >= 5 && f.startsWith(kf) && f.length - kf.length <= 3))) return true; // vareordet, med endelse
    if (f.length < 5 || kf.length < 5) return false;
    for (let n = f.length - 1; n <= f.length + 1; n++) if (n >= 5 && n <= (delvis ? kf.length - 3 : kf.length) && avstand(f, kf.slice(0, n)) <= 1) return true;
    return false;
  }));
}

/** Navnet i en bit tekst: stopper ved «telefon», sifre o.l.; småord først og sist tas bort; omstart («Knut nei Knut Rudningen») tar det siste. */
function finnNavn(bit, bareStore = false) {
  let ord = [];
  for (const o of String(bit ?? '').replace(/[,.:;!?–—]/g, ' ').split(/\s+/).filter(Boolean)) {
    if (ETTER_NAVN.test(o) || /[\d@¦]/.test(o)) { if (ord.length) break; continue; }
    ord.push(o);
  }
  const nei = ord.map((o) => o.toLowerCase()).lastIndexOf('nei');
  if (nei >= 0 && nei < ord.length - 1) ord = ord.slice(nei + 1);
  while (ord.length && IKKE_NAVN.has(ord[0].toLowerCase())) ord.shift();
  while (ord.length && IKKE_NAVN.has(ord[ord.length - 1].toLowerCase())) ord.pop();
  // Firma (jobb 1775): navnet slutter på selskapsformen. Ord inni («og») står, og selskapsformen skrives med store bokstaver.
  if (ord.length >= 2 && SELSKAP.test(ord.at(-1))) {
    if (ord.length > 6 || (bareStore && !/^\p{Lu}/u.test(ord[0]))) return undefined;
    return ord.map((o, i) => (i === ord.length - 1 ? (/^(?:sameie|borettslag)$/i.test(o) ? o.toLowerCase() : o.toUpperCase())
      : i > 0 && IKKE_NAVN.has(o.toLowerCase()) ? o.toLowerCase() : STORE(o))).join(' ');
  }
  // Småord inni («hva heter hun igjen Ingebjørg Thorsrud»): det som står etter det siste. Var biten lang (vanlig tekst,
  // ikke et navn), må det som står igjen ha stor forbokstav («… hva vi anbefaler» gir ikke navnet «Anbefaler»).
  const inni = ord.findLastIndex((o) => IKKE_NAVN.has(o.toLowerCase()));
  if (inni >= 0) {
    const lang = ord.length > 6;
    ord = ord.slice(inni + 1);
    if (lang && !ord.every((o) => /^\p{Lu}/u.test(o))) return undefined;
  }
  // «brød Per Strand» («Eh, nytt tilbud» hørt feil): talegjenkjenningen skriver navn med stor forbokstav. Står det minst to ord
  // med stor forbokstav, tas små ord foran bort (jobb 1729). «Anders holtet» (etternavn med liten) står.
  const stor = ord.findIndex((o) => /^\p{Lu}/u.test(o));
  if (stor > 0 && ord.slice(stor).filter((o) => /^\p{Lu}/u.test(o)).length >= 2) ord = ord.slice(stor);
  // «Per, eh, Per Østensjø»: samme fornavn to ganger = omstart
  const igjen = ord.map((o) => o.toLowerCase()).lastIndexOf(ord[0]?.toLowerCase());
  if (igjen > 0) ord = ord.slice(igjen);
  if (!ord.length || ord.length > 5) return undefined;
  if (bareStore && !ord.every((o) => /^\p{Lu}/u.test(o))) return undefined;
  return STORE(ord.join(' '));
}

/** Hvor like to navn er (0–1), uten å bry seg om store/små bokstaver, bindestrek, aa/å, th/t og doble bokstaver. */
export function navnLikhet(a, b) {
  const n = (s) => String(s ?? '').toLowerCase().replace(/aa/g, 'å').replace(/th/g, 't').replace(/ck/g, 'k').replace(/[^\p{L}]/gu, '')
    .replace(/(\p{L})\1+/gu, '$1');
  const x = n(a); const y = n(b);
  if (!x || !y) return 0;
  return 1 - avstand(x, y) / Math.max(x.length, y.length);
}

/** Kunder med nesten samme navn som det som ble sagt (likhet ≥ grense), mest like først. kunder = [{ navn, … }]. */
export function kundeForslag(navn, kunder = [], grense = 0.7) {
  if (!navn) return [];
  return kunder.map((k) => ({ k, l: navnLikhet(navn, k.navn) })).filter((x) => x.l >= grense).sort((a, b) => b.l - a.l).map((x) => x.k);
}

// ---------------------------------------------------------------- linjer i skjemaet (jobb 1312)
// Skjemaet viser én pakke (antall 1) og ett tillegg per vare. Linjer det ikke kan vise slik (to pakker, pakke med antall ≠ 1,
// samme tillegg to ganger, varer som ikke står i prislisten lenger) er «ekstra»: de vises for seg og blir med uendret ved
// lagring til brukeren fjerner dem selv. Ingen linje forsvinner stille.

/**
 * Fordeler tilbudets linjer: { pakkeId, antall: Map(vare_id → antall), ekstra: [linje …], juster: Map(vare_id → { pris_ore?, rabatt?, tilvalg? }) }
 * (ekstra i opprinnelig rekkefølge; juster = egen pris, rabatt og tilvalg på pakken og tilleggene, jobb 1644).
 */
export function fordelLinjer(linjer = [], varer = []) {
  const vare = new Map(varer.map((v) => [v.id, v]));
  let pakkeId = null;
  const antall = new Map();
  const ekstra = [];
  const juster = new Map();
  const husk = (l) => { const f = linjeForm(l); const j = {}; for (const k of ['pris_ore', 'rabatt', 'tilvalg']) if (k in f) j[k] = f[k]; if (Object.keys(j).length) juster.set(l.vare_id, j); };
  for (const l of linjer) {
    const v = vare.get(l.vare_id);
    if (v?.slag === 'pakke' && pakkeId === null && l.antall === 1) { pakkeId = l.vare_id; husk(l); } else if (v?.slag === 'tillegg' && !antall.has(l.vare_id) && l.antall >= 1) { antall.set(l.vare_id, l.antall); husk(l); } else ekstra.push(l);
  }
  return { pakkeId, antall, ekstra, juster };
}

/**
 * En linje slik den sendes til serveren (jobb 1644): vare og antall, og bare når linja har det: egen pris (pris_ore + egen_pris),
 * rabatt (1–100 %) og tilvalg. Serverens linjer (med navn, pris fra prislisten osv.) gir samme form, så de kan sammenlignes.
 */
export function linjeForm(l) {
  const ut = { vare_id: l.vare_id, antall: l.antall };
  if (l.egen_pris && Number.isInteger(l.pris_ore)) { ut.pris_ore = l.pris_ore; ut.egen_pris = true; }
  if (Number.isInteger(l.rabatt) && l.rabatt > 0) ut.rabatt = l.rabatt;
  if (l.tilvalg === true) ut.tilvalg = true;
  return ut;
}

/** Samme linjer (vare, antall, egen pris, rabatt, tilvalg), uansett rekkefølge: da trenger ikke linjene sendes på nytt. */
export function sammeLinjer(a = [], b = []) {
  const nokkel = (ls) => ls.map((l) => { const f = linjeForm(l); return `${f.vare_id}×${f.antall}×${f.pris_ore ?? ''}×${f.rabatt ?? 0}×${f.tilvalg ? 1 : 0}`; }).sort().join('|');
  return nokkel(a) === nokkel(b);
}

/**
 * En linje i spørsmålet «Dette ble endret mens du skrev» (jobb 1658): med egen pris, rabatt og tilvalg, ellers ser to ulike
 * linjer like ut («1 × Pakke» mot «1 × Pakke») og selgeren vet ikke hva hen velger. l = linjeForm, navn = varens navn.
 */
export function linjeBeskrivelse(l, navn = 'vare') {
  if (!l) return '(tatt bort)';
  const f = linjeForm(l);
  return [`${f.antall} × ${navn}`, f.egen_pris ? `egen pris ${kr(f.pris_ore)}` : '', f.rabatt ? `${f.rabatt} % rabatt` : '', f.tilvalg ? 'tilvalg' : '']
    .filter(Boolean).join(', ');
}

/**
 * Fast id for det nye tilbudet når et sendt tilbud endres (jobb 1658): avledet av det gamles id, så et nytt trykk etter at
 * svaret ble borte (dårlig dekning) finner utkastet som alt er laget, i stedet for å lage ett til.
 */
export async function kopiId(gammelId) {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`tilbudkopi:${gammelId}`))).slice(0, 16);
  h[6] = (h[6] & 0x0f) | 0x40; h[8] = (h[8] & 0x3f) | 0x80; // form som en vanlig uuid (v4)
  const x = [...h].map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`;
}

// ---------------------------------------------------------------- når det skjedde (jobb 1658)

const OSLO = 'Europe/Oslo';
const del = (d, valg) => Object.fromEntries(new Intl.DateTimeFormat('nb-NO', { timeZone: OSLO, ...valg }).formatToParts(d).map((p) => [p.type, p.value]));
/** «13.12» (samme år som `na`) eller «13.12.2025». */
export function datoKortOslo(iso, na = new Date()) {
  if (!iso) return '';
  const d = new Date(iso);
  const x = del(d, { day: '2-digit', month: '2-digit', year: 'numeric' });
  const iAar = x.year === del(na, { year: 'numeric' }).year;
  return `${Number(x.day)}.${Number(x.month)}${iAar ? '' : `.${x.year}`}`;
}
/** «kl. 14.05» i norsk tid. */
export function klokkeOslo(iso) {
  if (!iso) return '';
  const x = del(new Date(iso), { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  return `kl. ${x.hour}.${x.minute}`;
}
/**
 * Det som har skjedd med tilbudet, i rekkefølge: [{ hva: 'Lenke laget' | 'Sendt' | 'Åpnet' | 'Godtatt' | 'Trukket', tid }].
 * «Sendt» er når en sendeknapp ble brukt (lenke_delt_tid, jobb 1783); uten den: «Lenke laget» (sendt_tid er når lenka ble laget).
 */
export function hendelser(t) {
  // Har kunden åpnet eller godtatt, kom lenka fram: da er den sendt (også når ingen sendeknapp ble registrert).
  const lenke = t?.lenke_delt_tid === null && t?.sendt_tid && !t.apnet_tid && !t.akseptert_tid ? ['Lenke laget', t.sendt_tid] : ['Sendt', t?.lenke_delt_tid ?? t?.sendt_tid];
  return [lenke, ['Åpnet', t?.apnet_tid], ['Godtatt', t?.akseptert_tid], ['Trukket', t?.trukket_tid]]
    .filter(([, tid]) => tid).map(([hva, tid]) => ({ hva, tid }));
}
/** Hele linja i det åpnede tilbudet: «Sendt 13.12 kl. 14.02 · Åpnet 13.12 kl. 14.10 · Godtatt 13.12 kl. 14.12». */
export const hendelseTekst = (t, na = new Date()) => hendelser(t).map((h) => `${h.hva} ${datoKortOslo(h.tid, na)} ${klokkeOslo(h.tid)}`).join(' · ');
/** Det siste som skjedde, kort til lista og kundekortet: «godtatt 13.12», «sendt 13.12», ellers «laget 13.12». */
export function sisteHendelse(t, na = new Date()) {
  const h = hendelser(t).at(-1);
  return h ? `${h.hva.toLowerCase()} ${datoKortOslo(h.tid, na)}` : (t?.opprettet ? `laget ${datoKortOslo(t.opprettet, na)}` : '');
}

// ---------------------------------------------------------------- «ikke åpnet» (jobb 1337)

/** Sendt for minst `dager` døgn siden, ikke åpnet, ikke utløpt eller trukket: oversikten spør «sendt på nytt?» (bare visning). */
export function ikkeApnet(t, na = new Date(), dager = 2) {
  if (t?.status !== 'sendt' || t.apnet_tid || !t.sendt_tid) return false;
  if (status(t, isoIdag(na)) !== 'sendt') return false;
  const sendt = new Date(t.sendt_tid).getTime();
  return Number.isFinite(sendt) && na.getTime() - sendt >= dager * 864e5;
}

/**
 * Linjer i et utkast der prisen i prislisten er endret siden linjen ble lagt inn (jobb 1404): [{ vare_id, navn, fra, til }] (øre).
 * Varer som er tatt ut av prislisten, er ikke med (de beholder prisen i tilbudet).
 */
export function prisEndringer(linjer, varer) {
  const ut = [];
  for (const l of linjer ?? []) {
    const x = (varer ?? []).find((v) => v.id === l.vare_id);
    if (x && typeof l.pris_ore === 'number' && !l.egen_pris && x.pris_ore !== l.pris_ore) ut.push({ vare_id: l.vare_id, navn: x.navn ?? l.navn, fra: l.pris_ore, til: x.pris_ore });
  }
  return ut;
}
