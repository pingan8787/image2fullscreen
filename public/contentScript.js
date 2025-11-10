(() => {
  const CONFIG_KEYS = [
    "excludedDomains",
    "minImageWidth",
    "minImageHeight",
    "minImageArea",
    "ignoredSelectors",
    "buttonOffset",
    "buttonLabel"
  ];

  const defaultConfig = {
    excludedDomains: [],
    minImageWidth: 0,
    minImageHeight: 0,
    minImageArea: 0,
    ignoredSelectors: [],
    buttonOffset: 12,
    buttonLabel: "⤢",
    ...(window.IMAGE2FULLSCREEN_CONFIG || {})
  };

  let config = { ...defaultConfig };

  const processedImages = new WeakSet();
  const controlsByImage = new Map();
  let overlayElements = null;
  let updateHandle = null;
  let activeImageSource = "";
  let activeImageAlt = "";

  function t(key, fallback = "") {
    try {
      if (chrome?.i18n?.getMessage) {
        const translated = chrome.i18n.getMessage(key);
        if (translated) {
          return translated;
        }
      }
    } catch (err) {
      // noop: fall back to provided string
    }
    return fallback;
  }

  function loadConfig() {
    return new Promise((resolve) => {
      if (!chrome?.storage?.sync) {
        resolve({ ...defaultConfig });
        return;
      }
      chrome.storage.sync.get(CONFIG_KEYS, (items) => {
        if (chrome.runtime.lastError) {
          resolve({ ...defaultConfig });
          return;
        }
        const overrides = {};
        CONFIG_KEYS.forEach((key) => {
          if (Array.isArray(defaultConfig[key])) {
            if (Array.isArray(items[key])) {
              overrides[key] = items[key].filter(Boolean);
            }
          } else if (
            typeof items[key] === "number" ||
            typeof items[key] === "string"
          ) {
            overrides[key] = items[key];
          }
        });
        resolve({ ...defaultConfig, ...overrides });
      });
    });
  }

  function isDomainExcluded(host, list) {
    return (list || []).some((domain) => {
      if (!domain) {
        return false;
      }
      if (host === domain) {
        return true;
      }
      return host.endsWith(`.${domain}`);
    });
  }

  function isIgnored(img) {
    return (config.ignoredSelectors || []).some((selector) => {
      try {
        return selector && img.matches(selector);
      } catch (err) {
        return false;
      }
    });
  }

  function getImageMetrics(img) {
    const width = img.naturalWidth || img.width || img.clientWidth || 0;
    const height = img.naturalHeight || img.height || img.clientHeight || 0;
    return { width, height, area: width * height };
  }

  function meetsSizeRequirements(img) {
    const { width, height, area } = getImageMetrics(img);
    if (config.minImageWidth && width < config.minImageWidth) {
      return false;
    }
    if (config.minImageHeight && height < config.minImageHeight) {
      return false;
    }
    if (config.minImageArea && area < config.minImageArea) {
      return false;
    }
    return width > 0 && height > 0;
  }

  function isEligible(img) {
    return (
      img instanceof HTMLImageElement &&
      img.isConnected &&
      !processedImages.has(img) &&
      !isIgnored(img) &&
      meetsSizeRequirements(img)
    );
  }

  function ensureOverlay() {
    if (overlayElements) {
      return overlayElements;
    }
    const overlay = document.createElement("div");
    overlay.className = "i2f-overlay";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute(
      "aria-label",
      t("fullscreenButtonLabel", "Image fullscreen preview")
    );
    overlay.setAttribute("aria-modal", "true");
    overlay.hidden = true;

    const backdrop = document.createElement("div");
    backdrop.className = "i2f-overlay__backdrop";

    const content = document.createElement("div");
    content.className = "i2f-overlay__content";

    const image = document.createElement("img");
    image.className = "i2f-overlay__image";
    image.alt = t("overlayAltFallback", "Fullscreen preview");

    const closeButton = document.createElement("button");
    closeButton.type = "button";
    closeButton.className = "i2f-overlay__close";
    closeButton.setAttribute(
      "aria-label",
      t("closeButtonLabel", "Close fullscreen")
    );
    closeButton.textContent = "✕";
    closeButton.addEventListener("click", () => closeOverlay());

    const controls = document.createElement("div");
    controls.className = "i2f-overlay__controls";

    const openButton = document.createElement("button");
    openButton.type = "button";
    openButton.className = "i2f-overlay__fab-button";
    openButton.setAttribute(
      "aria-label",
      t("openInNewTabLabel", "Open in new tab")
    );
    openButton.title = t("openInNewTabLabel", "Open in new tab");
    openButton.innerHTML = `<span aria-hidden="true">↗</span>`;
    openButton.addEventListener("click", () => openActiveImageInTab());

    const downloadButton = document.createElement("button");
    downloadButton.type = "button";
    downloadButton.className = "i2f-overlay__fab-button";
    downloadButton.setAttribute(
      "aria-label",
      t("downloadButtonLabel", "Download image")
    );
    downloadButton.title = t("downloadButtonLabel", "Download image");
    downloadButton.innerHTML = `<span aria-hidden="true">⬇</span>`;
    downloadButton.addEventListener("click", () => downloadActiveImage());

    controls.append(openButton, downloadButton);

    content.append(image);
    overlay.append(backdrop, content, closeButton, controls);

    overlay.addEventListener("click", (event) => {
      if (event.target === overlay || event.target === backdrop) {
        closeOverlay();
      }
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !overlay.hidden) {
        closeOverlay();
      }
    });

    document.body.appendChild(overlay);
    overlayElements = {
      overlay,
      backdrop,
      content,
      image,
      closeButton,
      controls,
      openButton,
      downloadButton
    };
    return overlayElements;
  }

  function openOverlay(img) {
    const elements = ensureOverlay();
    activeImageSource = img.currentSrc || img.src;
    activeImageAlt = img.alt || t("overlayAltFallback", "Fullscreen preview");
    elements.image.src = activeImageSource;
    elements.image.alt = activeImageAlt;
    elements.overlay.hidden = false;
    document.documentElement.classList.add("i2f-prevent-scroll");
    elements.closeButton.focus({ preventScroll: true });
  }

  function closeOverlay() {
    if (!overlayElements) {
      return;
    }
    overlayElements.overlay.hidden = true;
    document.documentElement.classList.remove("i2f-prevent-scroll");
    activeImageSource = "";
    activeImageAlt = "";
  }

  function deriveFilename(src) {
    try {
      const url = new URL(src, window.location.href);
      const parts = url.pathname.split("/");
      const base = parts.pop() || "image";
      return base.split("?")[0] || "image";
    } catch (err) {
      return "image";
    }
  }

  function triggerDownload(url, filename) {
    const link = document.createElement("a");
    link.href = url;
    link.download = filename || "image";
    link.rel = "noopener";
    document.body.appendChild(link);
    link.click();
    link.remove();
  }

  async function downloadActiveImage() {
    if (!activeImageSource) {
      return;
    }
    const filename = deriveFilename(activeImageSource);
    try {
      const response = await fetch(activeImageSource, { mode: "cors" });
      if (!response.ok) {
        throw new Error("Failed to fetch image");
      }
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      triggerDownload(objectUrl, filename);
      setTimeout(() => URL.revokeObjectURL(objectUrl), 2000);
    } catch (err) {
      try {
        triggerDownload(activeImageSource, filename);
      } catch (fallbackErr) {
        console.warn("[image2fullscreen] Unable to download image:", fallbackErr);
        window.open(activeImageSource, "_blank", "noopener");
      }
    }
  }

  function openActiveImageInTab() {
    if (!activeImageSource) {
      return;
    }
    window.open(activeImageSource, "_blank", "noopener");
  }

  function createButton(img) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "i2f-floating-button";
    button.setAttribute(
      "aria-label",
      t("fullscreenButtonLabel", "View image in fullscreen")
    );
    button.innerHTML = `<span aria-hidden="true">${config.buttonLabel}</span>`;
    button.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      openOverlay(img);
    });

    document.body.appendChild(button);

    const resizeObserver = new ResizeObserver(scheduleUpdate);
    resizeObserver.observe(img);

    controlsByImage.set(img, { button, resizeObserver });
    processedImages.add(img);
    scheduleUpdate();
  }

  function scheduleUpdate() {
    if (updateHandle) {
      return;
    }
    updateHandle = requestAnimationFrame(() => {
      updateHandle = null;
      updatePositions();
    });
  }

  function updatePositions() {
    controlsByImage.forEach(({ button }, img) => {
      if (!document.body.contains(img) || !img.isConnected) {
        destroyButton(img);
        return;
      }

      if (!meetsSizeRequirements(img) || isIgnored(img)) {
        button.hidden = true;
        return;
      }

      const rect = img.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) {
        button.hidden = true;
        return;
      }

      button.hidden = false;
      const offset = Number(config.buttonOffset) || 0;
      const top = window.scrollY + rect.bottom - button.offsetHeight - offset;
      const left = window.scrollX + rect.right - button.offsetWidth - offset;
      button.style.top = `${Math.max(top, window.scrollY)}px`;
      button.style.left = `${Math.max(left, window.scrollX)}px`;
    });
  }

  function destroyButton(img) {
    const control = controlsByImage.get(img);
    if (!control) {
      return;
    }
    control.resizeObserver.disconnect();
    control.button.remove();
    controlsByImage.delete(img);
  }

  function scanImages(root = document) {
    const images = root.querySelectorAll("img");
    images.forEach((img) => {
      if (isEligible(img)) {
        createButton(img);
      }
    });
  }

  function observeMutations() {
    const observer = new MutationObserver((mutations) => {
      mutations.forEach((mutation) => {
        mutation.addedNodes.forEach((node) => {
          if (node.nodeType !== Node.ELEMENT_NODE) {
            return;
          }
          if (node.tagName === "IMG" && isEligible(node)) {
            createButton(node);
          } else {
            scanImages(node);
          }
        });
        mutation.removedNodes.forEach((node) => {
          if (node.nodeType === Node.ELEMENT_NODE && node.tagName === "IMG") {
            destroyButton(node);
          }
        });
      });
    });

    observer.observe(document.documentElement, {
      childList: true,
      subtree: true
    });
  }

  function bootstrap() {
    ensureOverlay();
    scanImages();
    observeMutations();
    window.addEventListener("scroll", scheduleUpdate, true);
    window.addEventListener("resize", scheduleUpdate);
    scheduleUpdate();
  }

  function init() {
    const hostname = window.location.hostname;
    if (isDomainExcluded(hostname, config.excludedDomains)) {
      return;
    }

    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", bootstrap, { once: true });
    } else {
      bootstrap();
    }
  }

  loadConfig()
    .then((loadedConfig) => {
      config = loadedConfig;
      init();
    })
    .catch(() => {
      config = { ...defaultConfig };
      init();
    });
})();
