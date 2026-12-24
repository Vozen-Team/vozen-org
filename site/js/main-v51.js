/* ═══════════════════════════════════════════════════════════
   Vozen site — main-v51.js
   ═══════════════════════════════════════════════════════════ */
(function () {
  "use strict";

  /* ── config ──────────────────────────────────────────────
     TTS_CLIENT_ID é público (está em qualquer link de convite).
     SUPPORT_URL é o convite do servidor de suporte do Vozen. */
  const TTS_CLIENT_ID = "1523826014935842997";
  const INVITE_PERMISSIONS = "326420745232"; // Connect+Speak+ViewChannel+SendMessages+ReadMessageHistory+EmbedLinks + threads dos jogos (CreatePublicThreads+SendMessagesInThreads+ManageThreads)
  const SUPPORT_URL = "https://discord.gg/4kYw2WUbNN"; // servidor de suporte do Vozen
  // Painel Premium: base HTTPS da API do bot (GET /api/me/premium). VAZIO => o painel fica
  // escondido (a feature ainda não está no ar). Preenche com o teu host quando tiveres o
  // domínio/túnel + PREMIUM_API_ENABLED=true no bot. Ex.: "https://api.vozen.xyz".
  const PREMIUM_API_BASE = "https://api.vozen.org";
  const BILLING_INTENT_KEY = "vozen.billingIntent";
  const FALLBACK_INVITE_URL =
    TTS_CLIENT_ID && TTS_CLIENT_ID !== "YOUR_CLIENT_ID"
      ? "/dashboard?add=1"
      : "#";
  const TOPGG_URL =
    TTS_CLIENT_ID && TTS_CLIENT_ID !== "YOUR_CLIENT_ID" ? `https://top.gg/bot/${TTS_CLIENT_ID}/vote` : "#";

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  async function fetchWithTimeout(url, options, timeoutMs = 10000) {
    const controller = typeof AbortController === "function" ? new AbortController() : null;
    const timer = controller ? window.setTimeout(() => controller.abort(), timeoutMs) : 0;
    try {
      return await fetch(url, {
        ...(options || {}),
        ...(controller ? { signal: controller.signal } : {}),
      });
    } finally {
      if (timer) window.clearTimeout(timer);
    }
  }
  // Página dedicada da conta (account.html). Só aí o painel Premium é o conteúdo
  // principal — e mostra o estado "em breve" enquanto o backend não está no ar.
  const IS_ACCOUNT = document.body.classList.contains("page-account");
  const IS_PREMIUM = document.body.classList.contains("page-premium");
  // The API also enforces its independent new-purchases switch.
  const PAYMENTS_ENABLED = true;
  const PREMIUM_PLANS_URL = "/premium#plans";
  // The plans were once a section of the home page, and links already posted in Discord still say so.
  if (location.hash === "#premium" && document.body.getAttribute("data-i18n-document-title") === "home.documentTitle") {
    location.replace(PREMIUM_PLANS_URL);
  }
  // Deterministic fixture for local visual QA. The hostname gate keeps this branch unreachable on
  // vozen.org; it exists so the authenticated layout can be reviewed without copying a real token
  // or Discord profile into development tools.
  const IS_ACCOUNT_PREVIEW =
    IS_ACCOUNT &&
    (location.hostname === "127.0.0.1" || location.hostname === "localhost") &&
    new URLSearchParams(location.search).get("preview") === "account";

  /* ── external links ──────────────────────────────────── */
  // target=_blank links get rel=noopener noreferrer (reverse-tabnabbing defence). The static
  // HTML links already carry it; these JS-assigned ones must set it too (SEC audit S7).
  $$(".js-invite").forEach((a) => {
    const secureHref = typeof window.vozenTtsInstallHref === "function"
      ? window.vozenTtsInstallHref(a.dataset.ttsInstallSource || "tts-hero")
      : null;
    const inviteHref = secureHref || FALLBACK_INVITE_URL;
    a.href = inviteHref;
    if (secureHref) {
      a.removeAttribute("target");
      a.removeAttribute("rel");
    } else if (inviteHref !== "#") {
      a.target = "_blank";
      a.rel = "noopener noreferrer";
    }
  });
  $$(".js-support").forEach((a) => {
    a.href = SUPPORT_URL;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
  });
  $$(".js-vote").forEach((a) => {
    a.href = TOPGG_URL;
    if (TOPGG_URL !== "#") {
      a.target = "_blank";
      a.rel = "noopener noreferrer";
    }
  });

  /* ── i18n ────────────────────────────────────────────── */
  const DICT = window.VOZEN_I18N || (window.VOZEN_I18N = {});
  // Idioma por defeito: INGLÊS. NÃO fazemos sniffing do navigator (senão um browser PT
  // abria o site em português). Só respeitamos uma escolha EXPLÍCITA (guardada quando o
  // utilizador carrega no toggle EN/PT). Chave nova ("vozen.lang") para ignorar o valor que
  // a versão anterior auto-guardava a partir do navigator — assim toda a gente recomeça em EN.
  const LS_KEY = "vozen.lang";
  // Língua desta visita (por separador). A chave acima é a escolha guardada, partilhada com o
  // painel do Helper e os dashboards: abrir uma página em inglês não a segue nem a substitui.
  const VISIT_LANG_KEY = "vozen.visitLang";
  const DEFAULT_LANG = "en";
  let lang = DEFAULT_LANG;

  // Nome de uma língua NA LÍNGUA DO SITE (segue o botão EN/PT). Via Intl.DisplayNames
  // (dados do browser) — sem tabela à mão. PT devolve minúsculas ("inglês"), por isso
  // capitalizamos a 1.ª letra. Falha do ICU -> código em maiúsculas.
  const capFirst = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
  function hearLangName(code, siteLang) {
    try {
      return capFirst(new Intl.DisplayNames([siteLang, "en"], { type: "language" }).of(code));
    } catch {
      return code.toUpperCase();
    }
  }
  // Reescreve as labels dos chips do "Hear it" (e o nome no cartão) na língua do site.
  function localizeHear(siteLang) {
    $$(".hear__chip").forEach((c) => {
      const nameEl = c.querySelector(".hear__chip-name");
      if (nameEl) nameEl.textContent = hearLangName(c.dataset.sample, siteLang);
    });
    const active = document.querySelector(".hear__chip.is-active");
    const langEl = document.getElementById("hearLang");
    if (active && langEl) langEl.textContent = hearLangName(active.dataset.sample, siteLang);
  }

  // As 10 línguas do seletor: [código, símbolo SVG da bandeira, autónimo].
  // O documento inteiro muda para RTL em árabe; as restantes línguas usam LTR.
  const LANG_UI = [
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
  const flagMarkup = (flag, className = "lang__flag", lazy = true) =>
    `<img class="${className}" src="/assets/flags-v2/${flag}.svg" width="24" height="18" alt=""${lazy ? ' loading="lazy"' : ""} decoding="async">`;
  const LANG_META = Object.fromEntries(LANG_UI.map(([c, flag, name]) => [c, { flag, name }]));
  const LANG_HTML = { pt: "pt-PT", zh: "zh-Hant" };

  // Keep every surface on the same, deliberately small locale contract. Older site versions
  // stored additional language codes; those are not supported by the current catalogue, so a
  // returning visitor safely starts in English instead of seeing a mixed-language interface.
  function isSupportedLanguage(value) {
    return typeof value === "string" && Object.prototype.hasOwnProperty.call(LANG_META, value);
  }
  const routeLanguage = location.pathname.split('/')[1];
  if (isSupportedLanguage(routeLanguage)) {
    lang = routeLanguage;
    try { localStorage.setItem(LS_KEY, routeLanguage); } catch {}
  } else if (typeof window.vozenLoadPublicLocale === "function" || IS_PREMIUM) {
    try {
      const visitLanguage = sessionStorage.getItem(VISIT_LANG_KEY);
      if (isSupportedLanguage(visitLanguage)) lang = visitLanguage;
    } catch {}
  } else {
    try {
      const storedLanguage = localStorage.getItem(LS_KEY);
      if (isSupportedLanguage(storedLanguage)) lang = storedLanguage;
      else if (storedLanguage) localStorage.setItem(LS_KEY, DEFAULT_LANG);
    } catch {}
  }

  // Sincroniza o dropdown custom com a língua ativa: trigger (bandeira+nome) e o item ativo.
  function syncLangMenu(code) {
    const m = LANG_META[code];
    if (!m) return;
    const bf = $("#langBtnFlag"),
      bn = $("#langBtnName");
    if (bf) bf.innerHTML = flagMarkup(m.flag, "lang__flag", false);
    if (bn) bn.textContent = m.name;
    $$(".lang__opt").forEach((o) => {
      const on = o.dataset.lang === code;
      o.classList.toggle("is-active", on);
      o.setAttribute("aria-selected", on ? "true" : "false");
    });
  }

  function applyLang(l) {
    lang = isSupportedLanguage(l) && DICT[l] ? l : DEFAULT_LANG;
    document.documentElement.lang = LANG_HTML[lang] || lang;
    document.documentElement.dataset.vozenLocale = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
    const d = DICT[lang];
    $$("[data-i18n], [data-preview-i18n]").forEach((el) => {
      const k = el.getAttribute("data-i18n") || el.getAttribute("data-preview-i18n");
      if (d[k] != null && el.textContent !== d[k]) {
        const code = el.querySelector(':scope > code');
        const command = code?.textContent;
        if (command && d[k].includes(command)) {
          const index = d[k].indexOf(command);
          el.replaceChildren(d[k].slice(0, index), code, d[k].slice(index + command.length));
        } else el.textContent = d[k];
      }
    });
    const translatedAttributes = [
      ["data-i18n-aria-label", "aria-label"],
      ["data-i18n-placeholder", "placeholder"],
      ["data-i18n-title", "title"],
    ];
    translatedAttributes.forEach(([marker, attribute]) => {
      $$(`[${marker}]`).forEach((el) => {
        const k = el.getAttribute(marker);
        if (d[k] != null && el.getAttribute(attribute) !== d[k]) el.setAttribute(attribute, d[k]);
      });
    });
    const documentTitleKey = document.body?.getAttribute("data-i18n-document-title");
    if (documentTitleKey && d[documentTitleKey] != null) document.title = d[documentTitleKey];
    syncLangMenu(lang);
    localizeHear(lang);
    renderCommands();
    renderFaq();
    renderPanel(); // re-renderiza o painel Premium na língua atual (sem novo fetch)
    window.dispatchEvent(
      new CustomEvent("vozen:languagechange", { detail: { language: lang } }),
    );
  }

  // Dropdown custom de idioma (estilo MEE6): botão-trigger + painel role="listbox".
  // Nativo <select> não mostra bandeiras (o <option> é desenhado pelo SO), daí o custom.
  function buildLangMenu() {
    const menu = $("#langMenu"),
      btn = $("#langBtn"),
      panel = $("#langPanel");
    if (!menu || !btn || !panel) return;
    panel.innerHTML = LANG_UI.map(
      ([code, flag, name]) =>
        `<li role="presentation"><a class="lang__opt" href="${typeof window.vozenLocalizedUrl === 'function' ? window.vozenLocalizedUrl(code) : '/' + (code === 'en' ? '' : code + '/')}" role="option" data-lang="${code}" aria-selected="false" tabindex="-1">` +
        `${flagMarkup(flag)}<span class="lang__optname">${name}</span>` +
        `<svg class="lang__check" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6L9 17l-5-5"/></svg></a></li>`,
    ).join("");
    const opts = $$(".lang__opt", panel);
    const isOpen = () => menu.classList.contains("is-open");
    const focusOption = (option) => {
      option.focus({ preventScroll: true });
      panel.scrollTop = option.offsetTop - panel.clientHeight / 2;
    };
    const open = () => {
      menu.classList.add("is-open");
      btn.setAttribute("aria-expanded", "true");
      const cur = panel.querySelector('[aria-selected="true"]') || opts[0];
      if (cur) focusOption(cur);
    };
    const close = (focusBtn) => {
      menu.classList.remove("is-open");
      btn.setAttribute("aria-expanded", "false");
      if (focusBtn) btn.focus({ preventScroll: true });
    };
    let choice = 0;
    // Persistence is optional; the current page must work in private mode too.
    const saveChoice = (code) => {
      try { sessionStorage.setItem(VISIT_LANG_KEY, code); } catch {}
      try { localStorage.setItem(LS_KEY, code); } catch {}
    };
    const choose = async (code) => {
      const currentChoice = ++choice;
      // Saved before the language file loads: leaving the page or a network error must not lose the choice.
      saveChoice(code);
      // A translated address always opens in its own language, so another language is another address.
      if (isSupportedLanguage(routeLanguage) && code !== routeLanguage && typeof window.vozenLocalizedUrl === "function") {
        window.location.assign(window.vozenLocalizedUrl(code));
        return;
      }
      if (typeof window.vozenLoadPublicLocale === "function") {
        try { await window.vozenLoadPublicLocale(code); } catch { code = DEFAULT_LANG; }
      }
      if (choice !== currentChoice) return;
      applyLang(code);
    };
    btn.addEventListener("click", () => (isOpen() ? close(false) : open()));
    btn.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        open();
      }
    });
    opts.forEach((o, i) => {
      o.addEventListener("click", (event) => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        choose(o.dataset.lang);
        close(true);
      });
      o.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          choose(o.dataset.lang);
          close(true);
        } else if (e.key === "ArrowDown") {
          e.preventDefault();
          focusOption(opts[i + 1] || opts[0]);
        } else if (e.key === "ArrowUp") {
          e.preventDefault();
          focusOption(opts[i - 1] || opts[opts.length - 1]);
        } else if (e.key === "Home") {
          e.preventDefault();
          focusOption(opts[0]);
        } else if (e.key === "End") {
          e.preventDefault();
          focusOption(opts[opts.length - 1]);
        } else if (e.key === "Escape") {
          e.preventDefault();
          close(true);
        }
      });
    });
    // clique fora fecha
    document.addEventListener("click", (e) => {
      if (isOpen() && !menu.contains(e.target)) close(false);
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && isOpen()) {
        event.preventDefault();
        close(true);
      }
    });
    menu.addEventListener("focusout", (event) => {
      if (isOpen() && event.relatedTarget && !menu.contains(event.relatedTarget)) close(false);
    });
  }
  buildLangMenu();

  /* ── toggle Mês/Ano dos preços ───────────────────────── */
  // Só troca o que se vê (classe .is-annual na grelha); os spans .amt/.per fazem o resto.
  const pricingGrid = $(".pricing");
  $$(".bill-toggle__btn").forEach((b) =>
    b.addEventListener("click", () => {
      const annual = b.dataset.bill === "year";
      if (pricingGrid) pricingGrid.classList.toggle("is-annual", annual);
      $$(".bill-toggle__btn").forEach((x) => x.classList.toggle("is-active", x === b));
    }),
  );

  /* ── toggle 2/5 servidores (só no cartão Premium) ─────── */
  // Mesma tier, muda o nº de licenças e o preço. Como o bill-toggle: só troca uma classe
  // (.is-5 no cartão); o CSS mostra o combo certo (preço/período/riscado/deal/nota).
  const proCard = $(".price-card--pro");
  $$(".seat-toggle__btn").forEach((b) =>
    b.addEventListener("click", () => {
      if (proCard) proCard.classList.toggle("is-5", b.dataset.seats === "5");
      $$(".seat-toggle__btn").forEach((x) => x.classList.toggle("is-active", x === b));
    }),
  );

  /* ── Stripe checkout ───────────────────────────────────────────────── */
  function readBillingIntent() {
    if (!PAYMENTS_ENABLED) {
      try { sessionStorage.removeItem(BILLING_INTENT_KEY); } catch {}
      return null;
    }
    try {
      const raw = sessionStorage.getItem(BILLING_INTENT_KEY);
      sessionStorage.removeItem(BILLING_INTENT_KEY);
      if (!raw) return null;
      const value = JSON.parse(raw);
      return value && ["plus", "premium"].includes(value.plan) && ["monthly", "yearly"].includes(value.interval) ? value : null;
    } catch { return null; }
  }

  let billingCheckoutOpener = null;
  let billingRequest = null;
  let billingScrollY = 0;
  let billingPendingScrollY = null;
  let billingBodyStyle = null;
  let billingStripeCheckout = null;
  // Closing or restarting the checkout ends the current attempt: its late replies must not reach
  // the next one. A counter, because Retry keeps the same billingRequest object.
  let billingAttempt = 0;
  // Stripe refuses a second embedded checkout while one exists, so creations run one at a time.
  let billingStripeQueue = Promise.resolve();

  function lockBillingScroll() {
    if (billingBodyStyle) return;
    billingScrollY = billingPendingScrollY ?? window.scrollY;
    billingPendingScrollY = null;
    billingBodyStyle = {
      position: document.body.style.position, top: document.body.style.top,
      left: document.body.style.left, right: document.body.style.right,
      width: document.body.style.width, overflow: document.body.style.overflow,
    };
    document.body.style.position = "fixed";
    document.body.style.top = `-${billingScrollY}px`;
    document.body.style.left = "0";
    document.body.style.right = "0";
    document.body.style.width = "100%";
    document.body.style.overflow = "hidden";
  }

  function unlockBillingScroll() {
    if (!billingBodyStyle) return;
    const previous = billingBodyStyle;
    document.body.style.position = previous.position;
    document.body.style.top = previous.top;
    document.body.style.left = previous.left;
    document.body.style.right = previous.right;
    document.body.style.width = previous.width;
    document.body.style.overflow = previous.overflow;
    billingBodyStyle = null;
    billingPendingScrollY = null;
    window.scrollTo(0, billingScrollY);
  }

  // The return from Stripe's own page does not say which plan was paid, so its texts stay neutral.
  const billingPlanName = (plan) =>
    t(plan === "plus" ? "price.plus.name" : plan === "premium" ? "price.pro.name" : "billing.yourPlan");

  // The plan cards hold the only copy of the prices, with the period and servers already translated.
  function billingOffer(plan, interval, seats) {
    const period = interval === "yearly" ? "y" : "m";
    const cardText = (part) => $(plan === "plus"
      ? `.price-card--plus .${part}--${period}`
      : `.price-card--pro .${part}--${period}.${part}--s${seats === 5 ? 5 : 2}`)?.textContent || "";
    return `${cardText("amt")} ${cardText("per")}`.trim();
  }

  // After sign-in the page starts over, so the cards go back to the saved choice.
  function showBillingChoice({ plan, interval, seats }) {
    $(`.bill-toggle__btn[data-bill="${interval === "yearly" ? "year" : "month"}"]`)?.click();
    if (plan === "premium") $(`.seat-toggle__btn[data-seats="${seats === 5 ? 5 : 2}"]`)?.click();
  }

  function billingCheckoutModal(plan, interval, seats) {
    const planName = billingPlanName(plan);
    const summary = plan
      ? `<p class="billing-modal__offer">${esc(billingOffer(plan, interval, seats))}</p>` +
        `<p>${t("billing.renewal")} <a href="/terms" target="_blank" rel="noopener">${t("foot.terms")}</a> · <a href="/privacy" target="_blank" rel="noopener">${t("foot.privacy")}</a></p>`
      : `<p>${t("billing.secure")}</p>`;
    return (
      `<div class="billing-modal" id="vozenBillingModal" hidden>` +
      `<div class="billing-modal__backdrop" id="vozenBillingBackdrop"></div>` +
      `<section class="billing-modal__dialog" role="dialog" aria-modal="true" aria-labelledby="vozenBillingTitle" tabindex="-1">` +
      `<header class="billing-modal__head"><div><span class="billing-modal__eyebrow">${t("billing.eyebrow")}</span><h2 id="vozenBillingTitle">${planName}</h2>${summary}</div>` +
      `<button class="billing-modal__close" id="vozenBillingClose" type="button" aria-label="${esc(t("claim.help.close"))}">&times;</button></header>` +
      `<div class="billing-modal__steps" aria-label="${esc(t("billing.progress"))}"><span class="is-active" id="vozenBillingStepPayment"><i>1</i><b>${t("billing.stepPayment")}</b></span><span id="vozenBillingStepDone"><i>2</i><b>${t("billing.stepDone")}</b></span></div>` +
      `<div class="billing-modal__body" id="vozenBillingBody">` +
      `<div class="billing-modal__auth" id="vozenBillingAuth" hidden><p class="billing-modal__lead">${t("panel.login")}</p><p>${t("price.idNote")}</p><button type="button" class="btn btn--primary btn--discord-cta billing-modal__login" id="vozenBillingLogin">${DISCORD_MARK}<span>${t("panel.login")}</span></button><p class="billing-modal__status" id="vozenBillingAuthStatus" role="status" aria-live="polite"></p></div>` +
      // Without novalidate the browser would show its own message, in its own language.
      `<form class="billing-modal__consent" id="vozenBillingConsent" novalidate hidden><div class="billing-modal__accept"><input type="checkbox" id="vozenBillingAccept" required aria-describedby="vozenBillingConsentError"><p><label for="vozenBillingAccept">${t("billing.startConsent")}</label> <a href="/terms" target="_blank" rel="noopener">${t("foot.terms")}</a></p></div><p class="billing-modal__status" id="vozenBillingConsentError" role="alert"></p><button type="submit" class="btn btn--primary">${t("price.checkout")}</button></form>` +
      `<div class="billing-modal__payment" id="vozenBillingPayment" hidden><div class="billing-modal__checkout" id="vozenEmbeddedCheckout" aria-live="polite"><div class="billing-modal__loading"><span class="billing-modal__spinner" aria-hidden="true"></span><p>${t("billing.loading")}</p></div></div><p class="billing-modal__trust"><span aria-hidden="true">⌁</span> ${t("billing.secure")}</p><span id="vozenBillingFocusEnd" tabindex="0"></span></div>` +
      `<div class="billing-modal__done" id="vozenBillingDone" hidden><div class="billing-modal__done-icon" aria-hidden="true">✓</div><h3>${t("billing.doneTitle")}</h3><p id="vozenBillingDoneText" role="status" aria-live="polite">${t("billing.processing")}</p>${IS_ACCOUNT ? "" : `<a class="btn btn--ghost" href="/account/">${t("account.yourAccount")}</a>`}<button type="button" class="btn btn--primary" id="vozenBillingDoneClose">${t("claim.help.close")}</button></div>` +
      `</div></section></div>`
    );
  }

  function setBillingPhase(phase) {
    const modal = document.getElementById("vozenBillingModal");
    if (!modal) return;
    const auth = modal.querySelector("#vozenBillingAuth");
    const consent = modal.querySelector("#vozenBillingConsent");
    const payment = modal.querySelector("#vozenBillingPayment");
    const done = modal.querySelector("#vozenBillingDone");
    const stepPayment = modal.querySelector("#vozenBillingStepPayment");
    const stepDone = modal.querySelector("#vozenBillingStepDone");
    if (auth) auth.hidden = phase !== "auth";
    if (consent) consent.hidden = phase !== "consent";
    if (payment) payment.hidden = phase !== "payment";
    if (done) done.hidden = phase !== "done";
    stepPayment?.classList.toggle("is-active", phase !== "done");
    stepDone?.classList.toggle("is-active", phase === "done");
    modal.dataset.phase = phase;
  }

  function setBillingConsentError(message) {
    const box = document.getElementById("vozenBillingAccept");
    box?.setAttribute("aria-invalid", String(!!message));
    const error = document.getElementById("vozenBillingConsentError");
    if (error) error.textContent = message;
    if (message) box?.focus();
  }

  // Every request that opens a payment passes here first.
  function billingConsentMissing() {
    if (billingRequest?.startConsent) return false;
    setBillingPhase("consent");
    setBillingConsentError(t("billing.startConsentMissing"));
    return true;
  }

  function showBillingError(message = t("panel.error"), { hosted = false, retry = true, account = false } = {}) {
    const checkout = document.getElementById("vozenEmbeddedCheckout");
    if (!checkout) return;
    checkout.innerHTML = `<div class="billing-modal__error"><span class="billing-modal__error-icon" aria-hidden="true">!</span><strong>${esc(message)}</strong>${account ? `<a class="btn btn--primary" href="/account/">${t("account.changePlan")}</a>` : ""}${retry ? `<button type="button" class="btn btn--primary" id="vozenBillingRetry">${t("panel.retry")}</button>` : ""}${hosted ? `<button type="button" class="billing-modal__hosted" id="vozenBillingHostedFallback">${t("billing.hostedFallback")}</button>` : ""}</div>`;
    document.getElementById("vozenBillingRetry")?.addEventListener("click", () => void continueBillingCheckout());
    document.getElementById("vozenBillingHostedFallback")?.addEventListener("click", () => void continueHostedBillingCheckout());
  }

  // Refusals that the Stripe page would only repeat, so it is not offered as a way around them.
  function showBillingRefusal(status, code) {
    if (status === 409 && code === "subscription_exists") {
      const plan = t(billingRequest?.plan === "plus" ? "price.plus.name" : "price.pro.name");
      showBillingError(t("billing.alreadySubscribed").replace("{plan}", plan), { retry: false, account: true });
    } else if (status === 429) {
      showBillingError(t("billing.tooManyAttempts"));
    } else if (status === 503 && code === "payments_disabled") {
      showBillingError(t("price.paused"), { retry: false });
    } else return false;
    return true;
  }

  function resetBillingStripe() {
    billingAttempt += 1;
    try { billingStripeCheckout?.destroy?.(); } catch {}
    billingStripeCheckout = null;
  }

  function closeBillingCheckout() {
    const modal = document.getElementById("vozenBillingModal");
    if (!modal || modal.hidden) return;
    resetBillingStripe();
    modal.remove();
    document.body.classList.remove("is-modal-open");
    unlockBillingScroll();
    const trigger = billingRequest?.button;
    if (trigger instanceof HTMLButtonElement) {
      trigger.disabled = false;
      trigger.textContent = trigger.dataset.previousText || trigger.textContent;
      trigger.focus({ preventScroll: true });
    } else {
      billingCheckoutOpener?.focus?.({ preventScroll: true });
    }
    billingCheckoutOpener = null;
    billingRequest = null;
  }

  function openBillingCheckout(plan, interval, seats, button) {
    if (!PAYMENTS_ENABLED) return null;
    closeBillingCheckout();
    billingCheckoutOpener = document.activeElement;
    billingRequest = { plan, interval, seats, button };
    lockBillingScroll();
    document.documentElement.insertAdjacentHTML("beforeend", billingCheckoutModal(plan, interval, seats));
    const modal = document.getElementById("vozenBillingModal");
    if (!modal) { unlockBillingScroll(); return null; }
    modal.hidden = false;
    document.body.classList.add("is-modal-open");
    document.getElementById("vozenBillingClose")?.addEventListener("click", closeBillingCheckout);
    // Tab leaving the payment frame lands here: its key presses never reach this page.
    document.getElementById("vozenBillingFocusEnd")?.addEventListener("focus", () => document.getElementById("vozenBillingClose")?.focus());
    // A stray click must not throw away a payment in progress; the close button and Esc still do.
    document.getElementById("vozenBillingBackdrop")?.addEventListener("click", () => {
      if (modal.dataset.phase !== "payment") closeBillingCheckout();
    });
    document.getElementById("vozenBillingDoneClose")?.addEventListener("click", closeBillingCheckout);
    document.getElementById("vozenBillingLogin")?.addEventListener("click", beginBillingAuth);
    document.getElementById("vozenBillingAccept")?.addEventListener("change", () => setBillingConsentError(""));
    document.getElementById("vozenBillingConsent")?.addEventListener("submit", (event) => {
      event.preventDefault();
      billingRequest.startConsent = document.getElementById("vozenBillingAccept").checked;
      // The button is about to be hidden, and focus must stay in the window.
      if (billingRequest.startConsent) modal.querySelector(".billing-modal__dialog")?.focus();
      void continueBillingCheckout();
    });
    modal.querySelector(".billing-modal__dialog")?.focus();
    setBillingPhase(storedToken() ? "consent" : "auth");
    return modal;
  }

  function beginBillingAuth() { login({ billing: true }); }

  function ensureStripeJs() {
    if (!PAYMENTS_ENABLED) return Promise.reject(new Error("Payments are disabled"));
    if (typeof window.Stripe === "function") return Promise.resolve(window.Stripe);
    return new Promise((resolve, reject) => {
      const existing = document.querySelector('script[data-vozen-stripe]');
      if (existing) {
        existing.addEventListener("load", () => typeof window.Stripe === "function" ? resolve(window.Stripe) : reject(new Error("Stripe unavailable")), { once: true });
        existing.addEventListener("error", () => reject(new Error("Stripe unavailable")), { once: true });
        window.setTimeout(() => reject(new Error("Stripe unavailable")), 7000);
        return;
      }
      const script = document.createElement("script");
      script.src = "https://js.stripe.com/dahlia/stripe.js";
      script.async = true;
      script.dataset.vozenStripe = "true";
      script.onload = () => typeof window.Stripe === "function" ? resolve(window.Stripe) : reject(new Error("Stripe unavailable"));
      script.onerror = () => reject(new Error("Stripe unavailable"));
      document.head.append(script);
    });
  }

  function checkoutRequestBody() {
    const request = billingRequest;
    return {
      plan: request.seats === 5 ? "max" : request.plan, interval: request.interval, locale: lang,
      // The version names the wording of billing.startConsent. The API refuses the ones it does not know.
      start_consent: { accepted: request.startConsent === true, version: "2026-12-23" },
    };
  }

  async function continueHostedBillingCheckout() {
    if (!PAYMENTS_ENABLED) return;
    const token = storedToken();
    if (!token || !billingRequest) { setBillingPhase("auth"); return; }
    if (billingConsentMissing()) return;
    const hostedButton = document.getElementById("vozenBillingHostedFallback");
    if (hostedButton) hostedButton.disabled = true;
    const attempt = billingAttempt;
    try {
      const res = await fetch(PREMIUM_API_BASE + "/api/billing/checkout", {
        method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
        body: JSON.stringify(checkoutRequestBody()),
      });
      const payload = await res.json().catch(() => ({}));
      if (attempt !== billingAttempt) return;
      if (res.status === 401) { forgetRefusedToken(token); setBillingPhase("auth"); return; }
      if (showBillingRefusal(res.status, payload.error)) return;
      if (!res.ok || !payload.url) throw new Error("hosted checkout unavailable");
      window.location.assign(payload.url);
    } catch { if (attempt === billingAttempt) showBillingError(t("billing.hostedUnavailable")); }
  }

  async function mountPaymentElement(payload, attempt) {
    const Stripe = await ensureStripeJs();
    if (attempt !== billingAttempt) return;
    const stripe = Stripe(payload.publishableKey);
    if (!stripe?.createEmbeddedCheckoutPage) throw new Error("Stripe embedded checkout unavailable");
    const mounted = billingStripeQueue.then(async () => {
      if (attempt !== billingAttempt) return;
      const checkout = await stripe.createEmbeddedCheckoutPage({
        clientSecret: payload.clientSecret,
        onComplete: async () => {
          if (attempt !== billingAttempt) return;
          setBillingPhase("done");
          const done = document.getElementById("vozenBillingDoneText");
          if (done) done.textContent = t("billing.processing");
          await refreshBillingAfterPayment(payload.sessionId);
        },
      });
      if (attempt !== billingAttempt) { checkout.destroy?.(); return; }
      billingStripeCheckout = checkout;
      const checkoutRoot = document.getElementById("vozenEmbeddedCheckout");
      if (checkoutRoot) checkoutRoot.innerHTML = "";
      checkout.mount("#vozenEmbeddedCheckout");
    });
    billingStripeQueue = mounted.catch(() => {});
    await mounted;
  }

  async function paymentSessionStatus(sessionId) {
    if (!PAYMENTS_ENABLED) return null;
    const token = storedToken();
    if (!token || !sessionId) return null;
    const res = await fetch(PREMIUM_API_BASE + "/api/billing/checkout/status", {
      method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
      body: JSON.stringify({ session_id: sessionId }),
    }).catch(() => null);
    const payload = await res?.json().catch(() => null);
    if (res?.ok && payload) return payload;
    // No answer is not a refusal: the payment may well have gone through.
    const refused = res && !res.ok && res.status !== 429 && (res.status < 500 || payload?.error === "stripe_provider_rejected");
    return refused ? null : { status: "unknown" };
  }

  function showBillingOutcome(paid, plan) {
    const done = document.getElementById("vozenBillingDoneText");
    if (done) done.textContent = t(paid ? "billing.paymentReceived" : "billing.pending").replace("{plan}", billingPlanName(plan));
  }

  async function refreshBillingAfterPayment(sessionId) {
    for (const delay of [0, 900, 1800, 3200, 5000]) {
      if (delay) await new Promise((resolve) => window.setTimeout(resolve, delay));
      const result = await paymentSessionStatus(sessionId);
      if (result?.status === "complete" && result?.paymentStatus === "paid") {
        showBillingOutcome(true, billingRequest?.plan);
        void loadPanel();
        return;
      }
    }
    showBillingOutcome(false, billingRequest?.plan);
    void loadPanel();
  }

  // The payment is confirmed before the plan reaches the account, so the account is read again for
  // about 15 seconds until it shows up.
  async function waitForPaidPlan() {
    const token = storedToken();
    const activePlans = () => `${!!panelState.data?.plus?.active} ${!!panelState.data?.pass?.active}`;
    const before = activePlans();
    for (const delay of [0, 2000, 3000, 4000, 6000]) {
      if (delay) await new Promise((resolve) => window.setTimeout(resolve, delay));
      if (storedToken() !== token) return;
      await loadPanel();
      if (activePlans() !== before) return;
    }
  }

  async function continueBillingCheckout() {
    if (!PAYMENTS_ENABLED) return;
    const token = storedToken();
    if (!billingRequest || !token) { setBillingPhase("auth"); return; }
    if (billingConsentMissing()) return;
    resetBillingStripe();
    const attempt = billingAttempt;
    setBillingPhase("payment");
    const checkout = document.getElementById("vozenEmbeddedCheckout");
    if (checkout) checkout.innerHTML = `<div class="billing-modal__loading"><span class="billing-modal__spinner" aria-hidden="true"></span><p>${t("billing.loading")}</p></div>`;
    try {
      const res = await fetch(PREMIUM_API_BASE + "/api/billing/checkout/elements", {
        method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
        body: JSON.stringify(checkoutRequestBody()),
      });
      const payload = await res.json().catch(() => ({}));
      if (attempt !== billingAttempt) return;
      if (res.status === 401) {
        forgetRefusedToken(token);
        setBillingPhase("auth");
        const authStatus = document.getElementById("vozenBillingAuthStatus");
        if (authStatus) authStatus.textContent = t("claim.loginAgain");
        return;
      }
      if (showBillingRefusal(res.status, payload.error)) return;
      if (!res.ok || !payload.clientSecret || !payload.publishableKey || !payload.sessionId) throw new Error(payload.error || "checkout unavailable");
      await mountPaymentElement(payload, attempt);
    } catch {
      if (attempt === billingAttempt) showBillingError(t("billing.elementsUnavailable"), { hosted: true });
    }
  }

  async function resumeBillingReturn() {
    if (!PAYMENTS_ENABLED) return false;
    const url = new URL(window.location.href);
    const sessionId = url.searchParams.get("session_id");
    if (url.searchParams.get("checkout") !== "return" || !sessionId) return false;
    url.searchParams.delete("checkout");
    url.searchParams.delete("session_id");
    history.replaceState(null, "", url.pathname + url.search + (url.hash || (IS_PREMIUM ? "#plans" : "")));
    const result = await paymentSessionStatus(sessionId);
    if (!result) return false;
    openBillingCheckout(null, null, null, null);
    setBillingPhase("done");
    showBillingOutcome(result.status === "complete" && result.paymentStatus === "paid");
    void waitForPaidPlan();
    return true;
  }

  async function startCheckout(plan, interval, seats = 2) {
    if (!PAYMENTS_ENABLED) return;
    const button = document.activeElement instanceof HTMLButtonElement ? document.activeElement : null;
    if (button) { button.disabled = true; button.dataset.previousText = button.textContent || ""; }
    openBillingCheckout(plan, interval, seats, button);
  }

  const billingInterval = () => pricingGrid?.classList.contains("is-annual") ? "yearly" : "monthly";
  $$('[data-billing-plan]').forEach((button) => {
    if (!PAYMENTS_ENABLED) button.disabled = true;
    const preserveScrollBeforeFocus = (event) => {
      if (event.type === "keydown" && !["Enter", " "].includes(event.key)) return;
      billingPendingScrollY = window.scrollY;
    };
    button.addEventListener("pointerdown", preserveScrollBeforeFocus, { capture: true });
    button.addEventListener("keydown", preserveScrollBeforeFocus, { capture: true });
  });
  document.querySelector("[data-billing-plan='plus']")?.addEventListener("click", () => void startCheckout("plus", billingInterval(), 1));
  document.querySelector("[data-billing-plan='premium']")?.addEventListener("click", () => void startCheckout("premium", billingInterval(), proCard?.classList.contains("is-5") ? 5 : 2));

  /* ── Painel Premium (login com Discord + estado da conta) ─────────────
     OAuth2 implicit (scopes identify + guilds): 100% client-side, sem segredo. O token vem no
     fragment (#access_token), limpamos o fragment e guardamos a sessão na aba. A API valida
     o token na Discord e devolve só o estado DESTE utilizador. Escondido enquanto
     PREMIUM_API_BASE estiver vazio. */
  // Keep the site session separate from legacy TTS sessions. The live copy is
  // kept in sessionStorage and a bounded localStorage envelope survives a tab
  // or browser restart only until Discord's OAuth expiry time.
  const TOK_KEY = "vozen.ecosystem.dtoken";
  const LEGACY_TOK_KEY = "vozen.dtoken";
  const STATE_KEY = "vozen.oauthstate";
  const MUSIC_RETURN_STATE_KEY = "vozen.oauthmusicstate";
  const NAV_USER_KEY = "vozen.navuser";
  const ECOSYSTEM_OAUTH = window.VOZEN_ECOSYSTEM_OAUTH || {};
  const ECOSYSTEM_CLIENT_ID = typeof ECOSYSTEM_OAUTH.clientId === "string" ? ECOSYSTEM_OAUTH.clientId.trim() : "";
  const OAUTH_REDIRECT =
    typeof ECOSYSTEM_OAUTH.redirectUri === "string" && ECOSYSTEM_OAUTH.redirectUri
      ? ECOSYSTEM_OAUTH.redirectUri
      : new URL("/account/", location.href).href;
  const BILLING_OAUTH_REDIRECT = new URL("/", location.href).href;

  // The account, TTS dashboard and Helper panel use the Ecosystem session key above.
  // When the site switches OAuth applications, discard any token issued for the previous
  // TTS client so it cannot send the browser back through the old consent screen or keep
  // the account flow in a redirect loop.
  const OAUTH_CLIENT_KEY = "vozen.oauth.client";
  const AUTH_CHANNEL_NAME = "vozen.ecosystem.auth.v1";
  const AUTH_REV_KEY = "vozen.ecosystem.authrev";
  const AUTH_EXP_KEY = "vozen.ecosystem.authexp";
  const AUTH_STORE_KEY = "vozen.ecosystem.auth.v2";
  const AUTH_DEFAULT_TTL_MS = 7 * 24 * 60 * 60 * 1000;
  const AUTH_MAX_TTL_MS = 30 * 24 * 60 * 60 * 1000;
  let authChannel = null;
  function readSessionValue(key) {
    try {
      return sessionStorage.getItem(key);
    } catch {
      return null;
    }
  }
  function writeSessionValue(key, value) {
    try {
      if (value == null) sessionStorage.removeItem(key);
      else sessionStorage.setItem(key, value);
    } catch {}
  }
  function publishAuth(message) {
    try {
      authChannel?.postMessage(message);
    } catch {}
  }
  function validSharedToken(value) {
    return typeof value === "string" && /^[A-Za-z0-9._~-]{20,4096}$/.test(value);
  }
  function normalizedExpiry(value, fallback = Date.now() + AUTH_DEFAULT_TTL_MS) {
    const expiresAt = Number(value);
    const now = Date.now();
    return Number.isFinite(expiresAt) && expiresAt > now && expiresAt <= now + AUTH_MAX_TTL_MS
      ? Math.floor(expiresAt)
      : fallback;
  }
  function clearPersistentAuth() {
    try { localStorage.removeItem(AUTH_STORE_KEY); } catch {}
  }
  function readPersistentAuth() {
    try {
      const auth = JSON.parse(localStorage.getItem(AUTH_STORE_KEY) || "null");
      const valid =
        auth &&
        auth.version === 2 &&
        auth.clientId === ECOSYSTEM_CLIENT_ID &&
        validSharedToken(auth.token) &&
        Number.isSafeInteger(auth.revision) &&
        auth.revision > 0 &&
        Number.isFinite(auth.expiresAt) &&
        auth.expiresAt > Date.now() &&
        auth.expiresAt <= Date.now() + AUTH_MAX_TTL_MS;
      if (!valid) {
        // Without oauth-config.js this page cannot tell whose login it is, and every other page still needs it.
        if (ECOSYSTEM_CLIENT_ID || (auth && auth.expiresAt <= Date.now())) clearPersistentAuth();
        return null;
      }
      return auth;
    } catch {
      clearPersistentAuth();
      return null;
    }
  }
  function persistAuth(token, revision, expiresAt, nav = readSessionValue(NAV_USER_KEY)) {
    if (!ECOSYSTEM_CLIENT_ID || !validSharedToken(token) || !Number.isSafeInteger(revision) || revision <= 0) return;
    try {
      localStorage.setItem(AUTH_STORE_KEY, JSON.stringify({
        version: 2,
        clientId: ECOSYSTEM_CLIENT_ID,
        token,
        revision,
        expiresAt,
        nav: typeof nav === "string" ? nav : null,
      }));
    } catch {}
  }
  function restorePersistentAuth() {
    const auth = readPersistentAuth();
    if (!auth) return null;
    writeSessionValue(TOK_KEY, auth.token);
    writeSessionValue(AUTH_REV_KEY, String(auth.revision));
    writeSessionValue(AUTH_EXP_KEY, String(auth.expiresAt));
    writeSessionValue(OAUTH_CLIENT_KEY, ECOSYSTEM_CLIENT_ID);
    if (typeof auth.nav === "string") writeSessionValue(NAV_USER_KEY, auth.nav);
    return auth.token;
  }
  function currentAuthRevision() {
    const revision = Number(readSessionValue(AUTH_REV_KEY));
    return Number.isSafeInteger(revision) && revision > 0 ? revision : 0;
  }
  function nextAuthRevision() {
    return Math.max(Date.now(), currentAuthRevision() + 1);
  }
  function hasOAuthResponseHash() {
    if (!location.hash || location.hash.length < 2) return false;
    const params = new URLSearchParams(location.hash.slice(1));
    return params.has("access_token") || params.has("error") || params.has("state");
  }
  function initAuthChannel() {
    if (typeof BroadcastChannel !== "function") return;
    try {
      authChannel = new BroadcastChannel(AUTH_CHANNEL_NAME);
      authChannel.addEventListener("message", (event) => {
        const message = event.data;
        if (!message || typeof message.type !== "string") return;
        if (message.type === "request") {
          const token = storedToken();
          if (token) {
            publishAuth({
              type: "session",
              token,
              nav: readSessionValue(NAV_USER_KEY),
              revision: currentAuthRevision(),
              expiresAt: normalizedExpiry(readSessionValue(AUTH_EXP_KEY)),
            });
          }
          return;
        }
        if (
          message.type === "session" &&
          validSharedToken(message.token) &&
          Number.isSafeInteger(message.revision) &&
          message.revision > 0 &&
          message.revision >= currentAuthRevision() &&
          !hasOAuthResponseHash()
        ) {
          writeSessionValue(TOK_KEY, message.token);
          writeSessionValue(AUTH_REV_KEY, String(message.revision));
          const expiresAt = normalizedExpiry(message.expiresAt);
          writeSessionValue(AUTH_EXP_KEY, String(expiresAt));
          if (typeof message.nav === "string") writeSessionValue(NAV_USER_KEY, message.nav);
          persistAuth(message.token, message.revision, expiresAt, message.nav);
          window.dispatchEvent(new Event("vozen:authsync"));
          return;
        }
        if (
          message.type === "profile" &&
          Number.isSafeInteger(message.revision) &&
          message.revision > 0 &&
          message.revision >= currentAuthRevision()
        ) {
          writeSessionValue(NAV_USER_KEY, typeof message.nav === "string" ? message.nav : null);
          const token = storedToken();
          if (token) persistAuth(token, currentAuthRevision(), normalizedExpiry(readSessionValue(AUTH_EXP_KEY)), message.nav);
          window.dispatchEvent(new Event("vozen:authsync"));
          return;
        }
        if (
          message.type === "logout" &&
          Number.isSafeInteger(message.revision) &&
          message.revision > 0 &&
          message.revision >= currentAuthRevision()
        ) {
          clearMusicSession();
          writeSessionValue(TOK_KEY, null);
          writeSessionValue(NAV_USER_KEY, null);
          writeSessionValue(AUTH_EXP_KEY, null);
          writeSessionValue(AUTH_REV_KEY, String(message.revision));
          clearPersistentAuth();
          window.dispatchEvent(new Event("vozen:authsync"));
        }
      });
      if (!storedToken() && !hasOAuthResponseHash()) publishAuth({ type: "request" });
    } catch {
      authChannel = null;
    }
  }
  function resetStaleOAuthSession() {
    if (!ECOSYSTEM_CLIENT_ID) return;
    try {
      // Never allow the old shared TTS key to participate in the Ecosystem
      // flow.  It is safe to remove because the new key above is independent.
      sessionStorage.removeItem(LEGACY_TOK_KEY);
      const client = sessionStorage.getItem(OAUTH_CLIENT_KEY);
      if (client !== ECOSYSTEM_CLIENT_ID) {
        sessionStorage.removeItem(TOK_KEY);
        sessionStorage.removeItem(NAV_USER_KEY);
        sessionStorage.removeItem(STATE_KEY);
        sessionStorage.removeItem(AUTH_REV_KEY);
        sessionStorage.removeItem(AUTH_EXP_KEY);
        // The first visit of a tab has no client yet, and a product page may just have left its address.
        if (client) sessionStorage.removeItem("vozen.returnTo");
      }
      sessionStorage.setItem(OAUTH_CLIENT_KEY, ECOSYSTEM_CLIENT_ID);
    } catch {
      // Storage can be unavailable in private browsing; the normal OAuth flow still works.
    }
  }
  resetStaleOAuthSession();
  let panelState = { mode: "hidden" };
  let oauthReturnMessageKey = "";

  // Billing ships independently from the long-lived i18n bundle. Keep a small English fallback
  // here so a browser holding the previous four-hour i18n cache never renders raw billing keys.
  const BILLING_COPY_FALLBACKS = {
    "billing.eyebrow": "Plan & payment",
    "billing.secure": "Secure payment handled by Stripe",
    "billing.progress": "Checkout progress",
    "billing.stepPayment": "Plan & payment",
    "billing.stepDone": "Done",
    "billing.loading": "Preparing secure checkout…",
    "billing.alreadySubscribed": "You already have a {plan} subscription. To change the number of servers or the billing period, use Change plan in your account.",
    "billing.tooManyAttempts": "Too many attempts. Wait at least 10 minutes. If it still fails, try again tomorrow.",
    "billing.doneTitle": "Payment update",
    "billing.processing": "Confirming your payment…",
    "billing.email": "Email",
    "billing.or": "or pay with a card",
    "billing.promo": "Promotion code",
    "billing.promoPlaceholder": "Enter code",
    "billing.apply": "Apply",
    "billing.promoApplied": "Promotion code applied",
    "billing.yourPlan": "Your plan",
    "billing.paymentReceived": "Payment received. {plan} is being activated.",
    "billing.pending": "Your payment is being processed. {plan} will appear on your account page shortly.",
    "billing.renewal": "Renews automatically. Cancel any time in your account.",
    "billing.elementsUnavailable": "Secure on-site checkout is unavailable right now. You can continue on Stripe instead.",
    "billing.hostedFallback": "Open secure Stripe checkout",
    "billing.hostedUnavailable": "Stripe checkout is temporarily unavailable. Please try again shortly.",
  };
  const t = (k) =>
    (DICT[lang] && DICT[lang][k]) ||
    (DICT.en && DICT.en[k]) ||
    BILLING_COPY_FALLBACKS[k] ||
    k;
  const esc = (s) =>
    String(s).replace(
      /[&<>"']/g,
      (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
    );
  const fmtDate = (ts) => {
    try {
      return new Date(ts).toLocaleDateString(lang, { year: "numeric", month: "short", day: "numeric" });
    } catch {
      return new Date(ts).toISOString().slice(0, 10);
    }
  };
  const DISCORD_MARK =
    '<svg viewBox="0 0 24 18" width="20" height="15" aria-hidden="true" fill="currentColor"><path d="M20.3 1.6A19.8 19.8 0 0 0 15.4.1a14 14 0 0 0-.6 1.3 18.3 18.3 0 0 0-5.5 0A13 13 0 0 0 8.6.1 19.7 19.7 0 0 0 3.7 1.6C.6 6.3-.3 10.8.2 15.3a19.9 19.9 0 0 0 6 3 14.7 14.7 0 0 0 1.3-2.1 12.9 12.9 0 0 1-2-1c.2-.1.3-.3.5-.4a14.2 14.2 0 0 0 12 0l.5.4a12.8 12.8 0 0 1-2 1 14.5 14.5 0 0 0 1.3 2.1 19.8 19.8 0 0 0 6-3c.6-5.2-.8-9.7-3.5-13.7ZM8 12.6c-1.2 0-2.1-1.1-2.1-2.4S6.8 7.8 8 7.8s2.2 1.1 2.1 2.4c0 1.3-.9 2.4-2.1 2.4Zm8 0c-1.2 0-2.1-1.1-2.1-2.4s.9-2.4 2.1-2.4 2.2 1.1 2.1 2.4c0 1.3-.9 2.4-2.1 2.4Z"/></svg>';

  function storedToken() {
    const token = readSessionValue(TOK_KEY);
    const expiresAt = Number(readSessionValue(AUTH_EXP_KEY));
    if (validSharedToken(token) && (!Number.isFinite(expiresAt) || expiresAt <= 0 || expiresAt > Date.now())) return token;
    if (token) {
      writeSessionValue("vozen.authReason", "account.sessionExpired");
      writeSessionValue(TOK_KEY, null);
      writeSessionValue(NAV_USER_KEY, null);
      writeSessionValue(AUTH_EXP_KEY, null);
    }
    // Another tab may have saved a newer login; one past its date is dropped while it is read.
    return restorePersistentAuth();
  }
  function setStoredToken(token, revision = nextAuthRevision(), expiresAt = Date.now() + AUTH_DEFAULT_TTL_MS) {
    expiresAt = normalizedExpiry(expiresAt);
    writeSessionValue(TOK_KEY, token);
    writeSessionValue(AUTH_REV_KEY, String(revision));
    writeSessionValue(AUTH_EXP_KEY, String(expiresAt));
    persistAuth(token, revision, expiresAt);
    publishAuth({ type: "session", token, revision, expiresAt });
    // Warm the Helper session as soon as Discord authentication succeeds. This
    // avoids racing the cookie exchange against navigation to the dashboard.
    void bootstrapHelperSession(token);
  }
  function clearAuthCache() {
    clearHelperSessionBridge();
    clearMusicSession();
    const revision = nextAuthRevision();
    writeSessionValue(TOK_KEY, null);
    writeSessionValue(LEGACY_TOK_KEY, null);
    writeSessionValue("vozen.dashboardAuth", null);
    writeSessionValue(NAV_USER_KEY, null);
    writeSessionValue(AUTH_EXP_KEY, null);
    writeSessionValue(AUTH_REV_KEY, String(revision));
    clearPersistentAuth();
    publishAuth({ type: "logout", revision });
  }

  // The API refused `token`. Another tab may have signed in later: only the refused login ends, for every tab.
  // Returns true when this tab now holds the newer one.
  function forgetRefusedToken(token) {
    if (storedToken() !== token) return !!storedToken();
    const saved = readPersistentAuth();
    if (saved && saved.token !== token) {
      writeSessionValue(NAV_USER_KEY, null);
      restorePersistentAuth();
      return storedToken() === saved.token;
    }
    // Without the client id nobody can tell whose login is saved, so only the copy of this tab goes away.
    if (ECOSYSTEM_CLIENT_ID) clearAuthCache();
    else for (const key of [TOK_KEY, NAV_USER_KEY, AUTH_EXP_KEY]) writeSessionValue(key, null);
    return false;
  }

  let musicBridgeController = null;
  function clearMusicSession() {
    musicBridgeController?.abort();
    if (!PREMIUM_API_BASE) return;
    void fetch(PREMIUM_API_BASE + "/music/auth/vozen/logout", {
      method: "POST", cache: "no-store", credentials: "include", keepalive: true,
      headers: { "Content-Type": "application/json" }, body: "{}",
    }).catch(() => {});
  }

  function wireMusicSessionHandoff() {
    let pending = false;
    document.addEventListener("click", (event) => {
      const target = event.target instanceof Element ? event.target.closest("a.account-task--music") : null;
      if (!target || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const token = storedToken();
      if (!token) return;
      event.preventDefault();
      if (pending) return;
      pending = true;
      target.setAttribute("aria-busy", "true");
      const controller = new AbortController();
      musicBridgeController = controller;
      const timer = window.setTimeout(() => controller.abort(), 5000);
      void fetch(PREMIUM_API_BASE + "/music/auth/vozen", {
        method: "POST", cache: "no-store", credentials: "include",
        headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }), signal: controller.signal,
      }).then((response) => {
        if (storedToken() !== token) return;
        if (response.ok) {
          // Music opens in English unless the address names another language.
          const url = new URL(target.href);
          if (lang !== DEFAULT_LANG) url.searchParams.set("lang", lang);
          window.location.assign(url.href);
        } else showHelperHandoffError(target);
      }).catch(() => {
        if (storedToken() === token) showHelperHandoffError(target);
      }).finally(() => {
        window.clearTimeout(timer);
        if (musicBridgeController === controller) musicBridgeController = null;
        pending = false;
        target.removeAttribute("aria-busy");
      });
    }, { capture: true });
    if (new URLSearchParams(window.location.search).get("music") === "1" && storedToken()) {
      document.querySelector("a.account-task--music")?.click();
    }
  }

  // The account page is the single sign-in surface for the Vozen ecosystem.
  // Establish the same-site Helper cookie before sending someone into the
  // dashboard so the panel does not ask for a second Discord login.
  let helperSessionBridge = null;
  function clearHelperSessionBridge() {
    const bridge = helperSessionBridge;
    helperSessionBridge = null;
    bridge?.controller?.abort();
  }

  async function bootstrapHelperSession(token = storedToken()) {
    if (!token || token !== storedToken() || !PREMIUM_API_BASE) return { ok: false, code: null };
    const revision = currentAuthRevision();
    if (helperSessionBridge?.token === token && helperSessionBridge.revision === revision) {
      return helperSessionBridge.promise;
    }
    clearHelperSessionBridge();

    const controller = typeof AbortController === "function" ? new AbortController() : null;
    const bridge = { token, revision, controller, promise: null };
    helperSessionBridge = bridge;
    const timer = controller ? window.setTimeout(() => controller.abort(), 5000) : 0;
    bridge.promise = fetch(PREMIUM_API_BASE + "/rust/api/session/vozen", {
      method: "POST",
      cache: "no-store",
      credentials: "include",
      // Keep the exchange alive during regular navigation. A sign-in change
      // aborts it so the new sign-in can establish its own session.
      keepalive: true,
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
      ...(controller ? { signal: controller.signal } : {}),
    })
      .then(async (response) => {
        if (!response.ok) {
          const payload = await response.json().catch(() => null);
          return { ok: false, code: payload?.code || null };
        }
        return {
          ok: helperSessionBridge === bridge &&
            storedToken() === token && currentAuthRevision() === revision,
          code: null,
        };
      })
      .catch(() => ({ ok: false, code: null }))
      .then((result) => {
        if (!result.ok && helperSessionBridge === bridge) helperSessionBridge = null;
        return result;
      })
      .finally(() => {
        if (timer) window.clearTimeout(timer);
      });

    return bridge.promise;
  }

  let helperSessionHandoffWired = false;
  let helperNavigationPending = false;
  function showHelperHandoffError(target, code) {
    let message = document.getElementById("helperSessionMessage");
    if (!message) {
      message = document.createElement("p");
      message.id = "helperSessionMessage";
      message.className = "account-task-message";
      message.setAttribute("role", "status");
      message.setAttribute("aria-live", "polite");
      (target.closest(".account-tasklist") || target.parentElement)?.append(message);
    }
    if (code === "guild_not_managed") {
      const install = document.createElement("a");
      install.href = PREMIUM_API_BASE + "/rust/api/install/start";
      install.textContent = t("dashboard.addServer");
      message.replaceChildren(t("helper.noServers"), " · ", install);
    } else {
      message.textContent = t("panel.error");
    }
    target.setAttribute("aria-describedby", message.id);
    message.scrollIntoView?.({ block: "nearest" });
  }
  function wireHelperSessionHandoff() {
    if (helperSessionHandoffWired) return;
    helperSessionHandoffWired = true;

    document.addEventListener(
      "click",
      (event) => {
        // Only panel links need the session; /helper/ is the public product page.
        const target =
          event.target instanceof Element
            ? event.target.closest('a[href*="/panel/helper"], a[href*="/helper/#/"]')
            : null;
        if (
          !target ||
          event.defaultPrevented ||
          event.button !== 0 ||
          event.metaKey ||
          event.ctrlKey ||
          event.shiftKey ||
          event.altKey
        ) {
          return;
        }

        const token = storedToken();
        if (!token) return;

        const revision = currentAuthRevision();
        const isCurrentSession = () => storedToken() === token && currentAuthRevision() === revision;
        const href = target.href;
        if (!href) return;

        // Complete the bounded same-site cookie exchange before leaving the
        // account page. Otherwise the navigation can cancel the request and
        // the Helper immediately redirects back to /account/.
        event.preventDefault();
        if (helperNavigationPending) return;
        helperNavigationPending = true;
        target.setAttribute("aria-busy", "true");
        void bootstrapHelperSession(token)
          .then((result) => {
            // A failed exchange must leave the account intact, not enter a
            // panel/account redirect loop. Do not navigate after logout either.
            if (!isCurrentSession()) return;
            if (result.ok) window.location.assign(href);
            else showHelperHandoffError(target, result.code);
          })
          .catch(() => {
            if (isCurrentSession()) showHelperHandoffError(target);
          })
          .finally(() => {
            helperNavigationPending = false;
            target.removeAttribute("aria-busy");
          });
      },
      { capture: true },
    );
  }

  function cachedNavData() {
    if (!storedToken()) return null;
    try {
      const data = JSON.parse(readSessionValue(NAV_USER_KEY) || "null");
      return data && data.user ? data : null;
    } catch {
      return null;
    }
  }

  function cacheNavData(data) {
    try {
      if (data && data.user) {
        const nav = JSON.stringify({ user: data.user });
        const changed = nav !== readSessionValue(NAV_USER_KEY);
        writeSessionValue(NAV_USER_KEY, nav);
        const token = storedToken();
        if (token) persistAuth(token, currentAuthRevision(), normalizedExpiry(readSessionValue(AUTH_EXP_KEY)), nav);
        // A tab that just received this profile must not broadcast it back.
        if (changed) publishAuth({ type: "profile", nav, revision: currentAuthRevision() });
      } else {
        writeSessionValue(NAV_USER_KEY, null);
      }
    } catch {}
  }

  function navDataForState(s = panelState) {
    return s.mode === "ok" ? s.data : cachedNavData();
  }

  function unlockAccountPage() {
    if (IS_ACCOUNT) document.body.classList.add("is-account-ready");
  }

  function randState() {
    const a = new Uint8Array(16);
    const c = window.crypto || window.msCrypto;
    // Fail-closed: sem CSPRNG não geramos um `state` fraco/previsível (seria um oráculo
    // de CSRF no OAuth). Abortamos o login — todos os browsers modernos têm crypto.
    if (!c || typeof c.getRandomValues !== "function") {
      throw new Error("secure-random-unavailable");
    }
    c.getRandomValues(a);
    return [...a].map((b) => b.toString(16).padStart(2, "0")).join("");
  }

  function login(options = {}) {
    if (!ECOSYSTEM_CLIENT_ID || ECOSYSTEM_CLIENT_ID === "YOUR_CLIENT_ID") {
      const message = "Vozen Ecosystem login is not configured yet. Please try again after the site administrator completes the Discord setup.";
      if (IS_ACCOUNT) setPanel({ mode: "anon", message });
      else window.location.href = "/account/";
      return null;
    }
    let state;
    try {
      state = randState();
    } catch {
      alert("Your browser can't generate a secure login token. Please update it and try again.");
      return;
    }
    try {
      sessionStorage.setItem(STATE_KEY, state);
      const isMusicReturn = IS_ACCOUNT && options?.billing !== true &&
        new URLSearchParams(location.search).get("music") === "1";
      writeSessionValue(MUSIC_RETURN_STATE_KEY, isMusicReturn ? state : null);
      // A purchase or a Music sign-in goes back to its own page.
      if (isMusicReturn || options?.billing === true) writeSessionValue("vozen.returnTo", null);
      if (options && options.billing === true) {
        const request = billingRequest;
        if (request && ["plus", "premium"].includes(request.plan) && ["monthly", "yearly"].includes(request.interval)) {
          sessionStorage.setItem(
            BILLING_INTENT_KEY,
            JSON.stringify({ plan: request.plan, interval: request.interval, seats: request.seats || 2 }),
          );
        } else {
          sessionStorage.removeItem(BILLING_INTENT_KEY);
        }
      } else {
        sessionStorage.removeItem(BILLING_INTENT_KEY);
      }
    } catch {}
    const u = new URL("https://discord.com/oauth2/authorize");
    u.searchParams.set("client_id", ECOSYSTEM_CLIENT_ID);
    u.searchParams.set("redirect_uri", options && options.billing === true ? BILLING_OAUTH_REDIRECT : OAUTH_REDIRECT);
    u.searchParams.set("response_type", "token");
    u.searchParams.set("scope", "identify guilds");
    u.searchParams.set("state", state);
    location.href = u.toString();
    return null;
  }

  function logout() {
    if (PREMIUM_API_BASE) {
      void fetch(PREMIUM_API_BASE + "/rust/api/logout", {
        method: "POST",
        cache: "no-store",
        credentials: "include",
        keepalive: true,
        headers: { Accept: "application/json" },
      }).catch(() => {});
    }
    clearAuthCache();
    writeSessionValue(STATE_KEY, null);
    writeSessionValue(MUSIC_RETURN_STATE_KEY, null);
    publishAuth({ type: "logout" });
    if (IS_ACCOUNT) {
      window.location.href = "/";
      return;
    }
    setPanel({ mode: "anon" });
  }

  function logoutConfirmModal() {
    return (
      `<div class="ppmodal ppanel__logoutconfirm" id="ppLogoutConfirm" hidden>` +
      `<div class="ppmodal__backdrop" id="ppLogoutConfirmBackdrop"></div>` +
      `<div class="ppanel__logoutconfirmbox" role="dialog" aria-modal="true" aria-labelledby="ppLogoutConfirmTitle" aria-describedby="ppLogoutConfirmBody" tabindex="-1">` +
      `<span class="ppanel__logoutconfirmicon" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M10 5H6.5A2.5 2.5 0 0 0 4 7.5v9A2.5 2.5 0 0 0 6.5 19H10M14 8l4 4-4 4M8 12h10"/></svg></span>` +
      `<h2 id="ppLogoutConfirmTitle">${t("account.logoutConfirmTitle")}</h2>` +
      `<p id="ppLogoutConfirmBody">${t("account.logoutConfirmBody")}</p>` +
      `<div class="ppanel__logoutconfirmactions">` +
      `<button type="button" class="ppanel__logoutcancel" id="ppLogoutConfirmCancel">${t("account.logoutCancel")}</button>` +
      `<button type="button" class="ppanel__logoutaction" id="ppLogoutConfirmAction">${t("account.logoutConfirmAction")}</button>` +
      `</div></div></div>`
    );
  }

  // Lê o token do fragment no regresso do OAuth, valida o `state` (CSRF) e LIMPA o fragment.
  function readTokenFromHash() {
    if (!location.hash || location.hash.length < 2) return null;
    const p = new URLSearchParams(location.hash.slice(1));
    const tok = p.get("access_token");
    const expiresIn = Number(p.get("expires_in"));
    const isOAuthResponse = p.has("access_token") || p.has("error") || p.has("error_description") || p.has("state");
    if (!isOAuthResponse) return null;
    const st = p.get("state");
    let expected = null;
    try {
      expected = sessionStorage.getItem(STATE_KEY);
      sessionStorage.removeItem(STATE_KEY);
    } catch {}
    const returnToMusic = IS_ACCOUNT && expected && st === expected && readSessionValue(MUSIC_RETURN_STATE_KEY) === expected;
    writeSessionValue(MUSIC_RETURN_STATE_KEY, null);
    const search = new URLSearchParams(location.search);
    if (returnToMusic) search.set("music", "1");
    history.replaceState(null, "", location.pathname + (search.size ? "?" + search : ""));
    if (p.has("error")) {
      oauthReturnMessageKey = "account.oauthCancelled";
      return null;
    }
    if (!tok) {
      oauthReturnMessageKey = "account.oauthMissing";
      return null;
    }
    // CSRF: exige um `state` guardado que bata certo. Sem ele (ou diferente) => descarta o
    // token — nunca aceitamos um fragment que não conseguimos verificar como nosso.
    if (!expected || st !== expected) {
      oauthReturnMessageKey = "account.oauthUnverified";
      return null;
    }
    const expiresAt = normalizedExpiry(
      Number.isFinite(expiresIn) && expiresIn > 0 ? Date.now() + expiresIn * 1000 : null,
    );
    return { token: tok, state: st, expiresAt, returnToMusic };
  }

  function setPanel(s) {
    if (s.mode === "ok") cacheNavData(s.data);
    if (s.mode === "anon" || (s.mode === "hidden" && !storedToken())) cacheNavData(null);
    // Drawing the same account again would only take the focus and the open log out question away.
    const unchanged = s.mode === "ok" && panelState.mode === "ok" && JSON.stringify(s.data) === JSON.stringify(panelState.data);
    panelState = s;
    renderNavLogin(navDataForState(s));
    if (!unchanged) renderPanel();
  }

  window.addEventListener("vozen:authsync", () => {
    const token = storedToken();
    if (helperSessionBridge &&
        (helperSessionBridge.token !== token || helperSessionBridge.revision !== currentAuthRevision())) {
      clearHelperSessionBridge();
    }
    if (!token) {
      if (IS_ACCOUNT) setPanel({ mode: "anon", messageKey: "account.sessionEnded" });
      else renderNavLogin(null);
      return;
    }
    writeSessionValue("vozen.authReason", null);
    renderNavLogin(cachedNavData());
    if (IS_ACCOUNT) void loadPanel();
  });

  let panelLoadRevision = 0;
  // Kept outside loadPanel(): another tab can make the account load again before the first answer arrives.
  let musicReturn = false;
  // Loopback-only visual fixtures: /account/?preview=account&state=<name>. Never reads a token
  // or calls the API, so every account state can be reviewed without a Discord session.
  function accountPreviewState() {
    const user = { id: "483291760145882112", username: "Rexy", avatar: null };
    const renews = "2027-03-19T00:00:00.000Z";
    const ended = "2026-10-19T00:00:00.000Z";
    const lab = { id: "123456789012345678", name: "Vozen Lab" };
    const ok = (plus, pass) => ({ mode: "ok", data: { user, plus, pass } });
    const fixtures = {
      premium: ok({ active: true, expiresAt: renews }, { active: true, used: 1, seats: 2, expiresAt: renews, servers: [lab] }),
      full: ok({ active: true, expiresAt: renews }, {
        active: true, used: 3, seats: 3, expiresAt: renews,
        servers: [lab, { id: "223456789012345678", name: "Late Night Lounge" }, { id: "323456789012345678", name: "Gaming PT" }],
      }),
      unassigned: ok({ active: false }, { active: true, used: 0, seats: 2, expiresAt: renews, servers: [] }),
      plus: ok({ active: true, expiresAt: renews }, { active: false, servers: [] }),
      free: ok({ active: false }, { active: false, servers: [] }),
      renewing: ok({ active: true, expiresAt: ended }, { active: true, used: 1, seats: 2, expiresAt: ended, servers: [lab] }),
      expired: ok({ active: false, expiresAt: ended }, { active: false, used: 0, seats: 2, expiresAt: ended, servers: [], inactiveServers: [lab] }),
      anon: { mode: "anon" },
      loading: { mode: "loading" },
      error: { mode: "error" },
    };
    const state = new URLSearchParams(location.search).get("state");
    return fixtures[state] || fixtures.premium;
  }

  async function loadPanel() {
    const loadRevision = ++panelLoadRevision;
    if (IS_ACCOUNT_PREVIEW) {
      setPanel(accountPreviewState());
      return;
    }
    // Always consume and clean an OAuth response before checking the API flag. Otherwise a
    // valid callback can leave the token fragment in the URL and the page can appear to loop.
    const fromHash = readTokenFromHash();
    if (fromHash) musicReturn = fromHash.returnToMusic;
    if (!PREMIUM_API_BASE) {
      // Backend ainda não está no ar: na página da conta mostramos "em breve"
      // (nunca disparamos o OAuth, senão o redirect não registado dava erro no
      // Discord); nas outras páginas o painel fica escondido.
      setPanel(IS_ACCOUNT ? { mode: "soon" } : { mode: "hidden" });
      return;
    }
    if (fromHash) {
      setStoredToken(fromHash.token, nextAuthRevision(), fromHash.expiresAt);
      let billingReturn = false;
      try { billingReturn = !!sessionStorage.getItem(BILLING_INTENT_KEY); } catch {}
      if (PAYMENTS_ENABLED && !IS_PREMIUM && billingReturn) {
        location.replace(PREMIUM_PLANS_URL);
        return;
      }
      // Bounce de regresso: o /dashboard manda para aqui quem não tem sessão (/account é o único
      // redirect registado no portal) e deixa o seu caminho em `vozen.returnTo`. Só saltamos de
      // volta depois de um login novo: com uma sessão já válida, voltar sozinho podia entrar em
      // ciclo. Só caminhos internos (anti open-redirect).
      let rt = null;
      try {
        rt = sessionStorage.getItem("vozen.returnTo");
        sessionStorage.removeItem("vozen.returnTo");
      } catch {}
      // `^\/[^/]` (not just `^\/`): a leading "//" is protocol-relative, so "//evil"
      // would navigate OFF-SITE. Not reachable today (only our own pages write this key, with
      // their own path) and the charset already rejects dots, so no real host could
      // be named — but this is the check that stops it becoming an open redirect the day
      // returnTo ever comes from somewhere less trusted.
      if (!fromHash.returnToMusic && rt && /^\/[A-Za-z0-9_-][A-Za-z0-9/_-]*$/.test(rt)) {
        // The Helper panel shows the name that is stored here, and has no other way to ask for it.
        if (rt.startsWith("/panel/")) {
          try {
            // The limit also covers an answer that starts and never ends.
            const res = await fetch(PREMIUM_API_BASE + "/api/me/premium", {
              cache: "no-store",
              headers: { Authorization: "Bearer " + fromHash.token },
              signal: AbortSignal.timeout(3000),
            });
            const data = res.ok ? await res.json() : null;
            if (data && storedToken() === fromHash.token) cacheNavData(data);
          } catch {}
        }
        location.replace(rt);
        return;
      }
    }
    const tok = storedToken();
    // Left by storedToken(), global-nav-v1.js or the dashboard when a session ended. A new one makes it old news.
    const sessionEnded = !!readSessionValue("vozen.authReason");
    if (sessionEnded && (IS_ACCOUNT || tok)) writeSessionValue("vozen.authReason", null);
    if (!tok) {
      musicReturn = false;
      if (IS_ACCOUNT) {
        setPanel({ mode: "anon", messageKey: oauthReturnMessageKey || (sessionEnded ? "account.sessionExpired" : "") });
        return;
      }
      setPanel({ mode: "hidden" });
      return;
    }
    // Keep an already-rendered account visible while it is being refreshed. Replacing valid
    // data with a skeleton on every cross-tab auth sync causes a visible flash, and a single
    // transient network failure must not turn a healthy signed-in account into a fatal error.
    if (panelState.mode !== "ok") setPanel({ mode: "loading" });
    try {
      const res = await fetchWithTimeout(PREMIUM_API_BASE + "/api/me/premium", {
        cache: "no-store",
        headers: { Authorization: "Bearer " + tok },
      });
      // A newer refresh or token may have won while this request was in flight. Never let the
      // stale response overwrite that newer state.
      if (loadRevision !== panelLoadRevision || storedToken() !== tok) return;
      if (res.status === 401) {
        if (forgetRefusedToken(tok)) return loadPanel();
        // The dashboard sends people to /account/ later and finds no login by then.
        if (!IS_ACCOUNT) writeSessionValue("vozen.authReason", "account.sessionExpired");
        setPanel({ mode: "anon", messageKey: "account.sessionExpired" });
        return;
      }
      if (!res.ok) throw new Error("http " + res.status);
      const data = await res.json();
      if (loadRevision !== panelLoadRevision || storedToken() !== tok) return;
      setPanel({ mode: "ok", data });
      if (musicReturn) {
        musicReturn = false;
        document.querySelector("a.account-task--music")?.click();
        return;
      }
      if (await resumeBillingReturn()) return;
      const purchase = readBillingIntent();
      if (purchase) {
        if (!IS_PREMIUM) {
          location.replace(PREMIUM_PLANS_URL);
          return;
        }
        showBillingChoice(purchase);
        window.setTimeout(() => void startCheckout(purchase.plan, purchase.interval, purchase.seats), 0);
        return;
      }
    } catch {
      if (loadRevision !== panelLoadRevision || storedToken() !== tok) return;
      if (panelState.mode !== "ok") setPanel({ mode: "error" });
    }
  }

  function discordDecorationAsset(u) {
    const asset =
      u.avatarDecorationAsset ||
      u.avatar_decoration_asset ||
      u.avatarDecorationData?.asset ||
      u.avatar_decoration_data?.asset ||
      "";
    return /^[A-Za-z0-9_]{1,128}$/.test(asset) ? asset : "";
  }

  function avatarMarkup(u, cls, size) {
    const initial = esc((u.username || "?").slice(0, 1).toUpperCase());
    // Marketing catalogues intentionally omit account-page copy.
    const avatarLabel = t("account.discordAvatar");
    const alt = esc((avatarLabel === "account.discordAvatar" ? "Discord avatar of {name}" : avatarLabel)
      .replace("{name}", u.username || "Discord user"));
    let avatar;
    if (u.id && u.avatar) {
      // WebP supports animated avatars regardless of the original upload format.
      const cdnSize = Math.max(16, Math.min(4096, 2 ** Math.ceil(Math.log2(size))));
      avatar = `<img class="${cls}" data-avatar-initial="${initial}" src="https://cdn.discordapp.com/avatars/${esc(u.id)}/${esc(u.avatar)}.webp?size=${cdnSize}" alt="${alt}" width="${size}" height="${size}" referrerpolicy="no-referrer">`;
    } else {
      avatar = `<span class="${cls} ${cls}--none">${initial}</span>`;
    }
    const decoration = discordDecorationAsset(u);
    if (!decoration) return avatar;
    return `<span class="discord-avatar ${cls}-wrap">${avatar}<img class="discord-avatar__decoration" src="https://cdn.discordapp.com/avatar-decoration-presets/${decoration}.png?size=256" alt="" aria-hidden="true" width="256" height="256" referrerpolicy="no-referrer"></span>`;
  }

  // A CDN failure must not leave broken alt text or an empty account portrait.
  document.addEventListener("error", (event) => {
    const image = event.target;
    if (!(image instanceof HTMLImageElement)) return;
    if (image.classList.contains("discord-avatar__decoration")) {
      image.remove();
    } else if (image.hasAttribute("data-avatar-initial")) {
      const fallback = document.createElement("span");
      fallback.className = `${image.className} ${image.className}--none`;
      fallback.textContent = image.dataset.avatarInitial;
      fallback.setAttribute("role", "img");
      fallback.setAttribute("aria-label", image.alt);
      image.replaceWith(fallback);
    }
  }, true);

  const ACCOUNT_ICONS = {
    premium: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><rect x="4" y="4.5" width="16" height="6.5" rx="1.8"/><rect x="4" y="13" width="16" height="6.5" rx="1.8"/><path d="M8 7.75h.01M8 16.25h.01M12 7.75h4M12 16.25h4"/></svg>',
    plus: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="8.5" r="3.6"/><path d="M5 19.5c1.3-3.4 3.9-5.1 7-5.1s5.7 1.7 7 5.1"/></svg>',
    arrow: '<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 10h10M11 6l4 4-4 4"/></svg>',
    shield: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.5 19 6v5.3c0 4.5-2.7 7.7-7 9.2-4.3-1.5-7-4.7-7-9.2V6l7-2.5Z"/><path d="m9 12 2 2 4-4"/></svg>',
    alert: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M12 4.2 21 19.5H3L12 4.2Z" stroke-linejoin="round"/><path d="M12 10v4.2M12 17h.01"/></svg>',
  };

  // One membership row. Expired plans keep their end date, so "not active" never hides what
  // happened; inactive rows point to the plans page instead of an alarming state. An active plan
  // past its paid date is one whose renewal Stripe is still charging.
  function planRow(kind, label, active, expiresAt, extra, offerPlans = true) {
    const state = active ? "is-on" : expiresAt ? "is-expired" : "is-off";
    const mark = active ? t("account.active") : t("account.notActive");
    const dateKey = !active ? "panel.expiredOn"
      : new Date(expiresAt).getTime() <= Date.now() ? "panel.renewing" : "panel.activeUntil";
    const date = expiresAt
      ? `<p class="ppanel__plandate">${t(dateKey)} ${esc(fmtDate(expiresAt))}</p>`
      : "";
    const action = active || !offerPlans
      ? ""
      : `<a class="ppanel__get" href="/premium#plans">${t("account.seePlans")}${ACCOUNT_ICONS.arrow}</a>`;
    return (
      `<article class="ppanel__plan ppanel__plan--${kind} ${state}">` +
      `<span class="ppanel__planicon" aria-hidden="true">${ACCOUNT_ICONS[kind]}</span>` +
      `<div class="ppanel__planbody">` +
      `<div class="ppanel__planhead"><h3 class="ppanel__planname">${esc(label)}</h3>` +
      `<b class="ppanel__mark ${state}">${mark}</b></div>` +
      `${date}${extra || ""}${action}` +
      `</div></article>`
    );
  }

  function serverChips(servers, cls) {
    return servers
      .map((s) => `<li class="${cls}">${s.name ? esc(s.name) : "<code>" + esc(s.id) + "</code>"}</li>`)
      .join("");
  }

  // Discord commands stay left-to-right inside Arabic copy and read as something to type.
  const withCommands = (html) =>
    html.replace(/\/premium activate/g, '<code class="ppanel__cmd" dir="ltr">/premium activate</code>');

  const seatGuildParam = "premium-server";
  const seatIntentKey = "vozen.premiumServer";
  const isSeatGuildId = id => typeof id === "string" && /^[0-9]{17,20}$/.test(id);
  if (IS_ACCOUNT && !IS_ACCOUNT_PREVIEW) {
    const url = new URL(location.href);
    const requestedGuild = url.searchParams.get(seatGuildParam);
    if (isSeatGuildId(requestedGuild)) {
      writeSessionValue(seatIntentKey, requestedGuild);
      url.searchParams.delete(seatGuildParam);
      history.replaceState(history.state, "", url.pathname + url.search + url.hash);
    }
  }

  function seatButton(action, guild, disabled = false) {
    const add = action === "add";
    const name = guild?.name || guild?.id || "";
    const label = add ? t("account.addPremiumServer") : t("account.removePremiumServer").replace("{name}", name);
    return '<button type="button" class="ppanel__seat-action" data-seat-action="' + action + '"'
      + (guild ? ' data-seat-guild="' + esc(guild.id) + '"' : '')
      + ' aria-label="' + esc(label) + '" title="' + esc(add && disabled ? t("account.allSeatsUsed") : label) + '"'
      + (disabled ? " disabled" : "") + '><span aria-hidden="true">' + (add ? "+" : "−") + '</span></button>';
  }

  function mountSeatActions(panel) {
    if (!IS_ACCOUNT || panelState.mode !== "ok" || !panelState.data?.pass?.active) return;
    const pass = panelState.data.pass;
    const add = panel.querySelector('[data-seat-action="add"]');
    add?.addEventListener("click", () => void openSeatDialog(add));
    for (const button of panel.querySelectorAll('[data-seat-action="remove"]')) {
      const guild = [...(pass.servers || []), ...(pass.inactiveServers || [])]
        .find(server => server.id === button.dataset.seatGuild);
      if (guild) button.addEventListener("click", () => void openSeatDialog(button, guild));
    }
    const requested = readSessionValue(seatIntentKey);
    if (requested) {
      writeSessionValue(seatIntentKey, null);
      if (add && !add.disabled) void openSeatDialog(add, null, requested);
      else if (add) add.scrollIntoView({ block: "nearest" });
    }
  }

  async function openSeatDialog(trigger, guild, requestedGuild) {
    if (document.getElementById("premiumSeatDialog")) return;
    const token = storedToken();
    if (!token && !IS_ACCOUNT_PREVIEW) return;
    const removing = Boolean(guild);
    const dialog = document.createElement("dialog");
    dialog.id = "premiumSeatDialog";
    dialog.className = "ppanel__seat-dialog";
    dialog.setAttribute("aria-labelledby", "premiumSeatTitle");
    dialog.innerHTML = '<form>'
      + '<h2 id="premiumSeatTitle">' + esc(t(removing ? "account.removePremiumTitle" : "account.addPremiumServer")) + '</h2>'
      + (removing ? '<p>' + esc(t("account.removePremiumPrompt").replace("{name}", guild.name || guild.id)) + '</p>'
        : '<label for="premiumSeatGuild">' + esc(t("account.premiumServerLabel")) + '</label>'
        + '<select id="premiumSeatGuild" required disabled><option value="">' + esc(t("panel.loading")) + '</option></select>')
      + '<p data-seat-error role="status" hidden></p>'
      + '<div class="ppanel__seat-dialog-actions"><button type="button" class="secondary" data-seat-cancel>' + esc(t("account.seatCancel")) + '</button>'
      + '<button type="submit" class="primary"' + (removing ? '' : ' disabled') + '>'
      + esc(t(removing ? "account.removePremiumTitle" : "account.activatePremiumServer")) + '</button></div></form>';
    const form = dialog.querySelector("form");
    const select = form.querySelector("select");
    const confirmButton = form.querySelector('[type="submit"]');
    const cancel = form.querySelector("[data-seat-cancel]");
    const feedback = form.querySelector("[data-seat-error]");
    function message(key) {
      feedback.textContent = t(key);
      feedback.hidden = false;
    }
    function canContinue() {
      return (IS_ACCOUNT_PREVIEW || storedToken() === token) && dialog.open;
    }
    let busy = false;
    cancel.addEventListener("click", () => dialog.close());
    dialog.addEventListener("cancel", event => { if (busy) event.preventDefault(); });
    dialog.addEventListener("close", () => {
      dialog.remove();
      if (trigger.isConnected) trigger.focus();
    }, { once: true });
    form.addEventListener("submit", async event => {
      event.preventDefault();
      const id = removing ? guild.id : select.value;
      if (busy || !isSeatGuildId(id) || !canContinue()) return;
      busy = true;
      confirmButton.disabled = true;
      cancel.disabled = true;
      if (select) select.disabled = true;
      feedback.hidden = true;
      try {
        if (IS_ACCOUNT_PREVIEW) {
          const pass = panelState.data.pass;
          pass.servers = removing ? pass.servers.filter(server => server.id !== id)
            : [...pass.servers, { id, name: select.selectedOptions[0].textContent }];
          if (removing && pass.inactiveServers) {
            pass.inactiveServers = pass.inactiveServers.filter(server => server.id !== id);
          }
          pass.used = pass.servers.length;
        } else {
          const result = await fetchWithTimeout(PREMIUM_API_BASE + "/api/me/premium/servers/" + id, {
            method: removing ? "DELETE" : "PUT",
            headers: { Authorization: "Bearer " + token },
          });
          if (!canContinue()) { dialog.close(); return; }
          if (result.status === 401) {
            dialog.close();
            await loadPanel();
            return;
          }
          if (!result.ok) {
            const error = (await result.json().catch(() => null))?.error;
            message(error === "no_seats" ? "account.allSeatsUsed"
              : error === "guild_not_managed" ? "account.premiumGuildUnavailable" : "account.premiumSeatError");
            return;
          }
        }
        dialog.close();
        if (IS_ACCOUNT_PREVIEW) renderPanel();
        else await loadPanel();
        document.querySelector('[data-seat-action="add"]:not(:disabled), [data-seat-action="remove"]')?.focus();
      } catch {
        if (canContinue()) message("account.premiumSeatError");
      } finally {
        busy = false;
        confirmButton.disabled = false;
        cancel.disabled = false;
        if (select) select.disabled = false;
      }
    });
    document.body.append(dialog);
    dialog.showModal();
    if (!select) return;
    try {
      let guilds;
      if (IS_ACCOUNT_PREVIEW) {
        guilds = [{ id: "423456789012345678", name: "Vozen QA" }, { id: "523456789012345678", name: "Another server" }]
          .filter(server => !panelState.data.pass.servers.some(active => active.id === server.id));
      } else {
        const response = await fetchWithTimeout(PREMIUM_API_BASE + "/api/me/premium/servers", {
          cache: "no-store",
          headers: { Authorization: "Bearer " + token },
        });
        if (!canContinue()) { if (dialog.open) dialog.close(); return; }
        if (response.status === 401) {
          dialog.close();
          await loadPanel();
          return;
        }
        if (!response.ok) throw new Error("could not load Premium servers");
        guilds = (await response.json()).guilds;
      }
      if (!canContinue()) return;
      select.replaceChildren(new Option(t("account.selectPremiumServer"), ""));
      for (const server of (guilds || [])) {
        if (isSeatGuildId(server.id)) select.add(new Option(server.name || server.id, server.id));
      }
      if (select.options.length === 1) message("account.noEligiblePremiumServers");
      else if (requestedGuild) {
        select.value = requestedGuild;
        if (!select.value) {
          select.selectedIndex = 0;
          message("account.premiumGuildUnavailable");
        }
      }
      select.disabled = select.options.length === 1;
      confirmButton.disabled = !select.value;
      select.addEventListener("change", () => { confirmButton.disabled = !select.value; feedback.hidden = true; });
      if (!select.disabled) select.focus();
    } catch {
      if (canContinue()) {
        select.replaceChildren(new Option(t("account.premiumSeatError"), ""));
        message("account.premiumSeatError");
      }
    }
  }

  // Licence usage is content, not decoration: one segment per seat, filled when a server uses it.
  function premiumUsage(pass) {
    const seats = Math.max(0, Math.floor(Number(pass.seats) || 0));
    const used = Math.min(seats, Math.max(0, Math.floor(Number(pass.used) || 0)));
    const servers = Array.isArray(pass.servers) ? pass.servers : [];
    const free = seats - used;
    let html = "";
    if (seats) {
      const cells = seats <= 12
        ? `<span class="ppanel__seats" aria-hidden="true">${Array.from({ length: seats }, (_, i) => `<i${i < used ? ' class="is-used"' : ""}></i>`).join("")}</span>`
        : "";
      html += `<div class="ppanel__usage">${cells}<span class="ppanel__usagelabel"><bdi dir="ltr">${esc(used)} / ${esc(seats)}</bdi> ${t("panel.seatsUsed")}</span></div>`;
    }
    if (IS_ACCOUNT) {
      const chips = servers.map(server =>
        '<li class="ppanel__chip"><span class="ppanel__seat-name">' + esc(server.name || server.id) + '</span>' + seatButton("remove", server, !isSeatGuildId(server.id)) + '</li>'
      ).join("");
      html += '<ul class="ppanel__chips" aria-label="' + esc(t("panel.servers")) + '">'
        + chips + '<li>' + seatButton("add", null, free <= 0) + '</li></ul>';
      if (free > 0) html += '<p class="ppanel__hint">' + esc(t("account.seatsFree").replace("{n}", free)) + '</p>';
      return html;
    }
    if (servers.length) {
      html += `<ul class="ppanel__chips" aria-label="${esc(t("panel.servers"))}">${serverChips(servers, "ppanel__chip")}</ul>`;
      if (free > 0) {
        html +=
          `<p class="ppanel__hint">${esc(t("account.seatsFree").replace("{n}", free))}` +
          `<span class="ppanel__sep" aria-hidden="true">·</span>${withCommands("/premium activate")}</p>`;
      }
    } else {
      html += `<p class="ppanel__hint">${withCommands(t("panel.noServers"))}</p>`;
    }
    return html;
  }

  function renderNavLogin(data) {
    const btn = document.getElementById("navLogin");
    if (!btn) return;
    const u = data && data.user ? data.user : null;
    if (!u) {
      // Keep the prerendered translation while the locale dictionary loads.
      if (!btn.classList.contains("nav__login--account")) return;
      btn.classList.remove("nav__login--account");
      btn.removeAttribute("aria-label");
      btn.innerHTML = `${DISCORD_MARK}<span data-i18n="nav.login">${esc(DICT[lang]?.["nav.login"] || DICT.en?.["nav.login"] || "Log in")}</span>`;
      return;
    }
    btn.classList.add("nav__login--account");
    const username = u.username || t("account.defaultUser");
    const accountLabel = t("account.discordAccount");
    btn.setAttribute("aria-label", (accountLabel === "account.discordAccount" ? "Open {name}'s Vozen account" : accountLabel).replace("{name}", username));
    btn.innerHTML = `${avatarMarkup(u, "nav__login-av", 24)}<span>${esc(username)}</span>`;
  }

  function renderOk(d) {
    const u = d.user || {};
    const av = avatarMarkup(u, "ppanel__av", 128);
    const plus = d.plus || {};
    const pass = d.pass;
    const plusActive = !!plus.active;
    const premiumActive = !!(pass && pass.active);
    let premiumExtra = premiumActive ? premiumUsage(pass) : "";
    if (pass && pass.inactiveServers && pass.inactiveServers.length) {
      const saved = premiumActive && IS_ACCOUNT
        ? pass.inactiveServers.map(server => '<li class="ppanel__chip ppanel__chip--saved"><span class="ppanel__seat-name">'
          + esc(server.name || server.id) + '</span>' + seatButton("remove", server, !isSeatGuildId(server.id)) + '</li>').join("")
        : serverChips(pass.inactiveServers, "ppanel__chip ppanel__chip--saved");
      premiumExtra +=
        `<div class="ppanel__saved"><p class="ppanel__hint">${t("account.savedLinks")}</p>` +
        `<ul class="ppanel__chips">${saved}</ul></div>`;
    }
    return (
      `<div class="ppanel__account">` +
      `<div class="ppanel__user">${av}</div>` +
      `<div class="ppanel__identity"><span class="ppanel__name">${esc(u.username || t("account.defaultUser"))}</span>` +
      `<button type="button" class="ppanel__id" data-id="${esc(u.id || "")}" aria-label="${esc(t("account.copyDiscordId"))}">${t("account.discordId")}: <span class="ppanel__idnum">${esc(u.id || "-")}</span>` +
      `<svg class="ppanel__copyic" viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M8 7a3 3 0 0 1 3-3h7a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3h-1v-2h1a1 1 0 0 0 1-1V7a1 1 0 0 0-1-1h-7a1 1 0 0 0-1 1v1H8V7Z"/><path d="M3 10a3 3 0 0 1 3-3h7a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3v-7Zm3-1a1 1 0 0 0-1 1v7a1 1 0 0 0 1 1h7a1 1 0 0 0 1-1v-7a1 1 0 0 0-1-1H6Z"/></svg>` +
      `<svg class="ppanel__okic" viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M9.2 16.6 4.9 12.3l1.4-1.4 2.9 2.9 8.5-8.5 1.4 1.4-9.9 9.9Z"/></svg>` +
      `<span class="ppanel__tip" aria-hidden="true">${t("account.copyHint")}</span></button>` +
      `<button type="button" class="ppanel__logout" id="ppLogout"><svg class="ppanel__logout-icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><path d="M10 5H6.5A2.5 2.5 0 0 0 4 7.5v9A2.5 2.5 0 0 0 6.5 19H10M14 8l4 4-4 4M8 12h10"/></svg><span>${t("panel.logout")}</span></button></div></div>` +
      `<section class="ppanel__membership" aria-labelledby="ppPlansTitle">` +
      `<h2 class="ppanel__sectiontitle" id="ppPlansTitle">${t("account.activeTitle")}</h2>` +
      `<div class="ppanel__planlist">` +
      planRow("premium", "Vozen Premium", premiumActive, pass && pass.expiresAt, premiumExtra) +
      // One way to the plans page is enough: Plus only offers it when Premium did not.
      planRow("plus", "Vozen Plus", plusActive, plus.expiresAt, "", premiumActive) +
      `</div></section>`
    );
  }

  let logoutConfirmOpener = null;

  function mountLogoutConfirm(el) {
    closeLogoutConfirm(); // An open one leaves with the old panel and must give the page its scroll back.
    document.getElementById("ppLogoutConfirm")?.remove();
    if (!el.querySelector("#ppLogout")) return;
    document.body.insertAdjacentHTML("beforeend", logoutConfirmModal());
    document
      .getElementById("ppLogoutConfirmCancel")
      ?.addEventListener("click", closeLogoutConfirm);
    document
      .getElementById("ppLogoutConfirmBackdrop")
      ?.addEventListener("click", closeLogoutConfirm);
    document.getElementById("ppLogoutConfirmAction")?.addEventListener("click", logout);
  }

  function openLogoutConfirm() {
    const modal = document.getElementById("ppLogoutConfirm");
    if (!modal) return;
    logoutConfirmOpener = document.activeElement;
    modal.hidden = false;
    document.body.classList.add("is-modal-open");
    document.getElementById("ppLogoutConfirmCancel")?.focus();
  }

  function closeLogoutConfirm() {
    const modal = document.getElementById("ppLogoutConfirm");
    if (!modal || modal.hidden) return;
    modal.hidden = true;
    document.body.classList.remove("is-modal-open");
    if (logoutConfirmOpener && typeof logoutConfirmOpener.focus === "function") {
      logoutConfirmOpener.focus();
    }
    logoutConfirmOpener = null;
  }

  // Esc fecha. Registado UMA vez no documento (nao por render) — o painel volta a desenhar-se a
  // cada loadPanel e um listener por render acumulava-se em silencio.
  document.addEventListener("keydown", (ev) => {
    const billingModal = document.getElementById("vozenBillingModal");
    if (billingModal && !billingModal.hidden && ev.key === "Tab") {
      const focusable = [...billingModal.querySelectorAll("button, a[href], input, select, textarea, iframe, [tabindex]:not([tabindex='-1']):not(#vozenBillingFocusEnd)")]
        .filter((element) => !element.disabled && element.getClientRects().length > 0);
      if (focusable.length) {
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (ev.shiftKey && document.activeElement === first) {
          ev.preventDefault();
          last.focus();
        } else if (!ev.shiftKey && document.activeElement === last) {
          ev.preventDefault();
          first.focus();
        }
      }
      return;
    }
    if (ev.key !== "Escape") return;
    const logoutModal = document.getElementById("ppLogoutConfirm");
    if (logoutModal && !logoutModal.hidden) {
      closeLogoutConfirm();
      return;
    }
    if (document.getElementById("vozenBillingModal")) closeBillingCheckout();
  });

  function renderPanel() {
    const el = document.getElementById("premiumPanel");
    if (!el) return;
    if (panelState.mode === "hidden") {
      el.hidden = true;
      el.innerHTML = "";
      renderNavLogin(navDataForState());
      return;
    }
    el.hidden = false;
    if (IS_ACCOUNT) {
      unlockAccountPage();
      // The static rail (bots, billing) is only meaningful once a Discord session exists.
      document.body.dataset.accountState = panelState.mode;
    }
    let body = "";
    if (panelState.mode === "soon") {
      // Estado dormente da página da conta: backend ainda não configurado.
      body = `<p class="ppanel__meta">${t("panel.soon")}</p>`;
    } else if (panelState.mode === "anon") {
      const authMessageKey = panelState.messageKey || oauthReturnMessageKey;
      const authMessage = panelState.message || (authMessageKey ? t(authMessageKey) : "");
      const authHint = authMessage ? `<p class="ppanel__meta ppanel__authhint" role="alert">${esc(authMessage)}</p>` : "";
      body =
        // Signed out, the page is just this card: the static hero is hidden, so the card owns the h1.
        `<div class="ppanel__anon">` +
        `<img class="ppanel__anonmark" src="/favicon.svg" width="72" height="72" alt="" aria-hidden="true">` +
        `<h1 class="ppanel__anontitle">${t("account.yourAccount")}</h1>${authHint}` +
        `<button type="button" class="btn--discord" id="ppLogin">${DISCORD_MARK}<span>${t("panel.login")}</span></button>` +
        `<p class="ppanel__trust">${ACCOUNT_ICONS.shield}<span>${t("account.signInTrustBody")}</span></p>` +
        `</div>`;
    } else if (panelState.mode === "loading") {
      body =
        `<div class="ppanel__loading" role="status" aria-label="${esc(t("panel.loading"))}">` +
        `<div class="ppanel__skelrow"><span class="ppanel__skel ppanel__skel--av"></span><span class="ppanel__skelstack"><span class="ppanel__skel ppanel__skel--lg"></span><span class="ppanel__skel ppanel__skel--sm"></span></span></div>` +
        `<span class="ppanel__skel ppanel__skel--plan"></span><span class="ppanel__skel ppanel__skel--plan"></span></div>`;
    } else if (panelState.mode === "error") {
      body =
        `<div class="ppanel__error" role="alert"><span class="ppanel__error-ic" aria-hidden="true">${ACCOUNT_ICONS.alert}</span>` +
        `<p class="ppanel__meta">${t("panel.error")}</p><button type="button" class="ppanel__retry" id="ppRetry">${t("panel.retry")}</button></div>`;
    } else if (panelState.mode === "ok") {
      body = renderOk(panelState.data || {});
    }
    el.innerHTML = body;
    renderNavLogin(navDataForState());
    const byId = (id) => el.querySelector("#" + id);
    byId("ppLogin")?.addEventListener("click", login);
    byId("ppLogout")?.addEventListener("click", openLogoutConfirm);
    byId("ppRetry")?.addEventListener("click", loadPanel);
    mountLogoutConfirm(el);
    mountSeatActions(el);
    el.querySelector(".ppanel__id")?.addEventListener("click", async (ev) => {
      const btn = ev.currentTarget;
      const id = btn.dataset.id || "";
      if (!id || !navigator.clipboard) return;
      const tip = btn.querySelector(".ppanel__tip");
      try {
        await navigator.clipboard.writeText(id);
        btn.classList.add("is-copied");
        if (tip) tip.textContent = t("account.copied");
        window.setTimeout(() => {
          btn.classList.remove("is-copied");
          if (tip) tip.textContent = t("account.copyHint");
        }, 1500);
      } catch {}
    });
  }

  const planDialog = document.getElementById("planChangeDialog");
  if (!PAYMENTS_ENABLED) {
    const trigger = document.getElementById("accountPlanChange");
    if (trigger) {
      // Say why the action is unavailable in the row itself; a tooltip alone is invisible on touch.
      const pausedCopy = () => {
        trigger.title = t("price.paused");
        trigger.querySelector("b").textContent = t("account.changePlan");
        trigger.querySelector("small").textContent = t("price.paused");
      };
      trigger.disabled = true;
      pausedCopy();
      window.addEventListener("vozen:languagechange", pausedCopy);
    }
  }
  if (planDialog && PAYMENTS_ENABLED) {
    const node = (id) => document.getElementById("planChange" + id);
    const copy = (key) => t("account.plan." + key);
    const planLabel = (plan) => plan === "plus"
      ? t("price.plus.name")
      : `${t("price.pro.name")}, ${t(plan === "max" ? "price.pro.seats5" : "price.pro.seats2")}`;
    let quote = null;
    let busy = false;
    let subscriptions = [];
    let pendingToken = null;
    const status = (message) => { node("Status").textContent = message; };
    const selected = () => subscriptions.find((item) => item.id === node("Subscription").value);
    const resetQuote = () => {
      quote = null;
      node("Preview").hidden = false;
      node("Confirm").hidden = true;
      node("Confirm").disabled = true;
      node("CancelScheduled").hidden = !pendingToken;
    };
    const setBusy = (value) => {
      busy = value;
      ["Subscription", "Plan", "Interval", "Preview", "Close"].forEach((id) => {
        node(id).disabled = value || (["Subscription", "Plan", "Interval"].includes(id) && !subscriptions.length);
      });
      const current = selected();
      node("Preview").disabled = value || !current
        || (node("Plan").value === current.plan && node("Interval").value === current.interval);
      ["Plan", "Interval", "Preview"].forEach((id) => { node(id).disabled ||= !!pendingToken || !current?.changeable; });
      node("CancelScheduled").disabled = value || !pendingToken;
      node("Confirm").disabled = value || !quote;
    };
    async function planApi(route, body = {}) {
      const token = storedToken();
      if (!token) throw Object.assign(new Error("login required"), { status: 401 });
      const response = await fetch(PREMIUM_API_BASE + "/api/billing/" + route, {
        method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
        body: JSON.stringify(body), signal: AbortSignal.timeout(45000),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw Object.assign(new Error("plan change unavailable"), { status: response.status, code: payload.error });
      return payload;
    }
    const failureText = (error) => {
      if (error.status === 401) return t("claim.loginAgain");
      if (error.status === 429) return copy("wait");
      if (error.code === "subscription_not_changeable") return copy("choose");
      if (["preview_expired_or_invalid", "preview_stale"].includes(error.code)) return copy("expired");
      return copy("unavailable");
    };
    // The API gives these answers before it asks Stripe to change anything. After any other failure, its own
    // 408 included, the result is unknown.
    const nothingChanged = (error) => [401, 429].includes(error.status)
      || ["preview_expired_or_invalid", "preview_stale", "payments_disabled", "authorization_unavailable", "subscription_unavailable"].includes(error.code);
    function selectCurrentSubscription() {
      pendingToken = null;
      resetQuote();
      const current = selected();
      if (current) { node("Plan").value = current.plan; node("Interval").value = current.interval; }
      pendingToken = current?.cancelToken || null;
      node("CancelScheduled").hidden = !pendingToken;
      node("Preview").hidden = !!pendingToken;
      if (current && !pendingToken && !current.changeable) {
        status(copy(["cancelling", "discount"].includes(current.reason) ? current.reason : "other"));
      } else status(copy(pendingToken ? "pendingChange" : "choose"));
      setBusy(false);
    }
    const trigger = document.getElementById("accountPlanChange");
    trigger.querySelector("b").textContent = t("account.changePlan");
    trigger.querySelector("small").textContent = copy("subtitle");
    window.addEventListener("vozen:languagechange", () => {
      trigger.querySelector("b").textContent = t("account.changePlan");
      trigger.querySelector("small").textContent = copy("subtitle");
    });
    trigger.addEventListener("click", async () => {
      if (!storedToken()) return login();
      if (planDialog.open || busy) return;
      node("Title").textContent = t("account.changePlan");
      node("Policy").textContent = copy("policy");
      node("Close").textContent = copy("close");
      node("CancelScheduled").textContent = copy("remove");
      node("Preview").textContent = copy("preview");
      ["Subscription", "Plan", "Interval"].forEach((id) => {
        document.querySelector(`label[for="planChange${id}"]`).textContent = copy(id.toLowerCase());
      });
      [...node("Plan").options].forEach((option) => { option.textContent = planLabel(option.value); });
      [...node("Interval").options].forEach((option) => { option.textContent = copy(option.value); });
      subscriptions = [];
      pendingToken = null;
      node("Subscription").replaceChildren();
      resetQuote(); setBusy(true); status(copy("loading")); planDialog.showModal();
      try {
        const payload = await planApi("plans");
        // An answer that cannot be read is not an empty list.
        if (!payload.subscriptions) throw new Error("subscriptions unavailable");
        subscriptions = payload.subscriptions;
        subscriptions.forEach((item, index) => {
          const option = document.createElement("option");
          option.value = item.id;
          option.textContent = `${planLabel(item.plan)} / ${copy(item.interval)}${subscriptions.length > 1 ? ` (${index + 1})` : ""}`;
          node("Subscription").append(option);
        });
        if (subscriptions.length) {
          // Start on one that can be acted on; the others are listed to say why they cannot.
          node("Subscription").value = (subscriptions.find((item) => item.changeable || item.cancelToken) || subscriptions[0]).id;
          selectCurrentSubscription();
        } else status(copy("empty"));
      } catch (error) { status(failureText(error)); }
      finally { setBusy(false); }
    });
    node("Close").addEventListener("click", () => { if (!busy) planDialog.close(); });
    planDialog.addEventListener("cancel", (event) => { if (busy) event.preventDefault(); });
    planDialog.addEventListener("close", resetQuote);
    node("Subscription").addEventListener("change", selectCurrentSubscription);
    ["Plan", "Interval"].forEach((id) => node(id).addEventListener("change", () => { resetQuote(); setBusy(busy); status(copy("choose")); }));
    node("Form").addEventListener("submit", async (event) => {
      event.preventDefault();
      if (busy || !subscriptions.length || pendingToken) return;
      resetQuote(); setBusy(true);
      try {
        quote = await planApi("change/preview", { subscription_id: node("Subscription").value, plan: node("Plan").value, interval: node("Interval").value });
        const money = (cents) => new Intl.NumberFormat(lang, { style: "currency", currency: quote.currency }).format(cents / 100);
        status(`${planLabel(quote.plan)}: ${copy("next")} ${money(quote.recurringAmount)} / ${copy(quote.interval)}.\n${quote.deferred ? `${copy("effective")} ${fmtDate(quote.effectiveAt * 1000)}.\n${copy(quote.plan === "plus" ? "personal" : "seats")}` : `${copy("due")} ${money(quote.amountDue)}.`}`);
        node("Confirm").textContent = quote.deferred ? copy("schedule") : `${copy("pay")} ${money(quote.amountDue)}`;
        node("Confirm").hidden = false;
        node("Preview").hidden = true;
      } catch (error) { resetQuote(); status(failureText(error)); }
      finally { setBusy(false); }
    });
    node("Confirm").addEventListener("click", async () => {
      if (busy || !quote) return;
      const token = quote.token;
      resetQuote(); setBusy(true);
      try {
        const result = await planApi("change/confirm", { token });
        if (result.paymentUrl) {
          const destination = new URL(result.paymentUrl);
          if (destination.protocol !== "https:" || destination.hostname !== "invoice.stripe.com") throw new Error("unexpected payment URL");
          window.location.assign(destination.href);
        }
        status(result.status === "scheduled" ? `${copy("scheduled")} ${fmtDate(result.effectiveAt * 1000)}.` : copy("pending"));
        subscriptions = []; // Require a fresh read before another change.
        void loadPanel();
      } catch (error) {
        if (nothingChanged(error)) status(failureText(error));
        else { status(copy("error")); subscriptions = []; }
      }
      finally { setBusy(false); }
    });
    node("CancelScheduled").addEventListener("click", async () => {
      if (busy || !pendingToken) return;
      const token = pendingToken;
      let retry = false;
      setBusy(true);
      try {
        await planApi("change/cancel", { token });
        status(copy("removed"));
      } catch (error) {
        if ([400, 409].includes(error.status)) status(copy("reopen"));
        else {
          retry = nothingChanged(error);
          status(retry ? failureText(error) : copy("error"));
        }
      }
      finally {
        if (!retry) {
          pendingToken = null;
          subscriptions = [];
          resetQuote();
        }
        setBusy(false);
      }
    });
  }

  document.getElementById("accountBilling")?.addEventListener("click", async (event) => {
    const button = event.currentTarget;
    const token = storedToken();
    if (!token) return login();
    button.disabled = true;
    let problem = "account.billingUnavailable";
    try {
      const response = await fetch(PREMIUM_API_BASE + "/api/billing/portal", {
        method: "POST", headers: { Authorization: "Bearer " + token },
      });
      const payload = await response.json().catch(() => ({}));
      if (response.ok && payload.url) {
        window.location.href = payload.url;
        return;
      }
      if (response.status === 404 && payload.error === "no_subscription") problem = "account.noPaidSubscription";
      if (response.status === 401) problem = "claim.loginAgain";
    } catch {}
    button.disabled = false;
    const message = document.getElementById("accountBillingMessage");
    if (message) message.textContent = t(problem);
  });

  // Botão de login na navbar: leva à página dedicada da conta (account.html). Já na
  // página da conta, faz login OAuth quando o backend está no ar; senão faz scroll ao
  // painel (que mostra "em breve") — nunca dispara um redirect que ainda não existe.
  function scrollPremiumPanel() {
    document
      .getElementById("premiumPanel")
      ?.scrollIntoView({ behavior: reduce ? "auto" : "smooth" });
  }

  // Keep the URL clean of the #fragment that in-page navigation leaves behind.
  // A native <a href="#features"> click scrolls correctly through the browser
  // (respecting the page's scroll container and scroll-behavior) but leaves
  // "/#features" in the address bar; once the browser has applied the fragment
  // (hashchange) we strip it with replaceState, keeping the scroll position.
  // The OAuth return fragment (#access_token=…) is left for readTokenFromHash.
  window.addEventListener("hashchange", () => {
    const id = location.hash.slice(1);
    if (!id || id.indexOf("=") !== -1) return;
    if (document.getElementById(id)) {
      history.replaceState(null, "", location.pathname + location.search);
    }
  });

  const navLoginBtn = document.getElementById("navLogin");
  if (navLoginBtn) {
    navLoginBtn.addEventListener("click", (event) => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      if (!IS_ACCOUNT) {
        if (storedToken() || !PREMIUM_API_BASE) window.location.href = "/account/";
        else login();
        return;
      }
      if (panelState.mode === "ok") {
        scrollPremiumPanel();
        return;
      }
      if (PREMIUM_API_BASE) login();
      else scrollPremiumPanel();
    });
  }

  /* ── navbar ──────────────────────────────────────────── */
  const nav = $("#nav");
  const onScroll = () => nav.classList.toggle("is-stuck", window.scrollY > 12);
  onScroll();
  window.addEventListener("scroll", onScroll, { passive: true });

  const burger = $("#burger");
  const links = $(".nav__links");
  function closeMobileNav(restoreFocus) {
    links.classList.remove("is-open");
    burger.setAttribute("aria-expanded", "false");
    if (restoreFocus) burger.focus();
  }
  burger.addEventListener("click", () => {
    const open = links.classList.toggle("is-open");
    burger.setAttribute("aria-expanded", String(open));
  });
  $$(".nav__links a").forEach((a) =>
    a.addEventListener("click", () => closeMobileNav(false)),
  );
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && links.classList.contains("is-open")) closeMobileNav(true);
  });

  /* ── reveal on scroll ────────────────────────────────── */
  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) {
          e.target.classList.add("in-view");
          io.unobserve(e.target);
        }
      });
    },
    { threshold: 0.15 },
  );
  $$(".reveal:not([data-r])").forEach((el) => io.observe(el));

  /* ── animated counters ───────────────────────────────── */
  const counters = $$(".count");
  const cio = new IntersectionObserver(
    (entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        cio.unobserve(e.target);
        const el = e.target;
        const to = +el.dataset.to;
        const suffix = el.dataset.suffix || "";
        if (reduce) {
          el.textContent = to + suffix;
          return;
        }
        const dur = 1100;
        const start = performance.now();
        const tick = (now) => {
          const p = Math.min(1, (now - start) / dur);
          el.textContent = Math.round(to * (1 - Math.pow(1 - p, 3))) + suffix;
          if (p < 1) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
    },
    { threshold: 0.5 },
  );
  counters.forEach((c) => cio.observe(c));

  /* ── language marquee ────────────────────────────────── */
  // Vitrina de línguas (marquee): cada uma NA SUA PRÓPRIA LÍNGUA (autónimo). Uma
  // amostra das "65+ languages" anunciadas no site. É só showcase — não é a lista funcional do bot.
  const LANGS = [
    ["🇬🇧", "English"], ["🇵🇹", "Português"], ["🇪🇸", "Español"], ["🇫🇷", "Français"],
    ["🇩🇪", "Deutsch"], ["🇮🇹", "Italiano"], ["🇳🇱", "Nederlands"], ["🇵🇱", "Polski"],
    ["🇷🇺", "Русский"], ["🇺🇦", "Українська"], ["🇹🇷", "Türkçe"], ["🇸🇪", "Svenska"],
    ["🇯🇵", "日本語"], ["🇰🇷", "한국어"], ["🇨🇳", "中文"], ["🇸🇦", "العربية"],
    ["🇬🇷", "Ελληνικά"], ["🇨🇿", "Čeština"], ["🇩🇰", "Dansk"], ["🇫🇮", "Suomi"],
    ["🇷🇴", "Română"], ["🇭🇺", "Magyar"], ["🇻🇳", "Tiếng Việt"], ["🇮🇸", "Íslenska"],
    ["🇬🇪", "ქართული"], ["🇮🇷", "فارسی"], ["🇮🇳", "हिन्दी"], ["🇹🇭", "ไทย"],
    ["🇮🇩", "Bahasa Indonesia"], ["🇷🇸", "Српски"], ["🇸🇰", "Slovenčina"], ["🇸🇮", "Slovenščina"],
    ["🇱🇻", "Latviešu"], ["🇰🇿", "Қазақ тілі"], ["🇧🇬", "Български"],
  ];
  const track = $("#marqueeTrack");
  if (track) {
    const chip = ([f, n]) => `<span class="chip">${f} ${n}</span>`;
    // duplicate the set so the -50% loop is seamless
    track.innerHTML = LANGS.map(chip).join("") + LANGS.map(chip).join("");
  }

  /* ── wordle mock ─────────────────────────────────────── */
  // Solve to VOZEN: VOICE (V,O green) → TOKEN (O,E,N green) → VOZEN (all green).
  const WORD = [
    [["V", "g"], ["O", "g"], ["I", "x"], ["C", "x"], ["E", "y"]],
    [["T", "x"], ["O", "g"], ["K", "x"], ["E", "g"], ["N", "g"]],
    [["V", "g"], ["O", "g"], ["Z", "g"], ["E", "g"], ["N", "g"]],
  ];
  const wordle = $("#wordle");
  if (wordle) {
    wordle.innerHTML = WORD.map(
      (row) =>
        `<div class="wrow">${row
          .map(([ch, s]) => `<span class="wtile ${s}">${ch}</span>`)
          .join("")}</div>`,
    ).join("");
  }

  /* ── commands ────────────────────────────────────────── */
  const cmdList = $("#cmdList");
  let activeTab = "general";
  function renderCommands(animate = false) {
    if (!cmdList) return;
    let rows = window.VOZEN_COMMANDS[activeTab] || [];
    const compact = !!cmdList.closest("[data-command-preview]");
    if (compact) {
      if (activeTab === "general") {
        rows = ["/setup", "/join", "/tts", "/skip", "/leave", "/help"]
          .map((name) => rows.find(([command]) => command === name)).filter(Boolean);
      }
      rows = rows.slice(0, 6);
      $$("#cmdTabs button").forEach((button) =>
        button.setAttribute("aria-pressed", String(button.dataset.tab === activeTab)));
    }
    cmdList.innerHTML = rows
      .map(([cmd, desc]) => `<div class="cmd"><code>${cmd}</code><span>${desc[lang] || desc.en}</span></div>`)
      .join("");
    if (compact && animate && !reduce && typeof cmdList.animate === "function") {
      cmdList.animate([{ opacity: .7, transform: "translateY(3px)" }, { opacity: 1, transform: "none" }],
        { duration: 180, easing: "cubic-bezier(.16,1,.3,1)" });
    }
  }
  $$("#cmdTabs button").forEach((b) =>
    b.addEventListener("click", () => {
      activeTab = b.dataset.tab;
      $$("#cmdTabs button").forEach((x) => x.classList.toggle("is-active", x === b));
      renderCommands(true);
    }),
  );

  /* ── faq ─────────────────────────────────────────────── */
  const faqList = $("#faq-list");
  function renderFaq() {
    if (!faqList) return;
    faqList.innerHTML = window.VOZEN_FAQ.map(
      ([q, a], i) => `
      <div class="qa">
        <button class="qa__q" aria-expanded="false" aria-controls="qa-${i}">
          <span>${q[lang] || q.en}</span>
        </button>
        <div class="qa__a" id="qa-${i}" role="region"><p>${a[lang] || a.en}</p></div>
      </div>`,
    ).join("");
    $$(".qa__q", faqList).forEach((btn) =>
      btn.addEventListener("click", () => {
        const qa = btn.parentElement;
        const panel = qa.querySelector(".qa__a");
        const open = qa.classList.toggle("is-open");
        btn.setAttribute("aria-expanded", String(open));
        panel.style.maxHeight = open ? panel.scrollHeight + "px" : "0";
      }),
    );
  }

  /* ── animated Discord chat mock ──────────────────────── */
  const chat = $("#chat");
  const SCRIPT = [
    { name: "Kai", av: "K", cls: "u", text: "what's the plan tonight?", say: "EN" },
    { name: "Ana", av: "A", cls: "u", text: "boa noite pessoal 🌙", say: "PT" },
    { name: "Léa", av: "L", cls: "u", text: "on lance une partie ? 🎮", say: "FR" },
  ];

  function bubble(m, textHtml, speaking) {
    const el = document.createElement("div");
    el.className = "msg";
    el.innerHTML = `
      <div class="msg__av msg__av--${m.cls}">${m.av}</div>
      <div class="msg__b">
        <div class="msg__name">${m.name}</div>
        <div class="msg__text">${textHtml}</div>
        ${speaking ? `<div class="speaking"><span class="eq"><i></i><i></i><i></i><i></i><i></i></span> ${t("tts.speaking", "Vozen is speaking…")}</div>` : ""}
      </div>`;
    return el;
  }

  function vozenBubble() {
    const el = document.createElement("div");
    el.className = "msg";
    el.innerHTML = `
      <div class="msg__av msg__av--v"><span class="eq" style="height:16px"><i></i><i></i><i></i><i></i><i></i></span></div>
      <div class="msg__b">
        <div class="msg__name"><b>Vozen</b><span class="tag">APP</span></div>
        <div class="speaking"><span class="eq"><i></i><i></i><i></i><i></i><i></i></span> ${t("tts.reading", "reading it out loud…")}</div>
      </div>`;
    return el;
  }

  async function typeInto(node, text) {
    const t = node.querySelector(".msg__text");
    for (let i = 0; i <= text.length; i++) {
      t.innerHTML = text.slice(0, i) + '<span class="cursor"></span>';
      await sleep(38 + Math.random() * 40);
    }
    t.textContent = text;
  }

  async function runChat() {
    if (!chat) return;
    if (reduce) {
      // static: show one exchange, no loop
      chat.replaceChildren(bubble(SCRIPT[0], SCRIPT[0].text, false), vozenBubble());
      return;
    }
    let i = 0;
    for (;;) {
      const m = SCRIPT[i % SCRIPT.length];
      chat.innerHTML = "";
      const b = bubble(m, '<span class="cursor"></span>', false);
      chat.appendChild(b);
      await sleep(300);
      await typeInto(b, m.text);
      await sleep(450);
      chat.appendChild(vozenBubble());
      await sleep(2600);
      i++;
    }
  }

  /* ── hero waveform (signature: sound made visible) ───── */
  const wave = $("#wave");
  if (wave && !reduce) {
    const ctx = wave.getContext("2d");
    let W = 0, H = 0;
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = wave.clientWidth;
      H = wave.clientHeight;
      wave.width = Math.round(W * dpr);
      wave.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize, { passive: true });

    // three neon layers, each a speech-like burst tapered at the edges
    const layers = [
      { amp: 0.52, freq: 1.5, speed: 0.6, col: "rgba(102,114,255,0.85)", lw: 2.6 },
      { amp: 0.36, freq: 2.4, speed: -0.95, col: "rgba(46,230,200,0.8)", lw: 2.1 },
      { amp: 0.22, freq: 3.7, speed: 1.35, col: "rgba(154,164,255,0.55)", lw: 1.5 },
    ];
    let t = 0;
    const draw = () => {
      ctx.clearRect(0, 0, W, H);
      const mid = H / 2;
      for (const L of layers) {
        ctx.beginPath();
        ctx.lineWidth = L.lw;
        ctx.strokeStyle = L.col;
        ctx.shadowBlur = 10;
        ctx.shadowColor = L.col;
        for (let x = 0; x <= W; x += 5) {
          const p = x / W;
          const env = Math.sin(p * Math.PI); // taper to 0 at both ends
          const y =
            mid +
            (Math.sin(p * Math.PI * 2 * L.freq + t * L.speed) * (H * L.amp * 0.5) +
              Math.sin(p * Math.PI * L.freq + t * L.speed * 1.7) * (H * L.amp * 0.22)) *
              env;
          x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.shadowBlur = 0;
      t += 0.028;
      requestAnimationFrame(draw);
    };
    draw();
  }

  /* ── hear (audio demo) ─────────────────────────────────── */
  // Cada amostra: bandeira, nome da lingua e a frase EXATA que foi sintetizada
  // (tem de bater certo com o audio) + o mp3 gerado por tools/gen-samples.mjs.
  const SAMPLES = {
    // SÓ línguas audíveis nos 3 motores (Google + Piper + Kokoro) — cada uma tem clipe
    // em todos, por isso NENHUM chip fica desativado. de saiu (sem voz Kokoro) e ja saiu
    // (Kokoro partido + sem Piper). Ver plano 018. Ficheiros: <lang>.mp3 (Google),
    // <lang>-piper.mp3 (Piper), <lang>-kokoro.mp3 (Kokoro).
    en: { flag: "🇬🇧", lang: "English", phrase: "Hey! Welcome to the server. Type anything and I'll read it out loud.", engines: ["google", "piper", "kokoro"] },
    pt: { flag: "🇵🇹", lang: "Português", phrase: "Olá! Escreva qualquer coisa e eu leio em voz alta.", engines: ["google", "piper", "kokoro"] },
    es: { flag: "🇪🇸", lang: "Español", phrase: "¡Hola! Escribe lo que quieras y lo leeré en voz alta.", engines: ["google", "piper", "kokoro"] },
    fr: { flag: "🇫🇷", lang: "Français", phrase: "Salut ! Écris ce que tu veux, je le lis à voix haute.", engines: ["google", "piper", "kokoro"] },
    it: { flag: "🇮🇹", lang: "Italiano", phrase: "Ciao! Scrivi quello che vuoi e lo leggerò ad alta voce.", engines: ["google", "piper", "kokoro"] },
  };

  function initHear() {
    const stage = $("#hearStage");
    const audio = $("#hearAudio");
    const btn = $("#hearBtn");
    if (!stage || !audio || !btn) return;
    const flagEl = $("#hearFlag"),
      langEl = $("#hearLang"),
      phraseEl = $("#hearPhrase"),
      engTag = $("#hearEngTag");
    const ENGINE_NAME = { google: "Google", piper: "Piper", kokoro: "Kokoro" };
    let current = "en";
    let engine = "google";
    let request = 0;
    let loading = false;
    const status = document.createElement("p");
    status.id = "hearStatus";
    status.className = "hear__status";
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");
    stage.querySelector(".hear__meta").append(status);
    btn.setAttribute("aria-describedby", status.id);
    const feedback = (key) => {
      if (key) status.dataset.i18n = key;
      else delete status.dataset.i18n;
      const fallback = { "hear.loading": "Loading audio…", "hear.error": "Audio could not play. Try again using the play button." };
      status.textContent = key ? (DICT[lang]?.[key] || DICT.en?.[key] || fallback[key]) : "";
    };
    const off = () => {
      request++;
      loading = false;
      stage.classList.remove("is-playing");
      btn.setAttribute("aria-pressed", "false");
      btn.setAttribute("aria-busy", "false");
      feedback(null);
    };
    const fail = () => {
      off();
      feedback("hear.error");
    };
    const play = async () => {
      // A failed media element keeps its error until explicitly reloaded.
      if (audio.error) audio.load();
      const attempt = ++request;
      loading = true;
      btn.setAttribute("aria-busy", "true");
      feedback("hear.loading");
      try {
        await audio.play();
      } catch (error) {
        if (attempt !== request) return;
        if (error.name === "AbortError") off();
        else fail();
      }
    };

    const ENGINE_SUFFIX = { google: "", piper: "-piper", kokoro: "-kokoro" };
    const srcFor = (code, eng) => "assets/samples/" + code + (ENGINE_SUFFIX[eng] || "") + ".mp3";

    const select = (code, autoplay) => {
      const s = SAMPLES[code];
      if (!s) return;
      // Se a lingua nao tem o motor escolhido (ex.: japones sem Piper), toca no Google.
      const eng = s.engines.includes(engine) ? engine : "google";
      current = code;
      flagEl.innerHTML = flagMarkup(code === "en" ? "gb" : code);
      langEl.textContent = hearLangName(code, lang); // nome na língua do site (segue EN/PT)
      phraseEl.textContent = s.phrase;
      engTag.textContent = ENGINE_NAME[eng];
      $$(".hear__chip").forEach((c) => c.classList.toggle("is-active", c.dataset.sample === code));
      off();
      audio.src = srcFor(code, eng); // preload="none" => so descarrega ao dar play
      if (autoplay) void play();
    };

    // Marca como indisponiveis os chips das linguas sem o motor escolhido.
    const refreshChips = () =>
      $$(".hear__chip").forEach((c) => {
        const s = SAMPLES[c.dataset.sample];
        c.classList.toggle("is-disabled", !s || !s.engines.includes(engine));
      });

    // Troca de motor: reavalia os chips e recarrega a lingua atual nesse motor (ou cai
    // numa que o tenha — ex.: japones + Piper -> ingles). Mantem o estado tocar/pausa.
    $$(".hear__eng").forEach((b) =>
      b.addEventListener("click", () => {
        engine = b.dataset.engine;
        $$(".hear__eng").forEach((x) => x.classList.toggle("is-active", x === b));
        refreshChips();
        const playing = loading || !audio.paused;
        select(SAMPLES[current].engines.includes(engine) ? current : "en", playing);
      }),
    );

    // Toca/pausa. is-playing (icone + equalizador) segue os eventos do <audio>, por
    // isso trocar de lingua/motor a meio nunca deixa dois a tocar.
    btn.addEventListener("click", () => {
      if (loading || !audio.paused) {
        audio.pause();
        off();
      } else void play();
    });
    $$(".hear__chip").forEach((chip) =>
      chip.addEventListener("click", () => select(chip.dataset.sample, true)),
    );
    audio.addEventListener("playing", () => {
      loading = false;
      btn.setAttribute("aria-busy", "false");
      feedback(null);
      stage.classList.add("is-playing");
      btn.setAttribute("aria-pressed", "true");
    });
    audio.addEventListener("pause", () => { if (audio.paused && !audio.error) off(); });
    audio.addEventListener("ended", off);
    audio.addEventListener("error", fail);

    refreshChips();
    select("en", false); // estado inicial: EN + Google, sem tocar
  }

  /* ── boot ────────────────────────────────────────────── */
  Promise.resolve(window.vozenPublicI18nReady)
    .then(() => applyLang(lang))
    .catch(() => applyLang(DEFAULT_LANG));
  runChat();
  initHear();
  initAuthChannel();
  wireHelperSessionHandoff();
  wireMusicSessionHandoff();
  loadPanel();
})();
