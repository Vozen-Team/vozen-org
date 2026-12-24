/* Shared header markup so every public Vozen surface has the same navigation. */
(function () {
  "use strict";

  // Every new visit to the public pages starts in English. The language of the visit is kept
  // for that tab in sessionStorage; localStorage "vozen.lang" is the saved choice shared with
  // the Helper panel and the dashboards, so an English page never overwrites it.
  const VISIT_LANG_KEY = "vozen.visitLang";

  const tabTitle = document.createElement('script');
  tabTitle.src = new URL('tab-title-v1.js?v=2', document.currentScript.src).href;
  document.head.appendChild(tabTitle);

  const hosts = document.querySelectorAll("[data-vozen-nav]");
  // Entry-page bundles already contain this component's complete styles.
  if (hosts.length && ![...document.querySelectorAll('link[rel="stylesheet"]')].some(link => /\/css\/(?:global-nav-v1|home-(?:critical|full)-v1|(?:tts|helper)-page-v1)\.css(?:\?|$)/.test(link.href))) {
    const stylesheet = document.createElement('link');
    stylesheet.rel = 'stylesheet';
    stylesheet.href = new URL('../css/global-nav-v1.css', document.currentScript.src).href;
    document.head.appendChild(stylesheet);
  }
  const AUTH_CHANNEL_NAME = "vozen.ecosystem.auth.v1";
  const AUTH_REV_KEY = "vozen.ecosystem.authrev";
  const AUTH_EXP_KEY = "vozen.ecosystem.authexp";
  const AUTH_STORE_KEY = "vozen.ecosystem.auth.v2";
  const AUTH_MAX_TTL_MS = 30 * 24 * 60 * 60 * 1000;
  const OAUTH_CLIENT_ID = String(window.VOZEN_ECOSYSTEM_OAUTH?.clientId || "").trim();
  const navLocale = () => {
    try {
      // Premium is a public page too, but it carries its own dictionary instead of the loader.
      const followsVisit = document.querySelector('script[src*="i18n-public-loader-v1.js"]')
        || document.body?.classList.contains("page-premium");
      const value = document.documentElement.dataset.vozenLocale
        || (followsVisit ? readSession(VISIT_LANG_KEY) : localStorage.getItem("vozen.lang"));
      return NAV_LANGUAGES.some(([code]) => code === value) ? value : "en";
    } catch (_) {
      return "en";
    }
  };
  const navText = (key, fallback) => {
    const dictionary = window.VOZEN_I18N || {};
    return dictionary[navLocale()]?.[key] || dictionary.en?.[key] || fallback || key;
  };
  const NAV_LANGUAGES = [
    ["en", "gb", "English"],
    ["pt", "pt", "Português"],
    ["fr", "fr", "Français"],
    ["es", "es", "Español"],
    ["de", "de", "Deutsch"],
    ["tr", "tr", "Türkçe"],
    ["ar", "sa", "العربية"],
    ["zh", "tw", "繁體中文"],
    ["ru", "ru", "Русский"],
    ["ko", "kr", "한국어"],
  ];
  // Options stay lazy; the flag on the button is always visible, alone on narrow screens.
  const flagMarkup = (flag, className = "docs-ecosystem-nav__language-flag", lazy = true) =>
    `<img class="${className}" src="/assets/flags-v2/${flag}.svg" width="24" height="18" alt=""${lazy ? ' loading="lazy"' : ""} decoding="async">`;
  const HTML_LANGUAGES = { pt: "pt-PT", zh: "zh-Hant" };
  const setNavLocale = (value) => {
    const locale = NAV_LANGUAGES.some(([code]) => code === value) ? value : "en";
    writeSession(VISIT_LANG_KEY, locale);
    try { localStorage.setItem("vozen.lang", locale); } catch (_) {}
    document.documentElement.lang = HTML_LANGUAGES[locale] || locale;
    document.documentElement.dataset.vozenLocale = locale;
    document.documentElement.dir = locale === "ar" ? "rtl" : "ltr";
    window.dispatchEvent(new CustomEvent("vozen:languagechange", { detail: { language: locale } }));
    if (typeof window.vozenLoadPublicLocale === 'function') {
      window.vozenLoadPublicLocale(locale).then(() => {
        if (navLocale() === locale) window.dispatchEvent(new CustomEvent('vozen:i18nready'));
      }).catch(() => {});
    }
  };
  const renderDocsLanguageOptions = () => NAV_LANGUAGES.map(([code, flag, name]) =>
    `<li role="option" aria-selected="false"><a class="docs-ecosystem-nav__language-option lang__opt" href="${escapeHtml(location.pathname + location.search + location.hash)}" data-language="${code}">${flagMarkup(flag)}<span class="docs-ecosystem-nav__language-option-name lang__optname">${escapeHtml(name)}</span><span class="docs-ecosystem-nav__language-check lang__check" aria-hidden="true">✓</span></a></li>`).join("");
  const syncDocsLanguageMenus = () => {
    const current = navLocale();
    const selected = NAV_LANGUAGES.find(([code]) => code === current) || NAV_LANGUAGES[0];
    document.querySelectorAll("[data-vozen-docs-language-menu]").forEach((menu) => {
      const button = menu.querySelector("[data-vozen-docs-language-button]");
      const panel = menu.querySelector("[data-vozen-docs-language-panel]");
      const flag = button?.querySelector(".docs-ecosystem-nav__language-flag");
      const name = button?.querySelector(".docs-ecosystem-nav__language-name");
      if (flag) flag.outerHTML = flagMarkup(selected[1], "docs-ecosystem-nav__language-flag", false);
      if (name) name.textContent = selected[2];
      button?.setAttribute("aria-label", navText("ecosystem.siteLanguage", "Site language"));
      panel?.setAttribute("aria-label", navText("ecosystem.chooseLanguage", "Choose language"));
      menu.querySelectorAll("[data-language]").forEach((option) => {
        const active = option.getAttribute("data-language") === current;
        option.classList.toggle("is-active", active);
        option.closest('[role="option"]')?.setAttribute("aria-selected", String(active));
      });
    });
  };
  const applyNavTranslations = () => {
    if (!window.VOZEN_I18N?.[navLocale()]) return;
    document.querySelectorAll("header.vozen-global-nav [data-i18n]").forEach((element) => {
      const key = element.getAttribute("data-i18n");
      if (!key) return;
      const value = navText(key, element.textContent);
      if (element.textContent !== value) element.textContent = value;
    });
    document.querySelectorAll("header.vozen-global-nav [data-i18n-aria-label]").forEach((element) => {
      const key = element.getAttribute("data-i18n-aria-label");
      if (!key) return;
      const value = navText(key, element.getAttribute("aria-label"));
      if (element.getAttribute("aria-label") !== value) element.setAttribute("aria-label", value);
    });
    document.querySelectorAll("header.vozen-global-nav [data-i18n-title]").forEach((element) => {
      const key = element.getAttribute("data-i18n-title");
      if (!key) return;
      const value = navText(key, element.getAttribute("title"));
      if (element.getAttribute("title") !== value) element.setAttribute("title", value);
    });
    syncDocsLanguageMenus();
  };
  window.addEventListener("vozen:i18nready", applyNavTranslations);
  window.addEventListener("vozen:languagechange", applyNavTranslations);
  const readSession = (key) => {
    try {
      return sessionStorage.getItem(key);
    } catch (_) {
      return null;
    }
  };
  const writeSession = (key, value) => {
    try {
      if (value == null) sessionStorage.removeItem(key);
      else sessionStorage.setItem(key, value);
    } catch (_) {}
  };
  // A visit that starts here keeps the language this page is showing.
  if (!readSession(VISIT_LANG_KEY)) writeSession(VISIT_LANG_KEY, navLocale());
  const validToken = (value) => typeof value === "string" && /^[A-Za-z0-9._~-]{20,4096}$/.test(value);
  const clearPersistentAuth = () => {
    try { localStorage.removeItem(AUTH_STORE_KEY); } catch (_) {}
  };
  const readPersistentAuth = () => {
    try {
      const auth = JSON.parse(localStorage.getItem(AUTH_STORE_KEY) || "null");
      const valid = auth
        && auth.version === 2
        && OAUTH_CLIENT_ID
        && auth.clientId === OAUTH_CLIENT_ID
        && validToken(auth.token)
        && Number.isSafeInteger(auth.revision)
        && auth.revision > 0
        && Number.isFinite(auth.expiresAt)
        && auth.expiresAt > Date.now()
        && auth.expiresAt <= Date.now() + AUTH_MAX_TTL_MS;
      if (!valid) {
        const expired = auth && auth.expiresAt <= Date.now();
        // Told on /account by main-v51.js, which runs after this and no longer finds the login.
        if (expired) writeSession("vozen.authReason", "account.sessionExpired");
        // Without oauth-config.js this page cannot tell whose login it is, and every other page still needs it.
        if (expired || OAUTH_CLIENT_ID) clearPersistentAuth();
        return null;
      }
      return auth;
    } catch (_) {
      clearPersistentAuth();
      return null;
    }
  };
  const persistAuth = (token, revision, expiresAt, nav) => {
    if (!OAUTH_CLIENT_ID || !validToken(token) || !Number.isSafeInteger(revision) || revision <= 0) return;
    try {
      localStorage.setItem(AUTH_STORE_KEY, JSON.stringify({
        version: 2,
        clientId: OAUTH_CLIENT_ID,
        token,
        revision,
        expiresAt,
        nav: typeof nav === "string" ? nav : null,
      }));
    } catch (_) {}
  };
  const restorePersistentAuth = () => {
    if (readSession("vozen.ecosystem.dtoken")) return;
    const auth = readPersistentAuth();
    if (!auth) return;
    writeSession("vozen.ecosystem.dtoken", auth.token);
    writeSession(AUTH_REV_KEY, String(auth.revision));
    writeSession(AUTH_EXP_KEY, String(auth.expiresAt));
    if (typeof auth.nav === "string") writeSession("vozen.navuser", auth.nav);
  };
  restorePersistentAuth();
  const currentAuthRevision = () => {
    const revision = Number(readSession(AUTH_REV_KEY));
    return Number.isSafeInteger(revision) && revision > 0 ? revision : 0;
  };
  const hasOAuthResponseHash = () => {
    if (!location.hash || location.hash.length < 2) return false;
    const params = new URLSearchParams(location.hash.slice(1));
    return params.has("access_token") || params.has("error") || params.has("state");
  };
  const cachedAccount = () => {
    try {
      if (!readSession("vozen.ecosystem.dtoken")) return null;
      const raw = readSession("vozen.navuser");
      const parsed = raw ? JSON.parse(raw) : null;
      return parsed && parsed.user && typeof parsed.user.username === "string" ? parsed.user : null;
    } catch (_) {
      return null;
    }
  };
  const escapeHtml = (value) => String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\"/g, "&quot;");
  const discordDecorationAsset = (account) => {
    const asset = account.avatarDecorationAsset
      || account.avatar_decoration_asset
      || account.avatarDecorationData?.asset
      || account.avatar_decoration_data?.asset
      || "";
    return /^[A-Za-z0-9_]{1,128}$/.test(String(asset)) ? String(asset) : "";
  };
  const discordAvatarMarkup = (account) => {
    const initial = escapeHtml(account.username.trim().slice(0, 1).toUpperCase() || "V");
    const id = String(account.id || "");
    const avatar = String(account.avatar || "");
    const validId = /^\d{16,22}$/.test(id);
    const validAvatar = /^(?:a_)?[A-Za-z0-9_]{1,128}$/.test(avatar);

    if (!validId || !validAvatar) {
      return `<span class="docs-ecosystem-nav__account-mark docs-ecosystem-nav__account-mark--fallback" aria-hidden="true">${initial}</span>`;
    }

    const extension = "webp";
    const image = `<img class="docs-ecosystem-nav__account-avatar" src="https://cdn.discordapp.com/avatars/${escapeHtml(id)}/${escapeHtml(avatar)}.${extension}?size=96" alt="" aria-hidden="true" width="24" height="24" referrerpolicy="no-referrer">`;
    const decoration = discordDecorationAsset(account);
    if (!decoration) return image;
    return `<span class="docs-ecosystem-nav__account-avatar-wrap" aria-hidden="true">${image}<img class="docs-ecosystem-nav__account-decoration" src="https://cdn.discordapp.com/avatar-decoration-presets/${escapeHtml(decoration)}.png?size=96" alt="" width="32" height="32" referrerpolicy="no-referrer"></span>`;
  };
  // Older public pages still contain the pre-ecosystem header in their HTML.
  // Remove it before rendering the shared shell so there is only one nav and
  // the existing page scripts keep receiving the canonical #nav element.
  if (hosts.length) {
    document.querySelectorAll("header.nav:not(.vozen-global-nav)").forEach((header) => header.remove());
  }
  const githubIcon = '<svg viewBox="0 0 16 16" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82a7.42 7.42 0 0 1 2-.27c.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z"/></svg>';
  const discordIcon = '<svg viewBox="0 0 24 18" width="18" height="14" fill="currentColor" aria-hidden="true"><path d="M20.3 1.6A19.8 19.8 0 0 0 15.4.1a14 14 0 0 0-.6 1.3 18.3 18.3 0 0 0-5.5 0A13 13 0 0 0 8.6.1 19.7 19.7 0 0 0 3.7 1.6C.6 6.3-.3 10.8.2 15.3a19.9 19.9 0 0 0 6 3 14.7 14.7 0 0 0 1.3-2.1 12.9 12.9 0 0 1-2-1c.2-.1.3-.3.5-.4a14.2 14.2 0 0 0 12 0l.5.4a12.8 12.8 0 0 1-2 1 14.5 14.5 0 0 0 1.3 2.1 19.8 19.8 0 0 0 6-3c.6-5.2-.8-9.7-3.5-13.7ZM8 12.6c-1.2 0-2.1-1.1-2.1-2.4S6.8 7.8 8 7.8s2.2 1.1 2.1 2.4c0 1.3-.9 2.4-2.1 2.4Zm8 0c-1.2 0-2-1-2-2.3 0-1.24.88-2.28 2-2.28s2.02 1.04 2 2.28c0 1.26-.9 2.3-2 2.3Z"/></svg>';

  hosts.forEach((host) => {
    // The build already supplies this header. Keep its DOM and attach the
    // account/language enhancements below instead of replacing it on load.
    if (host.dataset.navPrerendered === "true") return;
    const root = host.dataset.navRoot || "";
    const localeRoot = host.dataset.navLocaleRoot || "";
    const current = host.dataset.navCurrent || "";
    const docsSurface = host.dataset.navSurface === "docs";
    const link = (target) => {
      if (localeRoot && (!target || target === 'tts/' || target === 'helper/')) {
        return `${localeRoot}${target || ''}`;
      }
      return target ? `${root}${target}` : (root || './');
    };
    const currentClass = (name) => current === name ? " is-current" : "";
    const currentAria = (name) => current === name ? ' aria-current="page"' : "";
    const musicLink = `<a class="${currentClass('music').trim()}" href="/music/"${currentAria('music')}>Vozen Music</a>`;
    const productLabel = navText("ecosystem.label", "Ecosystem");

    // Keep Docs event hooks, but use the same visual component on every page.
    if (docsSurface) {
      host.outerHTML = `<header class="nav vozen-global-nav docs-ecosystem-nav" data-vozen-standalone-nav>
        <div class="docs-ecosystem-nav__inner nav__inner">
          <a class="docs-ecosystem-nav__brand brand" href="${link('')}" aria-label="Vozen ecosystem home" data-i18n-aria-label="ecosystem.homeAria">
            <span class="docs-ecosystem-nav__mark brand__mark" aria-hidden="true"><img class="brand__portal" src="${link('favicon.svg')}" alt="" width="40" height="40" /></span>
            <span class="docs-ecosystem-nav__word brand__word">Vozen</span>
            <span class="docs-ecosystem-nav__product nav__product" data-i18n="ecosystem.label">${escapeHtml(productLabel)}</span>
          </a>
          <nav class="docs-ecosystem-nav__links nav__links" aria-label="Vozen products" data-i18n-aria-label="ecosystem.productsAria">
            <a class="${currentClass('tts').trim()}" href="${link('tts/')}"${currentAria('tts')} data-i18n="ecosystem.tts">Vozen TTS</a>
            ${musicLink}
            <a class="${currentClass('helper').trim()}" href="${link('helper/')}"${currentAria('helper')} data-i18n="ecosystem.helper">Vozen Helper</a>
            <a class="${currentClass('commands').trim()}" href="${link('commands/')}"${currentAria('commands')} data-i18n="ecosystem.commands">Commands</a>
            <a class="${currentClass('status').trim()}" href="${link('status')}"${currentAria('status')} data-i18n="ecosystem.status">Status</a>
            <a class="${currentClass('premium').trim()}" href="${link('premium')}"${currentAria('premium')} data-i18n="nav.premium">Premium</a>
          </nav>
          <div class="docs-ecosystem-nav__actions nav__actions">
            <a class="docs-ecosystem-nav__github nav__gh" href="https://github.com/Rexy40407/vozen" target="_blank" rel="noopener noreferrer" aria-label="Vozen on GitHub" data-i18n-aria-label="ecosystem.githubAria">${githubIcon}</a>
            <div class="docs-ecosystem-nav__language lang" data-vozen-docs-language-menu>
              <button class="docs-ecosystem-nav__language-button lang__btn" type="button" data-vozen-docs-language-button aria-haspopup="listbox" aria-expanded="false" aria-label="Site language">
                ${flagMarkup("gb", undefined, false)}<span class="docs-ecosystem-nav__language-name lang__name">English</span>
                <svg class="docs-ecosystem-nav__language-chevron lang__chev" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>
              </button>
              <ul class="docs-ecosystem-nav__language-panel lang__panel" data-vozen-docs-language-panel role="listbox" tabindex="-1" aria-label="Choose language">${renderDocsLanguageOptions()}</ul>
            </div>
            <a class="docs-ecosystem-nav__login nav__login" data-vozen-docs-login href="${link('account/')}">${discordIcon}<span data-i18n="ecosystem.login">Log in</span></a>
            <button class="nav__burger" type="button" aria-label="Menu" aria-expanded="false"><span></span><span></span><span></span></button>
          </div>
        </div>
      </header>`;
      return;
    }

    // The linked repository holds only the TTS code, so the Helper page does not call it open source.
    const githubLabel = current === "helper"
      ? 'aria-label="Vozen on GitHub" data-i18n-aria-label="ecosystem.githubAria"'
      : 'aria-label="Vozen on GitHub (open source)" data-i18n-aria-label="common.githubLabel" title="Open source on GitHub" data-i18n-title="common.githubTitle"';
    host.outerHTML = `<header class="nav vozen-global-nav" id="nav">
      <div class="wrap nav__inner">
        <a class="brand" href="${link('')}" aria-label="Vozen ecosystem home" data-i18n-aria-label="ecosystem.homeAria">
          <span class="brand__mark" aria-hidden="true"><img class="brand__portal" src="${link('favicon.svg')}" alt="" width="40" height="40" /></span>
          <span class="brand__word">Vozen</span>
          <span class="nav__product" data-i18n="ecosystem.label">${escapeHtml(productLabel)}</span>
        </a>
        <nav class="nav__links" aria-label="Primary" data-i18n-aria-label="ecosystem.productsAria">
          <a class="${currentClass('tts').trim()}" href="${link('tts/')}"${currentAria('tts')} data-i18n="ecosystem.tts">Vozen TTS</a>
          ${musicLink}
          <a class="${currentClass('helper').trim()}" href="${link('helper/')}"${currentAria('helper')} data-i18n="ecosystem.helper">Vozen Helper</a>
          <a class="${currentClass('commands').trim()}" href="${link('commands/')}"${currentAria('commands')} data-i18n="ecosystem.commands">Commands</a>
          <a class="${currentClass('status').trim()}" href="${link('status')}"${currentAria('status')} data-i18n="ecosystem.status">Status</a>
          <a class="${currentClass('premium').trim()}" href="${link('premium')}"${currentAria('premium')} data-i18n="nav.premium">Premium</a>
        </nav>
        <div class="nav__actions">
          <a class="nav__gh" href="https://github.com/Rexy40407/vozen" target="_blank" rel="noopener" ${githubLabel}>${githubIcon}</a>
          <div class="lang" id="langMenu">
            <button class="lang__btn" id="langBtn" type="button" aria-haspopup="listbox" aria-expanded="false" aria-label="Site language" data-i18n-aria-label="ecosystem.siteLanguage">
              <span class="lang__flag" id="langBtnFlag">${flagMarkup("gb", "lang__flag-icon", false)}</span><span class="lang__name" id="langBtnName">English</span>
              <svg class="lang__chev" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>
            </button>
            <ul class="lang__panel" id="langPanel" role="listbox" tabindex="-1" aria-label="Choose language" data-i18n-aria-label="ecosystem.chooseLanguage"></ul>
          </div>
          <a class="btn btn--primary btn--discord-cta btn--sm nav__login" id="navLogin" href="${link('account/')}">${discordIcon}<span data-i18n="ecosystem.login">Log in</span></a>
          <button class="nav__burger" id="burger" aria-label="Menu" aria-expanded="false"><span></span><span></span><span></span></button>
        </div>
      </div>
    </header>`;
  });
  document.querySelectorAll('header.vozen-global-nav').forEach(header => {
    const burger = header.querySelector('.nav__burger');
    const links = header.querySelector('.nav__links');
    if (links && burger) {
      links.id ||= 'vozen-primary-links';
      burger.setAttribute('aria-controls', links.id);
    }
    const close = () => {
      links?.classList.remove('is-open');
      burger?.setAttribute('aria-expanded', 'false');
    };
    if (header.hasAttribute('data-vozen-standalone-nav')) {
      burger?.addEventListener('click', () => {
        const open = burger.getAttribute('aria-expanded') !== 'true';
        links?.classList.toggle('is-open', open);
        burger.setAttribute('aria-expanded', String(open));
      });
      links?.addEventListener('click', event => { if (event.target.closest('a')) close(); });
    }
    const updateScroll = () => header.classList.toggle('is-stuck',
      window.scrollY > 12 || Array.from(document.querySelectorAll('.workspace-main')).some(node => node.scrollTop > 12));
    updateScroll();
    document.addEventListener('scroll', updateScroll, { capture: true, passive: true });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && burger?.getAttribute('aria-expanded') === 'true') {
        close();
        burger.focus();
      }
    });
    document.addEventListener('click', event => {
      if (!header.contains(event.target)) close();
    });
    window.matchMedia('(min-width: 1280px)').addEventListener('change', event => {
      if (event.matches) close();
    });
  });
  document.querySelectorAll("[data-vozen-docs-language-menu]").forEach((menu, index) => {
    const button = menu.querySelector("[data-vozen-docs-language-button]");
    const panel = menu.querySelector("[data-vozen-docs-language-panel]");
    if (!button || !panel) return;
    const options = [...panel.querySelectorAll("[data-language]")];
    if (!options.length) return;
    panel.id ||= "vozen-language-panel-" + index;
    button.setAttribute("aria-controls", panel.id);
    for (const option of options) {
      const item = option.closest("li");
      item?.setAttribute("role", "presentation");
      item?.removeAttribute("aria-selected");
      option.setAttribute("role", "option");
      option.tabIndex = -1;
    }
    const close = () => {
      menu.classList.remove("is-open");
      button?.setAttribute("aria-expanded", "false");
    };
    const open = () => {
      menu.classList.add("is-open");
      button.setAttribute("aria-expanded", "true");
      (options.find(option => option.getAttribute("aria-selected") === "true") || options[0]).focus();
    };
    button.addEventListener("click", () => menu.classList.contains("is-open") ? close() : open());
    button.addEventListener("keydown", (event) => {
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
      event.preventDefault();
      open();
    });
    menu.addEventListener("focusout", (event) => {
      if (event.relatedTarget && !menu.contains(event.relatedTarget)) close();
    });
    panel.addEventListener("keydown", (event) => {
      const index = options.indexOf(event.target);
      if (index < 0) return;
      const count = options.length;
      let next;
      switch (event.key) {
        case "ArrowDown": next = (index + 1) % count; break;
        case "ArrowUp": next = (index + count - 1) % count; break;
        case "Home": next = 0; break;
        case "End": next = count - 1; break;
        case " ": event.preventDefault(); options[index].click(); return;
        default: return;
      }
      event.preventDefault();
      options[next].focus();
    });
    panel?.addEventListener("click", (event) => {
      const option = event.target.closest("[data-language]");
      if (!option) return;
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      setNavLocale(option.getAttribute("data-language"));
      close();
      button?.focus({ preventScroll: true });
    });
    document.addEventListener("pointerdown", (event) => {
      if (!menu.contains(event.target)) close();
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && menu.classList.contains("is-open")) {
        close();
        button?.focus();
      }
    });
  });
  syncDocsLanguageMenus();

  const renderDocsAccount = () => {
    const account = cachedAccount();
    document.querySelectorAll("[data-vozen-docs-login]").forEach((link) => {
      if (!account) {
        link.classList.remove("docs-ecosystem-nav__login--account", "nav__login--account");
        link.removeAttribute("aria-label");
        link.innerHTML = `${discordIcon}<span data-i18n="ecosystem.login">${navText("ecosystem.login", "Log in")}</span>`;
        return;
      }
      const username = escapeHtml(account.username);
      link.classList.add("docs-ecosystem-nav__login--account", "nav__login--account");
      link.setAttribute("aria-label", `Open ${account.username}'s Vozen account`);
      link.innerHTML = `${discordAvatarMarkup(account)}<span>${username}</span>`;
    });
  };
  renderDocsAccount();
  if (typeof BroadcastChannel === "function") {
    try {
      const channel = new BroadcastChannel(AUTH_CHANNEL_NAME);
      channel.addEventListener("message", (event) => {
        const message = event.data;
        if (!message || typeof message.type !== "string") return;
        if (
          message.type === "session" &&
          typeof message.token === "string" &&
          Number.isSafeInteger(message.revision) &&
          message.revision > 0 &&
          message.revision >= currentAuthRevision() &&
          !hasOAuthResponseHash()
        ) {
          writeSession("vozen.ecosystem.dtoken", message.token);
          writeSession(AUTH_REV_KEY, String(message.revision));
          const expiresAt = Number(message.expiresAt);
          if (Number.isFinite(expiresAt) && expiresAt > Date.now()) writeSession(AUTH_EXP_KEY, String(expiresAt));
          if (typeof message.nav === "string") writeSession("vozen.navuser", message.nav);
          if (Number.isFinite(expiresAt) && expiresAt > Date.now()) {
            persistAuth(message.token, message.revision, expiresAt, message.nav);
          }
        } else if (
          message.type === "profile" &&
          Number.isSafeInteger(message.revision) &&
          message.revision > 0 &&
          message.revision >= currentAuthRevision()
        ) {
          writeSession("vozen.navuser", typeof message.nav === "string" ? message.nav : null);
          const token = readSession("vozen.ecosystem.dtoken");
          const expiresAt = Number(readSession(AUTH_EXP_KEY));
          if (token && Number.isFinite(expiresAt) && expiresAt > Date.now()) {
            persistAuth(token, currentAuthRevision(), expiresAt, message.nav);
          }
        } else if (
          message.type === "logout" &&
          Number.isSafeInteger(message.revision) &&
          message.revision > 0 &&
          message.revision >= currentAuthRevision()
        ) {
          writeSession("vozen.ecosystem.dtoken", null);
          writeSession("vozen.navuser", null);
          writeSession(AUTH_EXP_KEY, null);
          writeSession(AUTH_REV_KEY, String(message.revision));
          clearPersistentAuth();
        }
        renderDocsAccount();
      });
      if (!readSession("vozen.ecosystem.dtoken") && !hasOAuthResponseHash()) {
        channel.postMessage({ type: "request" });
      }
    } catch (_) {}
  }
  window.setTimeout(applyNavTranslations, 0);
})();
