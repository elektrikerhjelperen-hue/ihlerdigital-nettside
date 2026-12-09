// Ihler Digital – prøveutgaven på /prov/ (jobb 1480). Eget, lokalt skript uten rammeverk.
// Ingen sporing, ingen informasjonskapsler, ingen lagring, ingenting hentes eller sendes. Alt besøkeren skriver, blir i minnet på siden.
// Første del (data og tegning) er rene funksjoner: bygget kjører dem i Node for å legge startbildet rett i HTML-en.
(() => {
  'use strict';
  // ---- Data: alt er oppdiktet ---------------------------------------------------
  const FAG = {
    elektriker: { navn: 'Elektriker', ord: 'jobb', folk: 'Montør', farge: 'bla', skjema: 'Sluttkontroll',
      jobber: ['Bytte sikringsskap', 'Montere billader', 'Feilsøking på kjøkkenet', 'Nytt uttak i boden', 'Lys i garasjen', 'Bytte panelovner', 'Ny kurs til badet', 'Utelys ved inngangen', 'Flytte stikkontakter', 'Varmekabel i gangen', 'Lys på kjøkkenet', 'Ny kurs til verkstedet'],
      punkter: ['Målt og funnet i orden', 'Merking på plass', 'Bilde av ferdig arbeid'],
      varer: ['Kabel, 10 m', 'Stikkontakt, dobbel', 'Koblingsboks'],
      notat: 'Laderen er montert og prøvd. Kunden vil ha tilbud på lys i garasjen.', tilbud: ['Lys i garasjen, fire armaturer', 'Bryter ved døra'] },
    rorlegger: { navn: 'Rørlegger', ord: 'oppdrag', folk: 'Rørlegger', farge: 'blagronn', skjema: 'Trykkprøving',
      jobber: ['Bytte bereder', 'Nytt blandebatteri', 'Service på varmeanlegg', 'Lekkasje under vasken', 'Montere utekran', 'Bytte toalett', 'Ny dusjvegg', 'Tett avløp', 'Bytte sirkulasjonspumpe', 'Koble til oppvaskmaskin', 'Nytt servantskap', 'Bytte stoppekraner'],
      punkter: ['Trykkprøvd uten lekkasje', 'Stoppekran merket', 'Bilde av ferdig arbeid'],
      varer: ['Kuleventil', 'Rør, 3 m', 'Blandebatteri'],
      notat: 'Batteriet er byttet. Stoppekrana under vasken bør byttes ved neste besøk.', tilbud: ['Ny stoppekran', 'Bytte avløp under vasken'] },
    tomrer: { navn: 'Tømrer', ord: 'prosjekt', folk: 'Tømrer', farge: 'gronn', skjema: 'Egenkontroll',
      jobber: ['Ny terrasse', 'Bytte vindu', 'Etterisolere loft', 'Montere kjøkken', 'Ny ytterdør', 'Legge parkett', 'Ny lettvegg', 'Bytte kledning', 'Rekkverk på trapp', 'Montere garderobe', 'Ny bod', 'Bytte takrenner'],
      punkter: ['Mål kontrollert', 'Tetting rundt karm', 'Bilde av ferdig arbeid'],
      varer: ['Listverk, 4 m', 'Skruer, eske', 'Fugeskum'],
      notat: 'Vinduet er satt inn og tettet. Kunden vil ha pris på ny ytterdør.', tilbud: ['Ny ytterdør, ferdig montert', 'Listing innvendig'] },
    ventilasjon: { navn: 'Ventilasjon', ord: 'serviceordre', folk: 'Montør', farge: 'lysbla', skjema: 'Servicerapport',
      jobber: ['Årsservice varmepumpe', 'Bytte filter i aggregat', 'Innregulering', 'Montere avtrekk', 'Rens av kanaler', 'Bytte vifte', 'Ny varmepumpe', 'Feilsøking på aggregat', 'Montere kjøkkenhette', 'Måle luftmengder', 'Bytte spjeld', 'Service på kjøleanlegg'],
      punkter: ['Filter byttet', 'Luftmengde målt', 'Bilde av aggregatet'],
      varer: ['Filter, sett', 'Kanal, 1 m', 'Ventil'],
      notat: 'Filter er byttet og anlegget går fint. Neste service om ett år.', tilbud: ['Serviceavtale, årlig', 'Rens av kanaler'] },
    maler: { navn: 'Maler', ord: 'jobb', folk: 'Maler', farge: 'rod', skjema: 'Sluttbefaring',
      jobber: ['Male stue og gang', 'Sparkle og male tak', 'Tapetsere soverom', 'Beise fasade', 'Male kjøkkeninnredning', 'Male trapp', 'Lakke gulv', 'Male vinduer', 'Sparkle nye vegger', 'Male bad', 'Male kontor', 'Beise terrasse'],
      punkter: ['To strøk påført', 'Tildekking fjernet', 'Bilde av ferdig rom'],
      varer: ['Maling, 10 l', 'Sparkel', 'Maskeringstape'],
      notat: 'Taket har fått to strøk. Kunden vil ha pris på gangen også.', tilbud: ['Male gang, vegger og tak', 'Male listverk'] },
    annet: { navn: 'Annet', ord: 'jobb', folk: 'Fagarbeider', farge: 'grafitt', skjema: 'Sjekkliste',
      jobber: ['Montering hos kunde', 'Befaring', 'Årlig service', 'Reparasjon', 'Levering', 'Oppmåling', 'Vedlikehold', 'Utskifting', 'Kontroll', 'Ettersyn', 'Montering, trinn to', 'Service etter avtale'],
      punkter: ['Arbeidet er kontrollert', 'Ryddet etter oss', 'Bilde av ferdig arbeid'],
      varer: ['Deler', 'Festemateriell', 'Forbruksmateriell'],
      notat: 'Befaringen er gjort. Kunden vil ha tilbud på montering.', tilbud: ['Montering', 'Service etter ett år'] },
  };
  const FARGER = [['bla', 'Blå', '#2c5d9e'], ['blagronn', 'Blågrønn', '#0b6b74'], ['gronn', 'Grønn', '#2e6a3b'], ['rod', 'Rød', '#a8322d'], ['oransje', 'Oransje', '#d9661a'], ['gul', 'Gul', '#f2b705'], ['lysbla', 'Lyseblå', '#74c4f2'], ['grafitt', 'Grafitt', '#3a3f47']];
  const ORD = { jobb: ['Jobb', 'jobben', 'jobber'], oppdrag: ['Oppdrag', 'oppdraget', 'oppdrag'], prosjekt: ['Prosjekt', 'prosjektet', 'prosjekter'], serviceordre: ['Serviceordre', 'serviceordren', 'serviceordrer'] };
  // Deler som finnes i dag (kan slås av og på) og deler som kan bygges (finnes ikke ennå, merkes tydelig).
  const FAST = ['Kalender', 'Min dag', 'Kunder', 'Roller'];
  const DELER = [['tavle', 'Tavle', 1], ['tilbud', 'Tilbud', 1], ['skjema', 'Skjema', 1], ['vare', 'Materialliste', 1], ['regn', 'Tripletex', 0]];
  const BYGGES = [['post', 'E-post-innboks', 'Forespørsler fra kunder samlet på ett sted, med faste svar.'], ['ai', 'AI-utkast', 'Forslag til svar og tilbud. Dere ser over før noe sendes.'], ['minn', 'Påminnelser', 'Beskjed når det er tid for service eller oppfølging.']];
  const ROLLER = [['leder', 'Leder'], ['montor', ''], ['larling', 'Lærling']];
  const KUNDER = [['Enebolig', 'Eksempelveien 5'], ['Sameie', 'Eksempellia 2'], ['Kafé', 'Torggata 1'], ['Hytte', 'Fjellveien 14'], ['Verksted', 'Industriveien 8'], ['Barnehage', 'Skoleveien 3']];
  const DAGER = ['Man', 'Tir', 'Ons', 'Tor', 'Fre'], DAGNAVN = ['mandag', 'tirsdag', 'onsdag', 'torsdag', 'fredag'], IDAG = 2;
  const STATUS = { plan: 'Planlagt', gar: 'Pågår', ferdig: 'Ferdig' };
  const TIDER = ['08:00', '10:30', '13:00', '15:00'];

  const nyeJobber = () => [
    { id: 'j0', t: 1, k: 1, h: null, d: null, tid: '', status: 'plan' },
    { id: 'j1', t: 0, k: 0, h: 0, d: 2, tid: '08:00', status: 'ferdig', skjema: 'godkjent' },
    { id: 'j2', t: 2, k: 2, h: 0, d: 2, tid: '13:00', status: 'plan' },
    { id: 'j3', t: 3, k: 3, h: 1, d: 2, tid: '08:00', status: 'gar' },
    { id: 'j4', t: 4, k: 4, h: 1, d: 3, tid: '08:00', status: 'plan' },
    { id: 'j5', t: 5, k: 5, h: 2, d: 2, tid: '08:00', status: 'plan' },
    { id: 'j6', t: 6, k: 1, h: 0, d: 0, tid: '08:00', status: 'ferdig', skjema: 'godkjent' },
    { id: 'j7', t: 7, k: 3, h: 1, d: 1, tid: '10:30', status: 'ferdig', skjema: 'godkjent' },
    { id: 'j8', t: 8, k: 4, h: 0, d: 4, tid: '08:00', status: 'plan' },
    { id: 'j9', t: 9, k: 5, h: 2, d: 3, tid: '13:00', status: 'plan' },
  ].map((j) => ({ sjekk: j.status === 'ferdig' ? [1, 1, 1] : [0, 0, 0], varer: [], notat: '', skjema: '', regn: false, ...j }));
  const nyeTilbud = () => [{ id: 't1', t: 1, k: 1, status: 'godtatt', satt: true }, { id: 't2', t: 10, k: 2, status: 'sendt' }, { id: 't3', t: 11, k: 0, status: 'utkast' }];
  const nyTilstand = () => ({
    navn: '', fag: 'elektriker', farge: 'bla', egen: '', ord: '', rolle: 'leder',
    deler: Object.fromEntries([...DELER.map(([id, , pa]) => [id, !!pa]), ...BYGGES.map(([id]) => [id, false])]),
    pc: 'kal', tlf: 'dag', apen: '', kunde: 1, valgt: '', enhet: 'tlf', merk: '', skriver: null, diktat: null, nr: 10,
    jobber: nyeJobber(), tilbud: nyeTilbud(),
  });

  // ---- Rene hjelpere --------------------------------------------------------------
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const ikon = (id) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><use href="#p-${id}"/></svg>`;
  const ordFor = (S) => ORD[S.ord || FAG[S.fag].ord];
  const ordNokkel = (S) => S.ord || FAG[S.fag].ord;
  const folk = (S) => [FAG[S.fag].folk, FAG[S.fag].folk + ' 2', 'Lærling'];
  const eier = (S) => (S.rolle === 'larling' ? 2 : 0);
  const rolleNavn = (S, r = S.rolle) => (r === 'montor' ? FAG[S.fag].folk : ROLLER.find((x) => x[0] === r)[1]);
  const firmanavn = (S) => S.navn.trim() || 'Deres firma';
  const initialer = (S) => {
    const o = firmanavn(S).replace(/[^\p{L}\p{N}\s&-]/gu, '').split(/[\s&-]+/).filter((x) => x && !/^(as|asa|ans|da|og|sa)$/i.test(x));
    const b = o.length > 1 ? o[0][0] + o[1][0] : (o[0] || 'DF').slice(0, 2);
    return b.toUpperCase();
  };
  const tittel = (S, j) => FAG[S.fag].jobber[j.t % 12];
  const kunde = (k) => `${KUNDER[k][0]}, ${KUNDER[k][1]}`;
  const fargeAv = (S) => (S.farge === 'egen' ? ['egen', 'Egen farge', S.egen || '#2c5d9e'] : FARGER.find((x) => x[0] === S.farge));
  const pcMeny = (S) => {
    const d = S.deler, m = [['kal', 'Kalender', 'kal']];
    if (S.rolle !== 'larling') { if (d.tavle) m.push(['tavle', 'Tavle', 'tavle']); m.push(['kun', 'Kunder', 'kun']); }
    if (S.rolle === 'leder') {
      if (d.tilbud) m.push(['tilbud', 'Tilbud', 'til']);
      if (d.skjema) m.push(['skj', 'Skjema', 'skj']);
      for (const [id, n] of BYGGES) if (d[id]) m.push([id, n.replace('E-post-innboks', 'Innboks'), id, 1]);
    }
    return m;
  };
  const tlfMeny = (S) => [['dag', 'Min dag', 'dag'], ['uke', 'Kalender', 'kal'], ...(S.deler.skjema ? [['skj', 'Skjema', 'skj']] : [])];
  const levert = (S) => S.jobber.filter((j) => j.skjema === 'levert');
  const merkelapp = (S, j) => (j.skjema === 'godkjent' ? (j.regn ? 'Godkjent · til Tripletex' : 'Godkjent') : j.skjema === 'levert' ? 'Ferdig · til godkjenning' : STATUS[j.status]);
  const topp = (S, rolle) => `<span class="a-logo" aria-hidden="true">${esc(initialer(S))}</span><b class="a-firma">${esc(firmanavn(S))}</b><span class="a-rolle">${rolle}</span>`;

  // ---- Kontoret (PC) ----------------------------------------------------------------
  function kort(S, j, sted) {
    const kan = S.rolle === 'leder' && j.status === 'plan' && sted === 'kal';
    const inn = `<small>${j.tid || 'Ny'}</small><b>${tittel(S, j)}</b><span>${sted === 'kal' && j.h !== null ? KUNDER[j.k][1] : kunde(j.k)}</span>${j.status !== 'plan' && sted === 'kal' ? `<i class="a-merke">${STATUS[j.status]}</i>` : ''}`;
    const fl = `data-flip="pc-${sted}-${j.id}"`;
    return kan ? `<button type="button" class="kort s-${j.status}${S.valgt === j.id ? ' valgt' : ''}" data-id="${j.id}" data-k="kort-${j.id}" ${fl} aria-pressed="${S.valgt === j.id}">${inn}<span class="p-skjult">. ${j.h === null ? 'Ikke planlagt' : folk(S)[j.h] + ', ' + DAGNAVN[j.d]}. Trykk for å flytte.</span></button>`
      : `<div class="kort s-${j.status}" ${fl}>${inn}</div>`;
  }
  function pcKalender(S) {
    const o = ordFor(S), f = folk(S), leder = S.rolle === 'leder';
    const vent = S.jobber.filter((j) => j.h === null);
    const celle = (h, d) => {
      const js = S.jobber.filter((j) => j.h === h && j.d === d).sort((a, b) => a.tid.localeCompare(b.tid));
      const slipp = S.valgt && leder ? `<button type="button" class="k-slipp" data-slipp="${h},${d}" data-k="slipp-${h}-${d}" >Legg her<span class="p-skjult">: ${f[h]}, ${DAGNAVN[d]}</span></button>` : '';
      return `<div class="k-celle${d === IDAG ? ' idag' : ''}${h === eier(S) && d === IDAG ? ' mal' : ''} d${d}" data-h="${h}" data-d="${d}">${js.map((j) => kort(S, j, 'kal')).join('')}${slipp}</div>`;
    };
    return `<div class="a-hode"><h3>Kalender</h3><p>Denne uka</p></div>
${vent.length ? `<div class="k-vent"><p><b>Ikke planlagt</b>${leder ? `<span class="mus">Dra ${o[1]} til en dag, eller trykk på den.</span><span class="ber">Trykk på ${o[1]}, og så på en dag.</span>` : ''}</p><div>${vent.map((j) => kort(S, j, 'kal')).join('')}</div></div>` : ''}
<div class="k-gitter${S.valgt ? ' velger' : ''}"><div class="k-rad k-dager"><span></span>${DAGER.map((n, d) => `<span class="d${d}${d === IDAG ? ' idag' : ''}">${n}${d === IDAG ? ' · i dag' : ''}</span>`).join('')}</div>
${f.map((n, h) => `<div class="k-rad"><span class="k-hvem"><i class="h${h}"></i>${n}</span>${DAGER.map((_, d) => celle(h, d)).join('')}</div>`).join('\n')}</div>
${leder ? '' : `<p class="a-note">${rolleNavn(S)} ser kalenderen, men flytter ikke ${o[2]}.</p>`}`;
  }
  function pcTavle(S) {
    const o = ordFor(S), f = folk(S);
    const js = S.jobber.filter((j) => j.d === IDAG);
    return `<div class="a-hode"><h3>Tavle</h3><p>I dag</p></div><div class="tavle">${['plan', 'gar', 'ferdig'].map((s) => {
      const liste = js.filter((j) => j.status === s);
      return `<div class="t-kol"><p class="t-kolnavn">${STATUS[s]} <span>${liste.length}</span></p>${liste.map((j) => `<div class="kort s-${j.status}" data-flip="pc-tavle-${j.id}"><small>${j.tid} · ${f[j.h]}</small><b>${tittel(S, j)}</b><span>${kunde(j.k)}</span>${j.skjema ? `<i class="a-merke${j.skjema === 'godkjent' ? ' ok' : ''}">${j.skjema === 'godkjent' ? (j.regn ? 'Godkjent · til Tripletex' : 'Godkjent') : 'Skjema til godkjenning'}</i>` : ''}</div>`).join('') || `<p class="a-tomt">Ingen ${o[2]}</p>`}</div>`;
    }).join('')}</div>`;
  }
  function pcKunder(S) {
    const o = ordFor(S), f = folk(S), k = S.kunde;
    const js = S.jobber.filter((j) => j.k === k), notater = js.filter((j) => j.notat);
    return `<div class="a-hode"><h3>Kunder</h3><p>${KUNDER.length} kunder</p></div><div class="kunder"><ul class="ku-liste">${KUNDER.map((x, i) => `<li><button type="button" data-kunde="${i}" data-k="kunde-${i}"${i === k ? ' aria-current="true"' : ''}><b>${x[0]}</b><span>${x[1]}</span></button></li>`).join('')}</ul>
<div class="ku-kort" data-flip="pc-kunde"><h4>${KUNDER[k][0]}</h4><p>${KUNDER[k][1]}, 0000 Eksempelby</p>
<h5>${o[0]} denne uka</h5>${js.length ? `<ul>${js.map((j) => `<li><b>${tittel(S, j)}</b><span>${j.h === null ? 'Ikke planlagt' : `${DAGNAVN[j.d]} ${j.tid} · ${f[j.h]} · ${merkelapp(S, j)}`}</span></li>`).join('')}</ul>` : `<p class="a-tomt">Ingen ${o[2]} denne uka</p>`}
<h5>Notater</h5>${notater.length ? `<ul>${notater.map((j) => `<li data-flip="pc-notat-${j.id}"><b>${esc(j.notat)}</b><span>Snakket inn av ${f[j.h]} · ${tittel(S, j)}</span></li>`).join('')}</ul>` : '<p class="a-tomt">Ingen notater ennå. Snakk inn et notat på telefonen.</p>'}</div></div>`;
  }
  function pcTilbud(S) {
    const F = FAG[S.fag];
    const rad = (t) => {
      const linjer = t.linjer ? `<ul class="ti-linjer">${t.linjer.map((l) => `<li>${l}</li>`).join('')}</ul>` : '';
      const knapp = t.status === 'sendt' ? `<button type="button" class="b-l" data-gjor="godta" data-id="${t.id}" data-k="ti-${t.id}">Kunden godtar</button>`
        : t.status === 'godtatt' && !t.satt ? `<button type="button" class="b-f" data-gjor="sett" data-id="${t.id}" data-k="ti-${t.id}">Sett i kalenderen</button>`
        : t.status === 'utkast' ? `<button type="button" class="b-l" data-gjor="sendtilbud" data-id="${t.id}" data-k="ti-${t.id}">Send til kunden</button>` : '';
      return `<li class="ti s-${t.status}" data-flip="pc-ti-${t.id}"><div><b>${t.tale ? 'Tilbud snakket inn' : F.jobber[t.t % 12]}</b><span>${kunde(t.k)}</span>${linjer}</div><i class="a-merke${t.status === 'godtatt' ? ' ok' : ''}">${{ utkast: 'Utkast', sendt: 'Sendt', godtatt: t.satt ? 'Godtatt · i kalenderen' : 'Godtatt' }[t.status]}</i>${knapp}</li>`;
    };
    const dikt = S.diktat ? `<div class="ti-tale" aria-live="off"><p class="a-liten">Eksempel på tale</p><p data-diktat>${esc(S.diktat.tekst.slice(0, S.diktat.n))}</p></div>` : '';
    return `<div class="a-hode"><h3>Tilbud</h3><button type="button" class="b-f" data-gjor="diktat" data-k="diktat"${S.diktat ? ' disabled' : ''}>${ikon('mik')}Snakk inn tilbud</button></div>${dikt}
<ul class="ti-liste">${S.tilbud.map(rad).join('')}</ul><p class="a-note">Prisene kommer fra deres egen prisliste. Her er de tatt bort.</p>`;
  }
  function pcSkjema(S) {
    const F = FAG[S.fag], f = folk(S);
    const ett = (j) => `<li class="sk" data-flip="pc-sk-${j.id}"><div><p><b>${F.skjema}</b><span>${tittel(S, j)} · ${kunde(j.k)} · levert av ${f[j.h]}</span></p>
<ul class="sk-punkter">${F.punkter.map((p) => `<li>${ikon('hake')}${p}</li>`).join('')}</ul>
${j.varer.length && S.deler.vare ? `<p class="sk-ekstra"><b>Materialer</b> ${j.varer.map((v) => F.varer[v]).join(', ')}</p>` : ''}${j.notat ? `<p class="sk-ekstra"><b>Notat</b> ${esc(j.notat)}</p>` : ''}</div>
${j.skjema === 'levert' && S.deler.regn ? '<p class="sk-ekstra"><b>Tripletex</b> Blir ordre i Tripletex når skjemaet er godkjent.</p>' : ''}${j.skjema === 'levert' ? `<button type="button" class="b-f" data-gjor="godkjenn" data-id="${j.id}" data-k="godkjenn-${j.id}">Godkjenn</button>` : `<i class="a-merke ok">${j.regn ? 'Godkjent · ordre til Tripletex' : 'Godkjent'}</i>`}</li>`;
    const til = levert(S), ok = S.jobber.filter((j) => j.skjema === 'godkjent' && j.d === IDAG);
    return `<div class="a-hode"><h3>Skjema</h3><p>${til.length} til godkjenning</p></div>
${til.length ? `<ul class="sk-liste">${til.map(ett).join('')}</ul>` : '<p class="a-tomt stor">Ingenting venter. Fullfør en jobb på telefonen, så kommer skjemaet hit.</p>'.replace('en jobb', { jobb: 'en jobb', oppdrag: 'et oppdrag', prosjekt: 'et prosjekt', serviceordre: 'en serviceordre' }[ordNokkel(S)])}
${ok.length ? `<h4 class="a-under">Godkjent i dag</h4><ul class="sk-liste">${ok.map(ett).join('')}</ul>` : ''}`;
  }
  function pcBygges(S, id) {
    const [, navn, hva] = BYGGES.find((x) => x[0] === id);
    return `<div class="a-hode"><h3>${navn}</h3><i class="a-merke kb">Kan bygges</i></div><div class="bygges"><div class="by-skisse" aria-hidden="true"><span></span><span></span><span></span></div><p><b>Finnes ikke ennå.</b> ${hva} Vi bygger det hvis dere trenger det.</p></div>`;
  }
  function tegnPc(S) {
    const meny = pcMeny(S), vis = meny.some((m) => m[0] === S.pc) ? S.pc : 'kal';
    const n = levert(S).length;
    const flate = vis === 'kal' ? pcKalender(S) : vis === 'tavle' ? pcTavle(S) : vis === 'kun' ? pcKunder(S) : vis === 'tilbud' ? pcTilbud(S) : vis === 'skj' ? pcSkjema(S) : pcBygges(S, vis);
    return `<div class="a-topp">${topp(S, rolleNavn(S)).replace('<span class="a-rolle">', S.deler.regn && S.rolle === 'leder' ? '<span class="a-kob">Koblet til Tripletex</span><span class="a-rolle">' : '<span class="a-rolle">')}</div><div class="a-kropp"><nav class="a-meny" aria-label="Meny på kontoret">${meny.map(([id, navn, ik, kb]) => `<button type="button" data-pc="${id}" data-k="pc-${id}"${id === vis ? ' aria-current="page"' : ''}${kb ? ' class="kb"' : ''}>${ikon(kb ? 'pluss' : ik)}<span>${navn}</span>${id === 'skj' && n ? `<b class="a-tall" aria-label="${n} til godkjenning">${n}</b>` : ''}${kb ? '<small>Kan bygges</small>' : ''}</button>`).join('')}</nav>
<div class="a-flate" data-vis="${vis}">${flate}</div></div>`;
  }

  // ---- Telefonen --------------------------------------------------------------------
  function tlfJobbkort(S, j, medDag) {
    const o = ordFor(S);
    const knapp = j.status === 'plan' ? (j.d === IDAG ? `<button type="button" class="b-f" data-gjor="start" data-id="${j.id}" data-k="prim-${j.id}">Start ${o[1]}</button>` : '')
      : j.status === 'gar' ? `<button type="button" class="b-f" data-gjor="ferdig" data-id="${j.id}" data-k="prim-${j.id}">Fullfør ${o[1]}</button>` : '';
    return `<article class="tj s-${j.status}${j.skjema === 'godkjent' ? ' godkjent' : ''}" data-flip="t-${j.id}"><p class="tj-tid"><b>${medDag ? DAGER[j.d] + ' ' : ''}${j.tid}</b><i class="a-merke${j.skjema === 'godkjent' ? ' ok' : ''}">${merkelapp(S, j).replace(' · til Tripletex', '')}</i></p><h4>${tittel(S, j)}</h4><p class="tj-kunde">${ikon('sted')}${kunde(j.k)}</p>
<div class="tj-rad">${knapp}<button type="button" class="b-l" data-apne="${j.id}" data-k="apne-${j.id}" aria-label="Åpne ${tittel(S, j)}">Åpne</button></div></article>`;
  }
  function tlfDag(S) {
    const o = ordFor(S), js = S.jobber.filter((j) => j.h === eier(S) && j.d === IDAG).sort((a, b) => a.tid.localeCompare(b.tid));
    return `<div class="t-hei"><small>Onsdag</small><h3>Min dag</h3><span>${js.length} ${js.length === 1 ? o[0].toLowerCase() : o[2]}</span></div>${js.map((j) => tlfJobbkort(S, j)).join('') || `<p class="a-tomt stor">Ingen ${o[2]} i dag.</p>`}`;
  }
  function tlfUke(S) {
    const o = ordFor(S), mine = S.jobber.filter((j) => j.h === eier(S));
    return `<div class="t-hei liten"><h3>Kalender</h3><span>Denne uka</span></div>${DAGER.map((_, d) => {
      const js = mine.filter((j) => j.d === d).sort((a, b) => a.tid.localeCompare(b.tid));
      return `<h4 class="t-dagnavn${d === IDAG ? ' idag' : ''}">${DAGNAVN[d]}${d === IDAG ? ' · i dag' : ''}</h4>${js.map((j) => `<button type="button" class="tu s-${j.status}" data-apne="${j.id}" data-k="uke-${j.id}" data-flip="t-${j.id}"><small>${j.tid}</small><b>${tittel(S, j)}</b><span>${kunde(j.k)}</span></button>`).join('') || `<p class="a-tomt">Ingen ${o[2]}</p>`}`;
    }).join('')}`;
  }
  function tlfJobb(S, j) {
    const F = FAG[S.fag], o = ordFor(S), larling = S.rolle === 'larling', las = j.status === 'ferdig';
    const skriver = S.skriver && S.skriver.id === j.id;
    const sjekk = S.deler.skjema ? `<section class="t-del${S.merk === 'sjekk' ? ' mangler' : ''}"><h4>${F.skjema} <span>${j.sjekk.filter(Boolean).length} av 3</span></h4>${F.punkter.map((p, i) => `<label class="t-punkt"><input type="checkbox" data-punkt="${j.id},${i}" data-k="punkt-${i}"${j.sjekk[i] ? ' checked' : ''}${las || j.status === 'plan' ? ' disabled' : ''}><i aria-hidden="true">${ikon('hake')}</i><span>${p}</span></label>`).join('')}${j.status === 'plan' ? `<p class="a-liten">Start ${o[1]} for å fylle ut.</p>` : ''}</section>` : '';
    const varer = S.deler.vare && !larling ? `<section class="t-del"><h4>Materialliste <span>${j.varer.length}</span></h4>${j.varer.length ? `<ul class="t-varer">${j.varer.map((v) => `<li>${F.varer[v]}</li>`).join('')}</ul>` : ''}${las ? '' : `<p class="t-chips">${F.varer.map((v, i) => `<button type="button" class="b-l" data-vare="${j.id},${i}" data-k="vare-${i}"${j.varer.includes(i) ? ' disabled' : ''}>+ ${v}</button>`).join('')}</p>`}</section>` : '';
    const notat = `<section class="t-del"><h4>Notat</h4>${j.notat || skriver ? `<p class="t-notat" data-skriver>${esc(skriver ? S.skriver.tekst.slice(0, S.skriver.n) : j.notat)}</p><p class="a-liten">Eksempel. I verktøyet står det dere selv sier.</p>` : `<button type="button" class="b-l bred" data-gjor="notat" data-id="${j.id}" data-k="notat">${ikon('mik')}Snakk inn notat</button>`}</section>`;
    const knapp = j.status === 'plan' ? (j.d === IDAG ? `<button type="button" class="b-f bred" data-gjor="start" data-id="${j.id}" data-k="prim-${j.id}">Start ${o[1]}</button>` : `<p class="a-liten">${o[0]} er planlagt ${DAGNAVN[j.d]}.</p>`)
      : j.status === 'gar' ? `<button type="button" class="b-f bred" data-gjor="ferdig" data-id="${j.id}" data-k="prim-${j.id}">Fullfør ${o[1]}</button>`
      : `<p class="t-levert${j.skjema === 'godkjent' ? ' ok' : ''}" data-flip="t-${j.id}">${ikon('hake')}${j.skjema === 'godkjent' ? 'Godkjent av kontoret' : j.skjema === 'levert' ? 'Levert. Venter på godkjenning.' : 'Ferdig'}</p>`;
    return `<button type="button" class="t-tilbake" data-tlf="${j.d === IDAG ? 'dag' : 'uke'}" data-k="tilbake">‹ ${j.d === IDAG ? 'Min dag' : 'Kalender'}</button><div class="t-jobbhode"><p class="tj-tid"><b>${j.tid}</b><i class="a-merke">${STATUS[j.status]}</i></p><h3>${tittel(S, j)}</h3><p class="tj-kunde">${ikon('sted')}${kunde(j.k)}</p></div>${sjekk}${varer}${notat}<div class="t-bunn">${knapp}</div>`;
  }
  function tlfSkjema(S) {
    const F = FAG[S.fag], js = S.jobber.filter((j) => j.h === eier(S) && j.skjema);
    return `<div class="t-hei liten"><h3>Skjema</h3><span>${F.skjema}</span></div>${js.map((j) => `<button type="button" class="tu s-ferdig${j.skjema === 'godkjent' ? ' godkjent' : ''}" data-apne="${j.id}" data-k="skj-${j.id}" data-flip="t-${j.id}"><small>${DAGNAVN[j.d]} ${j.tid}</small><b>${tittel(S, j)}</b><span>${j.skjema === 'godkjent' ? 'Godkjent av kontoret' : 'Levert. Venter på godkjenning.'}</span></button>`).join('') || '<p class="a-tomt stor">Ingen skjema levert ennå.</p>'}`;
  }
  function tegnTlf(S) {
    const meny = tlfMeny(S), j = S.tlf === 'jobb' && S.jobber.find((x) => x.id === S.apen && x.h === eier(S));
    const vis = j ? 'jobb' : meny.some((m) => m[0] === S.tlf) ? S.tlf : 'dag';
    const aktiv = j ? (j.d === IDAG ? 'dag' : 'uke') : vis;
    return `<div class="a-topp">${topp(S, rolleNavn(S, S.rolle === 'larling' ? 'larling' : 'montor'))}</div><div class="t-kropp" data-vis="${vis}">${vis === 'jobb' ? tlfJobb(S, j) : vis === 'uke' ? tlfUke(S) : vis === 'skj' ? tlfSkjema(S) : tlfDag(S)}</div>
<nav class="t-meny" aria-label="Meny på telefonen">${meny.map(([id, navn, ik]) => `<button type="button" data-tlf="${id}" data-k="tlf-${id}"${id === aktiv ? ' aria-current="page"' : ''}>${ikon(ik)}<span>${navn}</span></button>`).join('')}</nav>`;
  }

  // ---- Teksten til e-posten: bare det besøkeren selv har valgt ------------------------
  function brev(S) {
    const pa = [...FAST.filter((x) => x !== 'Roller'), ...DELER.filter(([id]) => S.deler[id]).map((x) => x[1])];
    const bygg = BYGGES.filter(([id]) => S.deler[id]).map((x) => x[1]);
    const f = fargeAv(S);
    return ['Hei!', '', 'Vi har prøvd prøveutgaven på ihlerdigital.no og vil gjerne ha en demo med dette oppsettet:', '',
      'Firma: ' + (S.navn.trim() || '(skriv firmanavnet her)'), 'Fag: ' + FAG[S.fag].navn, 'Farge: ' + (f[0] === 'egen' ? 'egen farge, ' + f[2] : f[1]),
      'Vi sier: ' + ordFor(S)[0].toLowerCase(), 'Deler: ' + pa.join(', '), ...(bygg.length ? ['Vil gjerne ha bygget: ' + bygg.join(', ')] : []), '', 'Hilsen', ''].join('\n');
  }

  if (typeof document === 'undefined') {
    const S = nyTilstand();
    globalThis.PROV = { FAG, FARGER, ORD, FAST, DELER, BYGGES, pc: tegnPc(S), tlf: tegnTlf(S), brev: brev(S), nyTilstand, tegnPc, tegnTlf, brevFn: brev };
    return;
  }

  // ==== Nettleseren ====================================================================
  const d = document, $ = (s, e = d) => e.querySelector(s), $$ = (s, e = d) => [...e.querySelectorAll(s)];
  const scene = $('#sim'), felt = $('#prov'); if (!scene) return;
  const pc = $('#sim-pc'), tlf = $('#sim-tlf'), statusEl = $('#sim-status'), tekstEl = $('#sim-tekst'), spillKnapp = $('#sim-spill');
  const rolig = matchMedia('(prefers-reduced-motion: reduce)'), smal = matchMedia('(max-width: 899px)');
  const S = nyTilstand();
  const jobb = (id) => S.jobber.find((j) => j.id === id);
  const rot = d.documentElement, lag = $('.prov');
  let tur = 0, spiller = false;
  const ventere = new Set(); // ventinger som går nå, så de kan avbrytes samlet

  // ---- Farger: tekst på firmafargen og firmafargen som tekst skal alltid kunne leses ----
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const lum = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const kontrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const bland = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
  const hex = (c) => '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
  function settFarge() {
    const f = rgb(fargeAv(S)[2]), hvit = [255, 255, 255], sort = [20, 22, 26];
    const lesbar = (bunn, mot) => { let c = f; for (let t = 0; t <= 1 && kontrast(c, bland(bunn, f, 0.16)) < 4.6; t += 0.05) c = bland(f, mot, t); return hex(c); };
    const st = $('.prov').style;
    st.setProperty('--f', hex(f));
    st.setProperty('--fp', kontrast(f, hvit) >= kontrast(f, sort) ? '#fff' : '#14161a');
    st.setProperty('--ft-l', lesbar(hvit, sort));
    st.setProperty('--ft-m', lesbar([31, 35, 39], hvit));
  }

  // ---- Tegn alt på nytt. Fokus og rulling beholdes, og kort som har flyttet seg, glir på plass. ----
  function tegn() {
    const flipp = new Map();
    if (!rolig.matches) for (const e of $$('[data-flip]', scene)) if (e.offsetParent) flipp.set(e.dataset.flip, e.getBoundingClientRect());
    const akt = d.activeElement, iPc = pc.contains(akt), iTlf = tlf.contains(akt), nokkel = (iPc || iTlf) && akt.closest('[data-k]')?.dataset.k;
    const rull = [['.a-flate', pc], ['.t-kropp', tlf]].map(([s, e]) => { const x = $(s, e); return x ? [x.dataset.vis, x.scrollTop, x.scrollLeft] : []; });
    pc.innerHTML = tegnPc(S); tlf.innerHTML = tegnTlf(S);
    [['.a-flate', pc], ['.t-kropp', tlf]].forEach(([s, e], i) => { const x = $(s, e); if (x && x.dataset.vis === rull[i][0]) { x.scrollTop = rull[i][1]; x.scrollLeft = rull[i][2]; } });
    if (iPc || iTlf) { const ny = nokkel && $(`[data-k="${nokkel}"]`, iPc ? pc : tlf); (ny && !ny.disabled ? ny : iPc ? pc : tlf).focus({ preventScroll: true }); }
    for (const e of $$('[data-flip]', scene)) {
      const f = flipp.get(e.dataset.flip); if (!f || !e.offsetParent) continue;
      const n = e.getBoundingClientRect(), dx = f.left - n.left, dy = f.top - n.top;
      if (Math.abs(dx) + Math.abs(dy) > 3 && Math.abs(dx) + Math.abs(dy) < 900) e.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: 'none' }], { duration: 480, easing: 'cubic-bezier(.3,.7,.2,1)' });
    }
    scene.dataset.enhet = S.enhet;
    $$('[data-enhet-knapp]').forEach((b) => { const pa = b.dataset.enhetKnapp === S.enhet; b.setAttribute('aria-pressed', pa); b.classList.toggle('ny', S.nyPa === b.dataset.enhetKnapp && !pa); });
  }
  function tegnOppsett() {
    const F = FAG[S.fag], o = ordFor(S);
    $('#p-navn').textContent = firmanavn(S);
    settFarge();
    for (const r of $$('input[name=ord]')) r.checked = r.value === ordNokkel(S);
    for (const r of $$('input[name=farge]')) r.checked = r.value === S.farge;
    $('.p-egen').classList.toggle('valgt', S.farge === 'egen');
    $$('[data-folk]').forEach((e) => { e.textContent = F.folk; });
    $$('[data-ord-flere]').forEach((e) => { e.textContent = o[2]; });
    $('#p-rolletekst').textContent = {
      leder: `Lederen sitter på kontoret og ser alt. Telefonen ved siden av er den ${F.folk.toLowerCase()}en har med seg ut.`,
      montor: `${F.folk}en ser kalender${S.deler.tavle ? ', tavle' : ''} og kunder på kontoret, men flytter ikke ${o[2]} og ser ikke tilbud.`,
      larling: `Lærlingen ser bare kalenderen på kontoret. På telefonen står egne ${o[2]}${S.deler.skjema ? ' og skjema' : ''}, uten materialliste.`,
    }[S.rolle];
    const t = brev(S);
    $('#p-brev').textContent = t;
    $('#p-send').href = 'mailto:support@ihlerdigital.no?subject=Demo&body=' + encodeURIComponent(t).replace(/%0A/g, '%0D%0A');
  }
  const alt = () => { tegnOppsett(); tegn(); };
  const varsel = $('#sim-varsel');
  const si = (t) => { statusEl.textContent = t; varsel.textContent = t; varsel.hidden = !t; };

  // ---- Budet: en liten lapp som går fra den ene skjermen til den andre, så øyet kan følge den ----
  const midt = (r) => [r.left + r.width / 2, r.top + r.height / 2];
  const vent = (ms, min = tur) => new Promise((ok, nei) => {
    const v = { nei, t: setTimeout(() => { ventere.delete(v); (min === tur ? ok() : nei(new Error('stopp'))); }, ms) };
    ventere.add(v);
  });
  // Avbryter alt som går av seg selv: avspilling, skriving av notat og tilbud.
  function avbryt() {
    tur++;
    for (const v of ventere) { clearTimeout(v.t); v.nei(new Error('stopp')); }
    ventere.clear(); S.skriver = null; S.diktat = null;
  }
  function land(mal) {
    if (!mal) return;
    mal.classList.remove('kommer'); mal.classList.add('landet');
    setTimeout(() => mal.classList.remove('landet'), 1800);
  }
  async function synk(til, fra, malSel, melding, lapp) {
    si(melding);
    const skjult = smal.matches && S.enhet !== til;
    const finn = () => $(malSel, til === 'pc' ? pc : tlf);
    if (skjult) { S.nyPa = til; S.nyMal = malSel; }
    let mal = skjult ? $(`[data-enhet-knapp="${til}"]`) : finn();
    if (rolig.matches || !fra || !mal) { if (!skjult) land(finn()); tegnFaner(); return; }
    if (!skjult) mal.classList.add('kommer');
    const [x0, y0] = midt(fra), bud = d.createElement('div');
    bud.className = 'sim-bud'; bud.setAttribute('aria-hidden', 'true');
    bud.innerHTML = `<i></i><span>${esc(lapp)}</span>`;
    lag.append(bud);
    const b = bud.getBoundingClientRect(), [x1, y1] = midt(mal.getBoundingClientRect());
    const p = (x, y, s = 1) => `translate(${x - b.width / 2}px,${y - b.height / 2}px) scale(${s})`;
    const loft = Math.min(70, Math.abs(x1 - x0) * 0.18 + 24);
    try {
      await bud.animate([{ transform: p(x0, y0, 0.6), opacity: 0 }, { transform: p(x0, y0), opacity: 1, offset: 0.12 }, { transform: p((x0 + x1) / 2, (y0 + y1) / 2 - loft, 1.06), opacity: 1, offset: 0.55 }, { transform: p(x1, y1), opacity: 1, offset: 0.9 }, { transform: p(x1, y1, 0.7), opacity: 0 }], { duration: 1150, easing: 'cubic-bezier(.45,0,.25,1)' }).finished;
    } catch { /* avbrutt */ }
    bud.remove();
    if (skjult) tegnFaner(); else land(finn() || mal);
  }
  const tegnFaner = () => $$('[data-enhet-knapp]').forEach((b) => b.classList.toggle('ny', S.nyPa === b.dataset.enhetKnapp && S.enhet !== b.dataset.enhetKnapp));
  function visEnhet(e) {
    if (S.enhet === e) return;
    S.enhet = e; tegn();
    if (S.nyPa === e) { const m = $(S.nyMal, e === 'pc' ? pc : tlf); S.nyPa = ''; tegnFaner(); land(m); }
  }
  const flate = (e, sel) => { const x = $(sel, e); return x && x.offsetParent ? x.getBoundingClientRect() : e.getBoundingClientRect(); };

  // ---- Handlingene -------------------------------------------------------------------
  function flytt(id, h, dag, fra, behold) {
    const j = jobb(id), o = ordFor(S), f = folk(S);
    if (!j || j.status !== 'plan' || S.rolle !== 'leder') return;
    const var_ = j.h;
    if (j.h === h && j.d === dag) { S.valgt = behold ? id : ''; tegn(); return; }
    fra = fra || flate(pc, `[data-id="${id}"]`);
    const opptatt = S.jobber.filter((x) => x !== j && x.h === h && x.d === dag).map((x) => x.tid);
    Object.assign(j, { h, d: dag, tid: TIDER.find((t) => !opptatt.includes(t)) || '15:30' });
    S.valgt = behold ? id : '';
    const hvor = `${f[h]}, ${DAGNAVN[dag]} ${j.tid}`;
    if (h === eier(S)) {
      S.tlf = dag === IDAG ? 'dag' : 'uke'; S.apen = ''; tegn();
      return synk('tlf', fra, `[data-flip="t-${id}"]`, `${tittel(S, j)} er lagt på ${hvor}. Den står nå på telefonen.`, tittel(S, j));
    }
    tegn();
    si(var_ === eier(S) ? `${tittel(S, j)} er flyttet til ${hvor}, og er borte fra denne telefonen.` : `${tittel(S, j)} er lagt på ${hvor}. ${f[h]} får ${o[1]} på sin telefon.`);
  }
  function tilKontor(j, fra, melding, lapp) {
    // Kontoret viser det som skjedde: tavla hvis den er med, ellers kalenderen.
    if (!['kal', 'tavle'].includes(S.pc) || (S.pc === 'kal' && S.deler.tavle && S.rolle !== 'larling')) S.pc = S.deler.tavle && S.rolle !== 'larling' ? 'tavle' : 'kal';
    tegn();
    return synk('pc', fra, `[data-flip="pc-${S.pc}-${j.id}"]`, melding, lapp);
  }
  function start(id, fra) {
    const j = jobb(id); if (!j || j.status !== 'plan') return;
    j.status = 'gar'; S.sperr = Date.now() + 700; // et dobbelttrykk på Start skal ikke bli til Fullfør
    return tilKontor(j, fra, `${tittel(S, j)} er startet. Kontoret ser at den pågår.`, 'Startet');
  }
  function ferdig(id, fra) {
    const j = jobb(id), F = FAG[S.fag]; if (!j || j.status !== 'gar') return;
    if (S.deler.skjema && j.sjekk.some((x) => !x)) {
      S.tlf = 'jobb'; S.apen = id; S.merk = 'sjekk'; tegn();
      si(`Kryss av de tre punktene i ${F.skjema.toLowerCase()} først.`);
      $('.t-del.mangler', tlf)?.scrollIntoView({ block: 'nearest', behavior: rolig.matches ? 'auto' : 'smooth' });
      setTimeout(() => { S.merk = ''; $('.t-del.mangler', tlf)?.classList.remove('mangler'); }, 1600);
      return;
    }
    j.status = 'ferdig'; j.skjema = S.deler.skjema ? 'levert' : '';
    return tilKontor(j, fra, S.deler.skjema ? `${tittel(S, j)} er fullført. ${F.skjema} ligger til godkjenning på kontoret.` : `${tittel(S, j)} er fullført. Kontoret ser det med en gang.`, S.deler.skjema ? F.skjema : 'Fullført');
  }
  function godkjenn(id, fra) {
    const j = jobb(id); if (!j || j.skjema !== 'levert') return;
    j.skjema = 'godkjent'; j.regn = S.deler.regn;
    if (j.h === eier(S) && S.tlf !== 'skj') { S.tlf = j.d === IDAG ? 'dag' : 'uke'; S.apen = ''; }
    tegn();
    const m = `${FAG[S.fag].skjema} er godkjent.${j.regn ? ' I verktøyet går ordren nå til Tripletex.' : ''}`;
    if (j.h !== eier(S)) return si(m);
    return synk('tlf', fra, `[data-flip="t-${id}"]`, m + ` ${rolleNavn(S, 'montor')}en ser det på telefonen.`, 'Godkjent');
  }
  // Skriver teksten tegn for tegn, som når tale blir til tekst. Selve teksten er et eksempel.
  // Svarer true når hele teksten er skrevet, false hvis det ble avbrutt (ny start, stopp).
  function skriv(felt, sel) {
    const min = tur;
    return new Promise((ok) => {
      const steg = () => {
        const s = S[felt]; if (!s || min !== tur) return ok(false);
        s.n = rolig.matches ? s.tekst.length : Math.min(s.tekst.length, s.n + 2);
        const e = $(sel); if (e) e.textContent = s.tekst.slice(0, s.n);
        if (s.n >= s.tekst.length) { S[felt] = null; return ok(true); }
        vent(34, min).then(steg, () => ok(false));
      };
      steg();
    });
  }
  function notat(id, fra) {
    const j = jobb(id); if (!j || j.notat || S.skriver) return;
    S.skriver = { id, n: 0, tekst: FAG[S.fag].notat }; tegn();
    return skriv('skriver', '[data-skriver]').then((heil) => {
      if (!heil) return;
      j.notat = FAG[S.fag].notat;
      if (S.pc === 'kun') S.kunde = j.k;
      tegn();
      const sel = S.pc === 'kun' && S.kunde === j.k ? `[data-flip="pc-notat-${id}"]` : '[data-pc="kun"]';
      return synk('pc', fra || flate(tlf, '.t-notat'), S.rolle === 'larling' ? '.a-topp' : sel, `Notatet er lagret på kunden (${kunde(j.k)}). Kontoret ser det under Kunder.`, 'Notat');
    });
  }
  function diktat() {
    if (S.diktat) return;
    const F = FAG[S.fag];
    S.diktat = { n: 0, tekst: `Tilbud til ${KUNDER[0][0].toLowerCase()}, ${KUNDER[0][1]}: ${F.tilbud[0].toLowerCase()}, og ${F.tilbud[1].toLowerCase()}.` }; tegn();
    return skriv('diktat', '[data-diktat]').then((heil) => heil && vent(500).then(() => true, () => false)).then((heil) => {
      if (!heil) return;
      S.diktat = null;
      S.tilbud.unshift({ id: 't' + S.nr++, t: 0, k: 0, status: 'utkast', tale: true, linjer: F.tilbud });
      tegn(); land($('.ti', pc)); si('Tilbudet er satt opp som utkast. Dere ser over før det sendes.');
    });
  }
  function settTilbud(id) {
    const t = S.tilbud.find((x) => x.id === id); if (!t || t.satt) return;
    t.satt = true;
    const j = { ...nyeJobber()[0], id: 'j' + S.nr++, t: t.t, k: t.k };
    S.jobber.unshift(j); S.pc = 'kal'; tegn(); land($(`[data-id="${j.id}"]`, pc));
    si(`${tittel(S, j)} ligger under Ikke planlagt i kalenderen.`);
    $(`[data-id="${j.id}"]`, pc)?.focus({ preventScroll: true });
  }

  // ---- Trykk og tastatur i de to skjermene -------------------------------------------
  let nettoppDratt = false;
  felt.addEventListener('click', (h) => {
    let t = h.target.closest('button'); if (!t || nettoppDratt) return;
    // Tok besøkeren over midt i avspillingen, er skjermen tegnet på nytt: finn den samme knappen igjen, så trykket virker.
    if (!t.isConnected) { t = t.dataset.k && $(`[data-k="${t.dataset.k}"]`, felt); if (!t) return; }
    const ds = t.dataset, r = t.getBoundingClientRect();
    if (ds.enhetKnapp) return visEnhet(ds.enhetKnapp);
    if (ds.pc) { S.pc = ds.pc; S.valgt = ''; return tegn(); }
    if (ds.tlf) { S.tlf = ds.tlf; S.apen = ''; return tegn(); }
    if (ds.apne) { S.tlf = 'jobb'; S.apen = ds.apne; tegn(); $('.t-kropp', tlf).scrollTop = 0; return $('[data-k="tilbake"]', tlf)?.focus({ preventScroll: true }); }
    if (ds.kunde) { S.kunde = +ds.kunde; return tegn(); }
    if (ds.slipp) { const [a, b] = ds.slipp.split(',').map(Number); const id = S.valgt; flytt(id, a, b); return $(`[data-k="kort-${id}"]`, pc)?.focus({ preventScroll: true }); }
    if (ds.vare) { const [id, i] = ds.vare.split(','); jobb(id).varer.push(+i); tegn(); return si(`${FAG[S.fag].varer[+i]} er ført på materiallista.`); }
    if (t.matches('.kort[data-id]')) {
      const j = jobb(ds.id), slipper = S.valgt === ds.id;
      S.valgt = slipper ? '' : ds.id; S.valgtFra = slipper ? null : { h: j.h, d: j.d, tid: j.tid }; tegn();
      return si(slipper ? 'Sluppet.' : 'Velg en dag i kalenderen, eller flytt med piltastene. Esc angrer.');
    }
    switch (ds.gjor) {
      case 'start': return start(ds.id, r);
      case 'ferdig': return Date.now() < (S.sperr || 0) ? undefined : ferdig(ds.id, r);
      case 'godkjenn': return godkjenn(ds.id, r);
      case 'notat': return notat(ds.id, r);
      case 'diktat': return diktat();
      case 'godta': { const x = S.tilbud.find((y) => y.id === ds.id); x.status = 'godtatt'; tegn(); return si('Kunden har godtatt tilbudet. Nå kan det settes i kalenderen.'); }
      case 'sendtilbud': { const x = S.tilbud.find((y) => y.id === ds.id); x.status = 'sendt'; tegn(); return si('Tilbudet er merket som sendt. I prøveutgaven sendes ingenting.'); }
      case 'sett': return settTilbud(ds.id);
    }
  });
  scene.addEventListener('change', (h) => {
    const p = h.target.dataset.punkt; if (!p) return;
    const [id, i] = p.split(','), j = jobb(id); j.sjekk[+i] = h.target.checked ? 1 : 0; tegn();
    const n = j.sjekk.filter(Boolean).length; si(n === 3 ? 'Alle tre punktene er krysset av. Nå kan dere fullføre.' : `${n} av 3 punkter er krysset av.`);
  });
  // Piltaster flytter den valgte jobben i kalenderen. Esc slipper den.
  pc.addEventListener('keydown', (h) => {
    const k = h.target.closest?.('.kort[data-id]'); if (!k) return;
    const j = jobb(k.dataset.id), pil = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[h.key];
    if (h.key === 'Escape' && S.valgt) {
      const fra = S.valgtFra, flyttet = fra && (fra.h !== j.h || fra.d !== j.d);
      if (flyttet) { Object.assign(j, fra); if (fra.h === eier(S)) { S.tlf = fra.d === IDAG ? 'dag' : 'uke'; S.apen = ''; } }
      S.valgt = ''; S.valgtFra = null; tegn(); return si(flyttet ? 'Flyttingen er angret.' : 'Sluppet.');
    }
    if (!pil || S.valgt !== j.id) return;
    h.preventDefault();
    let nh = j.h === null ? eier(S) : Math.max(0, Math.min(2, j.h + pil[0])), nd = j.d === null ? IDAG : j.d + pil[1];
    const synlig = (x) => x >= 0 && x <= 4 && $(`.k-celle[data-h="0"][data-d="${x}"]`, pc)?.offsetParent;
    if (!synlig(nd)) nd = j.d === null ? IDAG : j.d;
    flytt(j.id, nh, nd, null, true);
  });
  // Dra med mus. På berøringsskjerm trykker man på jobben og så på dagen, så siden kan rulles som vanlig.
  let dra = null;
  const celleUnder = (x, y) => d.elementFromPoint(x, y)?.closest('.k-celle');
  pc.addEventListener('pointerdown', (h) => {
    if (h.pointerType === 'touch' || h.button) return;
    if (spiller && h.isTrusted) stopp(); // skjermen tegnes på nytt, så kortet må finnes igjen under pekeren
    const k = d.elementFromPoint(h.clientX, h.clientY)?.closest('button.kort[data-id]'); if (!k || !pc.contains(k)) return;
    dra = { id: k.dataset.id, x: h.clientX, y: h.clientY, k, sp: null };
  });
  addEventListener('pointermove', (h) => {
    if (!dra) return;
    if (!h.buttons) return slipp(h); // knappen ble sluppet utenfor vinduet
    if (!dra.sp) {
      if (Math.hypot(h.clientX - dra.x, h.clientY - dra.y) < 6) return;
      const r = dra.k.getBoundingClientRect();
      dra.r = r; dra.sp = dra.k.cloneNode(true); dra.sp.classList.add('spokelse'); dra.sp.removeAttribute('data-flip'); dra.sp.removeAttribute('data-k');
      Object.assign(dra.sp.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px' });
      lag.append(dra.sp); dra.k.classList.add('dras'); pc.classList.add('drar');
    }
    dra.sp.style.transform = `translate(${h.clientX - dra.x}px,${h.clientY - dra.y}px) rotate(1.5deg)`;
    const c = celleUnder(h.clientX, h.clientY);
    $$('.k-celle.over', pc).forEach((e) => e !== c && e.classList.remove('over')); c?.classList.add('over');
  });
  function slipp(h) {
    if (!dra) return;
    const x = dra; dra = null;
    if (!x.sp) return;
    const c = h.type === 'pointerup' && celleUnder(h.clientX, h.clientY), fra = x.sp.getBoundingClientRect();
    x.sp.remove(); pc.classList.remove('drar'); x.k.classList.remove('dras'); $$('.k-celle.over', pc).forEach((e) => e.classList.remove('over'));
    nettoppDratt = true; setTimeout(() => { nettoppDratt = false; }, 0);
    if (c) flytt(x.id, +c.dataset.h, +c.dataset.d, fra);
  }
  addEventListener('pointerup', slipp); addEventListener('pointercancel', slipp);

  // ---- Oppsettet: firmanavn, fag, farge, ord, deler og rolle ---------------------------
  d.addEventListener('input', (h) => {
    const t = h.target;
    if (t.id !== 'p-firma' && t.id !== 'p-egen') return;
    if (h.isTrusted) stopp();
    if (t.id === 'p-firma') S.navn = t.value.slice(0, 40);
    else { S.farge = 'egen'; S.egen = t.value; S.rortFarge = true; }
    alt();
  });
  d.addEventListener('change', (h) => {
    const t = h.target; if (!t.closest('.prov') || scene.contains(t)) return;
    if (t.name === 'fag') { S.fag = t.value; if (!S.rortFarge) S.farge = FAG[S.fag].farge; if (!S.rortOrd) S.ord = ''; si(`${FAG[S.fag].navn}: ord, ${ordFor(S)[2]} og skjema er byttet.`); }
    else if (t.name === 'farge') { S.farge = t.value; S.rortFarge = true; }
    else if (t.name === 'ord') { S.ord = t.value; S.rortOrd = true; }
    else if (t.name === 'rolle') { S.rolle = t.value; S.valgt = ''; S.apen = ''; if (S.tlf === 'jobb') S.tlf = 'dag'; si(`Viser som ${rolleNavn(S).toLowerCase()}.`); }
    else if (t.dataset.del) {
      S.deler[t.dataset.del] = t.checked;
      const navn = [...DELER, ...BYGGES].find((x) => x[0] === t.dataset.del)[1], ny = BYGGES.some((x) => x[0] === t.dataset.del);
      if (t.checked && S.rolle === 'leder' && { tavle: 'tavle', tilbud: 'tilbud', skjema: 'skj', post: 'post', ai: 'ai', minn: 'minn' }[t.dataset.del]) S.pc = { tavle: 'tavle', tilbud: 'tilbud', skjema: 'skj' }[t.dataset.del] || t.dataset.del;
      si(t.checked ? (ny ? `${navn} finnes ikke ennå, men kan bygges. Den står i menyen på kontoret, merket «Kan bygges».` : t.dataset.del === 'regn' ? 'Tripletex er slått på. Godkjente skjema blir ordre i Tripletex, så dere slipper å føre to ganger.' : `${navn} er slått på.`) : `${navn} er slått av.`);
    } else return;
    if (h.isTrusted) stopp();
    alt();
  });

  // ---- «Vis meg en arbeidsdag»: spiller av de samme handlingene rolig. Første trykk eller tast tar over. ----
  const peker = d.createElement('div'); peker.className = 'sim-peker'; peker.setAttribute('aria-hidden', 'true'); peker.hidden = true; lag.append(peker);
  let px = 0, py = 0;
  async function pek(e) {
    if (!e) return vent(300);
    const flateEl = e.closest('.a-flate,.t-kropp');
    if (flateEl) { const a = e.getBoundingClientRect(), b = flateEl.getBoundingClientRect(); if (a.bottom > b.bottom - 8 || a.top < b.top) flateEl.scrollTop += a.bottom - b.bottom + 16; }
    if (rolig.matches) return vent(500);
    const [x, y] = midt(e.getBoundingClientRect());
    if (peker.hidden) { peker.hidden = false; px = x + 60; py = y + 80; }
    await peker.animate([{ transform: `translate(${px}px,${py}px)` }, { transform: `translate(${x}px,${y}px)` }], { duration: 620, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' }).finished;
    px = x; py = y;
    peker.animate([{ boxShadow: '0 0 0 0 #fff8' }, { boxShadow: '0 0 0 14px #fff0' }], { duration: 380 });
    await vent(240);
  }
  const bildetekst = (n, t) => { tekstEl.classList.remove('start'); tekstEl.innerHTML = `<b>${n ? n + ' av 5' : ''}</b><span>${t}</span>`; $$('#sim-steg i').forEach((e, i) => e.classList.toggle('pa', n && i < n)); };
  function stopp(melding) {
    if (!spiller) return;
    spiller = false; avbryt();
    peker.hidden = true; peker.getAnimations().forEach((a) => a.cancel());
    spillKnapp.querySelector('span').textContent = 'Vis meg en arbeidsdag'; spillKnapp.classList.remove('spiller');
    felt.classList.remove('spiller');
    bildetekst(0, melding || 'Dere har tatt over. Prøv selv.');
    tegn();
  }
  function nullstill() { Object.assign(S, { jobber: nyeJobber(), tilbud: nyeTilbud(), pc: 'kal', tlf: 'dag', apen: '', valgt: '', kunde: 1, skriver: null, diktat: null, nyPa: '', merk: '' }); }
  async function spill() {
    const min = ++tur; spiller = true;
    nullstill(); S.rolle = 'leder'; S.deler.tavle = S.deler.skjema = true;
    $('#r-leder').checked = true; $$('[data-del=tavle],[data-del=skjema]').forEach((e) => { e.checked = true; });
    S.enhet = 'pc'; alt();
    spillKnapp.querySelector('span').textContent = 'Stopp'; spillKnapp.classList.add('spiller'); felt.classList.add('spiller');
    const F = FAG[S.fag], o = ordFor(S), f = F.folk.toLowerCase();
    const sjekk = () => { if (min !== tur) throw new Error('stopp'); };
    const pause = (ms) => vent(rolig.matches ? ms * 0.6 : ms, min);
    try {
      // Bildeteksten og begge skjermene skal være synlige mens dagen spilles av.
      const topp = $('.sim-styr').getBoundingClientRect().top;
      if (topp < 0 || topp > 40) { scrollTo({ top: scrollY + topp, behavior: rolig.matches ? 'auto' : 'smooth' }); await pause(700); }
      // 1. Kontoret planlegger
      bildetekst(1, `Kontoret legger ${{ jobb: 'en ny jobb', oppdrag: 'et nytt oppdrag', prosjekt: 'et nytt prosjekt', serviceordre: 'en ny serviceordre' }[ordNokkel(S)]} på ${f}en i dag.`);
      await pause(700);
      const k = $('[data-id="j0"]', pc), mal = $(`.k-celle[data-h="0"][data-d="${IDAG}"]`, pc);
      await pek(k); sjekk();
      let fra = k.getBoundingClientRect();
      if (!rolig.matches) {
        const sp = k.cloneNode(true); sp.classList.add('spokelse'); sp.removeAttribute('data-flip');
        Object.assign(sp.style, { left: fra.left + 'px', top: fra.top + 'px', width: fra.width + 'px' }); lag.append(sp); k.classList.add('dras');
        const m = mal.getBoundingClientRect(), dx = m.left + 6 - fra.left, dy = m.bottom - fra.height - 6 - fra.top;
        const valg = { duration: 950, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' };
        peker.animate([{ transform: `translate(${px}px,${py}px)` }, { transform: `translate(${px + dx}px,${py + dy}px)` }], valg);
        try { await sp.animate([{ transform: 'rotate(1.5deg)' }, { transform: `translate(${dx}px,${dy}px) rotate(1.5deg)` }], valg).finished; } finally { fra = sp.getBoundingClientRect(); sp.remove(); }
        px += dx; py += dy; sjekk();
      }
      const s1 = flytt('j0', 0, IDAG, fra); peker.hidden = true; await s1; sjekk();
      visEnhet('tlf'); await pause(1900);
      // 2. Montøren starter
      bildetekst(2, `Ute trykker ${f}en Start. Tavla på kontoret følger med.`);
      if (!smal.matches) { S.pc = 'tavle'; tegn(); }
      await pek($('[data-gjor="start"][data-id="j0"]', tlf)); sjekk();
      const s2 = start('j0', $('[data-gjor="start"][data-id="j0"]', tlf).getBoundingClientRect()); peker.hidden = true; await s2; sjekk();
      visEnhet('pc'); await pause(1900);
      // 3. Sjekkliste og notat
      bildetekst(3, `${F.skjema} krysses av, og et notat snakkes inn.`);
      visEnhet('tlf'); await pek($('[data-apne="j0"]', tlf)); sjekk();
      S.tlf = 'jobb'; S.apen = 'j0'; tegn();
      for (let i = 0; i < 3; i++) { await pek($(`[data-punkt="j0,${i}"]`, tlf)?.closest('label')); sjekk(); jobb('j0').sjekk[i] = 1; tegn(); }
      await pek($('[data-gjor="notat"]', tlf)); sjekk(); peker.hidden = true;
      await notat('j0', $('[data-gjor="notat"]', tlf)?.getBoundingClientRect()); sjekk();
      await pause(900);
      // 4. Fullfør
      bildetekst(4, `${o[0]} fullføres. Skjemaet går rett til kontoret.`);
      await pek($('[data-gjor="ferdig"]', tlf)); sjekk();
      const s4 = ferdig('j0', $('[data-gjor="ferdig"]', tlf).getBoundingClientRect()); peker.hidden = true; await s4; sjekk();
      visEnhet('pc'); await pause(2000);
      // 5. Kontoret godkjenner
      bildetekst(5, 'Kontoret ser over og godkjenner.');
      await pek($('[data-pc="skj"]', pc)); sjekk(); S.pc = 'skj'; tegn(); await pause(900);
      await pek($('[data-gjor="godkjenn"][data-id="j0"]', pc)); sjekk();
      const s5 = godkjenn('j0', $('[data-gjor="godkjenn"][data-id="j0"]', pc).getBoundingClientRect()); peker.hidden = true; await s5; sjekk();
      visEnhet('tlf'); await pause(1600);
      stopp('Det var en arbeidsdag. Nå kan dere prøve selv.');
    } catch (f2) { if (min === tur) throw f2; } // avbrutt (stopp, eller besøkeren tok over): ikke en feil
  }
  spillKnapp.addEventListener('click', () => (spiller ? stopp('Stoppet. Prøv selv.') : spill()));
  $('#sim-nytt').addEventListener('click', () => { stopp(); avbryt(); nullstill(); tegn(); bildetekst(0, 'Startet på nytt.'); si('Prøveutgaven er satt tilbake til start.'); });
  // Besøkeren tar over: første ekte trykk eller tast i en av skjermene stopper avspillingen.
  for (const hva of ['click', 'keydown']) felt.addEventListener(hva, (h) => { if (spiller && h.isTrusted && !h.target.closest('#sim-spill') && h.key !== 'Tab' && h.key !== 'Shift') stopp(); }, true);
  smal.addEventListener('change', tegn);

  rot.classList.add('prov-klar');
  alt();
})();
