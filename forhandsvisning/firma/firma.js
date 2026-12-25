// Siden på /forhandsvisning/firma/ (jobb 2794). Alt innhold er synlig uten dette skriptet.
// Skriptet gir bare den glidende markøren i menyen og rolig innfasing. Ingen nettverkskall, ingen lagring.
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
})();
