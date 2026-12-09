// Prøveutgaven på /prov/ (jobb 1480): kontor og telefon side om side, satt opp med besøkerens firmanavn, fag og farge.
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
<symbol id="p-sted" viewBox="0 0 24 24"><path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/></symbol>
<symbol id="p-pluss" viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="2" stroke-dasharray="3 3"/><path d="M12 9v6M9 12h6"/></symbol>
<symbol id="p-spill" viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z"/></symbol>
</defs></svg>`;

const radio = (navn, verdi, tekst, valgt, ekstra = '') => `<label class="p-radio${ekstra}"><input type="radio" name="${navn}" value="${verdi}"${valgt ? ' checked' : ''}><span>${tekst}</span></label>`;
const bryter = ([id, navn, pa]) => `<label class="bryter"><input type="checkbox" role="switch" data-del="${id}"${pa === 1 ? ' checked' : ''}><i aria-hidden="true"></i><span>${navn}</span></label>`;
const std = P.FAG.elektriker;

// Innholdet mellom topp og bunn. bygg.mjs legger på felles hode og fot.
export function provSide({ merke, marg, DEMO, epost }) {
  const mailto = `mailto:${epost}?subject=Demo&amp;body=${encodeURIComponent(P.brev).replace(/%0A/g, '%0D%0A')}`;
  return `<main id="innhold" class="f ark prov" style="--ant:' / 02'">
${IKONER}
<section class="p-helt" aria-labelledby="h1">
<p class="etikett">Prøveutgave <span class="nb">· oppdiktede data</span></p>
<h1 id="h1"><span>Verktøyet til</span> <span class="p-navn" id="p-navn">Deres firma</span></h1>
<p class="f-ingress">Skriv firmanavnet, velg fag og farge. Under ser dere kontoret og telefonen slik de kan se ut hos dere.</p>
<div class="p-oppsett sim-js" id="oppsett">
<div class="p-felt"><label for="p-firma" class="etikett">Firmanavn</label><input id="p-firma" type="text" maxlength="40" autocomplete="off" autocapitalize="words" spellcheck="false" enterkeyhint="done" placeholder="Skriv firmanavnet deres"><p class="p-liten">Blir i nettleseren. Ingenting sendes eller lagres.</p></div>
<fieldset class="p-valg p-fag"><legend class="etikett">Fag</legend><div>${Object.entries(P.FAG).map(([id, f]) => radio('fag', id, f.navn, id === 'elektriker')).join('')}</div></fieldset>
<fieldset class="p-valg p-farge"><legend class="etikett">Farge</legend><div>${P.FARGER.map(([id, navn, hex]) => `<label class="p-prove" title="${navn}"><input type="radio" name="farge" value="${id}"${id === std.farge ? ' checked' : ''}><i style="background:${hex}" aria-hidden="true"></i><span class="p-skjult">${navn}</span></label>`).join('')}<label class="p-prove p-egen" title="Egen farge"><input type="color" id="p-egen" value="#7a2e8e" aria-label="Velg egen farge"><i aria-hidden="true"></i></label></div></fieldset>
</div>
<noscript><div class="p-statisk">
<p>Prøveutgaven trenger JavaScript. Her er to bilder av den: kontoret på PC og telefonen til den som er ute. Dataene er oppdiktet.</p>
<div class="p-bilder"><img src="/prov/bilder/kontor.webp" alt="Kontoret på PC: ukekalender med jobber fordelt på tre ansatte, og en jobb som ikke er planlagt ennå." width="1200" height="835"><img src="/prov/bilder/telefon.webp" alt="Telefonen: Min dag med to jobber, og knappen Start jobben." width="600" height="1277"></div>
<p class="f-valg"><a class="knapp-merke" href="${DEMO}">Be om demo på e-post</a><a class="f-lenke" href="/">Til forsiden</a></p>
</div></noscript>
</section>
<section class="p-scene f-mork sim-js" id="prov" aria-labelledby="h-scene">
${marg('01')}
<div class="f-hode">${merke('01', 'Kontor og app')}<h2 id="h-scene"><span>Gjør noe på den ene.</span> <span>Se det på den andre.</span></h2>
<p class="p-bred">Til venstre kontoret, til høyre telefonen til den som er ute. Dra et kort i kalenderen, eller trykk Start på telefonen.</p>
<p class="p-smal">Bytt mellom kontoret og telefonen med knappene under. Trykk Start på telefonen, og se hva som skjer på kontoret.</p></div>
<div class="sim-styr">
<button type="button" class="knapp-merke" id="sim-spill">${i('spill')}<span>Vis meg en arbeidsdag</span></button>
<div class="sim-tekstfelt"><p id="sim-tekst" class="sim-tekst start" aria-live="polite"><b></b><span>Tar et halvt minutt. Dere kan ta over når som helst.</span></p><p id="sim-steg" class="sim-steg" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></p></div>
<button type="button" class="sim-lenke" id="sim-nytt">Start på nytt</button>
<p class="sim-varsel" id="sim-varsel" aria-hidden="true" hidden></p>
<div class="sim-faner" role="group" aria-label="Velg skjerm"><button type="button" data-enhet-knapp="pc" aria-pressed="false">${i('pc')}Kontoret</button><button type="button" data-enhet-knapp="tlf" aria-pressed="true">${i('dag')}Telefonen</button></div>
</div>
<div class="sim" id="sim" data-enhet="tlf">
<div class="sim-brett">
<figure class="sim-pc"><div class="pc" id="sim-pc" tabindex="-1" role="group" aria-label="Kontoret på PC">${P.pc}</div><figcaption class="etikett">Kontoret · PC</figcaption></figure>
<figure class="sim-tlf"><div class="tlf" id="sim-tlf" tabindex="-1" role="group" aria-label="Telefonen ute">${P.tlf}</div><figcaption class="etikett">Telefonen · <span data-folk>${std.folk}</span></figcaption></figure>
</div>
</div>
<p id="sim-status" class="sim-status" role="status">Ingenting er gjort ennå.</p>
<div class="p-styring">
<fieldset class="deler"><legend class="etikett">Slå deler av og på</legend><div>${P.DELER.map(bryter).join('')}</div><p class="p-liten">Alltid med: ${P.FAST.join(', ').toLowerCase()}.</p></fieldset>
<fieldset class="deler p-kb"><legend class="etikett">Kan bygges</legend><div>${P.BYGGES.map(bryter).join('')}</div><p class="p-liten">Finnes ikke ennå. Vi bygger det hvis dere trenger det.</p></fieldset>
<div class="p-kol"><fieldset class="rolle"><legend class="etikett">Vis som</legend><div><input type="radio" name="rolle" id="r-leder" value="leder" checked><label for="r-leder">Leder</label><input type="radio" name="rolle" id="r-montor" value="montor"><label for="r-montor" data-folk>${std.folk}</label><input type="radio" name="rolle" id="r-larling" value="larling"><label for="r-larling">Lærling</label></div><p class="p-liten" id="p-rolletekst">Lederen sitter på kontoret og ser alt. Telefonen ved siden av er den ${std.folk.toLowerCase()}en har med seg ut.</p></fieldset>
<fieldset class="p-valg p-ord"><legend class="etikett">Hva kaller dere det?</legend><div>${Object.entries(P.ORD).map(([id, o]) => radio('ord', id, o[0], id === std.ord)).join('')}</div></fieldset>
</div>
</div>
<p class="p-merknad">Dette er en forenklet prøveutgave med oppdiktede data, ikke selve verktøyet. Rollene er et eksempel: dere bestemmer selv hvem som ser hva.</p>
</section>
<section class="p-send sim-js" id="send" aria-labelledby="h-send">
${marg('02')}
${merke('02', 'Send oss dette oppsettet')}
<h2 id="h-send">Vil dere ha det slik?</h2>
<p class="f-kontakt-tekst">Knappen åpner e-postprogrammet deres med teksten under. Dere kan endre den, og ingenting sendes før dere selv trykker send.</p>
<pre class="p-brev" id="p-brev" tabindex="0" aria-label="Teksten som legges i e-posten">${e(P.brev)}</pre>
<p class="p-til etikett">Til: ${epost} · Emne: Demo</p>
<p class="f-klemme"><a class="knapp-merke f-stor" id="p-send" href="${mailto}">Send oss dette oppsettet</a></p>
</section>
</main>
`;
}
export const PROV_HODE = `<link rel="stylesheet" href="/prov/prov.css">
<script src="/prov/prov.js" defer></script>
<noscript><style>.sim-js{display:none!important}</style></noscript>`;
