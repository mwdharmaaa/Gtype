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

  function setCheckboxState(el, targetChecked) {
    if (!el) return;
    const isChecked = el.getAttribute("aria-checked") === "true" || el.checked === true || el.classList?.contains("goog-checkbox-checked");
    if (Boolean(isChecked) !== Boolean(targetChecked)) {
      dom().clickElement(el);
    }
  }

  async function configurePageNumbersDialog(dialog, { position, showOnFirstPage, startAt }) {
    const h = dom();
    const posRe = position === "header" ? /\bheader\b|\batas\b/i : /\bfooter\b|\bbawah\b/i;
    const radios = dialog.querySelectorAll("[role='radio'], input[type='radio'], [role='option'], label");
    for (const r of radios) {
      const txt = [r.textContent, r.getAttribute?.("aria-label")].filter(Boolean).join(" ");
      if (posRe.test(txt)) { h.clickElement(r); break; }
    }

    const firstCb = Array.from(dialog.querySelectorAll("[role='checkbox'], input[type='checkbox']")).find((cb) => {
      const txt = [cb.textContent, cb.getAttribute?.("aria-label")].filter(Boolean).join(" ");
      return /first\s*page|halaman\s*pertama/i.test(txt) || cb;
    }) || dialog.querySelector("[role='checkbox'], input[type='checkbox']");
    setCheckboxState(firstCb, showOnFirstPage);

    const startRadio = Array.from(radios).find((r) => /start\s*at|mulai\s*dari/i.test([r.textContent, r.getAttribute?.("aria-label")].join(" ")));
    if (startRadio) h.clickElement(startRadio);

    const startInput = Array.from(dialog.querySelectorAll("input[type='text'], input[type='number'], input:not([type])"))
      .find((inp) => inp.type !== "radio" && inp.type !== "checkbox");
    if (startInput) h.setInputValue(startInput, startAt);

    await h.wait(40);
    const applyBtn = h.queryFirst(["[name='ok']", ".goog-buttonset-default"], dialog) ||
      Array.from(dialog.querySelectorAll("button, [role='button']")).find((b) => /^(?:apply|terapkan|ok|oke)$/i.test((b.textContent || "").trim()));
    if (!applyBtn) return false;
    h.clickElement(applyBtn);
    await h.wait(100);
    return true;
  }

  async function alignAndExitHeaderFooter(alignment, position = "footer") {
    const h = dom();
    if (alignment && root.GTyipeTypographyFormatter) {
      const area = h.queryFirst(position === "header" ? ".kix-page-header" : ".kix-page-footer");
      if (area) {
        area.dispatchEvent(new MouseEvent("dblclick", { bubbles: true, cancelable: true, view: root }));
        await h.wait(40);
      }
      h.selectAllDocument();
      await root.GTyipeTypographyFormatter.setAlignment({ alignment, scope: "selection" });
      await h.wait(40);
    }
    root.AutoTyper?.focusEditor?.();
    h.dispatchEditorShortcut("Escape", "Escape", 27);
    await h.wait(40);
    if (root.CursorNavigator?.exitHeaderFooterIfActive) {
      await root.CursorNavigator.exitHeaderFooterIfActive();
    } else {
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
    if (typeof chrome === "undefined" || !chrome.runtime?.sendMessage) return null;
    try {
      return await new Promise((resolve) => {
        chrome.runtime.sendMessage({ type: "EXECUTE_MAIN_UI_ACTION", action: "menu_search", target: { query } }, (res) => resolve(res || null));
      });
    } catch {
      return null;
    }
  }

  async function insertPageNumbers({ position = "footer", alignment, showOnFirstPage = true, startAt = 1 }) {
    const h = dom();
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
        const dialog = await h.waitForElement([".docs-pagenumbers-dialog", "[role='dialog']"], 1000);
        if (dialog) {
          const ok = await configurePageNumbersDialog(dialog, { position, showOnFirstPage, startAt });
          if (!ok) return { success: false, error: "Apply button not found in Page numbers dialog." };
          await alignAndExitHeaderFooter(alignment, position);
          return { success: true };
        }
        await alignAndExitHeaderFooter(alignment, position);
        return { success: true };
      }
      return { success: false, error: "Insert > Page numbers menu not found." };
    }

    const moreOpts = await h.waitForMenuItem([/more\s*options/i, /opsi\s*lainnya/i], 900);
    if (moreOpts) {
      h.clickElement(moreOpts);
      const dialog = await h.waitForElement([".docs-pagenumbers-dialog", "[role='dialog']"], 1200);
      if (!dialog) return { success: false, error: "Page numbers dialog did not open." };
      const ok = await configurePageNumbersDialog(dialog, { position, showOnFirstPage, startAt });
      if (!ok) return { success: false, error: "Apply button not found in Page numbers dialog." };
    } else {
      const presetRe = position === "header" ? /top|atas|header/i : /bottom|bawah|footer/i;
      const presetTile = await h.waitForMenuItem([presetRe], 800);
      if (!presetTile) return { success: false, error: "Page number preset option not found." };
      h.clickElement(presetTile);
      await h.wait(100);
    }

    await alignAndExitHeaderFooter(alignment, position);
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
