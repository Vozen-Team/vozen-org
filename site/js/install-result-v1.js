(function () {
  "use strict";

  var allowedOutcomes = new Set(["installed", "cancelled", "oauth_failed", "guild_missing", "check_server", "busy"]);
  var titles = {
    installed: "Vozen TTS is in your server",
    cancelled: "Installation cancelled",
    oauth_failed: "Discord authorization failed",
    guild_missing: "Choose a server to finish",
    check_server: "Check your server",
    busy: "Too many attempts",
  };
  var expectedFlags = {
    installed: "1",
    cancelled: "0",
    oauth_failed: "0",
    guild_missing: "0",
    check_server: "0",
    busy: "0",
  };
  var query = new URLSearchParams(window.location.search || "");
  var outcome = query.get("install");
  var installed = query.get("installed");

  if (!allowedOutcomes.has(outcome) || installed !== expectedFlags[outcome]) {
    window.location.replace("/dashboard");
    return;
  }

  // The install returns to one fixed address, so the page follows the language of the visit.
  var dictionary = window.VOZEN_INSTALL_TEXT;
  var column = -1;
  try { column = dictionary.locales.indexOf(window.sessionStorage.getItem("vozen.visitLang")); } catch (_) {}
  var language = column < 0 ? "en" : dictionary.locales[column];

  function translate(english) {
    var translations = column < 0 ? null : dictionary.text[english];
    return (translations && translations[column]) || english;
  }

  function translatePage() {
    document.documentElement.lang = { pt: "pt-PT", zh: "zh-Hant" }[language] || language;
    document.documentElement.dir = language === "ar" ? "rtl" : "ltr";
    document.querySelectorAll("body *").forEach(function (element) {
      var label = element.getAttribute("aria-label");
      if (label) element.setAttribute("aria-label", translate(label));
      var codes = Array.from(element.children);
      if (codes.some(function (child) { return child.tagName !== "CODE"; })) return;
      var english = element.textContent.trim().replace(/\s+/g, " ");
      var parts = [translate(english)];
      if (parts[0] === english) return;
      // Commands keep their own element, wherever the translated sentence puts them.
      codes.forEach(function (code) {
        var command = code.textContent;
        var index = parts.findIndex(function (part) { return typeof part === "string" && part.includes(command); });
        if (index < 0) return;
        var at = parts[index].indexOf(command);
        code.setAttribute("dir", "ltr");
        parts.splice(index, 1, parts[index].slice(0, at), code, parts[index].slice(at + command.length));
      });
      element.replaceChildren.apply(element, parts);
    });
    document.querySelectorAll('a[href="/tts/"]').forEach(function (link) {
      link.setAttribute("href", "/" + language + "/tts/");
    });
  }

  if (language !== "en") translatePage();

  var title = document.getElementById("install-title");
  if (title) title.textContent = translate(titles[outcome]);
  document.title = translate(titles[outcome]) + " — Vozen";

  document.querySelectorAll("[data-install-outcome]").forEach(function (section) {
    section.hidden = section.getAttribute("data-install-outcome") !== outcome;
  });
})();
