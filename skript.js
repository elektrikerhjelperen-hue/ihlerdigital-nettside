// Ihler Digital – eget, lokalt skript (jobb 1463, lagt om i jobb 1471). Ingen sporing, ingen informasjonskapsler, ingenting hentes utenfra.
// Siden virker uten dette: all tekst står i HTML, og miniutgaven av verktøyet styres av CSS.
(() => {
  const d = document;
  const $ = (s, e = d) => e.querySelector(s), $$ = (s, e = d) => [...e.querySelectorAll(s)];
  const rolig = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---- 1. Delene trer rolig fram etter hvert som man ruller ----------------------
  // Bare det som ligger under skjermkanten når siden åpnes, får vente. Det som alt er synlig, røres ikke.
  if (!rolig && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver((treff) => treff.forEach((t) => {
      if (t.isIntersecting || t.boundingClientRect.top < 0) { t.target.classList.remove('venter'); io.unobserve(t.target); }
    }), { rootMargin: '0px 0px -8% 0px' });
    for (const e of $$('.vis, .merke')) if (e.getBoundingClientRect().top > innerHeight) { e.classList.add('venter'); io.observe(e); }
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
    // Tastatur: runden stopper også når noe i miniutgaven får fokus, så ingenting bytter under den som tabber.
    skap.addEventListener('focusin', () => { rort = true; stopp(); });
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
