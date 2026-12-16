// Forsiden fra jobb 1846 («MotionSites-forsøket», jobb 1801). Alt innhold er synlig uten dette skriptet.
// Skriptet gir: glidende markør i menyen, ord som fylles mens man ruller, innfasing av delene og et motiv som driver litt.
(() => {
  const rolig = matchMedia('(prefers-reduced-motion: reduce)');
  const rot = document.documentElement;

  // Menyen: den mørke markøren glir til lenka man peker på eller har fokus på.
  const meny = document.querySelector('.ms-meny'), glid = meny && meny.querySelector('.ms-glid');
  if (meny && glid) {
    const lenker = [...meny.querySelectorAll('a')];
    const til = (a) => {
      lenker.forEach((l) => l.classList.toggle('paa', l === a));
      if (!a) { glid.style.opacity = 0; return; }
      glid.style.width = a.offsetWidth + 'px';
      glid.style.transform = `translateX(${a.offsetLeft}px)`;
      glid.style.opacity = 1;
    };
    lenker.forEach((a) => { a.addEventListener('pointerenter', () => til(a)); a.addEventListener('focus', () => til(a)); a.addEventListener('blur', () => til(null)); });
    meny.addEventListener('pointerleave', () => til(null));
  }

  if (rolig.matches || !('IntersectionObserver' in window)) return;
  rot.classList.add('ms-js');

  // Innfasing: én gang, når delen kommer inn på skjermen.
  const io = new IntersectionObserver((treff) => {
    for (const t of treff) if (t.isIntersecting) { t.target.classList.add('inn'); io.unobserve(t.target); }
  }, { threshold: .15, rootMargin: '0px 0px -6% 0px' });
  document.querySelectorAll('[data-vis]').forEach((e) => io.observe(e));

  // Utsagnet: hvert ord blir sitt eget element og fylles i leserekkefølge.
  const ord = document.querySelector('[data-ord]');
  let n = 0;
  if (ord) {
    const deler = ord.textContent.trim().split(/\s+/);
    n = deler.length;
    ord.textContent = '';
    deler.forEach((d, i) => { const s = document.createElement('span'); s.textContent = d; s.style.setProperty('--i', i); ord.append(s, i < n - 1 ? ' ' : ''); });
    ord.style.setProperty('--p', 0);
  }
  const motiv = document.querySelector('[data-driv]'), helt = document.querySelector('.ms-helt');
  const bred = matchMedia('(min-width: 1000px)');

  let venter = false, sistP = -1, sistY = -1;
  const tegn = () => {
    venter = false;
    if (ord) {
      const r = ord.getBoundingClientRect(), vh = innerHeight;
      const p = Math.min(1, Math.max(0, (vh * .82 - r.top) / (r.height + vh * .3)));
      const v = +(p * (n + 4)).toFixed(2);
      if (v !== sistP) { sistP = v; ord.style.setProperty('--p', v); }
    }
    if (motiv && helt) {
      const y = bred.matches && scrollY < helt.offsetHeight ? Math.round(scrollY * .12) : 0;
      if (y !== sistY) { sistY = y; motiv.style.transform = y ? `translate3d(0,${y}px,0)` : ''; }
    }
  };
  const be = () => { if (!venter) { venter = true; requestAnimationFrame(tegn); } };
  addEventListener('scroll', be, { passive: true });
  addEventListener('resize', be);
  tegn();
})();
