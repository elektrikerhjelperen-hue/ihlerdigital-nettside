// Ihler Digital – prøveutgaven (jobb 1480, runde 2 i jobb 1491). Brukes på /prov/ og i kompakt utgave på forsiden.
// Eget, lokalt skript uten rammeverk. Ingen sporing, ingen informasjonskapsler, ingen lagring, ingenting hentes eller sendes.
// Alt besøkeren skriver, blir i minnet på siden. Første del (data og tegning) er rene funksjoner: bygget kjører dem i Node
// for å legge startbildet rett i HTML-en. Kalenderen er midtpunktet: resten nås fra den og fra jobben.
(() => {
  'use strict';
  // ---- Data: alt er oppdiktet. Ansatte heter rolleord, kunder er «type, adresse». Ingen priser. ----
  // jobber: 0–6 er vanlig arbeid, 7–9 service, 10–11 befaring.
  const FAG = {
    elektriker: { navn: 'Elektriker', ord: 'jobb', folk: 'Montør', farge: 'bla', skjema: 'Sluttkontroll', arb: 'Montering', maal: 'Isolasjonsmotstand (MΩ)',
      jobber: ['Bytte sikringsskap', 'Montere billader', 'Nytt uttak i boden', 'Lys i garasjen', 'Bytte panelovner', 'Ny kurs til badet', 'Utelys ved inngangen', 'Feilsøking på kjøkkenet', 'Kontroll av anlegget', 'Service på varmestyring', 'Befaring, nytt kjøkken', 'Befaring, verksted'],
      punkter: ['Målt og funnet i orden', 'Merking på plass', 'Ryddet etter arbeidet'],
      varer: [['Kabel', 'm'], ['Stikkontakt, dobbel', 'stk'], ['Koblingsboks', 'stk'], ['Automatsikring', 'stk'], ['Festeklips', 'pk']],
      notat: 'Laderen er montert og prøvd. Kunden vil ha tilbud på lys i garasjen.', tilbud: [['Lysarmatur i garasjen, montert', 4, 'stk'], ['Bryter ved døra', 1, 'stk'], ['Kabel og festemateriell', 1, 'sett']] },
    rorlegger: { navn: 'Rørlegger', ord: 'oppdrag', folk: 'Rørlegger', farge: 'blagronn', skjema: 'Trykkprøving', arb: 'Montering', maal: 'Prøvetrykk (bar)',
      jobber: ['Bytte bereder', 'Nytt blandebatteri', 'Montere utekran', 'Bytte toalett', 'Ny dusjvegg', 'Nytt servantskap', 'Bytte stoppekraner', 'Service på varmeanlegg', 'Tett avløp', 'Lekkasje under vasken', 'Befaring, nytt bad', 'Befaring, vaskerom'],
      punkter: ['Trykkprøvd uten lekkasje', 'Stoppekran merket', 'Ryddet etter arbeidet'],
      varer: [['Rør', 'm'], ['Kuleventil', 'stk'], ['Blandebatteri', 'stk'], ['Kobling', 'stk'], ['Pakninger', 'pk']],
      notat: 'Batteriet er byttet. Stoppekrana under vasken bør byttes ved neste besøk.', tilbud: [['Ny stoppekran, montert', 2, 'stk'], ['Bytte avløp under vasken', 1, 'stk'], ['Rør og koblinger', 1, 'sett']] },
    tomrer: { navn: 'Tømrer', ord: 'prosjekt', folk: 'Tømrer', farge: 'gronn', skjema: 'Egenkontroll', arb: 'Bygging', maal: 'Fukt i treverket',
      jobber: ['Ny terrasse', 'Bytte vindu', 'Montere kjøkken', 'Ny ytterdør', 'Legge parkett', 'Ny lettvegg', 'Bytte kledning', 'Justere dører', 'Reparere rekkverk', 'Bytte takrenner', 'Befaring, tilbygg', 'Befaring, loft'],
      punkter: ['Mål kontrollert', 'Tetting rundt karm', 'Ryddet etter arbeidet'],
      varer: [['Listverk', 'm'], ['Skruer', 'pk'], ['Fugeskum', 'stk'], ['Lekter', 'm'], ['Beslag', 'stk']],
      notat: 'Vinduet er satt inn og tettet. Kunden vil ha pris på ny ytterdør.', tilbud: [['Ytterdør, ferdig montert', 1, 'stk'], ['Listing innvendig', 12, 'm'], ['Fuging og tetting', 1, 'sett']] },
    ventilasjon: { navn: 'Ventilasjon', ord: 'serviceordre', folk: 'Montør', farge: 'lysbla', skjema: 'Servicerapport', arb: 'Montering', maal: 'Luftmengde (m³/t)',
      jobber: ['Ny varmepumpe', 'Bytte filter i aggregat', 'Montere avtrekk', 'Bytte vifte', 'Montere kjøkkenhette', 'Bytte spjeld', 'Nye ventiler i stua', 'Årsservice varmepumpe', 'Rens av kanaler', 'Service på kjøleanlegg', 'Befaring, nytt aggregat', 'Befaring, kontorbygg'],
      punkter: ['Filter byttet', 'Anlegget går uten feil', 'Ryddet etter arbeidet'],
      varer: [['Filter', 'sett'], ['Kanal', 'm'], ['Ventil', 'stk'], ['Spjeld', 'stk'], ['Tettebånd', 'rull']],
      notat: 'Filter er byttet og anlegget går fint. Neste service om ett år.', tilbud: [['Serviceavtale, årlig', 1, 'stk'], ['Rens av kanaler', 1, 'stk'], ['Nye filter', 2, 'sett']] },
    maler: { navn: 'Maler', ord: 'jobb', folk: 'Maler', farge: 'rod', skjema: 'Sluttbefaring', arb: 'Maling', maal: 'Antall strøk',
      jobber: ['Male stue og gang', 'Sparkle og male tak', 'Tapetsere soverom', 'Beise fasade', 'Male kjøkkenskap', 'Lakke gulv', 'Male vinduer', 'Flekke og utbedre', 'Utbedre sprekker', 'Vaske og male bod', 'Befaring, fasade', 'Befaring, leilighet'],
      punkter: ['To strøk påført', 'Tildekking fjernet', 'Ryddet etter arbeidet'],
      varer: [['Maling', 'l'], ['Sparkel', 'l'], ['Maskeringstape', 'rull'], ['Dekkpapp', 'rull'], ['Grunning', 'l']],
      notat: 'Taket har fått to strøk. Kunden vil ha pris på gangen også.', tilbud: [['Male gang, vegger og tak', 1, 'rom'], ['Male listverk', 18, 'm'], ['Sparkling og grunning', 1, 'rom']] },
    annet: { navn: 'Annet', ord: 'jobb', folk: 'Fagarbeider', farge: 'grafitt', skjema: 'Sjekkliste', arb: 'Arbeid', maal: 'Målt verdi',
      jobber: ['Montering hos kunde', 'Montering, trinn to', 'Utskifting', 'Levering og oppsett', 'Reparasjon', 'Oppgradering', 'Ombygging', 'Årlig service', 'Vedlikehold', 'Kontroll', 'Befaring', 'Befaring, nytt anlegg'],
      punkter: ['Arbeidet er kontrollert', 'Kunden har fått beskjed', 'Ryddet etter arbeidet'],
      varer: [['Deler', 'stk'], ['Festemateriell', 'pk'], ['Forbruksmateriell', 'pk'], ['Kabel', 'm'], ['Emballasje', 'stk']],
      notat: 'Monteringen er gjort. Kunden vil ha tilbud på service.', tilbud: [['Montering', 1, 'stk'], ['Service etter ett år', 1, 'stk'], ['Deler', 1, 'sett']] },
  };
  const FARGER = [['bla', 'Blå', '#2c5d9e'], ['blagronn', 'Blågrønn', '#0b6b74'], ['gronn', 'Grønn', '#2e6a3b'], ['rod', 'Rød', '#a8322d'], ['oransje', 'Oransje', '#d9661a'], ['gul', 'Gul', '#f2b705'], ['lysbla', 'Lyseblå', '#74c4f2'], ['grafitt', 'Grafitt', '#3a3f47']];
  // Ordene firmaet bruker: [entall, bestemt, flertall, «ny …», «en/et …»]
  const ORD = { jobb: ['Jobb', 'jobben', 'jobber', 'Ny jobb', 'en jobb'], oppdrag: ['Oppdrag', 'oppdraget', 'oppdrag', 'Nytt oppdrag', 'et oppdrag'], prosjekt: ['Prosjekt', 'prosjektet', 'prosjekter', 'Nytt prosjekt', 'et prosjekt'], serviceordre: ['Serviceordre', 'serviceordren', 'serviceordrer', 'Ny serviceordre', 'en serviceordre'] };
  const KORD = { kunde: ['Kunde', 'kunden', 'Kunder'], oppdragsgiver: ['Oppdragsgiver', 'oppdragsgiveren', 'Oppdragsgivere'], byggherre: ['Byggherre', 'byggherren', 'Byggherrer'] };
  const TEMA = [['auto', 'Som enheten'], ['lys', 'Lyst'], ['mork', 'Mørkt']];
  // Deler som finnes i dag (kan slås av og på) og deler som kan bygges (finnes ikke ennå, merkes tydelig). Se MODULKATALOG.md.
  const FAST = ['Kalender', 'Min dag', 'Kunder', 'Roller'];
  const DELER = [['tavle', 'Tavle', 1], ['tilbud', 'Tilbud med tale', 1], ['skjema', 'Skjema med godkjenning', 1], ['bilder', 'Bilder og PDF', 1], ['vare', 'Materialliste', 1], ['regn', 'Tripletex', 0], ['bil', 'Bil-modus', 0], ['avvik', 'Avvik', 0], ['oversikt', 'Oversikt', 0]];
  const BYGGES = [['post', 'Forespørsler', 'Henvendelser fra kunder samlet på ett sted, med faste svar.', 'post'], ['ai', 'AI-utkast', 'Forslag til svar og tilbud. Dere ser over før noe sendes.', 'ai'], ['minn', 'Påminnelser', 'Beskjed når det er tid for service eller oppfølging.', 'klokke']];
  // Feltene i skjemaet. Sjekkpunktene er alltid med, resten velger besøkeren.
  const FELT = [['maal', 'Måleverdi', 0], ['timer', 'Timer brukt', 0], ['bilde', 'Bilde påkrevd', 1], ['merk', 'Merknad', 0], ['sign', 'Kundens signatur', 1]];
  const ROLLER = ['leder', 'montor', 'larling'];
  // Hva montør og lærling får se. Lederen ser alt.
  const TILGANG = [['hele', 'Hele firmaets kalender'], ['kunder', 'Kunder'], ['tilbud', 'Tilbud'], ['tavle', 'Tavle'], ['vare', 'Materialliste']];
  const START = { kal: 'Kalender', dag: 'Min dag', tavle: 'Tavle' };
  const KUNDER = [['Enebolig', 'Solveien 5'], ['Sameie', 'Granlia 2'], ['Kafé', 'Torggata 1'], ['Hytte', 'Fjellveien 14'], ['Verksted', 'Industriveien 8'], ['Barnehage', 'Skoleveien 3'], ['Rekkehus', 'Bakkeveien 9'], ['Kontor', 'Storgata 12']];
  const DAGER = ['Man', 'Tir', 'Ons', 'Tor', 'Fre'], DAGNAVN = ['mandag', 'tirsdag', 'onsdag', 'torsdag', 'fredag'], IDAG = 2;
  const STATUS = { plan: 'Planlagt', gar: 'Pågår', ferdig: 'Ferdig' };
  const TYPER = [['Befaring', 'oye', 60], ['', 'verktoy', 180], ['Service', 'service', 90]];
  const AVVIK = ['Skade på utstyr', 'Farlig forhold hos kunden', 'Feil eller mangel i leveransen'];
  const POST = [[2, 'Kan dere komme på befaring neste uke?'], [7, 'Vi ønsker tilbud på arbeid i andre etasje.'], [4, 'Når har dere ledig tid i mars?']];
  const UTKAST = [['Svar på forespørsel', 'Hei. Vi kan komme på befaring torsdag eller fredag. Hvilken dag passer best?'], ['Oppsummering til kunden', 'Arbeidet er utført og kontrollert. Rapporten ligger vedlagt.']];
  const MINN = [[3, 'Årlig service'], [1, 'Ring om tilbudet som er sendt'], [0, 'Besøk etter ett år']];

  // Ansatte: 0 og 1 er fagarbeidere, 2 er lærling, 3 er leder. Telefonen ute tilhører nr. 0.
  const nyeJobber = () => [
    ['j0', 5, 3, null, null, '', 'plan'],
    ['ja', 1, 0, 0, 3, '08:00', 'plan'],
    ['j1', 0, 1, 0, 0, '08:00', 'ferdig'], ['j2', 7, 2, 0, 1, '08:00', 'ferdig'], ['j3', 3, 3, 0, 1, '10:00', 'ferdig'], ['j4', 8, 4, 0, 2, '08:00', 'plan'], ['j5', 4, 5, 0, 4, '08:00', 'plan'],
    ['j6', 2, 6, 1, 0, '08:00', 'ferdig'], ['j7', 9, 7, 1, 0, '12:00', 'ferdig'], ['j8', 5, 2, 1, 1, '08:00', 'ferdig'], ['j9', 6, 1, 1, 2, '08:00', 'gar'], ['j10', 7, 5, 1, 3, '08:00', 'plan'], ['j11', 0, 3, 1, 4, '08:00', 'plan'],
    ['j12', 3, 4, 2, 0, '08:00', 'ferdig'], ['j13', 9, 6, 2, 2, '08:00', 'ferdig', 'levert'], ['j14', 2, 7, 2, 3, '08:00', 'plan'],
    ['j15', 10, 6, 3, 1, '10:00', 'ferdig', ''], ['j16', 11, 4, 3, 2, '13:00', 'plan'], ['j17', 10, 1, 3, 4, '10:00', 'plan'],
  ].map(([id, t, k, h, d, tid, status, skjema]) => {
    const f = status === 'ferdig';
    return { id, t, k, h, d, tid, status, skjema: skjema ?? (f ? 'godkjent' : ''), sjekk: f ? [1, 1, 1] : status === 'gar' ? [1, 0, 0] : [0, 0, 0], varer: f && t < 7 ? { 0: 6, 1: 2 } : {}, bilder: f ? 2 : 0, sign: f, maal: '', timer: '', merk: '', notat: '', regn: false };
  });
  const nyeTilbud = () => [{ id: 't1', t: 4, k: 1, status: 'sendt' }, { id: 't2', t: 3, k: 6, status: 'godtatt' }, { id: 't3', t: 6, k: 0, status: 'utkast' }];
  const nyTilstand = () => ({
    navn: '', init: '', fag: 'elektriker', farge: 'bla', egen: '', tema: 'auto', ord: '', kord: 'kunde',
    deler: Object.fromEntries([...DELER.map(([id, , pa]) => [id, !!pa]), ...BYGGES.map(([id]) => [id, false])]),
    felt: Object.fromEntries(FELT.map(([id, , pa]) => [id, !!pa])),
    tilgang: { montor: { hele: true, kunder: true, tilbud: false, tavle: true, vare: true }, larling: { hele: false, kunder: false, tilbud: false, tavle: false, vare: false } },
    start: { leder: 'kal', montor: 'kal', larling: 'dag' },
    pcRolle: 'leder', tlfRolle: 'montor',
    pc: 'kal', pcFra: 'kal', pcJobb: '', pcPdf: false, pcTilbud: '', kunde: 0, sok: '', kalVis: 'uke', kalDag: IDAG, kalHvem: 'alle', valgt: '',
    tlf: 'kal', tlfKal: 'uke', tlfDag: IDAG, tlfHvem: 'mine', tlfKunde: -1, apen: '', bil: false, ark: '',
    enhet: 'tlf', merk: '', skriver: null, diktat: null, nr: 30,
    jobber: nyeJobber(), tilbud: nyeTilbud(), avvik: [{ id: 'a1', tekst: AVVIK[0], h: 1, d: 0, lukket: true }], gjort: { post: [0, 0, 0], ai: [0, 0], minn: [0, 0, 0] },
  });

  // ---- Rene hjelpere --------------------------------------------------------------
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const ikon = (id) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><use href="#p-${id}"/></svg>`;
  const foto = (n) => `<svg class="foto" viewBox="0 0 40 30" role="img" aria-label="Bilde ${n + 1}"><use href="#b-${n % 3}"/></svg>`;
  const SIGN = '<svg class="sign" viewBox="0 0 120 36" aria-hidden="true"><path pathLength="1" d="M6 26c8-14 12-19 15-13s-7 17-2 15 10-17 14-15-3 13 2 12 8-10 12-10-1 9 5 9 9-7 14-8 4 6 10 5 12-6 18-7"/></svg>';
  const ordNokkel = (S) => S.ord || FAG[S.fag].ord;
  const ordFor = (S) => ORD[ordNokkel(S)];
  const kordFor = (S) => KORD[S.kord];
  const folk = (S) => ['Ola', 'Kari', 'Lærling', 'Leder'];
  const folkOrd = (S, i) => (i < 2 ? folk(S)[i] : folk(S)[i].toLowerCase());
  const eier = (rolle) => ({ leder: 3, montor: 0, larling: 2 }[rolle]);
  const rolleNavn = (S, r) => (r === 'montor' ? FAG[S.fag].folk : r === 'leder' ? 'Leder' : 'Lærling');
  const kan = (S, r, hva) => r === 'leder' || !!S.tilgang[r][hva];
  const firmanavn = (S) => S.navn.trim() || 'Deres firma';
  const initialer = (S) => {
    if (S.init.trim()) return S.init.trim().slice(0, 3).toUpperCase();
    const o = firmanavn(S).replace(/[^\p{L}\p{N}\s&-]/gu, '').split(/[\s&-]+/).filter((x) => x && !/^(as|asa|ans|da|og|sa)$/i.test(x));
    return (o.length > 1 ? o[0][0] + o[1][0] : (o[0] || 'DF').slice(0, 2)).toUpperCase();
  };
  const finn = (S, id) => S.jobber.find((j) => j.id === id);
  const tittel = (S, j) => FAG[S.fag].jobber[j.t % 12];
  const type = (j) => (j.t % 12 < 7 ? 1 : j.t % 12 < 10 ? 2 : 0);
  const typeNavn = (S, j) => TYPER[type(j)][0] || FAG[S.fag].arb;
  const min = (t) => +t.slice(0, 2) * 60 + +t.slice(3);
  const kl = (m) => String((m / 60) | 0).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
  const varighet = (j) => TYPER[type(j)][2];
  const tidsrom = (j) => `${j.tid}–${kl(min(j.tid) + varighet(j))}`;
  const kunde = (k) => `${KUNDER[k][0]}, ${KUNDER[k][1]}`;
  const etter = (a, b) => a.d - b.d || a.tid.localeCompare(b.tid);
  const fargeAv = (S) => (S.farge === 'egen' ? ['egen', 'Egen farge', S.egen || '#2c5d9e'] : FARGER.find((x) => x[0] === S.farge));
  const harFelt = (S, id) => S.deler.skjema && S.felt[id] && (id !== 'bilde' || S.deler.bilder);
  // plan · gar · levert (ferdig, skjema venter på godkjenning) · ok (ferdig og godkjent, eller ferdig uten skjema)
  const venter = (S, j) => S.deler.skjema && j.skjema === 'levert';
  const tilstand = (S, j) => (j.status === 'ferdig' ? (venter(S, j) ? 'levert' : 'ok') : j.status);
  const merkelapp = (S, j) => (S.deler.skjema && j.skjema === 'godkjent' ? 'Godkjent' : venter(S, j) ? 'Til godkjenning' : STATUS[j.status]);
  const levert = (S) => S.jobber.filter((j) => venter(S, j));
  const merke = (S, j) => `<i class="a-merke m-${tilstand(S, j)}">${merkelapp(S, j)}</i>`;
  const hvem = (S, h) => `<span class="hv h${h}"><i></i>${folk(S)[h]}</span>`;
  const topp = (S, rolle) => `<span class="a-logo" aria-hidden="true">${esc(initialer(S))}</span><b class="a-firma">${esc(firmanavn(S))}</b>`;
  const linjer = (S, t) => (t.tale ? FAG[S.fag].tilbud : [[FAG[S.fag].jobber[t.t % 12], 1, 'stk'], [FAG[S.fag].varer[0][0], 8, FAG[S.fag].varer[0][1]], [FAG[S.fag].varer[2][0], 2, FAG[S.fag].varer[2][1]]]);
  const mangler = (S, j) => [j.sjekk.some((x) => !x) && 'sjekk', harFelt(S, 'bilde') && !j.bilder && 'bilde', harFelt(S, 'sign') && !j.sign && 'sign'].filter(Boolean);
  const papir = (S, hva, inn) => `<div class="papir"><div class="pa-hode">${S.deler.bilder ? `<span class="a-logo" aria-hidden="true">${esc(initialer(S))}</span><p><b>${esc(firmanavn(S))}</b><span>Org.nr. 000 000 000 · 0000 Eksempelby</span></p>` : '<p></p>'}<b class="pa-hva">${hva}</b></div>${inn}</div>`;

  // ---- Kontoret (PC) ----------------------------------------------------------------
  function kort(S, j, sted) {
    const flyttes = S.pcRolle === 'leder' && j.status === 'plan' && sted !== 'tavle', v = S.valgt === j.id, st = tilstand(S, j);
    const under = sted === 'tavle' ? (j.h === null ? kunde(j.k) : `${DAGER[j.d]} · ${folk(S)[j.h]}`) : j.h === null ? kunde(j.k) : KUNDER[j.k][0] + ' · ' + KUNDER[j.k][1];
    const les = j.h === null ? 'Ikke planlagt' : `${folk(S)[j.h]}, ${DAGNAVN[j.d]}`;
    return `<button type="button" class="kort h${j.h ?? 'x'} s-${st}${v ? ' valgt' : ''}" data-jobb="${j.id}"${flyttes ? ` data-flytt aria-pressed="${v}"` : ''} data-k="kort-${j.id}" data-flip="pc-${j.id}"><small>${ikon(st === 'ok' ? 'hake' : TYPER[type(j)][1])}${j.h === null ? typeNavn(S, j) : tidsrom(j)}</small><b>${tittel(S, j)}</b><span>${under}</span>${st === 'gar' || st === 'levert' || (st === 'ok' && sted === 'tavle') ? merke(S, j) : ''}${st === 'ok' ? `<span class="p-skjult">. ${merkelapp(S, j)}</span>` : ''}<span class="p-skjult">. ${les}. ${flyttes ? (v ? 'Valgt. Flytt med piltastene, eller trykk igjen for å åpne.' : 'Trykk for å velge.') : 'Trykk for å åpne.'}</span></button>`;
  }
  function pcKalender(S) {
    const o = ordFor(S), f = folk(S), r = S.pcRolle, leder = r === 'leder', hele = kan(S, r, 'hele');
    const rader = [0, 1, 2, 3].filter((h) => (hele ? S.kalHvem === 'alle' || +S.kalHvem === h : h === eier(r)));
    const dag = S.kalVis === 'dag', dager = dag ? [S.kalDag] : [0, 1, 2, 3, 4];
    const vent = leder ? S.jobber.filter((j) => j.h === null) : [], v = leder && S.valgt && finn(S, S.valgt);
    const celle = (h, d) => `<div class="k-celle${d === IDAG ? ' idag' : ''} d${d}" data-h="${h}" data-d="${d}">${S.jobber.filter((j) => j.h === h && j.d === d).sort(etter).map((j) => kort(S, j, 'kal')).join('')}${v ? `<button type="button" class="k-slipp" data-slipp="${h},${d}" data-k="slipp-${h}-${d}"><span>Legg her</span><span class="p-skjult">: ${f[h]}, ${DAGNAVN[d]}</span></button>` : ''}</div>`;
    const seg = `<div class="seg" role="group" aria-label="Visning">${[['dag', 'Dag'], ['uke', 'Uke']].map(([id, n]) => `<button type="button" data-kalvis="${id}" data-k="kalvis-${id}" aria-pressed="${S.kalVis === id}">${n}</button>`).join('')}</div>`;
    const steg = dag ? `<div class="k-steg"><button type="button" data-kaldag="-1" data-k="kaldag-1" aria-label="Forrige dag"${S.kalDag === 0 ? ' disabled' : ''}>‹</button><b>${DAGNAVN[S.kalDag]}${S.kalDag === IDAG ? ' · i dag' : ''}</b><button type="button" data-kaldag="1" data-k="kaldag1" aria-label="Neste dag"${S.kalDag === 4 ? ' disabled' : ''}>›</button></div>` : '<b class="k-uke">Denne uka</b>';
    const typer = `<p class="k-typer">${[0, 1, 2].map((t) => `<span>${ikon(TYPER[t][1])}${TYPER[t][0] || FAG[S.fag].arb}</span>`).join('')}</p>`;
    const chips = hele ? `<div class="k-hvemvalg" role="group" aria-label="Vis ansatt"><button type="button" data-kalhvem="alle" data-k="hvem-alle" aria-pressed="${S.kalHvem === 'alle'}">Alle</button>${f.map((n, h) => `<button type="button" class="h${h}" data-kalhvem="${h}" data-k="hvem-${h}" aria-pressed="${+S.kalHvem === h && S.kalHvem !== 'alle'}"><i></i>${n}</button>`).join('')}</div>` : '';
    return `<div class="a-hode"><h3>Kalender</h3>${typer}</div>
${vent.length ? `<div class="k-vent"><p><b>Ikke planlagt</b><span class="mus">Dra ${o[1]} til en dag i kalenderen.</span><span class="ber">Trykk på ${o[1]}, og så på en dag.</span></p><div>${vent.map((j) => kort(S, j, 'vent')).join('')}</div></div>` : ''}
<div class="k-verktoy">${seg}${steg}${chips}${leder ? `<button type="button" class="b-f" data-gjor="nyjobb" data-k="nyjobb">+ ${o[3]}</button>` : ''}</div>
<div class="k-gitter${v ? ' velger' : ''}${dag ? ' dag' : ' uke'}" style="--dager:${dager.length}"><div class="k-rad k-dager"><span></span>${dager.map((d) => `<span class="d${d}${d === IDAG ? ' idag' : ''}">${dag ? DAGNAVN[d] : DAGER[d]}${d === IDAG ? ' · i dag' : ''}</span>`).join('')}</div>
${rader.map((h) => `<div class="k-rad"><span class="k-hvem h${h}"><i></i><b>${f[h]}</b></span>${dager.map((d) => celle(h, d)).join('')}</div>`).join('\n')}</div>
${v ? `<div class="k-valgt"><p><b>${tittel(S, v)}</b> er valgt. <span class="mus">Dra den, eller trykk på en dag.</span><span class="ber">Trykk på en dag for å flytte den.</span></p><button type="button" class="b-l" data-apnejobb="${v.id}" data-k="valgt-apne">Åpne</button><button type="button" class="b-l" data-gjor="slipp" data-k="valgt-avbryt">Avbryt</button></div>` : ''}
${leder ? '' : `<p class="a-note">${rolleNavn(S, r)} ser ${hele ? 'hele kalenderen' : 'sin egen kalender'}, men flytter ikke ${o[2]}.</p>`}`;
  }
  // Skjemaet slik det er fylt ut: brukes på jobben på kontoret og i PDF-en.
  function skjemaVis(S, j) {
    const F = FAG[S.fag], rad = (n, v) => `<li><span>${n}</span><i>${v ? esc(v) : 'Ikke fylt ut'}</i></li>`;
    return `<ul class="sv">${F.punkter.map((p, i) => `<li class="${j.sjekk[i] ? 'ja' : ''}"><span>${ikon(j.sjekk[i] ? 'hake' : 'strek')}${p}</span><i>${j.sjekk[i] ? 'OK' : 'Ikke svart'}</i></li>`).join('')}${harFelt(S, 'maal') ? rad(F.maal, j.maal) : ''}${harFelt(S, 'timer') ? rad('Timer brukt', j.timer) : ''}${harFelt(S, 'merk') ? rad('Merknad', j.merk) : ''}</ul>
${harFelt(S, 'bilde') ? `<div class="sv-bilder" data-flip="pc-bilder-${j.id}">${j.bilder ? Array.from({ length: j.bilder }, (_, n) => foto(n + j.t)).join('') : '<p class="a-tomt">Ingen bilder ennå</p>'}</div>` : ''}
${harFelt(S, 'sign') ? `<div class="sv-sign">${j.sign ? SIGN : ''}<span>${j.sign ? 'Signert av kunden på telefonen' : 'Ikke signert ennå'}</span></div>` : ''}`;
  }
  function pcJobb(S, j) {
    const F = FAG[S.fag], o = ordFor(S), K = kordFor(S), leder = S.pcRolle === 'leder', st = tilstand(S, j);
    const tilbake = `<button type="button" class="a-tilbake" data-pc="${S.pcFra}" data-k="tilbake">‹ ${{ kal: 'Kalender', tavle: 'Tavle', kun: K[2], skj: 'Skjema' }[S.pcFra] || 'Kalender'}</button>`;
    if (S.pcPdf) return `<button type="button" class="a-tilbake" data-gjor="pdf" data-k="tilbake">‹ ${tittel(S, j)}</button>${papir(S, F.skjema, `<p class="pa-til"><b>${tittel(S, j)}</b><span>${kunde(j.k)}, 0000 Eksempelby · ${DAGNAVN[j.d]} · ${folk(S)[j.h]}</span></p>${skjemaVis(S, j)}${j.notat ? `<p class="pa-notat"><b>Notat</b> ${esc(j.notat)}</p>` : ''}`)}<p class="a-note">Slik blir PDF-en kunden får, med deres logo og firmaopplysninger.</p>`;
    const trinn = ['Planlagt', 'Pågår', S.deler.skjema ? 'Til godkjenning' : 'Ferdig', ...(S.deler.skjema ? ['Godkjent'] : [])], na = { plan: 0, gar: 1, levert: 2, ok: trinn.length - 1 }[st];
    const varer = Object.entries(j.varer);
    return `${tilbake}<div class="j-hode"><div><p class="j-type">${ikon(TYPER[type(j)][1])}${typeNavn(S, j)}</p><h3>${tittel(S, j)}</h3></div><ol class="j-steg" data-flip="pc-steg-${j.id}">${trinn.map((t, i) => `<li class="${i < na ? 'for' : i === na ? 'na' : ''}"${i === na ? ' aria-current="step"' : ''}>${t}</li>`).join('')}</ol></div>
<div class="j-gitter"><section class="j-boks"><h4>Når og hvem</h4><dl><div><dt>Dag</dt><dd>${j.h === null ? 'Ikke planlagt' : DAGNAVN[j.d] + (j.d === IDAG ? ' (i dag)' : '')}</dd></div>${j.h === null ? '' : `<div><dt>Tid</dt><dd>${tidsrom(j)}</dd></div><div><dt>Ansatt</dt><dd>${hvem(S, j.h)}</dd></div>`}<div><dt>${K[0]}</dt><dd>${kan(S, S.pcRolle, 'kunder') ? `<button type="button" class="lenke" data-kunde="${j.k}" data-k="til-kunde">${KUNDER[j.k][0]}</button>` : KUNDER[j.k][0]}</dd></div><div><dt>Adresse</dt><dd>${KUNDER[j.k][1]}, 0000 Eksempelby</dd></div></dl>
${leder && j.status === 'plan' ? `<button type="button" class="b-l" data-gjor="flyttjobb" data-id="${j.id}" data-k="flyttjobb">Flytt i kalenderen</button>` : ''}</section>
${S.deler.skjema ? `<section class="j-boks j-skjema"><h4>${F.skjema} ${j.skjema ? merke(S, j) : ''}</h4>${j.status === 'plan' ? `<p class="a-tomt">Fylles ut på telefonen når ${o[1]} er startet.</p>` : skjemaVis(S, j)}
${j.skjema === 'levert' && leder ? `<div class="j-rad"><button type="button" class="b-f" data-gjor="godkjenn" data-id="${j.id}" data-k="godkjenn-${j.id}">Godkjenn</button>${S.deler.regn ? '<span class="a-liten">Blir ordre i Tripletex når skjemaet er godkjent.</span>' : ''}</div>` : ''}${j.skjema && S.deler.bilder ? `<button type="button" class="b-l" data-gjor="pdf" data-k="pdf">${ikon('til')}Vis PDF</button>` : ''}</section>` : ''}
${S.deler.vare ? `<section class="j-boks"><h4>Materialliste</h4>${varer.length ? `<ul class="j-varer">${varer.map(([v, n]) => `<li><span>${F.varer[v][0]}</span><i>${n} ${F.varer[v][1]}</i></li>`).join('')}</ul>` : '<p class="a-tomt">Ingenting ført ennå. Føres på telefonen.</p>'}${S.deler.regn ? `<p class="a-liten">${j.regn ? 'Linjene ligger på ordren i Tripletex.' : 'Linjene går på ordren i Tripletex når skjemaet er godkjent.'}</p>` : ''}</section>` : ''}
${!S.deler.skjema && S.deler.bilder && j.bilder ? `<section class="j-boks"><h4>Bilder</h4><div class="sv-bilder">${Array.from({ length: j.bilder }, (_, n) => foto(n + j.t)).join('')}</div></section>` : ''}
${j.notat ? `<section class="j-boks" data-flip="pc-notat-${j.id}"><h4>Notat</h4><p>${esc(j.notat)}</p><p class="a-liten">Snakket inn av ${folk(S)[j.h]}</p></section>` : ''}
${j.regn && S.deler.regn ? `<section class="j-boks j-regn"><h4>${ikon('lenke')}Tripletex</h4><p>Ordren er sendt til Tripletex med ${KUNDER[j.k][0].toLowerCase()} som kunde${varer.length ? ` og ${varer.length} ${varer.length === 1 ? 'linje' : 'linjer'} fra materiallista` : ''}.</p></section>` : ''}</div>`;
  }
  function pcTavle(S) {
    const o = ordFor(S);
    const kol = [...(S.pcRolle === 'leder' ? [['vent', 'Ikke planlagt']] : []), ['plan', 'Planlagt'], ['gar', 'Pågår'], ...(S.deler.skjema ? [['levert', 'Til godkjenning']] : []), ['ok', 'Ferdig']];
    return `<div class="a-hode"><h3>Tavle</h3><p>Denne uka</p></div><div class="tavle" style="--kol:${kol.length}">${kol.map(([s, navn]) => {
      const alle = S.jobber.filter((j) => (j.h === null ? 'vent' : tilstand(S, j)) === s).sort(etter), vis = s === 'ok' ? alle.slice(-4) : alle;
      return `<div class="t-kol"><p class="t-kolnavn">${navn} <span>${alle.length}</span></p>${vis.map((j) => kort(S, j, 'tavle')).join('') || `<p class="a-tomt">Ingen ${o[2]}</p>`}${alle.length > vis.length ? `<p class="a-tomt">og ${alle.length - vis.length} til tidligere i uka</p>` : ''}</div>`;
    }).join('')}</div>`;
  }
  function pcKunder(S) {
    const o = ordFor(S), K = kordFor(S), f = folk(S), q = S.sok.trim().toLowerCase();
    const treff = KUNDER.map((x, i) => i).filter((i) => !q || kunde(i).toLowerCase().includes(q)), k = S.kunde;
    const js = S.jobber.filter((j) => j.k === k).sort((a, b) => (a.d ?? 9) - (b.d ?? 9)), notater = js.filter((j) => j.notat);
    const tilbud = S.deler.tilbud && kan(S, S.pcRolle, 'tilbud') ? S.tilbud.filter((t) => t.k === k) : [], pdf = S.deler.bilder && S.deler.skjema ? js.filter((j) => j.skjema) : [];
    const bilder = S.deler.bilder ? js.flatMap((j) => Array.from({ length: j.bilder }, (_, n) => foto(n + j.t))) : [];
    return `<div class="a-hode"><h3>${K[2]}</h3><label class="sok">${ikon('sok')}<input type="search" data-sok data-k="sok" value="${esc(S.sok)}" placeholder="Søk navn eller adresse" aria-label="Søk i ${K[2].toLowerCase()}" autocomplete="off"></label></div><div class="kunder"><ul class="ku-liste">${treff.map((i) => `<li><button type="button" data-kunde="${i}" data-k="kunde-${i}"${i === k ? ' aria-current="true"' : ''}><b>${KUNDER[i][0]}</b><span>${KUNDER[i][1]}</span></button></li>`).join('') || '<li class="a-tomt">Ingen treff</li>'}</ul>
<div class="ku-kort" data-flip="pc-kunde"><div class="ku-topp"><div><h4>${KUNDER[k][0]}</h4><p>${KUNDER[k][1]}, 0000 Eksempelby</p></div><p class="ku-tlf">${ikon('ring')}000 00 10${k}</p>${S.deler.regn ? `<i class="a-merke m-ok">${ikon('lenke')}I Tripletex</i>` : ''}</div>
<h5>${o[0] === 'Oppdrag' ? 'Oppdrag' : o[2][0].toUpperCase() + o[2].slice(1)}</h5>${js.length ? `<ul class="ku-rader">${js.map((j) => `<li><button type="button" data-apnejobb="${j.id}" data-k="kj-${j.id}"><b>${tittel(S, j)}</b><span>${j.h === null ? 'Ikke planlagt' : `${DAGNAVN[j.d]} ${j.tid} · ${f[j.h]}`}</span>${merke(S, j)}</button></li>`).join('')}</ul>` : `<p class="a-tomt">Ingen ${o[2]} denne uka</p>`}
${tilbud.length || pdf.length ? `<h5>Dokumenter</h5><ul class="ku-rader dok">${tilbud.map((t) => `<li><button type="button" data-tilbud="${t.id}" data-k="kt-${t.id}">${ikon('til')}<b>Tilbud: ${linjer(S, t)[0][0]}</b><i class="a-merke${t.status === 'godtatt' ? ' m-ok' : ''}">${{ utkast: 'Utkast', sendt: 'Sendt', godtatt: 'Godtatt' }[t.status]}</i></button></li>`).join('')}${pdf.map((j) => `<li><button type="button" data-pdf="${j.id}" data-k="kp-${j.id}">${ikon('til')}<b>${FAG[S.fag].skjema}: ${tittel(S, j)}</b><i class="a-merke">PDF</i></button></li>`).join('')}</ul>` : ''}
${bilder.length ? `<h5>Bilder</h5><div class="sv-bilder">${bilder.slice(0, 6).join('')}</div>` : ''}
<h5>Notater</h5>${notater.length ? `<ul class="ku-notater">${notater.map((j) => `<li data-flip="pc-notat-${j.id}"><b>${esc(j.notat)}</b><span>Snakket inn av ${f[j.h]} · ${tittel(S, j)}</span></li>`).join('')}</ul>` : '<p class="a-tomt">Ingen notater ennå. Snakk inn et notat på telefonen.</p>'}</div></div>`;
  }
  function pcTilbud(S) {
    const K = kordFor(S), apen = S.tilbud.find((t) => t.id === S.pcTilbud);
    const navn = { utkast: 'Utkast', sendt: 'Sendt', godtatt: 'Godtatt' };
    const knapp = (t) => (t.status === 'sendt' ? `<button type="button" class="b-l" data-gjor="godta" data-id="${t.id}" data-k="ti-${t.id}">${K[0]} godtar</button>`
      : t.status === 'godtatt' && !t.satt && S.pcRolle === 'leder' ? `<button type="button" class="b-f" data-gjor="sett" data-id="${t.id}" data-k="ti-${t.id}">Sett i kalenderen</button>`
      : t.status === 'utkast' ? `<button type="button" class="b-l" data-gjor="sendtilbud" data-id="${t.id}" data-k="ti-${t.id}">Send til ${K[1]}</button>` : '');
    const lapp = (t) => `<i class="a-merke${t.status === 'godtatt' ? ' m-ok' : ''}">${t.status === 'godtatt' && t.satt ? 'Godtatt · i kalenderen' : navn[t.status]}</i>`;
    if (apen) {
      return `<button type="button" class="a-tilbake" data-pc="tilbud" data-k="tilbake">‹ Tilbud</button>${papir(S, 'Tilbud', `<p class="pa-til"><b>${kunde(apen.k)}</b><span>0000 Eksempelby</span></p>
<table class="pa-linjer"><thead><tr><th>Beskrivelse</th><th>Antall</th><th>Pris</th></tr></thead><tbody>${linjer(S, apen).map(([n, a, e]) => `<tr><td>${n}</td><td>${a} ${e}</td><td class="pris">fra prislista</td></tr>`).join('')}</tbody><tfoot><tr><td colspan="2">Sum og merverdiavgift</td><td class="pris">regnes ut</td></tr></tfoot></table>
<p class="pa-notat">Gyldighet og forbehold hentes fra deres egen mal.</p>`)}<div class="j-rad">${lapp(apen)}${knapp(apen)}</div><p class="a-note">Prisene kommer fra deres egen prisliste. Her er de tatt bort.</p>`;
    }
    const dikt = S.diktat ? `<div class="ti-tale" aria-live="off"><p class="a-liten">${ikon('mik')}Eksempel på tale</p><p data-diktat>${esc(S.diktat.tekst.slice(0, S.diktat.n))}</p></div>` : '';
    return `<div class="a-hode"><h3>Tilbud</h3><button type="button" class="b-f" data-gjor="diktat" data-k="diktat"${S.diktat ? ' disabled' : ''}>${ikon('mik')}Snakk inn tilbud</button></div>
<ul class="ti-tall">${Object.entries(navn).map(([s, n]) => `<li><b>${S.tilbud.filter((t) => t.status === s).length}</b><span>${n}</span></li>`).join('')}</ul>${dikt}
<ul class="ti-liste">${S.tilbud.map((t) => `<li class="ti s-${t.status}" data-flip="pc-ti-${t.id}"><button type="button" class="ti-apne" data-tilbud="${t.id}" data-k="tia-${t.id}"><b>${kunde(t.k)}</b><span>${t.tale ? 'Snakket inn · ' : ''}${linjer(S, t)[0][0]} · ${linjer(S, t).length} linjer</span></button>${lapp(t)}${knapp(t)}</li>`).join('')}</ul><p class="a-note">Trykk på et tilbud for å se linjene. Prisene kommer fra deres egen prisliste.</p>`;
  }
  function pcSkjema(S) {
    const F = FAG[S.fag], f = folk(S), o = ordFor(S);
    const rad = (j) => `<li class="sk" data-flip="pc-sk-${j.id}"><button type="button" class="ti-apne" data-apnejobb="${j.id}" data-k="sk-${j.id}"><b>${tittel(S, j)}</b><span>${kunde(j.k)} · ${DAGNAVN[j.d]} · ${f[j.h]}</span></button>${j.skjema === 'levert' ? `<button type="button" class="b-f" data-gjor="godkjenn" data-id="${j.id}" data-k="godkjenn-${j.id}">Godkjenn</button>` : `<i class="a-merke m-ok">${j.regn && S.deler.regn ? 'Godkjent · ordre i Tripletex' : 'Godkjent'}</i>`}</li>`;
    const til = levert(S), ok = S.jobber.filter((j) => j.skjema === 'godkjent').sort(etter).slice(-4).reverse();
    const mal = [...F.punkter.map((p) => [p, 'OK eller avvik']), ...FELT.filter(([id]) => harFelt(S, id)).map(([id, n]) => [id === 'maal' ? F.maal : n, { maal: 'Tall', timer: 'Tall', bilde: 'Bilde fra kamera', merk: 'Tekst', sign: 'Signatur på skjermen' }[id]])];
    return `<div class="a-hode"><h3>Skjema</h3><p>${til.length} til godkjenning</p></div><div class="skjema-to"><div>
${til.length ? `<ul class="sk-liste">${til.map(rad).join('')}</ul>` : `<p class="a-tomt stor">Ingenting venter. Fullfør ${o[4]} på telefonen, så kommer skjemaet hit.</p>`}
${ok.length ? `<h4 class="a-under">Sist godkjent</h4><ul class="sk-liste">${ok.map(rad).join('')}</ul>` : ''}</div>
<div class="sk-mal" data-flip="pc-mal"><p class="a-under">Malen</p><h4>${F.skjema}</h4><ul>${mal.map(([n, t]) => `<li><span>${n}</span><i>${t}</i></li>`).join('')}</ul><p class="a-liten">Feltene bestemmer dere selv. Prøv under Tilpass.</p></div></div>`;
  }
  function pcAvvik(S) {
    return `<div class="a-hode"><h3>Avvik</h3><p>${S.avvik.filter((a) => !a.lukket).length} åpne</p></div><ul class="sk-liste">${S.avvik.map((a) => `<li class="sk" data-flip="pc-av-${a.id}"><div class="ti-apne"><b>${a.tekst}</b><span>Meldt av ${folk(S)[a.h]} · ${DAGNAVN[a.d]}${a.lukket ? ' · Tiltak: fulgt opp og rettet' : ''}</span></div>${a.lukket ? '<i class="a-merke m-ok">Lukket</i>' : `<i class="a-merke m-gar">Åpent</i><button type="button" class="b-f" data-gjor="lukk" data-id="${a.id}" data-k="lukk-${a.id}">Lukk med tiltak</button>`}</li>`).join('')}</ul><p class="a-note">Ansatte melder avvik fra telefonen. Lederen lukker dem med et tiltak.</p>`;
  }
  function pcOversikt(S) {
    const o = ordFor(S), n = (f) => S.jobber.filter(f).length, per = DAGER.map((_, d) => n((j) => j.d === d)), topp = Math.max(...per, 1);
    const tall = [[n((j) => j.h !== null), o[2][0].toUpperCase() + o[2].slice(1) + ' denne uka'], [n((j) => j.status === 'gar'), 'Pågår nå'], [n((j) => j.status === 'ferdig'), 'Ferdig'], ...(S.deler.skjema ? [[levert(S).length, 'Til godkjenning']] : []), ...(S.deler.tilbud ? [[S.tilbud.filter((t) => t.status === 'sendt').length, 'Tilbud ute'], [S.tilbud.filter((t) => t.status === 'godtatt').length, 'Tilbud godtatt']] : [])];
    return `<div class="a-hode"><h3>Oversikt</h3><p>Denne uka</p></div><ul class="ti-tall">${tall.map(([t, navn]) => `<li><b>${t}</b><span>${navn}</span></li>`).join('')}</ul>
<div class="ov-dager"><p class="a-under">${o[2][0].toUpperCase() + o[2].slice(1)} per dag</p><ol>${per.map((t, d) => `<li${d === IDAG ? ' class="idag"' : ''}><i style="height:${Math.round((t / topp) * 100)}%"></i><b>${t}</b><span>${DAGER[d]}</span></li>`).join('')}</ol></div><p class="a-note">Tallene regnes ut fra kalenderen og tilbudene. Flytt eller fullfør ${o[4]}, så endrer de seg.</p>`;
  }
  function pcBygges(S, id) {
    const [, navn, hva] = BYGGES.find((x) => x[0] === id), g = S.gjort[id];
    const rader = id === 'post' ? POST.map(([k, t], i) => `<li class="sk"><div class="ti-apne"><b>${kunde(k)}</b><span>${t}</span>${S.deler.ai ? `<span class="by-ai">${ikon('ai')}AI-utkast: ${UTKAST[0][1]}</span>` : ''}</div>${g[i] ? '<i class="a-merke m-ok">Befaring opprettet</i>' : `<button type="button" class="b-l" data-gjor="bygg" data-id="post,${i}" data-k="post-${i}">Lag befaring</button>`}</li>`)
      : id === 'ai' ? UTKAST.map(([t, x], i) => `<li class="sk"><div class="ti-apne"><b>${t}</b><span>${x}</span></div>${g[i] ? '<i class="a-merke m-ok">Sett over</i>' : `<button type="button" class="b-l" data-gjor="bygg" data-id="ai,${i}" data-k="ai-${i}">Jeg har sett over</button>`}</li>`)
      : MINN.map(([k, t], i) => `<li class="sk"><div class="ti-apne"><b>${t}</b><span>${kunde(k)}</span></div>${g[i] ? '<i class="a-merke m-ok">Lagt i kalenderen</i>' : `<button type="button" class="b-l" data-gjor="bygg" data-id="minn,${i}" data-k="minn-${i}">Lag ${ordFor(S)[0].toLowerCase()}</button>`}</li>`);
    return `<div class="a-hode"><h3>${navn}</h3><i class="a-merke kb">Kan bygges</i></div><p class="by-om"><b>Finnes ikke ennå.</b> ${hva} Slik kan det se ut hos dere:</p><ul class="sk-liste by">${rader.join('')}</ul>`;
  }
  const pcMeny = (S) => {
    const d = S.deler, r = S.pcRolle, m = [['kal', 'Kalender', 'kal']];
    if (d.tavle && kan(S, r, 'tavle')) m.push(['tavle', 'Tavle', 'tavle']);
    if (kan(S, r, 'kunder')) m.push(['kun', kordFor(S)[2], 'kun']);
    if (d.tilbud && kan(S, r, 'tilbud')) m.push(['tilbud', 'Tilbud', 'til']);
    if (r === 'leder') {
      if (d.skjema) m.push(['skj', 'Skjema', 'skj', levert(S).length]);
      if (d.avvik) m.push(['avvik', 'Avvik', 'varsel', S.avvik.filter((a) => !a.lukket).length]);
      if (d.oversikt) m.push(['oversikt', 'Oversikt', 'oversikt']);
      for (const [id, n, , ik] of BYGGES) if (d[id]) m.push([id, n, ik, 0, 1]);
    }
    return m;
  };
  const pcSerJobb = (S, j) => j && (j.h === null ? S.pcRolle === 'leder' : kan(S, S.pcRolle, 'hele') || j.h === eier(S.pcRolle));
  function tegnPc(S) {
    const meny = pcMeny(S), j = S.pc === 'jobb' && finn(S, S.pcJobb);
    const vis = j && pcSerJobb(S, j) ? 'jobb' : meny.some((m) => m[0] === S.pc) ? S.pc : 'kal', aktiv = vis === 'jobb' ? (meny.some((m) => m[0] === S.pcFra) ? S.pcFra : 'kal') : vis;
    const flate = vis === 'jobb' ? pcJobb(S, j) : vis === 'kal' ? pcKalender(S) : vis === 'tavle' ? pcTavle(S) : vis === 'kun' ? pcKunder(S) : vis === 'tilbud' ? pcTilbud(S) : vis === 'skj' ? pcSkjema(S) : vis === 'avvik' ? pcAvvik(S) : vis === 'oversikt' ? pcOversikt(S) : pcBygges(S, vis);
    return `<div class="a-topp">${topp(S)}<nav class="a-meny" aria-label="Meny på kontoret">${meny.map(([id, navn, ik, n, kb]) => `<button type="button" data-pc="${id}" data-k="pc-${id}"${id === aktiv ? ' aria-current="page"' : ''}${kb ? ' class="kb"' : ''}>${ikon(ik)}<span>${navn}</span>${n ? `<b class="a-tall" aria-label="${n} venter">${n}</b>` : ''}${kb ? '<small>Kan bygges</small>' : ''}</button>`).join('')}</nav>${S.deler.regn && S.pcRolle === 'leder' ? `<span class="a-kob">${ikon('lenke')}Tripletex</span>` : ''}<span class="a-rolle">${rolleNavn(S, S.pcRolle)}</span></div>
<div class="a-flate" data-vis="${vis}${vis === 'jobb' ? '-' + j.id + (S.pcPdf ? '-pdf' : '') : vis === 'tilbud' ? '-' + S.pcTilbud : ''}">${flate}</div>`;
  }

  // ---- Telefonen --------------------------------------------------------------------
  const tlfSer = (S, j) => j.h !== null && (j.h === eier(S.tlfRolle) || (kan(S, S.tlfRolle, 'hele') && S.tlfHvem === 'alle'));
  const prim = (S, j, bred) => {
    const o = ordFor(S), k = bred ? ' bred' : '';
    if (j.h !== eier(S.tlfRolle)) return venter(S, j) && S.tlfRolle === 'leder' ? `<button type="button" class="b-f${k}" data-gjor="godkjenn" data-id="${j.id}" data-k="prim-${j.id}">Godkjenn</button>` : '';
    return j.status === 'plan' ? (j.d === IDAG ? `<button type="button" class="b-f${k}" data-gjor="start" data-id="${j.id}" data-k="prim-${j.id}">Start ${o[1]}</button>` : '')
      : j.status === 'gar' ? `<button type="button" class="b-f${k}" data-gjor="ferdig" data-id="${j.id}" data-k="prim-${j.id}">Fullfør ${o[1]}</button>` : '';
  };
  function tlfRad(S, j, stor) {
    const alle = S.tlfHvem === 'alle' && kan(S, S.tlfRolle, 'hele'), p = stor || j.d === IDAG ? prim(S, j) : '', st = tilstand(S, j);
    if (!stor && j.d < IDAG && st === 'ok') return `<article class="tu liten h${j.h} s-ok" data-flip="t-${j.id}"><button type="button" class="tu-apne" data-apne="${j.id}" data-k="apne-${j.id}"><small>${j.tid}</small><b>${tittel(S, j)}</b>${alle ? hvem(S, j.h) : ''}<i class="a-merke m-ok">${ikon('hake')}<span class="p-skjult">${merkelapp(S, j)}</span></i></button></article>`;
    return `<article class="tu h${j.h} s-${st}${stor ? ' stor' : ''}" data-flip="t-${j.id}"><button type="button" class="tu-apne" data-apne="${j.id}" data-k="apne-${j.id}"><small>${ikon(TYPER[type(j)][1])}${tidsrom(j)}${stor ? ' · ' + typeNavn(S, j) : ''}</small><b>${tittel(S, j)}</b><span>${stor ? ikon('sted') : ''}${kunde(j.k)}</span>${alle ? hvem(S, j.h) : ''}${st !== 'plan' ? merke(S, j) : ''}</button>${p}</article>`;
  }
  function tlfKal(S) {
    const o = ordFor(S), r = S.tlfRolle, hele = kan(S, r, 'hele'), alle = hele && S.tlfHvem === 'alle';
    const js = S.jobber.filter((j) => j.h !== null && (alle || j.h === eier(r)));
    const dag = S.tlfKal === 'dag';
    const liste = (d, stor) => js.filter((j) => j.d === d).sort((a, b) => a.tid.localeCompare(b.tid) || a.h - b.h).map((j) => tlfRad(S, j, stor)).join('') || `<p class="a-tomt">Ingen ${o[2]}</p>`;
    return `<div class="t-kalhode"><h3>Kalender</h3><div class="seg" role="group" aria-label="Visning">${[['dag', 'Dag'], ['uke', 'Uke']].map(([id, n]) => `<button type="button" data-tlfkal="${id}" data-k="tkal-${id}" aria-pressed="${S.tlfKal === id}">${n}</button>`).join('')}</div></div>
${hele ? `<div class="seg bred" role="group" aria-label="Hvem vises">${[['mine', r === 'leder' ? 'Mine' : 'Mine ' + o[2]], ['alle', 'Hele firmaet']].map(([id, n]) => `<button type="button" data-tlfhvem="${id}" data-k="thvem-${id}" aria-pressed="${S.tlfHvem === id}">${n}</button>`).join('')}</div>` : ''}
${dag ? `<div class="k-steg"><button type="button" data-tlfdag="-1" data-k="tdag-1" aria-label="Forrige dag"${S.tlfDag === 0 ? ' disabled' : ''}>‹</button><b>${DAGNAVN[S.tlfDag]}${S.tlfDag === IDAG ? ' · i dag' : ''}</b><button type="button" data-tlfdag="1" data-k="tdag1" aria-label="Neste dag"${S.tlfDag === 4 ? ' disabled' : ''}>›</button></div>${liste(S.tlfDag, true)}`
    : DAGER.map((_, d) => `<h4 class="t-dagnavn${d === IDAG ? ' idag' : ''}">${DAGNAVN[d]}${d === IDAG ? ' · i dag' : ''}</h4>${liste(d)}`).join('')}`;
  }
  function tlfDag(S) {
    const o = ordFor(S), r = S.tlfRolle, e = eier(r), js = S.jobber.filter((j) => j.h === e && j.d === IDAG).sort(etter), d = S.deler;
    const ark = S.ark === 'avvik' ? `<div class="t-ark" data-flip="t-ark"><h4>Hva har skjedd?</h4>${AVVIK.map((a, i) => `<button type="button" class="b-l bred" data-gjor="meldavvik" data-id="${i}" data-k="avvik-${i}">${a}</button>`).join('')}<button type="button" class="t-tilbake" data-gjor="ark" data-id="" data-k="avvik-lukk">Avbryt</button></div>` : '';
    const mine = d.avvik ? S.avvik.filter((a) => a.h === e && a.d === IDAG) : [];
    const kb = [d.minn && `<div class="t-kb"><p><b>${MINN[0][1]}</b><span>${kunde(MINN[0][0])}</span></p><i class="a-merke kb">Kan bygges</i></div>`, d.post && r === 'leder' && `<div class="t-kb"><p><b>Ny forespørsel</b><span>${kunde(POST[0][0])}</span></p><i class="a-merke kb">Kan bygges</i></div>`].filter(Boolean).join('');
    return `<div class="t-hei"><small>Onsdag</small><h3>Min dag</h3><span>${folk(S)[e]} · ${js.length} ${js.length === 1 ? o[0].toLowerCase() : o[2]}</span>${d.avvik || d.bil ? `<div class="t-heiknapper">${d.avvik ? `<button type="button" data-gjor="ark" data-id="avvik" data-k="meld">${ikon('varsel')}Meld avvik</button>` : ''}${d.bil ? `<button type="button" data-gjor="bil" data-k="bil">${ikon('bil')}Bil-modus</button>` : ''}</div>` : ''}</div>${ark}
${mine.map((a) => `<p class="t-avvik" data-flip="t-av-${a.id}">${ikon('varsel')}<span><b>${a.tekst}</b>${a.lukket ? 'Lukket av leder med tiltak' : 'Meldt. Leder har fått beskjed.'}</span></p>`).join('')}${js.map((j) => tlfRad(S, j, true)).join('') || `<p class="a-tomt stor">Ingen ${o[2]} i dag.</p>`}${kb}`;
  }
  function tlfJobb(S, j) {
    const F = FAG[S.fag], o = ordFor(S), r = S.tlfRolle, min_ = j.h === eier(r), kanFylle = min_ && j.status === 'gar', las = j.status === 'ferdig', m = S.merk === j.id ? mangler(S, j) : [];
    const skriver = S.skriver && S.skriver.id === j.id, av = kanFylle ? '' : ' disabled';
    const felt = (id, navn, verdi, modus) => `<label class="t-felt"><span>${navn}</span><input type="text" inputmode="${modus}" data-felt="${j.id},${id}" data-k="felt-${id}" value="${esc(verdi)}" maxlength="40" autocomplete="off"${av}></label>`;
    const bilder = S.deler.bilder ? `<div class="t-bilder${m.includes('bilde') ? ' mangler' : ''}" data-m="bilde"><p>Bilder${harFelt(S, 'bilde') ? ' <i>påkrevd</i>' : ''}</p><div>${Array.from({ length: j.bilder }, (_, n) => foto(n + j.t)).join('')}${kanFylle && j.bilder < 3 ? `<button type="button" class="b-l" data-gjor="bilde" data-id="${j.id}" data-k="bilde">${ikon('kamera')}Ta bilde</button>` : ''}</div></div>` : '';
    const skjema = S.deler.skjema ? `<section class="t-del"><h4>${F.skjema} <span>${j.sjekk.filter(Boolean).length} av 3</span></h4><div class="t-punkter${m.includes('sjekk') ? ' mangler' : ''}" data-m="sjekk">${F.punkter.map((p, i) => `<label class="t-punkt"><input type="checkbox" data-punkt="${j.id},${i}" data-k="punkt-${i}"${j.sjekk[i] ? ' checked' : ''}${av}><i aria-hidden="true">${ikon('hake')}</i><span>${p}</span></label>`).join('')}</div>
${harFelt(S, 'maal') ? felt('maal', F.maal, j.maal, 'decimal') : ''}${harFelt(S, 'timer') ? felt('timer', 'Timer brukt', j.timer, 'decimal') : ''}${bilder}${harFelt(S, 'merk') ? felt('merk', 'Merknad', j.merk, 'text') : ''}
${harFelt(S, 'sign') ? `<div class="t-sign${m.includes('sign') ? ' mangler' : ''}${j.sign ? ' ja' : ''}" data-m="sign">${j.sign ? SIGN + '<span>Signert av kunden</span>' : kanFylle ? `<button type="button" class="b-l bred" data-gjor="sign" data-id="${j.id}" data-k="sign">${ikon('penn')}Kunden signerer her</button>` : '<span>Kundens signatur</span>'}</div>` : ''}
${j.status === 'plan' && min_ ? `<p class="a-liten">Start ${o[1]} for å fylle ut.</p>` : ''}</section>` : S.deler.bilder ? `<section class="t-del">${bilder}</section>` : '';
    const varer = S.deler.vare && kan(S, r, 'vare') ? `<section class="t-del"><h4>Materialliste <span>${Object.keys(j.varer).length}</span></h4>${Object.keys(j.varer).length ? `<ul class="t-varer">${Object.entries(j.varer).map(([v, n]) => `<li><span>${F.varer[v][0]}</span>${kanFylle ? `<button type="button" data-vare="${j.id},${v},-1" data-k="vm-${v}" aria-label="Færre ${F.varer[v][0]}">−</button>` : ''}<b>${n} ${F.varer[v][1]}</b>${kanFylle ? `<button type="button" data-vare="${j.id},${v},1" data-k="vp-${v}" aria-label="Flere ${F.varer[v][0]}">+</button>` : ''}</li>`).join('')}</ul>` : las || !min_ ? '<p class="a-liten">Ingenting ført.</p>' : ''}${kanFylle ? `<p class="t-chips">${F.varer.map((v, i) => (i in j.varer ? '' : `<button type="button" class="b-l" data-vare="${j.id},${i},1" data-k="vare-${i}">+ ${v[0]}</button>`)).join('')}</p>` : ''}</section>` : '';
    const notat = `<section class="t-del"><h4>Notat</h4>${j.notat || skriver ? `<p class="t-notat" data-skriver>${esc(skriver ? S.skriver.tekst.slice(0, S.skriver.n) : j.notat)}</p><p class="a-liten">Eksempel. I verktøyet står det dere selv sier.</p>${S.deler.ai && j.notat ? `<p class="t-kb"><span><b>AI-utkast</b>${UTKAST[1][1]}</span><i class="a-merke kb">Kan bygges</i></p>` : ''}` : min_ && !las ? `<button type="button" class="b-l bred" data-gjor="notat" data-id="${j.id}" data-k="notat">${ikon('mik')}Snakk inn notat</button>` : '<p class="a-liten">Ingen notat.</p>'}</section>`;
    const p = prim(S, j, true);
    const bunn = p || (las ? `<p class="t-levert${j.skjema === 'godkjent' ? ' ok' : ''}" data-flip="t-${j.id}">${ikon('hake')}${j.skjema === 'godkjent' ? 'Godkjent av kontoret' + (j.regn && S.deler.regn ? ' · ordre i Tripletex' : '') : j.skjema === 'levert' ? 'Levert. Venter på godkjenning.' : 'Ferdig'}</p>` : j.status === 'plan' && min_ ? `<p class="a-liten">${o[0]} er planlagt ${DAGNAVN[j.d]}.</p>` : '');
    const fra = S.tlfFra || 'kal';
    return `<button type="button" class="t-tilbake" data-tlf="${fra}" data-k="tilbake">‹ ${{ kal: 'Kalender', dag: 'Min dag', kun: kordFor(S)[2], skj: 'Skjema' }[fra]}</button><div class="t-jobbhode h${j.h}"><p class="tj-tid"><b>${DAGER[j.d]} ${tidsrom(j)}</b>${merke(S, j)}</p><h3>${tittel(S, j)}</h3><p class="tj-kunde">${ikon(TYPER[type(j)][1])}${typeNavn(S, j)}${min_ ? '' : ' · ' + folk(S)[j.h]}</p><p class="tj-kunde">${ikon('sted')}${kunde(j.k)}</p>
<div class="tj-rad"><button type="button" class="b-l" data-info="I verktøyet åpner Naviger kartet med adressen til ${kordFor(S)[1]}." data-k="nav">${ikon('pil')}Naviger</button><button type="button" class="b-l" data-info="I verktøyet ringer telefonen ${kordFor(S)[1]} direkte." data-k="ring">${ikon('ring')}Ring</button></div></div>${skjema}${varer}${notat}${bunn ? `<div class="t-bunn">${bunn}</div>` : ''}`;
  }
  function tlfKunder(S) {
    const K = kordFor(S), o = ordFor(S), k = S.tlfKunde;
    if (k < 0) return `<div class="t-kalhode"><h3>${K[2]}</h3></div>${KUNDER.map((x, i) => `<button type="button" class="tu-kunde" data-tlfkunde="${i}" data-k="tk-${i}"><b>${x[0]}</b><span>${x[1]}</span></button>`).join('')}`;
    const js = S.jobber.filter((j) => j.k === k && j.h !== null).sort(etter), notater = js.filter((j) => j.notat);
    return `<button type="button" class="t-tilbake" data-tlfkunde="-1" data-k="tilbake">‹ ${K[2]}</button><div class="t-jobbhode"><h3>${KUNDER[k][0]}</h3><p class="tj-kunde">${ikon('sted')}${KUNDER[k][1]}, 0000 Eksempelby</p><p class="tj-kunde">${ikon('ring')}000 00 10${k}</p></div>
<section class="t-del"><h4>${o[2][0].toUpperCase() + o[2].slice(1)}</h4>${js.map((j) => `<p class="t-linje"><b>${tittel(S, j)}</b><span>${DAGNAVN[j.d]} ${j.tid} · ${folk(S)[j.h]}</span>${merke(S, j)}</p>`).join('') || `<p class="a-liten">Ingen ${o[2]} denne uka.</p>`}</section>
<section class="t-del"><h4>Notater</h4>${notater.map((j) => `<p class="t-notat">${esc(j.notat)}</p>`).join('') || '<p class="a-liten">Ingen notater ennå.</p>'}</section>`;
  }
  function tlfSkjema(S) {
    const F = FAG[S.fag], r = S.tlfRolle, leder = r === 'leder';
    const js = S.jobber.filter((j) => j.skjema && (leder || j.h === eier(r))).sort((a, b) => (a.skjema === 'levert' ? 0 : 1) - (b.skjema === 'levert' ? 0 : 1) || etter(b, a)).slice(0, 6);
    return `<div class="t-kalhode"><h3>Skjema</h3><span>${leder ? levert(S).length + ' til godkjenning' : F.skjema}</span></div>${js.map((j) => `<article class="tu h${j.h} s-${tilstand(S, j)}" data-flip="t-${j.id}"><button type="button" class="tu-apne" data-apne="${j.id}" data-k="skj-${j.id}"><small>${DAGNAVN[j.d]} ${j.tid}${leder ? ' · ' + folk(S)[j.h] : ''}</small><b>${tittel(S, j)}</b><span>${j.skjema === 'godkjent' ? 'Godkjent av kontoret' : 'Levert. Venter på godkjenning.'}</span></button>${leder && j.skjema === 'levert' ? `<button type="button" class="b-f" data-gjor="godkjenn" data-id="${j.id}" data-k="prim-${j.id}">Godkjenn</button>` : ''}</article>`).join('') || '<p class="a-tomt stor">Ingen skjema levert ennå.</p>'}`;
  }
  function tlfBil(S) {
    const e = eier(S.tlfRolle), j = S.jobber.filter((x) => x.h === e && x.d === IDAG && x.status !== 'ferdig').sort(etter)[0], K = kordFor(S);
    return `<div class="t-bil"><p class="t-bilnavn">${ikon('bil')}Bil-modus</p>${j ? `<div class="t-bilneste"><small>Neste · ${j.tid}</small><b>${tittel(S, j)}</b><span>${kunde(j.k)}</span></div>
<button type="button" class="bil-knapp" data-info="I verktøyet starter navigeringen til ${KUNDER[j.k][1]}." data-k="bil-nav">${ikon('pil')}Naviger</button><button type="button" class="bil-knapp" data-info="I verktøyet ringer telefonen ${K[1]} direkte." data-k="bil-ring">${ikon('ring')}Ring ${K[1]}</button><button type="button" class="bil-knapp" data-gjor="notat" data-id="${j.id}" data-k="bil-notat"${j.notat || S.skriver ? ' disabled' : ''}>${ikon('mik')}${j.notat ? 'Notatet er lagret' : 'Snakk inn notat'}</button>` : `<div class="t-bilneste"><b>Ingen flere ${ordFor(S)[2]} i dag</b></div>`}
${S.skriver ? `<p class="t-notat" data-skriver>${esc(S.skriver.tekst.slice(0, S.skriver.n))}</p>` : ''}<button type="button" class="bil-knapp ut" data-gjor="bil" data-k="bil">Avslutt bil-modus</button></div>`;
  }
  const tlfMeny = (S) => [['kal', 'Kalender', 'kal'], ['dag', 'Min dag', 'dag'], ...(kan(S, S.tlfRolle, 'kunder') ? [['kun', kordFor(S)[2], 'kun']] : []), ...(S.deler.skjema ? [['skj', 'Skjema', 'skj', S.tlfRolle === 'leder' ? levert(S).length : 0]] : [])];
  function tegnTlf(S) {
    const meny = tlfMeny(S), r = S.tlfRolle, j = S.tlf === 'jobb' && finn(S, S.apen);
    const ser = j && j.h !== null && (j.h === eier(r) || kan(S, r, 'hele'));
    const vis = S.bil && S.deler.bil ? 'bil' : ser ? 'jobb' : meny.some((m) => m[0] === S.tlf) ? S.tlf : 'kal';
    const aktiv = vis === 'jobb' ? (meny.some((m) => m[0] === S.tlfFra) ? S.tlfFra : 'kal') : vis;
    const kropp = vis === 'bil' ? tlfBil(S) : vis === 'jobb' ? tlfJobb(S, j) : vis === 'dag' ? tlfDag(S) : vis === 'kun' ? tlfKunder(S) : vis === 'skj' ? tlfSkjema(S) : tlfKal(S);
    return `<div class="a-topp">${topp(S)}<span class="a-rolle">${rolleNavn(S, r)}</span></div><div class="t-kropp" data-vis="${vis}${vis === 'jobb' ? '-' + j.id : vis === 'kun' ? S.tlfKunde : ''}">${kropp}</div>
${vis === 'bil' ? '' : `<nav class="t-meny" aria-label="Meny på telefonen">${meny.map(([id, navn, ik, n]) => `<button type="button" data-tlf="${id}" data-k="tlf-${id}"${id === aktiv ? ' aria-current="page"' : ''}>${ikon(ik)}<span>${navn}</span>${n ? `<b class="a-tall" aria-label="${n} venter">${n}</b>` : ''}</button>`).join('')}</nav>`}`;
  }

  // ---- Teksten til e-posten: bare det besøkeren selv har valgt ------------------------
  function brev(S) {
    const pa = [...FAST.filter((x) => x !== 'Roller'), ...DELER.filter(([id]) => S.deler[id]).map((x) => x[1])];
    const bygg = BYGGES.filter(([id]) => S.deler[id]).map((x) => x[1]);
    const f = fargeAv(S), F = FAG[S.fag];
    const felt = ['Sjekkpunkter', ...FELT.filter(([id]) => S.felt[id]).map((x) => x[1].toLowerCase())];
    const ser = (r) => TILGANG.filter(([id]) => S.tilgang[r][id]).map((x) => x[1].toLowerCase()).join(', ') || 'bare egne ' + ordFor(S)[2];
    return ['Hei!', '', 'Vi har prøvd prøveutgaven på ihlerdigital.no og vil gjerne ha en demo med dette oppsettet:', '',
      'Firma: ' + (S.navn.trim() || '(skriv firmanavnet her)'), ...(S.init.trim() ? ['Bokstaver i logoen: ' + initialer(S)] : []), 'Fag: ' + F.navn, 'Farge: ' + (f[0] === 'egen' ? 'egen farge, ' + f[2] : f[1]), ...(S.tema === 'auto' ? [] : ['Utseende: ' + (S.tema === 'mork' ? 'mørkt' : 'lyst')]),
      'Vi sier: ' + ordFor(S)[0].toLowerCase() + ' og ' + kordFor(S)[0].toLowerCase(), 'Deler: ' + pa.join(', '), ...(bygg.length ? ['Vil gjerne ha bygget: ' + bygg.join(', ')] : []),
      ...(S.deler.skjema ? [`Skjema (${F.skjema.toLowerCase()}): ${felt.join(', ')}`] : []),
      `${F.folk} ser: ${ser('montor')}. Starter på ${START[S.start.montor].toLowerCase()}.`, `Lærling ser: ${ser('larling')}. Starter på ${START[S.start.larling].toLowerCase()}.`, `Leder starter på ${START[S.start.leder].toLowerCase()}.`, '', 'Hilsen', 'Navn:', 'Telefon (valgfritt):', ''].join('\n');
  }

  if (typeof document === 'undefined') {
    const S = nyTilstand();
    globalThis.PROV = { FAG, FARGER, ORD, KORD, TEMA, FAST, DELER, BYGGES, FELT, TILGANG, START, ROLLER, pc: tegnPc(S), tlf: tegnTlf(S), brev: brev(S), nyTilstand, tegnPc, tegnTlf, brevFn: brev };
    return;
  }

  // ==== Nettleseren ====================================================================
  const d = document, $ = (s, e = d) => e.querySelector(s), $$ = (s, e = d) => [...e.querySelectorAll(s)];
  const scene = $('#sim'), felt = $('#prov'); if (!scene) return;
  const pc = $('#sim-pc'), tlf = $('#sim-tlf'), statusEl = $('#sim-status'), tekstEl = $('#sim-tekst'), spillKnapp = $('#sim-spill');
  const rolig = matchMedia('(prefers-reduced-motion: reduce)'), smal = matchMedia('(max-width: 899px)');
  const S = nyTilstand();
  const jobb = (id) => finn(S, id);
  const lag = $('.prov');
  const styr = $('.sim-styr', lag), fanerad = $('.sim-faner', lag);
  let tur = 0, spiller = false, fantes = new Set();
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
    const st = lag.style;
    st.setProperty('--f', hex(f));
    st.setProperty('--fp', kontrast(f, hvit) >= kontrast(f, sort) ? '#fff' : '#14161a');
    st.setProperty('--ft-l', lesbar(hvit, sort));
    st.setProperty('--ft-m', lesbar([31, 35, 39], hvit));
    if (S.tema === 'auto') delete lag.dataset.tema; else lag.dataset.tema = S.tema;
  }

  // ---- Tegn alt på nytt. Fokus, markør og rulling beholdes, og kort som har flyttet seg, glir på plass. ----
  function tegn() {
    const flipp = new Map();
    for (const e of $$('[data-flip]', scene)) if (e.offsetParent) flipp.set(e.dataset.flip, e.getBoundingClientRect());
    fantes = new Set(flipp.keys());
    const akt = d.activeElement, iPc = pc.contains(akt), iTlf = tlf.contains(akt), nokkel = (iPc || iTlf) && akt.closest('[data-k]')?.dataset.k;
    const merket = nokkel && akt.matches('input[type=text],input[type=search]') ? [akt.selectionStart, akt.selectionEnd] : null;
    const rull = [['.a-flate', pc], ['.t-kropp', tlf]].map(([s, e]) => { const x = $(s, e); return x ? [x.dataset.vis, x.scrollTop, x.scrollLeft] : []; });
    pc.innerHTML = tegnPc(S); tlf.innerHTML = tegnTlf(S);
    [['.a-flate', pc], ['.t-kropp', tlf]].forEach(([s, e], i) => { const x = $(s, e); if (x && x.dataset.vis === rull[i][0]) { x.scrollTop = rull[i][1]; x.scrollLeft = rull[i][2]; } });
    if (iPc || iTlf) {
      const ny = nokkel && $(`[data-k="${nokkel}"]`, iPc ? pc : tlf);
      (ny && !ny.disabled ? ny : iPc ? pc : tlf).focus({ preventScroll: true });
      if (ny && merket) try { ny.setSelectionRange(merket[0], merket[1]); } catch { /* søkefelt uten markør */ }
    }
    if (!rolig.matches) for (const e of $$('[data-flip]', scene)) {
      const f = flipp.get(e.dataset.flip); if (!f || !e.offsetParent) continue;
      const n = e.getBoundingClientRect(), dx = f.left - n.left, dy = f.top - n.top;
      if (Math.abs(dx) + Math.abs(dy) > 3 && Math.abs(dx) + Math.abs(dy) < 900) e.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: 'none' }], { duration: 520, easing: 'cubic-bezier(.3,.7,.2,1)' });
    }
    scene.dataset.enhet = S.enhet;
    // Smal skjerm: bare veksleren og siste melding står fast øverst. Knappen over rulles ut av bildet.
    if (styr && fanerad) styr.style.setProperty('--opp', Math.min(0, 8 - fanerad.offsetTop) + 'px');
    $$('[data-enhet-knapp]').forEach((b) => { const pa = b.dataset.enhetKnapp === S.enhet; b.setAttribute('aria-pressed', pa); b.classList.toggle('ny', S.nyPa === b.dataset.enhetKnapp && !pa); });
  }
  const sett = (sel, f) => $$(sel, lag).forEach(f);
  function tegnOppsett() {
    const F = FAG[S.fag], o = ordFor(S);
    const n = $('#p-navn'); if (n) n.textContent = firmanavn(S);
    settFarge();
    sett('input[name=ord]', (r) => { r.checked = r.value === ordNokkel(S); });
    sett('input[name=farge]', (r) => { r.checked = r.value === S.farge; });
    sett('input[name=fag]', (r) => { r.checked = r.value === S.fag; });
    sett('.p-egen', (e) => e.classList.toggle('valgt', S.farge === 'egen'));
    sett('[data-folk]', (e) => { e.textContent = F.folk; });
    sett('[data-skjemanavn]', (e) => { e.textContent = F.skjema; });
    sett('[data-maalnavn]', (e) => { e.textContent = F.maal; });
    sett('[data-ord-flere]', (e) => { e.textContent = o[2]; });
    sett('input[name=pcrolle]', (r) => { r.checked = r.value === S.pcRolle; });
    sett('input[name=tlfrolle]', (r) => { r.checked = r.value === S.tlfRolle; });
    sett('[data-del]', (r) => { r.checked = S.deler[r.dataset.del]; });
    sett('[data-feltvalg=bilde]', (r) => { r.disabled = !S.deler.bilder; });
    const i = $('#p-init'); if (i && d.activeElement !== i) i.placeholder = initialer({ ...S, init: '' });
    const b = $('#p-brev'), t = brev(S); if (b) b.textContent = t;
    const s = $('#p-send'); if (s) s.href = 'mailto:support@ihlerdigital.no?subject=Demo&body=' + encodeURIComponent(t).replace(/%0A/g, '%0D%0A');
    // Forsiden: valgene følger med til hele prøveutgaven i adressen etter #, som aldri sendes til noen server.
    const l = $('#prov-lenke'); if (l) l.href = '/prov/' + (S.navn.trim() || S.fag !== 'elektriker' || S.rortFarge ? '#' + new URLSearchParams({ n: S.navn.trim(), f: S.fag, c: S.farge === 'egen' ? S.egen : S.farge }) : '');
  }
  const alt = () => { tegnOppsett(); tegn(); };
  const varsel = $('#sim-varsel');
  const si = (t) => { statusEl.textContent = t; if (varsel) { varsel.textContent = t; varsel.hidden = !t; } };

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
  function land(mal, fantesFor) {
    if (!mal) return;
    mal.classList.remove('kommer'); mal.classList.add(fantesFor ? 'puls' : 'landet');
    setTimeout(() => mal.classList.remove('landet', 'puls'), 1800);
  }
  // Sørger for at målet er synlig inne i skjermen det står i (ruller bare skjermen, ikke siden).
  function synlig(e) {
    const fl = e?.closest('.a-flate,.t-kropp'); if (!fl) return;
    const a = e.getBoundingClientRect(), b = fl.getBoundingClientRect();
    const fast = e.closest('.t-bunn,.k-valgt') ? 0 : ($('.t-bunn,.k-valgt', fl)?.offsetHeight || 0); // knappen som står fast nederst, skal ikke dekke målet
    if (a.bottom > b.bottom - 8 - fast) fl.scrollTop += a.bottom - b.bottom + 16 + fast; else if (a.top < b.top + 4) fl.scrollTop -= b.top - a.top + 12;
  }
  async function synk(til, fra, malSel, melding, lapp) {
    si(melding);
    const skjult = smal.matches && S.enhet !== til;
    const finnMal = () => { const m = malSel && $(malSel, til === 'pc' ? pc : tlf); return m && m.offsetParent ? m : null; };
    if (skjult) { S.nyPa = til; S.nyMal = malSel; }
    const flyttet = malSel && fantes.has(malSel.match(/data-flip="([^"]+)"/)?.[1]);
    let mal = skjult ? $(`[data-enhet-knapp="${til}"]`) : finnMal();
    if (!skjult) synlig(mal);
    if (rolig.matches || !fra || !mal) { if (!skjult) land(finnMal(), true); tegnFaner(); return; }
    if (!skjult && !flyttet) mal.classList.add('kommer');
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
    if (skjult) tegnFaner(); else land(finnMal() || mal, flyttet);
  }
  const tegnFaner = () => $$('[data-enhet-knapp]').forEach((b) => b.classList.toggle('ny', S.nyPa === b.dataset.enhetKnapp && S.enhet !== b.dataset.enhetKnapp));
  function visEnhet(e) {
    if (S.enhet === e) return;
    S.enhet = e; tegn();
    if (S.nyPa === e) { const m = S.nyMal && $(S.nyMal, e === 'pc' ? pc : tlf); S.nyPa = ''; tegnFaner(); synlig(m); land(m, true); }
  }
  const flate = (e, sel) => { const x = $(sel, e); return x && x.offsetParent ? x.getBoundingClientRect() : e.getBoundingClientRect(); };

  // ---- Handlingene -------------------------------------------------------------------
  // Telefonen viser jobben: i kalenderen, eller på jobbsiden hvis den alt er åpen der.
  function tilTelefon(j, fra, melding, lapp) {
    if (!tlfSer(S, j)) { tegn(); return si(melding[1]); }
    const apen = S.tlf === 'jobb' && S.apen === j.id && !S.bil;
    if (!apen) { if (!['kal', 'skj'].includes(S.tlf) || S.bil) { S.tlf = 'kal'; S.bil = false; } S.apen = ''; if (S.tlfKal === 'dag') S.tlfDag = j.d; }
    tegn();
    return synk('tlf', fra, apen ? '.t-jobbhode' : `[data-flip="t-${j.id}"]`, melding[0], lapp);
  }
  // Kontoret viser det som skjedde: på jobben hvis den er åpen, ellers i kalenderen (eller på tavla hvis den står framme).
  function tilKontor(j, fra, melding, lapp) {
    const apen = S.pc === 'jobb' && S.pcJobb === j.id;
    if (!apen) {
      if (S.pc !== 'tavle' || !pcMeny(S).some((m) => m[0] === 'tavle')) S.pc = 'kal';
      if (S.kalHvem !== 'alle' && +S.kalHvem !== j.h) S.kalHvem = 'alle';
      if (S.kalVis === 'dag') S.kalDag = j.d;
      S.valgt = '';
    }
    tegn();
    return synk('pc', fra, apen ? `[data-flip="pc-steg-${j.id}"]` : `[data-flip="pc-${j.id}"]`, melding, lapp);
  }
  function flytt(id, h, dag, fra, behold) {
    const j = jobb(id), o = ordFor(S), f = folk(S);
    if (!j || j.status !== 'plan' || S.pcRolle !== 'leder') return;
    if (j.h === h && j.d === dag) { S.valgt = behold ? id : ''; tegn(); return; }
    const sa = tlfSer(S, j);
    fra = fra || flate(pc, `[data-jobb="${id}"]`);
    const andre = S.jobber.filter((x) => x !== j && x.h === h && x.d === dag), len = varighet(j);
    const kolliderer = (t) => andre.some((x) => t < min(x.tid) + varighet(x) && min(x.tid) < t + len);
    let t = j.tid ? min(j.tid) : 480;
    if (kolliderer(t)) { t = 420; while (kolliderer(t) && t < 960) t += 30; }
    const fullt = kolliderer(t) ? ' Dagen er full, så den overlapper med en annen. I verktøyet får dere varsel om dobbeltbooking.' : '';
    Object.assign(j, { h, d: dag, tid: kl(t) });
    S.valgt = behold ? id : '';
    const hvor = `${f[h]}, ${DAGNAVN[dag]} ${j.tid}`;
    return tilTelefon(j, fra, [`${tittel(S, j)} er lagt på ${hvor}. Telefonen viser det med en gang.`, sa ? `${tittel(S, j)} er flyttet til ${hvor}, og er borte fra denne telefonen.` : `${tittel(S, j)} er lagt på ${hvor}. ${f[h]} får ${o[1]} på sin telefon.`].map((x) => x + fullt), tittel(S, j));
  }
  function start(id, fra) {
    const j = jobb(id); if (!j || j.status !== 'plan') return;
    j.status = 'gar'; S.sperr = Date.now() + 700; // et dobbelttrykk på Start skal ikke bli til Fullfør
    return tilKontor(j, fra, `${tittel(S, j)} er startet. Kontoret ser at den pågår.`, 'Startet');
  }
  function ferdig(id, fra) {
    const j = jobb(id), F = FAG[S.fag]; if (!j || j.status !== 'gar') return;
    const m = S.deler.skjema ? mangler(S, j) : [];
    if (m.length) {
      S.tlf = 'jobb'; S.apen = id; S.bil = false; S.merk = id; tegn();
      si(`${F.skjema} er ikke ferdig. Mangler: ${m.map((x) => ({ sjekk: 'sjekkpunkter', bilde: 'bilde', sign: 'signatur' }[x])).join(', ')}.`);
      const e = $('.mangler', tlf); synlig(e);
      setTimeout(() => { S.merk = ''; $$('.mangler', tlf).forEach((x) => x.classList.remove('mangler')); }, 1800);
      return;
    }
    j.status = 'ferdig'; j.skjema = S.deler.skjema ? 'levert' : '';
    return tilKontor(j, fra, S.deler.skjema ? `${tittel(S, j)} er fullført. ${F.skjema} ligger til godkjenning på kontoret.` : `${tittel(S, j)} er fullført. Kontoret ser det med en gang.`, S.deler.skjema ? F.skjema : 'Fullført');
  }
  function godkjenn(id, fra, fraTlf) {
    const j = jobb(id); if (!j || j.skjema !== 'levert') return;
    j.skjema = 'godkjent'; j.regn = S.deler.regn;
    const m = `${FAG[S.fag].skjema} er godkjent.${j.regn ? ' I verktøyet går ordren nå til Tripletex.' : ''}`;
    if (fraTlf) return tilKontor(j, fra, m + ' Kontoret ser det med en gang.', 'Godkjent');
    return tilTelefon(j, fra, [m + ` ${folk(S)[j.h]} ser det på telefonen.`, m], 'Godkjent');
  }
  // Skriver teksten tegn for tegn, som når tale blir til tekst. Selve teksten er et eksempel.
  // Svarer true når hele teksten er skrevet, false hvis det ble avbrutt (ny start, stopp).
  function skriv(hva, sel) {
    const mi = tur;
    return new Promise((ok) => {
      const steg = () => {
        const s = S[hva]; if (!s || mi !== tur) return ok(false);
        s.n = rolig.matches ? s.tekst.length : Math.min(s.tekst.length, s.n + 2);
        const e = $(sel); if (e) e.textContent = s.tekst.slice(0, s.n);
        if (s.n >= s.tekst.length) { S[hva] = null; return ok(true); }
        vent(34, mi).then(steg, () => ok(false));
      };
      steg();
    });
  }
  function notat(id, fra) {
    const j = jobb(id); if (!j || j.notat || S.skriver) return;
    S.skriver = { id, n: 0, tekst: FAG[S.fag].notat }; tegn(); synlig($('[data-skriver]', tlf));
    return skriv('skriver', '[data-skriver]').then((heil) => {
      if (!heil) return;
      j.notat = FAG[S.fag].notat;
      if (S.pc === 'kun') S.kunde = j.k;
      tegn();
      const sel = (S.pc === 'kun' && S.kunde === j.k) || (S.pc === 'jobb' && S.pcJobb === id) ? `[data-flip="pc-notat-${id}"]` : kan(S, S.pcRolle, 'kunder') ? '[data-pc="kun"]' : '.a-topp';
      return synk('pc', fra || flate(tlf, '.t-notat'), sel, `Notatet er lagret på ${kordFor(S)[1]} (${kunde(j.k)}). Kontoret ser det under ${kordFor(S)[2]}.`, 'Notat');
    });
  }
  function diktat() {
    if (S.diktat) return;
    const F = FAG[S.fag];
    S.diktat = { n: 0, tekst: `Tilbud til ${kunde(5).toLowerCase()}: ${F.tilbud.map(([n, a, e]) => `${a} ${e} ${n.toLowerCase()}`).join(', ')}.` }; S.pcTilbud = ''; tegn();
    return skriv('diktat', '[data-diktat]').then((heil) => heil && vent(500).then(() => true, () => false)).then((heil) => {
      if (!heil) return;
      S.diktat = null;
      const t = { id: 't' + S.nr++, t: 0, k: 5, status: 'utkast', tale: true };
      S.tilbud.unshift(t); S.pc = 'tilbud'; S.pcTilbud = t.id;
      tegn(); land($('.papir', pc)); si('Tilbudet er satt opp som utkast med linjer fra prislista. Dere ser over før det sendes.');
    });
  }
  function nyJobb(t, k, melding) {
    const j = { ...nyeJobber()[0], id: 'j' + S.nr++, t, k };
    S.jobber.unshift(j); S.pc = 'kal'; S.pcFra = 'kal'; S.kalVis = 'uke'; tegn(); land($(`[data-jobb="${j.id}"]`, pc));
    si(`${tittel(S, j)} ligger under Ikke planlagt i kalenderen. ${melding || ''}`);
    $(`[data-jobb="${j.id}"]`, pc)?.focus({ preventScroll: true });
  }
  function apnePcJobb(id, pdf) {
    if (S.pc !== 'jobb') S.pcFra = S.pc;
    Object.assign(S, { pc: 'jobb', pcJobb: id, pcPdf: !!pdf, valgt: '' }); tegn();
    $('.a-flate', pc).scrollTop = 0; $('[data-k="tilbake"]', pc)?.focus({ preventScroll: true });
  }
  function meldAvvik(i, fra) {
    const a = { id: 'a' + S.nr++, tekst: AVVIK[i], h: eier(S.tlfRolle), d: IDAG, lukket: false };
    S.avvik.unshift(a); S.ark = ''; tegn();
    return synk('pc', fra, S.pc === 'avvik' ? `[data-flip="pc-av-${a.id}"]` : '[data-pc="avvik"]', S.pcRolle === 'leder' ? 'Avviket er meldt. Lederen ser det under Avvik på kontoret.' : 'Avviket er meldt. Lederen får beskjed.', 'Avvik');
  }

  // ---- Trykk og tastatur i de to skjermene -------------------------------------------
  let nettoppDratt = false;
  felt.addEventListener('click', (h) => {
    let t = h.target.closest('button'); if (!t || (nettoppDratt && h.detail)) return; // bare musetrykket som følger en dragning hoppes over, aldri tastaturet
    // Tok besøkeren over midt i avspillingen, er skjermen tegnet på nytt: finn den samme knappen igjen, så trykket virker.
    if (!t.isConnected) { t = t.dataset.k && $(`[data-k="${t.dataset.k}"]`, felt); if (!t) return; }
    const ds = t.dataset, r = t.getBoundingClientRect(), iTlf = tlf.contains(t);
    if (ds.enhetKnapp) return visEnhet(ds.enhetKnapp);
    if (ds.info) return si(ds.info);
    if (ds.pc) { Object.assign(S, { pc: ds.pc, valgt: '', pcTilbud: '', pcPdf: false }); tegn(); si(''); return $('.a-flate', pc).scrollTop = 0; }
    if (ds.tlf) { Object.assign(S, { tlf: ds.tlf, apen: '', ark: '', tlfKunde: -1 }); si(''); return tegn(); }
    if (ds.kalvis) { S.kalVis = ds.kalvis; return tegn(); }
    if (ds.kaldag) { S.kalDag = Math.max(0, Math.min(4, S.kalDag + +ds.kaldag)); return tegn(); }
    if (ds.kalhvem) { S.kalHvem = ds.kalhvem; S.valgt = ''; return tegn(); }
    if (ds.tlfkal) { S.tlfKal = ds.tlfkal; return tegn(); }
    if (ds.tlfdag) { S.tlfDag = Math.max(0, Math.min(4, S.tlfDag + +ds.tlfdag)); return tegn(); }
    if (ds.tlfhvem) { S.tlfHvem = ds.tlfhvem; return tegn(); }
    if (ds.tlfkunde) { S.tlfKunde = +ds.tlfkunde; tegn(); return $('.t-kropp', tlf).scrollTop = 0; }
    if (ds.apne) { if (S.tlf !== 'jobb') S.tlfFra = S.tlf; S.tlf = 'jobb'; S.apen = ds.apne; tegn(); $('.t-kropp', tlf).scrollTop = 0; return $('[data-k="tilbake"]', tlf)?.focus({ preventScroll: true }); }
    if (ds.apnejobb) return apnePcJobb(ds.apnejobb);
    if (ds.pdf) return apnePcJobb(ds.pdf, true);
    if (ds.kunde) { Object.assign(S, { kunde: +ds.kunde, pc: 'kun' }); return tegn(); }
    if (ds.tilbud) { Object.assign(S, { pcTilbud: ds.tilbud, pc: 'tilbud' }); tegn(); return $('[data-k="tilbake"]', pc)?.focus({ preventScroll: true }); }
    if (ds.slipp) { const [a, b] = ds.slipp.split(',').map(Number); const id = S.valgt; flytt(id, a, b); return $(`[data-k="kort-${id}"]`, pc)?.focus({ preventScroll: true }); }
    if (ds.vare) {
      const [id, v, n] = ds.vare.split(','), j = jobb(id), F = FAG[S.fag]; j.varer[v] = (j.varer[v] || 0) + +n; if (j.varer[v] <= 0) delete j.varer[v];
      tegn(); return si(j.varer[v] ? `${F.varer[v][0]}: ${j.varer[v]} ${F.varer[v][1]} på materiallista.${S.pc === 'jobb' && S.pcJobb === id ? ' Kontoret ser det på jobben.' : ''}` : `${F.varer[v][0]} er tatt bort fra materiallista.`);
    }
    if (ds.jobb) {
      const j = jobb(ds.jobb);
      if (!t.hasAttribute('data-flytt') || S.valgt === j.id) return apnePcJobb(j.id);
      S.valgt = j.id; S.valgtFra = { h: j.h, d: j.d, tid: j.tid }; tegn();
      return si(`${tittel(S, j)} er valgt. Velg en dag i kalenderen, eller flytt med piltastene. Trykk på den igjen for å åpne.`);
    }
    switch (ds.gjor) {
      case 'start': return start(ds.id, r);
      case 'ferdig': return Date.now() < (S.sperr || 0) ? undefined : ferdig(ds.id, r);
      case 'godkjenn': return godkjenn(ds.id, r, iTlf);
      case 'notat': return notat(ds.id, r);
      case 'diktat': return diktat();
      case 'slipp': S.valgt = ''; tegn(); return si('Sluppet.');
      case 'flyttjobb': { const j = jobb(ds.id); Object.assign(S, { pc: 'kal', kalVis: 'uke', kalHvem: 'alle', valgt: j.id, valgtFra: { h: j.h, d: j.d, tid: j.tid } }); tegn(); $(`[data-k="kort-${j.id}"]`, pc)?.focus({ preventScroll: true }); return si('Velg en dag i kalenderen, eller flytt med piltastene. Esc angrer.'); }
      case 'nyjobb': return nyJobb(S.nr % 7, S.nr % 8, 'Dra den til en dag.');
      case 'pdf': S.pcPdf = !S.pcPdf; tegn(); return $('.a-flate', pc).scrollTop = 0;
      case 'godta': { const x = S.tilbud.find((y) => y.id === ds.id); x.status = 'godtatt'; tegn(); return si('Tilbudet er godtatt. I verktøyet godtar kunden selv, fra en lenke. Nå kan det settes i kalenderen.'); }
      case 'sendtilbud': { const x = S.tilbud.find((y) => y.id === ds.id); x.status = 'sendt'; tegn(); return si('Tilbudet er merket som sendt. I prøveutgaven sendes ingenting.'); }
      case 'sett': { const x = S.tilbud.find((y) => y.id === ds.id); if (!x || x.satt) return; x.satt = true; S.pcTilbud = ''; return nyJobb(x.tale ? 3 : x.t, x.k, 'Dra den til en dag.'); }
      case 'bilde': { const j = jobb(ds.id); j.bilder++; tegn(); const apen = (S.pc === 'jobb' && S.pcJobb === j.id && !S.pcPdf && harFelt(S, 'bilde')); return apen ? synk('pc', r, `[data-flip="pc-bilder-${j.id}"]`, 'Bildet er lagret på jobben. Kontoret ser det med en gang.', 'Bilde') : si(`Bildet er lagret på ${ordFor(S)[1]} og på ${kordFor(S)[1]}. I verktøyet åpner knappen kameraet.`); }
      case 'sign': { const j = jobb(ds.id); j.sign = true; tegn(); $('.t-sign', tlf)?.classList.add('ny'); return si('Kunden har signert på skjermen. Her er det en eksempelsignatur.'); }
      case 'ark': S.ark = ds.id; return tegn();
      case 'meldavvik': return meldAvvik(+ds.id, r);
      case 'lukk': { const a = S.avvik.find((x) => x.id === ds.id); a.lukket = true; tegn(); return si('Avviket er lukket med tiltak. Den som meldte det, ser det på telefonen.'); }
      case 'bil': S.bil = !S.bil; if (S.bil) S.tlf = 'dag'; tegn(); return si(S.bil ? 'Bil-modus: store knapper for neste jobb, kart, telefon og tale.' : 'Bil-modus er avsluttet.');
      case 'bygg': { const [id, i] = ds.id.split(','); S.gjort[id][+i] = 1; if (id === 'post') return nyJobb(10, POST[+i][0], 'Befaringen er laget fra forespørselen.'); if (id === 'minn') return nyJobb(7, MINN[+i][0], 'Laget fra påminnelsen.'); tegn(); return si('Utkastet er sett over. Ingenting sendes før en person har sagt ja.'); }
    }
  });
  scene.addEventListener('change', (h) => {
    const p = h.target.dataset.punkt; if (!p) return;
    const [id, i] = p.split(','), j = jobb(id); j.sjekk[+i] = h.target.checked ? 1 : 0; tegn();
    const n = j.sjekk.filter(Boolean).length; si(n === 3 ? 'Alle tre punktene er krysset av.' : `${n} av 3 punkter er krysset av.`);
  });
  // Felt i skjemaet og søk: det som skrives, blir i minnet på siden.
  scene.addEventListener('input', (h) => {
    const t = h.target;
    if (t.dataset.felt) { const [id, f] = t.dataset.felt.split(','); jobb(id)[f] = t.value.slice(0, 40); if (S.pc === 'jobb' && S.pcJobb === id) { const y = $('.a-flate', pc)?.scrollTop || 0; pc.innerHTML = tegnPc(S); const fl = $('.a-flate', pc); if (fl) fl.scrollTop = y; } }
    else if ('sok' in t.dataset) { S.sok = t.value.slice(0, 30); tegn(); }
  });
  // Piltaster flytter den valgte jobben i kalenderen. Esc angrer.
  pc.addEventListener('keydown', (h) => {
    if (h.key === 'Escape' && S.valgt) {
      const v = jobb(S.valgt), fra = S.valgtFra, flyttet = v && fra && (fra.h !== v.h || fra.d !== v.d);
      if (flyttet) Object.assign(v, fra);
      const id = S.valgt; S.valgt = ''; S.valgtFra = null; tegn(); $(`[data-k="kort-${id}"]`, pc)?.focus({ preventScroll: true });
      return si(flyttet ? 'Flyttingen er angret.' : 'Sluppet.');
    }
    const k = h.target.closest?.('.kort[data-flytt]'); if (!k) return;
    const j = jobb(k.dataset.jobb), pil = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[h.key];
    if (!pil || S.valgt !== j.id) return;
    h.preventDefault();
    const finnes = (hh, dd) => { const c = $(`.k-celle[data-h="${hh}"][data-d="${dd}"]`, pc); return c && c.offsetParent; };
    const forste = +($('.k-celle', pc)?.dataset.h ?? 0); // første ansatte som vises (filteret kan skjule de andre)
    let nh = j.h === null ? forste : j.h + pil[0], nd = j.d === null ? IDAG : j.d + pil[1];
    if (!finnes(nh, nd)) return;
    flytt(j.id, nh, nd, null, true);
  });
  // Dra med mus. På berøringsskjerm trykker man på jobben og så på dagen, så siden kan rulles som vanlig.
  let dra = null;
  const celleUnder = (x, y) => d.elementFromPoint(x, y)?.closest('.k-celle');
  pc.addEventListener('pointerdown', (h) => {
    if (h.pointerType === 'touch' || h.button) return;
    if (spiller && h.isTrusted) stopp(); // skjermen tegnes på nytt, så kortet må finnes igjen under pekeren
    const k = d.elementFromPoint(h.clientX, h.clientY)?.closest('button.kort[data-flytt]'); if (!k || !pc.contains(k)) return;
    dra = { id: k.dataset.jobb, x: h.clientX, y: h.clientY, k, sp: null };
  });
  addEventListener('pointermove', (h) => {
    if (!dra) return;
    if (!h.buttons) return slipp(h); // knappen ble sluppet utenfor vinduet
    if (!dra.sp) {
      if (Math.hypot(h.clientX - dra.x, h.clientY - dra.y) < 6) return;
      const r = dra.k.getBoundingClientRect();
      dra.sp = dra.k.cloneNode(true); dra.sp.classList.add('spokelse'); dra.sp.removeAttribute('data-flip'); dra.sp.removeAttribute('data-k');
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

  // ---- Oppsettet: firmanavn, fag, farge, ord, utseende, skjemafelt, roller og deler ----
  const startside = (r) => ({ tlf: S.start[r] === 'dag' ? 'dag' : 'kal', pc: S.start[r] === 'tavle' && S.deler.tavle ? 'tavle' : 'kal' });
  function settRolle(hvor, r) {
    if (hvor === 'pc') Object.assign(S, { pcRolle: r, pc: startside(r).pc, pcFra: 'kal', valgt: '', kalHvem: 'alle', pcTilbud: '' });
    else Object.assign(S, { tlfRolle: r, tlf: startside(r).tlf, apen: '', bil: false, ark: '', tlfKunde: -1, tlfHvem: r === 'leder' ? 'alle' : 'mine' });
  }
  // Viser skjemaet på begge skjermene, så en endring i feltene synes med en gang.
  function visSkjema() {
    if (!S.deler.skjema) return;
    if (S.pcRolle === 'leder') Object.assign(S, { pc: 'skj', pcPdf: false });
    const e = eier(S.tlfRolle), j = S.jobber.filter((x) => x.h === e && x.status !== 'ferdig').sort((a, b) => (a.status === 'gar' ? 0 : 1) - (b.status === 'gar' ? 0 : 1) || Math.abs(a.d - IDAG) - Math.abs(b.d - IDAG))[0];
    if (j) { if (S.tlf !== 'jobb') S.tlfFra = S.tlf; Object.assign(S, { tlf: 'jobb', apen: j.id, bil: false }); }
  }
  d.addEventListener('input', (h) => {
    const t = h.target;
    if (!['p-firma', 'p-egen', 'p-init'].includes(t.id)) return;
    if (h.isTrusted) stopp();
    if (t.id === 'p-firma') S.navn = t.value.slice(0, 40);
    else if (t.id === 'p-init') S.init = t.value.replace(/[^\p{L}\p{N}]/gu, '').slice(0, 3);
    else { S.farge = 'egen'; S.egen = t.value; S.rortFarge = true; }
    alt();
  });
  d.addEventListener('change', (h) => {
    const t = h.target, ds = t.dataset; if (!lag.contains(t) || pc.contains(t) || tlf.contains(t)) return;
    const F = () => FAG[S.fag];
    if (t.name === 'fag') { S.fag = t.value; if (!S.rortFarge) S.farge = F().farge; if (!S.rortOrd) S.ord = ''; si(`${F().navn}: ord, ${ordFor(S)[2]} og skjema er byttet.`); }
    else if (t.name === 'farge') { S.farge = t.value; S.rortFarge = true; }
    else if (t.name === 'ord') { S.ord = t.value; S.rortOrd = true; si(`Nå heter det ${ordFor(S)[0].toLowerCase()} overalt.`); }
    else if (t.name === 'kord') { S.kord = t.value; si(`Nå heter det ${kordFor(S)[0].toLowerCase()} overalt.`); }
    else if (t.name === 'tema') { S.tema = t.value; si(t.value === 'auto' ? 'Verktøyet følger enheten: lyst om dagen, mørkt hvis enheten er satt til det.' : `Verktøyet vises ${t.value === 'mork' ? 'mørkt' : 'lyst'}.`); }
    else if (t.name === 'pcrolle') { settRolle('pc', t.value); si(`Kontoret vises som ${rolleNavn(S, t.value).toLowerCase()}.`); }
    else if (t.name === 'tlfrolle') { settRolle('tlf', t.value); si(`Telefonen tilhører nå ${folkOrd(S, eier(t.value))}.`); }
    else if (ds.feltvalg) { S.felt[ds.feltvalg] = t.checked; visSkjema(); const n = ds.feltvalg === 'maal' ? F().maal : FELT.find((x) => x[0] === ds.feltvalg)[1]; si(`${n} er ${t.checked ? 'lagt til i' : 'tatt ut av'} ${F().skjema.toLowerCase()}. Se skjemaet på kontoret og på telefonen.`); }
    else if (ds.tilgang) {
      const [r, hva] = ds.tilgang.split(','); S.tilgang[r][hva] = t.checked;
      if (S.tlfRolle !== r && S.pcRolle !== r) { settRolle('tlf', r); }
      si(`${rolleNavn(S, r)} ${t.checked ? 'ser nå' : 'ser ikke lenger'} ${TILGANG.find((x) => x[0] === hva)[1].toLowerCase()}.`);
    } else if (ds.start) { S.start[ds.start] = t.value; if (S.tlfRolle === ds.start || ds.start !== 'leder') settRolle('tlf', ds.start); if (S.pcRolle === ds.start) settRolle('pc', ds.start); si(`${rolleNavn(S, ds.start)} starter på ${START[t.value].toLowerCase()}.`); }
    else if (ds.del) {
      const id = ds.del; S.deler[id] = t.checked;
      const navn = [...DELER, ...BYGGES].find((x) => x[0] === id)[1], ny = BYGGES.some((x) => x[0] === id), leder = S.pcRolle === 'leder';
      if (t.checked) {
        const pcVis = { tavle: 'tavle', tilbud: 'tilbud', skjema: 'skj', avvik: 'avvik', oversikt: 'oversikt', post: 'post', ai: 'ai', minn: 'minn' }[id];
        if (pcVis && leder) Object.assign(S, { pc: pcVis, pcTilbud: '', valgt: '' });
        if (['bil', 'avvik', 'minn'].includes(id)) Object.assign(S, { tlf: 'dag', apen: '', bil: false });
        if (['vare', 'bilder'].includes(id)) visSkjema();
      }
      si(!t.checked ? `${navn} er slått av.` : ny ? `${navn} finnes ikke ennå, men kan bygges. Den står i menyen på kontoret, merket «Kan bygges».`
        : { regn: 'Tripletex er slått på. Godkjente skjema blir ordre i Tripletex, så dere slipper å føre to ganger.', bil: 'Bil-modus er slått på. Knappen står på Min dag på telefonen.', avvik: 'Avvik er slått på. Meld fra Min dag på telefonen, og se det på kontoret.', oversikt: 'Oversikt er slått på: tall for uka, regnet ut fra kalenderen.', vare: 'Materialliste er slått på. Den føres på jobben på telefonen.', bilder: 'Bilder og PDF er slått på. Ta bilde på jobben, og se PDF-en på kontoret.' }[id] || `${navn} er slått på.`);
    } else return;
    if (h.isTrusted) stopp();
    alt();
  });
  // Knappene i «Tilpass»: én flate er åpen om gangen, og alle er lukket fra start. Trykk på den åpne lukker den.
  const faner = $$('.tp-faner button', lag);
  faner.forEach((f) => f.addEventListener('click', () => {
    const apne = f.getAttribute('aria-expanded') !== 'true';
    faner.forEach((x) => { const pa = x === f && apne; x.setAttribute('aria-expanded', pa); $('#' + x.getAttribute('aria-controls')).hidden = !pa; });
  }));

  // ---- «Vis meg en arbeidsdag»: spiller av de samme handlingene rolig. Første trykk eller tast tar over. ----
  const peker = d.createElement('div'); peker.className = 'sim-peker'; peker.setAttribute('aria-hidden', 'true'); peker.hidden = true; lag.append(peker);
  let px = 0, py = 0;
  async function pek(e) {
    if (!e) return vent(300);
    synlig(e);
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
    $$('.spokelse', lag).forEach((e) => e.remove());
    spillKnapp.querySelector('span').textContent = 'Vis meg en arbeidsdag'; spillKnapp.classList.remove('spiller');
    felt.classList.remove('spiller');
    bildetekst(0, melding || 'Dere har tatt over. Prøv selv.');
    tegn();
  }
  function nullstill() {
    Object.assign(S, { jobber: nyeJobber(), tilbud: nyeTilbud(), avvik: nyTilstand().avvik, gjort: nyTilstand().gjort, pcJobb: '', pcPdf: false, pcTilbud: '', sok: '', kalVis: 'uke', kalDag: IDAG, kalHvem: 'alle', valgt: '', tlfKal: 'uke', tlfDag: IDAG, tlfKunde: -1, apen: '', bil: false, ark: '', kunde: 0, skriver: null, diktat: null, nyPa: '', merk: '' });
    settRolle('pc', S.pcRolle); settRolle('tlf', S.tlfRolle);
  }
  async function spill() {
    const mi = ++tur; spiller = true;
    const endret = S.pcRolle !== 'leder' || S.tlfRolle !== 'montor' || !S.deler.skjema;
    S.pcRolle = 'leder'; S.tlfRolle = 'montor'; S.deler.skjema = true;
    nullstill(); Object.assign(S, { pc: 'kal', tlf: 'kal', tlfHvem: 'mine', enhet: 'pc' }); alt();
    si('Arbeidsdagen starter fra begynnelsen av uka' + (endret ? `, med leder på kontoret, ${folk(S)[0]} på telefonen og skjema slått på.` : '.'));
    spillKnapp.querySelector('span').textContent = 'Stopp'; spillKnapp.classList.add('spiller'); felt.classList.add('spiller');
    const F = FAG[S.fag], o = ordFor(S), f = folk(S)[0], id = 'ja';
    const sjekk = () => { if (mi !== tur) throw new Error('stopp'); };
    const pause = (ms) => vent(rolig.matches ? ms * 0.6 : ms, mi);
    const T = (sel) => $(sel, tlf);
    try {
      // Bildeteksten og begge skjermene skal være synlige mens dagen spilles av.
      // Linja med bildeteksten står fast øverst, og skjermene legges rett under den (Tilpass rulles ut av bildet så lenge).
      const topp = scene.getBoundingClientRect().top - $('.sim-styr').offsetHeight - 8;
      if (Math.abs(topp) > 40) { scrollTo({ top: scrollY + topp, behavior: rolig.matches ? 'auto' : 'smooth' }); await pause(700); }
      // 1. Kontoret flytter en jobb fra torsdag til i dag
      bildetekst(1, `Kontoret flytter ${o[4]} fra torsdag til i dag. Følg med på telefonen.`);
      await pause(900);
      const k = $(`[data-jobb="${id}"]`, pc), mal = $(`.k-celle[data-h="0"][data-d="${IDAG}"]`, pc);
      await pek(k); sjekk();
      let fra = k.getBoundingClientRect();
      if (!rolig.matches) {
        const sp = k.cloneNode(true); sp.classList.add('spokelse'); sp.removeAttribute('data-flip');
        Object.assign(sp.style, { left: fra.left + 'px', top: fra.top + 'px', width: fra.width + 'px' }); lag.append(sp); k.classList.add('dras');
        const m = mal.getBoundingClientRect(), dx = m.left + 4 - fra.left, dy = m.bottom - fra.height - 4 - fra.top;
        const valg = { duration: 950, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' };
        peker.animate([{ transform: `translate(${px}px,${py}px)` }, { transform: `translate(${px + dx}px,${py + dy}px)` }], valg);
        try { await sp.animate([{ transform: 'rotate(1.5deg)' }, { transform: `translate(${dx}px,${dy}px) rotate(1.5deg)` }], valg).finished; } finally { fra = sp.getBoundingClientRect(); sp.remove(); }
        px += dx; py += dy; sjekk();
      }
      const s1 = flytt(id, 0, IDAG, fra); peker.hidden = true; await s1; sjekk();
      visEnhet('tlf'); await pause(2000);
      // 2. Montøren starter
      bildetekst(2, `Ute åpner ${f} kalenderen og trykker Start. Kontoret ser at ${o[1]} pågår.`);
      await pek(T(`[data-gjor="start"][data-id="${id}"]`)); sjekk();
      const s2 = start(id, T(`[data-gjor="start"][data-id="${id}"]`).getBoundingClientRect()); peker.hidden = true; await s2; sjekk();
      visEnhet('pc'); await pause(1900);
      // 3. Skjema, bilde, signatur og notat
      bildetekst(3, `${F.skjema} fylles ut på telefonen${harFelt(S, 'bilde') ? ', med bilde' : ''}${harFelt(S, 'sign') ? ' og signatur' : ''}. Et notat snakkes inn.`);
      visEnhet('tlf'); await pek(T(`[data-apne="${id}"]`)); sjekk();
      Object.assign(S, { tlfFra: 'kal', tlf: 'jobb', apen: id }); tegn();
      for (let i = 0; i < 3; i++) { await pek(T(`[data-punkt="${id},${i}"]`)?.closest('label')); sjekk(); jobb(id).sjekk[i] = 1; tegn(); }
      if (T('[data-gjor="bilde"]')) { await pek(T('[data-gjor="bilde"]')); sjekk(); jobb(id).bilder = 1; tegn(); await pause(350); }
      if (T('[data-gjor="sign"]')) { await pek(T('[data-gjor="sign"]')); sjekk(); jobb(id).sign = true; tegn(); T('.t-sign')?.classList.add('ny'); await pause(900); }
      await pek(T('[data-gjor="notat"]')); sjekk(); peker.hidden = true;
      await notat(id, T('[data-gjor="notat"]')?.getBoundingClientRect()); sjekk();
      await pause(900);
      // 4. Fullfør
      bildetekst(4, `${o[0]} fullføres. Skjemaet går rett til kontoret.`);
      await pek(T('[data-gjor="ferdig"]')); sjekk();
      const s4 = ferdig(id, T('[data-gjor="ferdig"]').getBoundingClientRect()); peker.hidden = true; await s4; sjekk();
      visEnhet('pc'); await pause(2000);
      // 5. Kontoret åpner jobben fra kalenderen og godkjenner
      bildetekst(5, `Kontoret åpner ${o[1]} fra kalenderen, ser over og godkjenner.`);
      await pek($(`[data-jobb="${id}"]`, pc)); sjekk(); apnePcJobb(id); d.activeElement?.blur?.(); await pause(1300);
      await pek($(`[data-gjor="godkjenn"][data-id="${id}"]`, pc)); sjekk();
      const s5 = godkjenn(id, $(`[data-gjor="godkjenn"][data-id="${id}"]`, pc).getBoundingClientRect()); peker.hidden = true; await s5; sjekk();
      visEnhet('tlf'); await pause(1600);
      stopp('Det var en arbeidsdag. Nå kan dere prøve selv.');
    } catch (f2) { if (mi === tur) throw f2; } // avbrutt (stopp, eller besøkeren tok over): ikke en feil
  }
  spillKnapp.addEventListener('click', () => (spiller ? stopp('Stoppet. Prøv selv.') : spill()));
  $('#sim-nytt')?.addEventListener('click', () => { stopp(); avbryt(); nullstill(); tegn(); bildetekst(0, 'Startet på nytt.'); si('Prøveutgaven er satt tilbake til start. Oppsettet deres er beholdt.'); });
  // Besøkeren tar over: første ekte trykk eller tast i en av skjermene stopper avspillingen.
  for (const hva of ['click', 'keydown']) felt.addEventListener(hva, (h) => { if (spiller && h.isTrusted && !h.target.closest('#sim-spill') && h.key !== 'Tab' && h.key !== 'Shift') stopp(); }, true);
  smal.addEventListener('change', tegn);

  // Kom besøkeren fra forsiden, følger firmanavn, fag og farge med i adressen etter # (blir i nettleseren).
  if (location.hash.length > 3 && $('#p-firma') && !$('#prov-lenke')) {
    const p = new URLSearchParams(location.hash.slice(1)), n = (p.get('n') || '').slice(0, 40), c = p.get('c') || '';
    if (n) { S.navn = n; $('#p-firma').value = n; }
    if (Object.hasOwn(FAG, p.get('f') || '')) { S.fag = p.get('f'); S.farge = FAG[S.fag].farge; }
    if (FARGER.some((x) => x[0] === c)) { S.farge = c; S.rortFarge = true; } else if (/^#[0-9a-f]{6}$/i.test(c)) { S.farge = 'egen'; S.egen = c; S.rortFarge = true; }
  }
  d.documentElement.classList.add('prov-klar');
  alt();
})();
