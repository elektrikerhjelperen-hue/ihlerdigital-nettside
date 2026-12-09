// Vern mot innramming (M1): ligger siden i en ramme på en annen side, tømmes den og viser én linje. Ellers lastes appen.
// Egen vanlig skriptfil (ikke inline) så CSP uten inline-skript holder. Hodene (frame-ancestors) er det egentlige vernet; dette er sikkerhetsnett.
(function () {
  var iRamme = true;
  try { iRamme = window.top !== window.self; } catch (e) { iRamme = true; }
  if (iRamme) {
    try { window.stop(); } catch (e) { /* tøm uansett */ } // stopp resten av innlastingen så ikke mer av siden settes inn etterpå
    var rot = document.documentElement;
    while (rot.firstChild) rot.removeChild(rot.firstChild);
    var hode = document.createElement('head');
    var kropp = document.createElement('body');
    kropp.textContent = 'Denne siden kan ikke vises i en ramme. Åpne den direkte i nettleseren.';
    rot.appendChild(hode);
    rot.appendChild(kropp);
    return;
  }
  // Som en modul-tagg: vent til hele siden er lest, så app.js finner elementene sine.
  var start = function () {
    import('./app.js').catch(function () {
      document.body.textContent = 'Kunne ikke laste siden. Last den på nytt.';
    });
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
