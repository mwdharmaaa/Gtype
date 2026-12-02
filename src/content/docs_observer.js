/**
 * Docs Paper Copilot - Content Script Observer
 * Monitors active document metadata and user selection state.
 */

(function initDocsObserver() {
  function getDocTitle() {
    const titleInput = document.querySelector(".docs-title-input");
    if (titleInput && titleInput.value) {
      return titleInput.value.trim();
    }
    const docTitleEl = document.querySelector(".docs-title-input-label-inner");
    if (docTitleEl && docTitleEl.textContent) {
      return docTitleEl.textContent.trim();
    }
    return document.title.replace(" - Google Docs", "").trim() || "Untitled Document";
  }

  function getDocId() {
    const match = window.location.pathname.match(/\/document\/d\/([a-zA-Z0-9-_]+)/);
    return match ? match[1] : null;
  }

  function getSelectedTextFallback() {
    try {
      const iframe = document.querySelector(".docs-texteventtarget-iframe");
      if (iframe && iframe.contentDocument) {
        const frameSel = iframe.contentDocument.getSelection()?.toString().trim();
        if (frameSel) return frameSel;
      }
    } catch {}
    const sel = window.getSelection();
    if (sel && sel.toString().trim().length > 0) {
      return sel.toString().trim();
    }
    return "";
  }

  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (!request || !request.action) return false;

    if (request.action === "GET_DOC_INFO") {
      const pageProfile = window.PageLearner ? window.PageLearner.getProfile() : null;
      sendResponse({
        id: getDocId(),
        title: getDocTitle(),
        url: window.location.href,
        hasSelection: Boolean(getSelectedTextFallback()),
        pageProfile
      });
      return false;
    }

    if (request.action === "GET_PAGE_PROFILE" || request.action === "LEARN_PAGE_FORMAT") {
      if (request.collectFull && window.PageLearner?.learnPageAsync) {
        window.PageLearner.learnPageAsync().then((profile) => {
          sendResponse({ success: true, pageProfile: profile });
        }).catch(() => {
          sendResponse({
            success: true,
            pageProfile: window.PageLearner ? window.PageLearner.learnPage() : null
          });
        });
        return true;
      }
      const forceRefresh = Boolean(request.forceRefresh);
      const profile = window.PageLearner
        ? (forceRefresh ? window.PageLearner.learnPage() : window.PageLearner.getProfile())
        : null;
      sendResponse({
        success: true,
        pageProfile: profile
      });
      return false;
    }

    if (request.action === "GET_SELECTED_TEXT") {
      const selected = getSelectedTextFallback();
      sendResponse({
        text: selected,
        characterCount: selected.length
      });
      return false;
    }

    if (request.action === "GET_DOC_HEALTH" || request.action === "AUDIT_DOC_HEALTH") {
      const health = window.PageLearner && typeof window.PageLearner.auditDocumentHealth === "function"
        ? window.PageLearner.auditDocumentHealth()
        : { score: 100, scoreCategory: "Standar", typographyIssues: [], puebiIssues: [], structureIssues: [], healthyHighlights: [] };
      sendResponse({
        success: true,
        health
      });
      return false;
    }

    return false;
  });

  // ==========================================================================
  // Permanent Google Docs Spell & Grammar Checkup Suppressor
  // Mencegah dan mematikan total popup "Ejaan dan tata bahasa" (Abaikan/Terima).
  // ==========================================================================
  function initSpellCheckSuppressor() {
    const styleId = "gtype-spellcheck-suppressor";

    function ensureStyle(doc) {
      if (!doc || doc.getElementById(styleId)) return;
      try {
        const style = doc.createElement("style");
        style.id = styleId;
        style.textContent = `
          .docsSpellWizCheckupSurface,
          .docsSpellWizCheckupSurfaceHeader,
          .docsSpellWizCheckupSurfaceOriginalWord,
          .docsSpellWizCheckupSurfaceSuggestionButtonContainer,
          .docsSpellWizCheckupSurfaceButtonContainer,
          .docs-spell-bubble,
          .docs-spellcheck-bubble,
          .kix-spell-bubble {
            display: none !important;
            visibility: hidden !important;
            opacity: 0 !important;
            pointer-events: none !important;
            position: fixed !important;
            top: -99999px !important;
            left: -99999px !important;
            z-index: -999999 !important;
            width: 0 !important;
            height: 0 !important;
            max-width: 0 !important;
            max-height: 0 !important;
            clip: rect(0, 0, 0, 0) !important;
          }
        `;
        (doc.head || doc.documentElement).appendChild(style);
      } catch {}
    }

    ensureStyle(document);

    let lastDismissTs = 0;
    function dismissSpellPopups() {
      const now = Date.now();
      if (now - lastDismissTs < 250) return;
      lastDismissTs = now;
      try {
        const iframe = document.querySelector(".docs-texteventtarget-iframe");
        if (iframe && iframe.contentDocument) {
          ensureStyle(iframe.contentDocument);
          if (iframe.contentDocument.body && iframe.contentDocument.body.getAttribute("spellcheck") !== "false") {
            iframe.contentDocument.body.setAttribute("spellcheck", "false");
          }
        }

        const elements = document.querySelectorAll(
          ".docsSpellWizCheckupSurface, .docs-spell-bubble, .docs-spellcheck-bubble, .kix-spell-bubble"
        );

        for (const el of elements) {
          if (el.style?.display === "none") continue;
          try {
            const container = el.closest(".docs-bubble, .docs-callout-bubble") || el;
            container.style.display = "none";
            container.style.visibility = "hidden";
            container.style.pointerEvents = "none";
          } catch {}
        }

        if (window.GTyipeDomHelpers?.dismissStrayHeadingMenus) {
          window.GTyipeDomHelpers.dismissStrayHeadingMenus(document);
        } else {
          const accExpanded = document.querySelector?.("#docs-accessibility-menu[aria-expanded='true'], [aria-label*='Aksesibilitas'][aria-expanded='true']");
          if (!accExpanded) {
            const menus = document.querySelectorAll?.(".goog-menu, [role='menu']") || [];
            for (const menu of menus) {
              const txt = String(menu.textContent || "");
              if (!/pindah\s+ke\s+tajuk|move\s+to\s+(?:next|previous)\s+heading/i.test(txt)) continue;
              if (menu.style) {
                menu.style.display = "none";
                menu.style.visibility = "hidden";
                menu.style.pointerEvents = "none";
              }
            }
          }
        }
      } catch {}
    }

    try {
      let scheduled = false;
      const observer = new MutationObserver((mutations) => {
        if (scheduled) return;
        for (const m of mutations) {
          for (const node of m.addedNodes) {
            if (node.nodeType === Node.ELEMENT_NODE) {
              const cls = typeof node.className === "string" ? node.className : "";
              if (
                cls.includes("SpellWiz") ||
                cls.includes("docsSpellWiz") ||
                cls.includes("spell") ||
                cls.includes("goog-menu")
              ) {
                scheduled = true;
                setTimeout(() => { scheduled = false; dismissSpellPopups(); }, 80);
                return;
              }
            }
          }
        }
      });

      observer.observe(document.body || document.documentElement, {
        childList: true,
        subtree: true
      });
    } catch {}

    setTimeout(() => {
      dismissSpellPopups();
    }, 800);
  }

  initSpellCheckSuppressor();
})();
