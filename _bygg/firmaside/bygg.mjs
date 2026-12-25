// Bygger /forhandsvisning/firma/ (jobb 2794) etter tegningene i ~/Apper-filer/Firma/pakkeside/ (jobb 2784).
//   node _bygg/firmaside/bygg.mjs   All tekst står her. Det som ikke er ferdig, merkes med k('<nummer>') og står i lofter.json.
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
const ROT = '/forhandsvisning/firma/', DEMO = '/demo/nettside/', UT = resolve(import.meta.dirname, '../..' + ROT);
const { kommer: KOMMER, ute: UTE } = JSON.parse(readFileSync(join(import.meta.dirname, 'lofter.json'), 'utf8'));
const EPOST = 'support@ihlerdigital.no';
const MAIL = `mailto:${EPOST}?subject=Demo&amp;body=${encodeURIComponent('Firma:\r\nFag:\r\nHvor mange er dere:\r\nDette vil vi se:\r\n')}`;
const pil = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><use href="#pil"/></svg>', hoyre = '<span aria-hidden="true">&nbsp;→</span>';
// Merket forsvinner når linja er slettet fra lofter.json. Et ukjent nummer i «ute» stopper bygget.
const k = (id) => { if (UTE[id]) throw new Error(`${id} er tatt ut av siden`); return KOMMER[id] ? ` <span class="kommer" data-lofte="${id}">Kommer</span>` : ''; };
const reklameKommer = !!KOMMER.R9;

const hode = (tittel, beskrivelse) => `<!doctype html>
<html lang="nb">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>${tittel}</title>
<meta name="description" content="${beskrivelse}">
<meta name="color-scheme" content="light dark">
<meta name="theme-color" content="#f0f3f0" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#101613" media="(prefers-color-scheme: dark)">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="preload" href="/fonter/sourceserif.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/fonter/schibsted.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${ROT}firma.css">
<script src="${ROT}firma.js" defer></script>
</head>
<body>
<a class="hopp" href="#innhold">Hopp til innholdet</a>
<svg width="0" height="0" aria-hidden="true" class="ms-ikoner"><defs>
<symbol id="pil" viewBox="0 0 24 24"><path d="M7 17 17 7M9 7h8v8"/></symbol>
</defs></svg>
`;
const MENY = [['#jobben', 'En jobb'], ['verktoy/', 'Verktøy'], ['nettside/', 'Nettside'], ['reklame/', 'Reklame']];
const topp = (her) => `<header class="ms-topp">
<a class="ms-logo" href="${ROT}" aria-label="Ihler Digital, til forsiden"><img class="lys-bare" src="/bilder/merke/logo-lys.svg" alt="" width="211" height="32"><img class="mork-bare" src="/bilder/merke/logo-mork.svg" alt="" width="211" height="32"></a>
<nav class="ms-meny" aria-label="Hovedmeny"><i class="ms-glid" aria-hidden="true"></i>${MENY.map(([h, t]) => `<a href="${ROT}${h}"${h === her ? ' aria-current="page"' : ''}>${t}</a>`).join('')}</nav>
<a class="ms-knapp" href="${MAIL}">Be om demo${pil}</a>
</header>`;
const kontakt = (tekst) => `<section class="ms-kontakt" id="kontakt" aria-labelledby="h-kontakt">
<h2 id="h-kontakt" data-vis>Be om en demo</h2>
<p data-vis style="--n:1">${tekst} Pris får dere på e-post.</p>
<p data-vis style="--n:2"><a class="ms-knapp ms-lys" href="${MAIL}">Skriv til ${EPOST}${pil}</a></p>
</section>`;
const foto = (f, navn) => `<a href="https://commons.wikimedia.org/wiki/File:${f}">${navn}</a>`, lis = (l, navn) => `<a href="https://creativecommons.org/licenses/${l}">${navn}</a>`;
const fot = `<footer class="ms-fot">
<img src="/bilder/merke/logo-mork.svg" alt="Ihler Digital" width="158" height="24" loading="lazy">
<nav aria-label="Bunnmeny">${MENY.slice(1).map(([h, t]) => `<a href="${ROT}${h}">${t}</a>`).join('')}<a href="/apper/">Alle apper og personvern</a><a href="mailto:${EPOST}">${EPOST}</a></nav>
<p>Ihler Digital er et merkenavn for Varmepumpebrødrene AS, Ål. Foretaksregisteret, org.nr.&nbsp;935&nbsp;436&nbsp;389.</p>
<small>Iddefjord Rør, Skakadalen Laft, Maurnes Motorverksted og Sundekleiv Maler er oppdiktede firmaer. Folkene, jobbene og telefonnumrene finnes ikke. Bildene fra jobber og hus er eksempelbilder: kraner av ${foto('Stopcock_2013_000.JPG', 'Veronidae')} og ${foto('Stopcock_2013_003.jpg', 'Veronidae')} (${lis('by-sa/3.0/', 'CC BY-SA 3.0')}) og ${foto('Ball_valve_in_household.jpg', 'NVgt156')} (${lis('by-sa/4.0/', 'CC BY-SA 4.0')}), laftevegg av ${foto('Cabin_Window_(Unsplash).jpg', 'Steinar Engeland')} (CC0) og hus under berg av ${foto('Helleren_jossingfjord_hvitt_hus_id_34551.jpg', 'GAD')} (${lis('by-sa/3.0/no/', 'CC BY-SA 3.0 Norge')}). Bildene er beskåret, og på innlegget har vi tegnet på gule lapper. Innlegget kan brukes videre på lisensen ${lis('by-sa/4.0/', 'CC BY-SA 4.0')}.</small>
</footer>
</body>
</html>
`;
const B = `${ROT}bilder/`;
const tlf = (fil, alt, tekst, { lat = true, h = 1688 } = {}) => `<figure class="rd-tlf"><img src="${B}${fil}" alt="${alt}" width="780" height="${h}"${lat ? ' loading="lazy" decoding="async"' : ''}>${tekst ? `<figcaption>${tekst}</figcaption>` : ''}</figure>`;
const pc = (fil, alt, tekst, zoom = '', lat = true) => `<figure><div class="rd-pc"${zoom ? ` style="${zoom}"` : ''}><img src="${B}${fil}" alt="${alt}" width="1920" height="1200"${lat ? ' loading="lazy" decoding="async"' : ''}></div>${tekst ? `<figcaption>${tekst}. <a href="${B}${fil}">Se hele bildet</a></figcaption>` : ''}</figure>`;
const innlegg = (tekst) => `<figure><div class="inl">
<img class="inl-ett" src="${B}innlegg-for-etter.webp" alt="Innlegget: til venstre den gamle krana med en gul lapp der det står 1961, til høyre nye kuleventiler med en gul lapp der det står I dag. Begge lappene har firmanavnet." width="1080" height="1350" loading="lazy" decoding="async">
<div class="inl-tekst"><strong>Iddefjord Rør</strong><p>Denne hovedkrana i Aremark hadde stått siden 1961, og gikk ikke rundt lenger.</p><p>Nå står det en kuleventil der, med gul lapp på. Kjenn på din egen. Går den tregt, ring før det lekker.</p></div>
</div><figcaption>${tekst}</figcaption></figure>`;

// ------------------------------------------------------------------ Jobben, steg for steg
const steg = [
  { naar: 'Søndag 21.14', h: 'Gerd finner rørleggeren og skriver',
    p: ['Hovedkrana i kjelleren går ikke rundt. Hun skriver det i skjemaet på nettsiden til Iddefjord Rør.'],
    lenke: [`${DEMO}iddefjord-ror/`, 'Åpne nettsiden til Iddefjord Rør'],
    bilder: `<div class="rd-bilder to rd-kort">${tlf('side-iddefjord-ror.webp', 'Forsiden til Iddefjord Rør på telefon: «Rørlegger i Halden», et bilde av en hovedkran og en gul lapp med telefonnummer.', 'Nettsiden')}${tlf('skjema.webp', 'Skjemaet på nettsiden, fylt ut: ny hovedkran, Gerd Solli, Aremark, og at krana sitter fast.', 'Skjemaet', { h: 2180 })}</div>` },
  { naar: 'Mandag 07.10', h: 'Meldingen ligger i verktøyet',
    p: ['Marit på kontoret ser den under Henvendelser. Hun ringer Gerd, får adressen og setter jobben på Amir tirsdag klokka åtte.'],
    lenke: [`${ROT}verktoy/`, 'Om verktøyet'],
    bilder: `<div class="rd-bilder">${pc('v1-henvendelser-pc.webp', 'Henvendelser i verktøyet på kontoret: meldingen fra Gerd Solli med knappene Ring, Lag kunde og Ferdig.', 'Henvendelser på kontoret', '--zb:2.1;--zx:26;--zy:18;--zf:4/3')}${pc('v3-kalender-pc.webp', 'Ukekalenderen på kontoret. Jobben hos Gerd Solli står på Amir tirsdag fra åtte til ti.', 'Kalenderen samme morgen', '--zb:2.1;--zx:10;--zy:8;--zf:4/3')}</div>` },
  { naar: 'Tirsdag 08.05', h: 'Amir har jobben på telefonen',
    p: ['Han har adressen, nummeret og notatet fra kontoret. Han tar bilde av den gamle krana før han begynner, og av den nye når han er ferdig.'],
    bilder: `<div class="rd-bilder to">${tlf('v4-mindag-tlf.webp', 'Min dag på telefonen til Amir: jobben hos Gerd Solli i Aremark med knappene Naviger, Ring, Ferdig og Ta bilde.', 'Min dag')}${tlf('v5-bilder-tlf.webp', 'Jobben på telefonen med bildene av den gamle og den nye krana.', 'Bildene ligger på jobben')}</div>` },
  { naar: 'Tirsdag 10.20', h: 'Amir melder jobben ferdig',
    p: ['Han krysser av sjekklista og fører to timer og en kuleventil. På kontoret står sjekklista på kunden, sammen med bildene.'],
    bilder: `<div class="rd-bilder pc-tlf">${pc('v7-kundekort-pc.webp', 'Kundekortet til Gerd Solli på kontoret: jobben står som ferdig, med den utfylte sluttkontrollen og de tre bildene.', 'Kundekortet på kontoret', '--zb:1.35;--zx:1.5;--zy:52;--zf:5/2')}${tlf('v6-ferdig-tlf.webp', 'Sjekklista på telefonen: punktene er krysset av, to timer og «Kuleventil 3/4"».'.replace('"', '&quot;'), 'Sjekklista hos Amir')}</div>` },
  { naar: `Fredag 14.00${k('R9')}`, h: 'Bildene blir et innlegg og en jobb på nettsiden',
    p: ['Av bildene fra jobben skal vi lage et innlegg. Kjersti, som er daglig leder, leser det og legger det ut selv.', 'Gerd må først si ja til at bildene brukes. Navnet og adressen hennes skal ikke stå der.'],
    lenke: [`${ROT}reklame/`, 'Om reklamen'],
    bilder: `<div class="rd-bilder to">${innlegg('En prøve på innlegget, med eksempelbilder')}${tlf('jobber-med-ny.webp', 'Siden «Jobber vi har gjort» hos Iddefjord Rør. Øverst står «Hovedkran som satt fast, Aremark» med ett bilde før og ett etter.', 'Jobben øverst på nettsiden, med eksempelbilder')}</div>` },
];
const forside = hode('Ihler Digital – jobbverktøy og nettside for håndverksfirmaer', 'Vi er elektrikere, og lager jobbverktøy og nettside til håndverksfirmaer. Det kunden skriver på nettsiden, ligger i verktøyet på kontoret. Ihler Digital, Ål i Hallingdal.') + `<main id="innhold">

<section class="ms-helt hr-helt" aria-labelledby="h1">
${topp('')}
<div class="ms-venstre">
<p class="ms-etikett ms-opp" style="--n:0">Ihler Digital, Ål i Hallingdal</p>
<h1 id="h1" class="ms-opp" style="--n:1">Vi er elektrikere. Vi lager jobbverktøy og nettside til håndverks&shy;firmaer.</h1>
<p class="ms-ingress ms-opp" style="--n:2">Kunden skriver på nettsiden deres. Meldingen ligger i verktøyet på kontoret, og jobben på telefonen til den som skal gjøre den.</p>
<p class="ms-valg ms-opp" style="--n:3"><a class="ms-knapp ms-gran" href="${MAIL}">Be om demo på e-post${pil}</a><a class="ms-lenke" href="#jobben">Følg en jobb</a></p>
<p class="ms-merk ms-opp" style="--n:3">Bildene viser én jobb hos Iddefjord Rør, et firma vi har diktet opp.</p>
</div>
<ol class="hr" aria-label="Én jobb i tre bilder">
<li class="hr-a ms-opp" style="--n:4"><p class="hr-nar">Søndag 21.14</p><p class="hr-hva">Kunden skriver på nettsiden</p><a href="#jobben" class="hr-bilde hr-tlf"><img src="${B}skjema.webp" alt="Skjemaet på nettsiden til rørleggeren, fylt ut: ny hovedkran i Aremark, og at krana sitter fast." width="780" height="2180" fetchpriority="high"></a></li>
<li class="hr-b ms-opp" style="--n:6"><p class="hr-nar">Tirsdag 08.05</p><p class="hr-hva">Jobben ligger på telefonen</p><a href="#jobben" class="hr-bilde hr-tlf"><img src="${B}v4-mindag-tlf.webp" alt="Min dag på telefonen til rørleggeren: bytte av hovedkran i Aremark, med knappene Naviger, Ring, Ferdig og Ta bilde." width="1170" height="2532"></a></li>
<li class="hr-c ms-opp" style="--n:8"><p class="hr-nar">Fredag 14.00${k('R9')}</p><p class="hr-hva">Bildene blir et innlegg</p><a href="#jobben" class="hr-bilde hr-inl"><img src="${B}innlegg-for-etter.webp" alt="Innlegget: den gamle krana og de nye kuleventilene, med gule lapper der det står 1961 og I dag. Eksempelbilder." width="1080" height="1350"></a></li>
</ol>
</section>

<div class="ms-stripe">
<span>Ål i Hallingdal</span>
<span>Org.nr&nbsp;935&nbsp;436&nbsp;389</span>
</div>

<section class="rd" id="jobben" aria-labelledby="h-jobben">
<div class="rd-hode" data-vis><h2 id="h-jobben">Én jobb, fra søndag kveld til fredag</h2><p>Rørleggerfirmaet er oppdiktet. Nettsiden og verktøyet finnes, og bildene er tatt der.${reklameKommer ? ' Det siste steget er et utkast og kan ikke bestilles ennå.' : ''}</p></div>
<ol class="rd-liste">
${steg.map((s) => `<li class="rd-steg">
<div class="rd-tekst" data-vis><p class="rd-nar">${s.naar}</p><h3>${s.h}</h3>${s.p.map((x) => `<p>${x}</p>`).join('')}${s.lenke ? `<a class="rd-del" href="${s.lenke[0]}">${s.lenke[1]}${hoyre}</a>` : ''}</div>
${s.bilder}
</li>`).join('\n')}
</ol>
</section>

<section class="ms-data" id="deler" aria-labelledby="h-deler">
<div class="ms-data-hode" data-vis><h2 id="h-deler">Det vi lager</h2></div>
<dl class="stor">
<div data-vis style="--n:0"><dt><a href="${ROT}verktoy/">Verktøy</a></dt><dd>Kalender, kunder, skjema og bilder på telefon og PC.</dd></div>
<div data-vis style="--n:1"><dt><a href="${ROT}nettside/">Nettside</a></dt><dd>Inntil fem sider og et skjema som går rett til verktøyet. Fire eksempler kan åpnes nå.${KOMMER.N3 ? ' Ingen kunde har fått sin side på nett ennå.' : ''}</dd></div>
<div data-vis style="--n:2"><dt><a href="${ROT}reklame/">Reklame</a>${k('R9')}</dt><dd>Innlegg laget av bilder fra jobbene deres.</dd></div>
</dl>
</section>

<section class="ms-data papir" id="data" aria-labelledby="h-data">
<div class="ms-data-hode" data-vis><h2 id="h-data">Dataene er deres</h2></div>
<div class="hv" data-vis style="--n:1"><p>Andre firmaer ser dem ikke. Kunder, jobber, skjema og bilder leverer vi ut når dere ber om det.</p></div>
</section>

<section class="ms-data" id="elektrikerhjelpen" aria-labelledby="h-eh">
<div class="ms-data-hode" data-vis><h2 id="h-eh">Hvem vi er</h2></div>
<div class="hv" data-vis style="--n:1"><p>Vi er elektrikere i full jobb i Ål i Hallingdal. Vi har også laget Elektrikerhjelpen, en app for elektrikere og lærlinger som ligger i App Store og Google Play.</p>
<p class="ms-valg"><a class="ms-lenke" href="/elektrikerhjelpen/">Om Elektrikerhjelpen${hoyre}</a><a class="ms-lenke" href="https://apps.apple.com/no/app/elektrikerhjelpen/id6795866616">App Store</a><a class="ms-lenke" href="https://play.google.com/store/apps/details?id=com.Elektrikerhjelpen">Google Play</a></p></div>
</section>

${kontakt('Skriv firmanavn og fag. Dere får en lenke til verktøyet med deres navn og farge, fylt med eksempeljobber.')}
</main>

` + fot;

// ------------------------------------------------------------------ Produktsidene
const vei = (her) => `<p class="pr-vei">${MENY.slice(1).map(([h, t]) => `<a href="${ROT}${h}"${h === her ? ' aria-current="page"' : ''}>${t}</a>`).join('')}</p>`;
const rader = (l) => `<ul class="pr-rader">${l.map(([h, p, id]) => `<li data-vis><h3>${h}${id ? k(id) : ''}</h3><p>${p}</p></li>`).join('')}</ul>`;
const produkt = ({ her, tittel, beskrivelse, h1, ingress, status = '', valg, merk, motiv, bred = true, ekstra = '', farTittel, far, dereTittel = 'Dette gjør dere', dere, ikke, neste, slutt }) => hode(tittel, beskrivelse) + `<main id="innhold">
<section class="pr-topp" aria-labelledby="h1">
${topp(her)}
<div class="pr-helt${bred ? ' bred' : ''}">
<div class="pr-tekst">
${vei(her)}
<h1 id="h1">${h1}</h1>
<p class="ms-ingress">${ingress}</p>
${status}<p class="ms-valg">${valg}</p>
<p class="ms-merk">${merk}</p>
</div>
${motiv}
</div>
</section>
${ekstra}
<section class="pr-del" aria-labelledby="h-far">
<h2 id="h-far" data-vis>${farTittel}</h2>
${rader(far)}
</section>

<section class="pr-del flate" aria-labelledby="h-dere">
<h2 id="h-dere" data-vis>${dereTittel}</h2>
<ul class="pr-rader enkel">${dere.map((x) => `<li data-vis><p>${x}</p></li>`).join('')}</ul>
<p class="pr-ikke" data-vis><b>Ikke med:</b> ${ikke}</p>
</section>

<section class="pr-neste">
<p data-vis>${neste[0]}</p>
<a class="ms-lenke" href="${ROT}${neste[1]}">${neste[2]}${hoyre}</a>
</section>
${slutt ? '\n' + kontakt(slutt) + '\n' : ''}</main>

` + fot;
const beOm = `<a class="ms-knapp ms-gran" href="${MAIL}">Be om demo på e-post${pil}</a>`;
const EKS = [['iddefjord-ror', 'Iddefjord Rør', 'Rørlegger'], ['skakadalen-laft', 'Skakadalen Laft', 'Lafter og hyttebygger'], ['maurnes-motor', 'Maurnes Motorverksted', 'Småmotor og påhengsmotor'], ['sundekleiv-maler', 'Sundekleiv Maler', 'Maler']];

const sider = {
  'index.html': forside,
  'nettside/index.html': produkt({
    her: 'nettside/', tittel: 'Nettside for håndverksfirmaer – Ihler Digital', beskrivelse: 'Inntil fem sider og et skjema som går rett til jobbverktøyet. Laget av elektrikere i Ål i Hallingdal.',
    h1: 'Nettside som sier hva dere gjør, hvor, og hvordan folk får tak i dere',
    ingress: 'Inntil fem sider og et skjema. Vi skriver og tegner den ut fra det dere svarer på ti spørsmål.',
    status: KOMMER.N3 ? '<p class="pr-status">Vi har laget fire eksempler. Ingen kunde har fått sin side på nett ennå.</p>\n' : '',
    valg: `<a class="ms-knapp ms-gran" href="#eksempler">Åpne eksemplene</a><a class="ms-lenke" href="${ROT}#jobben">Se hvor meldingen går</a>`,
    merk: 'Firmaene er oppdiktet. Sidene er laget slik vi ville laget dem for en kunde.',
    motiv: `<div class="pr-motiv tre">${tlf('side-iddefjord-ror.webp', 'Forsiden til Iddefjord Rør: «Rørlegger i Halden», med en gul lapp på hovedkrana.', '', { lat: false })}${tlf('side-skakadalen-laft.webp', 'Forsiden til Skakadalen Laft: «Vi lafter hytter i Vang i Valdres».', '', { lat: false })}${tlf('side-maurnes-motor.webp', 'Forsiden til Maurnes Motorverksted med tavla over maskiner som er inne.', '', { lat: false })}</div>`,
    ekstra: `
<section class="pr-del flate" id="eksempler" aria-labelledby="h-eks">
<h2 id="h-eks" data-vis>Fire sider dere kan åpne</h2>
<p data-vis>Skriv gjerne i skjemaet. Det havner i testverktøyet vårt, og ingen ringer.</p>
<ul class="eks">${EKS.map(([id, navn, fag]) => `<li><a href="${DEMO}${id}/"><img src="${B}side-${id}.webp" alt="" width="780" height="1688" loading="lazy" decoding="async"><span>${navn}</span><small>${fag}</small></a></li>`).join('')}</ul>
</section>
`,
    farTittel: 'Dette er med',
    far: [
      ['Inntil fem sider', 'For eksempel forside, det dere gjør mest av, jobber dere har gjort og kontakt. Teksten skriver vi av det dere forteller.'],
      ['Skjema', `Det kunden skriver, ligger under Henvendelser i verktøyet.${KOMMER.N2 ? ' Foreløpig må dere altså ha verktøyet for å bruke skjemaet.' : ''}`],
      ['Telefon først', 'Siden tegnes for telefonen. Nummeret kan ringes med ett trykk fra første skjerm.'],
      ['Google-profilen', 'Vi hjelper dere å rette åpningstider, fag og bilder, så det stemmer med nettsiden. Profilen er gratis hos Google og er deres.'],
      ['Eget domene', 'Domenet skal stå i firmaets navn. Har dere et fra før, bruker vi det.', 'N3'],
      ['Skjemaet på e-post', 'For dere som ikke har verktøyet.', 'N2'],
      ['Jobber rett fra verktøyet', 'Dere velger en jobb i verktøyet, og den legges under «Jobber vi har gjort».', 'R13'],
    ],
    dere: ['Svarer på ti spørsmål om firmaet', 'Sender ti bilder og logoen', 'Leser utkastet og sier hva som er feil'],
    ikke: 'nettbutikk, logo, profilpakke og annonser. Vi kan ikke love plass i søk eller kart. Når vi hjelper med Google-profilen, gjelder <a href="https://support.google.com/business/answer/7163406?hl=no">Googles råd om å bruke hjelpere</a>.',
    neste: ['Har dere verktøyet, ligger meldingen fra skjemaet der.', 'verktoy/', 'Om verktøyet'],
    slutt: 'Skriv firmanavn og fag, og hvilken av de fire sidene som ligner mest på det dere vil ha.',
  }),
  'verktoy/index.html': produkt({
    her: 'verktoy/', tittel: 'Verktøy for håndverksfirmaer – Ihler Digital', beskrivelse: 'Kalender, kunder, skjema og bilder på telefonen ute og på PC-en på kontoret. Laget av elektrikere i Ål i Hallingdal.',
    h1: 'Jobbene, kundene og bildene på ett sted',
    ingress: 'Kalender, kunder, skjema og bilder på telefonen ute og på PC-en på kontoret. Vi setter det opp med firmaets navn, farge, skjemaer og ord.',
    valg: `${beOm}<a class="ms-lenke" href="/prov/">Prøv det selv</a>`,
    merk: 'Bildene er fra verktøyet, med det oppdiktede firmaet Iddefjord Rør.',
    motiv: `<div class="pr-motiv pc-tlf">${pc('v3-kalender-pc.webp', 'Ukekalenderen på kontoret med jobbene til alle ansatte.', '', '', false)}${tlf('v4-mindag-tlf.webp', 'Min dag på telefonen: dagens jobber med Naviger, Ring, Ferdig og Ta bilde.', '', { lat: false })}</div>`,
    farTittel: 'Dette er med',
    far: [
      ['Kalender', 'Kontoret ser hele uka for alle. Hver ansatt ser sin egen dag på telefonen.'],
      ['Kunder', 'Jobber, skjema og bilder står på kunden, så dere ser hva som ble gjort sist.'],
      ['Skjema og sjekkliste', 'Deres egne punkter. Den som gjør jobben, krysser av og fører timer og materiell før jobben meldes ferdig.'],
      ['Bilder', 'Tas på telefonen og ligger på jobben og på kunden.'],
      ['Tillegg', 'Henvendelser fra et skjema på nettsiden, tilbud dere kan snakke inn på telefonen, og avviksmeldinger. Vi slår på det dere trenger.'],
      ['Tripletex', 'Kunder og ordre går over, så de ikke må føres to ganger.', 'R17'],
    ],
    dere: ['Forteller på e-post hvordan dere jobber', 'Sender logo, skjemaene dere bruker i dag og hvem som skal være med', 'Tar det i bruk og sier fra om det som mangler'],
    ikke: 'regnskap og lønn. Timene står i skjemaet på jobben, men må fortsatt føres i lønnssystemet deres. Verktøyet åpnes i nettleseren og kan legges på hjemskjermen. Det er ikke en egen app i App Store.',
    neste: ['Nettsiden dere har, kan lenke til skjemaet i verktøyet. Vi kan også lage en ny.', 'nettside/', 'Om nettsiden'],
    slutt: 'Skriv firmanavn og fag. Dere får en lenke til verktøyet med deres navn og farge, fylt med eksempeljobber.',
  }),
  'reklame/index.html': produkt({
    her: 'reklame/', tittel: 'Reklame for håndverksfirmaer – Ihler Digital', beskrivelse: 'Kommer: innlegg laget av bilder fra firmaets egne jobber. Firmaet legger ut selv. Ihler Digital, Ål i Hallingdal.', bred: false,
    h1: 'Innlegg laget av jobbene dere har gjort',
    ingress: 'Bildene ligger alt på jobben i verktøyet. Av dem skal vi lage en bildeserie eller en kort film, som dere leser og legger ut selv.',
    status: reklameKommer ? `<p class="pr-status">${k('R9').trim()}Reklame kan ikke bestilles ennå. Verktøyet finnes nå.</p>\n` : '',
    valg: `<a class="ms-knapp ms-gran" href="${ROT}verktoy/">Se verktøyet</a><a class="ms-lenke" href="${ROT}#jobben">Følg en jobb</a>`,
    merk: 'Innlegget er en prøve. Firmaet er oppdiktet, og bildene er eksempelbilder.',
    motiv: `<div class="pr-motiv">${innlegg('En prøve på innlegget, med eksempelbilder')}</div>`,
    farTittel: reklameKommer ? 'Slik skal det bli' : 'Dette er med',
    far: [
      ['Før og etter', 'Hva som var galt, hva dere gjorde, og hva folk selv kan sjekke. I riktig format for Facebook og Instagram.', 'R9'],
      ['Spør huseieren først', 'Dere får en ferdig SMS som spør om lov. Innlegget sier hva og hvilken kommune, ikke navn og adresse.', 'R11'],
      ['Jobben på nettsiden', 'Har dere nettsiden fra oss, kan den samme jobben stå under «Jobber vi har gjort».', 'R13'],
    ],
    dereTittel: reklameKommer ? 'Dette blir deres del' : 'Dette gjør dere',
    dere: ['Ta bilder før og etter, slik mange gjør i dag', 'Skrive kort hva som ble gjort', 'Lese innlegget og legge det ut'],
    ikke: 'vi legger ikke ut på kontoene deres, kjører ikke annonser og kommer ikke og filmer. Vi kan ikke love at noen ringer.',
    neste: ['I verktøyet kan dere samle bildene på hver jobb alt nå.', 'verktoy/', 'Om verktøyet'],
    slutt: reklameKommer ? '' : 'Skriv firmanavn og fag.',
  }),
};
for (const [fil, html] of Object.entries(sider)) { const f = join(UT, fil); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, html); }
console.log('Bygget', Object.keys(sider).join(', '));
