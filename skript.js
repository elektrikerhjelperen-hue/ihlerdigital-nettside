// Ihler Digital – eget, lokalt skript (jobb 1463). Ingen sporing, ingen informasjonskapsler, ingenting hentes utenfra.
// Siden virker uten dette: all tekst står i HTML, miniutgaven av verktøyet styres av CSS, og lederne står tent.
(() => {
  const d = document, rot = d.documentElement;
  const $ = (s, e = d) => e.querySelector(s), $$ = (s, e = d) => [...e.querySelectorAll(s)];
  const rolig = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---- 1. Lederne får strøm etter hvert som man ruller -------------------------
  // «Fronten» ligger 62 % ned på skjermen (og går helt til bunnen på slutten av siden). Over fronten er lederne tent.
  const led = $$('.led, .f-klemme'), gren = $$('.gren, .akse, .tapp');
  let geo = [], gg = [], maal = 0, naa = 0, ramme = 0, H = 0;
  function maalOpp() {
    const y0 = scrollY, logo = $('.topp .logo img');
    const periode = parseFloat(getComputedStyle(rot).getPropertyValue('--p')) * 28 / 13;
    const start = logo ? logo.getBoundingClientRect().top + y0 + logo.offsetHeight * 4 / 64 : 0;
    geo = led.map((e) => {
      const r = e.getBoundingClientRect();
      let topp = r.top + y0, bunn = r.bottom + y0;
      if (e.matches('.topp')) topp = start;
      if (e.matches('.f-klemme')) {
        const s = $$('.sving', e).find((x) => x.getBoundingClientRect().height);
        if (s) bunn = s.getBoundingClientRect().top + y0;
        topp = bunn - innerHeight * 4;
      }
      // De gule og grønne feltene skal fortsette i takt fra logoen og ned, også over skjøtene mellom delene.
      const m = (((topp - start) % periode) + periode) % periode;
      e.style.setProperty('--fase', (-m).toFixed(2) + 'px');
      return [e, topp, bunn, -1];
    });
    gg = gren.map((e) => [e, e.getBoundingClientRect().top + y0]);
    H = rot.scrollHeight;
  }
  function front() {
    const vh = innerHeight, rest = H - vh - scrollY;
    return rest < vh * 0.38 ? scrollY + vh - Math.max(0, rest) : scrollY + vh * 0.62;
  }
  function tegn() {
    ramme = 0;
    naa += (maal - naa) * 0.28;
    if (Math.abs(maal - naa) < 0.5) naa = maal;
    for (const g of geo) {
      const u = Math.round(Math.max(0, Math.min(g[2] - g[1], g[2] - naa)));
      if (g[3] === u) continue;
      g[3] = u;
      g[0].style.setProperty('--ulyst', u + 'px');
      if (g[0].matches('.f-klemme')) g[0].classList.toggle('pa', u === 0);
    }
    for (const [e, y] of gg) e.classList.toggle('pa', naa >= y + 8);
    if (naa !== maal) ramme = requestAnimationFrame(tegn);
  }
  const rull = () => { maal = front(); if (!ramme) ramme = requestAnimationFrame(tegn); };
  if (!rolig && led.length) {
    const paaNytt = () => { maalOpp(); rull(); };
    maalOpp(); naa = maal = front(); tegn();
    addEventListener('scroll', rull, { passive: true });
    addEventListener('resize', paaNytt);
    addEventListener('load', paaNytt);
    if (d.fonts) d.fonts.ready.then(paaNytt);
    if ('ResizeObserver' in window) new ResizeObserver(paaNytt).observe(d.body);
  }

  // ---- 2. Miniutgaven av verktøyet ----------------------------------------------
  // CSS gjør selve byttet. Skriptet legger til: bryterne følger firmaet, punktene i lista blir stående avkrysset,
  // og en rolig runde gjennom firmaene første gang miniutgaven kommer til syne (stopper ved første trykk).
  const skap = $('.f-skredder');
  if (skap) {
    const forvalg = { std: ['kal', 'kun', 'til', 'skj'], ror: ['kal', 'kun', 'til', 'skj', 'pos'], tre: ['kal', 'kun', 'til', 'skj', 'ai'], luft: ['kal', 'kun', 'til', 'skj', 'ai', 'pos'] };
    const brytere = $$('.bryter input', skap);
    let rortBrytere = false, rort = false, tur = [];
    const merk = (...k) => k.forEach((x) => skap.classList.add('v-' + x));
    const stopp = () => { tur.forEach(clearTimeout); tur = []; };
    const settBrytere = (liste) => brytere.forEach((b, i) => setTimeout(() => {
      if (!rortBrytere) b.checked = liste.includes(b.id.slice(2));
    }, rolig ? 0 : 90 * i));
    skap.addEventListener('change', (h) => {
      const t = h.target, ekte = h.isTrusted;
      if (ekte) { rort = true; stopp(); }
      if (t.name === 'firma') {
        if (ekte && t.id !== 'f-std') merk('utseende', 'skjema', 'ord', 'egen');
        if (!rortBrytere) settBrytere(forvalg[t.id.slice(2)]);
      } else if (t.name === 'rolle') {
        if (ekte) merk('rolle');
      } else if (ekte) {
        rortBrytere = true; merk('deler');
      }
    });
    skap.addEventListener('pointerdown', () => { rort = true; stopp(); });
    const velg = (id) => { const r = $('#f-' + id); r.checked = true; r.dispatchEvent(new Event('change', { bubbles: true })); };
    if (!rolig && 'IntersectionObserver' in window) {
      const io = new IntersectionObserver(([p]) => {
        if (rort) { io.disconnect(); return; }
        if (!p.isIntersecting) { stopp(); return; }
        if (tur.length) return;
        tur = ['ror', 'tre', 'luft', 'std'].map((id, i) => setTimeout(() => {
          if (!rort) velg(id);
          if (id === 'std') io.disconnect();
        }, 1500 + 2400 * i));
      }, { threshold: 0.5 });
      io.observe($('.vt', skap));
    }
  }
})();
