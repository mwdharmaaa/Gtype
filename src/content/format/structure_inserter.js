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
    // Inside Docs tables, send Tab keydown/keyup only (never inject literal "\t" via execCommand)
    h.dispatchEditorShortcut("Tab", "Tab", 9);
  }

  function escapeHtml(val) {
    return String(val ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function buildTablePayload(rows, cols, headers, data) {
    const cellStyle = "border:1px solid #000;padding:4px 8px;vertical-align:top;";
    const thStyle = `${cellStyle}font-weight:bold;text-align:center;`;
    const htmlParts = [`<table style="border-collapse:collapse;width:100%;font-family:'Times New Roman',serif;font-size:12pt;">`];
    const plainRows = [];

    if (Array.isArray(headers) && headers.length > 0) {
      const hdrCells = Array.from({ length: cols }, (_, c) => headers[c] ?? "");
      htmlParts.push(`<thead><tr>${hdrCells.map((v) => `<th style="${thStyle}">${escapeHtml(v)}</th>`).join("")}</tr></thead>`);
      plainRows.push(hdrCells.map((v) => String(v ?? "")).join("\t"));
    }

    const bodyRowsCount = Math.max(0, rows - (Array.isArray(headers) && headers.length > 0 ? 1 : 0));
    const dataRows = Array.isArray(data) ? data : [];
    const totalBodyRows = Math.max(bodyRowsCount, dataRows.length);
    if (totalBodyRows > 0) {
      htmlParts.push("<tbody>");
      for (let r = 0; r < totalBodyRows && (plainRows.length < rows); r++) {
        const rowCells = Array.from({ length: cols }, (_, c) => dataRows[r]?.[c] ?? "");
        htmlParts.push(`<tr>${rowCells.map((v) => `<td style="${cellStyle}">${escapeHtml(v)}</td>`).join("")}</tr>`);
        plainRows.push(rowCells.map((v) => String(v ?? "")).join("\t"));
      }
      htmlParts.push("</tbody>");
    }

    htmlParts.push("</table><p><br></p>");
    return { html: htmlParts.join(""), plain: plainRows.join("\n") };
  }

  function tryPasteHtmlTable(rows, cols, headers, data) {
    if (typeof root.ClipboardEvent !== "function" || typeof root.DataTransfer !== "function") {
      return false;
    }
    const ifr = root.AutoTyper?.getEditorIframe?.() || document.querySelector?.(".docs-texteventtarget-iframe");
    const tgt = root.AutoTyper?.getEditorTarget?.() ||
      ifr?.contentDocument?.querySelector?.("[contenteditable='true']") ||
      ifr?.contentDocument?.body;
    if (!ifr || !tgt || typeof tgt.dispatchEvent !== "function") {
      return false;
    }
    try {
      root.AutoTyper?.focusEditor?.();
      const { html, plain } = buildTablePayload(rows, cols, headers, data);
      const dt = new root.DataTransfer();
      dt.setData("text/html", html);
      dt.setData("text/plain", plain);
      const pasteEvt = new root.ClipboardEvent("paste", {
        clipboardData: dt,
        bubbles: true,
        cancelable: true,
        composed: true
      });
      // Google Docs Kix calls preventDefault() (dispatchEvent returns false) when it handles paste
      return tgt.dispatchEvent(pasteEvt) === false;
    } catch {
      return false;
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

    root.AutoTyper?.focusEditor?.();
    const totalRows = Math.min(rows, allRows.length);
    for (let r = 0; r < totalRows; r++) {
      for (let c = 0; c < cols; c++) {
        const val = allRows[r]?.[c] ?? "";
        if (val && root.AutoTyper?.typeText) {
          await root.AutoTyper.typeText(String(val));
        }
        if (!(r === totalRows - 1 && c === cols - 1)) {
          advanceTableCell(h);
          await h.wait(6);
        }
      }
      if (r < totalRows - 1) {
        await h.wait(10);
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
    const effRows = Math.min(20, Math.max(Number(rows) || 3, needRows || 1));
    const effCols = Math.min(12, Math.max(Number(cols) || 3, Array.isArray(headers) ? headers.length : 0, Array.isArray(data?.[0]) ? data[0].length : 0));

    if (tryPasteHtmlTable(effRows, effCols, headers, data)) {
      await h.wait(20);
      return { success: true, method: "html_paste" };
    }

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
    const trimmed = String(text || "").trim();
    if (/\r?\n/.test(trimmed) || trimmed.length > 80 || /[.!?]\s+[A-Z]/.test(trimmed)) {
      return {
        success: false,
        error: "DIBLOKIR (Aturan Mutlak): Slot Header/Footer hanya untuk penomoran/label halaman singkat, dilarang mengisi isi naskah."
      };
    }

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
      await root.AutoTyper.typeText(text, null, null, { allowHeaderFooter: true });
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
