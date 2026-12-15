// Strek-ikoner (som i prototypen), laget med createElementNS – ingen innerHTML.
const SVG = 'http://www.w3.org/2000/svg';

const STIER = {
  innboks: [['path', { d: 'M22 12h-6l-2 3h-4l-2-3H2' }], ['path', { d: 'M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z' }]],
  idag: [['circle', { cx: 12, cy: 12, r: 4 }], ['path', { d: 'M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4' }]],
  kommende: [['rect', { x: 3, y: 4, width: 18, height: 18, rx: 2 }], ['path', { d: 'M16 2v4M8 2v4M3 10h18' }]],
  kalender: [['rect', { x: 3, y: 4, width: 18, height: 18, rx: 2 }], ['path', { d: 'M16 2v4M8 2v4M3 10h18M7 14h2M11 14h2M15 14h2M7 18h2M11 18h2' }]],
  tavle: [['rect', { x: 3, y: 3, width: 5, height: 14, rx: 1 }], ['rect', { x: 10, y: 3, width: 5, height: 9, rx: 1 }], ['rect', { x: 17, y: 3, width: 4, height: 6, rx: 1 }]],
  skjemaer: [['path', { d: 'M10 6h11M10 12h11M10 18h11' }], ['path', { d: 'm3 6 1.5 1.5L7 5M3 12l1.5 1.5L7 11M3 18l1.5 1.5L7 17' }]],
  ferdig: [['circle', { cx: 12, cy: 12, r: 10 }], ['path', { d: 'm8 12 3 3 5-6' }]],
  dokumenter: [['path', { d: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z' }]],
  slettet: [['path', { d: 'M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14' }]],
  kunde: [['circle', { cx: 12, cy: 8, r: 4 }], ['path', { d: 'M4 21a8 8 0 0 1 16 0' }]],
  kunder: [['circle', { cx: 9, cy: 8, r: 4 }], ['path', { d: 'M2 21a7 7 0 0 1 14 0M16 4a4 4 0 0 1 0 8M22 21a7 7 0 0 0-5-6.7' }]],
  medlemmer: [['circle', { cx: 9, cy: 8, r: 4 }], ['path', { d: 'M2 21a7 7 0 0 1 14 0M19 8v6M16 11h6' }]],
  pluss: [['path', { d: 'M12 5v14M5 12h14' }]],
  kamera: [['path', { d: 'M3 8a2 2 0 0 1 2-2h2l2-2h6l2 2h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z' }], ['circle', { cx: 12, cy: 13, r: 3.5 }]],
  notat: [['path', { d: 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z' }]],
  sok: [['circle', { cx: 11, cy: 11, r: 7 }], ['path', { d: 'm20 20-3.5-3.5' }]],
  materiell: [['path', { d: 'M21 8 12 3 3 8v8l9 5 9-5z' }], ['path', { d: 'm3 8 9 5 9-5M12 13v8' }]],
  avvik: [['path', { d: 'M12 3 2 20h20z' }], ['path', { d: 'M12 10v4M12 17.5v.5' }]],
  sjekk: [['rect', { x: 3, y: 3, width: 18, height: 18, rx: 3 }], ['path', { d: 'm8 12 3 3 5-6' }]],
};

export function ikon(navn, { storrelse = 18, klasse = 'ikon' } = {}) {
  const s = document.createElementNS(SVG, 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('width', String(storrelse));
  s.setAttribute('height', String(storrelse));
  s.setAttribute('aria-hidden', 'true');
  s.setAttribute('class', `${klasse} ikon-${navn}`);
  for (const [tag, attr] of STIER[navn] ?? []) {
    const e = document.createElementNS(SVG, tag);
    for (const [k, v] of Object.entries(attr)) e.setAttribute(k, String(v));
    s.append(e);
  }
  return s;
}
