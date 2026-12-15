// Jobb 1773: mottakssiden for invitasjonslenka (bli-med.html#kode=<lang>&kort=<6 tegn>; ?kode=… godtas også).
// Leser koden fra adressen, sjekker formen (samme regler som appens InvitasjonsKode.rensKode) og setter den i
// elektrikerhjelpen://bli-med?kode=… på knappen. Ingen nettkall, ingen lagring, ingen logging: koden forlater bare siden
// når brukeren trykker knappen (til appen) eller «Kopier koden» (utklippstavla). All tekst med textContent.
(function () {
  // Ikke i en ramme (samme vern som kontorsiden).
  var iRamme = true;
  try { iRamme = window.top !== window.self; } catch (e) { iRamme = true; }
  if (iRamme) { document.documentElement.textContent = ''; return; }

  var TEGN = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/; // serverens kortkode: uten 0/O og 1/I
  function lang(s) { s = String(s || '').replace(/[\s-]/g, ''); return /^[A-Za-z0-9]{32,128}$/.test(s) ? s.toLowerCase() : null; }
  function kort(s) { s = String(s || '').replace(/[\s-]/g, '').toUpperCase(); return TEGN.test(s) ? s : null; }

  function start() {
    var p = new URLSearchParams(location.search);
    // #kode=… godtas også (fragmentet sendes aldri til nettstedet).
    var h = new URLSearchParams(location.hash.replace(/^#/, ''));
    var k = lang(p.get('kode') || h.get('kode'));
    var kk = kort(p.get('kort') || h.get('kort'));
    // ?kode=… i en delt lenke: flytt den til # så den ikke står i adressen videre (jobb 1786)
    if (location.search && (p.get('kode') || p.get('kort'))) {
      try { history.replaceState(null, '', location.pathname + '#' + (k ? 'kode=' + k : '') + (k && kk ? '&' : '') + (kk ? 'kort=' + kk : '')); } catch (e) {}
    }
    if (!k && !kk) { document.getElementById('uten-kode').hidden = false; return; }
    document.getElementById('med-kode').hidden = false;
    var lenke = 'elektrikerhjelpen://bli-med?kode=' + encodeURIComponent(k || kk);
    document.getElementById('aapne').setAttribute('href', lenke);
    if (kk) {
      document.getElementById('kort').textContent = kk.slice(0, 3) + ' ' + kk.slice(3);
      document.getElementById('steg-kort').hidden = false;
    } else {
      document.getElementById('steg-lang').hidden = false;
      document.getElementById('kopier').addEventListener('click', function () {
        var m = document.getElementById('kopiert');
        var vis = function () { m.textContent = 'Koden er kopiert.'; m.hidden = false; };
        var feil = function () { m.textContent = 'Kunne ikke kopiere. Bruk knappen «Åpne Elektrikerhjelpen», eller kopier koden fra e-posten.'; m.hidden = false; };
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(k).then(vis, feil);
        else feil();
      });
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
