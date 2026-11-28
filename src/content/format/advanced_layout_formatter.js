(function initAdvancedLayoutFormatter(root) {
  const dom = () => root.GTyipeDomHelpers;

  function maybeSelectScope(scope) {
    if (scope === "document") dom().selectAllDocument();
    else root.AutoTyper?.focusEditor?.();
  }

  function hoverAndClick(el) {
    if (!el) return false;
    try {
      const opts = { bubbles: true, cancelable: true, view: root };
      el.dispatchEvent(new MouseEvent("mouseenter", opts));
      el.dispatchEvent(new MouseEvent("mouseover", opts));
    } catch {}
    return dom().clickElement(el);
  }

  async function setIndentationOptions({ firstLineCm, hangingCm, leftCm, rightCm, scope = "document" }) {
    const h = dom();
    maybeSelectScope(scope);

    const fmtMenu = h.queryFirst(["#docs-format-menu", "[aria-label='Format']"]);
    if (!fmtMenu) return { success: false, error: "Format menu not found." };
    h.clickElement(fmtMenu);

    const alignIndent = await h.waitForMenuItem([/align\s*(?:&|and|dan)\s*indent/i, /(?:perataan|sejajarkan)\s*(?:&|dan)\s*inden/i], 900);
    if (!alignIndent) return { success: false, error: "Align & indent submenu not found." };
    hoverAndClick(alignIndent);
    await h.wait(60);

    const indentOpts = await h.waitForMenuItem([/indentation\s*options/i, /opsi\s*indentasi/i], 900);
    if (!indentOpts) return { success: false, error: "Indentation options item not found." };
    h.clickElement(indentOpts);

    const dialog = await h.waitForElement([".docs-indentation-dialog", "[role='dialog']"], 1000);
    if (!dialog) return { success: false, error: "Indentation dialog did not open." };

    const isInches = /\binch|inci\b/i.test(dialog.textContent || "") && !/\bcm\b/i.test(dialog.textContent || "");
    const toVal = (cm) => String(Number((isInches ? cm / 2.54 : cm).toFixed(2)));
    const inputs = Array.from(dialog.querySelectorAll("input[type='text'], input[type='number'], input:not([type])"));

    if (leftCm !== undefined && inputs[0]) h.setInputValue(inputs[0], toVal(leftCm));
    if (rightCm !== undefined && inputs[1]) h.setInputValue(inputs[1], toVal(rightCm));

    const specialVal = hangingCm !== undefined ? hangingCm : firstLineCm;
    if (specialVal !== undefined) {
      const dropdown = h.queryFirst([".goog-menu-button", "[aria-label*='Special']", "[aria-label*='Khusus']"], dialog);
      if (dropdown) {
        h.clickElement(dropdown);
        const re = hangingCm !== undefined ? [/hanging|menggantung/i] : [/first\s*line|baris\s*pertama/i];
        const opt = await h.waitForMenuItem(re, 700);
        if (opt) h.clickElement(opt);
      }
      if (inputs[2]) h.setInputValue(inputs[2], toVal(specialVal));
    }

    const applyBtn = h.queryFirst(["[name='ok']", ".goog-buttonset-default"], dialog) ||
      Array.from(dialog.querySelectorAll("button, [role='button']")).find((b) => /^(?:apply|terapkan|ok|oke)$/i.test((b.textContent || "").trim()));
    if (!applyBtn) return { success: false, error: "Apply button not found." };
    h.clickElement(applyBtn);
    await h.wait(60);
    return { success: true };
  }

  async function setList({ listType = "bullet", scope = "selection" }) {
    const h = dom();
    maybeSelectScope(scope);
    const isNum = listType === "numbered";
    const btn = h.queryFirst(
      isNum
        ? ["#numberedListButton", "[aria-label*='Numbered list']", "[aria-label*='Daftar bernomor']"]
        : ["#bulletedListButton", "[aria-label*='Bulleted list']", "[aria-label*='Daftar berpoin']"]
    );
    if (listType === "none") {
      if (btn && btn.getAttribute("aria-pressed") === "true") h.clickElement(btn);
      return { success: true };
    }
    if (btn) h.clickElement(btn);
    else h.dispatchEditorShortcut(isNum ? "7" : "8", isNum ? "Digit7" : "Digit8", isNum ? 55 : 56, { ctrlKey: true, shiftKey: true });
    return { success: true };
  }

  async function setParagraphSpacing({ removeBefore, removeAfter, spaceBeforePt, spaceAfterPt, scope = "document" }) {
    const h = dom();
    maybeSelectScope(scope);
    const btn = h.queryFirst(["#lineSpacingMenuButton", "[aria-label*='Jarak antarbaris']", "[aria-label*='Line & paragraph spacing']"]);
    if (!btn) return { success: false, error: "Line spacing button not found." };

    if (removeBefore || removeAfter) {
      h.clickElement(btn);
      const re = removeAfter ? [/remove\s*space\s*after|hapus\s*spasi\s*sesudah/i] : [/remove\s*space\s*before|hapus\s*spasi\s*sebelum/i];
      const item = await h.waitForMenuItem(re, 800);
      if (item) { h.clickElement(item); await h.wait(40); return { success: true }; }
    }

    if (spaceBeforePt !== undefined || spaceAfterPt !== undefined) {
      h.clickElement(btn);
      const customItem = await h.waitForMenuItem([/custom\s*spacing|spasi\s*khusus/i], 800);
      if (!customItem) return { success: false, error: "Custom spacing item not found." };
      h.clickElement(customItem);
      const dialog = await h.waitForElement(["[role='dialog']"], 900);
      if (!dialog) return { success: false, error: "Custom spacing dialog did not open." };
      const inputs = Array.from(dialog.querySelectorAll("input[type='text'], input[type='number'], input:not([type])"));
      if (spaceBeforePt !== undefined && inputs[1]) h.setInputValue(inputs[1], spaceBeforePt);
      if (spaceAfterPt !== undefined && inputs[2]) h.setInputValue(inputs[2], spaceAfterPt);
      const okBtn = h.queryFirst(["[name='ok']", ".goog-buttonset-default"], dialog);
      if (okBtn) h.clickElement(okBtn);
      await h.wait(60);
      return { success: Boolean(okBtn) };
    }
    return { success: false, error: "No paragraph spacing parameter matched." };
  }

  async function applyColorPicker(btnSelectors, hexColor) {
    const h = dom();
    const btn = h.queryFirst(btnSelectors);
    if (!btn) return false;
    h.clickElement(btn);
    await h.wait(60);
    const target = hexColor.toLowerCase();
    const cells = document.querySelectorAll(".docs-material-colorpalette-cell, [data-color]");
    for (const c of cells) {
      const val = (c.getAttribute("data-color") || c.getAttribute("aria-label") || "").toLowerCase();
      if (val.includes(target) || (target === "none" && /none|tidak\s*ada|transparent/i.test(val))) {
        h.clickElement(c);
        return true;
      }
    }
    return false;
  }

  async function applyTextColors({ textColor, highlightColor }) {
    let ok = true;
    if (textColor) {
      ok = await applyColorPicker(["#textColorButton", "[aria-label*='Text color']", "[aria-label*='Warna teks']"], textColor) && ok;
    }
    if (highlightColor) {
      ok = await applyColorPicker(["#highlightColorButton", "[aria-label*='Highlight color']", "[aria-label*='Warna sorotan']"], highlightColor) && ok;
    }
    return { success: ok };
  }

  root.GTyipeAdvancedLayoutFormatter = { setIndentationOptions, setList, setParagraphSpacing, applyTextColors };
})(typeof globalThis !== "undefined" ? globalThis : this);
