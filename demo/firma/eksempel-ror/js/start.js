// Hvit side finnes ikke (jobb 1405). Vanlig skript (ikke modul), lastes rett etter app.js i index.html: starter ikke modulene
// innen kort tid (en fil kom ikke fram, eller filene passer ikke sammen), vises «Appen fikk ikke lastet» med en knapp.
// «Prøv igjen» tar bort appens lagrede filer (aldri kundedata – de ligger ikke her) og laster alt fresht fra nettet.
// Skrevet uten moderne syntaks og uten stil.css (kan være den som mangler), så den virker selv når alt annet feiler.
(function () {
  var GRENSE_MS = 12000;
  var vist = false;
  function startet() { return document.documentElement.getAttribute('data-startet') === '1'; }
  function stil(e, s) { for (var k in s) e.style[k] = s[k]; } // CSSOM (CSP tillater ikke style-attributt)
  function provIgjen(knapp) {
    knapp.disabled = true;
    knapp.textContent = 'Laster …';
    var ferdig = function () { location.reload(); };
    var jobber = [];
    try {
      if (navigator.serviceWorker && navigator.serviceWorker.getRegistrations) {
        // Bare denne appens registrering og lagre (en annen app på samme adresse røres ikke).
        var her = location.href.replace(/[?#].*$/, '').replace(/[^/]*$/, '');
        jobber.push(navigator.serviceWorker.getRegistrations().then(function (r) { return Promise.all(r.filter(function (x) { return x.scope === her; }).map(function (x) { return x.unregister(); })); }));
      }
      if (window.caches) jobber.push(caches.keys().then(function (k) { return Promise.all(k.filter(function (n) { return /^(skall-|ri-skall-)/.test(n); }).map(function (n) { return caches.delete(n); })); }));
    } catch (e) { /* */ }
    Promise.all(jobber).then(ferdig, ferdig);
    setTimeout(ferdig, 4000);
  }
  function vis() {
    if (vist || startet() || !document.body) return;
    vist = true;
    var boks = document.createElement('div');
    boks.id = 'lastefeil';
    boks.setAttribute('role', 'alert');
    stil(boks, { position: 'fixed', inset: '0', zIndex: '2147483647', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '18px', padding: '24px', background: '#ffffff', color: '#111111', fontFamily: 'system-ui, -apple-system, sans-serif', fontSize: '18px', textAlign: 'center' });
    var t = document.createElement('p');
    t.textContent = 'Appen fikk ikke lastet.';
    stil(t, { margin: '0', fontWeight: '700', fontSize: '22px' });
    var u = document.createElement('p');
    u.textContent = 'Sjekk nettet og prøv igjen.';
    stil(u, { margin: '0' });
    var k = document.createElement('button');
    k.type = 'button';
    k.id = 'lastefeil-igjen';
    k.textContent = 'Prøv igjen';
    stil(k, { minHeight: '52px', minWidth: '200px', padding: '12px 24px', fontSize: '18px', fontWeight: '700', border: '0', borderRadius: '10px', background: '#111111', color: '#ffffff' });
    k.addEventListener('click', function () { provIgjen(k); });
    boks.appendChild(t); boks.appendChild(u); boks.appendChild(k);
    document.body.appendChild(boks);
  }
  // En modul som ikke kom fram (feil på script-elementet) eller ikke passer (SyntaxError: «does not provide an export»).
  window.addEventListener('error', function (e) {
    if (startet()) return;
    var mal = e.target;
    if ((mal && mal.tagName === 'SCRIPT') || (e.error && e.error.name === 'SyntaxError') || /export|import|module/i.test(e.message || '')) {
      if (document.body) vis(); else document.addEventListener('DOMContentLoaded', vis);
    }
  }, true);
  setTimeout(vis, GRENSE_MS);
})();
