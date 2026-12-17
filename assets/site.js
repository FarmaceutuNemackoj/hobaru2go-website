// Hobaru2go – kleine Helfer ohne Tracking: passenden Store hervorheben, Jahreszeit markieren, Sprache merken, Musik.
(function () {
  var ua = navigator.userAgent || '';
  var ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  var android = /Android/.test(ua);

  // 🎵 Musik aus dem Spiel: lädt und startet erst auf Klick (kein Autoplay), läuft als Schleife, nochmal klicken = aus.
  // Das Audio-Objekt lebt außerhalb der Seite, damit es einen Seitentausch (siehe unten) übersteht.
  var audio = null;
  var playing = function () { return !!audio && !audio.paused; };

  // 📬 Hobaru-Post: eigenes Formular → Anmelde-Server (data-api, z. B. post.hobaru.ch) → Brevo.
  // Spamschutz nach dem ALTCHA-Verfahren: Beim ersten Antippen holt der Browser eine Rechenaufgabe und sucht im Hintergrund
  // die Zahl n mit SHA-256(salt + n) = challenge. Vorher fliesst nichts an den Server. Beim Absenden gehen E-Mail und Lösung
  // an subscribe.php; bei Erfolg geht es auf die Seite «Fast geschafft» (data-done). Jede Aufgabe gilt nur einmal.
  var NL_MSG = {
    en: {
      busy: 'One moment …',
      email: 'Please enter a valid email address.',
      rate: 'Too many attempts – please try again in an hour.',
      fail: 'Sorry, that didn’t work. Please try again in a moment.',
    },
    de: {
      busy: 'Einen Moment …',
      email: 'Bitte gib eine gültige E-Mail-Adresse ein.',
      rate: 'Zu viele Versuche – bitte versuch es in einer Stunde noch einmal.',
      fail: 'Das hat leider nicht geklappt. Bitte versuch es gleich noch einmal.',
    },
  };
  var nlCan = !!(window.fetch && window.crypto && crypto.subtle && window.TextEncoder && window.btoa);
  function nlHex(buf) {
    var b = new Uint8Array(buf), s = '';
    for (var i = 0; i < b.length; i++) s += (b[i] < 16 ? '0' : '') + b[i].toString(16);
    return s;
  }
  // Aufgabe holen und lösen → { payload (Base64 wie bei ALTCHA), at (Zeitpunkt der Aufgabe) }
  function nlSolve(api) {
    var at = Date.now();
    return fetch(api + '/challenge.php', { cache: 'no-store' })
      .then(function (r) {
        if (!r.ok) throw new Error('challenge ' + r.status);
        return r.json();
      })
      .then(function (c) {
        var enc = new TextEncoder();
        function step(n) {
          var batch = [];
          for (var i = 0; i < 500 && n + i <= c.maxnumber; i++) batch.push(n + i);
          if (!batch.length) throw new Error('no solution');
          return Promise.all(batch.map(function (k) { return crypto.subtle.digest('SHA-256', enc.encode(c.salt + k)); }))
            .then(function (hs) {
              for (var j = 0; j < hs.length; j++) if (nlHex(hs[j]) === c.challenge) return batch[j];
              return step(n + batch.length);
            });
        }
        return step(0).then(function (number) {
          var p = { algorithm: c.algorithm, challenge: c.challenge, number: number, salt: c.salt, signature: c.signature };
          return { payload: btoa(JSON.stringify(p)), at: at };
        });
      });
  }
  function nlSetup(box) {
    var form = box.querySelector('form');
    if (!form || form.getAttribute('data-ready')) return;
    form.setAttribute('data-ready', '1');
    var api = box.getAttribute('data-api');
    var msg = NL_MSG[box.getAttribute('data-lang') === 'de' ? 'de' : 'en'];
    var input = form.querySelector('input[type="email"]');
    var trap = form.querySelector('input[name="website"]');
    var btn = form.querySelector('[type="submit"]');
    var out = form.querySelector('.nl-msg');
    var solving = null;
    function show(text, err) {
      out.textContent = text || '';
      out.hidden = !text;
      out.classList.toggle('err', !!err);
    }
    function start() {
      if (solving || !nlCan) return;
      solving = nlSolve(api);
      solving.catch(function () { solving = null; });
    }
    if (nlCan) btn.disabled = false;
    ['focusin', 'pointerdown', 'touchstart'].forEach(function (ev) {
      box.addEventListener(ev, start, { passive: true });
    });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (btn.disabled) return;
      var email = (input.value || '').trim();
      input.value = email;
      if (!email || !input.checkValidity()) {
        show(msg.email, true);
        input.focus();
        return;
      }
      btn.disabled = true;
      show(msg.busy);
      start();
      solving
        .then(function (s) {
          // Der Server nimmt Lösungen erst ein paar Sekunden nach der Aufgabe an (Bots sind schneller)
          var wait = Math.max(0, s.at + 2500 - Date.now());
          return new Promise(function (res) { setTimeout(res, wait); }).then(function () {
            return fetch(api + '/subscribe.php', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ email: email, website: trap ? trap.value : '', altcha: s.payload }),
            });
          });
        })
        .then(function (r) {
          return r.json().catch(function () { return {}; });
        })
        .then(function (j) {
          if (j && j.ok) {
            location.href = box.getAttribute('data-done');
            return;
          }
          solving = null;
          btn.disabled = false;
          show(j && j.error === 'email' ? msg.email : j && j.error === 'rate' ? msg.rate : msg.fail, true);
        })
        .catch(function () {
          solving = null;
          btn.disabled = false;
          show(msg.fail, true);
        });
    });
  }

  // Alles, was an der gerade angezeigten Seite hängt – nach einem Seitentausch wird es neu verbunden
  function init() {
    // 📬 Hobaru-Post: Formular verbinden (nlSetup oben) – auch nach dem Sprachwechsel ohne Neuladen
    document.querySelectorAll('.nl-api').forEach(nlSetup);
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
