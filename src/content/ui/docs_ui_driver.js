(function initDocsUiDriver(root, factory) {
  const scanner = (typeof require !== "undefined") ? require("./docs_ui_scanner.js") : root.GTyipeDocsUiScanner;
  const api = factory(root, scanner);
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.GTyipeDocsUiDriver = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function createDriver(root, getScannerArg) {
  const getScanner = () => getScannerArg || root.GTyipeDocsUiScanner;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  async function mirrorMainWorld(action, targetInfo) {
    if (typeof chrome === "undefined" || !chrome.runtime?.id || !chrome.runtime?.sendMessage) return null;
    try {
      return await new Promise((resolve) => {
        chrome.runtime.sendMessage(
          { type: "EXECUTE_MAIN_UI_ACTION", action, target: targetInfo },
          (res) => {
            void chrome.runtime.lastError;
            resolve(res || null);
          }
        );
      });
    } catch {
      return null;
    }
  }

  function dispatchCoordsEvent(el, TypeCtor, name, clientX, clientY) {
    if (!el || typeof TypeCtor === "undefined") return;
    el.dispatchEvent(new TypeCtor(name, { bubbles: true, cancelable: true, composed: true, view: root, clientX, clientY }));
  }

  function clickElement(el, options = {}) {
    if (!el) return false;
    const inChromeOrMenu = Boolean(el.closest?.("#docs-chrome, .goog-menu, [role='menu'], [role='menubar'], [role='toolbar']"));
    if (!inChromeOrMenu) {
      try { el.scrollIntoView?.({ block: "nearest", inline: "nearest" }); } catch {}
    }
    const rect = el.getBoundingClientRect ? el.getBoundingClientRect() : { left: 10, top: 10, width: 20, height: 20 };
    const cx = rect.left + Math.max(1, rect.width / 2);
    const cy = rect.top + Math.max(1, rect.height / 2);
    const isMenuToggle = options.singleToggle || (/^docs-.*-menu$/.test(el.id || "") && el.getAttribute?.("role") === "menuitem");
    if (!options.skipFocus) el.focus?.();
    dispatchCoordsEvent(el, root.PointerEvent, "pointerdown", cx, cy);
    dispatchCoordsEvent(el, root.MouseEvent, "mousedown", cx, cy);
    dispatchCoordsEvent(el, root.PointerEvent, "pointerup", cx, cy);
    dispatchCoordsEvent(el, root.MouseEvent, "mouseup", cx, cy);
    if (!isMenuToggle && typeof el.click === "function") {
      el.click();
    } else {
      dispatchCoordsEvent(el, root.MouseEvent, "click", cx, cy);
    }
    return true;
  }

  function hoverElement(el, { openSubmenu = false } = {}) {
    if (!el) return false;
    const rect = el.getBoundingClientRect ? el.getBoundingClientRect() : { left: 10, top: 10, width: 20, height: 20 };
    const cx = rect.left + Math.max(1, rect.width / 2);
    const cy = rect.top + Math.max(1, rect.height / 2);
    el.focus?.();
    dispatchCoordsEvent(el, root.PointerEvent, "pointerover", cx, cy);
    dispatchCoordsEvent(el, root.MouseEvent, "mouseenter", cx, cy);
    dispatchCoordsEvent(el, root.MouseEvent, "mouseover", cx, cy);
    dispatchCoordsEvent(el, root.MouseEvent, "mousemove", cx, cy);
    if (openSubmenu && typeof KeyboardEvent !== "undefined") {
      const k = { key: "ArrowRight", code: "ArrowRight", keyCode: 39, which: 39, bubbles: true, cancelable: true, composed: true };
      el.dispatchEvent(new KeyboardEvent("keydown", k));
      el.dispatchEvent(new KeyboardEvent("keyup", k));
    }
    return true;
  }

  function pressKey(key, mods = {}, target = null) {
    const tgt = target || document.activeElement || document.body;
    if (!tgt || typeof KeyboardEvent === "undefined") return false;
    const keyCode = key === "Enter" ? 13 : key === "Escape" ? 27 : key === "/" ? 191 : key.toUpperCase().charCodeAt(0);
    const opts = { key, code: key === "/" ? "Slash" : key, keyCode, which: keyCode, bubbles: true, cancelable: true, composed: true, ...mods };
    tgt.dispatchEvent(new KeyboardEvent("keydown", opts));
    tgt.dispatchEvent(new KeyboardEvent("keyup", opts));
    return true;
  }

  function fillInput(el, value) {
    if (!el) return false;
    el.focus?.();
    el.select?.();
    el.value = String(value);
    if (typeof Event !== "undefined") {
      el.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
      el.dispatchEvent(new Event("change", { bubbles: true, composed: true }));
    }
    return true;
  }

  async function closeMenus(options = {}) {
    if (options?.onlyIfOpen) {
      const sc = getScanner();
      const openMenu = sc
        ? await sc.findUiElement(".goog-menu, [role='menu'], #docs-omnibox-input", 0)
        : null;
      const activeInToolbar = Boolean(document.activeElement?.closest?.("#docs-chrome, #docs-omnibox-input, [role='menu'], .goog-menu"));
      if (!openMenu && !activeInToolbar) {
        root.GTyipeDomHelpers?.dismissStrayHeadingMenus?.(document);
        return;
      }
    }
    if (document.activeElement && document.activeElement !== document) {
      pressKey("Escape", {}, document.activeElement);
    }
    pressKey("Escape", {}, document);
    root.GTyipeDomHelpers?.dismissStrayHeadingMenus?.(document);
    await wait(20);
  }

  async function clickMenuPath(path = []) {
    const sc = getScanner();
    if (!sc || !Array.isArray(path) || path.length === 0) return { success: false, error: "Empty menu path" };
    const topEl = await sc.findUiElement(path[0], 700);
    if (!topEl) return { success: false, error: "Top menu not found" };
    clickElement(topEl, { singleToggle: true });

    let prevItem = topEl;
    let prevContainer = null;
    for (let i = 1; i < path.length; i++) {
      const isLast = i === path.length - 1;
      const filter = isLast
        ? { excludeItem: prevItem, requireLeaf: true, excludeContainer: prevContainer }
        : { excludeItem: prevItem, excludeContainer: prevContainer };
      const item = await sc.findUiElement(path[i], 650, filter);
      if (!item) {
        await closeMenus();
        return { success: false, error: `Menu step not found at index ${i}` };
      }
      if (isLast) {
        clickElement(item);
        await wait(50);
        return { success: true, method: "menu_path" };
      }
      prevContainer = item.closest?.("[role='menu'], .goog-menu") || null;
      prevItem = item;
      hoverElement(item, { openSubmenu: true });
      await wait(40);
    }
    return { success: true, method: "menu_path" };
  }

  async function searchMenuAndRun(query) {
    const sc = getScanner();
    if (!sc || !query) return { success: false, error: "Invalid menu search query" };
    const trigger = await sc.findUiElement(
      "#docs-omnibox-toolbar, [aria-label*='Telusuri menu' i], [aria-label*='Search the menus' i], [data-tooltip*='Telusuri menu' i], [data-tooltip*='Search the menus' i]",
      250
    );
    if (trigger) clickElement(trigger);
    else pressKey("/", { altKey: true }, document);

    const input = await sc.findUiElement(
      "#docs-omnibox-input, input[aria-label*='Telusuri menu' i], input[aria-label*='Search the menus' i]",
      500
    );
    if (!input) {
      await closeMenus();
      return { success: false, error: "Omnibox not available" };
    }
    fillInput(input, query);
    await wait(60);
    const matchRow = await sc.findUiElement(`.ac-row:has-text("${query}"), [role='option']:has-text("${query}")`, 450);
    if (matchRow) {
      clickElement(matchRow);
      await wait(60);
      return { success: true, method: "menu_search" };
    }
    await closeMenus();
    return { success: false, error: `Omnibox item not found: ${query}` };
  }

  async function executeUiStep(step = {}) {
    const sc = getScanner();
    const sel = step.selector || (step.text ? `text=${step.text}` : "");
    switch (step.type) {
      case "click_element": {
        const el = await sc.findUiElement(sel, step.timeoutMs || 1500);
        if (!el) return { success: false, error: `Element not found: ${sel}` };
        clickElement(el);
        return { success: true, action: "click_element", selector: sel };
      }
      case "hover_element": {
        const el = await sc.findUiElement(sel, step.timeoutMs || 1500);
        if (!el) return { success: false, error: `Hover target not found: ${sel}` };
        hoverElement(el, { openSubmenu: step.openSubmenu !== false });
        return { success: true, action: "hover_element", selector: sel };
      }
      case "fill_input": {
        const el = await sc.findUiElement(sel, step.timeoutMs || 1500);
        if (!el) return { success: false, error: `Input not found: ${sel}` };
        fillInput(el, step.value ?? "");
        return { success: true, action: "fill_input", selector: sel };
      }
      case "press_key":
        pressKey(step.key || "Enter", { ctrlKey: Boolean(step.ctrlKey), altKey: Boolean(step.altKey), shiftKey: Boolean(step.shiftKey) });
        return { success: true, action: "press_key", key: step.key || "Enter" };
      case "menu_search":
        return searchMenuAndRun(step.query);
      case "click_menu_path":
        return clickMenuPath(step.path);
      case "wait_ms":
        await wait(Math.min(Math.max(Number(step.ms) || 100, 10), 3000));
        return { success: true, action: "wait_ms" };
      default:
        return { success: false, error: `Unsupported UI step: ${step.type}` };
    }
  }

  async function insertPageBreak() {
    await closeMenus();
    const menuRes = await clickMenuPath([
      /^(?:sisipkan|insert)$/i,
      /^(?:batas\s+halaman|pemisah|break|jeda)$/i,
      /^(?:batas\s+halaman|pemisah\s+halaman|page\s*break|halaman\s*baru)$/i
    ]);
    if (menuRes.success) return menuRes;
    const isId = Boolean(await getScanner()?.findUiElement(/^sisipkan$/i, 0));
    const query = isId ? "Batas halaman" : "Page break";
    const searchRes = await searchMenuAndRun(query);
    if (searchRes.success) return searchRes;
    const mainRes = await mirrorMainWorld("insert_page_break", { query });
    if (mainRes?.success) return { success: true, method: mainRes.method || "main_world" };
    await closeMenus();
    return { success: false, error: "Could not insert page break via menu or search" };
  }

  async function runAutonomousUiGoal(goal, options = {}) {
    const sc = getScanner();
    const maxSteps = Math.min(Math.max(Number(options.maxSteps) || 8, 1), 15);
    const planner = options.stepPlanner || (async (payload) => new Promise((res) => {
      if (typeof chrome === "undefined" || !chrome.runtime?.id || !chrome.runtime?.sendMessage) {
        res({ done: true });
        return;
      }
      try {
        chrome.runtime.sendMessage({ type: "RUN_DOCS_UI_STEP", ...payload }, (r) => {
          void chrome.runtime.lastError;
          res(r || { done: true });
        });
      } catch {
        res({ done: true });
      }
    }));
    const history = [];
    for (let step = 1; step <= maxSteps; step++) {
      const uiState = sc.scanDocsUiState();
      const decision = await planner({ goal, step, uiState, history });
      if (!decision || decision.done) {
        return { success: true, stepsExecuted: history.length, summary: decision?.rationale || "Completed", history };
      }
      const outcome = await executeUiStep(decision.action || {});
      history.push({ step, rationale: decision.rationale || "", action: decision.action, outcome });
      if (typeof options.onStep === "function") options.onStep({ step, rationale: decision.rationale, outcome });
      await wait(40);
    }
    return { success: history.some((h) => h.outcome?.success), stepsExecuted: history.length, history };
  }

  return { clickElement, hoverElement, pressKey, fillInput, closeMenus, clickMenuPath, searchMenuAndRun, executeUiStep, insertPageBreak, runAutonomousUiGoal };
});
