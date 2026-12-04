(function initDocsUiScanner(root, factory) {
  const api = factory(root);
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.GTyipeDocsUiScanner = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function createScanner(root) {
  const INTERACTIVE_SEL = [
    "#docs-menubar [role='menuitem']",
    "#docs-insert-menu",
    "#docs-format-menu",
    "#docs-tools-menu",
    ".goog-menuitem",
    "[role='menuitem']",
    "[role='option']",
    ".ac-row",
    "#docs-omnibox-toolbar",
    "#docs-omnibox-input",
    "#docs-toolbar [role='button']",
    "[role='dialog'] button",
    "[role='dialog'] input",
    "[role='dialog'] [role='radio']",
    "[role='dialog'] [role='checkbox']"
  ].join(", ");

  function isElementVisible(el) {
    if (!el || el.isConnected === false) return false;
    try {
      let cur = el;
      let depth = 0;
      while (cur && depth < 6) {
        if (cur.getAttribute?.("aria-hidden") === "true") return false;
        const inline = cur.style;
        if (inline && (inline.display === "none" || inline.visibility === "hidden" || inline.opacity === "0")) {
          return false;
        }
        const style = root.getComputedStyle ? root.getComputedStyle(cur) : inline;
        if (style && (style.display === "none" || style.visibility === "hidden" || style.opacity === "0")) {
          return false;
        }
        cur = cur.parentElement || null;
        depth++;
      }
      const rect = el.getBoundingClientRect ? el.getBoundingClientRect() : null;
      if (!rect) return true;
      if (rect.width === 0 && rect.height === 0) return false;
      if (typeof rect.left === "number" && rect.left < -500) return false;
      return true;
    } catch {
      return true;
    }
  }

  function getElementLabel(el) {
    if (!el) return "";
    return String(
      el.textContent ||
      el.innerText ||
      el.getAttribute?.("aria-label") ||
      el.getAttribute?.("data-tooltip") ||
      el.getAttribute?.("title") ||
      el.getAttribute?.("placeholder") ||
      el.id ||
      ""
    ).replace(/\s+/g, " ").trim().slice(0, 80);
  }

  function buildSelectorHint(el) {
    if (el.id) return `#${el.id}`;
    const aria = el.getAttribute?.("aria-label");
    if (aria) return `[aria-label="${aria.replace(/"/g, '\\"')}"]`;
    const lbl = getElementLabel(el);
    return lbl ? `text=${lbl}` : el.tagName?.toLowerCase() || "div";
  }

  function matchesElementText(el, regex) {
    const fields = [
      el.textContent || el.innerText,
      el.getAttribute?.("aria-label"),
      el.getAttribute?.("data-tooltip"),
      el.getAttribute?.("title")
    ];
    return fields.some((val) => val && regex.test(String(val).replace(/\s+/g, " ").trim()));
  }

  function findByText(pattern, options = {}) {
    const regex = pattern instanceof RegExp
      ? pattern
      : new RegExp(String(pattern).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    const scopeSel = options.baseSelector || INTERACTIVE_SEL;
    const nodes = document.querySelectorAll(scopeSel);
    for (const el of nodes) {
      if (!isElementVisible(el)) continue;
      if (options.excludeItem && el === options.excludeItem) continue;
      if (options.requireLeaf && el.getAttribute?.("aria-haspopup") === "true") continue;
      if (options.excludeContainer && el.closest?.("[role='menu'], .goog-menu") === options.excludeContainer) continue;
      if (matchesElementText(el, regex)) return el;
    }
    return null;
  }

  function resolveOnce(selector, options = {}) {
    if (!selector) return null;
    if (selector instanceof RegExp) return findByText(selector, options);
    const trimmed = String(selector).trim();
    if (!trimmed) return null;

    if (trimmed.startsWith("text=")) {
      return findByText(trimmed.slice(5).replace(/^['"]|['"]$/g, "").trim(), options);
    }
    if (/:(?:has-text|contains)\(/i.test(trimmed) && trimmed.includes(",")) {
      for (const part of trimmed.split(/\s*,\s*/)) {
        const hit = resolveOnce(part, options);
        if (hit) return hit;
      }
      return null;
    }
    const textPseudo = trimmed.match(/^(.*?):(?:has-text|contains)\((['"]?)([^)]*?)\2\)$/);
    if (textPseudo) {
      const baseSel = textPseudo[1].trim();
      return findByText(textPseudo[3], baseSel ? { ...options, baseSelector: baseSel } : options);
    }

    try {
      const candidates = trimmed.startsWith("#") && !/[\s[:.]/.test(trimmed.slice(1))
        ? [document.getElementById(trimmed.slice(1))].filter(Boolean)
        : Array.from(document.querySelectorAll(trimmed));
      for (const el of candidates) {
        if (!isElementVisible(el)) continue;
        if (options.excludeItem && el === options.excludeItem) continue;
        if (options.requireLeaf && el.getAttribute?.("aria-haspopup") === "true") continue;
        if (options.excludeContainer && el.closest?.("[role='menu'], .goog-menu") === options.excludeContainer) continue;
        return el;
      }
    } catch {}
    return null;
  }

  async function findUiElement(selector, timeoutMs = 1200, options = {}) {
    let found = resolveOnce(selector, options);
    if (found || timeoutMs <= 0) return found;
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 80));
      found = resolveOnce(selector, options);
      if (found) return found;
    }
    return null;
  }

  function scanDocsUiState() {
    const seen = new Set();
    const elements = [];
    const nodes = document.querySelectorAll(INTERACTIVE_SEL);
    for (const el of nodes) {
      if (seen.has(el) || !isElementVisible(el)) continue;
      seen.add(el);
      const label = getElementLabel(el);
      if (!label && el.tagName !== "INPUT") continue;
      elements.push({
        id: el.id || undefined,
        role: el.getAttribute?.("role") || el.tagName?.toLowerCase(),
        label,
        selector: buildSelectorHint(el),
        hasSubmenu: el.getAttribute?.("aria-haspopup") === "true",
        disabled: el.getAttribute?.("aria-disabled") === "true" || Boolean(el.disabled)
      });
      if (elements.length >= 60) break;
    }
    return {
      url: root.location?.href || "",
      title: document.title || "",
      hasOpenMenu: Boolean(document.querySelector(".goog-menuitem, [role='menu'] [role='menuitem']")),
      hasOmnibox: Boolean(document.getElementById("docs-omnibox-toolbar") || document.getElementById("docs-omnibox-input")),
      elements
    };
  }

  return { isElementVisible, getElementLabel, findByText, findUiElement, scanDocsUiState };
});
