// Tilbudet som et A4-lignende ark på skjermen (forhåndsvisning i appen og kundens side), og PDF-nedlasting.
// All tekst settes med textContent (via el).
import { el } from './ui.js';
import { kr, mvaAv, datoNorsk, isoIdag, kontaktLinjer } from './tilbudlogikk.js';
import { tilbudPdf } from './pdf.js';
import { pdfUtseende } from './tema.js';
import { tilbudDokument } from './tilbuddok.js';
import { krTekst } from './tilbudmal.js';

/** Data til arket/PDF fra en tilbudsrad (appen) eller kundens svar. */
/** kontakt = firmaets kontaktinfo (appen: data.firmaKontakt(); kundesiden får den med tilbudet som firma_kontakt). */
/** selger = navnet på den som laget tilbudet (appen: visningsnavn; kundesiden får det som selger_navn). */
export function arkData(t, { firmaNavn, lenke, kontakt, selger } = {}) {
  // Sendt tilbud: kunden slik den var da tilbudet ble sendt (kunde_kopi, jobb 1644) – det kunden fikk, endres ikke etterpå.
  const k = t.kunde_kopi ?? {};
  const kf = (n) => k[n] ?? t[`kunde_${n}`];
  return {
    firma_navn: t.firma_navn ?? firmaNavn ?? '', nummer: t.nummer,
    // Norsk dato (ikke UTC-dagen i tidsstempelet)
    dato: isoIdag(new Date(t.sendt_tid ?? t.opprettet ?? Date.now())), gyldig_til: t.gyldig_til,
    kunde_navn: kf('navn'), kunde_adresse: kf('adresse'), kunde_postnr: kf('postnr'), kunde_poststed: kf('poststed'),
    kunde_telefon: kf('telefon'), kunde_epost: kf('epost'),
    linjer: t.linjer ?? [], sum_ore: t.sum_ore ?? 0, notat: t.notat ?? '', vilkar: t.vilkar ?? '', lenke: lenke ?? null,
    status: t.status ?? null, akseptert_tid: t.akseptert_tid ?? null, trukket_tid: t.trukket_tid ?? null, firma_kontakt: t.firma_kontakt ?? kontakt ?? {},
    innhold: t.innhold ?? null, selger_navn: t.selger_navn ?? selger ?? '',
  };
}

/** Tilbudet slik kunden ser det: firmaets mal (innhold) når tilbudet har en, ellers det enkle arket. rediger: se tilbudDokument. */
export function visTilbud(d, { rediger = null } = {}) {
  if (!d.innhold) return tilbudArk(d);
  return tilbudDokument(d, { rediger, etter: [
    d.notat ? el('section', { klasse: 'td-b' }, el('p', { klasse: 'td-brod merknad', tekst: d.notat })) : '',
    d.vilkar ? el('section', { klasse: 'vilkar', 'data-vilkar': '' }, el('h3', { tekst: 'Vilkår' }), el('p', { tekst: d.vilkar })) : '',
    kontaktBoks(d.firma_navn, d.firma_kontakt)] });
}

/** Beløpet i firmaets form: «Kr 33 500,-» i tilbud med mal, ellers «33 500 kr» som før. */
export const belopFor = (d, ore) => (d?.innhold ? krTekst(ore) : kr(ore));

export function tilbudArk(d) {
  const tr = (l) => el('tr', {},
    el('td', {}, el(l.slag === 'pakke' ? 'b' : 'span', { tekst: l.navn }), l.beskrivelse ? el('small', { tekst: l.beskrivelse }) : ''),
    el('td', { klasse: 'tall', tekst: String(l.antall) }),
    el('td', { klasse: 'tall', tekst: kr(l.antall * l.pris_ore) }));
  return el('article', { klasse: 'ark', 'data-ark': '' },
    el('header', {},
      el('h2', { tekst: d.firma_navn }),
      el('div', { klasse: 'nr' }, el('b', { tekst: `Tilbud nr. ${d.nummer ?? '–'}` }),
        el('span', { tekst: `Gyldig til ${datoNorsk(d.gyldig_til)}` }))),
    el('div', { klasse: 'til' },
      el('b', { tekst: d.kunde_navn ?? '' }),
      ...[d.kunde_adresse, [d.kunde_postnr, d.kunde_poststed].filter(Boolean).join(' ')].filter(Boolean).map((s) => el('span', { tekst: s }))),
    el('table', {},
      el('thead', {}, el('tr', {}, el('th', { tekst: 'Beskrivelse' }), el('th', { klasse: 'tall', tekst: 'Antall' }), el('th', { klasse: 'tall', tekst: 'Sum' }))),
      el('tbody', {}, ...d.linjer.map(tr))),
    el('div', { klasse: 'sum' }, el('span', { tekst: 'Sum inkl. mva' }), el('b', { 'data-sum': '', tekst: kr(d.sum_ore) })),
    el('div', { klasse: 'mva' }, el('span', { tekst: 'herav mva 25 %' }), el('span', { tekst: kr(mvaAv(d.sum_ore)) })),
    d.notat ? el('p', { klasse: 'merknad', tekst: d.notat }) : '',
    // Vilkårene firmaet la inn (tilbudets egen kopi). Tomt = ingenting vises.
    d.vilkar ? el('section', { klasse: 'vilkar', 'data-vilkar': '' }, el('h3', { tekst: 'Vilkår' }), el('p', { tekst: d.vilkar })) : '',
    kontaktBoks(d.firma_navn, d.firma_kontakt));
}

/** Firmaets kontaktinfo nederst (jobb 1408). Tom = ingenting. Telefon og e-post er lenker, så kunden kan ringe/skrive direkte. */
export function kontaktBoks(navn, k) {
  if (!kontaktLinjer(k).length) return '';
  const s = (v) => (typeof v === 'string' ? v.trim() : '');
  const rad = (etikett, verdi, href) => el('div', {}, el('span', { klasse: 'muted', tekst: etikett }), href ? el('a', { href, tekst: verdi }) : el('span', { tekst: verdi }));
  return el('footer', { klasse: 'firmakontakt', 'data-kontakt': '' },
    navn ? el('b', { tekst: navn }) : '',
    s(k.telefon) ? rad('Telefon', s(k.telefon), `tel:${s(k.telefon).replace(/[^0-9+]/g, '')}`) : '',
    s(k.epost) ? rad('E-post', s(k.epost), `mailto:${s(k.epost)}`) : '',
    s(k.orgnr) ? rad('Org.nr.', s(k.orgnr)) : '',
    s(k.adresse) ? rad('Adresse', s(k.adresse)) : '');
}

/** PDF-fila for tilbudet: malen (med bildene, lastes her) eller det enkle arket. */
export async function lagPdf(d) {
  if (!d.innhold) return tilbudPdf(d, pdfUtseende());
  const { tilbudMalPdf, lastPdfBilder, bildeBredder } = await import('./tilbudpdf.js');
  const bilder = await lastPdfBilder(bildeBredder(d.innhold));
  return tilbudMalPdf(d, bilder, pdfUtseende());
}

/** «PDF»-knapp: lager fila i nettleseren og åpner/laster den ned. */
export function pdfKnapp(d, { klasse = 'knapp lys', tekst = 'PDF' } = {}) {
  return el('button', {
    type: 'button', klasse, tekst, 'data-pdf': '',
    onclick: async () => {
      const url = URL.createObjectURL(new Blob([await lagPdf(d)], { type: 'application/pdf' }));
      const a = el('a', { href: url, download: `tilbud-${d.nummer ?? 'utkast'}.pdf`, target: '_blank', rel: 'noopener' });
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    },
  });
}
