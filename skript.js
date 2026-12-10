// Ihler Digital – eget, lokalt skript (jobb 1463, lagt om i jobb 1471). Ingen sporing, ingen informasjonskapsler, ingenting hentes utenfra.
// Siden virker uten dette: all tekst står i HTML. Prøveutgaven av verktøyet har sitt eget skript (/prov/prov.js).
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
})();
