(() => {
  const COPY = {
    zh: {
      headerTitle: "图片一键全屏",
      headerDescription: "可视化配置域名过滤、尺寸阈值与按钮样式。",
      localeSwitchLabel: "语言",
      filtersHeading: "过滤设置",
      labelExcludedDomains: "忽略的域名（每行一个）",
      placeholderExcludedDomains: "example.com\nfoo.bar",
      labelIgnoredSelectors: "忽略的选择器（每行一个）",
      placeholderIgnoredSelectors: ".avatar\n.emoji",
      sizeHeading: "尺寸阈值",
      labelMinWidth: "最小宽度 (px)",
      labelMinHeight: "最小高度 (px)",
      labelMinArea: "最小面积 (px²)",
      uiHeading: "按钮 UI",
      labelButtonOffset: "按钮偏移量 (px)",
      labelButtonSymbol: "按钮符号",
      buttonSave: "保存设置",
      buttonReset: "恢复默认",
      statusStorageUnavailable: "无法访问 storage，已使用默认值。",
      statusReadFallback: "读取失败，已回退默认值。",
      statusSaved: "已保存，刷新页面生效。",
      statusSaveError: "保存失败，请重试。",
      statusResetSuccess: "已恢复默认，刷新页面生效。",
      statusResetError: "重置失败，请重试。",
      statusSyncMissing: "storage 权限不可用，无法保存。"
    },
    en: {
      headerTitle: "Image to Fullscreen",
      headerDescription: "Configure domain filters, size thresholds, and UI tweaks.",
      localeSwitchLabel: "Language",
      filtersHeading: "Filter Rules",
      labelExcludedDomains: "Excluded domains (one per line)",
      placeholderExcludedDomains: "example.com\nfoo.bar",
      labelIgnoredSelectors: "Ignored selectors (one per line)",
      placeholderIgnoredSelectors: ".avatar\n.emoji",
      sizeHeading: "Size Thresholds",
      labelMinWidth: "Minimum width (px)",
      labelMinHeight: "Minimum height (px)",
      labelMinArea: "Minimum area (px²)",
      uiHeading: "Button UI",
      labelButtonOffset: "Button offset (px)",
      labelButtonSymbol: "Button symbol",
      buttonSave: "Save",
      buttonReset: "Reset to default",
      statusStorageUnavailable: "storage unavailable – default values loaded.",
      statusReadFallback: "Load failed, reverted to defaults.",
      statusSaved: "Saved! Refresh target pages to apply.",
      statusSaveError: "Save failed, please try again.",
      statusResetSuccess: "Defaults restored. Refresh target pages.",
      statusResetError: "Reset failed, please try again.",
      statusSyncMissing: "storage permission missing; cannot save."
    }
  };

  const LOCALE_STORAGE_KEY = "i2f-options-locale";

  const CONFIG_KEYS = [
    "excludedDomains",
    "ignoredSelectors",
    "minImageWidth",
    "minImageHeight",
    "minImageArea",
    "buttonOffset",
    "buttonLabel"
  ];

  const defaults = {
    excludedDomains: [],
    ignoredSelectors: [],
    minImageWidth: 0,
    minImageHeight: 0,
    minImageArea: 0,
    buttonOffset: 12,
    buttonLabel: "⤢",
    ...(window.IMAGE2FULLSCREEN_CONFIG || {})
  };

  const form = document.querySelector("#options-form");
  const statusEl = document.querySelector("#status");
  const resetButton = document.querySelector("#reset-button");
  const localeButtons = document.querySelectorAll(".locale-switch__btn");

  let statusTimeoutId = null;
  let currentLocale = detectLocale();

  function detectLocale() {
    const stored = safeLocalStorageGet(LOCALE_STORAGE_KEY);
    if (stored && COPY[stored]) {
      return stored;
    }
    const browserLang =
      chrome?.i18n?.getUILanguage?.() || navigator.language || "en";
    return browserLang.toLowerCase().startsWith("zh") ? "zh" : "en";
  }

  function safeLocalStorageSet(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch {
      // ignore quota/security errors
    }
  }

  function safeLocalStorageGet(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  function translate(key) {
    if (!key) {
      return "";
    }
    return (
      COPY[currentLocale]?.[key] ??
      COPY.en?.[key] ??
      COPY.zh?.[key] ??
      key
    );
  }

  function applyLocaleTexts() {
    document.documentElement.lang = currentLocale === "zh" ? "zh-CN" : "en";
    document
      .querySelectorAll("[data-i18n]")
      .forEach((el) => {
        el.textContent = translate(el.dataset.i18n);
      });
    document
      .querySelectorAll("[data-i18n-placeholder]")
      .forEach((el) => {
        el.placeholder = translate(el.dataset.i18nPlaceholder);
      });
    document
      .querySelectorAll("[data-i18n-aria-label]")
      .forEach((el) => {
        el.setAttribute("aria-label", translate(el.dataset.i18nAriaLabel));
      });
  }

  function setLocale(locale, { silent = false } = {}) {
    if (!COPY[locale]) {
      locale = "en";
    }
    currentLocale = locale;
    safeLocalStorageSet(LOCALE_STORAGE_KEY, locale);
    localeButtons.forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.locale === locale);
    });
    applyLocaleTexts();
    if (!silent) {
      showStatus(null, "");
    }
  }

  function linesFromArray(list = []) {
    return list.join("\n");
  }

  function toList(value = "") {
    return value
      .split(/\r?\n/)
      .map((item) => item.trim())
      .filter(Boolean);
  }

  function parseNumber(value) {
    const num = Number(value);
    if (Number.isFinite(num) && num >= 0) {
      return num;
    }
    return 0;
  }

  function applyToForm(config) {
    form.elements.excludedDomains.value = linesFromArray(config.excludedDomains);
    form.elements.ignoredSelectors.value = linesFromArray(config.ignoredSelectors);
    form.elements.minImageWidth.value = config.minImageWidth ?? 0;
    form.elements.minImageHeight.value = config.minImageHeight ?? 0;
    form.elements.minImageArea.value = config.minImageArea ?? 0;
    form.elements.buttonOffset.value = config.buttonOffset ?? 12;
    form.elements.buttonLabel.value = config.buttonLabel ?? defaults.buttonLabel;
  }

  function showStatus(messageKey, fallback = "", timeout = 2500) {
    if (statusTimeoutId) {
      clearTimeout(statusTimeoutId);
      statusTimeoutId = null;
    }
    const message =
      (messageKey ? translate(messageKey) : "") || fallback || "";
    statusEl.textContent = message;
    if (timeout > 0 && message) {
      statusTimeoutId = window.setTimeout(() => {
        statusEl.textContent = "";
        statusTimeoutId = null;
      }, timeout);
    }
  }

  function loadConfig() {
    if (!chrome?.storage?.sync) {
      applyToForm(defaults);
      showStatus("statusStorageUnavailable");
      return;
    }

    chrome.storage.sync.get(CONFIG_KEYS, (items) => {
      if (chrome.runtime.lastError) {
        applyToForm(defaults);
        showStatus("statusReadFallback");
        return;
      }

      const config = { ...defaults };
      CONFIG_KEYS.forEach((key) => {
        if (Array.isArray(defaults[key])) {
          if (Array.isArray(items[key])) {
            config[key] = items[key];
          }
        } else if (typeof defaults[key] === "number") {
          if (typeof items[key] === "number") {
            config[key] = items[key];
          }
        } else if (typeof defaults[key] === "string") {
          if (typeof items[key] === "string") {
            config[key] = items[key];
          }
        }
      });
      applyToForm(config);
    });
  }

  function handleSubmit(event) {
    event.preventDefault();
    if (!chrome?.storage?.sync) {
      showStatus("statusSyncMissing", "", 4000);
      return;
    }

    const payload = {
      excludedDomains: toList(form.elements.excludedDomains.value),
      ignoredSelectors: toList(form.elements.ignoredSelectors.value),
      minImageWidth: parseNumber(form.elements.minImageWidth.value),
      minImageHeight: parseNumber(form.elements.minImageHeight.value),
      minImageArea: parseNumber(form.elements.minImageArea.value),
      buttonOffset: parseNumber(form.elements.buttonOffset.value),
      buttonLabel: (form.elements.buttonLabel.value || defaults.buttonLabel).trim()
    };

    chrome.storage.sync.set(payload, () => {
      if (chrome.runtime.lastError) {
        showStatus("statusSaveError", "", 4000);
        return;
      }
      showStatus("statusSaved");
    });
  }

  function handleReset() {
    if (!chrome?.storage?.sync) {
      applyToForm(defaults);
      showStatus("statusSyncMissing", "", 4000);
      return;
    }
    chrome.storage.sync.remove(CONFIG_KEYS, () => {
      if (chrome.runtime.lastError) {
        showStatus("statusResetError", "", 4000);
        return;
      }
      applyToForm(defaults);
      showStatus("statusResetSuccess");
    });
  }

  form.addEventListener("submit", handleSubmit);
  resetButton.addEventListener("click", handleReset);
  localeButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      setLocale(btn.dataset.locale);
    });
  });

  setLocale(currentLocale, { silent: true });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", loadConfig, { once: true });
  } else {
    loadConfig();
  }
})();
