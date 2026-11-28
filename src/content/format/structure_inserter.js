(function initStructureInserter(root) {
  const dom = () => root.GTyipeDomHelpers;

  function hoverAndClick(el) {
    if (!el) return false;
    if (root.GTyipeDocsUiDriver?.hoverElement) {
      return root.GTyipeDocsUiDriver.hoverElement(el, { openSubmenu: true });
    }
    try {
      const opts = { bubbles: true, cancelable: true, view: root };
      el.dispatchEvent(new MouseEvent("mouseenter", opts));
      el.dispatchEvent(new MouseEvent("mouseover", opts));
    } catch {}
    return dom().clickElement(el);
  }

  async function openInsertSubmenu(patterns) {
    const h = dom();
    const driver = root.GTyipeDocsUiDriver;
    const insertMenu = h.queryFirst(["#docs-insert-menu", "[aria-label='Insert']", "[aria-label='Sisipkan']"]);
    if (!insertMenu) return false;
    if (driver?.clickElement) driver.clickElement(insertMenu, { singleToggle: true });
    else h.clickElement(insertMenu);
    const item = await h.waitForMenuItem(patterns, 1000);
    if (!item) return false;
    hoverAndClick(item);
    await h.wait(70);
    return true;
  }

  function advanceTableCell(h) {
    if (root.AutoTyper && typeof root.AutoTyper.insertTab === "function") {
      root.AutoTyper.insertTab();
    } else {
      h.dispatchEditorShortcut("Tab", "Tab", 9);
    }
  }

  async function populateTableCells(rows, cols, headers, data) {
    const h = dom();
    const allRows = [];
    if (Array.isArray(headers) && headers.length > 0) allRows.push(headers);
    if (Array.isArray(data)) {
      for (const r of data) allRows.push(r);
    }
    if (allRows.length === 0) return;

    const totalRows = Math.min(rows, allRows.length);
    for (let r = 0; r < totalRows; r++) {
      for (let c = 0; c < cols; c++) {
        const val = allRows[r]?.[c] ?? "";
        if (val && root.AutoTyper?.typeText) {
          await root.AutoTyper.typeText(String(val));
        }
        if (!(r === totalRows - 1 && c === cols - 1)) {
          advanceTableCell(h);
        }
      }
    }
    h.dispatchEditorShortcut("ArrowDown", "ArrowDown", 40);
  }

  function findDimensionCell(rows, cols) {
    const cells = Array.from(document.querySelectorAll(".goog-dimension-picker-cell, .goog-dimension-picker-unhighlighted, [role='gridcell']"));
    const labelOf = (c) => (c.getAttribute?.("aria-label") || c.textContent || "").trim();
    const colsFirstRe = new RegExp(`(?:^|\\b)${cols}\\s*(?:kolom|col(?:umn)?s?)?\\s*[x\u00d7,by ]+\\s*${rows}(?:\\s*(?:baris|rows?))?(?:$|\\b)`, "i");
    const rowsFirstRe = new RegExp(`(?:^|\\b)${rows}\\s*[x\u00d7]\\s*${cols}(?:$|\\b)`, "i");
    return cells.find((c) => colsFirstRe.test(labelOf(c))) || cells.find((c) => rowsFirstRe.test(labelOf(c))) || null;
  }

  async function insertTable({ rows = 3, cols = 3, headers, data }) {
    const h = dom();
    const needRows = (Array.isArray(headers) && headers.length > 0 ? 1 : 0) + (Array.isArray(data) ? data.length : 0);
    const effRows = Math.max(Number(rows) || 3, needRows || 1);
    const effCols = Math.max(Number(cols) || 3, Array.isArray(headers) ? headers.length : 0, Array.isArray(data?.[0]) ? data[0].length : 0);

    const opened = await openInsertSubmenu([/^tabel$/i, /^table$/i, /\btabel\b|\btable\b/i]);
    if (!opened) {
      if (root.GTyipeDocsUiDriver?.searchMenuAndRun) {
        const sr = await root.GTyipeDocsUiDriver.searchMenuAndRun(`Tabel ${effCols}x${effRows}`);
        if (sr?.success) {
          await h.wait(80);
          await populateTableCells(effRows, effCols, headers, data);
          return { success: true, method: "menu_search" };
        }
      }
      return { success: false, error: "Insert > Table menu not found." };
    }

    const cell = findDimensionCell(effRows, effCols);
    if (cell) {
      h.clickElement(cell);
    } else {
      for (let c = 1; c < effCols; c++) h.dispatchEditorShortcut("ArrowRight", "ArrowRight", 39);
      for (let r = 1; r < effRows; r++) h.dispatchEditorShortcut("ArrowDown", "ArrowDown", 40);
      h.dispatchEditorShortcut("Enter", "Enter", 13);
    }

    await h.wait(80);
    await populateTableCells(effRows, effCols, headers, data);
    return { success: true };
  }

  async function insertTableOfContents({ style = "dotted" }) {
    const h = dom();
    const opened = await openInsertSubmenu([/table\s*of\s*contents/i, /daftar\s*isi/i]);
    if (!opened) return { success: false, error: "Insert > Table of contents menu not found." };

    const styleRe = {
      dotted: [/dotted|titik/i, /page\s*numbers|nomor\s*halaman/i],
      numbered: [/page\s*numbers|nomor\s*halaman/i, /plain/i],
      links: [/links|tautan/i, /blue/i]
    }[style] || [/dotted|page\s*numbers|nomor\s*halaman/i];

    const opt = await h.waitForMenuItem(styleRe, 900);
    if (!opt) return { success: false, error: `TOC style "${style}" option not found.` };
    h.clickElement(opt);
    await h.wait(80);
    return { success: true };
  }

  async function setHeaderFooterText({ position = "header", text = "", alignment, clearExisting = true }) {
    const h = dom();
    const opened = await openInsertSubmenu([/headers?\s*(?:&|and|dan)\s*footers?/i, /header\s*(?:&|dan)\s*footer/i]);
    const sideRe = position === "footer" ? [/^footer$/i, /\bfooter\b/i] : [/^header$/i, /\bheader\b/i];

    if (opened) {
      const item = await h.waitForMenuItem(sideRe, 900);
      if (item) h.clickElement(item);
    } else {
      const area = h.queryFirst(position === "footer" ? ".kix-page-footer" : ".kix-page-header");
      if (!area) return { success: false, error: "Header/Footer trigger not found." };
      area.dispatchEvent(new MouseEvent("dblclick", { bubbles: true, cancelable: true, view: root }));
    }

    await h.wait(80);
    if (clearExisting) {
      h.selectAllDocument();
      h.dispatchEditorShortcut("Backspace", "Backspace", 8);
    }
    if (text && root.AutoTyper?.typeText) {
      await root.AutoTyper.typeText(text);
    }
    if (alignment && root.GTyipeTypographyFormatter) {
      h.selectAllDocument();
      await root.GTyipeTypographyFormatter.setAlignment({ alignment, scope: "selection" });
    }
    h.dispatchEditorShortcut("Escape", "Escape", 27);
    await h.wait(40);
    return { success: true };
  }

  root.GTyipeStructureInserter = { insertTable, insertTableOfContents, setHeaderFooterText };
})(typeof globalThis !== "undefined" ? globalThis : this);
