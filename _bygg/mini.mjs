// Miniutgaven av verktøyet på forsiden (jobb 1463; lerret, nøytrale brytere og oppsett-felt fra jobb 1471). Virker uten skript: radioknapper, avkrysningsbokser og :has() i CSS.
// Firmaene er oppdiktet og heter «Eksempel …» (jobb 1477), så ingen kan tro det er ekte kunder.
// fargenavn vises i «Dette endrer seg» (ingen fargekoder i teksten).
export const FIRMA = [
  { id: 'std', farge: '#2c5d9e', fargenavn: 'Blå', navn: 'Standard', fag: 'startpakken', vis: 'Deres firma', ord: 'Jobb', flere: 'jobber', jobb: 'Montering', skjema: 'Sjekk&shy;liste', egen: '' },
  { id: 'ror', farge: '#0b6b74', fargenavn: 'Blågrønn', navn: 'Eksempel Rør', fag: 'rørlegger', vis: 'Eksempel Rør', ord: 'Oppdrag', flere: 'oppdrag', jobb: 'Bytte bereder', skjema: 'Trykk&shy;prøving', egen: 'Vaktliste' },
  { id: 'tre', farge: '#2e6a3b', fargenavn: 'Grønn', navn: 'Eksempel Bygg', fag: 'tømrer', vis: 'Eksempel Bygg', ord: 'Prosjekt', flere: 'prosjekter', jobb: 'Ny terrasse', skjema: 'Våtroms&shy;kontroll', egen: 'Kappliste' },
  { id: 'luft', farge: '#74c4f2', fargenavn: 'Lyseblå', navn: 'Eksempel Ventilasjon', fag: 'ventilasjon', vis: 'Eksempel Ventilasjon', ord: 'Serviceordre', flere: 'serviceordrer', jobb: 'Årsservice varmepumpe', skjema: 'Service&shy;rapport', egen: 'Service&shy;avtaler' },
];
export const MODULER = [['kal', 'Kalender'], ['kun', 'Kunder'], ['til', 'Tilbud'], ['skj', 'Skjema'], ['ai', 'AI'], ['pos', 'E-post']];
const PAA = ['kal', 'kun', 'til', 'skj'];
const hver = (felt, f = (x) => x) => FIRMA.filter((x) => x[felt]).map((x) => `<span data-f="${x.id}">${f(x[felt])}</span>`).join('');
const i = (id) => `<svg class="vt-i" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-${id}"/></svg>`;
const IKONER = `<svg width="0" height="0" class="vt-ikoner" aria-hidden="true"><defs>
<symbol id="i-dag" viewBox="0 0 24 24"><rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M11 18h2"/></symbol>
<symbol id="i-kal" viewBox="0 0 24 24"><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M8 3v4M16 3v4"/></symbol>
<symbol id="i-kun" viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.5"/><path d="M3 20c0-3.5 2.7-6 6-6s6 2.5 6 6M16 5.2a3.5 3.5 0 0 1 0 5.6M17.5 14.3c2 .8 3.5 2.9 3.5 5.7"/></symbol>
<symbol id="i-til" viewBox="0 0 24 24"><path d="M6 3h9l4 4v14H6zM15 3v4h4M9 12h7M9 16h5"/></symbol>
<symbol id="i-skj" viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="2"/><path d="m8 12 3 3 5-6"/></symbol>
<symbol id="i-ai" viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></symbol>
<symbol id="i-pos" viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 7 9-7"/></symbol>
<symbol id="i-egen" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/></symbol>
<symbol id="i-ror" viewBox="0 0 24 24"><path d="M7 4v7a6 6 0 0 0 6 6h7"/></symbol>
<symbol id="i-tre" viewBox="0 0 24 24"><path d="M6 4v14h14M6 12l6 6"/></symbol>
<symbol id="i-luft" viewBox="0 0 24 24"><path d="M3 9c3-3 6 3 9 0s6 3 9 0M3 15c3-3 6 3 9 0s6 3 9 0"/></symbol>
</defs></svg>`;
const flis = (m, ikon, etikett, tekst, merke = '') => `<div class="vt-flis m-${m}">${i(ikon)}<p><small>${etikett}</small><b>${tekst}</b></p>${merke}</div>`;

export const MINI = `${IKONER}<fieldset class="bytt"><legend class="etikett">Bytt firma</legend><div>
${FIRMA.map((x, n) => `<input type="radio" name="firma" id="f-${x.id}"${n ? '' : ' checked'}><label for="f-${x.id}"><b>${x.navn}</b><small>${x.fag}</small></label>`).join('\n')}
</div></fieldset>
<div class="vt-felt">
<p class="etikett vt-fane" aria-hidden="true"><span><i aria-hidden="true"></i>${hver('vis')}</span><span>Miniutgave</span></p>
<div class="vt" role="group" aria-label="Miniutgave av verktøyet, med eksempeldata">
<div class="vt-topp"><span class="vt-logo"><span data-f="std">DF</span>${FIRMA.slice(1).map((x) => `<svg data-f="${x.id}" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-${x.id}"/></svg>`).join('')}</span><b>${hver('vis')}</b><span class="vt-rolle"><span data-r="leder">Leder</span><span data-r="larling">Lærling</span></span></div>
<div class="vt-kropp">
<p class="vt-dag"><b>I dag</b><span>2 ${hver('flere')}</span></p>
<div class="vt-kort m-kal"><p class="vt-tid">08:30</p><p><small>${hver('ord')}</small><b>${hver('jobb')}</b></p><span class="vt-knapp">Fullfør ${hver('ord', (s) => s.toLowerCase())}</span></div>
<div class="vt-fliser">
${flis('kun', 'kun', 'Kunde', 'Bakken 5')}
${flis('skj', 'skj', 'Skjema', hver('skjema'))}
${flis('til', 'til', 'Tilbud', 'Godtatt')}
${flis('ai', 'ai', 'AI', 'Snakk inn notat')}
${flis('pos', 'pos', 'Forespørsler', '2 nye')}
${flis('egen', 'egen', 'Egen funksjon', hver('egen'))}
</div>
<p class="vt-tom">Alt er slått av.</p>
</div>
<div class="vt-meny"><span class="vt-aktiv">${i('dag')}Min dag</span><span class="m-kal">${i('kal')}Kalender</span><span class="m-kun">${i('kun')}Kunder</span><span class="m-til">${i('til')}Tilbud</span><span class="m-skj">${i('skj')}Skjema</span><span class="m-pos">${i('pos')}Innboks</span></div>
</div>
<div class="vt-styring">
<fieldset class="deler"><legend class="etikett">Slå deler av og på</legend><div>
${MODULER.map(([id, navn]) => `<label class="bryter"><input type="checkbox" role="switch" id="m-${id}"${PAA.includes(id) ? ' checked' : ''}><i aria-hidden="true"></i><span>${navn}</span></label>`).join('\n')}
</div></fieldset>
<fieldset class="rolle"><legend class="etikett">Vis som</legend><div>
<input type="radio" name="rolle" id="r-leder" checked><label for="r-leder">Leder</label>
<input type="radio" name="rolle" id="r-larling"><label for="r-larling">Lærling</label>
</div></fieldset>
</div>
<div class="oppsett">
<p class="etikett">Dette endrer seg</p>
<dl>
<div><dt>Firma</dt><dd>${hver('vis')}</dd></div>
<div><dt>Farge</dt><dd><i aria-hidden="true"></i>${hver('fargenavn')}</dd></div>
<div><dt>Ord</dt><dd>${hver('ord')}</dd></div>
<div><dt>Skjema</dt><dd>${hver('skjema', (s) => s.replace(/&shy;/g, ''))}</dd></div>
<div><dt>Deler</dt><dd>${MODULER.map(([id, navn]) => `<span class="d d-${id}">${navn}</span>`).join('')}<span class="d d-egen">${hver('egen', (s) => s.replace(/&shy;/g, ''))}</span><span class="d d-ingen">Ingen</span></dd></div>
<div><dt>Rolle</dt><dd><span data-r="leder">Leder</span><span data-r="larling">Lærling</span></dd></div>
</dl>
<p class="etikett vt-merknad">Eksempel. Firmaene er oppdiktet.</p>
</div>
</div>`;

// CSS-regler som følger av dataene over (så bygg og stilark ikke kan komme i utakt).
const S = '.f-skredder';
// Uten :has() (eldre nettlesere) vises Standard som leder, fast. Med :has() styrer radioknappene og bryterne.
export const MINI_CSS = [
  `${S}{--f:${FIRMA[0].farge}}`,
  `[data-f]:not([data-f=std]),[data-r=larling],.d-ingen{display:none}`,
  `@supports selector(:has(*)){`,
  `${S}:has(#f-std:not(:checked)) [data-f=std],${S}:has(#r-larling:checked) [data-r=leder]{display:none}`,
  FIRMA.slice(1).map((x) => `${S}:has(#f-${x.id}:checked) [data-f=${x.id}]`).join(',') + `,${S}:has(#r-larling:checked) [data-r=larling]{display:revert}`,
  MODULER.map(([id]) => `${S}:has(#m-${id}:not(:checked)) .m-${id}`).join(',') + `,${S}:has(#f-std:checked) .m-egen,${S}:has(#r-larling:checked) :is(.m-til,.m-pos,.m-kun){display:none}`,
  // Ingenting å vise: alle brytere av, eller lærling med bare deler lærlingen ikke ser.
  `${S}:not(:has(.bryter input:checked)) .m-egen,${S}:has(#r-larling:checked):not(:has(:is(#m-kal,#m-skj,#m-ai):checked)) .m-egen{display:none}`,
  `${S}:not(:has(.bryter input:checked)) .vt-tom,${S}:has(#r-larling:checked):not(:has(:is(#m-kal,#m-skj,#m-ai):checked)) .vt-tom{display:block}`,
  // Firmafargen og oppsett-feltet (delene som er slått på, uavhengig av rolle).
  FIRMA.slice(1).map((x) => `${S}:has(#f-${x.id}:checked){--f:${x.farge}}`).join(''),
  MODULER.map(([id]) => `${S}:has(#m-${id}:not(:checked)) .d-${id}`).join(',') + `{display:none}`,
  `${S}:not(:has(.bryter input:checked)) .d-ingen{display:inline-block}`,
  `${S}:not(:has(.bryter input:checked)) .d-egen{display:none}`,
  `}`,
].join('\n');
