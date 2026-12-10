// Stilvalg (jobb 1548): små tilpasninger som ikke kan gjøres i CSS. Brukes bare med ?stil=1|2|3. Ikke en del av den ferdige siden.
(function () {
  var s = document.documentElement.dataset.stil;
  if (!s) return;
  var mork = matchMedia('(prefers-color-scheme: dark)').matches;
  // Lenker innad på siden tar med stilvalget, så man kan klikke seg rundt i samme forslag.
  document.querySelectorAll('a[href^="/"]').forEach(function (a) {
    var h = a.getAttribute('href');
    if (/^\/(prov\/)?(#.*)?$/.test(h)) a.setAttribute('href', h.replace(/^(\/(prov\/)?)/, '$1?stil=' + s));
  });
  var topplogo = document.querySelector('.topp .logo picture');
  var fotlogo = document.querySelector('.fot img');
  // 1: svart topplinje som i verktøyet → alltid den lyse logoen.
  if (s === '1' && topplogo) topplogo.innerHTML = '<img src="/bilder/merke/logo-mork.svg" alt="" width="211" height="32">';
  // 2 og 3: lys bunn i lys utgave.
  if (s !== '1' && fotlogo && !mork) fotlogo.src = '/bilder/merke/logo-lys.svg';
  // 2: ekte skjermbilder av verktøyet i hodet på forsiden.
  var helt = document.querySelector('.f-helt');
  if (s === '2' && helt) {
    var f = document.createElement('figure');
    f.className = 'stil-skjerm';
    f.innerHTML = '<img class="s-pc" src="/demo/grunnmur/bilder/leder-pc-kalender' + (mork ? '-mork' : '') + '.webp" alt="Kalenderen på kontoret: uka med alle ansatte og jobbene deres.">' +
      '<img class="s-tlf" src="/demo/grunnmur/bilder/montor-mobil-kalender.webp" alt="Kalenderen på telefonen.">';
    helt.appendChild(f);
  }
})();
