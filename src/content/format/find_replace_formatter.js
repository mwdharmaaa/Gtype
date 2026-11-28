(function initFindReplaceFormatter(root) {
  const dom = () => root.GTyipeDomHelpers;

  async function openFindReplaceDialog() {
    const h = dom();
    const existing = h.queryFirst([".docs-findandreplacedialog", "[role='dialog']"]);
    if (existing && h.isVisible(existing)) return existing;

    root.AutoTyper?.focusEditor?.();
    h.dispatchEditorShortcut("h", "KeyH", 72, { ctrlKey: true });
    let dialog = await h.waitForElement([".docs-findandreplacedialog", "[role='dialog']"], 700);
    if (dialog) return dialog;

    const editMenu = h.queryFirst(["#docs-edit-menu", "[aria-label='Edit']"]);
    if (!editMenu) return null;
    h.clickElement(editMenu);
    const item = await h.waitForMenuItem([/find\s*(?:&|and)\s*replace/i, /cari\s*dan\s*ganti/i], 900);
    if (!item) return null;
    h.clickElement(item);
    return h.waitForElement([".docs-findandreplacedialog", "[role='dialog']"], 900);
  }

  function closeFindReplaceDialog(dialog) {
    const h = dom();
    const closeBtn = Array.from(dialog.querySelectorAll("button, [role='button']"))
      .find((b) => /close|tutup|done|selesai/i.test([b.textContent, b.getAttribute?.("aria-label")].join(" ")));
    if (closeBtn) h.clickElement(closeBtn);
    else h.dispatchEditorShortcut("Escape", "Escape", 27);
  }

  async function findAndReplace({ find, replace = "", matchCase = false, replaceAll = true }) {
    if (!find) return { success: false, error: "Empty search term." };
    const h = dom();
    const dialog = await openFindReplaceDialog();
    if (!dialog) return { success: false, error: "Find and replace dialog could not be opened." };

    try {
      const inputs = Array.from(dialog.querySelectorAll("input[type='text'], input:not([type])"))
        .filter((inp) => inp.type !== "checkbox" && inp.type !== "radio");
      const findInp = inputs.find((i) => /find|cari/i.test(i.getAttribute?.("aria-label") || "")) || inputs[0];
      const replaceInp = inputs.find((i) => /replace|ganti/i.test(i.getAttribute?.("aria-label") || "")) || inputs[1];
      if (!findInp || !replaceInp) {
        closeFindReplaceDialog(dialog);
        return { success: false, error: "Find/Replace inputs not found." };
      }

      h.setInputValue(findInp, find);
      h.setInputValue(replaceInp, replace);

      const cb = Array.from(dialog.querySelectorAll("[role='checkbox'], input[type='checkbox']"))
        .find((c) => /match\s*case|cocokkan\s*huruf/i.test([c.textContent, c.getAttribute?.("aria-label")].join(" ")));
      if (cb) {
        const checked = cb.getAttribute("aria-checked") === "true" || cb.checked === true;
        if (Boolean(checked) !== Boolean(matchCase)) h.clickElement(cb);
      }

      await h.wait(40);
      const targetRe = replaceAll ? /replace\s*all|ganti\s*semua/i : /^replace$|^ganti$/i;
      const actionBtn = Array.from(dialog.querySelectorAll("button, [role='button']"))
        .find((b) => targetRe.test((b.textContent || b.innerText || "").trim()));
      if (!actionBtn) {
        closeFindReplaceDialog(dialog);
        return { success: false, error: "Replace button not found." };
      }

      h.clickElement(actionBtn);
      await h.wait(60);
      closeFindReplaceDialog(dialog);
      await h.wait(40);
      return { success: true };
    } catch (err) {
      closeFindReplaceDialog(dialog);
      return { success: false, error: String(err) };
    }
  }

  async function autoFixPuebi() {
    const issues = root.PageLearner?.auditDocumentHealth?.()?.puebiIssues || [];
    if (issues.length === 0) return { success: true, fixedCount: 0, pairs: [] };

    let fixedCount = 0;
    const pairs = [];
    for (const iss of issues) {
      if (!iss.wrong || !iss.fix) continue;
      const res = await findAndReplace({ find: iss.wrong, replace: iss.fix, matchCase: false, replaceAll: true });
      if (res.success) {
        fixedCount++;
        pairs.push({ wrong: iss.wrong, fix: iss.fix });
      }
    }
    root.PageLearner?.learnPage?.();
    return { success: fixedCount > 0, fixedCount, pairs };
  }

  function selectNodeParagraph(node) {
    const h = dom();
    node.scrollIntoView?.({ behavior: "instant", block: "center" });
    const rect = node.getBoundingClientRect ? node.getBoundingClientRect() : { left: 20, top: 20, width: 80, height: 18 };
    const opts = { bubbles: true, cancelable: true, view: root, clientX: rect.left + 8, clientY: rect.top + rect.height / 2 };
    node.dispatchEvent(new MouseEvent("mousedown", opts));
    node.dispatchEvent(new MouseEvent("mouseup", opts));
    node.dispatchEvent(new MouseEvent("click", opts));
    root.AutoTyper?.focusEditor?.();
    h.dispatchEditorShortcut("Home", "Home", 36);
    h.dispatchEditorShortcut("End", "End", 35, { shiftKey: true });
  }

  async function formatByTarget({ query = "", matchType = "exact", actions = [] }, runSubAction) {
    if (!Array.isArray(actions) || actions.length === 0 || typeof runSubAction !== "function") {
      return { success: false, error: "No target sub-actions provided." };
    }
    const paragraphs = Array.from(document.querySelectorAll(".kix-paragraphrenderer"));
    const qLower = query.toLowerCase();
    const matched = paragraphs.filter((p) => {
      const txt = (p.textContent || "").trim();
      if (!txt) return false;
      if (matchType === "headings") {
        const isHeading = root.AutoTyper?.isHeadingLine ? root.AutoTyper.isHeadingLine(txt) : /^BAB\s+/i.test(txt);
        return isHeading && (!qLower || txt.toLowerCase().includes(qLower));
      }
      return txt.toLowerCase().includes(qLower);
    });

    if (matched.length === 0) return { success: false, error: `No matching target found for "${query}".` };

    const targets = matchType === "headings" ? matched : [matched[0]];
    for (const node of targets) {
      selectNodeParagraph(node);
      await dom().wait(30);
      for (const act of actions) {
        await runSubAction({ ...act, scope: "selection" });
      }
    }
    return { success: true, matchedCount: targets.length };
  }

  root.GTyipeFindReplaceFormatter = { findAndReplace, autoFixPuebi, formatByTarget };
})(typeof globalThis !== "undefined" ? globalThis : this);
