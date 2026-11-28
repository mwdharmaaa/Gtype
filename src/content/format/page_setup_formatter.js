(function initPageSetupFormatter(root) {
  const dom = () => root.GTyipeDomHelpers;

  async function openPageSetupDialog() {
    const h = dom();
    const existing = h.queryFirst([".docs-pagesetup-dialog", "[role='dialog']"]);
    if (existing && h.isVisible(existing)) return existing;

    const fileMenu = h.queryFirst(["#docs-file-menu", "[aria-label='File']", "[aria-label='Berkas']"]);
    if (!fileMenu) return null;

    h.clickElement(fileMenu);
    const setupItem = await h.waitForMenuItem([/page\s*setup/i, /penyiapan\s*halaman/i, /pengaturan\s*halaman/i], 1400);
    if (!setupItem) return null;

    h.clickElement(setupItem);
    return h.waitForElement([".docs-pagesetup-dialog", "[role='dialog']"], 1500);
  }

  function usesInches(dialog) {
    const txt = (dialog.textContent || dialog.innerText || "").toLowerCase();
    if (/\b(?:cm|sentimeter|centimeter)\b/.test(txt)) return false;
    return /\b(?:inch|inches|inci)\b/.test(txt);
  }

  function toUnitValue(cm, isInches) {
    const num = isInches ? (cm / 2.54) : cm;
    return String(Number(num.toFixed(2)));
  }

  function findMarginInputs(dialog) {
    const inputs = Array.from(dialog.querySelectorAll("input[type='text'], input:not([type]), input[type='number']"))
      .filter((el) => el.type !== "radio" && el.type !== "checkbox");

    const matchByLabel = (re) => inputs.find((inp) => {
      const hint = [inp.getAttribute("aria-label"), inp.name, inp.id].filter(Boolean).join(" ");
      return re.test(hint);
    });

    return {
      top: matchByLabel(/top|atas/i) || inputs[0] || null,
      bottom: matchByLabel(/bottom|bawah/i) || inputs[1] || null,
      left: matchByLabel(/left|kiri/i) || inputs[2] || null,
      right: matchByLabel(/right|kanan/i) || inputs[3] || null
    };
  }

  async function applyOrientation(dialog, orientation) {
    const h = dom();
    const re = orientation === "landscape" ? /landscape|lanskap/i : /portrait|potret/i;
    const candidates = dialog.querySelectorAll("[role='radio'], input[type='radio'], label");
    for (const el of candidates) {
      const txt = [el.textContent, el.getAttribute?.("aria-label")].filter(Boolean).join(" ");
      if (re.test(txt)) {
        h.clickElement(el);
        await h.wait(40);
        return true;
      }
    }
    return false;
  }

  async function applyPaperSize(dialog, pageSize) {
    const h = dom();
    const sizeBtn = h.queryFirst(
      [".docs-pagesetup-papersize", "[aria-label*='Paper size']", "[aria-label*='Ukuran kertas']", ".goog-menu-button"],
      dialog
    );
    if (!sizeBtn) return false;
    h.clickElement(sizeBtn);
    const re = new RegExp(`^\\s*${pageSize}\\b|\\b${pageSize}\\b`, "i");
    const item = await h.waitForMenuItem([re], 900);
    if (!item) return false;
    h.clickElement(item);
    await h.wait(40);
    return true;
  }

  function closeDialog(dialog, confirm) {
    const h = dom();
    const btn = confirm
      ? (h.queryFirst(["[name='ok']", ".goog-buttonset-default"], dialog) ||
         Array.from(dialog.querySelectorAll("button, [role='button']")).find((b) => /^(?:ok|oke|terapkan|apply)$/i.test((b.textContent || "").trim())))
      : (h.queryFirst(["[name='cancel']"], dialog) ||
         Array.from(dialog.querySelectorAll("button, [role='button']")).find((b) => /^(?:cancel|batal)$/i.test((b.textContent || "").trim())));
    if (btn) {
      h.clickElement(btn);
      return true;
    }
    return false;
  }

  async function applyPageSetupBatch(spec) {
    const h = dom();
    const dialog = await openPageSetupDialog();
    if (!dialog) {
      return { success: false, error: "Page Setup dialog could not be opened." };
    }

    try {
      const isInches = usesInches(dialog);
      if (spec.margins) {
        const fields = findMarginInputs(dialog);
        const { topCm, leftCm, bottomCm, rightCm } = spec.margins;
        if (fields.top) h.setInputValue(fields.top, toUnitValue(topCm, isInches));
        if (fields.bottom) h.setInputValue(fields.bottom, toUnitValue(bottomCm, isInches));
        if (fields.left) h.setInputValue(fields.left, toUnitValue(leftCm, isInches));
        if (fields.right) h.setInputValue(fields.right, toUnitValue(rightCm, isInches));
      }
      if (spec.orientation) await applyOrientation(dialog, spec.orientation);
      if (spec.pageSize) await applyPaperSize(dialog, spec.pageSize);

      await h.wait(40);
      const confirmed = closeDialog(dialog, true);
      await h.wait(80);
      return { success: confirmed, error: confirmed ? null : "OK button not found in Page Setup." };
    } catch (err) {
      closeDialog(dialog, false);
      return { success: false, error: String(err) };
    }
  }

  root.GTyipePageSetupFormatter = { applyPageSetupBatch, openPageSetupDialog, findMarginInputs, usesInches, toUnitValue };
})(typeof globalThis !== "undefined" ? globalThis : this);
