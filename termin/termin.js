/* FF Waidegg – Terminhinweis „Kalenderblatt-Lasche“ (Startseite), eine Lasche für alle Termine
   Keine externen Ressourcen, kein Tracking, keine Cookies, kein Speicher im Browser.
   Datenquelle: <li data-termin-eintrag> in [data-termine] (index.html). Zugeklappt: nächster anstehender Termin,
   aufgeklappt: alle anstehenden chronologisch; abgelaufene (ab data-bis) werden ausgeblendet.
   data-Attribute je Eintrag:
     data-titel, data-zusatz, data-ort, data-text (optional, kurzer Satz unter Datum/Ort),
     data-ab="ja" (Uhrzeit als „ab 17:00 Uhr“), data-plakat (optional, Pfad zum Plakat: klein im Blatt, Link öffnet es groß),
     data-plakat-alt (optional, sonst „Plakat: <Titel>“),
     data-plakat-breite / data-plakat-hoehe (Pixelmaße des Plakats, reservieren den Platz),
     picture.tl-mini: Laternenfoto klein im Text, vor „Jeder Waidegger Haushalt“, nicht groß über dem Plakat,
     data-start / data-ende im Format JJJJ-MM-TTTHH:MM+01:00 (ohne data-ende: data-dauer Stunden, Standard 3),
     data-start auch nur als Datum JJJJ-MM-TT: Termin ohne bekannte Uhrzeit (ganztägig) – es wird keine Uhrzeit angezeigt,
       der Countdown zählt in Tagen, die .ics ist ein Ganztagstermin,
     data-bis = JJJJ-MM-TT, erster Tag, an dem der Hinweis automatisch verschwindet,
     data-uid, data-link (kanonische Terminseite, absolut oder pfadrelativ, z. B. /termine/preiswatten-2026/;
       Pflicht für „Per WhatsApp teilen“ und die URL im Kalender; ohne data-link kein Startseiten-Fallback),
     data-ics (statische .ics; fehlt sie, wird die Datei im Browser erzeugt), data-datei. */
(function (w) {
  "use strict";
  var WTAG = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];
  var WTAG_K = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
  var MONAT = ["Jänner", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
  var MONAT_K = ["Jän", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"];

  function zwei(n) { return (n < 10 ? "0" : "") + n; }

  /* Wiener UTC-Offset eines Datums (+01:00 Winter, +02:00 Sommer; Umstellung am letzten Sonntag im März/Oktober) */
  function letzterSonntag(j, mo) { var d = new Date(Date.UTC(j, mo, 0)); return d.getUTCDate() - d.getUTCDay(); }
  function wienerOffset(j, mo, t) {
    var sommer = (mo > 3 && mo < 10) || (mo === 3 && t >= letzterSonntag(j, 3)) || (mo === 10 && t < letzterSonntag(j, 10));
    return sommer ? "+02:00" : "+01:00";
  }

  /* "2026-10-31T18:00+01:00" -> Wandzeit (Anzeige, .ics) + absoluter Zeitpunkt (Countdown, Ausblenden)
     "2027-05-22" (nur Datum) -> ganztägig, ohne Uhrzeit (00:00 Wiener Zeit als Beginn) */
  function zeit(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(Z|[+-]\d{2}:\d{2})?)?$/.exec(s || "");
    if (!m) return null;
    var ganz = m[4] === undefined;
    var h = ganz ? "00" : m[4], mi = ganz ? "00" : m[5];
    var off = m[6] || (ganz ? wienerOffset(+m[1], +m[2], +m[3]) : "+01:00");
    return { j: +m[1], mo: +m[2], t: +m[3], h: +h, mi: +mi, off: off, ganz: ganz,
      ms: Date.parse(m[1] + "-" + m[2] + "-" + m[3] + "T" + h + ":" + mi + ":00" + off) };
  }
  function plusStunden(z, std) {
    var d = new Date(Date.UTC(z.j, z.mo - 1, z.t, z.h + std, z.mi));
    return { j: d.getUTCFullYear(), mo: d.getUTCMonth() + 1, t: d.getUTCDate(), h: d.getUTCHours(),
      mi: d.getUTCMinutes(), off: z.off, ms: z.ms + std * 36e5 };
  }
  function plusTage(z, tage) {
    var d = new Date(Date.UTC(z.j, z.mo - 1, z.t + tage));
    var j = d.getUTCFullYear(), mo = d.getUTCMonth() + 1, t = d.getUTCDate(), off = wienerOffset(j, mo, t);
    return { j: j, mo: mo, t: t, h: 0, mi: 0, off: off, ganz: true,
      ms: Date.parse(j + "-" + zwei(mo) + "-" + zwei(t) + "T00:00:00" + off) };
  }
  function wienerDatum(ms) { /* Kalenderdatum in Wien zu einem Zeitpunkt */
    var p = {};
    new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Vienna", year: "numeric", month: "2-digit", day: "2-digit" })
      .formatToParts(new Date(ms)).forEach(function (x) { p[x.type] = +x.value; });
    return { j: p.year, mo: p.month, t: p.day };
  }
  function wtag(z) { return new Date(Date.UTC(z.j, z.mo - 1, z.t)).getUTCDay(); }
  function datumIso(z) { return z.j + "-" + zwei(z.mo) + "-" + zwei(z.t); }
  function iso(z) { return z.ganz ? datumIso(z) : datumIso(z) + "T" + zwei(z.h) + ":" + zwei(z.mi) + z.off; }
  function wand(z) { return z.j + zwei(z.mo) + zwei(z.t) + "T" + zwei(z.h) + zwei(z.mi) + "00"; }

  function lesen(d) { /* d = dataset oder einfaches Objekt */
    var start = zeit(d.start);
    if (!start) return null;
    var ende = zeit(d.ende) || (start.ganz ? plusTage(start, 1) : plusStunden(start, +(d.dauer || 3)));
    var bis = /^\d{4}-\d{2}-\d{2}$/.test(d.bis || "") ? Date.parse(d.bis + "T00:00:00" + start.off) : ende.ms;
    return {
      ganz: !!start.ganz,
      titel: d.titel || "", zusatz: d.zusatz || "", ort: d.ort || "", start: start, ende: ende, bis: bis,
      text: d.text || "", tel: d.tel || "", ab: d.ab === "ja", plakat: d.plakat || "", plakatAlt: d.plakatAlt || "", plakatB: d.plakatBreite || "", plakatH: d.plakatHoehe || "",
      uid: d.uid || ("termin-" + wand(start) + "@ff-waidegg.at"),
      link: seitenUrl(d.link), datei: d.datei || "termin.ics", ics: d.ics || ""
    };
  }

  function datumLang(z) { return WTAG[wtag(z)] + ", " + z.t + ". " + MONAT[z.mo - 1] + " " + z.j; }
  function uhr(z) { return zwei(z.h) + ":" + zwei(z.mi) + " Uhr"; }
  function zeitText(c) { return c.ganz ? "" : ((c.ab ? "ab " : "") + uhr(c.start)).replace(/ /g, "\u00a0"); } /* ohne Umbruch in „ab 17:00 Uhr“ */
  /* Datum, bei bekannter Uhrzeit mit „, HH:MM Uhr“ */
  function wannText(c) { return datumLang(c.start) + (c.ganz ? "" : ", " + zeitText(c)); }
  function volltitel(c) { return (c.titel + " " + c.zusatz).trim(); }

  /* Kanonische Terminseite; nie stillschweigend die Startseite. Relativpfade werden absolut. */
  function seitenUrl(link) {
    var l = (link || "").trim();
    if (!l || l === "https://ff-waidegg.at" || l === "https://ff-waidegg.at/") return "";
    if (l.indexOf("https://") === 0 || l.indexOf("http://") === 0) return l;
    if (l.charAt(0) === "/") return "https://ff-waidegg.at" + l;
    return "";
  }
  /* text ohne URL (für navigator.share); wa.me braucht die URL zusätzlich im Text, weil es kein url-Feld hat. */
  function teilText(c) {
    return "\uD83D\uDE92 " + volltitel(c) + "\n" + wannText(c) + "\n" + c.ort;
  }

  /* ---------- .ics (RFC 5545) ---------- */
  function esc(s) { return String(s).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n"); }
  function falten(zeile) { /* höchstens 75 Oktette je Zeile */
    var enc = new TextEncoder(), out = [], cur = "", n = 0;
    for (var ch of zeile) {
      var b = enc.encode(ch).length;
      if (n + b > 75) { out.push(cur); cur = " "; n = 1; }
      cur += ch; n += b;
    }
    out.push(cur);
    return out.join("\r\n");
  }
  function stempel(ms) { return new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, ""); }
  function ics(c, jetzt) {
    var z = [
      "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//FF Waidegg//Termine//DE", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
      "BEGIN:VTIMEZONE", "TZID:Europe/Vienna",
      "BEGIN:DAYLIGHT", "TZOFFSETFROM:+0100", "TZOFFSETTO:+0200", "TZNAME:CEST", "DTSTART:19700329T020000",
      "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU", "END:DAYLIGHT",
      "BEGIN:STANDARD", "TZOFFSETFROM:+0200", "TZOFFSETTO:+0100", "TZNAME:CET", "DTSTART:19701025T030000",
      "RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU", "END:STANDARD", "END:VTIMEZONE",
      "BEGIN:VEVENT", "UID:" + c.uid, "DTSTAMP:" + stempel(jetzt),
      c.ganz ? "DTSTART;VALUE=DATE:" + wand(c.start).slice(0, 8) : "DTSTART;TZID=Europe/Vienna:" + wand(c.start),
      c.ganz ? "DTEND;VALUE=DATE:" + wand(c.ende).slice(0, 8) : "DTEND;TZID=Europe/Vienna:" + wand(c.ende),
      "SUMMARY:" + esc(volltitel(c)), "LOCATION:" + esc(c.ort),
      "DESCRIPTION:" + esc(volltitel(c) + "\n" + wannText(c) + "\n" + c.ort + (c.text ? "\n" + c.text : "") + "\n" + c.link),
      "URL:" + c.link, "END:VEVENT", "END:VCALENDAR"
    ];
    return z.map(falten).join("\r\n") + "\r\n";
  }

  function whatsapp(c) {
    var text = teilText(c);
    if (c.link) text += "\n" + c.link;
    return "https://wa.me/?text=" + encodeURIComponent(text);
  }
  function nativTeilen(c) {
    if (!c.link || !navigator.share) return Promise.resolve();
    return navigator.share({ title: volltitel(c), text: teilText(c), url: c.link });
  }

  function restText(c, jetzt) {
    var diff = c.start.ms - jetzt;
    if (diff <= 0) return jetzt < c.ende.ms ? "Läuft gerade" : "Danke fürs Dabeisein";
    if (c.ganz) { /* ohne Uhrzeit: nur Kalendertage (Wiener Datum) bis zum Termin zählen */
      var h = wienerDatum(jetzt), tageG = Math.round((Date.UTC(c.start.j, c.start.mo - 1, c.start.t) - Date.UTC(h.j, h.mo - 1, h.t)) / 864e5);
      return tageG <= 1 ? "Morgen" : "Noch " + tageG + " Tage";
    }
    var min = Math.floor(diff / 6e4), tage = Math.floor(min / 1440), std = Math.floor((min % 1440) / 60);
    if (tage >= 1) return "Noch " + tage + (tage === 1 ? " Tag" : " Tage") + " und " + std + " Std.";
    return "Noch " + std + " Std. und " + (min % 60) + " Min.";
  }

  w.FFTermin = { lesen: lesen, ics: ics, whatsapp: whatsapp, nativTeilen: nativTeilen, restText: restText, seitenUrl: seitenUrl };
  if (!w.document) return; /* z. B. Node: nur die reinen Funktionen (Erzeugen der statischen .ics) */

  var d = w.document;
  function alle(root, sel) { return Array.prototype.slice.call(root.querySelectorAll(sel)); }
  function setze(root, feld, txt) { alle(root, '[data-feld="' + feld + '"]').forEach(function (e) { e.textContent = txt; }); }
  function el(tag, cls, txt) { var e = d.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  /* Telefonnummer im Text als tel:-Link (sichtbare Schreibweise bleibt, z. B. 0650 71 63 006). */
  function fuelleText(p, text, tel) {
    var sicht = "";
    if (tel && tel.indexOf("+43") === 0) {
      var m = text.match(/0\d{3}(?:\s\d{2}){2}\s\d{3}/);
      if (m) sicht = m[0];
    }
    if (!sicht) { p.textContent = text; return; }
    var pos = text.indexOf(sicht);
    if (pos > 0) p.appendChild(d.createTextNode(text.slice(0, pos)));
    var a = el("a"); a.href = "tel:" + tel; a.textContent = sicht;
    p.appendChild(a);
    p.appendChild(d.createTextNode(text.slice(pos + sicht.length)));
  }
  var SVG_KAL = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="2" d="M4 6h16v14H4zM4 10h16M8 3v5M16 3v5M12 13v5M9.5 15.5h5"/></svg>';
  var SVG_WA = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" d="M4 20l1.3-3.9A8 8 0 1 1 8 19z"/><path fill="currentColor" d="M9 8.5c0 3.5 3 6.5 6.5 6.5l.9-1.6-2-.9-.8.8a4 4 0 0 1-2.5-2.5l.8-.8-.9-2z"/></svg>';

  function init(root) {
    var termine = alle(root, "[data-termin-eintrag]").map(function (li) {
      var c = lesen(li.dataset);
      if (c) {
        var bild = li.querySelector("img.tl-bild");
        c.bild = bild && bild.parentNode && bild.parentNode.tagName === "PICTURE" ? bild.parentNode : bild;
        c.datei = li.dataset.datei || (c.uid.split("@")[0] + ".ics");
      }
      return c;
    }).filter(Boolean).sort(function (a, b) { return a.start.ms - b.start.ms; });
    var liste = root.querySelector("[data-liste]");
    var aktivKey = "";
    var countdowns = [];

    function eintrag(c, i) {
      var li = el("li", "tl-eintrag");
      var mini = c.bild && c.bild.classList && c.bild.classList.contains("tl-mini");
      if (c.bild && !mini) {
        var b = c.bild.cloneNode(true);
        if (i > 0) b.setAttribute("loading", "lazy");
        li.appendChild(b);
      }
      if (c.plakat) { /* Plakat klein, Link öffnet es in voller Größe */
        var pa = el("a", "tl-plakat"); pa.href = c.plakat; pa.target = "_blank"; pa.rel = "noopener";
        var pi = el("img"); pi.src = c.plakat; pi.alt = c.plakatAlt || ("Plakat: " + c.titel);
        pi.loading = "lazy"; pi.decoding = "async";
        if (c.plakatB && c.plakatH) { pi.width = +c.plakatB; pi.height = +c.plakatH; } /* Platz reservieren (CLS) */
        pa.appendChild(pi); pa.appendChild(el("span", "tl-plakat-hinweis", "Plakat groß ansehen"));
        li.appendChild(pa);
      }
      var h = el("h3", "tl-e-titel", c.titel); li.appendChild(h);
      if (c.zusatz) li.appendChild(el("p", "tl-zusatz", c.zusatz));
      var wann = el("p", "tl-wann"), t = el("time");
      t.setAttribute("datetime", iso(c.start)); t.textContent = wannText(c);
      wann.appendChild(t); wann.appendChild(d.createElement("br")); wann.appendChild(d.createTextNode(c.ort));
      li.appendChild(wann);
      if (c.text) {
        var p = el("p", "tl-text");
        if (mini) {
          var marke = "Jeder Waidegger Haushalt";
          var pos = c.text.indexOf(marke);
          var knoten = c.bild.cloneNode(true);
          if (pos < 0) {
            p.appendChild(knoten);
            p.appendChild(d.createTextNode(c.text));
          } else {
            if (pos > 0) p.appendChild(d.createTextNode(c.text.slice(0, pos).replace(/\s+$/, "")));
            p.appendChild(d.createElement("br"));
            p.appendChild(knoten);
            p.appendChild(d.createTextNode(c.text.slice(pos)));
          }
        } else fuelleText(p, c.text, c.tel);
        li.appendChild(p);
      }
      var cd = el("p", "tl-countdown"); li.appendChild(cd); countdowns.push({ e: cd, c: c });
      var akt = el("p", "tl-aktionen");
      var a = el("a", "tl-btn"); a.innerHTML = SVG_KAL; a.appendChild(d.createTextNode("In den Kalender"));
      a.setAttribute("aria-label", c.titel + " in den Kalender (.ics)");
      if (c.ics) a.href = c.ics;
      else { a.href = URL.createObjectURL(new Blob([ics(c, Date.now())], { type: "text/calendar;charset=utf-8" })); a.setAttribute("download", c.datei); }
      var wa, teilen;
      if (c.link) {
        wa = el("a", "tl-btn tl-btn--ruhig"); wa.innerHTML = SVG_WA; wa.appendChild(d.createTextNode("Per WhatsApp teilen"));
        wa.setAttribute("aria-label", c.titel + " per WhatsApp teilen");
        wa.href = whatsapp(c); wa.target = "_blank"; wa.rel = "noopener noreferrer";
        if (navigator.share) {
          teilen = el("button", "tl-btn tl-btn--ruhig"); teilen.type = "button";
          teilen.appendChild(d.createTextNode("Teilen"));
          teilen.setAttribute("aria-label", c.titel + " teilen");
          teilen.addEventListener("click", function () { nativTeilen(c).catch(function () {}); });
        }
      }
      akt.appendChild(a);
      if (teilen) akt.appendChild(teilen);
      if (wa) akt.appendChild(wa);
      li.appendChild(akt);
      return li;
    }

    /* Anstehende Termine bestimmen; nur bei Änderung neu aufbauen */
    function aufbauen() {
      var jetzt = Date.now();
      var aktiv = termine.filter(function (c) { return jetzt < c.bis; });
      if (!aktiv.length) { root.hidden = true; return false; }
      var key = aktiv.map(function (c) { return c.uid; }).join("|");
      if (key !== aktivKey) {
        aktivKey = key;
        var c = aktiv[0], s = c.start, n = aktiv.length - 1;
        setze(root, "titel", c.titel);
        setze(root, "datum", datumLang(s));
        setze(root, "uhrzeit", zeitText(c));
        var li0 = root.querySelector(".tl-leiste-info");
        if (li0) li0.classList.toggle("tl-ohne-uhrzeit", c.ganz); /* Handy-Leiste: „ · “ vor der Uhrzeit ausblenden */
        setze(root, "tag", String(s.t));
        setze(root, "monat", MONAT_K[s.mo - 1]);
        setze(root, "wochentag-kurz", WTAG_K[wtag(s)]);
        setze(root, "kurz", WTAG_K[wtag(s)] + " " + zwei(s.t) + "." + zwei(s.mo) + ".");
        setze(root, "weitere", n ? " · " + n + (n === 1 ? " weiterer" : " weitere") : "");
        setze(root, "alle", aktiv.length > 1 ? "Alle " + aktiv.length + " Termine anzeigen" : "Details anzeigen");
        countdowns = [];
        liste.textContent = "";
        aktiv.forEach(function (t, i) { liste.appendChild(eintrag(t, i)); });
      }
      countdowns.forEach(function (x) { x.e.textContent = restText(x.c, jetzt); });
      return true;
    }
    if (!aufbauen()) return;

    /* Countdown als Satz, ohne aria-live (keine Dauer-Ansagen); läuft nur bei sichtbarem Tab */
    var uhrwerk = w.setInterval(aufbauen, 30000);
    d.addEventListener("visibilitychange", function () {
      w.clearInterval(uhrwerk);
      if (!d.hidden) { aufbauen(); uhrwerk = w.setInterval(aufbauen, 30000); }
    });

    /* Aufklappen: echter <button> mit aria-expanded, Fokus auf die Überschrift, Escape schließt */
    var btn = root.querySelector("[data-termin-toggle]");
    function offen() { return root.classList.contains("is-offen"); }
    function schalten(auf, fokus) {
      root.classList.toggle("is-offen", auf);
      btn.setAttribute("aria-expanded", auf ? "true" : "false");
      if (auf) aufbauen();
      if (auf && fokus) {
        var f = root.querySelector("[data-termin-fokus]");
        if (f) w.setTimeout(function () { f.focus({ preventScroll: true }); }, 30);
      }
      if (!auf && fokus) btn.focus({ preventScroll: true });
    }
    if (btn) {
      btn.addEventListener("click", function () { schalten(!offen(), true); });
      alle(root, "[data-termin-zu]").forEach(function (b) { b.addEventListener("click", function () { schalten(false, true); }); });
      d.addEventListener("keydown", function (e) { if (e.key === "Escape" && offen()) schalten(false, true); });
      d.addEventListener("pointerdown", function (e) { if (offen() && !root.contains(e.target)) schalten(false, false); });
    }

    /* Unterkante des klebenden Kopfbereichs als CSS-Variable: daran hängt das Blatt (Tablet/Desktop) */
    var kopf = d.querySelector(".site-head");
    if (kopf) {
      var geplant = false;
      var messen = function () {
        geplant = false;
        d.documentElement.style.setProperty("--termin-kopf", Math.max(0, Math.round(kopf.getBoundingClientRect().bottom)) + "px");
      };
      var planen = function () { if (!geplant) { geplant = true; w.requestAnimationFrame(messen); } };
      messen();
      w.addEventListener("scroll", planen, { passive: true });
      w.addEventListener("resize", planen);
      if (w.ResizeObserver) new w.ResizeObserver(planen).observe(kopf);
    }

    root.classList.add("is-bereit");
  }

  function start() { alle(d, "[data-termine]").forEach(init); }
  if (d.readyState === "loading") d.addEventListener("DOMContentLoaded", start); else start();
})(typeof window !== "undefined" ? window : globalThis);
