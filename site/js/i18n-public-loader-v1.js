/* Loads only the public locale that the visitor selected, with English as a
   deterministic fallback. Locale bundles extend the same in-memory objects so
   changing language never requires downloading the private workspace copy. */
(function () {
  "use strict";

  var supported = ["en", "pt", "fr", "es", "de", "tr", "ar", "zh", "ru", "ko"];
  var script = document.currentScript;
  var baseUrl = new URL("i18n-public/", script && script.src ? script.src : document.baseURI);
  var pending = {};
  var bundleVersions = {"en":"431549b4e225","pt":"3db1e7fe1217","fr":"4c67accd80cb","es":"33d332177e08","de":"d41c3c7c4084","tr":"9f22f86bea62","ar":"fcc2618b25ef","zh":"f85eea8231bf","ru":"0177c69c15c9","ko":"0cfc732f16c5"};
  window.VOZEN_I18N = window.VOZEN_I18N || {};

  function safeLocale(value) {
    return supported.indexOf(value) >= 0 ? value : "en";
  }

  function load(locale) {
    locale = safeLocale(locale);
    if (window.VOZEN_I18N[locale]) return Promise.resolve(locale);
    if (pending[locale]) return pending[locale];
    pending[locale] = new Promise(function (resolve, reject) {
      var element = document.createElement("script");
      element.src = new URL(locale + ".js?v=" + bundleVersions[locale], baseUrl).href;
      element.async = true;
      element.onload = function () { resolve(locale); };
      element.onerror = function () {
        delete pending[locale];
        reject(new Error("Could not load public locale " + locale));
      };
      document.head.appendChild(element);
    });
    return pending[locale];
  }

  var localizedRoute = document.documentElement.getAttribute("data-vozen-localized-route");
  var pathLocale = location.pathname.split('/')[1];
  var routeLocale = supported.indexOf(pathLocale) >= 0 ? pathLocale : null;
  var selected = routeLocale ? safeLocale(routeLocale) : "en";
  // Every new visit starts in English; a language picked during the visit is kept for that tab
  // only. global-nav-v1.js runs the same check when it loads first.
  try {
    if (!sessionStorage.getItem("vozen.langVisit")) {
      sessionStorage.setItem("vozen.langVisit", "1");
      if (!routeLocale) localStorage.setItem("vozen.lang", "en");
    }
  } catch (_) {}
  if (!routeLocale) {
    try { selected = safeLocale(localStorage.getItem("vozen.lang") || "en"); } catch (_) {}
  }
  window.vozenLocalizedUrl = localizedRoute ? function (locale) {
    locale = safeLocale(locale);
    var suffix = localizedRoute === "home" ? "" : localizedRoute + "/";
    return "/" + (locale === "en" ? "" : locale + "/") + suffix + location.search + location.hash;
  } : null;
  window.vozenLoadPublicLocale = load;
  window.vozenPublicI18nReady = load("en")
    .then(function () { return selected === "en" ? "en" : load(selected); })
    .catch(function () { return load("en"); });
}());
