// Skjemaet: felt, grenser og HTML. Brukes av bygget (Node), av mottaket (Cloudflare) og av prøvene, så de aldri blir uenige.
// Grensene er de samme som i kjernen (grunnmur_send_henvendelse). Endres kjernen, må de endres her. prov/skjema.mjs sammenligner dem.
export const GRENSER = { navn: 100, tekst: 1000, felt: 200 };
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const antall = (s) => [...String(s ?? '')].length;

export function normTelefon(s) {
  const t = String(s ?? '').replace(/[^0-9+]/g, '');
  if (/^\+47\d{8}$/.test(t)) return t.slice(3);
  if (/^0047\d{8}$/.test(t)) return t.slice(4);
  if (/^47\d{8}$/.test(t)) return t.slice(2);
  if (/^\d{8}$/.test(t)) return t;
  if (/^\+\d{8,15}$/.test(t)) return t;
  if (/^00\d{8,15}$/.test(t)) return `+${t.slice(2)}`;
  return null;
}
export const visTelefon = (t) => (!/^\d{8}$/.test(t) ? t : /^[489]/.test(t) ? t.replace(/(...)(..)(...)/, '$1 $2 $3') : t.replace(/(..)(..)(..)(..)/, '$1 $2 $3 $4'));

const linje = (s) => String(s ?? '').replace(/[\x00-\x1f\x7f]/g, ' ').trim();
const avsnitt = (s) => String(s ?? '').replace(/\r\n?/g, '\n').replace(/[\x00-\x09\x0b-\x1f\x7f]/g, ' ').trim();

/** Rydder og sjekker. o = oppsettet fra bygget, inn = rå verdier. Gir { verdier, feil }. Ingenting kuttes i stillhet. */
export function sjekk(o, inn = {}) {
  const v = { tjeneste: linje(inn.tjeneste), navn: linje(inn.navn), telefon: linje(inn.telefon), sted: linje(inn.sted), tekst: avsnitt(inn.tekst), egne: {} };
  const feil = {};
  if (v.tjeneste && !valgene(o).some((x) => x.id === v.tjeneste)) v.tjeneste = 'annet';
  if (!v.navn) feil.navn = 'Skriv navnet ditt.';
  else if (antall(v.navn) > GRENSER.navn) feil.navn = `Navnet er for langt. Høyst ${GRENSER.navn} tegn.`;
  if (!normTelefon(v.telefon)) feil.telefon = v.telefon ? 'Nummeret ser ikke riktig ut. Vi trenger åtte siffer.' : 'Skriv et telefonnummer vi kan ringe.';
  if (antall(v.sted) > GRENSER.felt) feil.sted = `Høyst ${GRENSER.felt} tegn.`;
  if (antall(v.tekst) > GRENSER.tekst) feil.tekst = `Teksten er ${antall(v.tekst)} tegn. Vi kan ta imot ${GRENSER.tekst}. Kort den litt, så tar vi resten på telefonen.`;
  for (const f of egne(o)) {
    const x = linje(inn[f.nokkel]);
    if (f.nokkel === 'epost' && x && !/^[^@\s]+@[^@\s]+\.[^@\s.]{2,}$/.test(x)) feil.epost = 'Adressen ser ikke riktig ut. Den skal ha @ og punktum.';
    else if (antall(x) > Math.min(GRENSER.felt, f.maks ?? GRENSER.felt)) feil[f.nokkel] = `Høyst ${Math.min(GRENSER.felt, f.maks ?? GRENSER.felt)} tegn.`;
    v.egne[f.nokkel] = f.type === 'valg' && x && !f.valg.includes(x) ? '' : x;
  }
  return { verdier: v, feil };
}
export const valgene = (o) => [...o.tjenester, ...(o.paagaaende ? [{ id: 'paagaaende', navn: 'En jobb dere holder på med hos meg' }] : []), { id: 'annet', navn: 'Noe annet' }, ...(o.soker_folk ? [{ id: 'soker-jobb', navn: 'Jeg søker jobb eller læreplass' }] : [])];
export const egne = (o) => o.felt.filter((f) => f.nokkel !== 'sted');
export const stedfelt = (o) => o.felt.find((f) => f.nokkel === 'sted');
/** Det verktøyet får som «hva». */
export const hvaTil = (t) => (t === 'paagaaende' ? 'jobb' : !t || t === 'annet' || t === 'soker-jobb' ? 'annet' : 'befaring');
export const tjenesteNavn = (o, t) => valgene(o).find((x) => x.id === t)?.navn ?? '';

export const smsLenke = (o, v = {}) => `sms:${o.telefon}?&body=${encodeURIComponent([tjenesteNavn(o, v.tjeneste), v.tekst, v.sted, v.navn].filter(Boolean).join('. ').slice(0, 500) || 'Hei, kan dere ringe meg?')}`;

const feilHtml = (f, k) => (f[k] ? `<span class="feil" id="f-${k}">${esc(f[k])}</span>` : `<span class="feil" id="f-${k}" hidden></span>`);
const attr = (f, k) => ` aria-describedby="f-${k}"${f[k] ? ' aria-invalid="true"' : ''}`;
const radio = (navn, valg, valgt, sporsmaal, slag = '') => `<fieldset class="valgfelt${slag}"><legend>${esc(sporsmaal)}</legend><div class="valg">${valg.map((x) => `<label><input type="radio" name="${navn}" value="${esc(x.id)}"${x.id === valgt ? ' checked' : ''}><span>${esc(x.navn)}</span></label>`).join('')}</div></fieldset>`;

/** Selve skjemaet. Samme HTML i bygget og når mottaket sender det tilbake med feil. */
export function skjemaHtml(o, v = {}, feil = {}, side = '/') {
  const e = v.egne ?? {}, sted = stedfelt(o);
  const tekstfelt = (k, navn, verdi, ekstra = '', hjelp = '') => `<div class="felt"><label for="${k}">${esc(navn)}${hjelp ? ` <span class="hjelp">${esc(hjelp)}</span>` : ''}</label><input id="${k}" name="${k}" value="${esc(verdi)}"${ekstra}${attr(feil, k)}>${feilHtml(feil, k)}</div>`;
  const antallFeil = Object.keys(feil).length;
  return `<form class="skjema" method="post" action="/foresporsel" accept-charset="utf-8" novalidate data-skjema>
<div class="melding" role="alert" tabindex="-1" data-melding${antallFeil ? '' : ' hidden'}>${antallFeil ? `<p>Den er ikke sendt ennå. ${antallFeil === 1 ? 'Ett felt må rettes.' : 'Noen felt må rettes.'}</p>` : ''}</div>
${radio('tjeneste', valgene(o), v.tjeneste, o.sporsmaal)}
${tekstfelt('navn', 'Navn', v.navn, ' type="text" autocomplete="name" required')}
${tekstfelt('telefon', 'Telefon', v.telefon, ' type="tel" autocomplete="tel" inputmode="tel" required')}
${sted ? tekstfelt('sted', sted.navn, v.sted, ' type="text" autocomplete="address-level2"', /^hvor\b/i.test(sted.navn) ? 'Kommune eller tettsted holder.' : '') : ''}
${egne(o).map((f) => (f.type === 'valg' ? radio(f.nokkel, f.valg.map((x) => ({ id: x, navn: x })), e[f.nokkel], f.navn) : tekstfelt(f.nokkel, f.navn, e[f.nokkel], f.nokkel === 'epost' ? ' type="email" autocomplete="email"' : ' type="text"'))).join('\n')}
<div class="felt"><label for="tekst">Fortell kort <span class="hjelp">${esc(o.hjelp)}</span></label><textarea id="tekst" name="tekst" rows="5"${attr(feil, 'tekst')}>${v.tekst ? `\n${esc(v.tekst)}` : ''}</textarea>${feilHtml(feil, 'tekst')}</div>
<div class="tomt" aria-hidden="true"><label>La dette stå tomt <input name="ekstra_adresse_2" tabindex="-1" autocomplete="off"></label></div>
<input type="hidden" name="id"><input type="hidden" name="klokke"><input type="hidden" name="brukt"><input type="hidden" name="fra"><input type="hidden" name="side" value="${esc(side)}"><input type="hidden" name="firma" value="${esc(o.firma)}">
<p class="personvern">Vi bruker det du skriver, til å svare deg. <a href="/personvern/">Les om personvern</a>.${o.bilde ? ' Bilde kan du legge ved etterpå.' : ''}</p>
<div class="sendrad"><button class="knapp" type="submit">Send forespørsel</button><p>eller ring <a href="tel:${o.telefon}">${visTelefon(o.telefon)}</a></p></div>
</form>`;
}

/** Vises når den ikke er sendt. Sier aldri takk. */
export const ikkeSendtHtml = (o, v, hvorfor = 'Den ble ikke sendt. Det du skrev, står fortsatt.') => `<p><strong>${esc(hvorfor)}</strong></p>
<p class="utveier"><a class="knapp" href="tel:${o.telefon}">Ring ${visTelefon(o.telefon)}</a> <a href="${esc(smsLenke(o, v))}">Send som SMS</a>${o.reserve ? ` <a href="${esc(o.reserve)}">Prøv det andre skjemaet</a>` : ''}</p>`;

/** Kvitteringen. Bare når den er lagret, eller en leverandør har tatt imot. */
export function kvitteringHtml(o, v, nr, bilde = null) {
  const rad = (navn, x) => (x ? `<div><dt>${esc(navn)}</dt><dd>${esc(x)}</dd></div>` : '');
  return `<div class="kvittering" data-kvittering tabindex="-1"><h2>Vi har fått den.</h2>
<p>${esc(o.takk)} Nummeret ditt er <strong>${esc(nr)}</strong>.</p>
${bilde ? `<div class="bildevalg" data-bilder="${esc(bilde.sti)}" hidden><p><label for="bilde"><strong>Vil du legge ved et bilde?</strong> <span class="hjelp">Høyst tre. Helst uten folk på.</span></label></p><input id="bilde" type="file" accept="image/*" multiple><p data-bildesvar role="status"></p></div>` : ''}
<dl class="skrevet">${rad(o.sporsmaal, tjenesteNavn(o, v.tjeneste))}${rad('Navn', v.navn)}${rad('Telefon', v.telefon)}${rad(stedfelt(o)?.navn, v.sted)}${egne(o).map((f) => rad(f.navn, v.egne?.[f.nokkel])).join('')}${rad('Fortell kort', v.tekst)}</dl>
<p>Er noe feil? <a href="tel:${o.telefon}">Ring ${visTelefon(o.telefon)}</a>.</p></div>`;
}
