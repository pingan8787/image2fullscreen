// Default configuration for Image2Fullscreen. Adjust and rebuild if needed.
window.IMAGE2FULLSCREEN_CONFIG = {
  /**
   * Domains where the extension should stay inactive.
   * Accepts bare domains (example.com) or subdomain wildcards handled via suffix match.
   */
  excludedDomains: ["example.com", "localhost"],

  /**
   * Minimum pixel dimensions for images before the fullscreen button is rendered.
   */
  minImageWidth: 320,
  minImageHeight: 320,

  /**
   * Minimum area (width * height). Helps filter very wide but short banners, etc.
   */
  minImageArea: 120000,

  /**
   * Skip buttons for images that match any of these selectors (e.g., avatars, icons).
   */
  ignoredSelectors: [".emoji", ".avatar", ".icon"],

  /**
   * Visual tuning for the floating fullscreen button.
   */
  buttonOffset: 12,
  buttonLabel: "⤢"
};
