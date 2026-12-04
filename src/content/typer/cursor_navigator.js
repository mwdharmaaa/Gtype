/**
 * GTyipe - Cursor Navigator
 * Navigates Google Docs cursor to top/bottom/section while excluding and exiting
 * Header/Footer editing surfaces safely in both DOM and Canvas Wiz modes.
 */

(function initCursorNavigator(root, factory) {
  const api = factory(root);
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  root.GTyipeCursorNavigator = api;
  root.CursorNavigator = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function createCursorNavigator(root) {
  const HEADER_FOOTER_ANCESTORS =
    ".kix-page-header, .kix-page-footer, .kix-header-footer, .docs-headerfooter-bar, .kix-header-footer-bar, .docs-headerfooter-options, .kix-headerfooter-manager, .appsKixClientUiWizHeaderFooterSurfaceDescription, [class*='HeaderFooterSurface'], [class*='headerFooterSurface'], [class*='headerfooter' i], [class*='HeaderFooter']";
  const HEADER_FOOTER_BAR_SELECTORS =
    ".docs-headerfooter-bar, .kix-header-footer-bar, .docs-headerfooter-options, .kix-headerfooter-manager, .kix-header-footer-toolbar, .kix-page-header-active, .kix-page-footer-active, .kix-header-footer-editor, .appsKixClientUiWizHeaderFooterSurfaceDescription, [class*='HeaderFooterSurface'], [class*='headerFooterSurface'], [aria-label*='Header options' i], [aria-label*='Footer options' i], [aria-label*='Opsi header' i], [aria-label*='Opsi footer' i]";
  const HEADER_FOOTER_BAR_CLASS_RE = /headerfooter|header-footer|HeaderFooter|page-header-active|page-footer-active/i;
  const HEADER_FOOTER_BAR_TEXT_RE = /^(?:header|footer|catatan\s*kaki|kepala\s*halaman)|(?:header|footer)\s*options|opsi\s*(?:header|footer)/i;

  function looksLikeHeaderFooterBar(el) {
    if (!el) return false;
    const cls = typeof el.className === "string" ? el.className : "";
    if (HEADER_FOOTER_BAR_CLASS_RE.test(cls)) return true;
    const aria = [el.getAttribute?.("aria-label"), el.getAttribute?.("aria-description")].filter(Boolean).join(" ").trim();
    if (aria && HEADER_FOOTER_BAR_TEXT_RE.test(aria)) return true;
    const txt = String(el.textContent || "").trim();
    if (txt && txt.length <= 60 && HEADER_FOOTER_BAR_TEXT_RE.test(txt)) return true;
    return false;
  }
  const HEADER_FOOTER_LABEL_RE = /\b(header|footer|catatan\s*kaki|kepala\s*halaman|nomor\s*halaman)\b/i;
  const BODY_CONTENT_LABEL_RE = /\b(document\s*content|konten\s*dokumen)\b/i;

  const getBridge = () =>
    root.GTyipeEditorBridge ||
    (typeof require === "function" ? require("./editor_bridge.js") : null);
  const getKeystrokes = () =>
    root.GTyipeKeystrokeEngine ||
    (typeof require === "function" ? require("./keystroke_engine.js") : null);

  function isHeaderOrFooterNode(el) {
    if (!el || typeof el.closest !== "function") return false;
    try {
      return Boolean(el.closest(HEADER_FOOTER_ANCESTORS));
    } catch {
      return false;
    }
  }

  function queryBodyTextNodes(selector) {
    return Array.from(document.querySelectorAll(selector)).filter((el) => !isHeaderOrFooterNode(el));
  }

  function isElementVisible(el) {
    if (!el) return false;
    try {
      const st = root.getComputedStyle ? root.getComputedStyle(el) : el.style;
      if (st && (st.display === "none" || st.visibility === "hidden" || st.opacity === "0")) {
        return false;
      }
      if (typeof el.getBoundingClientRect === "function") {
        const rect = el.getBoundingClientRect();
        if (rect && rect.width <= 0 && rect.height <= 0) return false;
      }
    } catch {}
    return true;
  }

  const CursorNavigator = {
    isHeaderOrFooterNode,
    queryBodyTextNodes,
    isElementVisible,

    getEditorTarget() {
      return root.AutoTyper?.getEditorTarget?.() || getBridge()?.getEditorTarget() || document.body;
    },

    getEditorIframe() {
      return root.AutoTyper?.getEditorIframe?.() || getBridge()?.getEditorIframe() || null;
    },

    focusEditor() {
      if (root.AutoTyper?.focusEditor) return root.AutoTyper.focusEditor();
      return getBridge()?.focusEditor();
    },

    moveToTop() {
      if (this.isHeaderFooterActive()) {
        this.dispatchIframeEscape();
        this.clickBodyOutsideHeaderFooter(this.findVisibleHeaderFooterBar(), 0);
        if (this.isHeaderFooterActive()) return false;
      }
      const tgt = this.getEditorTarget();
      const ifr = this.getEditorIframe();
      this.focusEditor();

      const eventTargets = [
        tgt,
        ifr?.contentDocument?.body,
        ifr?.contentDocument,
        ifr?.contentWindow,
        document.activeElement
      ].filter(Boolean);

      for (const t of eventTargets) {
        try {
          const payload = { key: "Home", code: "Home", keyCode: 36, which: 36, ctrlKey: true, bubbles: true, cancelable: true, composed: true };
          t.dispatchEvent(new KeyboardEvent("keydown", payload));
          t.dispatchEvent(new KeyboardEvent("keyup", payload));
        } catch {}
      }
      return true;
    },

    findVisibleHeaderFooterBar() {
      const list = Array.from(document.querySelectorAll(HEADER_FOOTER_BAR_SELECTORS) || []);
      const firstMatch = document.querySelector(HEADER_FOOTER_BAR_SELECTORS);
      if (firstMatch && !list.includes(firstMatch)) list.push(firstMatch);
      for (const el of list) {
        if (!el) continue;
        if (el.closest?.("#docs-gemini-agent-root, #gtyipe-root, [role='menu'], [role='menuitem']")) continue;
        if (looksLikeHeaderFooterBar(el) && isElementVisible(el)) return el;
      }
      return null;
    },

    isHeaderFooterActive() {
      if (this.findVisibleHeaderFooterBar()) return true;
      if (isHeaderOrFooterNode(document.activeElement)) return true;
      if (isHeaderOrFooterNode(document.querySelector?.(".kix-cursor"))) return true;
      if (isHeaderOrFooterNode(document.querySelector?.(".kix-cursor-caret"))) return true;

      const ifr = this.getEditorIframe();
      const ifrDoc = ifr?.contentDocument || ifr?.contentWindow?.document;
      const tgt = this.getEditorTarget();

      const labelNodes = [
        tgt,
        ifrDoc?.activeElement,
        ifrDoc?.querySelector?.("[contenteditable='true']"),
        ifrDoc?.querySelector?.("[role='textbox']")
      ].filter(Boolean);

      for (const node of labelNodes) {
        const label = [
          node.getAttribute?.("aria-label"),
          node.getAttribute?.("aria-description"),
          node.getAttribute?.("title")
        ].filter(Boolean).join(" ").trim();
        if (label && HEADER_FOOTER_LABEL_RE.test(label) && !BODY_CONTENT_LABEL_RE.test(label)) {
          return true;
        }
      }

      for (const docObj of [document, ifrDoc].filter(Boolean)) {
        try {
          const sel = docObj.getSelection?.();
          const anchor = sel?.anchorNode;
          const el = anchor?.nodeType === 3 ? anchor.parentElement : anchor;
          if (isHeaderOrFooterNode(el)) return true;
        } catch {}
      }

      return false;
    },

    clickBodyOutsideHeaderFooter(activeBarEl, extraYOffset = 0) {
      const bodyNodes = queryBodyTextNodes(".kix-paragraphrenderer, .kix-lineview");
      const pageSel = ".kix-page-content-wrapper, .kix-page, .kix-page-paginated";
      const pageCandidates = Array.from(document.querySelectorAll(pageSel) || []);
      const firstPage = document.querySelector(pageSel);
      if (firstPage && !pageCandidates.includes(firstPage)) pageCandidates.push(firstPage);
      const visiblePages = pageCandidates.filter((el) => !isHeaderOrFooterNode(el) && isElementVisible(el));
      const containerTarget = bodyNodes[0]
        || visiblePages[0]
        || document.querySelector(".kix-paginateddocumentplugin, .kix-appview-editor");
      if (!containerTarget || isHeaderOrFooterNode(containerTarget)) return false;

      try {
        let rect = containerTarget.getBoundingClientRect?.();
        const viewH = typeof root.innerHeight === "number" && root.innerHeight > 0 ? root.innerHeight : 900;
        const viewW = typeof root.innerWidth === "number" && root.innerWidth > 0 ? root.innerWidth : 1280;

        if (rect && rect.height > 0 && (rect.bottom < 160 || rect.top > viewH - 160)) {
          containerTarget.scrollIntoView?.({ behavior: "instant", block: "center" });
          rect = containerTarget.getBoundingClientRect?.() || rect;
        }

        let clientX = rect && rect.width > 0 ? rect.left + rect.width * 0.5 : viewW * 0.5;
        if (rect && rect.width > 0) {
          const visLeft = Math.max(rect.left + 20, 20);
          const visRight = Math.min(rect.right - 20, viewW - 20);
          if (visRight > visLeft) {
            clientX = Math.max(visLeft, Math.min(clientX, visRight));
          }
        }

        let clientY = Math.min(Math.max(viewH * 0.45, 160), viewH - 120);
        if (rect && rect.height > 0) {
          if (bodyNodes.length > 0) {
            const safeMinY = Math.max(80, rect.top + 4);
            const safeMaxY = Math.min(viewH - 60, rect.bottom - 4);
            clientY = safeMaxY >= safeMinY
              ? (safeMinY + safeMaxY) * 0.5
              : Math.min(Math.max(rect.top + rect.height * 0.5, 80), viewH - 60);
          } else {
            // Empty document / Canvas mode: stay strictly inside body margin (>=140px from page top & bottom) AND visible viewport
            let safeTop = Math.max(rect.top + 140, 80);
            let safeBottom = Math.min(rect.bottom - 140, viewH - 80);
            const barRect = activeBarEl?.getBoundingClientRect?.();
            if (barRect && barRect.height > 0) {
              const isFooter = /footer|kaki/i.test(activeBarEl?.textContent || "")
                || barRect.top > rect.top + rect.height * 0.5;
              if (isFooter) {
                safeBottom = Math.min(safeBottom, barRect.top - 80 - extraYOffset);
              } else {
                safeTop = Math.max(safeTop, barRect.bottom + 60 + extraYOffset);
              }
            }
            if (safeBottom > safeTop) {
              clientY = safeTop + Math.min(extraYOffset, (safeBottom - safeTop) * 0.4) + (safeBottom - safeTop) * 0.35;
              clientY = Math.max(safeTop, Math.min(clientY, safeBottom));
            } else {
              clientY = Math.min(Math.max(viewH * 0.42 + extraYOffset, 120), viewH - 120);
            }
          }
        }

        let clickTarget = containerTarget;
        if (typeof document.elementFromPoint === "function" && rect && rect.width > 0 && rect.height > 0) {
          try {
            const hit = document.elementFromPoint(clientX, clientY);
            if (
              hit &&
              !isHeaderOrFooterNode(hit) &&
              !hit.closest?.("#gemini-agent-root, #docs-gemini-agent-root, #gtyipe-root")
            ) {
              clickTarget = hit;
            }
          } catch {}
        }

        const opts = { bubbles: true, cancelable: true, view: root, clientX, clientY };
        if (typeof PointerEvent === "function") {
          clickTarget.dispatchEvent(new PointerEvent("pointerdown", opts));
        }
        clickTarget.dispatchEvent(new MouseEvent("mousedown", opts));
        if (typeof PointerEvent === "function") {
          clickTarget.dispatchEvent(new PointerEvent("pointerup", opts));
        }
        clickTarget.dispatchEvent(new MouseEvent("mouseup", opts));
        clickTarget.dispatchEvent(new MouseEvent("click", opts));
        if (extraYOffset > 0) {
          clickTarget.dispatchEvent(new MouseEvent("dblclick", opts));
        }
        return true;
      } catch {
        return false;
      }
    },

    dispatchIframeEscape() {
      const ifr = this.getEditorIframe();
      const tgt = this.getEditorTarget();
      const escapeTarget = ifr?.contentDocument
        ? (tgt && tgt !== document.body ? tgt : ifr.contentDocument.body)
        : (tgt && tgt !== document.body ? tgt : null);
      if (!escapeTarget || typeof escapeTarget.dispatchEvent !== "function") return false;
      try {
        for (const type of ["keydown", "keyup"]) {
          escapeTarget.dispatchEvent(new KeyboardEvent(type, {
            key: "Escape",
            code: "Escape",
            keyCode: 27,
            which: 27,
            bubbles: true,
            cancelable: true
          }));
        }
        return true;
      } catch {
        return false;
      }
    },

    async exitHeaderFooterIfActive() {
      if (!this.isHeaderFooterActive()) return false;

      for (let attempt = 0; attempt < 3; attempt++) {
        const activeBar = this.findVisibleHeaderFooterBar();
        this.dispatchIframeEscape();
        this.clickBodyOutsideHeaderFooter(activeBar, attempt * 35);
        await new Promise((r) => setTimeout(r, 60));
        if (!this.isHeaderFooterActive()) break;
      }

      this.focusEditor();
      return true;
    },

    async ensureInDocumentBody() {
      await this.exitHeaderFooterIfActive();
      if (this.isHeaderFooterActive()) {
        return false;
      }
      return true;
    },

    async moveToBottom() {
      await this.exitHeaderFooterIfActive();
      if (this.isHeaderFooterActive()) {
        return false;
      }
      const tgt = this.getEditorTarget();
      const ifr = this.getEditorIframe();
      this.focusEditor();

      try {
        const textNodes = queryBodyTextNodes(".kix-paragraphrenderer, .kix-lineview, .kix-lineview-text-block");
        if (textNodes.length > 0) {
          const lastEl = textNodes[textNodes.length - 1];
          lastEl.scrollIntoView?.({ behavior: "instant", block: "end" });
          const rect = lastEl.getBoundingClientRect?.();
          if (rect && rect.width > 0) {
            const clientX = rect.right - 2;
            const clientY = rect.top + (rect.height / 2);
            const mouseOpts = { bubbles: true, cancelable: true, view: root, clientX, clientY };
            lastEl.dispatchEvent(new MouseEvent("mousedown", mouseOpts));
            lastEl.dispatchEvent(new MouseEvent("mouseup", mouseOpts));
            lastEl.dispatchEvent(new MouseEvent("click", mouseOpts));
          }
        } else if (document.activeElement !== ifr && document.activeElement !== tgt) {
          this.clickBodyOutsideHeaderFooter(null, 0);
        }
      } catch {}

      this.focusEditor();

      const primaryEndTarget = tgt || ifr?.contentDocument?.body || ifr?.contentDocument;
      if (primaryEndTarget) {
        try {
          const payload = { key: "End", code: "End", keyCode: 35, which: 35, ctrlKey: true, bubbles: true, cancelable: true, composed: true };
          primaryEndTarget.dispatchEvent(new KeyboardEvent("keydown", payload));
          primaryEndTarget.dispatchEvent(new KeyboardEvent("keyup", payload));
        } catch {}
      }

      return true;
    },

    async ensureContinuationPosition() {
      await this.exitHeaderFooterIfActive();
      if (this.isHeaderFooterActive()) return false;
      this.focusEditor();
      const moved = await this.moveToBottom();
      if (!moved || this.isHeaderFooterActive()) return false;
      await new Promise((r) => setTimeout(r, 10));

      const tgt = this.getEditorTarget();
      const ifr = this.getEditorIframe();

      const hasBodyDomText = queryBodyTextNodes(".kix-lineview-text-block").some(
        (n) => (n.textContent || "").replace(/\u00A0|\u200B/g, "").trim().length > 0
      );
      const hasText = Boolean(
        (root.PageLearner && root.PageLearner.getProfile()?.fullText?.trim()) ||
        hasBodyDomText
      );

      if (hasText) {
        if (root.AutoTyper?.insertNewline) {
          root.AutoTyper.insertNewline(tgt, ifr);
        } else {
          getKeystrokes()?.insertNewline(tgt, ifr);
        }
        await new Promise((r) => setTimeout(r, 15));
        const tb = root.GTyipeToolbarFormatter;
        if (tb?.isListActive?.("numbered") || tb?.isListActive?.("bullet")) {
          await tb.exitActiveList?.(tgt, ifr);
        } else if (root.AutoTyper?.isListActive?.("numbered") || root.AutoTyper?.isListActive?.("bullet")) {
          await root.AutoTyper.exitActiveList?.(tgt, ifr);
        }
      }

      this.focusEditor();
      return true;
    },

    async moveToSection(sectionQuery) {
      if (!sectionQuery || typeof sectionQuery !== "string") return false;
      const q = sectionQuery.toLowerCase().trim();

      if (q.includes("paling atas") || q.includes("bagian atas") || q.includes("awal dokumen")) {
        return this.moveToTop();
      }
      if (q.includes("paling bawah") || q.includes("bagian bawah") || q.includes("akhir dokumen") || q.includes("lanjut") || q.includes("kelanjutan")) {
        return this.ensureContinuationPosition();
      }

      const outlineItems = document.querySelectorAll(
        ".docs-navigation-tab-button, .navigation-item, .docs-navigation-item, [role='treeitem']"
      );
      for (const item of outlineItems) {
        const txt = item.textContent?.toLowerCase() || "";
        if (txt.includes(q)) {
          item.click();
          await new Promise((r) => setTimeout(r, 80));
          this.focusEditor();
          return true;
        }
      }

      await this.exitHeaderFooterIfActive();

      const paragraphs = queryBodyTextNodes(
        ".kix-paragraphrenderer, .kix-lineview, .kix-lineview-text-block, .kix-word-htmlelement"
      );

      for (const p of paragraphs) {
        const txt = p.textContent?.toLowerCase() || "";
        if (txt.includes(q)) {
          p.scrollIntoView({ behavior: "smooth", block: "center" });
          await new Promise((r) => setTimeout(r, 100));

          const rect = p.getBoundingClientRect();
          const clientX = rect.left + Math.min(30, rect.width / 2);
          const clientY = rect.top + Math.min(12, rect.height / 2);

          const opts = { bubbles: true, cancelable: true, view: root, clientX, clientY };
          p.dispatchEvent(new MouseEvent("mousedown", opts));
          p.dispatchEvent(new MouseEvent("mouseup", opts));
          p.dispatchEvent(new MouseEvent("click", opts));

          this.focusEditor();
          return true;
        }
      }

      const tgt = this.getEditorTarget();
      if (tgt) {
        tgt.dispatchEvent(new KeyboardEvent("keydown", {
          key: "f",
          code: "KeyF",
          keyCode: 70,
          which: 70,
          ctrlKey: true,
          bubbles: true,
          cancelable: true,
          composed: true
        }));
      }

      return false;
    }
  };

  return CursorNavigator;
});
