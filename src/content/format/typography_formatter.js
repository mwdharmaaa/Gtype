(function initTypographyFormatter(root) {
  const dom = () => root.GTyipeDomHelpers;

  function maybeSelectScope(scope) {
    if (scope === "document") {
      dom().selectAllDocument();
    } else {
      root.AutoTyper?.focusEditor?.();
    }
  }

  async function setFontFamily({ fontFamily, scope = "document" }) {
    const h = dom();
    maybeSelectScope(scope);
    const btn = h.queryFirst([
      "#docs-font-family",
      "#fontFamilySelect",
      ".docs-font-family-select",
      "[aria-label*='Jenis font']",
      "[aria-label*='Font:']",
      "[aria-label*='Font']"
    ]);
    if (!btn) {
      if (root.GTyipeDocsUiDriver?.searchMenuAndRun) {
        const sr = await root.GTyipeDocsUiDriver.searchMenuAndRun(fontFamily);
        if (sr?.success) return { success: true, method: "menu_search" };
      }
      return { success: false, error: "Font family toolbar control not found." };
    }

    h.clickMenuToggle(btn);
    const exact = new RegExp(`^\\s*${fontFamily.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*$`, "i");
    const partial = new RegExp(fontFamily.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    const item = await h.waitForMenuItem([exact, partial], 1200);
    if (!item) {
      h.dispatchEditorShortcut("Escape", "Escape", 27);
      if (root.GTyipeDocsUiDriver?.searchMenuAndRun) {
        const sr = await root.GTyipeDocsUiDriver.searchMenuAndRun(fontFamily);
        if (sr?.success) return { success: true, method: "menu_search" };
      }
      return { success: false, error: `Font "${fontFamily}" not found in menu.` };
    }

    h.clickElement(item);
    await h.wait(60);
    root.AutoTyper?.focusEditor?.();
    return { success: true };
  }

  async function setFontSize({ fontSize, scope = "document" }) {
    maybeSelectScope(scope);
    if (root.AutoTyper && typeof root.AutoTyper.changeFontSize === "function") {
      root.AutoTyper.currentFontSize = null;
      await root.AutoTyper.changeFontSize(fontSize);
      return { success: true };
    }
    const input = dom().queryFirst(["#fontSizeInputElement", "#fontSizeSelect input"]);
    if (!input) return { success: false, error: "Font size input not found." };
    dom().setInputValue(input, fontSize);
    return { success: true };
  }

  async function setAlignment({ alignment, scope = "document" }) {
    maybeSelectScope(scope);
    if (alignment !== "right" && root.AutoTyper && typeof root.AutoTyper.applyAlignment === "function") {
      root.AutoTyper.currentAlign = null;
      root.AutoTyper.applyAlignment(alignment);
      return { success: true };
    }
    const map = {
      left: { key: "L", code: "KeyL", kc: 76, sel: ["#alignLeft", "[aria-label*='Rata kiri']", "[aria-label*='Left align']"] },
      center: { key: "E", code: "KeyE", kc: 69, sel: ["#alignCenter", "[aria-label*='Rata tengah']", "[aria-label*='Center align']"] },
      right: { key: "R", code: "KeyR", kc: 82, sel: ["#alignRight", "[aria-label*='Rata kanan']", "[aria-label*='Right align']"] },
      justify: { key: "J", code: "KeyJ", kc: 74, sel: ["#alignJustify", "[aria-label*='Rata kanan kiri']", "[aria-label*='Justify']"] }
    }[alignment];
    if (!map) return { success: false, error: `Unsupported alignment: ${alignment}` };

    const btn = dom().queryFirst(map.sel);
    if (btn) dom().clickElement(btn);
    dom().dispatchEditorShortcut(map.key, map.code, map.kc, { ctrlKey: true, shiftKey: true });
    return { success: true };
  }

  async function setLineSpacing({ lineSpacing, scope = "document" }) {
    const h = dom();
    maybeSelectScope(scope);
    const btn = h.queryFirst(["#lineSpacingMenuButton", "[aria-label*='Jarak antarbaris']", "[aria-label*='Line & paragraph spacing']"]);
    if (!btn) return { success: false, error: "Line spacing toolbar button not found." };

    h.clickMenuToggle(btn);
    const patternsByVal = {
      1: [/^(?:1(?:[.,]0)?|single|tunggal)\b/i],
      1.15: [/1[.,]15/i],
      1.5: [/1[.,]5/i],
      2: [/^(?:2(?:[.,]0)?|double|ganda)\b/i, /ganda|double/i]
    };
    const item = await h.waitForMenuItem(patternsByVal[lineSpacing] || [/1[.,]5/i], 1200);
    if (!item) return { success: false, error: `Line spacing ${lineSpacing} option not found.` };

    h.clickElement(item);
    await h.wait(60);
    return { success: true };
  }

  async function setTextStyle(action) {
    const h = dom();
    maybeSelectScope(action.scope || "document");
    if (action.bold !== undefined && root.AutoTyper?.setBold) {
      await root.AutoTyper.setBold(action.bold);
    }
    const toggleStyle = (flag, sel, key, code, kc) => {
      if (flag === undefined) return;
      const btn = h.queryFirst(sel);
      const active = btn ? (btn.getAttribute("aria-pressed") === "true" || btn.classList.contains("goog-toolbar-button-checked")) : null;
      if (btn && active !== flag) {
        h.clickMenuToggle(btn);
      } else if (!btn) {
        h.dispatchEditorShortcut(key, code, kc, { ctrlKey: true });
      }
    };
    toggleStyle(action.italic, ["#italicButton", "[aria-label*='Miring']", "[aria-label*='Italic']"], "i", "KeyI", 73);
    toggleStyle(action.underline, ["#underlineButton", "[aria-label*='Garis bawah']", "[aria-label*='Underline']"], "u", "KeyU", 85);
    if (action.strikethrough) h.dispatchEditorShortcut("5", "Digit5", 53, { altKey: true, shiftKey: true });
    if ((action.textColor || action.highlightColor) && root.GTyipeAdvancedLayoutFormatter?.applyTextColors) {
      await root.GTyipeAdvancedLayoutFormatter.applyTextColors(action);
    }
    return { success: true };
  }

  async function setHeading({ level, scope = "current" }) {
    maybeSelectScope(scope);
    if (root.AutoTyper?.applyParagraphStyle) {
      await root.AutoTyper.applyParagraphStyle(level);
      return { success: true };
    }
    if (root.AutoTyper?.applyHeading) {
      root.AutoTyper.applyHeading(level);
      return { success: true };
    }
    const kc = 48 + level;
    dom().dispatchEditorShortcut(String(level), level === 0 ? "Digit0" : `Digit${level}`, kc, { ctrlKey: true, altKey: true });
    return { success: true };
  }

  async function setIndentation({ mode, scope = "current" }) {
    maybeSelectScope(scope);
    const h = dom();
    if (mode === "decrease") h.dispatchEditorShortcut("[", "BracketLeft", 219, { ctrlKey: true });
    else h.dispatchEditorShortcut("]", "BracketRight", 221, { ctrlKey: true });
    return { success: true };
  }

  async function clearFormatting({ scope = "document" }) {
    maybeSelectScope(scope);
    const btn = dom().queryFirst(["#clearFormattingButton", "[aria-label*='Hapus pemformatan']", "[aria-label*='Clear formatting']"]);
    if (btn) dom().clickElement(btn);
    else dom().dispatchEditorShortcut("\\", "Backslash", 220, { ctrlKey: true });
    return { success: true };
  }

  root.GTyipeTypographyFormatter = {
    setFontFamily,
    setFontSize,
    setAlignment,
    setLineSpacing,
    setTextStyle,
    setHeading,
    setIndentation,
    clearFormatting
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
