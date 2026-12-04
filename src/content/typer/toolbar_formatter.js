/**
 * GTyipe - Toolbar Formatter
 * Controls Google Docs Bold, Font Size, Paragraph Alignment, Heading shortcuts,
 * Page Break insertion, and Spellcheck bubble suppression.
 */

(function initToolbarFormatter(root, factory) {
  const api = factory(root);
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  root.GTyipeToolbarFormatter = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function createToolbarFormatter(root) {
  const getBridge = () =>
    root.GTyipeEditorBridge ||
    (typeof require === "function" ? require("./editor_bridge.js") : null);

  function clickElement(el) {
    if (!el) return false;
    try {
      const rect = el.getBoundingClientRect();
      const clientX = rect.left + Math.max(1, rect.width / 2);
      const clientY = rect.top + Math.max(1, rect.height / 2);
      const opts = { bubbles: true, cancelable: true, view: root, clientX, clientY };
      if (typeof PointerEvent !== "undefined") el.dispatchEvent(new PointerEvent("pointerdown", opts));
      el.dispatchEvent(new MouseEvent("mousedown", opts));
      if (typeof PointerEvent !== "undefined") el.dispatchEvent(new PointerEvent("pointerup", opts));
      el.dispatchEvent(new MouseEvent("mouseup", opts));
      el.dispatchEvent(new MouseEvent("click", opts));
      if (typeof el.click === "function") el.click();
      return true;
    } catch {
      try {
        if (typeof el.click === "function") {
          el.click();
          return true;
        }
      } catch {}
    }
    return false;
  }

  function triggerSingleMenuClick(el) {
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
      return false;
    }
  }

  function isBoldActive() {
    try {
      const boldBtn = document.getElementById("boldButton") ||
        document.querySelector("#boldButton, [aria-label*='Tebal'], [aria-label*='Bold']");
      if (boldBtn) {
        const ariaPressed = boldBtn.getAttribute("aria-pressed");
        const ariaChecked = boldBtn.getAttribute("aria-checked");
        if (ariaPressed !== null) return ariaPressed === "true";
        if (ariaChecked !== null) return ariaChecked === "true";
        return boldBtn.classList.contains("goog-toolbar-button-checked") ||
          boldBtn.classList.contains("docs-material-button-checked");
      }
    } catch {}
    return false;
  }

  async function setBold(shouldBeBold, target = null, iframe = null, state = {}) {
    try {
      const targetBool = Boolean(shouldBeBold);
      if (state.currentBold === targetBool) return targetBool;

      const boldBtn = document.getElementById("boldButton") ||
        document.querySelector("#boldButton, [aria-label*='Tebal (Ctrl+B)'], [aria-label*='Bold (Ctrl+B)'], [aria-label*='Tebal'], [aria-label*='Bold']");

      if (isBoldActive() === targetBool) {
        state.currentBold = targetBool;
        return targetBool;
      }

      let toggled = false;
      if (boldBtn) {
        const opts = { bubbles: true, cancelable: true, view: root };
        boldBtn.dispatchEvent(new MouseEvent("mousedown", opts));
        boldBtn.dispatchEvent(new MouseEvent("mouseup", opts));
        boldBtn.dispatchEvent(new MouseEvent("click", opts));
        if (isBoldActive() === targetBool) toggled = true;
      }

      if (!toggled) {
        const tgt = target || getBridge()?.getEditorTarget();
        if (tgt) {
          const payload = { key: "b", code: "KeyB", keyCode: 66, which: 66, ctrlKey: true, bubbles: true, cancelable: true, composed: true };
          tgt.dispatchEvent(new KeyboardEvent("keydown", payload));
          tgt.dispatchEvent(new KeyboardEvent("keyup", payload));
        }
      }

      state.currentBold = targetBool;
      getBridge()?.focusEditor();
      return targetBool;
    } catch (err) {
      console.warn("[ToolbarFormatter] setBold error:", err);
    }
  }

  function getActualFontSize(state = {}) {
    try {
      const directInput = document.getElementById("fontSizeInputElement");
      if (directInput) {
        const val = parseInt(directInput.value || directInput.getAttribute("value"), 10);
        if (val && !isNaN(val) && val >= 6 && val <= 100) return val;
      }

      const scopedInput = document.querySelector("#fontSizeSelect input, .docs-font-size-inc-dec-combobox input, [id*='fontSize'] input");
      if (scopedInput) {
        const val = parseInt(scopedInput.value || scopedInput.getAttribute("value"), 10);
        if (val && !isNaN(val) && val >= 6 && val <= 100) return val;
      }

      const fontContainer = document.getElementById("fontSizeSelect") || document.querySelector(".docs-font-size-inc-dec-combobox");
      if (fontContainer) {
        const txt = fontContainer.textContent || fontContainer.innerText || "";
        const m = txt.match(/\b(\d{1,2})\b/);
        if (m) {
          const val = parseInt(m[1], 10);
          if (val >= 6 && val <= 100) return val;
        }
      }

      if (state.currentFontSize && !isNaN(state.currentFontSize)) return state.currentFontSize;
    } catch (err) {
      console.warn("[ToolbarFormatter] getActualFontSize warning:", err);
    }
    return 12;
  }

  function setDirectFontSizeInput(targetPt) {
    try {
      const input = document.getElementById("fontSizeInputElement") ||
        document.querySelector("#fontSizeSelect input, .docs-font-size-inc-dec-combobox input");
      if (!input) return false;
      const st = root.getComputedStyle ? root.getComputedStyle(input) : input.style;
      if (st && (st.display === "none" || st.visibility === "hidden")) return false;

      input.focus();
      if (typeof input.select === "function") input.select();

      if (document.activeElement === input) {
        try {
          document.execCommand("selectAll", false, null);
          document.execCommand("insertText", false, String(targetPt));
        } catch {}
      }

      input.value = String(targetPt);
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));

      const enterOpts = { key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true, cancelable: true };
      input.dispatchEvent(new KeyboardEvent("keydown", enterOpts));
      input.dispatchEvent(new KeyboardEvent("keypress", enterOpts));
      input.dispatchEvent(new KeyboardEvent("keyup", enterOpts));
      if (typeof input.blur === "function") input.blur();
      return true;
    } catch (err) {
      console.warn("[ToolbarFormatter] setDirectFontSizeInput warning:", err);
      return false;
    }
  }

  function sendFontStepShortcut(direction = "inc", target = null, iframe = null) {
    const bridge = getBridge();
    const tgt = target || bridge?.getEditorTarget();
    const ifr = iframe || bridge?.getEditorIframe();
    const isInc = direction === "inc";
    const keyChar = isInc ? ">" : "<";
    const codeStr = isInc ? "Period" : "Comma";
    const keyCodeNum = isInc ? 190 : 188;

    const primaryTarget = tgt || ifr?.contentDocument?.body || ifr?.contentDocument;
    if (!primaryTarget) return;
    try {
      const payload = { key: keyChar, code: codeStr, keyCode: keyCodeNum, which: keyCodeNum, ctrlKey: true, shiftKey: true, bubbles: true, cancelable: true, composed: true };
      primaryTarget.dispatchEvent(new KeyboardEvent("keydown", payload));
      primaryTarget.dispatchEvent(new KeyboardEvent("keyup", payload));
    } catch {}
  }

  async function changeFontSize(targetPt, target = null, iframe = null, state = {}) {
    const tgtPt = parseInt(targetPt, 10) || 12;
    if (state.currentFontSize === tgtPt) return tgtPt;

    const actualNow = getActualFontSize(state);
    if (actualNow === tgtPt) {
      state.currentFontSize = tgtPt;
      return tgtPt;
    }

    const cur = (state.currentFontSize && !isNaN(state.currentFontSize)) ? state.currentFontSize : actualNow;
    const diff = tgtPt - cur;

    if (setDirectFontSizeInput(tgtPt)) {
      await new Promise((r) => setTimeout(r, 12));
    }

    if (getActualFontSize(state) === tgtPt) {
      state.currentFontSize = tgtPt;
      getBridge()?.focusEditor();
      return tgtPt;
    }

    if (diff !== 0) {
      const isInc = diff > 0;
      const btnId = isInc ? "fontSizeIncrement" : "fontSizeDecrement";
      const btn = document.getElementById(btnId) ||
        document.querySelector(isInc
          ? "[aria-label*='Besarkan ukuran font'], [aria-label*='Increase font size'], .docs-font-size-inc-button"
          : "[aria-label*='Kecilkan ukuran font'], [aria-label*='Decrease font size'], .docs-font-size-dec-button");
      const steps = Math.abs(diff);
      for (let s = 0; s < steps; s++) {
        if (!(btn && clickElement(btn))) {
          sendFontStepShortcut(isInc ? "inc" : "dec", target, iframe);
        }
      }
    }

    state.currentFontSize = tgtPt;
    getBridge()?.focusEditor();
    return tgtPt;
  }

  async function calibrateTo12(target = null, iframe = null, state = {}) {
    state.currentFontSize = getActualFontSize(state);
    await changeFontSize(12, target, iframe, state);
    state.currentFontSize = 12;
    await setBold(false, target, iframe, state);
    applyAlignment("justify", target, iframe, state);
    return 12;
  }

  function stepFontSize(direction = "inc", target = null, iframe = null, state = {}) {
    const isInc = direction === "inc";
    const btn = document.getElementById(isInc ? "fontSizeIncrement" : "fontSizeDecrement") ||
      document.querySelector(isInc
        ? "[aria-label*='Besarkan ukuran font'], [aria-label*='Increase font size']"
        : "[aria-label*='Kecilkan ukuran font'], [aria-label*='Decrease font size']");
    if (btn && clickElement(btn)) {
      if (state.currentFontSize) state.currentFontSize += isInc ? 1 : -1;
      return;
    }
    sendFontStepShortcut(direction, target, iframe);
    if (state.currentFontSize) state.currentFontSize += isInc ? 1 : -1;
  }

  function applyAlignment(align = "justify", target = null, iframe = null, state = {}) {
    if (state.currentAlign === align) return true;

    const bridge = getBridge();
    const tgt = target || bridge?.getEditorTarget();

    const configs = {
      center: { key: "E", code: "KeyE", keyCode: 69, btnSelectors: ["#alignCenter", "[aria-label*='Rata tengah']", "[aria-label*='Center align']", ".docs-icon-align-center"] },
      left: { key: "L", code: "KeyL", keyCode: 76, btnSelectors: ["#alignLeft", "[aria-label*='Rata kiri']", "[aria-label*='Left align']", ".docs-icon-align-left"] },
      justify: { key: "J", code: "KeyJ", keyCode: 74, btnSelectors: ["#alignJustify", "[aria-label*='Rata kanan kiri']", "[aria-label*='Justify']", ".docs-icon-align-justify"] }
    };
    const config = configs[align] || configs.justify;

    let clickedToolbarBtn = false;
    try {
      let btn = null;
      for (const sel of config.btnSelectors) {
        btn = document.querySelector(sel);
        if (btn) break;
      }
      if (btn) {
        const isChecked =
          btn.getAttribute("aria-pressed") === "true" ||
          btn.getAttribute("aria-checked") === "true" ||
          btn.classList.contains("goog-toolbar-button-checked") ||
          btn.classList.contains("docs-material-button-checked");
        if (!isChecked) {
          clickElement(btn);
          clickedToolbarBtn = true;
        }
      }
    } catch {}

    if (tgt) {
      try {
        const payload = { key: config.key, code: config.code, keyCode: config.keyCode, which: config.keyCode, ctrlKey: true, shiftKey: true, bubbles: true, cancelable: true, composed: true };
        tgt.dispatchEvent(new KeyboardEvent("keydown", payload));
        tgt.dispatchEvent(new KeyboardEvent("keyup", payload));
      } catch {}
    }

    if (clickedToolbarBtn) bridge?.focusEditor();
    state.currentAlign = align;
    return true;
  }

  function dismissSpellPopup() {
    try {
      const popups = document.querySelectorAll('.docsSpellWizCheckupSurface, [class*="docsSpellWiz"], [class*="SpellWiz"], .docs-spell-bubble');
      for (const p of popups) {
        const container = p.closest(".docs-bubble, .docs-callout-bubble") || p;
        container.style.display = "none";
        container.style.visibility = "hidden";
        container.style.pointerEvents = "none";
      }
    } catch {}
  }

  function applyHeading(level = 0, target = null) {
    const tgt = target || getBridge()?.getEditorTarget();
    if (!tgt) return false;
    const lvl = Math.max(0, Math.min(6, parseInt(level, 10) || 0));
    const keyStr = String(lvl);
    const charCode = 48 + lvl;
    const codeStr = lvl === 0 ? "Digit0" : `Digit${lvl}`;
    try {
      const payload = { key: keyStr, code: codeStr, keyCode: charCode, which: charCode, ctrlKey: true, altKey: true, bubbles: true, cancelable: true, composed: true };
      tgt.dispatchEvent(new KeyboardEvent("keydown", payload));
      tgt.dispatchEvent(new KeyboardEvent("keyup", payload));
      return true;
    } catch (err) {
      console.warn("[ToolbarFormatter] applyHeading failed:", err);
      return false;
    }
  }

  function getHeadingStyleSelect() {
    try {
      const candidate = document.getElementById("headingStyleSelect") ||
        document.querySelector("#headingStyleSelect, [aria-label*='Styles'], [aria-label*='Gaya paragraf'], [aria-label*='Gaya teks']");
      if (!candidate || !isStyleItemActuallyVisible(candidate)) return null;
      return candidate;
    } catch {
      return null;
    }
  }

  function getCurrentParagraphStyleLabel() {
    const btn = getHeadingStyleSelect();
    if (!btn) return "";
    return String(btn.textContent || btn.getAttribute?.("aria-label") || "").trim();
  }

  function styleMatchesTarget(label, styleKey) {
    if (!label) return false;
    if (styleKey === "title") {
      return /\b(?:title|judul)\b/i.test(label) && !/\b(?:heading|judul|tajuk)\s*\d\b/i.test(label) && !/\bsubtitle|subjudul\b/i.test(label);
    }
    if (styleKey === 0) {
      return /\b(?:normal\s*text|teks\s*normal)\b/i.test(label);
    }
    return new RegExp(`\\b(?:heading|judul|tajuk)\\s*${styleKey}\\b`, "i").test(label);
  }

  function isParagraphHeadingActive() {
    const label = getCurrentParagraphStyleLabel();
    if (!label) return false;
    if (/\b(?:normal\s*text|teks\s*normal)\b/i.test(label)) return false;
    return /\b(?:title|subtitle|subjudul|heading\s*[1-6]|judul(?:\s*[1-6])?|tajuk(?:\s*[1-6])?)\b/i.test(label);
  }

  function isStyleItemActuallyVisible(item) {
    if (!item || item.isConnected === false) return false;
    if (root.GTyipeDomHelpers?.isVisible) {
      return root.GTyipeDomHelpers.isVisible(item);
    }
    try {
      let cur = item;
      let depth = 0;
      while (cur && depth < 8) {
        if (cur.getAttribute?.("aria-hidden") === "true") return false;
        const st = root.getComputedStyle ? root.getComputedStyle(cur) : cur.style;
        if (st && (st.display === "none" || st.visibility === "hidden" || st.opacity === "0")) return false;
        cur = cur.parentElement || null;
        depth++;
      }
      const r = item.getBoundingClientRect ? item.getBoundingClientRect() : null;
      if (!r) return true;
      if (r.width === 0 && r.height === 0) return false;
      const right = typeof r.right === "number" ? r.right : (r.left || 0) + (r.width || 0);
      if (typeof r.left === "number" && (r.left < -500 || right <= 0)) return false;
      return true;
    } catch {
      return true;
    }
  }

  function dismissStrayHeadingMenus() {
    if (root.GTyipeDomHelpers?.dismissStrayHeadingMenus) {
      return root.GTyipeDomHelpers.dismissStrayHeadingMenus(document);
    }
    let dismissed = 0;
    try {
      const menus = document.querySelectorAll(".goog-menu, [role='menu']");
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
      if (dismissed > 0 && typeof KeyboardEvent !== "undefined") {
        document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", keyCode: 27, which: 27, bubbles: true, cancelable: true }));
      }
    } catch {}
    return dismissed;
  }

  async function selectHeadingStyleFromMenu(styleKey) {
    const styleBtn = getHeadingStyleSelect();
    if (!styleBtn) return false;

    const findVisibleStyleItem = (patternFn, excludeEl = null) => {
      const menubarEl = document.getElementById("docs-menubar");
      const items = document.querySelectorAll(".goog-menuitem, [role='menuitem'], [role='option']");
      for (const item of items) {
        if (!item || item === excludeEl) continue;
        if (menubarEl?.contains?.(item)) continue;
        if (!isStyleItemActuallyVisible(item)) continue;
        const txt = String(item.textContent || item.innerText || item.getAttribute?.("aria-label") || "").trim();
        if (/pindah\s+ke\s+tajuk|move\s+to\s+(?:next|previous)\s+heading/i.test(txt)) continue;
        if (txt && patternFn(txt)) return item;
      }
      return null;
    };

    const waitForStyleItem = async (patternFn, maxMs = 350, excludeEl = null) => {
      const start = Date.now();
      while (Date.now() - start <= maxMs) {
        const found = findVisibleStyleItem(patternFn, excludeEl);
        if (found) return found;
        await new Promise((r) => setTimeout(r, 15));
      }
      return null;
    };

    const closeDropdown = () => {
      try {
        const esc = { key: "Escape", code: "Escape", keyCode: 27, which: 27, bubbles: true, cancelable: true };
        styleBtn.dispatchEvent(new KeyboardEvent("keydown", esc));
        document.dispatchEvent(new KeyboardEvent("keydown", esc));
      } catch {}
      dismissStrayHeadingMenus();
    };

    try {
      triggerSingleMenuClick(styleBtn);
      const mainItem = await waitForStyleItem((txt) => styleMatchesTarget(txt, styleKey), 350);
      if (!mainItem) {
        closeDropdown();
        return false;
      }

      try {
        const rect = mainItem.getBoundingClientRect ? mainItem.getBoundingClientRect() : { left: 10, top: 10, width: 60, height: 20 };
        const mOpts = { bubbles: true, cancelable: true, view: root, clientX: rect.left + 10, clientY: rect.top + 8 };
        mainItem.dispatchEvent(new MouseEvent("mouseenter", mOpts));
        mainItem.dispatchEvent(new MouseEvent("mouseover", mOpts));
        mainItem.dispatchEvent(new MouseEvent("mousemove", mOpts));
      } catch {}

      const subItem = mainItem.getAttribute?.("aria-haspopup") === "true"
        ? await waitForStyleItem((txt) => /^(?:apply|terapkan)\b/i.test(txt), 180, mainItem)
        : null;

      if (subItem) {
        triggerSingleMenuClick(subItem);
      } else {
        triggerSingleMenuClick(mainItem);
      }
      await new Promise((r) => setTimeout(r, 15));
      return true;
    } finally {
      closeDropdown();
    }
  }

  async function applyParagraphStyle(styleLevel = 0, target = null, iframe = null, state = {}) {
    const raw = String(styleLevel ?? 0).trim().toLowerCase();
    const styleKey = raw === "title" ? "title" : Math.max(0, Math.min(6, parseInt(raw, 10) || 0));

    const styleBtn = getHeadingStyleSelect();
    if (styleKey !== "title") {
      applyHeading(styleKey, target);
      if (styleBtn && !styleMatchesTarget(getCurrentParagraphStyleLabel(), styleKey)) {
        await new Promise((r) => setTimeout(r, 12));
      }
    }

    if (styleBtn && !styleMatchesTarget(getCurrentParagraphStyleLabel(), styleKey)) {
      await selectHeadingStyleFromMenu(styleKey);
    }
    dismissStrayHeadingMenus();

    // Reset typography caches so exact thesis font/size/bold/alignment are re-applied cleanly
    state.currentFontSize = null;
    state.currentBold = null;
    state.currentAlign = null;
    state.currentHeadingStyle = styleKey;
    getBridge()?.focusEditor();
    return true;
  }

  async function insertPageBreak(target = null, iframe = null) {
    const bridge = getBridge();
    let driverAttempted = false;
    if (root.GTyipeDocsUiDriver && typeof root.GTyipeDocsUiDriver.insertPageBreak === "function") {
      driverAttempted = true;
      try {
        const driverRes = await root.GTyipeDocsUiDriver.insertPageBreak();
        if (driverRes && driverRes.success) {
          await new Promise((r) => setTimeout(r, 60));
          bridge?.focusEditor();
          return true;
        }
      } catch {}
    }

    const insertMenu = !driverAttempted && (document.getElementById("docs-insert-menu") ||
      document.querySelector("#docs-insert-menu, [aria-label='Insert'], [aria-label='Sisipkan']"));
    if (insertMenu) {
      try {
        triggerSingleMenuClick(insertMenu);
        const isMenuItemVisible = (item) => {
          try {
            const st = root.getComputedStyle ? root.getComputedStyle(item) : item.style;
            if (st && (st.display === "none" || st.visibility === "hidden")) return false;
            const r = item.getBoundingClientRect ? item.getBoundingClientRect() : null;
            return !r || r.width > 0 || r.height > 0;
          } catch {
            return true;
          }
        };
        const findMenuItem = (re, filterOpts = {}) => {
          const items = document.querySelectorAll(".goog-menuitem, [role='menuitem'], [role='option']");
          for (const item of items) {
            if (!isMenuItemVisible(item)) continue;
            if (filterOpts.excludeItem && item === filterOpts.excludeItem) continue;
            if (filterOpts.requireLeaf && item.getAttribute?.("aria-haspopup") === "true") continue;
            if (filterOpts.excludeContainer && item.closest?.("[role='menu'], .goog-menu") === filterOpts.excludeContainer) continue;
            const txt = (item.textContent || item.innerText || item.getAttribute("aria-label") || "").trim();
            if (re.test(txt)) return item;
          }
          return null;
        };
        const waitMenu = async (re, maxMs = 600, filterOpts = {}) => {
          const start = Date.now();
          while (Date.now() - start <= maxMs) {
            const m = findMenuItem(re, filterOpts);
            if (m) return m;
            await new Promise((r) => setTimeout(r, 20));
          }
          return null;
        };

        const breakMenu = await waitMenu(/^(?:break|pemisah|batas(?:\s+halaman)?|jeda)\b|\b(?:break|pemisah|batas\s+halaman)\b/i, 600);
        if (breakMenu) {
          const parentMenuContainer = breakMenu.closest?.("[role='menu'], .goog-menu") || null;
          try {
            const rect = breakMenu.getBoundingClientRect ? breakMenu.getBoundingClientRect() : { left: 10, top: 10, width: 40, height: 20 };
            const mOpts = { bubbles: true, cancelable: true, view: root, clientX: rect.left + 10, clientY: rect.top + 8 };
            breakMenu.dispatchEvent(new MouseEvent("mouseenter", mOpts));
            breakMenu.dispatchEvent(new MouseEvent("mouseover", mOpts));
            breakMenu.dispatchEvent(new MouseEvent("mousemove", mOpts));
            const rightOpts = { key: "ArrowRight", code: "ArrowRight", keyCode: 39, which: 39, bubbles: true, cancelable: true };
            breakMenu.dispatchEvent(new KeyboardEvent("keydown", rightOpts));
            breakMenu.dispatchEvent(new KeyboardEvent("keyup", rightOpts));
          } catch {}

          const leafFilter = { excludeItem: breakMenu, requireLeaf: true, excludeContainer: parentMenuContainer };
          let pageBreakItem = await waitMenu(/page\s*break|pemisah\s*halaman|batas\s*halaman|halaman\s*baru/i, 350, leafFilter);
          if (!pageBreakItem) {
            triggerSingleMenuClick(breakMenu);
            pageBreakItem = await waitMenu(/page\s*break|pemisah\s*halaman|batas\s*halaman|halaman\s*baru/i, 400, leafFilter);
          }
          if (pageBreakItem) {
            triggerSingleMenuClick(pageBreakItem);
            await new Promise((r) => setTimeout(r, 60));
            bridge?.focusEditor();
            return true;
          }
        }
        try {
          const escOpts = { key: "Escape", code: "Escape", keyCode: 27, which: 27, bubbles: true, cancelable: true };
          insertMenu.dispatchEvent(new KeyboardEvent("keydown", escOpts));
          document.dispatchEvent(new KeyboardEvent("keydown", escOpts));
        } catch {}
        await new Promise((r) => setTimeout(r, 20));
      } catch {}
    }

    let tgt = target;
    let ifr = iframe;
    if (!tgt || !tgt.isConnected) {
      bridge?.focusEditor();
      tgt = bridge?.getEditorTarget();
      ifr = bridge?.getEditorIframe();
    }
    const dispatchTarget = tgt || ifr?.contentDocument?.body || ifr?.contentDocument;
    if (!dispatchTarget) return false;

    const opts = { key: "Enter", code: "Enter", keyCode: 13, which: 13, ctrlKey: true, bubbles: true, cancelable: true, composed: true };
    try {
      dispatchTarget.dispatchEvent(new KeyboardEvent("keydown", opts));
      dispatchTarget.dispatchEvent(new KeyboardEvent("keyup", opts));
      return true;
    } catch {
      return false;
    }
  }

  function getListButton(listType) {
    if (listType === "numbered") {
      return document.getElementById("numberedListButton") ||
        document.querySelector("#numberedListButton, [aria-label*='Numbered list'], [aria-label*='Daftar bernomor'], [aria-label*='Daftar berangka']");
    }
    return document.getElementById("bulletedListButton") ||
      document.querySelector("#bulletedListButton, [aria-label*='Bulleted list'], [aria-label*='Daftar berpoin'], [aria-label*='Daftar berbutir']");
  }

  function isButtonPressed(btn) {
    if (!btn) return false;
    const ariaPressed = btn.getAttribute?.("aria-pressed");
    if (ariaPressed !== null && ariaPressed !== undefined) return ariaPressed === "true";
    const ariaChecked = btn.getAttribute?.("aria-checked");
    if (ariaChecked !== null && ariaChecked !== undefined) return ariaChecked === "true";
    return Boolean(
      btn.classList?.contains?.("goog-toolbar-button-checked") ||
      btn.classList?.contains?.("docs-material-button-checked")
    );
  }

  function isListActive(listType = "numbered") {
    try {
      return isButtonPressed(getListButton(listType));
    } catch {
      return false;
    }
  }

  async function exitActiveList(target = null, iframe = null) {
    let exited = false;
    for (const type of ["numbered", "bullet"]) {
      const btn = getListButton(type);
      if (!isButtonPressed(btn)) continue;
      triggerSingleMenuClick(btn);
      if (isButtonPressed(btn) && typeof btn.click === "function") {
        try { btn.click(); } catch {}
      }
      if (isButtonPressed(btn)) {
        const tgt = target || getBridge()?.getEditorTarget();
        if (tgt) {
          const isNum = type === "numbered";
          const payload = {
            key: isNum ? "7" : "8",
            code: isNum ? "Digit7" : "Digit8",
            keyCode: isNum ? 55 : 56,
            which: isNum ? 55 : 56,
            ctrlKey: true,
            shiftKey: true,
            bubbles: true,
            cancelable: true,
            composed: true
          };
          try {
            tgt.dispatchEvent(new KeyboardEvent("keydown", payload));
            tgt.dispatchEvent(new KeyboardEvent("keyup", payload));
          } catch {}
        }
      }
      exited = true;
    }
    if (exited) {
      getBridge()?.focusEditor();
    }
    return exited;
  }

  return {
    clickElement,
    triggerSingleMenuClick,
    isBoldActive,
    setBold,
    isListActive,
    exitActiveList,
    getActualFontSize,
    setDirectFontSizeInput,
    sendFontStepShortcut,
    changeFontSize,
    calibrateTo12,
    stepFontSize,
    applyAlignment,
    dismissSpellPopup,
    dismissStrayHeadingMenus,
    applyHeading,
    isParagraphHeadingActive,
    applyParagraphStyle,
    insertPageBreak
  };
});
