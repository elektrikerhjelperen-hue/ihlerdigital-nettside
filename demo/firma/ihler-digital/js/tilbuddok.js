// Tilbudet etter firmaets mal (jobb 1644) som dokument på skjermen: forhåndsvisningen i appen (PC og telefon), siden kunden
// får lenke til, og (med redigering) selgerens skjerm. PDF-en lages av samme innhold i tilbudpdf.js.
// All tekst settes med textContent (biter fra tilbudmal.js); bilder bare fra firmaets egne filer (BILDE_RE), lenker bare https.
import { el } from './ui.js';
import { biter, fyllInn, plassVerdier, krTekst, belop, prisTabell, oppsummeringRader, synlige, tomtBrev, brevHarTekst, BILDE_RE, LENKE_RE } from './tilbudmal.js';

// Fargene og skriftene i malen → CSS-variabler på dokumentet (CSSOM, CSP-en tillater ikke style-attributt).
const VAR = { aksent: '--td-aksent', aksent_lys: '--td-aksent-lys', mork: '--td-mork', tekst: '--td-tekst', dempet: '--td-dempet', etikett: '--td-etikett', linje: '--td-linje', flate: '--td-flate', svak: '--td-svak', skrift_overskrift: '--td-skrift-o', skrift_tekst: '--td-skrift' };

/**
 * d = arkData(tilbud) med innhold (tilbudets kopi av malen) og selger_navn.
 * rediger = null (kunden ser det) eller { endre(blokk), veksle(blokk), lukket?: Set, lukk?(id) }: hver blokk får «Endre» og
 * «Skjul/Vis», og skjulte blokker vises blekt med «Skjult for kunden». Med lukket/lukk (jobb 1783) kan en blokk legges sammen
 * til bare linja med navnet («Åpne» / «Legg sammen») – bare i selgerens visning, kunden ser alltid alt.
 * etter = elementer som legges sist inni dokumentet (vilkår, kontaktinfo).
 */
export function tilbudDokument(d, { rediger = null, etter = [] } = {}) {
  const inn = d.innhold;
  const v = plassVerdier(d);
  const linjer = d.linjer ?? [];
  const f = (t) => fyllInn(t, v, linjer);
  const stil = {};
  for (const [k, x] of Object.entries(inn.utseende ?? {})) if (VAR[k]) stil[VAR[k]] = x;

  /** Tekst med **fet**, ==gul==, lenker og linjeskift, plassholdere fylt ut. */
  const tx = (tag, tekst, attr = {}) => el(tag, attr, ...biter(f(tekst)).map((b) => {
    if (b.br) return el('br');
    let n = b.lenke && LENKE_RE.test(b.lenke) ? el('a', { href: b.lenke, target: '_blank', rel: 'noopener noreferrer', tekst: b.t }) : document.createTextNode(b.t);
    if (b.gul) n = el('mark', {}, n);
    if (b.fet) n = el('strong', {}, n);
    return n;
  }));
  const har = (s) => typeof s === 'string' && f(s).trim() !== '';
  const avsnitt = (liste, klasse = '') => (liste ?? []).filter(har).map((t) => tx('p', t, klasse ? { klasse } : {}));
  /** Bilde fra firmaets mal. Mangler fila, skjules det (dokumentet står uten hull). */
  const bilde = (b, klasse = '') => {
    if (!b?.bilde || !BILDE_RE.test(b.bilde)) return '';
    const img = el('img', { src: b.bilde, alt: b.alt ?? '', klasse: `td-bilde ${klasse}`.trim(), decoding: 'async', 'data-bilde': b.bilde });
    if (Number.isInteger(b.bredde) && b.bredde > 0) img.style.setProperty('--td-b', `${Math.min(b.bredde, 640)}px`);
    img.addEventListener('error', () => { img.hidden = true; img.dataset.mangler = ''; const fig = img.closest('figure'); if (fig) fig.hidden = true; });
    return img;
  };
  const overskrift = (b, tag = 'h2') => {
    const strek = !['kant', 'ramme'].includes(b.stil) && !['liten', 'del'].includes(b.storrelse);
    return [
      har(b.etikett) ? tx('p', b.etikett, { klasse: 'td-etikett' }) : '',
      har(b.tittel) ? tx(tag, b.tittel, { klasse: `td-h td-h-${b.storrelse ?? 'normal'}${strek ? ' td-strek' : ''}` }) : '',
    ];
  };

  const LAG = {
    topp: (b) => [
      el('div', { klasse: 'td-stripe' }),
      el('div', { klasse: 'td-topprad' },
        b.logo ? el('div', { klasse: 'td-logo' }, bilde(b.logo)) : el('div'),
        el('div', { klasse: 'td-toppmerker' }, ...(b.merker ?? []).map((m) => bilde(m))))],
    tittel: (b) => [
      har(b.etikett) ? tx('p', b.etikett, { klasse: 'td-etikett' }) : '',
      tx('h1', b.tittel ?? '', { klasse: 'td-h1 td-strek' }),
      har(b.undertittel) ? tx('p', b.undertittel, { klasse: 'td-under' }) : ''],
    prisboks: (b) => [el('div', { klasse: 'td-prisboks' },
      el('div', { klasse: 'td-pris-v' },
        har(b.etikett) ? tx('p', b.etikett, { klasse: 'td-liten' }) : '',
        tx('p', b.pris ?? '{pris}', { klasse: 'td-pris', 'data-pris': '' }),
        har(b.tekst) ? tx('p', b.tekst, { klasse: 'td-liten' }) : ''),
      (b.felt ?? []).length ? el('div', { klasse: 'td-pris-h' }, ...(b.felt ?? []).map((x) => el('div', { klasse: 'td-felt' },
        har(x.tittel) ? tx('p', x.tittel, { klasse: 'td-felt-t' }) : '', har(x.tekst) ? tx('p', x.tekst, { klasse: 'td-liten' }) : ''))) : '')],
    liste: (b) => [...overskrift(b), el('ul', { klasse: `td-liste${b.kolonner === 1 ? ' en' : ''}` },
      ...(b.punkter ?? []).filter(har).map((p) => el('li', {}, el('span', { klasse: 'td-hake', 'aria-hidden': 'true', tekst: '✓' }), tx('span', p))))],
    brev: (b) => [har(b.hilsen) && brevHarTekst(b) ? tx('p', b.hilsen, { klasse: 'td-hilsen' }) : '', ...avsnitt(b.avsnitt, 'td-brod'),
      b.bilde ? el('figure', { klasse: 'td-figur' }, bilde(b), har(b.bildetekst) ? tx('figcaption', b.bildetekst) : '') : ''],
    tekst: (b) => {
      const priser = (b.priser ?? []).filter((p) => har(p.pris));
      const prisBoks = priser.length ? el('div', { klasse: 'td-smaapris' }, ...priser.map((p) => [tx('p', p.etikett ?? '', { klasse: 'td-liten' }), tx('p', p.pris, { klasse: 'td-pris-m' })]).flat()) : '';
      const deler = (b.deler ?? []).map((x) => el('div', { klasse: 'td-del' }, har(x.tittel) ? tx('h3', x.tittel, { klasse: 'td-h3' }) : '', ...avsnitt(x.avsnitt, 'td-brod-l')));
      const tekst = avsnitt(b.avsnitt, b.stil === 'kant' ? 'td-brod-l' : 'td-brod');
      const fig = b.bilde ? el('figure', { klasse: `td-figur td-plass-${b.plass ?? 'under'}` }, bilde(b), har(b.bildetekst) ? tx('figcaption', b.bildetekst) : '') : '';
      const kropp = b.plass === 'venstre' && b.bilde
        ? [el('div', { klasse: 'td-to' }, fig, el('div', {}, ...tekst, prisBoks))]
        : [...tekst, fig, prisBoks];
      return [...overskrift(b), ...kropp, ...deler, har(b.fot) ? tx('p', b.fot, { klasse: 'td-fot' }) : ''];
    },
    kort: (b) => [...overskrift(b), ...avsnitt(b.avsnitt, 'td-brod'),
      el('div', { klasse: `td-kort td-kort-${b.oppsett ?? 'rader'}` }, ...(b.kort ?? []).map((k) => el('div', { klasse: 'td-k' },
        b.oppsett === 'media' ? '' : bilde(k),
        el('div', { klasse: 'td-k-tekst' },
          har(k.kilde) ? tx('p', k.kilde, { klasse: 'td-etikett' }) : '',
          har(k.tittel) ? tx('h3', k.tittel, { klasse: 'td-h3' }) : '',
          har(k.tekst) ? tx('p', k.tekst, { klasse: 'td-brod-l' }) : '',
          k.lenke?.url && LENKE_RE.test(k.lenke.url) ? el('a', { href: k.lenke.url, target: '_blank', rel: 'noopener noreferrer', klasse: 'td-lenke', tekst: f(k.lenke.tekst ?? k.lenke.url) }) : ''))))],
    nummerert: (b) => [...overskrift(b),
      b.bilde ? el('figure', { klasse: 'td-figur' }, bilde(b), har(b.bildetekst) ? tx('figcaption', b.bildetekst) : '') : '',
      el('ol', { klasse: 'td-nr' }, ...(b.punkter ?? []).filter((p) => har(p.tittel) || har(p.tekst)).map((p, i) => el('li', {},
        el('span', { klasse: 'td-nr-tall', 'aria-hidden': 'true', tekst: String(i + 1) }),
        el('div', {}, har(p.tittel) ? tx('h3', p.tittel, { klasse: 'td-h3 stor' }) : '', har(p.tekst) ? tx('p', p.tekst, { klasse: 'td-brod-m' }) : ''))))],
    oppsummering: (b) => {
      const rader = oppsummeringRader(linjer, b);
      return [el('div', { klasse: 'td-ramme' },
        har(b.tittel) ? tx('h2', b.tittel, { klasse: 'td-h td-h-normal' }) : '',
        el('table', { klasse: 'td-opps' }, el('tbody', {},
          ...rader.map((r) => el('tr', { klasse: r.tilvalg ? 'tilvalg' : (r.pakke ? 'pakke' : '') }, tx('td', r.tekst), el('td', { klasse: 'tall', tekst: krTekst(r.sum) }))),
          el('tr', { klasse: 'sum' }, tx('td', b.sumtekst ?? 'Å betale, inkl. mva.'), el('td', { klasse: 'tall', 'data-sum': '', tekst: krTekst(d.sum_ore ?? 0) })))),
        har(b.tekst) ? tx('p', b.tekst, { klasse: 'td-liten l' }) : '')];
    },
    pristabell: (b) => {
      const p = prisTabell(linjer, b);
      const H = b.hoder ?? ['Varer', 'Antall', 'Pris pr. stk', 'Rabatt', 'Sum inkl. mva'];
      const S = b.summer ?? ['Sum rabatter', 'Sum ekskl. mva', 'Mva', 'Sum total'];
      return [...overskrift(b),
        el('table', { klasse: 'td-felttabell' }, el('tbody', {}, ...(b.felt ?? []).map((x) => el('tr', { klasse: x.fet ? 'fet' : '' }, tx('th', x.navn ?? '', { scope: 'row' }), tx('td', x.verdi ?? ''))))),
        har(b.undertittel) ? tx('h3', b.undertittel, { klasse: 'td-h3' }) : '',
        el('div', { klasse: 'td-rull' }, el('table', { klasse: 'td-varer' },
          el('thead', {}, el('tr', {}, ...H.map((h, i) => el('th', { klasse: i ? 'tall' : '', tekst: f(h) })))),
          el('tbody', {},
            ...p.rader.map((r) => el('tr', {}, el('td', { tekst: r.navn }), el('td', { klasse: 'tall', tekst: String(r.antall) }), el('td', { klasse: 'tall', tekst: belop(r.pris_eks) }),
              el('td', { klasse: 'tall', tekst: `${r.rabatt} %` }), el('td', { klasse: 'tall', tekst: belop(r.sum) }))),
            ...[[S[0], p.rabatter], [S[1], p.eks], [S[2], p.mva]].map(([n, x]) => el('tr', { klasse: 'sumrad' }, el('td', { colspan: '4', klasse: 'tall', tekst: f(n) }), el('td', { klasse: 'tall', tekst: belop(x) }))),
            el('tr', { klasse: 'sumrad total' }, el('td', { colspan: '4', klasse: 'tall', tekst: f(S[3]) }), el('td', { klasse: 'tall', 'data-total': '', tekst: belop(p.total) }))))),
        har(b.gyldig) ? tx('p', b.gyldig, { klasse: 'td-gyldig' }) : ''];
    },
    merker: (b) => [har(b.tekst) ? tx('p', b.tekst, { klasse: 'td-svak' }) : '', el('hr', { klasse: 'td-hr' }),
      har(b.tittel) ? tx('p', b.tittel, { klasse: 'td-svak' }) : '', el('div', { klasse: 'td-logoer' }, ...(b.logoer ?? []).map((m) => bilde(m)))],
  };

  // Verdier som blir klassenavn: bare kjente (data kan ikke legge på andre klasser).
  const KJENT = { stil: ['kant'], plass: ['under', 'midt', 'venstre'], oppsett: ['rader', 'kolonner', 'media'], storrelse: ['stor', 'normal', 'liten', 'del'] };
  const blokker = (rediger ? inn.blokker : synlige(inn)).map((b) => {
    const r = { ...b };
    for (const [k, lov] of Object.entries(KJENT)) if (r[k] != null && !lov.includes(r[k])) delete r[k];
    return r;
  });
  const ark = el('div', { klasse: 'td-ark' });
  let panel = null;
  for (const b of blokker) {
    const lag = LAG[b.type];
    if (!lag) continue;
    const sek = el('section', { klasse: `td-b td-type-${b.type}${b.stil ? ` td-stil-${b.stil}` : ''}${b.strek ? ' td-skille' : ''}${b.av || tomtBrev(b) ? ' td-av' : ''}`, 'data-blokk': b.id, 'data-type': b.type },
      ...(b.stil === 'kant' ? [el('div', { klasse: 'td-kant' }, ...lag(b).flat())] : lag(b).flat()));
    if (rediger) {
      const lukket = !!rediger.lukket?.has(b.id);
      if (lukket) sek.classList.add('td-lukket');
      sek.prepend(el('div', { klasse: 'td-verktoy' },
        el('span', { klasse: 'td-verktoy-navn', tekst: blokkNavn(b) + (b.av ? ' · skjult for kunden' : (tomtBrev(b) ? ' · uten tekst, vises ikke for kunden' : '')) }),
        rediger.lukk ? el('button', { type: 'button', klasse: 'knapp lys liten', 'data-lukk': b.id, 'aria-expanded': String(!lukket), tekst: lukket ? 'Åpne' : 'Legg sammen', onclick: () => rediger.lukk(b.id) }) : '',
        el('button', { type: 'button', klasse: 'knapp lys liten', 'data-veksle': b.id, tekst: b.av ? 'Vis' : 'Skjul', onclick: () => rediger.veksle(b) }),
        ['topp', 'oppsummering'].includes(b.type) ? '' : el('button', { type: 'button', klasse: 'knapp lys liten', 'data-endre': b.id, tekst: 'Endre', onclick: () => rediger.endre(b) })));
    }
    if (b.panel) {
      if (!panel) { panel = el('div', { klasse: 'td-panel' }); ark.append(panel); }
      panel.append(sek);
    } else { panel = null; ark.append(sek); }
  }
  // Vilkårene kan også legges sammen i selgerens visning (lange og like i alle tilbud).
  for (const e of etter) {
    if (!rediger?.lukk || !(e instanceof Element) || !e.matches('[data-vilkar]')) continue;
    const lukket = !!rediger.lukket?.has('vilkar');
    e.classList.toggle('td-lukket', lukket);
    e.prepend(el('div', { klasse: 'td-verktoy' }, el('span', { klasse: 'td-verktoy-navn', tekst: 'Vilkår' }),
      el('button', { type: 'button', klasse: 'knapp lys liten', 'data-lukk': 'vilkar', 'aria-expanded': String(!lukket), tekst: lukket ? 'Åpne' : 'Legg sammen', onclick: () => rediger.lukk('vilkar') })));
  }
  ark.append(...etter.filter(Boolean));
  return el('article', { klasse: `td${rediger ? ' td-rediger' : ''}`, 'data-tilbuddok': '', 'data-mal': inn.mal, stil }, ark);
}

/**
 * Delene som er like i alle tilbud (firmaets faste tekster, bilder, logoer, vilkår) – lagt sammen når forhåndsvisningen åpnes
 * (jobb 1783: forhåndsvisningen var svært lang på PC). Det som endres per tilbud står åpent: tittel, pris, brev og prisoversikt.
 */
export function fasteDeler(innhold) {
  const FAST = ['liste', 'tekst', 'kort', 'nummerert', 'merker'];
  return [...(innhold?.blokker ?? []).filter((b) => FAST.includes(b?.type)).map((b) => b.id), 'vilkar'];
}

/** Kort navn på en blokk i redigeringen: overskriften, ellers typen. */
export function blokkNavn(b) {
  const t = b.type === 'brev' ? '' : String(b.tittel ?? '').replace(/\*\*|==/g, '').split('\n')[0].trim();
  const NAVN = { topp: 'Logo og merker', tittel: 'Tittel', prisboks: 'Prisboks', liste: 'Punktliste', brev: 'Brev', tekst: 'Tekst', kort: 'Bilder med tekst', nummerert: 'Nummerert liste', oppsummering: 'Prisoversikt', pristabell: 'Pristabell', merker: 'Logoer nederst' };
  return t ? (t.length > 40 ? `${t.slice(0, 38)}…` : t) : NAVN[b.type] ?? b.type;
}
