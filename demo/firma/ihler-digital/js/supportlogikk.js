// Leverandørens supporttilgang (jobb 1845): tekstene til loggen og merket. Ren logikk uten DOM (prøvd i test/support.test.mjs).
// Supporten er et eget medlemskap (medlem.support): ikke en ansatt, ikke i kalenderen, vises for seg i Ansatte.

/** Er medlemmet (fra <rpc>medlemmer) eller medlemskapet (fra <rpc>mitt_oppsett) leverandørens support? */
export const erSupport = (m) => m?.support === true;

/** Hva raden i firmaets tabell er, med ubestemt artikkel. Ukjente tabeller får navnet sitt. */
const TING = {
  kunde: 'en kunde', avtale: 'en avtale', tilbud: 'et tilbud', skjema: 'et skjema', skjemamal: 'en skjemamal', prisvare: 'en vare i prislista',
  avvik: 'et avvik', foto: 'et bilde', kundenotat: 'et kundenotat', rolle: 'en rolle', avtaletype: 'en avtaletype', modul: 'en del (av/på)',
  medlem: 'en ansatt', firma: 'firmaets navn eller utseende', fravaer: 'et fravær', paaminnelse: 'en påminnelse', henvendelse: 'en henvendelse',
  kalenderlenke: 'en kalenderlenke', tilbudmal: 'en tilbudsmal',
};

/** Én linje i loggen: «Åpnet firmaet», «La inn en kunde», «Endret en avtale», «Tok ut alle data» … */
export function hendelseTekst(r) {
  switch (r?.hva) {
    case 'lagt_til': return 'Fikk supporttilgang';
    case 'apnet': return 'Åpnet firmaet';
    case 'fjernet': return 'Supporttilgangen ble fjernet';
    case 'logget_ut': return 'Logget ut en ansatt på alle enheter'; // jobb 1981 (S3)
    case 'ny':
      if (r.tabell === 'eksport_logg') return 'Tok ut alle data (eksport)';
      return `La inn ${TING[r.tabell] ?? `en rad i ${r.tabell}`}`;
    case 'endret': return `Endret ${TING[r.tabell] ?? `en rad i ${r.tabell}`}`;
    default: return 'Ukjent hendelse';
  }
}

const MND = ['jan.', 'feb.', 'mars', 'april', 'mai', 'juni', 'juli', 'aug.', 'sep.', 'okt.', 'nov.', 'des.'];
/** «16. des. 2026 kl. 12.21» (norsk tid). */
export function tidTekst(iso, tz = 'Europe/Oslo') {
  const d = new Date(iso);
  const del = Object.fromEntries(new Intl.DateTimeFormat('nb-NO', { timeZone: tz, year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(d).map((p) => [p.type, p.value]));
  return `${Number(del.day)}. ${MND[Number(del.month) - 1]} ${del.year} kl. ${del.hour}.${del.minute}`;
}

/** Teksten i merket øverst når den innloggede er inne som support. */
export const merkeTekst = (navn, firma) => `Du er inne som ${navn || 'support'} hos ${firma}. Det du åpner og endrer, føres i en logg som firmaets ledere ser.`;
