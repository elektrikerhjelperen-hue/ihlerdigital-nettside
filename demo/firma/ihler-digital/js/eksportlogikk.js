// Rene funksjoner for eksporten: regneark (CSV for norsk Excel), kolonner per type, filnavn og perioder for oversikten.
// Ingen DOM, ingen nett – testet i test/eksport.test.mjs.
import { TYPER } from './tid.js';
import { FIRMA } from './firma.js';
import { utforerNavn } from './typer.js';

const p2 = (n) => String(n).padStart(2, '0');

/** ISO-tid → «2026-12-07 14:30» (lokal tid, Europe/Oslo i appen). Tomt for null. */
export function tidCsv(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}`;
}

/** Øre → «24900,50» (komma som desimaltegn, uten tusenskille: Excel leser det som tall). */
export const kroner = (ore) => (ore == null ? '' : (Number(ore) / 100).toFixed(2).replace('.', ',').replace(/,00$/, ''));

const jaNei = (b) => (b ? 'ja' : 'nei');

/**
 * Én celle: tekst med semikolon, anførselstegn eller linjeskift settes i anførselstegn ("" for "). Celler som Excel ville
 * tolket som formel (=, @, tab/CR, eller + / - foran noe annet enn et rent tall eller et telefonnummer) får en ' foran.
 */
export function celle(v) {
  let s = v == null ? '' : String(v);
  if (/^[=@\t\r]/.test(s) || (/^[+-]/.test(s) && !/^[+-]?\d+([.,]\d+)?$/.test(s) && !/^\+\d[\d ]*$/.test(s))) s = `'${s}`;
  return /[;"\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

/** Regneark: BOM (så Excel ser UTF-8 og æøå) + overskrift + én linje per rad, semikolon og CRLF. */
export function lagCsv(rader, kolonner) {
  const linjer = [kolonner.map((k) => celle(k.navn)).join(';')];
  for (const r of rader) linjer.push(kolonner.map((k) => celle(k.verdi(r))).join(';'));
  return `﻿${linjer.join('\r\n')}\r\n`;
}

/** Leser et regneark fra lagCsv (for testene og for å telle rader). Gir rader som lister av tekst, uten overskriften. */
export function lesCsv(tekst) {
  const t = tekst.replace(/^﻿/, '');
  const rader = []; let rad = []; let c = ''; let i = 0; let iAnf = false;
  while (i < t.length) {
    const ch = t[i];
    if (iAnf) {
      if (ch === '"' && t[i + 1] === '"') { c += '"'; i += 2; continue; }
      if (ch === '"') { iAnf = false; i++; continue; }
      c += ch; i++; continue;
    }
    if (ch === '"') { iAnf = true; i++; continue; }
    if (ch === ';') { rad.push(c); c = ''; i++; continue; }
    if (ch === '\r' && t[i + 1] === '\n') { rad.push(c); rader.push(rad); rad = []; c = ''; i += 2; continue; }
    c += ch; i++;
  }
  if (c !== '' || rad.length) { rad.push(c); rader.push(rad); }
  return rader.slice(1);
}

const navnPa = (liste, id) => liste.find((x) => x.id === id)?.navn ?? id;
const typeNavn = (t) => TYPER[t]?.navn ?? t ?? ''; // firmaets typer (typer.js), også skjulte

/** Sjekkliste: «Vifta er startet: ja | Rørene …: nei». */
export function punktTekst(s) {
  return (s.punkter ?? []).map((p) => `${p.tekst}: ${jaNei(s.svar?.[p.id] === true)}`).join(' | ');
}
export function feltTekst(s) {
  return (s.felt ?? []).filter((f) => (s.verdier?.[f.id] ?? '') !== '')
    .map((f) => `${f.navn}: ${s.verdier[f.id]}${f.enhet ? ` ${f.enhet}` : ''}`).join(' | ');
}
export const linjeTekst = (linjer) => (linjer ?? []).map((l) => `${l.antall} × ${l.navn ?? ''} (${kroner(l.pris_ore)} kr)`).join(' | ');

/** Filnavnet i zip-en (png beholder .png; alt annet er JPEG). */
export const bildeFil = (b) => `bilder/${b.id}.${b.type === 'image/png' ? 'png' : 'jpg'}`;
export const avvikBildeFil = (v) => `avvik-bilder/${v.id}.jpg`;

const STATUS_TILBUD = { utkast: 'Utkast', sendt: 'Sendt', akseptert: 'Godtatt', trukket: 'Trukket' };
const STATUS_SKJEMA = { utkast: 'Utkast', levert: 'Levert', godkjent: 'Godkjent' };
const SLAG_SKJEMA = { sluttkontroll: 'Sluttkontroll', befaring: 'Befaring' };
const STATUS_UTKAST = { venter: 'Venter', bekreftet: 'Bekreftet', forkastet: 'Forkastet' };
const STATUS_SENDING = { sender: 'Sender', sendt: 'Sendt', feil: 'Feil' };
/** Skjema: «Sendt tilbake» når det er sendt tilbake etter siste levering (status er da utkast igjen). */
export function skjemaStatus(r) {
  if (r.status === 'utkast' && r.tilbake && (!r.levert || new Date(r.tilbake) >= new Date(r.levert))) return 'Sendt tilbake';
  return STATUS_SKJEMA[r.status] ?? r.status ?? '';
}
/** Mal: «Dør lukket (bilde) | …» og «Isolasjon (MΩ) | …». */
const malPunkter = (r) => (r.punkter ?? []).map((p) => `${p.tekst}${p.bilde ? ' (bilde)' : ''}`).join(' | ');
const malFelt = (r) => (r.felt ?? []).map((f) => `${f.navn}${f.enhet ? ` (${f.enhet})` : ''}`).join(' | ');
/** Utkast fra Claude: feltene som «navn: Ola | adresse: …» (verdier som ikke er tekst, som JSON). */
export const dataTekst = (d) => Object.entries(d ?? {}).map(([k, v]) => `${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`).join(' | ');

/** Kolonnene i hvert regneark. verdi(rad) gir det som står i cella. */
export const ARK = {
  kunder: [
    { navn: 'Id', verdi: (r) => r.id }, { navn: 'Navn', verdi: (r) => r.navn }, { navn: 'Adresse', verdi: (r) => r.adresse },
    { navn: 'Postnr', verdi: (r) => r.postnr }, { navn: 'Poststed', verdi: (r) => r.poststed }, { navn: 'Telefon', verdi: (r) => r.telefon },
    { navn: 'E-post', verdi: (r) => r.epost }, { navn: 'Notat', verdi: (r) => r.notat },
    { navn: 'Opprettet', verdi: (r) => tidCsv(r.opprettet) }, { navn: 'Endret', verdi: (r) => tidCsv(r.endret) }, { navn: 'Slettet', verdi: (r) => tidCsv(r.slettet) },
  ],
  avtaler: [
    { navn: 'Id', verdi: (r) => r.id }, { navn: 'Kunde-id', verdi: (r) => r.kunde_id }, { navn: 'Kunde', verdi: (r) => r.kunde },
    { navn: 'Type', verdi: (r) => typeNavn(r.type) }, { navn: 'Start', verdi: (r) => tidCsv(r.start) }, { navn: 'Slutt', verdi: (r) => tidCsv(r.slutt) },
    { get navn() { return utforerNavn(); }, verdi: (r) => r.montor }, { navn: 'Notat', verdi: (r) => r.notat }, { navn: 'Ferdig', verdi: (r) => tidCsv(r.ferdig) },
    { navn: 'Opprettet', verdi: (r) => tidCsv(r.opprettet) }, { navn: 'Endret', verdi: (r) => tidCsv(r.endret) }, { navn: 'Slettet', verdi: (r) => tidCsv(r.slettet) },
  ],
  tilbud: [
    { navn: 'Nummer', verdi: (r) => r.nummer }, { navn: 'Id', verdi: (r) => r.id }, { navn: 'Kunde-id', verdi: (r) => r.kunde_id },
    { navn: 'Kunde', verdi: (r) => r.kunde }, { navn: 'Status', verdi: (r) => STATUS_TILBUD[r.status] ?? r.status },
    { navn: 'Sum kr inkl. mva', verdi: (r) => kroner(r.sum_ore) }, { navn: 'Linjer', verdi: (r) => linjeTekst(r.linjer) },
    { navn: 'Notat', verdi: (r) => r.notat }, { navn: 'Gyldig til', verdi: (r) => r.gyldig_til ?? '' },
    { navn: 'Sendt', verdi: (r) => tidCsv(r.sendt) }, { navn: 'Åpnet', verdi: (r) => tidCsv(r.apnet) }, { navn: 'Godtatt', verdi: (r) => tidCsv(r.akseptert) },
    { navn: 'Laget av', verdi: (r) => r.laget_av }, { navn: 'Avtale-id', verdi: (r) => r.avtale_id },
    { navn: 'Opprettet', verdi: (r) => tidCsv(r.opprettet) }, { navn: 'Slettet', verdi: (r) => tidCsv(r.slettet) },
  ],
  sjekklister: [
    { navn: 'Id', verdi: (r) => r.id }, { navn: 'Slag', verdi: (r) => (r.slag === 'sluttkontroll' ? 'Sluttkontroll' : 'Befaring') },
    { navn: 'Avtale-id', verdi: (r) => r.avtale_id }, { navn: 'Avtale start', verdi: (r) => tidCsv(r.avtale_start) },
    { navn: 'Kunde-id', verdi: (r) => r.kunde_id }, { navn: 'Kunde', verdi: (r) => r.kunde },
    { navn: 'Punkter', verdi: punktTekst }, { navn: 'Felt', verdi: feltTekst }, { navn: 'Merknad', verdi: (r) => r.notat },
    { navn: 'Hoppet over', verdi: (r) => jaNei(r.hoppet_over) }, { navn: 'Begrunnelse', verdi: (r) => r.begrunnelse },
    { navn: 'Ferdig', verdi: (r) => tidCsv(r.ferdig) }, { navn: 'Ferdig av', verdi: (r) => r.ferdig_av },
    { navn: 'Opprettet', verdi: (r) => tidCsv(r.opprettet) }, { navn: 'Slettet', verdi: (r) => tidCsv(r.slettet) },
  ],
  avvik: [
    { navn: 'Id', verdi: (r) => r.id }, { navn: 'Meldt', verdi: (r) => tidCsv(r.meldt) }, { navn: 'Meldt av', verdi: (r) => r.meldt_av },
    { navn: 'Hva skjedde', verdi: (r) => r.tekst }, { navn: 'Kunde-id', verdi: (r) => r.kunde_id }, { navn: 'Kunde', verdi: (r) => r.kunde },
    { navn: 'Avtale-id', verdi: (r) => r.avtale_id }, { navn: 'Status', verdi: (r) => (r.status === 'lukket' ? 'Lukket' : 'Åpen') },
    { navn: 'Tiltak', verdi: (r) => r.tiltak }, { navn: 'Lukket', verdi: (r) => tidCsv(r.lukket) }, { navn: 'Lukket av', verdi: (r) => r.lukket_av },
    { navn: 'Bilde', verdi: (r) => (r.bilde_sti ? avvikBildeFil(r) : '') }, { navn: 'Slettet', verdi: (r) => tidCsv(r.slettet) },
  ],
  skjema: [
    { navn: 'Id', verdi: (r) => r.id }, { navn: 'Navn', verdi: (r) => r.navn || SLAG_SKJEMA[r.slag] || '' },
    { navn: 'Slag', verdi: (r) => SLAG_SKJEMA[r.slag] ?? 'Fritt skjema' }, { navn: 'Mal-id', verdi: (r) => r.mal_id },
    { navn: 'Status', verdi: skjemaStatus },
    { navn: 'Avtale-id', verdi: (r) => r.avtale_id }, { navn: 'Avtale start', verdi: (r) => tidCsv(r.avtale_start) },
    { navn: 'Kunde-id', verdi: (r) => r.kunde_id }, { navn: 'Kunde', verdi: (r) => r.kunde },
    { navn: 'Punkter', verdi: punktTekst }, { navn: 'Felt', verdi: feltTekst }, { navn: 'Merknad', verdi: (r) => r.notat },
    { navn: 'Hoppet over', verdi: (r) => jaNei(r.hoppet_over) }, { navn: 'Begrunnelse', verdi: (r) => r.begrunnelse },
    { navn: 'Ferdig', verdi: (r) => tidCsv(r.ferdig) }, { navn: 'Ferdig av', verdi: (r) => r.ferdig_av },
    { navn: 'Levert', verdi: (r) => tidCsv(r.levert) }, { navn: 'Levert av', verdi: (r) => r.levert_av },
    { navn: 'Godkjent', verdi: (r) => tidCsv(r.godkjent) }, { navn: 'Godkjent av', verdi: (r) => r.godkjent_av },
    { navn: 'Sendt tilbake', verdi: (r) => tidCsv(r.tilbake) }, { navn: 'Sendt tilbake av', verdi: (r) => r.tilbake_av },
    { navn: 'Grunn', verdi: (r) => r.tilbake_grunn },
    { navn: 'Opprettet', verdi: (r) => tidCsv(r.opprettet) }, { navn: 'Endret', verdi: (r) => tidCsv(r.endret) }, { navn: 'Slettet', verdi: (r) => tidCsv(r.slettet) },
  ],
  skjemamaler: [
    { navn: 'Id', verdi: (r) => r.id }, { navn: 'Navn', verdi: (r) => r.navn || SLAG_SKJEMA[r.slag] || '' },
    { navn: 'Slag', verdi: (r) => SLAG_SKJEMA[r.slag] ?? 'Fritt skjema' }, { navn: 'I bruk', verdi: (r) => jaNei(r.aktiv && !r.skjult) },
    { navn: 'Spørsmål', verdi: malPunkter }, { navn: 'Felt', verdi: malFelt },
    { navn: 'Opprettet', verdi: (r) => tidCsv(r.opprettet) }, { navn: 'Endret', verdi: (r) => tidCsv(r.endret) }, { navn: 'Skjult', verdi: (r) => tidCsv(r.skjult) },
  ],
  bilder: [
    { navn: 'Fil', verdi: (r) => (r.med_fil ? bildeFil(r) : '') }, { navn: 'Id', verdi: (r) => r.id },
    { navn: 'Kunde-id', verdi: (r) => r.kunde_id }, { navn: 'Kunde', verdi: (r) => r.kunde }, { navn: 'Avtale-id', verdi: (r) => r.avtale_id },
    { navn: 'Skjema-id', verdi: (r) => r.skjema_id }, { navn: 'Spørsmål-id', verdi: (r) => r.punkt_id },
    { navn: 'Tekst', verdi: (r) => r.tekst }, { navn: 'Tatt av', verdi: (r) => r.tatt_av }, { navn: 'Tatt', verdi: (r) => tidCsv(r.tatt) },
    { navn: 'Bredde', verdi: (r) => r.bredde }, { navn: 'Høyde', verdi: (r) => r.hoyde }, { navn: 'Bytes', verdi: (r) => r.bytes },
    { navn: 'Type', verdi: (r) => r.type }, { navn: 'SHA-256', verdi: (r) => r.sha256 },
    { navn: 'Skjult', verdi: (r) => tidCsv(r.skjult) },
  ],
  kundenotater: [
    { navn: 'Id', verdi: (r) => r.id }, { navn: 'Kunde-id', verdi: (r) => r.kunde_id }, { navn: 'Kunde', verdi: (r) => r.kunde },
    { navn: 'Notat', verdi: (r) => r.tekst }, { navn: 'Skrevet av', verdi: (r) => r.skrevet_av },
    { navn: 'Skrevet', verdi: (r) => tidCsv(r.opprettet) }, { navn: 'Endret', verdi: (r) => tidCsv(r.endret) }, { navn: 'Slettet', verdi: (r) => tidCsv(r.slettet) },
    { navn: 'Avtale-id', verdi: (r) => r.avtale_id }, // notat skrevet på jobben (jobb 1406)
  ],
  ansatte: [
    { navn: 'Navn', verdi: (r) => r.navn }, { navn: 'E-post', verdi: (r) => r.epost }, { navn: 'Rolle', verdi: (r) => r.rolle_navn ?? r.rolle },
    { navn: 'Status', verdi: (r) => r.status }, { navn: 'Opprettet', verdi: (r) => tidCsv(r.opprettet) },
  ],
  prisliste: [
    { navn: 'Slag', verdi: (r) => (r.slag === 'pakke' ? 'Pakke' : 'Tillegg') }, { navn: 'Navn', verdi: (r) => r.navn },
    { navn: 'Beskrivelse', verdi: (r) => r.beskrivelse }, { navn: 'Pris kr inkl. mva', verdi: (r) => kroner(r.pris_ore) },
    { navn: 'Avtaletype', verdi: (r) => typeNavn(r.avtale_type) }, { navn: 'Slettet', verdi: (r) => tidCsv(r.slettet) },
  ],
  eksport_logg: [
    { navn: 'Eksportert', verdi: (r) => tidCsv(r.tid) }, { navn: 'Av', verdi: (r) => r.navn },
  ],
  // Bare med i zip-en når firmaet har slike data (Claude og Tripletex er av som standard).
  claude_tilkoblinger: [
    { navn: 'Id', verdi: (r) => r.id }, { navn: 'Hvem', verdi: (r) => r.navn }, { navn: 'Klient', verdi: (r) => r.klient_navn },
    { navn: 'Koblet til', verdi: (r) => tidCsv(r.opprettet) }, { navn: 'Sist brukt', verdi: (r) => tidCsv(r.sist_brukt) },
    { navn: 'Koblet fra', verdi: (r) => tidCsv(r.tilbakekalt) }, { navn: 'Koblet fra av', verdi: (r) => r.tilbakekalt_av },
  ],
  claude_utkast: [
    { navn: 'Id', verdi: (r) => r.id }, { navn: 'Slag', verdi: (r) => r.slag }, { navn: 'Innhold', verdi: (r) => dataTekst(r.data) },
    { navn: 'Begrunnelse', verdi: (r) => r.begrunnelse }, { navn: 'Status', verdi: (r) => STATUS_UTKAST[r.status] ?? r.status },
    { navn: 'Laget for', verdi: (r) => r.laget_av }, { navn: 'Laget', verdi: (r) => tidCsv(r.opprettet) },
    { navn: 'Behandlet', verdi: (r) => tidCsv(r.behandlet) }, { navn: 'Behandlet av', verdi: (r) => r.behandlet_av },
  ],
  regnskap_sendinger: [
    { navn: 'Id', verdi: (r) => r.id }, { navn: 'Avtale-id', verdi: (r) => r.avtale_id }, { navn: 'Kunde', verdi: (r) => r.kunde },
    { navn: 'Status', verdi: (r) => STATUS_SENDING[r.status] ?? r.status }, { navn: 'Id i Tripletex', verdi: (r) => r.tripletex_id },
    { navn: 'Feil', verdi: (r) => r.feil }, { navn: 'Forsøk', verdi: (r) => r.forsok }, { navn: 'Sendt av', verdi: (r) => r.laget_av },
    { navn: 'Første forsøk', verdi: (r) => tidCsv(r.laget) }, { navn: 'Sendt', verdi: (r) => tidCsv(r.sendt) },
  ],
  regnskap_kunder: [
    { navn: 'Kunde-id', verdi: (r) => r.kunde_id }, { navn: 'Kunde', verdi: (r) => r.kunde },
    { navn: 'Id i Tripletex', verdi: (r) => r.tripletex_id }, { navn: 'Koblet', verdi: (r) => tidCsv(r.laget) },
  ],
};
/** Regneark som bare tas med når det finnes rader. */
export const VALGFRIE_ARK = ['claude_tilkoblinger', 'claude_utkast', 'regnskap_sendinger', 'regnskap_kunder'];

/** Bildene som skal med som filer: { navn i zip, sti i bøtta, bytes }. */
export function bildeliste(data) {
  return [
    ...(data.bilder ?? []).filter((b) => b.med_fil).map((b) => ({ navn: bildeFil(b), sti: b.sti, bytes: b.bytes })),
    ...(data.avvik ?? []).filter((v) => v.bilde_sti).map((v) => ({ navn: avvikBildeFil(v), sti: v.bilde_sti, bytes: v.bilde_bytes ?? 0 })),
  ];
}

export const GRENSE_STOR = 200 * 1024 * 1024; // spør før nedlasting
export const GRENSE_MAKS = 1500 * 1024 * 1024; // over dette: for mye for minnet i en mobilnettleser

/** Tekstfilene i zip-en: ett regneark per type + data.json + LES-MEG.txt. */
export function tekstfiler(data) {
  const ark = Object.entries(ARK).filter(([navn]) => !VALGFRIE_ARK.includes(navn) || (data[navn] ?? []).length);
  const filer = ark.map(([navn, kol]) => ({ navn: `${navn}.csv`, tekst: lagCsv(data[navn] ?? [], kol) }));
  filer.push({ navn: 'data.json', tekst: `${JSON.stringify(data, null, 1)}\n` });
  const ant = ark.map(([n]) => `${n}: ${(data[n] ?? []).length}`).join('\r\n');
  filer.push({
    navn: 'LES-MEG.txt',
    tekst: `Eksport fra ${FIRMA.navn}\r\nFirma: ${data.firma?.navn ?? ''}\r\nLaget: ${tidCsv(data.eksportert)}\r\n\r\n`
      + 'Regnearkene (.csv) åpnes i Excel (semikolon, UTF-8). data.json har alt samlet, også oppsettet (roller, avtaletyper, deler).\r\n'
      + 'Bildene ligger i bilder/ (også bilder i skjema: se Skjema-id i bilder.csv) og avvik-bilder/.\r\n'
      + 'skjema.csv har alle skjema (sluttkontroll, befaring og egne skjema); sjekklister.csv er bare sluttkontroll og befaring.\r\n'
      + 'Rader med «Slettet» er slettet i appen, men tatt med her. Bilder som aldri ble ferdig lastet opp, finnes ikke og er ikke med.\r\n\r\n'
      + `Antall rader:\r\n${ant}\r\n`,
  });
  return filer;
}

/** «<FIRMA.filnavn>-eksport-firmanavn-2026-12-07.zip» (bare a–z, 0–9 og bindestrek). */
export function zipNavn(firma, d = new Date()) {
  const slug = String(firma ?? '').toLowerCase().replaceAll('æ', 'ae').replaceAll('ø', 'o').replaceAll('å', 'a')
    .normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'firma';
  return `${FIRMA.filnavn}-eksport-${slug}-${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}.zip`;
}

/** Loggen: «Eksportert av Anne Leder 9. desember 2026 kl. 10:59». mnd = månedsnavnene (tid.js). */
export function eksportLoggTekst(r, mnd) {
  const d = new Date(r.tid);
  return `Eksportert av ${r.navn || 'ukjent'} ${d.getDate()}. ${mnd[d.getMonth()]} ${d.getFullYear()} kl. ${p2(d.getHours())}:${p2(d.getMinutes())}`;
}

export const mb = (bytes) => `${(bytes / 1024 / 1024).toFixed(bytes < 10 * 1024 * 1024 ? 1 : 0).replace('.', ',')} MB`;

// ---------------------------------------------------------------- perioder for oversikten

/** Periode (lokal tid): { fra, til (ikke med), tittel }. slag = 'uke' | 'maned'; forskyvning = antall perioder fram/tilbake. */
export function periode(slag, naa = new Date(), forskyvning = 0) {
  if (slag === 'maned') {
    const fra = new Date(naa.getFullYear(), naa.getMonth() + forskyvning, 1);
    const til = new Date(fra.getFullYear(), fra.getMonth() + 1, 1);
    const MND = ['januar', 'februar', 'mars', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'desember'];
    return { fra, til, tittel: `${MND[fra.getMonth()][0].toUpperCase()}${MND[fra.getMonth()].slice(1)} ${fra.getFullYear()}` };
  }
  const dag = (naa.getDay() + 6) % 7; // mandag = 0
  const fra = new Date(naa.getFullYear(), naa.getMonth(), naa.getDate() - dag + 7 * forskyvning);
  const til = new Date(fra.getFullYear(), fra.getMonth(), fra.getDate() + 7);
  // ISO-ukenummer (torsdagen i uka avgjør året)
  const tor = new Date(fra.getFullYear(), fra.getMonth(), fra.getDate() + 3);
  const jan4 = new Date(tor.getFullYear(), 0, 4);
  const uke = 1 + Math.round(((tor - jan4) / 864e5 - 3 + ((jan4.getDay() + 6) % 7)) / 7);
  return { fra, til, tittel: `Uke ${uke}` };
}
