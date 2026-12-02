(function initDocsDomHelpers(root) {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  function clickElement(el) {
    if (!el) return false;
    if (root.GTyipeDocsUiDriver && typeof root.GTyipeDocsUiDriver.clickElement === "function") {
      return root.GTyipeDocsUiDriver.clickElement(el);
    }
    if (root.AutoTyper && typeof root.AutoTyper.clickElement === "function") {
      return root.AutoTyper.clickElement(el);
    }
    try {
      const rect = el.getBoundingClientRect ? el.getBoundingClientRect() : { left: 0, top: 0, width: 10, height: 10 };
      const opts = {
        bubbles: true,
        cancelable: true,
        view: root,
        clientX: rect.left + Math.max(1, rect.width / 2),
        clientY: rect.top + Math.max(1, rect.height / 2)
      };
      if (typeof PointerEvent !== "undefined") {
        el.dispatchEvent(new PointerEvent("pointerdown", opts));
      }
      el.dispatchEvent(new MouseEvent("mousedown", opts));
      if (typeof PointerEvent !== "undefined") {
        el.dispatchEvent(new PointerEvent("pointerup", opts));
      }
      el.dispatchEvent(new MouseEvent("mouseup", opts));
      el.dispatchEvent(new MouseEvent("click", opts));
      if (typeof el.click === "function") el.click();
      return true;
    } catch {
      try {
        if (typeof el.click === "function") { el.click(); return true; }
      } catch {}
      return false;
    }
  }

  function clickMenuToggle(el) {
    if (!el) return false;
    if (root.GTyipeDocsUiDriver && typeof root.GTyipeDocsUiDriver.clickElement === "function") {
      return root.GTyipeDocsUiDriver.clickElement(el, { singleToggle: true });
    }
    try {
      const rect = el.getBoundingClientRect ? el.getBoundingClientRect() : { left: 0, top: 0, width: 10, height: 10 };
      const opts = {
        bubbles: true,
        cancelable: true,
        view: root,
        clientX: rect.left + Math.max(1, rect.width / 2),
        clientY: rect.top + Math.max(1, rect.height / 2)
      };
      if (typeof PointerEvent !== "undefined") el.dispatchEvent(new PointerEvent("pointerdown", opts));
      el.dispatchEvent(new MouseEvent("mousedown", opts));
      if (typeof PointerEvent !== "undefined") el.dispatchEvent(new PointerEvent("pointerup", opts));
      el.dispatchEvent(new MouseEvent("mouseup", opts));
      el.dispatchEvent(new MouseEvent("click", opts));
      return true;
    } catch {
      try {
        if (typeof el.click === "function") { el.click(); return true; }
      } catch {}
      return false;
    }
  }

  function isVisible(el) {
    if (!el || el.isConnected === false) return false;
    try {
      let cur = el;
      let depth = 0;
      while (cur && depth < 8) {
        if (cur.getAttribute?.("aria-hidden") === "true") return false;
        const style = root.getComputedStyle ? root.getComputedStyle(cur) : cur.style;
        if (style && (style.display === "none" || style.visibility === "hidden" || style.opacity === "0")) return false;
        cur = cur.parentElement || null;
        depth++;
      }
      const rect = el.getBoundingClientRect ? el.getBoundingClientRect() : null;
      if (!rect) return true;
      if (rect.width === 0 && rect.height === 0) return false;
      const right = typeof rect.right === "number" ? rect.right : (rect.left || 0) + (rect.width || 0);
      if (typeof rect.left === "number" && (rect.left < -500 || right <= 0)) return false;
      return true;
    } catch {
      return true;
    }
  }

  function dismissStrayHeadingMenus(doc = document) {
    if (!doc?.querySelectorAll) return 0;
    let dismissed = 0;
    try {
      const accExpanded = doc.querySelector?.("#docs-accessibility-menu[aria-expanded='true'], [aria-label*='Aksesibilitas'][aria-expanded='true']");
      if (accExpanded) return 0;
      const menus = doc.querySelectorAll(".goog-menu, [role='menu']");
      for (const menu of menus) {
        const txt = String(menu.textContent || "");
        if (!/pindah\s+ke\s+tajuk|move\s+to\s+(?:next|previous)\s+heading/i.test(txt)) continue;
        if (menu.style) {
          menu.style.display = "none";
          menu.style.visibility = "hidden";
          menu.style.pointerEvents = "none";
        }
        dismissed++;
      }
      if (dismissed > 0 && typeof KeyboardEvent !== "undefined" && typeof doc.dispatchEvent === "function") {
        const esc = { key: "Escape", code: "Escape", keyCode: 27, which: 27, bubbles: true, cancelable: true };
        doc.dispatchEvent(new KeyboardEvent("keydown", esc));
      }
    } catch {}
    return dismissed;
  }

  function queryAll(selectors, container = document) {
    const list = Array.isArray(selectors) ? selectors : [selectors];
    const results = [];
    for (const sel of list) {
      try {
        if (sel.startsWith("#")) {
          const el = document.getElementById(sel.slice(1));
          if (el && !results.includes(el)) results.push(el);
        } else {
          const nodes = container.querySelectorAll ? Array.from(container.querySelectorAll(sel) || []) : [];
          if (nodes.length === 0 && container.querySelector) {
            const single = container.querySelector(sel);
            if (single) nodes.push(single);
          }
          for (const n of nodes) {
            if (n && !results.includes(n)) results.push(n);
          }
        }
      } catch {}
    }
    return results;
  }

  function queryFirst(selectors, container = document) {
    const list = Array.isArray(selectors) ? selectors : [selectors];
    for (const sel of list) {
      try {
        const el = sel.startsWith("#") ? document.getElementById(sel.slice(1)) : container.querySelector(sel);
        if (el) return el;
      } catch {}
    }
    return null;
  }

  function queryFirstVisible(selectors, container = document, predicate = null) {
    const list = Array.isArray(selectors) ? selectors : [selectors];
    for (const sel of list) {
      const matches = queryAll(sel, container);
      for (let i = matches.length - 1; i >= 0; i -= 1) {
        const el = matches[i];
        if (isVisible(el) && (!predicate || predicate(el))) return el;
      }
    }
    return null;
  }

  async function waitForElement(selectors, timeoutMs = 1200, container = document, predicate = null) {
    const start = Date.now();
    while (Date.now() - start <= timeoutMs) {
      const el = queryFirstVisible(selectors, container, predicate);
      if (el) return el;
      await wait(40);
    }
    return null;
  }

  function findMenuItem(patterns, container = document) {
    const items = container.querySelectorAll(".goog-menuitem, [role='menuitem'], [role='menuitemradio'], [role='menuitemcheckbox'], [role='option'], .docs-fontmenu-item");
    const regexes = (Array.isArray(patterns) ? patterns : [patterns]).map((p) =>
      p instanceof RegExp ? p : new RegExp(String(p).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i")
    );
    for (const re of regexes) {
      for (const item of items) {
        if (!isVisible(item)) continue;
        const fields = [
          item.textContent,
          item.getAttribute?.("aria-label"),
          item.getAttribute?.("data-tooltip"),
          item.getAttribute?.("title")
        ];
        if (fields.some((val) => val && re.test(String(val).replace(/\s+/g, " ").trim()))) {
          return item;
        }
      }
    }
    return null;
  }

  async function waitForMenuItem(patterns, timeoutMs = 1200, container = document) {
    const start = Date.now();
    while (Date.now() - start <= timeoutMs) {
      const found = findMenuItem(patterns, container);
      if (found) return found;
      await wait(40);
    }
    return null;
  }

  function dispatchEditorShortcut(key, code, keyCode, mods = {}) {
    const tgt = root.AutoTyper?.getEditorTarget?.() || document.activeElement || document.body;
    const ifr = root.AutoTyper?.getEditorIframe?.();
    const primaryTarget = tgt || ifr?.contentDocument?.body || ifr?.contentDocument;
    if (!primaryTarget) return false;
    const payload = {
      key,
      code,
      keyCode,
      which: keyCode,
      ctrlKey: Boolean(mods.ctrlKey),
      shiftKey: Boolean(mods.shiftKey),
      altKey: Boolean(mods.altKey),
      metaKey: Boolean(mods.metaKey),
      bubbles: true,
      cancelable: true,
      composed: true
    };
    try {
      primaryTarget.dispatchEvent(new KeyboardEvent("keydown", payload));
      primaryTarget.dispatchEvent(new KeyboardEvent("keyup", payload));
      return true;
    } catch {
      return false;
    }
  }

  function selectAllDocument() {
    root.AutoTyper?.focusEditor?.();
    dispatchEditorShortcut("a", "KeyA", 65, { ctrlKey: true });
    const ifr = root.AutoTyper?.getEditorIframe?.();
    try { ifr?.contentDocument?.execCommand?.("selectAll", false, null); } catch {}
  }

  function collapseSelectionToEnd() {
    dispatchEditorShortcut("End", "End", 35, { ctrlKey: true });
  }

  function setInputValue(inputEl, val) {
    if (!inputEl) return false;
    try {
      inputEl.focus?.();
      inputEl.select?.();
      try {
        document.execCommand?.("selectAll", false, null);
        document.execCommand?.("insertText", false, String(val));
      } catch {}
      inputEl.value = String(val);
      inputEl.dispatchEvent(new Event("input", { bubbles: true }));
      inputEl.dispatchEvent(new Event("change", { bubbles: true }));
      return true;
    } catch {
      return false;
    }
  }

  root.GTyipeDomHelpers = {
    wait,
    clickElement,
    clickMenuToggle,
    isVisible,
    queryFirst,
    queryFirstVisible,
    waitForElement,
    findMenuItem,
    waitForMenuItem,
    dispatchEditorShortcut,
    selectAllDocument,
    collapseSelectionToEnd,
    setInputValue,
    dismissStrayHeadingMenus
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
