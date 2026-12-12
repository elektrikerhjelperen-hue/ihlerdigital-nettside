// Forslag etter Taste Skill (jobb 1628, 1630): toppens høyde måles så heroen fyller nøyaktig én skjerm, ordene i ett avsnitt tennes ved rulling, og telefonlinjen vises når heroens knapp er borte. Ingen sporing.
(() => {
  const topp = document.querySelector('.topp'), maal = () => document.documentElement.style.setProperty('--topp', topp.offsetHeight + 'px');
  if (topp) { maal(); addEventListener('resize', maal); }
  const rolig = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const m = document.querySelector('[data-moment] .f-hode > p:last-child');
  if (m && !rolig) {
    const ord = m.textContent.trim().split(/\s+/);
    m.textContent = '';
    ord.forEach((o, i) => { const s = document.createElement('span'); s.className = 't-ord'; s.textContent = o + (i < ord.length - 1 ? ' ' : ''); m.append(s); });
    const s = [...m.children];
    const tenn = () => {
      const r = m.getBoundingClientRect(), h = innerHeight;
      const t = Math.min(1, Math.max(0, (h * .85 - r.top) / (h * .55)));
      const n = Math.round(t * s.length);
      s.forEach((e, i) => e.classList.toggle('paa', i < n));
    };
    addEventListener('scroll', tenn, { passive: true }); addEventListener('resize', tenn); tenn();
  }
  const bar = document.querySelector('.telefonlinje'), knapp = document.querySelector('.f-helt .knapp-merke');
  if (bar && knapp && 'IntersectionObserver' in window) {
    new IntersectionObserver(([e]) => bar.classList.toggle('synlig', !e.isIntersecting && e.boundingClientRect.top < 0)).observe(knapp);
  }
})();
