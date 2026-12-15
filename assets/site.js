// Hobaru2go – kleine Helfer ohne Tracking: passenden Store hervorheben, Jahreszeit markieren, Sprache merken, Musik.
(function () {
  var ua = navigator.userAgent || '';
  var ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  var android = /Android/.test(ua);

  // 🎵 Musik aus dem Spiel: lädt und startet erst auf Klick (kein Autoplay), läuft als Schleife, nochmal klicken = aus.
  // Das Audio-Objekt lebt außerhalb der Seite, damit es einen Seitentausch (siehe unten) übersteht.
  var audio = null;
  var playing = function () { return !!audio && !audio.paused; };

  // 📬 Hobaru-Post: Die Skripte von Infomaniak (Formular + Spamschutz ALTCHA) lädt die Seite erst, wenn man das Formular
  // benutzt – vorher fliessen keine Daten an Infomaniak. Einmal je Seitenaufruf (der Formular-Code hängt sich ans Dokument).
  // Bereit ist das Formular erst, wenn jQuery (Formular-Skript) UND der Spamschutz geladen sind; wer vorher absendet, wartet
  // kurz – das Absenden wird dann nachgeholt. Ohne die Skripte (Blocker, Netz) wird NIE roh an Infomaniak geschickt,
  // sondern eine Meldung gezeigt (sonst landet man auf einer Seite mit {"err":["altcha"]}).
  var nlState = 0; // 0 = nicht geladen, 1 = lädt, 2 = bereit
  var nlPending = [];
  var nlJq = false;
  function nlReady() {
    if (nlState === 2) return;
    nlState = 2;
    nlPending.splice(0).forEach(function (f) {
      if (document.contains(f) && f.requestSubmit) f.requestSubmit();
    });
  }
  function nlCheck() {
    var altcha = !window.customElements || !!customElements.get('altcha-widget');
    if (nlJq && altcha) setTimeout(nlReady, 50);
  }
  function nlFail(form) {
    var p = form.querySelector('.nl-fail');
    if (!p) {
      p = document.createElement('p');
      p.className = 'nl-fail';
      p.setAttribute('role', 'alert');
      form.appendChild(p);
    }
    p.textContent = 'Sorry, the sign-up form could not be loaded (maybe a content blocker?). Please reload the page and try again.';
  }
  function nlLoad(box) {
    if (nlState) return;
    nlState = 1;
    var list = [];
    try { list = JSON.parse(box.getAttribute('data-scripts') || '[]'); } catch (e) {}
    // webform_index.js lädt jQuery nach und hängt sich erst danach ans Formular – darauf warten
    var mo = new MutationObserver(function (muts) {
      muts.forEach(function (m) {
        m.addedNodes.forEach(function (n) {
          if (n.tagName === 'SCRIPT' && /jquery/i.test(n.src || '')) {
            mo.disconnect();
            n.addEventListener('load', function () { nlJq = true; nlCheck(); });
            n.addEventListener('error', nlReady);
          }
        });
      });
    });
    mo.observe(document.head, { childList: true });
    if (window.customElements) customElements.whenDefined('altcha-widget').then(nlCheck);
    list.forEach(function (s) {
      var el = document.createElement('script');
      el.src = s.src;
      if (s.module) el.type = 'module';
      else el.async = false;
      el.addEventListener('error', nlReady); // blockiert → gleich «bereit», das Netz unten zeigt die Meldung
      document.head.appendChild(el);
    });
    setTimeout(nlReady, 10000); // Notfall, falls nichts gemeldet wird
  }
  // Letztes Netz: Hat bis zum Fenster niemand das Absenden abgefangen (Formular-Skript fehlt), nicht roh absenden
  window.addEventListener('submit', function (e) {
    var f = e.target;
    if (e.defaultPrevented || !f || !f.closest || !f.closest('.nl-lazy')) return;
    e.preventDefault();
    if (nlState === 2) nlFail(f);
    else nlPending.push(f);
  });

  // Alles, was an der gerade angezeigten Seite hängt – nach einem Seitentausch wird es neu verbunden
  function init() {
    // 📬 Hobaru-Post: Formular-Skripte erst beim Antippen laden (nlLoad oben) – auch nach dem Sprachwechsel ohne Neuladen
    document.querySelectorAll('.nl-lazy').forEach(function (box) {
      var form = box.querySelector('form');
      ['focusin', 'pointerdown', 'touchstart'].forEach(function (ev) {
        box.addEventListener(ev, function () { nlLoad(box); }, { once: true, passive: true });
      });
      if (form) {
        form.addEventListener('submit', function (e) {
          if (nlState === 2) return;
          e.preventDefault();
          e.stopImmediatePropagation();
          nlPending.push(form);
          nlLoad(box);
        }, true);
      }
    });
    var sel = ios ? '.badge.ios' : android ? '.badge.android' : null;
    if (sel) document.querySelectorAll(sel).forEach(function (b) { b.classList.add('highlight'); });

    // Aktuelle Jahreszeit (Nordhalbkugel, wie im Spiel)
    var m = new Date().getMonth() + 1;
    var season = m >= 3 && m <= 5 ? 'spring' : m >= 6 && m <= 8 ? 'summer' : m >= 9 && m <= 11 ? 'autumn' : 'winter';
    var el = document.querySelector('.season[data-season="' + season + '"]');
    if (el) el.classList.add('now');

    // 🎉 Nächste Feste: vergangene ausblenden, laufendes mit «Jetzt» – ohne kommendes Fest verschwindet die ganze Reihe
    var d = new Date();
    var today = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
    document.querySelectorAll('.fests-box').forEach(function (box) {
      var left = 0;
      box.querySelectorAll('.fest').forEach(function (f) {
        var when = f.getAttribute('data-when').split(' ').map(function (w) { return w.split('/'); });
        f.hidden = today > when[when.length - 1][1];
        if (!f.hidden) left++;
        f.classList.toggle('now', when.some(function (w) { return today >= w[0] && today <= w[1]; }));
      });
      box.hidden = left === 0;
    });

    var music = document.querySelector('.music');
    if (music) {
      music.setAttribute('aria-pressed', playing() ? 'true' : 'false');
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

    // ▶ Video mit Zwei-Klick: erst jetzt wird der Player von youtube-nocookie.com geladen – vorher fliesst nichts an YouTube.
    // Läuft die Musik der Seite, wird sie dabei angehalten.
    document.querySelectorAll('.yt[data-yt]').forEach(function (box) {
      var start = box.querySelector('.yt-start');
      if (!start) return;
      start.addEventListener('click', function () {
        if (playing()) {
          audio.pause();
          if (music) music.setAttribute('aria-pressed', 'false');
        }
        var f = document.createElement('iframe');
        f.src = 'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(box.getAttribute('data-yt')) + '?autoplay=1&rel=0';
        f.title = box.getAttribute('data-title') || 'YouTube';
        f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
        f.allowFullscreen = true;
        f.referrerPolicy = 'strict-origin-when-cross-origin';
        box.innerHTML = '';
        box.appendChild(f);
      });
    });

    // Gewählte Sprache merken (nur im Browser, darf fehlschlagen)
    document.querySelectorAll('.lang a').forEach(function (a) {
      a.addEventListener('click', function () {
        try { localStorage.setItem('hobaru2go.lang', a.getAttribute('hreflang')); } catch (e) {}
      });
    });
  }

  // 🎵 Läuft die Musik, öffnen Links innerhalb der Seite (Sprache EN ↔ DE, Presse, Startseite) die neue Seite ohne
  // Neuladen: Inhalt holen und austauschen – beim normalen Seitenwechsel würde der Browser die Musik stoppen.
  // Ohne Musik bleiben es ganz normale Links. Seiten ohne Musik-Knopf (z. B. Datenschutz) werden normal geladen.
  var shownPath = location.pathname;

  function swap(url, push) {
    return fetch(url, { credentials: 'same-origin' })
      .then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.text();
      })
      .then(function (html) {
        var doc = new DOMParser().parseFromString(html, 'text/html');
        if (!doc.querySelector('.music')) throw new Error('Seite ohne Musik-Knopf');
        // Erst die Adresse wechseln, dann den Inhalt einsetzen: relative Bild-Links passen so zur neuen Seite
        if (push) history.pushState(null, '', url);
        document.title = doc.title;
        document.documentElement.lang = doc.documentElement.lang;
        document.body.className = doc.body.className;
        document.body.innerHTML = doc.body.innerHTML; // Skripte darin laufen dabei nicht – init() übernimmt
        shownPath = new URL(url, location.href).pathname;
        var hash = new URL(url, location.href).hash;
        var target = hash && document.getElementById(decodeURIComponent(hash.slice(1)));
        if (target) target.scrollIntoView();
        else window.scrollTo(0, 0);
        init();
      });
  }

  document.addEventListener('click', function (e) {
    if (!playing() || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a || a.target || a.hasAttribute('download')) return;
    var url = new URL(a.href, location.href);
    if (url.origin !== location.origin) return;
    if (url.pathname === location.pathname) return; // Sprungmarke auf derselben Seite (#…)
    if (!/(\/|\.html)$/.test(url.pathname)) return; // Bilder, Musik und andere Dateien normal öffnen
    e.preventDefault();
    swap(url.href, true).catch(function () { location.href = url.href; });
  });

  // Zurück/Vorwärts im Browser nach einem Seitentausch
  window.addEventListener('popstate', function () {
    if (location.pathname === shownPath) return; // nur eine Sprungmarke
    if (!playing()) return location.reload();
    swap(location.href, false).catch(function () { location.reload(); });
  });

  init();
})();
