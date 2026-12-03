(function initPageNumberFormatter(root) {
  const dom = () => root.GTyipeDomHelpers;

  function hoverAndClick(el) {
    if (!el) return false;
    if (root.GTyipeDocsUiDriver?.hoverElement) {
      root.GTyipeDocsUiDriver.hoverElement(el, { openSubmenu: true });
    } else {
      try {
        const opts = { bubbles: true, cancelable: true, view: root };
        el.dispatchEvent(new MouseEvent("mouseenter", opts));
        el.dispatchEvent(new MouseEvent("mouseover", opts));
        el.dispatchEvent(new MouseEvent("mousemove", opts));
        const rightOpts = { key: "ArrowRight", code: "ArrowRight", keyCode: 39, which: 39, bubbles: true, cancelable: true };
        el.dispatchEvent(new KeyboardEvent("keydown", rightOpts));
        el.dispatchEvent(new KeyboardEvent("keyup", rightOpts));
      } catch {}
    }
    if (el.getAttribute?.("aria-haspopup") === "true") return true;
    return dom().clickMenuToggle(el);
  }

  async function openInsertSubmenu(itemPatterns, parentSubmenuPatterns = []) {
    const h = dom();
    const insertMenu = h.queryFirst(["#docs-insert-menu", "[aria-label='Insert']", "[aria-label='Sisipkan']"]);
    if (!insertMenu) return false;
    h.clickMenuToggle(insertMenu);
    let item = await h.waitForMenuItem(itemPatterns, 700);
    if (!item && parentSubmenuPatterns.length > 0) {
      const parentItem = await h.waitForMenuItem(parentSubmenuPatterns, 500);
      if (parentItem) {
        hoverAndClick(parentItem);
        await h.wait(80);
        item = await h.waitForMenuItem(itemPatterns, 800);
      }
    }
    if (!item) {
      h.dispatchEditorShortcut("Escape", "Escape", 27);
      await h.wait(20);
      return false;
    }
    hoverAndClick(item);
    await h.wait(90);
    return true;
  }

  function normalizeLabelText(val) {
    return String(val || "").replace(/[\u200B-\u200D\uFEFF]/g, "").replace(/\s+/g, " ").trim();
  }

  function getControlLabelText(el, dialog) {
    const parts = [el.textContent, el.getAttribute?.("aria-label")];
    const labelledBy = el.getAttribute?.("aria-labelledby");
    if (labelledBy && typeof document.getElementById === "function") {
      for (const id of labelledBy.split(/\s+/).filter(Boolean)) {
        const ref = document.getElementById(id);
        if (ref?.textContent) parts.push(ref.textContent);
      }
    }
    if (el.id) {
      const labels = Array.from((dialog || document).querySelectorAll?.("label") || []);
      const assoc = labels.find((l) => l.getAttribute?.("for") === el.id) || null;
      if (assoc?.textContent) parts.push(assoc.textContent);
    }
    const direct = normalizeLabelText(parts.filter(Boolean).join(" "));
    if (direct) return direct;
    if (typeof el.closest === "function") {
      try {
        const wrap = el.closest("label, [class*='FormField']");
        if (wrap?.textContent) return normalizeLabelText(wrap.textContent);
      } catch {}
    }
    return "";
  }

  function setCheckboxState(el, targetChecked) {
    if (!el) return;
    const isChecked = el.getAttribute?.("aria-checked") === "true" || el.checked === true || el.classList?.contains?.("goog-checkbox-checked");
    if (Boolean(isChecked) !== Boolean(targetChecked)) {
      dom().clickElement(el);
    }
  }

  function isPageNumbersDialog(el) {
    if (el.classList?.contains?.("docs-pagenumbers-dialog")) return true;
    const txt = normalizeLabelText(el.textContent);
    return /page\s*numbers?|nomor\s*halaman|show\s*on\s*first\s*page|tampilkan\s*di\s*halaman\s*pertama|start\s*at|dimulai\s*dari|mulai\s*dari/i.test(txt);
  }

  async function waitForPageNumbersDialog(h, timeoutMs = 1500) {
    const dialogSelectors = [".docs-pagenumbers-dialog", "[role='dialog']", "[aria-modal='true']", "[class*='WizDialog']"];
    const matched = await h.waitForElement(dialogSelectors, timeoutMs, document, isPageNumbersDialog);
    return matched || h.queryFirstVisible([".docs-pagenumbers-dialog", "[role='dialog']", "[aria-modal='true']"]);
  }

  async function configurePageNumbersDialog(dialog, { position, showOnFirstPage, startAt }) {
    const h = dom();
    const posRe = position === "header" ? /\bheader\b|\batas\b/i : /\bfooter\b|\bbawah\b/i;
    const radioControls = Array.from(dialog.querySelectorAll("[role='radio'], input[type='radio']") || []);
    const fallbackLabels = Array.from(dialog.querySelectorAll("[role='option'], label") || []);
    const posTarget = radioControls.find((r) => posRe.test(getControlLabelText(r, dialog)))
      || fallbackLabels.find((l) => {
        const txt = getControlLabelText(l, dialog);
        return txt.length <= 45 && posRe.test(txt);
      });
    if (posTarget) {
      h.clickElement(posTarget);
    }

    const checkboxes = Array.from(dialog.querySelectorAll("[role='checkbox'], input[type='checkbox']") || []);
    const firstCb = checkboxes.find((cb) => /first\s*page|halaman\s*pertama/i.test(getControlLabelText(cb, dialog)))
      || checkboxes[0]
      || null;
    setCheckboxState(firstCb, showOnFirstPage);

    const startRadio = [...radioControls, ...fallbackLabels].find((r) =>
      /(?:start\s*at|(?:di)?mulai\s*dari)/i.test(getControlLabelText(r, dialog))
    );
    if (startRadio && startRadio.getAttribute?.("aria-checked") !== "true" && startRadio.checked !== true) {
      h.clickElement(startRadio);
      await h.wait(25);
    }

    const startInput = Array.from(dialog.querySelectorAll("input[type='text'], input[type='number'], input:not([type])") || [])
      .find((inp) => inp.type !== "radio" && inp.type !== "checkbox");
    if (startInput && startAt !== undefined && startAt !== null) {
      const numStart = Number(startAt);
      // In Google Docs, "Start at" assigns the number to Page 1 even when Page 1 is hidden;
      // writing 0 makes Page 2 display 1 when "Show on first page" is unchecked.
      const docsStartAt = (!showOnFirstPage && numStart === 1) ? 0 : numStart;
      h.setInputValue(startInput, docsStartAt);
    }

    await h.wait(40);
    const applyBtn = Array.from(dialog.querySelectorAll("button, [role='button']") || []).find((b) =>
      h.isVisible(b) && (
        /^(?:apply|terapkan|ok|oke)$/i.test(normalizeLabelText(b.textContent)) ||
        /^(?:apply|terapkan|ok|oke)$/i.test(normalizeLabelText(b.getAttribute?.("aria-label")))
      )
    ) || h.queryFirstVisible(["[name='ok']", ".goog-buttonset-default", "button[type='submit']"], dialog);
    if (!applyBtn) return false;
    h.clickElement(applyBtn);
    await h.wait(120);
    return true;
  }

  async function alignAndExitHeaderFooter(alignment, position = "footer") {
    const h = dom();
    const area = h.queryFirst(position === "header" ? ".kix-page-header" : ".kix-page-footer");
    const activeBar = root.CursorNavigator?.findVisibleHeaderFooterBar?.();
    if (alignment && root.GTyipeTypographyFormatter && (area || activeBar)) {
      if (area) {
        area.dispatchEvent(new MouseEvent("dblclick", { bubbles: true, cancelable: true, view: root }));
        await h.wait(40);
      }
      h.selectAllDocument();
      await root.GTyipeTypographyFormatter.setAlignment({ alignment, scope: "selection" });
      await h.wait(40);
    }
    root.AutoTyper?.focusEditor?.();
    if (area || activeBar) {
      h.dispatchEditorShortcut("Escape", "Escape", 27);
      await h.wait(40);
    }
    if (root.CursorNavigator?.exitHeaderFooterIfActive) {
      await root.CursorNavigator.exitHeaderFooterIfActive();
    } else if (area) {
      const wrapper = h.queryFirst(".kix-page-content-wrapper");
      if (wrapper && !root.AutoTyper?.isHeaderOrFooterNode?.(wrapper)) {
        wrapper.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, view: root }));
        wrapper.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, cancelable: true, view: root }));
        wrapper.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, view: root }));
      }
    }
    await h.wait(40);
  }

  async function tryMainWorldMenuSearch(query) {
    if (typeof chrome === "undefined" || !chrome.runtime?.id || !chrome.runtime?.sendMessage) return null;
    try {
      return await new Promise((resolve) => {
        chrome.runtime.sendMessage(
          { type: "EXECUTE_MAIN_UI_ACTION", action: "menu_search", target: { query } },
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

  async function applyFirstPageRomanNumeral({ position = "footer", alignment = "center", romanValue = "i" }) {
    const h = dom();
    const token = /^[ivxlcdm]{1,6}$/i.test(String(romanValue || "").trim()) ? String(romanValue).trim() : "i";
    const editor = document.querySelector?.(".kix-appview-editor");
    if (editor && typeof editor.scrollTop === "number") {
      editor.scrollTop = 0;
    }
    if (root.CursorNavigator?.moveToTop) {
      await root.CursorNavigator.moveToTop();
    } else {
      h.dispatchEditorShortcut("Home", "Home", 36, { ctrlKey: true });
    }
    await h.wait(50);

    const areaSel = position === "header" ? ".kix-page-header" : ".kix-page-footer";
    const area = h.queryFirst(areaSel);
    if (area) {
      area.dispatchEvent(new MouseEvent("dblclick", { bubbles: true, cancelable: true, view: root }));
      await h.wait(60);
    }

    const barVisible = Boolean(root.CursorNavigator?.findVisibleHeaderFooterBar?.());
    if (!area && !barVisible) {
      const openedHf = await openInsertSubmenu([/headers?\s*(?:&|and|dan)\s*footers?/i, /header\s*(?:&|dan)\s*footer/i]);
      if (openedHf) {
        const sideRe = position === "header" ? [/^header$/i, /\bheader\b/i] : [/^footer$/i, /\bfooter\b/i];
        const sideItem = await h.waitForMenuItem(sideRe, 900);
        if (sideItem) {
          h.clickElement(sideItem);
          await h.wait(70);
        }
      }
    }

    h.selectAllDocument();
    h.dispatchEditorShortcut("Backspace", "Backspace", 8);
    if (root.AutoTyper?.typeText) {
      await root.AutoTyper.typeText(token, null, null, { allowHeaderFooter: true });
    } else {
      try {
        document.execCommand?.("insertText", false, token);
      } catch {}
    }

    if (alignment && root.GTyipeTypographyFormatter) {
      h.selectAllDocument();
      await root.GTyipeTypographyFormatter.setAlignment({ alignment, scope: "selection" });
    }
    h.dispatchEditorShortcut("Escape", "Escape", 27);
    await h.wait(40);
    if (root.CursorNavigator?.exitHeaderFooterIfActive) {
      await root.CursorNavigator.exitHeaderFooterIfActive();
    }
    root.AutoTyper?.focusEditor?.();
  }

  async function insertPageNumbers({ position = "footer", alignment, showOnFirstPage = true, startAt = 1, firstPageRoman = false, romanValue = "i" }) {
    const h = dom();
    const effectiveShowFirst = firstPageRoman ? false : showOnFirstPage;
    const opened = await openInsertSubmenu(
      [/page\s*numbers?/i, /nomor\s*halaman/i],
      [/page\s*elements?/i, /elemen\s*halaman/i, /headers?\s*(?:&|and|dan)\s*footers?/i]
    );
    if (!opened) {
      const query = document.getElementById("docs-insert-menu")?.textContent?.match(/sisipkan/i) ? "Nomor halaman" : "Page numbers";
      let searchRes = root.GTyipeDocsUiDriver?.searchMenuAndRun
        ? await root.GTyipeDocsUiDriver.searchMenuAndRun(query)
        : null;
      if (!searchRes?.success) {
        searchRes = await tryMainWorldMenuSearch(query);
      }
      if (searchRes?.success) {
        const dialog = await waitForPageNumbersDialog(h, 1200);
        if (dialog) {
          const ok = await configurePageNumbersDialog(dialog, { position, showOnFirstPage: effectiveShowFirst, startAt });
          if (!ok) return { success: false, error: "Apply button not found in Page numbers dialog." };
          await alignAndExitHeaderFooter(alignment, position);
          if (firstPageRoman) await applyFirstPageRomanNumeral({ position, alignment, romanValue });
          return { success: true };
        }
        await alignAndExitHeaderFooter(alignment, position);
        if (firstPageRoman) await applyFirstPageRomanNumeral({ position, alignment, romanValue });
        return { success: true };
      }
      return { success: false, error: "Insert > Page numbers menu not found." };
    }

    const moreOpts = await h.waitForMenuItem([/more\s*options/i, /opsi\s*lainnya/i], 900);
    if (moreOpts) {
      h.clickElement(moreOpts);
      const dialog = await waitForPageNumbersDialog(h, 1500);
      if (!dialog) return { success: false, error: "Page numbers dialog did not open." };
      const ok = await configurePageNumbersDialog(dialog, { position, showOnFirstPage: effectiveShowFirst, startAt });
      if (!ok) return { success: false, error: "Apply button not found in Page numbers dialog." };
    } else {
      const presetRe = position === "header" ? /top|atas|header/i : /bottom|bawah|footer/i;
      const presetTile = await h.waitForMenuItem([presetRe], 800);
      if (!presetTile) return { success: false, error: "Page number preset option not found." };
      h.clickElement(presetTile);
      await h.wait(100);
    }

    await alignAndExitHeaderFooter(alignment, position);
    if (firstPageRoman) {
      await applyFirstPageRomanNumeral({ position, alignment, romanValue });
    }
    return { success: true };
  }

  async function removePageNumbers({ position = "both" }) {
    const h = dom();
    const targets = position === "both" ? ["header", "footer"] : [position];
    for (const side of targets) {
      const sel = side === "header" ? ".kix-page-header" : ".kix-page-footer";
      const area = h.queryFirst(sel);
      if (!area) continue;
      area.dispatchEvent(new MouseEvent("dblclick", { bubbles: true, cancelable: true, view: root }));
      await h.wait(60);
      const removeOpt = h.findMenuItem([/remove\s*(?:header|footer)/i, /hapus\s*(?:header|footer)/i]);
      if (removeOpt) {
        h.clickElement(removeOpt);
      } else {
        h.selectAllDocument();
        h.dispatchEditorShortcut("Backspace", "Backspace", 8);
      }
      h.dispatchEditorShortcut("Escape", "Escape", 27);
      await h.wait(40);
    }
    return { success: true };
  }

  async function insertBreak({ breakType = "page" }) {
    const h = dom();
    if (breakType === "page") {
      if (root.GTyipeDocsUiDriver?.insertPageBreak) {
        const driverRes = await root.GTyipeDocsUiDriver.insertPageBreak();
        if (driverRes?.success) {
          root.AutoTyper?.focusEditor?.();
          return { success: true, method: driverRes.method || "docs_ui_driver" };
        }
      }
      root.AutoTyper?.focusEditor?.();
      h.dispatchEditorShortcut("Enter", "Enter", 13, { ctrlKey: true });
      return { success: true, method: "shortcut" };
    }
    const opened = await openInsertSubmenu([/^break$/i, /^pemisah$/i, /^batas(?:\s+halaman)?$/i, /\bbreak\b|\bpemisah\b|\bbatas\s+halaman\b/i]);
    if (!opened) return { success: false, error: "Insert > Break menu not found." };
    const re = breakType === "section_continuous"
      ? [/continuous|berkelanjutan/i]
      : [/next\s*page|halaman\s*berikutnya/i, /section\s*break|pemisah\s*bagian/i];
    const item = await h.waitForMenuItem(re, 900);
    if (!item) return { success: false, error: `Break option "${breakType}" not found.` };
    h.clickElement(item);
    await h.wait(60);
    return { success: true };
  }

  root.GTyipePageNumberFormatter = { insertPageNumbers, removePageNumbers, insertBreak };
})(typeof globalThis !== "undefined" ? globalThis : this);
