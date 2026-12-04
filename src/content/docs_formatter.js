(function initDocsFormatter(root) {
  function buildExecutionPlan(actions) {
    const pageSetup = { margins: null, pageSize: null, orientation: null };
    const rest = [];
    let hasPageSetup = false;

    for (const act of actions) {
      if (act.type === "setMargins") {
        pageSetup.margins = { topCm: act.topCm, leftCm: act.leftCm, bottomCm: act.bottomCm, rightCm: act.rightCm };
        hasPageSetup = true;
      } else if (act.type === "setPageSize") {
        pageSetup.pageSize = act.pageSize;
        hasPageSetup = true;
      } else if (act.type === "setOrientation") {
        pageSetup.orientation = act.orientation;
        hasPageSetup = true;
      } else {
        rest.push(act);
      }
    }

    return { hasPageSetup, pageSetup, rest };
  }

  async function runSingleTypographyAction(action) {
    const typo = root.GTyipeTypographyFormatter;
    const pnum = root.GTyipePageNumberFormatter;
    const findFmt = root.GTyipeFindReplaceFormatter;
    const advFmt = root.GTyipeAdvancedLayoutFormatter;
    const structFmt = root.GTyipeStructureInserter;
    const dom = root.GTyipeDomHelpers;
    switch (action.type) {
      case "setFontFamily": return typo.setFontFamily(action);
      case "setFontSize": return typo.setFontSize(action);
      case "setAlignment": return typo.setAlignment(action);
      case "setLineSpacing": return typo.setLineSpacing(action);
      case "setTextStyle": return typo.setTextStyle(action);
      case "setHeading": return typo.setHeading(action);
      case "setIndentation": return typo.setIndentation(action);
      case "clearFormatting": return typo.clearFormatting(action);
      case "insertPageNumbers": return pnum ? pnum.insertPageNumbers(action) : { success: false, error: "PageNumberFormatter not loaded." };
      case "removePageNumbers": return pnum ? pnum.removePageNumbers(action) : { success: false, error: "PageNumberFormatter not loaded." };
      case "insertBreak": return pnum ? pnum.insertBreak(action) : { success: false, error: "PageNumberFormatter not loaded." };
      case "findAndReplace": return findFmt ? findFmt.findAndReplace(action) : { success: false, error: "FindReplaceFormatter not loaded." };
      case "formatByTarget": return findFmt ? findFmt.formatByTarget(action, runSingleTypographyAction) : { success: false, error: "FindReplaceFormatter not loaded." };
      case "setIndentationOptions": return advFmt ? advFmt.setIndentationOptions(action) : { success: false, error: "AdvancedLayoutFormatter not loaded." };
      case "setList": return advFmt ? advFmt.setList(action) : { success: false, error: "AdvancedLayoutFormatter not loaded." };
      case "setParagraphSpacing": return advFmt ? advFmt.setParagraphSpacing(action) : { success: false, error: "AdvancedLayoutFormatter not loaded." };
      case "insertTable": return structFmt ? structFmt.insertTable(action) : { success: false, error: "StructureInserter not loaded." };
      case "insertTableOfContents": return structFmt ? structFmt.insertTableOfContents(action) : { success: false, error: "StructureInserter not loaded." };
      case "setHeaderFooterText": return structFmt ? structFmt.setHeaderFooterText(action) : { success: false, error: "StructureInserter not loaded." };
      case "menuSearch": return root.GTyipeDocsUiDriver ? root.GTyipeDocsUiDriver.searchMenuAndRun(action.query) : { success: false, error: "DocsUiDriver not loaded." };
      case "clickMenuPath": return root.GTyipeDocsUiDriver ? root.GTyipeDocsUiDriver.clickMenuPath(action.path) : { success: false, error: "DocsUiDriver not loaded." };
      case "clickUi": return root.GTyipeDocsUiDriver ? root.GTyipeDocsUiDriver.executeUiStep({ type: "click_element", selector: action.selector }) : { success: false, error: "DocsUiDriver not loaded." };
      case "runAutonomousUi": return root.GTyipeDocsUiDriver ? root.GTyipeDocsUiDriver.runAutonomousUiGoal(action.goal, { maxSteps: action.maxSteps }) : { success: false, error: "DocsUiDriver not loaded." };
      case "selectAll": dom.selectAllDocument(); return { success: true };
      default: return { success: false, error: `Unknown format action: ${action.type}` };
    }
  }

  const DocsFormatter = {
    getCapabilities() {
      return {
        presets: Object.keys(root.GTyipeFormatProtocol?.FORMAT_PRESETS || {}),
        actions: [
          "setFontFamily", "setFontSize", "setMargins", "setPageSize",
          "setOrientation", "setAlignment", "setLineSpacing", "setTextStyle",
          "setHeading", "setIndentation", "clearFormatting", "applyPreset",
          "insertPageNumbers", "removePageNumbers", "insertBreak",
          "findAndReplace", "formatByTarget", "setIndentationOptions",
          "setList", "setParagraphSpacing", "insertTable",
          "insertTableOfContents", "setHeaderFooterText",
          "menuSearch", "clickMenuPath", "clickUi", "runAutonomousUi"
        ]
      };
    },

    async applyActions(rawActions, options = {}) {
      const protocol = root.GTyipeFormatProtocol;
      const dom = root.GTyipeDomHelpers;
      const pageSetupFmt = root.GTyipePageSetupFormatter;
      if (!protocol || !dom || !pageSetupFmt) {
        return { success: false, appliedCount: 0, failedCount: 1, results: [], error: "Formatter modules not loaded." };
      }

      const actions = protocol.expandFormatActions(Array.isArray(rawActions) ? rawActions : [rawActions]);
      if (actions.length === 0) {
        return { success: false, appliedCount: 0, failedCount: 0, results: [], error: "No valid format actions." };
      }

      if (root.CursorNavigator?.exitHeaderFooterIfActive) {
        await root.CursorNavigator.exitHeaderFooterIfActive();
      }

      if (options.targetSection && root.CursorNavigator?.moveToSection) {
        await root.CursorNavigator.moveToSection(options.targetSection);
        await dom.wait(60);
      }

      const { hasPageSetup, pageSetup, rest } = buildExecutionPlan(actions);
      const results = [];
      let appliedCount = 0;
      let failedCount = 0;

      if (hasPageSetup) {
        options.onProgress?.({ step: "pageSetup", label: "Mengatur margin dan ukuran halaman..." });
        const setupRes = await pageSetupFmt.applyPageSetupBatch(pageSetup);
        results.push({ type: "pageSetup", ...setupRes });
        if (setupRes.success) appliedCount++;
        else failedCount++;
      }

      let hasDocSelection = false;
      for (let i = 0; i < rest.length; i++) {
        const act = rest[i];
        options.onProgress?.({ step: i + 1, total: rest.length, label: protocol.describeFormatAction(act) });
        const res = await runSingleTypographyAction(act);
        results.push({ type: act.type, ...res });
        if (res.success) appliedCount++;
        else failedCount++;
        if (act.scope === "document" || act.type === "selectAll") hasDocSelection = true;
        await dom.wait(30);
      }

      if (hasDocSelection && options.keepSelection !== true) {
        dom.collapseSelectionToEnd();
      }
      await root.GTyipeDocsUiDriver?.closeMenus?.();
      root.AutoTyper?.focusEditor?.();
      root.PageLearner?.learnPage?.();

      return {
        success: appliedCount > 0 && failedCount === 0,
        partial: appliedCount > 0 && failedCount > 0,
        appliedCount,
        failedCount,
        results
      };
    }
  };

  root.DocsFormatter = DocsFormatter;
})(typeof globalThis !== "undefined" ? globalThis : this);
