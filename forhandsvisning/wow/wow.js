// «En arbeidsdag» (jobb 1774): mens man ruller, byttes ekte skjermbilder på PC-en og telefonen, steg for steg.
// Uten skript, eller når enheten ber om redusert bevegelse, står stegene under hverandre som vanlige bilder med tekst.
// Rullingen kapres ikke: scenen står fast (position:sticky) og følger bare hvor langt man har rullet. Ingen sporing, ingen nettverkskall ut over bildene.
(() => {
  const rot = document.querySelector('.wow');
  if (!rot || matchMedia('(prefers-reduced-motion: reduce)').matches || !window.requestAnimationFrame) return;
  // Eldre nettlesere og svært lave skjermer får stegene under hverandre i stedet.
  if (!(window.CSS && CSS.supports && CSS.supports('height', '1svh')) || innerHeight < 480) return;
  const B = rot.dataset.bilder;
  // Hvert steg: hvilken skjerm som er i front, og bildene i rekkefølge.
  // v = utsnitt på PC [midt-x, midt-y, forstørrelse], m = utsnitt på smal skjerm. r = ring rundt det som er nytt [x, y, b, h] i bildets egne mål.
  const STEG = [
    { enhet: 'pc', bilder: [{ f: 'pc-1', v: [.4, .72, 1.3], m: [.19, .67, 1.5], r: [618, 267, 120, 48] }, { f: 'pc-2', v: [.5, .5, 1.3], m: [.5, .5, 1.1] }, { f: 'pc-3', v: [.3, .86, 1.7], m: [.23, .86, 1.2], r: [361, 672, 216, 55] }] },
    { enhet: 'tlf', bilder: [{ f: 'tlf-2', r: [14, 241, 362, 274] }] },
    { enhet: 'tlf', bilder: [{ f: 'tlf-3' }, { f: 'tlf-4', r: [33, 499, 108, 106] }] },
    { enhet: 'tlf', bilder: [{ f: 'bil-2' }, { f: 'bil-3' }, { f: 'bil-4' }, { f: 'bil-5' }] },
    { enhet: 'tlf', merke: 'Kundens telefon', bilder: [{ f: 'kunde-1', r: [16, 149, 358, 60] }, { f: 'kunde-2', r: [16, 137, 358, 122] }] },
    { enhet: 'pc', merke: 'Kundens telefon', bilder: [{ f: 'pc-5', v: [.3, .3, 1.3], m: [.1, .24, 1.25], r: [18, 261, 1244, 66] }] },
  ];
  // Det telefonen viser før jobben er lagt inn (montørens dag slik den var).
  const FOR = { tlf: 'tlf-1' };
  const MAAL = { pc: [1280, 800], tlf: [390, 844] };
  const N = STEG.length;

  const el = (navn, klasse, far) => { const e = document.createElement(navn); if (klasse) e.className = klasse; if (far) far.append(e); return e; };
  const bane = rot.querySelector('.wow-bane'), scene = rot.querySelector('.wow-scene'), liste = rot.querySelector('.wow-steg');
  const tekster = [...liste.children];
  const brett = el('div', 'wow-brett', scene);
  // Skjermleser: scenen er pynt; beskrivelsen av bildene flyttes inn i teksten til hvert steg, og de statiske bildene tas bort så de ikke hentes.
  brett.setAttribute('aria-hidden', 'true');
  tekster.forEach((li) => {
    const fig = li.querySelector('.wow-statisk'); if (!fig) return;
    const alt = [...fig.querySelectorAll('img')].map((i) => i.alt).filter(Boolean).join(' ');
    if (alt) { const sp = el('span', 'p-skjult', li.querySelector('.wow-tekst')); sp.textContent = ' Bildet viser: ' + alt; }
    fig.remove();
  });
  const enheter = {};
  for (const [navn, merke] of [['pc', 'Kontoret'], ['tlf', 'Montørens telefon']]) {
    const fig = el('div', 'wow-enhet wow-' + navn, brett);
    const skjerm = el('div', 'wow-skjerm', fig);
    const stabel = el('div', 'wow-stabel', skjerm);
    const lapp = el('p', 'wow-merke', fig); lapp.textContent = merke;
    enheter[navn] = { fig, skjerm, stabel, lapp, bilder: [], W: 0, H: 0, w: 0, h: 0, sist: '' };
  }
  // Alle bildene legges oppå hverandre i den rekkefølgen de vises; de senere tones inn over de tidligere.
  // Steg med flere bilder får lengre rulling, så hvert bilde rekker å stå stille.
  const VEKT = STEG.map((s) => 1 + .55 * (s.bilder.length - 1)), SUM = VEKT.reduce((a, b) => a + b, 0), U = 1 / SUM;
  const G = VEKT.reduce((a, v) => (a.push(a[a.length - 1] + v * U), a), [0]);
  const TONE = 0.1 * U;
  rot.style.setProperty('--wow-n', SUM.toFixed(2));
  for (const [navn, f] of Object.entries(FOR)) {
    const e = enheter[navn], img = el('img', 'paa', e.stabel);
    img.alt = ''; img.decoding = 'async'; img.dataset.src = B + f + '.webp'; [img.width, img.height] = MAAL[navn];
    e.bilder.push({ img, ring: null, start: 0, slutt: 0, steg: 0, forst: true, v: [.5, .5, 1], m: [.5, .5, 1], paa: true });
  }
  STEG.forEach((s, i) => {
    const e = enheter[s.enhet], n = s.bilder.length;
    s.bilder.forEach((b, j) => {
      const img = el('img', '', e.stabel);
      img.alt = ''; img.decoding = 'async'; img.dataset.src = B + b.f + '.webp';
      [img.width, img.height] = MAAL[s.enhet];
      let ring = null;
      if (b.r) {
        ring = el('i', 'wow-ring', e.stabel);
        const [x, y, w, h] = b.r, [bw, bh] = MAAL[s.enhet];
        ring.style.cssText = `left:${x / bw * 100}%;top:${y / bh * 100}%;width:${w / bw * 100}%;height:${h / bh * 100}%`;
      }
      const naar = (k) => G[i] + U * VEKT[i] * k / n;
      const start = naar(j), slutt = j + 1 < n ? naar(j + 1) : i + 1 < N ? G[i + 1] : 2;
      e.bilder.push({ img, ring, start, slutt, steg: i, forst: e.bilder.length === 0, v: b.v || [.5, .5, 1], m: b.m || b.v || [.5, .5, 1] });
    });
  });
  rot.classList.add('wow-paa');

  const smal = matchMedia('(max-width: 899px)');
  const maal = () => {
    for (const e of Object.values(enheter)) {
      e.W = e.skjerm.clientWidth; e.H = e.skjerm.clientHeight; e.w = e.stabel.offsetWidth; e.h = e.stabel.offsetHeight; e.sist = '';
    }
    tegn();
  };
  const klem = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const myk = (t) => t * t * (3 - 2 * t);
  let aktiv = -1, ventet = false, sistF = -1, varFast = false;

  function tegn() {
    ventet = false;
    const r = bane.getBoundingClientRect(), lengde = r.height - scene.offsetHeight;
    if (r.bottom < -innerHeight || r.top > 2 * innerHeight) { if (varFast) { document.documentElement.classList.remove('wow-fast'); varFast = false; } return; }
    const p = lengde > 0 ? klem((scene.getBoundingClientRect().top - r.top) / lengde) : 0;
    let i = 0; while (i < N - 1 && p >= G[i + 1]) i++;
    // Hvilken skjerm som er i front: glir over i starten av hvert steg.
    const mal = (k) => STEG[k].enhet === 'tlf' ? 1 : 0;
    const fra = i > 0 ? mal(i - 1) : mal(0);
    const f = fra + (mal(i) - fra) * myk(klem((p - G[i]) / (.22 * U)));
    if (Math.abs(f - sistF) > 0.002) { brett.style.setProperty('--f', f.toFixed(3)); sistF = f; }
    // Knappen nederst på telefon viker mens scenen står fast, så skjermbildet får plassen.
    const fast = p > 0 && p < 1;
    if (fast !== varFast) { document.documentElement.classList.toggle('wow-fast', fast); varFast = fast; }
    if (i !== aktiv) {
      aktiv = i;
      tekster.forEach((li, k) => { li.classList.toggle('paa', k === i); li.classList.toggle('for', k < i); });
      const merke = STEG[i].merke || 'Montørens telefon';
      setTimeout(() => { if (aktiv === i) enheter.tlf.lapp.textContent = merke; }, 250);
    }
    for (const e of Object.values(enheter)) {
      let vx = 0, vy = 0, vs = 0, satt = false;
      for (const b of e.bilder) {
        // Bildet byttes når man har rullet forbi punktet; selve toningen går på tid, så man aldri blir stående midt mellom to bilder.
        const paa = b.forst || p >= b.start;
        if (paa !== b.paa) { b.img.classList.toggle('paa', paa); b.paa = paa; }
        if (b.ring) { const rp = p >= b.start && p < b.slutt; if (rp !== b.rp) { b.ring.classList.toggle('paa', rp); b.rp = rp; } }
        // Utsnittet glir mot dette bildets utsnitt like før og mens det tones inn.
        const u = smal.matches ? b.m : b.v, k = b.forst ? 1 : myk(klem((p - b.start + 2 * TONE) / (2 * TONE)));
        if (!satt) { [vx, vy, vs] = u; satt = true; } else { vx += (u[0] - vx) * k; vy += (u[1] - vy) * k; vs += (u[2] - vs) * k; }
      }
      const s = Math.max(vs, e.W / e.w, e.H / e.h);
      const x = klem(e.W / 2 - vx * e.w * s, e.W - e.w * s, 0), y = klem(e.H / 2 - vy * e.h * s, e.H - e.h * s, 0);
      const tr = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) scale(${s.toFixed(4)})`;
      if (tr !== e.sist) { e.stabel.style.transform = tr; e.sist = tr; }
    }
  }
  const be = () => { if (!ventet) { ventet = true; requestAnimationFrame(tegn); } };

  // Bildene hentes først når delen nærmer seg, så første skjerm ikke blir tregere: de to første stegene litt før, resten når delen er på skjermen.
  const hent = (alle) => { for (const e of Object.values(enheter)) for (const b of e.bilder) if (!b.img.src && (alle || b.steg < 2)) b.img.src = b.img.dataset.src; };
  // Ingenting hentes før besøkeren har begynt å rulle, så bildene aldri konkurrerer med første skjerm.
  const start = () => {
    if (!('IntersectionObserver' in window)) return hent(true);
    const se = (marg, alle) => { const io = new IntersectionObserver((t) => { if (t.some((x) => x.isIntersecting)) { hent(alle); io.disconnect(); } }, { rootMargin: marg }); io.observe(bane); };
    se('60% 0px', false); se('0px', true);
  };
  if (scrollY > 0) start(); else addEventListener('scroll', start, { passive: true, once: true });
  addEventListener('scroll', be, { passive: true });
  let rs = 0; addEventListener('resize', () => { cancelAnimationFrame(rs); rs = requestAnimationFrame(maal); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(maal);
  maal();
})();
