// Prøveutgaven (jobb 1480, runde 2 i jobb 1491): kontor og telefon side om side, med kalenderen som midtpunkt.
// Hele utgaven ligger på /prov/ (provSide). Forsiden har en kompakt utgave av den samme (provKompakt): samme skript, samme stilark.
// Data og tegning ligger i /prov/prov.js. Bygget kjører første del av det skriptet i Node, så startbildet står ferdig i HTML-en
// (ingen tom ramme før skriptet har startet). Uten skript vises en statisk utgave med to bilder og «Be om demo».
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export function lesProv() {
  const ctx = vm.createContext({});
  vm.runInContext(fs.readFileSync(path.join(ROT, 'prov/prov.js'), 'utf8'), ctx);
  if (!ctx.PROV) throw new Error('prov/prov.js ga ikke PROV. Første del av skriptet (før «typeof document») må kunne kjøre uten nettleser.');
  return ctx.PROV;
}
const P = lesProv();
const e = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const i = (id) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><use href="#p-${id}"/></svg>`;

// Ikonene og de tre små «bildene» (tegnet, ikke foto) som brukes i skjermene.
const IKONER = `<svg width="0" height="0" class="p-ikoner" aria-hidden="true"><defs>
<symbol id="p-dag" viewBox="0 0 24 24"><rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M11 18h2"/></symbol>
<symbol id="p-pc" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="12" rx="1.5"/><path d="M9 20h6M12 16v4"/></symbol>
<symbol id="p-kal" viewBox="0 0 24 24"><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M8 3v4M16 3v4"/></symbol>
<symbol id="p-tavle" viewBox="0 0 24 24"><rect x="3.5" y="4" width="4.5" height="16" rx="1"/><rect x="9.75" y="4" width="4.5" height="11" rx="1"/><rect x="16" y="4" width="4.5" height="7" rx="1"/></symbol>
<symbol id="p-kun" viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.5"/><path d="M3 20c0-3.5 2.7-6 6-6s6 2.5 6 6M16 5.2a3.5 3.5 0 0 1 0 5.6M17.5 14.3c2 .8 3.5 2.9 3.5 5.7"/></symbol>
<symbol id="p-til" viewBox="0 0 24 24"><path d="M6 3h9l4 4v14H6zM15 3v4h4M9 12h7M9 16h5"/></symbol>
<symbol id="p-skj" viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="2"/><path d="m8 12 3 3 5-6"/></symbol>
<symbol id="p-mik" viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></symbol>
<symbol id="p-hake" viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5"/></symbol>
<symbol id="p-strek" viewBox="0 0 24 24"><path d="M7 12h10"/></symbol>
<symbol id="p-sted" viewBox="0 0 24 24"><path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/></symbol>
<symbol id="p-spill" viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z"/></symbol>
<symbol id="p-oye" viewBox="0 0 24 24"><path d="M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/></symbol>
<symbol id="p-verktoy" viewBox="0 0 24 24"><path d="M15 4a5 5 0 0 0-4.6 6.9L4 17.3V20h2.7l6.4-6.4A5 5 0 0 0 20 9l-3 3-3-1-1-3 3-3z"/></symbol>
<symbol id="p-service" viewBox="0 0 24 24"><circle cx="12" cy="12" r="3.2"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/></symbol>
<symbol id="p-sok" viewBox="0 0 24 24"><circle cx="11" cy="11" r="6"/><path d="m20 20-4.5-4.5"/></symbol>
<symbol id="p-ring" viewBox="0 0 24 24"><path d="M6 3h3l1.5 4.5-2 1.5a12 12 0 0 0 6.5 6.5l1.5-2L21 15v3a3 3 0 0 1-3 3A15 15 0 0 1 3 6a3 3 0 0 1 3-3z"/></symbol>
<symbol id="p-lenke" viewBox="0 0 24 24"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></symbol>
<symbol id="p-varsel" viewBox="0 0 24 24"><path d="M12 4 2.5 20h19zM12 10v5M12 17.5v.5"/></symbol>
<symbol id="p-oversikt" viewBox="0 0 24 24"><rect x="4" y="4" width="7" height="7" rx="1"/><rect x="13" y="4" width="7" height="7" rx="1"/><rect x="4" y="13" width="7" height="7" rx="1"/><rect x="13" y="13" width="7" height="7" rx="1"/></symbol>
<symbol id="p-post" viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 7 9-7"/></symbol>
<symbol id="p-ai" viewBox="0 0 24 24"><path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16v4M17 18h4"/></symbol>
<symbol id="p-klokke" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.5 2"/></symbol>
<symbol id="p-kamera" viewBox="0 0 24 24"><path d="M4 8h3l1.5-2.5h7L17 8h3v11H4z"/><circle cx="12" cy="13" r="3.2"/></symbol>
<symbol id="p-penn" viewBox="0 0 24 24"><path d="m4 20 1-4L16.5 4.5l3 3L8 19zM14 7l3 3"/></symbol>
<symbol id="p-pil" viewBox="0 0 24 24"><path d="M20 4 4 11l7 2 2 7z"/></symbol>
<symbol id="p-bil" viewBox="0 0 24 24"><path d="M4 16v-4l2-5h12l2 5v4M4 16h16M4 16v2.5M20 16v2.5M7.5 12.8h.1M16.5 12.8h.1"/></symbol>
<symbol id="b-0" viewBox="0 0 40 30"><rect width="40" height="30" fill="#d8cdbb"/><rect y="24" width="40" height="6" fill="#8b7256"/><rect x="13" y="6" width="14" height="13" rx="1" fill="#f4f2ec" stroke="#6b6f76"/><path d="M16 10h8M16 13h8M16 16h5" stroke="#6b6f76"/><path d="M20 19v5" stroke="#3a3f47" stroke-width="1.5"/></symbol>
<symbol id="b-1" viewBox="0 0 40 30"><rect width="40" height="30" fill="#c5d3da"/><path d="M0 22h40v8H0z" fill="#a98f70"/><rect x="6" y="5" width="13" height="12" fill="#eaf4fa" stroke="#fff" stroke-width="1.5"/><path d="M12.500 5v12M6 11h13" stroke="#fff"/><rect x="25" y="11" width="10" height="11" fill="#7d8791"/></symbol>
<symbol id="b-2" viewBox="0 0 40 30"><rect width="40" height="30" fill="#4d5661"/><rect x="5" y="4" width="30" height="22" rx="1.5" fill="#e9e8e2"/><path d="M9 9h4v5H9zM15 9h4v5h-4zM21 9h4v5h-4zM27 9h4v5h-4zM9 17h4v5H9zM15 17h4v5h-4z" fill="#2f353d"/><path d="M21 19.500h10" stroke="#c2571a" stroke-width="2"/></symbol>
</defs></svg>`;

const radio = (navn, verdi, tekst, valgt, ekstra = '') => `<label class="p-radio${ekstra}"><input type="radio" name="${navn}" value="${verdi}"${valgt ? ' checked' : ''}><span>${tekst}</span></label>`;
const bryter = (attr) => ([id, navn, pa]) => `<label class="bryter"><input type="checkbox" role="switch" ${attr}="${id}"${pa === 1 ? ' checked' : ''}><i aria-hidden="true"></i><span>${navn}</span></label>`;
const std = P.FAG.elektriker, S0 = P.nyTilstand();
const rolleNavn = { leder: 'Leder', montor: `<span data-folk>${std.folk}</span>`, larling: 'Lærling' };

// Firmanavn, fag og farge: det første besøkeren gjør.
const oppsett = () => `<div class="p-oppsett sim-js" id="oppsett">
<div class="p-felt"><label for="p-firma" class="etikett">Firmanavn</label><input id="p-firma" type="text" maxlength="40" autocomplete="off" autocapitalize="words" spellcheck="false" enterkeyhint="done" placeholder="Skriv firmanavnet deres"><p class="p-liten">Blir i nettleseren. Ingenting sendes eller lagres.</p></div>
<fieldset class="p-valg p-fag"><legend class="etikett">Fag</legend><div>${Object.entries(P.FAG).map(([id, f]) => radio('fag', id, f.navn, id === 'elektriker')).join('')}</div></fieldset>
<fieldset class="p-valg p-farge"><legend class="etikett">Farge</legend><div>${P.FARGER.map(([id, navn, hex]) => `<label class="p-prove" title="${navn}"><input type="radio" name="farge" value="${id}"${id === std.farge ? ' checked' : ''}><i style="background:${hex}" aria-hidden="true"></i><span class="p-skjult">${navn}</span></label>`).join('')}<label class="p-prove p-egen" title="Egen farge"><input type="color" id="p-egen" value="#7a2e8e" aria-label="Velg egen farge"><i aria-hidden="true"></i></label></div></fieldset>
</div>`;
const statisk = (DEMO, ekstra = '') => `<noscript><div class="p-statisk">
<p>Prøveutgaven trenger JavaScript. Her er to bilder av den: kalenderen på kontoret og kalenderen på telefonen. Dataene er oppdiktet.</p>
<div class="p-bilder"><img src="/prov/bilder/kontor.webp" alt="Kontoret på PC: ukekalender med fire ansatte og jobbene deres, dag for dag." width="1200" height="983" loading="lazy"><img src="/prov/bilder/telefon.webp" alt="Telefonen: den samme kalenderen for den som er ute, med knappen Start jobben." width="600" height="1302" loading="lazy"></div>
<p class="f-valg"><a class="knapp-merke" href="${DEMO}">Be om demo på e-post</a>${ekstra}</p>
<p class="f-epost">Eller skriv til <b>support@ihlerdigital.no</b></p>
</div></noscript>`;
// Avspilling, bildetekst og veksleren mellom kontor og telefon (på smale skjermer).
const styr = (nytt) => `<div class="sim-styr">
<button type="button" class="knapp-merke" id="sim-spill">${i('spill')}<span>Vis meg en arbeidsdag</span></button>
<div class="sim-tekstfelt"><p id="sim-tekst" class="sim-tekst start" aria-live="polite"><b></b><span>Tar et halvt minutt. Dere kan ta over når som helst.</span></p><p id="sim-steg" class="sim-steg" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></p></div>
${nytt ? '<button type="button" class="sim-lenke" id="sim-nytt">Start på nytt</button>' : ''}
<p class="sim-varsel" id="sim-varsel" aria-hidden="true" hidden></p>
<div class="sim-faner" role="group" aria-label="Velg skjerm"><button type="button" data-enhet-knapp="pc" aria-pressed="false">${i('pc')}Kontoret</button><button type="button" data-enhet-knapp="tlf" aria-pressed="true">${i('dag')}Telefonen</button></div>
</div>`;
const rollevalg = (navn, tekst, valgt) => `<fieldset class="sim-rolle"><legend>${tekst}</legend><div>${P.ROLLER.map((r) => `<label><input type="radio" name="${navn}" value="${r}"${r === valgt ? ' checked' : ''}><span>${rolleNavn[r]}</span></label>`).join('')}</div></fieldset>`;
const skjermer = () => `<div class="sim" id="sim" data-enhet="tlf">
<div class="sim-brett">
<figure class="sim-pc"><div class="pc" id="sim-pc" tabindex="-1" role="group" aria-label="Kontoret på PC">${P.pc}</div><figcaption><span class="etikett">Kontoret · PC</span>${rollevalg('pcrolle', 'Hvem ser på?', 'leder')}</figcaption></figure>
<figure class="sim-tlf"><div class="tlf" id="sim-tlf" tabindex="-1" role="group" aria-label="Telefonen ute">${P.tlf}</div><figcaption><span class="etikett">Telefonen</span>${rollevalg('tlfrolle', 'Hvem sin telefon?', 'montor')}</figcaption></figure>
</div>
</div>
<p id="sim-status" class="sim-status" role="status">Ingenting er gjort ennå. Flytt en jobb i kalenderen, eller trykk Start på telefonen.</p>`;
const delerFelt = () => `<fieldset class="deler"><legend class="etikett">Finnes i dag</legend><div>${P.DELER.map(bryter('data-del')).join('')}</div><p class="p-liten">Alltid med: ${P.FAST.join(', ').toLowerCase()}.</p></fieldset>`;

// «Tilpass»: fire knapper som åpner hver sin flate med alt som kan endres utover navn, fag og farge.
// Alle er lukket fra start, så kalenderen er det første man ser (jobb 1491, etter Kristian-agenten).
const fane = (id, navn) => `<button type="button" id="tf-${id}" aria-controls="tp-${id}" aria-expanded="false">${navn}</button>`;
const flate = (id, inn) => `<div class="tp-flate" role="group" id="tp-${id}" aria-labelledby="tf-${id}" hidden>${inn}</div>`;
const startvalg = (r, valg) => `<select data-start="${r}" aria-label="Startside for ${r === 'leder' ? 'leder' : r === 'montor' ? 'fagarbeider' : 'lærling'}">${valg.map((v) => `<option value="${v}"${S0.start[r] === v ? ' selected' : ''}>${P.START[v]}</option>`).join('')}</select>`;
const tilpass = () => `<div class="p-tilpass" id="tilpass">
<div class="tp-topp"><p class="etikett" id="tp-navn">Tilpass</p><div class="tp-faner" role="group" aria-labelledby="tp-navn">${fane('deler', 'Deler')}${fane('ord', 'Utseende og ord')}${fane('skjema', 'Skjema')}${fane('roller', 'Roller')}</div></div>
${flate('deler', `${delerFelt()}
<fieldset class="deler p-kb"><legend class="etikett">Kan bygges</legend><div>${P.BYGGES.map(bryter('data-del')).join('')}</div><p class="p-liten">Finnes ikke ennå. Vi bygger det hvis dere trenger det.</p></fieldset>`)}
${flate('ord', `<div class="p-felt p-init"><label for="p-init" class="etikett">Bokstaver i logoen</label><input id="p-init" type="text" maxlength="3" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="DF"></div>
<fieldset class="p-valg"><legend class="etikett">Verktøyet er</legend><div>${P.TEMA.map(([id, n]) => radio('tema', id, n, id === 'auto')).join('')}</div></fieldset>
<fieldset class="p-valg p-ord"><legend class="etikett">Hva kaller dere arbeidet?</legend><div>${Object.entries(P.ORD).map(([id, o]) => radio('ord', id, o[0], id === std.ord)).join('')}</div></fieldset>
<fieldset class="p-valg p-kord"><legend class="etikett">Hvem gjør dere det for?</legend><div>${Object.entries(P.KORD).map(([id, o]) => radio('kord', id, o[0], id === 'kunde')).join('')}</div></fieldset>`)}
${flate('skjema', `<fieldset class="deler"><legend class="etikett">Feltene i <span data-skjemanavn>${std.skjema}</span></legend><div><label class="bryter fast"><input type="checkbox" role="switch" checked disabled><i aria-hidden="true"></i><span>Sjekkpunkter</span></label>${P.FELT.map(([id, n, pa]) => `<label class="bryter"><input type="checkbox" role="switch" data-feltvalg="${id}"${pa ? ' checked' : ''}><i aria-hidden="true"></i><span${id === 'maal' ? ' data-maalnavn' : ''}>${id === 'maal' ? std.maal : n}</span></label>`).join('')}</div><p class="p-liten">Legg til eller ta bort et felt, og se skjemaet endre seg på kontoret og på telefonen. Hos dere setter vi opp skjemaene slik dere allerede skriver dem.</p></fieldset>`)}
${flate('roller', `<table class="tp-tabell"><thead><tr><th scope="col">Hva de ser</th><th scope="col" id="th-montor" data-folk>${std.folk}</th><th scope="col" id="th-larling">Lærling</th></tr></thead><tbody>
${P.TILGANG.map(([id, n]) => `<tr><th scope="row" id="tg-${id}">${n}</th>${['montor', 'larling'].map((r) => `<td><input type="checkbox" data-tilgang="${r},${id}" aria-labelledby="th-${r} tg-${id}"${S0.tilgang[r][id] ? ' checked' : ''}></td>`).join('')}</tr>`).join('\n')}
<tr><th scope="row">Starter på</th><td>${startvalg('montor', ['kal', 'dag'])}</td><td>${startvalg('larling', ['kal', 'dag'])}</td></tr></tbody></table>
<p class="p-liten tp-leder">Lederen ser alt, og starter på ${startvalg('leder', ['kal', 'tavle'])} Under hver skjerm velger dere hvem som ser på. Dette er et eksempel: dere bestemmer selv hvem som ser hva.</p>`)}
</div>`;

// Innholdet mellom topp og bunn på /prov/. bygg.mjs legger på felles hode og fot.
export function provSide({ merke, marg, DEMO, epost }) {
  const mailto = `mailto:${epost}?subject=Demo&amp;body=${encodeURIComponent(P.brev).replace(/%0A/g, '%0D%0A')}`;
  return `<main id="innhold" class="f ark prov" style="--ant:' / 02'">
${IKONER}
<section class="p-helt" aria-labelledby="h1">
<p class="etikett">Prøveutgave <span class="nb">· oppdiktede data</span></p>
<h1 id="h1"><span>Verktøyet til</span> <span class="p-navn" id="p-navn">Deres firma</span></h1>
<p class="f-ingress">Skriv firmanavnet, velg fag og farge. Under ser dere kalenderen på kontoret og på telefonen, slik de kan se ut hos dere.</p>
${oppsett()}
${statisk(DEMO, '<a class="f-lenke" href="/">Til forsiden</a>')}
</section>
<section class="p-scene f-mork sim-js" id="prov" aria-labelledby="h-scene">
${marg('01')}
<div class="f-hode">${merke('01', 'Kontor og app')}<h2 id="h-scene"><span>Flytt en jobb på kontoret.</span> <span>Se den flytte seg i appen.</span></h2>
<p class="p-bred">Til venstre kalenderen på kontoret, til høyre den samme kalenderen på telefonen til den som er ute. Dra en jobb til en annen dag, eller trykk Start på telefonen.</p>
<p class="p-smal">Bytt mellom kontoret og telefonen med knappene under. Trykk Start på telefonen, og se hva som skjer i kalenderen på kontoret.</p></div>
${styr(true)}
<div class="p-arbeid">
${tilpass()}
${skjermer()}
</div>
<p class="p-merknad">Dette er en forenklet prøveutgave med oppdiktede data, ikke selve verktøyet. Ansatte og kunder er eksempler, og prisene er tatt bort. Dette er et utvalg: oppsettet til hvert firma lager vi sammen med dere.</p>
</section>
<section class="p-send sim-js" id="send" aria-labelledby="h-send">
${marg('02')}
${merke('02', 'Send oss dette oppsettet')}
<h2 id="h-send">Vil dere ha det slik?</h2>
<p class="f-kontakt-tekst">Knappen åpner e-postprogrammet deres med teksten under. Dere kan endre den, og ingenting sendes før dere selv trykker send.</p>
<pre class="p-brev" id="p-brev" tabindex="0" aria-label="Teksten som legges i e-posten">${e(P.brev)}</pre>
<p class="p-til etikett">Til: ${epost} · Emne: Demo</p>
<p class="f-klemme"><a class="knapp-merke f-stor" id="p-send" href="${mailto}">Send oss dette oppsettet</a><span class="f-epost">Virker ikke knappen, kopier teksten over og send den til <b>support@ihlerdigital.no</b></span></p>
</section>
</main>
`;
}
// Kompakt utgave til forsiden (del 02): samme skjermer og samme skript, uten fanene og uten e-posten. Lenker videre til /prov/.
export function provKompakt({ DEMO }) {
  return `${IKONER}
${oppsett()}
${statisk(DEMO, '<a class="f-lenke" href="/prov/">Til prøveutgaven</a>')}
<div class="p-scene sim-js" id="prov">
${styr(false)}
<div class="p-arbeid">
${skjermer()}
${delerFelt().replace('Finnes i dag', 'Slå deler av og på')}
</div>
</div>
<p class="f-prov sim-js"><a class="knapp-merke" id="prov-lenke" href="/prov/">Prøv hele verktøyet</a><span>Der velger dere også ord, skjemafelt og roller, og kan sende oss oppsettet. Dette er en forenklet prøveutgave med oppdiktede data.</span></p>`;
}
export const PROV_HODE = `<link rel="stylesheet" href="/prov/prov.css">
<script src="/prov/prov.js" defer></script>
<noscript><style>.sim-js{display:none!important}</style></noscript>`;
