// Hobaru2go – kleine Helfer ohne Tracking: passenden Store hervorheben, Jahreszeit markieren, Sprache merken.
(function () {
  var ua = navigator.userAgent || '';
  var ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  var android = /Android/.test(ua);
  var sel = ios ? '.badge.ios' : android ? '.badge.android' : null;
  if (sel) document.querySelectorAll(sel).forEach(function (b) { b.classList.add('highlight'); });

  // Aktuelle Jahreszeit (Nordhalbkugel, wie im Spiel)
  var m = new Date().getMonth() + 1;
  var season = m >= 3 && m <= 5 ? 'spring' : m >= 6 && m <= 8 ? 'summer' : m >= 9 && m <= 11 ? 'autumn' : 'winter';
  var el = document.querySelector('.season[data-season="' + season + '"]');
  if (el) el.classList.add('now');

  // 🎵 Musik aus dem Spiel: lädt und startet erst auf Klick (kein Autoplay), läuft als Schleife, nochmal klicken = aus
  var music = document.querySelector('.music');
  if (music) {
    var audio = null;
    music.addEventListener('click', function () {
      if (!audio) {
        audio = new Audio(music.getAttribute('data-src'));
        audio.loop = true;
        audio.volume = 0.6;
      }
      var on = music.getAttribute('aria-pressed') !== 'true';
      music.setAttribute('aria-pressed', on ? 'true' : 'false');
      if (!on) return audio.pause();
      var p = audio.play();
      if (p && p.catch) p.catch(function () { music.setAttribute('aria-pressed', 'false'); });
    });
  }

  // Gewählte Sprache merken (nur im Browser, darf fehlschlagen)
  document.querySelectorAll('.lang a').forEach(function (a) {
    a.addEventListener('click', function () {
      try { localStorage.setItem('hobaru2go.lang', a.getAttribute('hreflang')); } catch (e) {}
    });
  });
})();
