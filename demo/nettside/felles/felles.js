// Skjemaet: felt, grenser og HTML. Brukes av bygget (Node), av mottaket (Cloudflare) og av prøvene, så de aldri blir uenige.
// Grensene er de samme som i kjernen (grunnmur_send_henvendelse). Endres kjernen, må de endres her. prov/skjema.mjs sammenligner dem.
export const GRENSER = { navn: 100, tekst: 1000, felt: 200 }, SVAR_MAKS = 60;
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

/** Egne spørsmål for den valgte jobben. Feltene heter q.<jobb>.<spørsmål>, og «.t» er tekstfeltet ved siden av valgene. */
export const sporsmaalene = (o, t) => (t && Object.hasOwn(o.per_tjeneste ?? {}, t) ? o.per_tjeneste[t].sporsmaal : []);
const flat = (x) => (Array.isArray(x) ? x : x == null || x === '' ? [] : [x]);
/** Skjemaet slik det kom. Flere kryss på samme spørsmål blir en liste; ellers gjelder det siste, som før. */
export function lesSkjema(p) { const ut = {}; for (const [k, x] of p) ut[k] = k.startsWith('q.') && k in ut ? [...flat(ut[k]), x] : x; return ut; }
/** Svarene som tekst, én linje per spørsmål. */
export const svarTekst = (v) => (v.svar ?? []).map((x) => `${x.navn} ${x.svar}`).join('\n');
export const alTekst = (v) => [svarTekst(v), v.tekst].filter(Boolean).join('\n');

const linje = (s) => String(s ?? '').replace(/[\x00-\x1f\x7f]/g, ' ').trim();
const avsnitt = (s) => String(s ?? '').replace(/\r\n?/g, '\n').replace(/[\x00-\x09\x0b-\x1f\x7f]/g, ' ').trim();

/** Rydder og sjekker. o = oppsettet fra bygget, inn = rå verdier. Gir { verdier, feil }. Ingenting kuttes i stillhet. */
export function sjekk(o, inn = {}) {
  const v = { tjeneste: linje(inn.tjeneste), navn: linje(inn.navn), telefon: linje(inn.telefon), sted: linje(inn.sted), tekst: avsnitt(inn.tekst), egne: {} };
  const feil = {}, raa = {};
  if (v.tjeneste && !valgene(o).some((x) => x.id === v.tjeneste)) v.tjeneste = 'annet';
  const svar = sporsmaalene(o, v.tjeneste).map((s) => {
    const k = `q.${v.tjeneste}.${s.id}`, valgt = s.slag === 'tekst' ? [] : flat(inn[k]).map(linje).filter((x) => s.valg.includes(x)).slice(0, s.slag === 'en' ? 1 : undefined), t = linje(s.slag === 'tekst' ? flat(inn[k])[0] : s.tekstfelt ? flat(inn[`${k}.t`])[0] : '');
    raa[k] = valgt; raa[`${k}.t`] = t; if (antall(t) > SVAR_MAKS) feil[`${k}.t`] = `Høyst ${SVAR_MAKS} tegn. Skriv resten nederst.`;
    return { navn: s.navn, svar: [...valgt, ...(t ? [t] : [])].join(', ') };
  }).filter((x) => x.svar);
  if (svar.length) v.svar = svar;
  Object.defineProperty(v, 'raa', { value: raa, enumerable: false }); // bare for å fylle ut skjemaet igjen, lagres aldri
  if (!v.navn) feil.navn = 'Skriv navnet ditt.';
  else if (antall(v.navn) > GRENSER.navn) feil.navn = `Navnet er for langt. Høyst ${GRENSER.navn} tegn.`;
  if (!normTelefon(v.telefon)) feil.telefon = v.telefon ? 'Nummeret ser ikke riktig ut. Vi trenger åtte siffer.' : 'Skriv et telefonnummer vi kan ringe.';
  if (antall(v.sted) > GRENSER.felt) feil.sted = `Høyst ${GRENSER.felt} tegn.`;
  const plass = GRENSER.tekst - (svar.length ? antall(svarTekst(v)) + 1 : 0); // svarene og teksten går sammen til verktøyet
  if (antall(v.tekst) > plass) feil.tekst = `Teksten er ${antall(v.tekst)} tegn. Vi kan ta imot ${plass}. Kort den litt, så tar vi resten på telefonen.`;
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

export const smsLenke = (o, v = {}) => `sms:${o.telefon}?&body=${encodeURIComponent([v.navn, v.sted, tjenesteNavn(o, v.tjeneste), v.tekst, svarTekst(v).replaceAll('\n', '. ')].filter(Boolean).join('. ').slice(0, 500) || 'Hei, kan dere ringe meg?')}`;

const feilHtml = (f, k) => (f[k] ? `<span class="feil" id="f-${k}">${esc(f[k])}</span>` : `<span class="feil" id="f-${k}" hidden></span>`);
const attr = (f, k) => ` aria-describedby="f-${k}"${f[k] ? ' aria-invalid="true"' : ''}`;
const radio = (navn, valg, valgt, sporsmaal, slag = '') => `<fieldset class="valgfelt${slag}"><legend>${esc(sporsmaal)}</legend><div class="valg">${valg.map((x) => `<label><input type="radio" name="${navn}" value="${esc(x.id)}"${x.id === valgt ? ' checked' : ''}><span>${esc(x.navn)}</span></label>`).join('')}</div></fieldset>`;

/** Spørsmålene til hver jobb. Stilen viser bare dem som hører til den valgte, så det virker uten skript. */
function perTjeneste(o, v, feil) {
  return Object.entries(o.per_tjeneste ?? {}).map(([id, p]) => `<div class="per per-${id}">${p.sporsmaal.map((s) => {
    const k = `q.${id}.${s.id}`, valgt = v.raa?.[k] ?? [], t = v.raa?.[`${k}.t`] ?? '', fid = `${k}.t`.replaceAll('.', '-'), f = feil[`${k}.t`];
    const boks = (navn, merke) => `<label for="${fid}">${esc(merke)}</label><input id="${fid}" name="${navn}" type="text" value="${esc(t)}" aria-describedby="f-${k}.t"${f ? ' aria-invalid="true"' : ''}>${feilHtml(feil, `${k}.t`)}`;
    if (s.slag === 'tekst') return `<div class="felt">${boks(k, s.navn).replace('</label>', `${s.tekstfelt ? ` <span class="hjelp">${esc(s.tekstfelt)}</span>` : ''}</label>`)}</div>`;
    return `<fieldset class="valgfelt"><legend>${esc(s.navn)}${s.slag === 'flere' ? ' <span class="hjelp">Du kan velge flere.</span>' : ''}</legend><div class="valg">${s.valg.map((x) => `<label><input type="${s.slag === 'flere' ? 'checkbox' : 'radio'}" name="${k}" value="${esc(x)}"${valgt.includes(x) ? ' checked' : ''}><span>${esc(x)}</span></label>`).join('')}</div>${s.tekstfelt ? `<div class="felt kort">${boks(`${k}.t`, s.tekstfelt)}</div>` : ''}</fieldset>`;
  }).join('')}</div>`).join('\n');
}
export const perStil = (o) => { const l = Object.keys(o.per_tjeneste ?? {}); return l.length ? `@supports selector(:has(*)){.per{display:none}}.en-jobb .per{display:block}.mer summary{cursor:pointer;font-weight:700;padding:10px 0;text-decoration:underline;text-underline-offset:3px}.mer summary:focus-visible{outline:3px solid var(--blekk);outline-offset:3px}.mer .felt,.mer fieldset{margin-top:14px}.per>*+*{margin-top:22px}.valgfelt .kort{margin-top:12px;max-width:22em}${l.map((id) => `.skjema:has([value="${id}"]:checked) .per-${id}`).join()}{display:block}` : ''; };

/** Selve skjemaet. Samme HTML i bygget og når mottaket sender det tilbake med feil. */
export function skjemaHtml(o, v = {}, feil = {}, side = '/', fast = false) {
  const jobb = fast && v.tjeneste === 'soker-jobb'; // siden /jobb/: bare navn, telefon og tekst
  const e = v.egne ?? {}, sted = jobb ? null : stedfelt(o);
  const tekstfelt = (k, navn, verdi, ekstra = '', hjelp = '') => `<div class="felt"><label for="${k}">${esc(navn)}</label>${hjelp ? `<span class="hjelp" id="h-${k}">${esc(hjelp)}</span>` : ''}<input id="${k}" name="${k}" value="${esc(verdi)}"${ekstra}${hjelp ? attr(feil, k).replace('"f-', `"h-${k} f-`) : attr(feil, k)}>${feilHtml(feil, k)}</div>`;
  // «Hvor er jobben? Kommune og vei» blir et spørsmål og en hjelpelinje under.
  const delt = (navn, hjelp, verdi, ekstra) => { const [, a, b] = /^([^?]+\?) (.+)$/.exec(navn) ?? []; return a ? [a, verdi, ekstra, b] : [navn, verdi, ekstra, hjelp]; };
  const antallFeil = Object.keys(feil).length;
  // Når jobbene har egne spørsmål, blir skjemaet langt. Da ligger det som ikke trengs, bak «Fortell mer».
  const resten = (jobb ? [] : egne(o)).map((f) => (f.type === 'valg' ? radio(f.nokkel, f.valg.map((x) => ({ id: x, navn: x })), e[f.nokkel], f.navn) : tekstfelt(f.nokkel, f.navn, e[f.nokkel], f.nokkel === 'epost' ? ' type="email" autocomplete="email"' : ' type="text"'))).join('\n');
  return `<form class="skjema${fast ? ' en-jobb' : ''}" method="post" action="/foresporsel" accept-charset="utf-8" novalidate data-skjema>
<div class="melding" role="alert" tabindex="-1" data-melding${antallFeil ? '' : ' hidden'}>${antallFeil ? `<p>Den er ikke sendt ennå. ${antallFeil === 1 ? 'Ett felt må rettes.' : 'Noen felt må rettes.'}</p>` : ''}</div>
${fast ? `<input type="hidden" name="tjeneste" value="${esc(v.tjeneste)}">` : radio('tjeneste', valgene(o), v.tjeneste, o.sporsmaal)}
${!fast && o.annet ? `<p class="hjelp annet">${esc(o.annet)}</p>` : ''}
${jobb ? '' : perTjeneste(fast ? { per_tjeneste: { [v.tjeneste]: o.per_tjeneste[v.tjeneste] } } : o, v, feil)}
${tekstfelt('navn', 'Navn', v.navn, ' type="text" autocomplete="name" required')}
${tekstfelt('telefon', 'Telefon', v.telefon, ' type="tel" autocomplete="tel" inputmode="tel" required')}
${sted ? tekstfelt('sted', ...delt(sted.navn, /^hvor\b/i.test(sted.navn) ? 'Kommune eller tettsted holder.' : '', v.sted, ' type="text" autocomplete="address-level2"')) : ''}
${o.per_tjeneste ? '' : resten}
<div class="felt"><label for="tekst">Fortell kort</label><span class="hjelp" id="h-tekst">${esc(jobb ? 'Skriv hva du vil bli, hvor du går på skole eller jobber nå, og når du kan begynne. Skriv også om du helst vil ha melding eller bli ringt.' : o.hjelp)}</span><textarea id="tekst" name="tekst" rows="5"${attr(feil, 'tekst').replace('"f-', '"h-tekst f-')}>${v.tekst ? `\n${esc(v.tekst)}` : ''}</textarea>${feilHtml(feil, 'tekst')}</div>
${o.per_tjeneste && resten ? `<details class="mer"${egne(o).some((f) => feil[f.nokkel] || e[f.nokkel]) ? ' open' : ''}><summary>Fortell mer, hvis du vil</summary>${resten}</details>` : ''}
<div class="tomt" aria-hidden="true"><label>La dette stå tomt <input name="ekstra_adresse_2" tabindex="-1" autocomplete="off"></label></div>
<input type="hidden" name="id"><input type="hidden" name="klokke"><input type="hidden" name="brukt"><input type="hidden" name="fra"><input type="hidden" name="side" value="${esc(side)}"><input type="hidden" name="firma" value="${esc(o.firma)}">
<p class="personvern">Vi bruker det du skriver, til å svare deg. <a href="/personvern/">Les om personvern</a>.${o.bilde ? ' Bilde kan du legge ved etterpå.' : ''}</p>
<div class="sendrad"><button class="knapp" type="submit">${jobb ? 'Send søknaden' : 'Send forespørsel'}</button><p>eller ring <a href="tel:${o.telefon}">${visTelefon(o.telefon)}</a></p></div>
</form>`;
}

/** Vises når den ikke er sendt. Sier aldri takk. */
export const ikkeSendtHtml = (o, v, hvorfor = 'Den ble ikke sendt. Det du skrev, står fortsatt.') => `<p><strong>${esc(hvorfor)}</strong></p>
<p class="utveier"><a class="knapp" href="tel:${o.telefon}">Ring ${visTelefon(o.telefon)}</a> <a href="${esc(smsLenke(o, v))}">Send som SMS</a>${o.reserve ? ` <a href="${esc(o.reserve)}">Prøv det andre skjemaet</a>` : ''}</p>`;

/** Kvitteringen. Bare når den er lagret, eller en leverandør har tatt imot. */
export function kvitteringHtml(o, v, nr, bilde = null) {
  const rad = (navn, x) => (x ? `<div><dt>${esc(navn)}</dt><dd>${esc(x)}</dd></div>` : '');
  return `<div class="kvittering" data-kvittering><h2 tabindex="-1" data-fokus>Vi har fått den.</h2>
<p>${esc(o.takk)} Ringer du om den, si at den har nummer <strong>${esc(nr)}</strong>.</p>
${bilde ? `<div class="bildevalg" data-bilder="${esc(bilde.sti)}" hidden><p><label for="bilde"><strong>Vil du legge ved et bilde?</strong> <span class="hjelp">Høyst tre. Helst uten folk på.</span></label></p>${o.per_tjeneste?.[v.tjeneste]?.bilder ? `<ul class="oensket">${o.per_tjeneste[v.tjeneste].bilder.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}<input id="bilde" type="file" accept="image/*" multiple><p data-bildesvar role="status"></p></div>` : ''}
<dl class="skrevet">${rad(o.sporsmaal, tjenesteNavn(o, v.tjeneste))}${rad('Navn', v.navn)}${rad('Telefon', v.telefon)}${rad(stedfelt(o)?.navn.replace(/\?\s.+$/, '?'), v.sted)}${egne(o).map((f) => rad(f.navn, v.egne?.[f.nokkel])).join('')}${(v.svar ?? []).map((x) => rad(x.navn, x.svar)).join('')}${rad('Fortell kort', v.tekst)}</dl>
<p>Er noe feil? <a href="tel:${o.telefon}">Ring ${visTelefon(o.telefon)}</a>.</p></div>`;
}
