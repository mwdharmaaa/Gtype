/**
 * Docs Paper Copilot - Auto Typer Engine
 * Protokol Resmi: LANGSUNG SELESAI SATU DRAF (Instant Whole Draft)
 * 
 * STANDAR TIPOGRAFI & UKURAN FONT RESMI:
 * 1. Judul Utama: 16 pt, BOLD.
 * 2. Judul Bab / Bagian Utama (BAB 1 / BAB I, DAFTAR ISI, DAFTAR PUSTAKA, dsb.): 14 pt, BOLD.
 * 3. Sub-judul (1.1, 1.2, dsb.): 12 pt, BOLD.
 * 4. Sub-sub-judul (1.1.1, dsb.): 12 pt, BOLD.
 * 5. Seluruh Teks Isi Dokumen / Paragraf Normal: 12 pt, NORMAL (tidak bold), RATA KANAN-KIRI (Justify).
 * 
 * ATURAN INDENTASI ALINEA:
 * - Paragraf baru wajib diawali dengan 1x Tab (7 non-breaking spaces = ~1.27 cm).
 * - Daftar Isi DILARANG KERAS diberi indentasi Tab alinea.
 * 
 * Strictly zero emojis and pure monochrome workflow.
 */

(function initAutoTyper() {
  const getEditorBridge = () =>
    globalThis.GTyipeEditorBridge ||
    (typeof require === "function" ? require("./typer/editor_bridge.js") : null);
  const getDraftParser = () =>
    globalThis.GTyipeDraftParser ||
    (typeof require === "function" ? require("./typer/draft_parser.js") : null);
  const getKeystrokeEngine = () =>
    globalThis.GTyipeKeystrokeEngine ||
    (typeof require === "function" ? require("./typer/keystroke_engine.js") : null);
  const getToolbarFormatter = () =>
    globalThis.GTyipeToolbarFormatter ||
    (typeof require === "function" ? require("./typer/toolbar_formatter.js") : null);

  const AutoTyper = {
    isTyping: false,
    isPaused: false,
    pauseRequested: false,
    abortRequested: false,
    hasTypedAnyContentInSession: false,
    currentDraftContext: null,
    currentFontSize: null,
    currentBold: null,
    currentAlign: null,

    getEditorIframe() {
      return getEditorBridge()?.getEditorIframe() || null;
    },

    getEditorTarget() {
      return getEditorBridge()?.getEditorTarget() || document.body;
    },

    focusEditor() {
      return getEditorBridge()?.focusEditor();
    },

    cleanMarkdownForDocs(text) {
      return getDraftParser()?.cleanMarkdownForDocs(text) || "";
    },

    isBoldActive() {
      return Boolean(getToolbarFormatter()?.isBoldActive());
    },

    async setBold(shouldBeBold, target = null, iframe = null) {
      return getToolbarFormatter()?.setBold(shouldBeBold, target, iframe, this);
    },

    clickElement(el) {
      return Boolean(getToolbarFormatter()?.clickElement(el));
    },

    getActualFontSize() {
      return getToolbarFormatter()?.getActualFontSize(this) ?? 12;
    },

    setDirectFontSizeInput(targetPt) {
      return Boolean(getToolbarFormatter()?.setDirectFontSizeInput(targetPt));
    },

    sendFontStepShortcut(direction = "inc", target = null, iframe = null) {
      return getToolbarFormatter()?.sendFontStepShortcut(direction, target, iframe);
    },

    async changeFontSize(targetPt, target = null, iframe = null) {
      return getToolbarFormatter()?.changeFontSize(targetPt, target, iframe, this) ?? targetPt;
    },

    async calibrateTo12(target = null, iframe = null) {
      return getToolbarFormatter()?.calibrateTo12(target, iframe, this) ?? 12;
    },

    stepFontSize(direction = "inc", target = null, iframe = null) {
      return getToolbarFormatter()?.stepFontSize(direction, target, iframe, this);
    },

    setFontSize(sizePt, target = null, iframe = null) {
      return this.changeFontSize(sizePt, target, iframe);
    },

    applyAlignment(align = "justify", target = null, iframe = null) {
      return Boolean(getToolbarFormatter()?.applyAlignment(align, target, iframe, this));
    },

    applyJustifyAlignment(target = null, iframe = null) {
      return this.applyAlignment("justify", target, iframe);
    },

    ensureNormalFont(target = null, iframe = null) {
      this.setBold(false, target, iframe);
      this.applyAlignment("justify", target, iframe);
    },

    dismissSpellPopup() {
      return getToolbarFormatter()?.dismissSpellPopup();
    },

    applyHeading(level = 0, target = null) {
      return Boolean(getToolbarFormatter()?.applyHeading(level, target));
    },

    insertNewline(target = null, iframe = null) {
      return Boolean(getKeystrokeEngine()?.insertNewline(target, iframe));
    },

    typeEnter(target = null, iframe = null) {
      return this.insertNewline(target, iframe);
    },

    triggerSingleMenuClick(el) {
      return Boolean(getToolbarFormatter()?.triggerSingleMenuClick(el));
    },

    async insertPageBreak(target = null, iframe = null) {
      return Boolean(await getToolbarFormatter()?.insertPageBreak(target, iframe));
    },

    insertTab(target = null, iframe = null) {
      return Boolean(getKeystrokeEngine()?.insertTab(target, iframe));
    },

    resolveKeyDescriptor(ch) {
      return getKeystrokeEngine()?.resolveKeyDescriptor(ch);
    },

    async typeText(text, target = null, iframe = null) {
      return Boolean(await getKeystrokeEngine()?.typeText(text, target, iframe, {
        shouldAbort: () => this.abortRequested
      }));
    },

    insertCharFast(ch, tgt, ifrDoc) {
      return getKeystrokeEngine()?.insertCharFast(ch, tgt, ifrDoc) || false;
    },

    insertChar(ch, target = null, iframe = null) {
      return Boolean(getKeystrokeEngine()?.insertChar(ch, target, iframe));
    },

    isChapterHeadingText(text) {
      return Boolean(getDraftParser()?.isChapterHeadingText(text));
    },

    isHeadingLine(line) {
      return Boolean(getDraftParser()?.isHeadingLine(line));
    },

    isPipeTableRow(line) {
      return Boolean(getDraftParser()?.isPipeTableRow(line));
    },

    parseMarkdownTable(block) {
      return getDraftParser()?.parseMarkdownTable(block) || null;
    },

    splitIntoParagraphs(text) {
      return getDraftParser()?.splitIntoParagraphs(text) || [];
    },

    isTableOfContentsLine(rawLine) {
      return Boolean(getDraftParser()?.isTableOfContentsLine(rawLine));
    },

    parseLineHeading(rawLine) {
      return getDraftParser()?.parseLineHeading(rawLine) || {
        level: 0, text: "", isHeading: false, fontSize: 12, isBold: false, align: "justify"
      };
    },

    isHeaderOrFooterNode(el) {
      if (!el || typeof el.closest !== "function") return false;
      try {
        return Boolean(
          el.closest(
            ".kix-page-header, .kix-page-footer, .kix-header-footer, .docs-headerfooter-bar, .kix-header-footer-bar, .appsKixClientUiWizHeaderFooterSurfaceDescription, [class*='HeaderFooterSurface'], [class*='headerFooterSurface']"
          )
        );
      } catch {
        return false;
      }
    },

    queryBodyTextNodes(selector) {
      return Array.from(document.querySelectorAll(selector)).filter((el) => !this.isHeaderOrFooterNode(el));
    },

    hasExistingDocumentContent() {
      if (this.hasTypedAnyContentInSession) return true;
      const domNodes = this.queryBodyTextNodes(".kix-lineview-text-block, .kix-paragraphrenderer");
      for (const n of domNodes) {
        if ((n.textContent || "").replace(/\u00A0|\u200B/g, "").trim().length > 0) {
          return true;
        }
      }
      // Google Docs Canvas mode renders lines inside SVG/canvas aria-label elements
      const canvasLabels = this.queryBodyTextNodes(".kix-canvas-tile-content [aria-label], .kix-page-content-wrapper [aria-label]");
      for (const el of canvasLabels) {
        const lbl = (el.getAttribute?.("aria-label") || "").replace(/\u00A0|\u200B/g, "").trim();
        if (lbl.length > 2) return true;
      }
      if (document.querySelectorAll(".kix-page, .kix-page-paginated").length > 1) return true;
      return false;
    },

    isCursorOnEmptyTrailingPage() {
      const pages = Array.from(document.querySelectorAll(".kix-page, .kix-page-paginated"));
      if (pages.length === 0) return false;
      // Google Docs Canvas mode leaves .kix-page textContent empty on all pages;
      // only trust empty-trailing check if at least one page exposes DOM text.
      const hasAnyPageDomText = pages.some((p) => (p.textContent || "").replace(/\u00A0|\u200B/g, "").trim().length > 0);
      if (!hasAnyPageDomText) return false;
      const lastPage = pages[pages.length - 1];
      const txt = (lastPage.textContent || "").replace(/\u00A0|\u200B/g, "").trim();
      return txt.length === 0;
    },

    shouldInsertChapterPageBreak(ctx, index, hInfo, block, isTocLine) {
      if (ctx.lastInsertedWasPageBreak) return false;
      const isTocHeader = Boolean(/^DAFTAR\s+ISI/i.test(block));
      if (isTocLine && !isTocHeader) return false;
      const isChapterHeading = Boolean(
        isTocHeader || (hInfo && hInfo.isHeading && hInfo.level === 1 && !hInfo.isDocTitle)
      );
      if (!isChapterHeading) return false;
      if (index === 0) {
        return Boolean(ctx.hasExistingDocContent && !ctx.cursorOnEmptyTrailingPage);
      }
      return Boolean(!ctx.prevWasDocTitle && ctx.hasContentSinceBreak);
    },

    /**
     * PROTOKOL UTAMA: Langsung Selesai Satu Draf (Instant Whole Draft)
     * Mengintegrasikan:
     * - Ukuran font: Judul Utama (16 pt bold, Center), Bab (14 pt bold, Center), Sub-judul (12 pt bold, Left), Isi (12 pt normal, Justify)
     * - Indentasi 1x Tab (~1.27 cm) di setiap awal paragraf baru
     * - Format Rata Kanan-Kiri (Justify)
     * - Daftar Isi bebas tab
     * - Bebas popup spellcheck
     * - Resilient terhadap batas halaman (anti-cutoff)
     */
    async typeDraft(rawText, options = {}) {
      if (!rawText || rawText.length === 0) {
        if (options.onComplete) options.onComplete();
        return true;
      }

      this.isTyping = true;
      this.isPaused = false;
      this.pauseRequested = false;
      this.abortRequested = false;

      try {
        if (document.activeElement && typeof document.activeElement.blur === "function") {
          document.activeElement.blur();
        }

        this.focusEditor();
        if (CursorNavigator && typeof CursorNavigator.exitHeaderFooterIfActive === "function") {
          await CursorNavigator.exitHeaderFooterIfActive();
        }

        let target = this.getEditorTarget();
        let iframe = this.getEditorIframe();
        if (!target) {
          this.isTyping = false;
          if (options.onError) options.onError("Target editor Google Docs tidak ditemukan.");
          return false;
        }

        const cleanText = this.cleanMarkdownForDocs(rawText);
        const paragraphs = this.splitIntoParagraphs(cleanText);
        const total = paragraphs.length;

        if (total === 0) {
          this.isTyping = false;
          if (options.onComplete) options.onComplete();
          return true;
        }

        const hasExistingDocContent = this.hasExistingDocumentContent();
        const cursorOnEmptyTrailingPage = this.isCursorOnEmptyTrailingPage();

        // SMART POSITIONING PROTOCOL:
        if (options.targetSection && CursorNavigator) {
          await CursorNavigator.moveToSection(options.targetSection);
        } else if (options.targetPosition === "end" || options.isContinuation || options.targetPosition !== "cursor") {
          if (CursorNavigator) {
            await CursorNavigator.ensureContinuationPosition();
          }
        }

        target = this.getEditorTarget();
        iframe = this.getEditorIframe();

        // Standarisasi awal naskah: Kalibrasi ke 12pt, unbold, dan Rata Kanan-Kiri (Justify)
        await this.calibrateTo12(target, iframe);

        // Inisialisasi konteks pengetikan draf untuk mendukung jeda & lanjutkan (pause/resume)
        this.currentDraftContext = {
          paragraphs,
          currentIndex: 0,
          inTocBlock: false,
          hasExistingDocContent,
          cursorOnEmptyTrailingPage,
          lastInsertedWasPageBreak: false,
          hasContentSinceBreak: false,
          prevWasDocTitle: false,
          options
        };

        return await this.runDraftLoop(this.currentDraftContext);
      } catch (err) {
        this.isTyping = false;
        this.isPaused = false;
        this.currentDraftContext = null;
        if (options.onError) options.onError(err?.message || String(err));
        return false;
      }
    },

    /**
     * Loop pengetikan alinea yang dapat dijeda (pause) dan dilanjutkan (resume) secara mulus.
     */
    async runDraftLoop(ctx) {
      if (!ctx || !Array.isArray(ctx.paragraphs)) return false;

      const paragraphs = ctx.paragraphs;
      const total = paragraphs.length;
      const options = ctx.options || {};
      const { onProgress, onComplete, onPause, onCancel, onError } = options;

      let target = this.getEditorTarget();
      let iframe = this.getEditorIframe();
      this.dismissSpellPopup();

      for (let i = ctx.currentIndex; i < total; i++) {
        // 1. Cek pembatalan total
        if (this.abortRequested) {
          this.isTyping = false;
          this.isPaused = false;
          this.abortRequested = false;
          this.currentDraftContext = null;
          if (onCancel) onCancel();
          return false;
        }

        // 2. Cek permintaan jeda pengetikan (Pause)
        if (this.pauseRequested) {
          this.isPaused = true;
          this.pauseRequested = false;
          ctx.currentIndex = i; // simpan alinea yang belum diketik
          const percent = Math.round((i / total) * 100);
          if (onPause) {
            onPause({
              current: i,
              total,
              percent,
              paragraphIndex: i,
              totalParagraphs: total
            });
          }
          return false;
        }

        // Re-focus hanya jika target terdetach atau selection iframe kosong agar tidak mereset caret Kix berulang kali
        const hasEmptyIfrSel = iframe?.contentDocument?.getSelection?.()?.rangeCount === 0;
        if (!target || !target.isConnected || hasEmptyIfrSel) {
          this.focusEditor();
          target = this.getEditorTarget();
          iframe = this.getEditorIframe();
        }

        const block = paragraphs[i].trim();
        if (!block) {
          ctx.currentIndex = i + 1;
          continue;
        }

        // Deteksi status blok Daftar Isi
        if (/^DAFTAR\s+ISI/i.test(block)) {
          ctx.inTocBlock = true;
        } else if (ctx.inTocBlock && /^BAB\s+(?:[IVXLCDM]+|\d+)/i.test(block)) {
          ctx.inTocBlock = false;
        }

        const tableSpec = this.parseMarkdownTable(block);
        const hInfo = this.parseLineHeading(block);
        const isTocLine = !tableSpec && (ctx.inTocBlock || this.isTableOfContentsLine(block));

        if (this.shouldInsertChapterPageBreak(ctx, i, hInfo, block, isTocLine)) {
          await this.insertPageBreak(target, iframe);
          ctx.lastInsertedWasPageBreak = true;
          ctx.hasContentSinceBreak = false;
          this.focusEditor();
          target = this.getEditorTarget();
          iframe = this.getEditorIframe();
        }

        if (tableSpec && window.GTyipeStructureInserter?.insertTable) {
          await this.changeFontSize(12, target, iframe);
          await this.setBold(false, target, iframe);
          this.applyAlignment("left", target, iframe);
          await window.GTyipeStructureInserter.insertTable(tableSpec);
          this.insertNewline(target, iframe);
          await this.changeFontSize(12, target, iframe);
          this.applyAlignment("justify", target, iframe);
        } else if (hInfo.isHeading && !isTocLine) {
          // ========================================================
          // EKSEKUSI FORMAT JUDUL (HEADINGS):
          // - Judul Dokumen Utama: 16 pt, BOLD, Center + 1 BARIS KOSONG PEMISAH
          // - Judul Bab (BAB 1 / KATA PENGANTAR): 14 pt, BOLD, Center + 1 BARIS KOSONG PEMISAH
          // - Sub-judul (1.1): 12 pt, BOLD, Left + 1 BARIS KOSONG PEMISAH
          // - Sub-sub-judul (1.1.1): 12 pt, BOLD, Left + 1 BARIS KOSONG PEMISAH
          // ATURAN MUTLAK: DILARANG MENYATU DENGAN TEKS DI SEKITARNYA!
          // ========================================================
          await this.changeFontSize(hInfo.fontSize, target, iframe);
          await this.setBold(true, target, iframe);
          this.applyAlignment(hInfo.align || "center", target, iframe);

          // Ketik teks judul ke Google Docs
          await this.typeText(hInfo.text, target, iframe);

          // Selesaikan baris judul (Enter 1)
          this.insertNewline(target, iframe);

          // WAJIB: Masukkan 1 baris kosong pemisah (Enter 2)
          // Menjamin Judul Utama, Judul Bab, dan Sub-bab TIDAK PERNAH MENYATU dengan teks di bawahnya!
          this.insertNewline(target, iframe);

          // Kembalikan ke standar teks isi (12 pt, unbold, Justified)
          await this.changeFontSize(12, target, iframe);
          await this.setBold(false, target, iframe);
          this.applyAlignment("justify", target, iframe);
        } else if (isTocLine) {
          // ========================================================
          // EKSEKUSI BARIS DAFTAR ISI (TABLE OF CONTENTS)
          // Header Daftar Isi: 14 pt BOLD, Center
          // Baris entri daftar isi: 12 pt NORMAL, Left, BEBAS TAB!
          // ========================================================
          const isTocHeader = /^DAFTAR\s+ISI/i.test(block);
          if (isTocHeader) {
            await this.changeFontSize(14, target, iframe);
            await this.setBold(true, target, iframe);
            this.applyAlignment("center", target, iframe);
          } else {
            await this.changeFontSize(12, target, iframe);
            await this.setBold(false, target, iframe);
            this.applyAlignment("left", target, iframe);
          }

          const cleanTocText = block.replace(/^\[(?:JUDUL_\d|H\d)\]\s*/i, "").trim();
          await this.typeText(cleanTocText, target, iframe);

          this.insertNewline(target, iframe);
          if (isTocHeader) {
            this.insertNewline(target, iframe);
          }

          // Kembalikan ke standar teks isi jika selesai baris TOC
          await this.changeFontSize(12, target, iframe);
          await this.setBold(false, target, iframe);
          this.applyAlignment("justify", target, iframe);
        } else {
          // ========================================================
          // EKSEKUSI PARAGRAF BIASA / ISI DOKUMEN:
          // - Ukuran font: 12 pt
          // - Format font: NORMAL (unbold)
          // - Format alinea: RATA KANAN-KIRI (Justify)
          // - Indentasi: WAJIB 1x TAB (~1.27 cm) di awal kalimat pertama
          // ========================================================
          await this.changeFontSize(12, target, iframe);
          await this.setBold(false, target, iframe);
          this.applyAlignment("justify", target, iframe);

          const isList = /^[-*•]\s+/.test(block) || /^\d+\.\s+/.test(block);
          let textToType = block;

          if (textToType.startsWith("\t")) {
            textToType = textToType.replace(/^\t+/, "");
          }

          // WAJIB 1x Tab pada awal paragraf baru jika bukan daftar poin
          if (!isList && textToType.length > 0) {
            this.insertTab(target, iframe);
          }

          // Ketik teks alinea menggunakan sequence event keyboard asli Docs
          await this.typeText(textToType, target, iframe);

          this.insertNewline(target, iframe);

          // Jika blok berikutnya adalah Sub-bab baru:
          // Tambahkan 1 baris kosong pemisah agar sub-bab TIDAK PERNAH MENYATU dengan teks paragraf sebelumnya!
          // Untuk Bab level 1 baru, pemisahan halaman ditangani via Page Break sebelum bab baru dimulai.
          if (i + 1 < total) {
            const nextBlock = paragraphs[i + 1].trim();
            const nextHInfo = this.parseLineHeading(nextBlock);
            const isNextChapter = nextHInfo.isHeading && nextHInfo.level === 1 && !nextHInfo.isDocTitle;
            if (nextHInfo.isHeading && !this.isTableOfContentsLine(nextBlock) && !isNextChapter) {
              this.insertNewline(target, iframe);
            }
          }
        }

        ctx.lastInsertedWasPageBreak = false;
        ctx.hasContentSinceBreak = true;
        this.hasTypedAnyContentInSession = true;
        ctx.prevWasDocTitle = Boolean(hInfo.isHeading && hInfo.isDocTitle);
        ctx.currentIndex = i + 1;
        const percent = Math.round(((i + 1) / total) * 100);
        if (onProgress) {
          onProgress({
            current: i + 1,
            total,
            percent,
            paragraphIndex: i + 1,
            totalParagraphs: total
          });
        }

        // Yield event loop singkat antar alinea agar Kix reconciler & Google Drive save flush bersih
        if (i + 1 < total) {
          await new Promise((res) => setTimeout(res, 2));
        }
      }

      this.isTyping = false;
      this.isPaused = false;
      this.pauseRequested = false;
      this.currentDraftContext = null;
      if (onComplete) onComplete();
      return true;
    },

    /**
     * Hentikan sementara (Pause) pengetikan draf.
     */
    pause() {
      if (this.isTyping && !this.isPaused) {
        this.pauseRequested = true;
        return true;
      }
      return false;
    },

    /**
     * Lanjutkan kembali (Resume) pengetikan draf dari posisi terakhir.
     */
    resume() {
      if (this.isTyping && this.isPaused && this.currentDraftContext) {
        this.isPaused = false;
        this.pauseRequested = false;
        const ctx = this.currentDraftContext;
        if (ctx.options && typeof ctx.options.onResume === "function") {
          const total = ctx.paragraphs.length;
          const pct = total > 0 ? Math.round((ctx.currentIndex / total) * 100) : 0;
          ctx.options.onResume({ percent: pct });
        }
        this.focusEditor();
        return this.runDraftLoop(ctx);
      }
      return false;
    },

    /**
     * Navigasi Satu Tombol: Bergantian Hentikan / Lanjutkan Pengetikan.
     */
    togglePauseResume() {
      if (!this.isTyping) return false;
      if (this.isPaused) {
        return this.resume();
      } else {
        return this.pause();
      }
    },

    async typeParagraphs(rawText, options = {}) {
      return this.typeDraft(rawText, options);
    },

    instantInsert(rawText, options = {}) {
      return this.typeDraft(rawText, options);
    },

    async typeStream(text, options = {}) {
      return this.typeDraft(text, options);
    },

    stop() {
      if (this.isTyping) {
        this.abortRequested = true;
        this.isTyping = false;
        this.isPaused = false;
        this.pauseRequested = false;
        if (this.currentDraftContext && this.currentDraftContext.options?.onCancel) {
          this.currentDraftContext.options.onCancel();
        }
        this.currentDraftContext = null;
      }
    }
  };

  /**
   * ==========================================================================
   * SMART CURSOR NAVIGATOR ENGINE (Gerak-gerakin Kursor & Pencari Bagian Tepat)
   * Memungkinkan GTyipe menavigasikan kursor ke atas, ke bawah, ke bab/judul
   * spesifik, atau mencari cuplikan teks di dokumen untuk perbaikan draf.
   * ==========================================================================
   */
  const CursorNavigator = {
    getEditorTarget() {
      return AutoTyper.getEditorTarget();
    },

    getEditorIframe() {
      return AutoTyper.getEditorIframe();
    },

    /**
     * Gerakkan kursor ke paling atas dokumen (Ctrl + Home).
     */
    moveToTop() {
      const tgt = this.getEditorTarget();
      const ifr = this.getEditorIframe();
      AutoTyper.focusEditor();

      const eventTargets = [
        tgt,
        ifr?.contentDocument?.body,
        ifr?.contentDocument,
        ifr?.contentWindow,
        document.activeElement
      ].filter(Boolean);

      for (const t of eventTargets) {
        try {
          t.dispatchEvent(new KeyboardEvent("keydown", {
            key: "Home",
            code: "Home",
            keyCode: 36,
            which: 36,
            ctrlKey: true,
            bubbles: true,
            cancelable: true,
            composed: true
          }));
          t.dispatchEvent(new KeyboardEvent("keyup", {
            key: "Home",
            code: "Home",
            keyCode: 36,
            which: 36,
            ctrlKey: true,
            bubbles: true,
            cancelable: true,
            composed: true
          }));
        } catch {}
      }

      return true;
    },

    isElementVisible(el) {
      if (!el) return false;
      try {
        const st = window.getComputedStyle ? window.getComputedStyle(el) : el.style;
        if (st && (st.display === "none" || st.visibility === "hidden" || st.opacity === "0")) {
          return false;
        }
        if (typeof el.getBoundingClientRect === "function") {
          const rect = el.getBoundingClientRect();
          if (rect && rect.width <= 0 && rect.height <= 0) return false;
        }
      } catch {}
      return true;
    },

    findVisibleHeaderFooterBar() {
      const sel =
        ".docs-headerfooter-bar, .kix-header-footer-bar, .kix-page-header-active, .kix-page-footer-active, .kix-header-footer-editor, .appsKixClientUiWizHeaderFooterSurfaceDescription, [class*='HeaderFooterSurface'], [class*='headerFooterSurface']";
      const list = Array.from(document.querySelectorAll(sel) || []);
      const firstMatch = document.querySelector(sel);
      if (firstMatch && !list.includes(firstMatch)) list.push(firstMatch);
      for (const el of list) {
        if (this.isElementVisible(el)) return el;
      }
      return null;
    },

    clickBodyOutsideHeaderFooter(activeBarEl, extraYOffset = 0) {
      const bodyNodes = AutoTyper.queryBodyTextNodes(".kix-paragraphrenderer, .kix-lineview");
      const pageSel = ".kix-page-content-wrapper, .kix-page, .kix-page-paginated";
      const pageCandidates = Array.from(document.querySelectorAll(pageSel) || []);
      const firstPage = document.querySelector(pageSel);
      if (firstPage && !pageCandidates.includes(firstPage)) pageCandidates.push(firstPage);
      const visiblePages = pageCandidates.filter((el) => !AutoTyper.isHeaderOrFooterNode(el) && this.isElementVisible(el));
      const containerTarget = bodyNodes[0]
        || visiblePages[0]
        || document.querySelector(".kix-paginateddocumentplugin, .kix-appview-editor");
      if (!containerTarget || AutoTyper.isHeaderOrFooterNode(containerTarget)) return false;

      try {
        const rect = containerTarget.getBoundingClientRect?.();
        let clientX = rect && rect.width > 0 ? rect.left + rect.width * 0.5 : 0;
        if (typeof window.innerWidth === "number" && window.innerWidth > 0 && rect && rect.width > 0) {
          const visLeft = Math.max(rect.left + 20, 0);
          const visRight = Math.min(rect.right - 20, window.innerWidth - 20);
          if (visRight > visLeft) {
            clientX = Math.max(visLeft, Math.min(clientX, visRight));
          }
        }

        let clientY = rect && rect.height > 0 ? rect.top + rect.height * 0.5 : 0;
        if (bodyNodes.length === 0 && rect && rect.height > 0) {
          const barRect = activeBarEl?.getBoundingClientRect?.();
          if (barRect && barRect.height > 0) {
            const isFooter = /footer|kaki/i.test(activeBarEl?.textContent || "")
              || barRect.top > rect.top + rect.height * 0.5;
            if (isFooter) {
              const upperBound = Math.max(rect.top + 40, barRect.top - 80 - extraYOffset);
              clientY = Math.max(rect.top + 140, Math.min(upperBound, rect.top + rect.height * 0.45));
            } else {
              const minSafeY = barRect.bottom + 60 + extraYOffset;
              const desiredY = Math.max(minSafeY, rect.top + rect.height * 0.45);
              const maxPageY = rect.bottom - 40 > minSafeY ? rect.bottom - 140 : rect.bottom - 20;
              clientY = Math.max(minSafeY, Math.min(desiredY, Math.max(minSafeY, maxPageY)));
              if (typeof window.innerHeight === "number" && window.innerHeight > barRect.bottom + 40) {
                clientY = Math.min(clientY, Math.max(barRect.bottom + 40, window.innerHeight - 60));
              }
            }
          } else if (rect.height > 320) {
            clientY = rect.top + Math.min(Math.max(150 + extraYOffset, rect.height * 0.35), rect.height - 140);
          }
        }

        let clickTarget = containerTarget;
        if (typeof document.elementFromPoint === "function" && rect && rect.width > 0 && rect.height > 0) {
          try {
            const hit = document.elementFromPoint(clientX, clientY);
            if (
              hit &&
              !AutoTyper.isHeaderOrFooterNode(hit) &&
              !hit.closest?.("#gemini-agent-root, #gtyipe-root")
            ) {
              clickTarget = hit;
            }
          } catch {}
        }

        const opts = { bubbles: true, cancelable: true, view: window, clientX, clientY };
        if (typeof PointerEvent === "function") {
          clickTarget.dispatchEvent(new PointerEvent("pointerdown", opts));
        }
        clickTarget.dispatchEvent(new MouseEvent("mousedown", opts));
        if (typeof PointerEvent === "function") {
          clickTarget.dispatchEvent(new PointerEvent("pointerup", opts));
        }
        clickTarget.dispatchEvent(new MouseEvent("mouseup", opts));
        clickTarget.dispatchEvent(new MouseEvent("click", opts));
        return true;
      } catch {
        return false;
      }
    },

    dispatchIframeEscape() {
      const ifr = this.getEditorIframe();
      const tgt = this.getEditorTarget();
      // Target [contenteditable='true'] inside iframe (falling back to iframe body), never parent window/document.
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

    /**
     * Keluar dari mode editing Header/Footer agar pengetikan tidak masuk ke area nomor halaman.
     * Mendeteksi Wiz Canvas bar maupun Classic Header/Footer bar dan klik aman di area body.
     */
    async exitHeaderFooterIfActive() {
      const activeBar = this.findVisibleHeaderFooterBar();
      const headerFooterActive = Boolean(
        activeBar ||
        AutoTyper.isHeaderOrFooterNode(document.activeElement) ||
        AutoTyper.isHeaderOrFooterNode(document.querySelector(".kix-cursor"))
      );
      if (!headerFooterActive) return false;

      this.dispatchIframeEscape();
      this.clickBodyOutsideHeaderFooter(activeBar, 0);
      await new Promise((r) => setTimeout(r, 60));

      const stillOpenBar = this.findVisibleHeaderFooterBar();
      if (stillOpenBar) {
        this.dispatchIframeEscape();
        this.clickBodyOutsideHeaderFooter(stillOpenBar, 40);
        await new Promise((r) => setTimeout(r, 60));
      }

      AutoTyper.focusEditor();
      return true;
    },

    /**
     * Gerakkan kursor ke paling bawah dokumen (Ctrl + End & klik garis naskah terakhir).
     */
    async moveToBottom() {
      await this.exitHeaderFooterIfActive();
      const tgt = this.getEditorTarget();
      const ifr = this.getEditorIframe();
      AutoTyper.focusEditor();

      // 1. Coba klik ujung kanan baris/paragraf terakhir di DOM Docs (khusus body dokumen)
      // Catatan: pada Canvas mode tanpa .kix-paragraphrenderer/.kix-lineview, jangan klik tepi atas .kix-page-content-wrapper (zona Header).
      try {
        const textNodes = AutoTyper.queryBodyTextNodes(
          ".kix-paragraphrenderer, .kix-lineview, .kix-lineview-text-block"
        );
        if (textNodes.length > 0) {
          const lastEl = textNodes[textNodes.length - 1];
          lastEl.scrollIntoView?.({ behavior: "instant", block: "end" });
          const rect = lastEl.getBoundingClientRect?.();
          if (rect && rect.width > 0) {
            const clientX = rect.right - 2;
            const clientY = rect.top + (rect.height / 2);
            const mouseOpts = { bubbles: true, cancelable: true, view: window, clientX, clientY };
            lastEl.dispatchEvent(new MouseEvent("mousedown", mouseOpts));
            lastEl.dispatchEvent(new MouseEvent("mouseup", mouseOpts));
            lastEl.dispatchEvent(new MouseEvent("click", mouseOpts));
          }
        }
      } catch {}

      AutoTyper.focusEditor();

      const primaryEndTarget = tgt || ifr?.contentDocument?.body || ifr?.contentDocument;
      if (primaryEndTarget) {
        try {
          primaryEndTarget.dispatchEvent(new KeyboardEvent("keydown", {
            key: "End",
            code: "End",
            keyCode: 35,
            which: 35,
            ctrlKey: true,
            bubbles: true,
            cancelable: true,
            composed: true
          }));
          primaryEndTarget.dispatchEvent(new KeyboardEvent("keyup", {
            key: "End",
            code: "End",
            keyCode: 35,
            which: 35,
            ctrlKey: true,
            bubbles: true,
            cancelable: true,
            composed: true
          }));
        } catch {}
      }

      return true;
    },

    /**
     * PROTOKOL PENEMPATAN KELANJUTAN NASKAH RESMI:
     * Menjamin kursor diposisikan di akhir naskah dokumen pada baris baru yang bersih,
     * BUKAN di posisi acak tempat pointer mouse pengguna diklik.
     */
    async ensureContinuationPosition() {
      AutoTyper.focusEditor();
      await this.moveToBottom();
      await new Promise((r) => setTimeout(r, 10));

      const tgt = this.getEditorTarget();
      const ifr = this.getEditorIframe();

      // Jika dokumen sudah memiliki isi teks, masukkan baris baru (Enter) agar tidak menempel ke kalimat sebelumnya
      const hasBodyDomText = AutoTyper.queryBodyTextNodes(".kix-lineview-text-block").some(
        (n) => (n.textContent || "").replace(/\u00A0|\u200B/g, "").trim().length > 0
      );
      const hasText = Boolean(
        (window.PageLearner && window.PageLearner.getProfile()?.fullText?.trim()) ||
        hasBodyDomText
      );

      if (hasText) {
        AutoTyper.insertNewline(tgt, ifr);
        await new Promise((r) => setTimeout(r, 5));
      }

      AutoTyper.focusEditor();
      return true;
    },

    /**
     * Cari bagian/judul/bab atau cuplikan teks di dokumen dan tempatkan kursor di sana.
     * Mendukung pencarian outline Google Docs dan pencarian teks kanvas kix.
     */
    async moveToSection(sectionQuery) {
      if (!sectionQuery || typeof sectionQuery !== "string") return false;
      const q = sectionQuery.toLowerCase().trim();

      // Kasus khusus arah dokumen
      if (q.includes("paling atas") || q.includes("bagian atas") || q.includes("awal dokumen")) {
        return this.moveToTop();
      }
      if (q.includes("paling bawah") || q.includes("bagian bawah") || q.includes("akhir dokumen") || q.includes("lanjut") || q.includes("kelanjutan")) {
        return this.ensureContinuationPosition();
      }

      // 1. Coba klik Google Docs Document Outline jika query berupa Judul/Bab
      const outlineItems = document.querySelectorAll(
        ".docs-navigation-tab-button, .navigation-item, .docs-navigation-item, [role='treeitem']"
      );
      for (const item of outlineItems) {
        const txt = item.textContent?.toLowerCase() || "";
        if (txt.includes(q)) {
          item.click();
          await new Promise((r) => setTimeout(r, 80));
          AutoTyper.focusEditor();
          return true;
        }
      }

      await this.exitHeaderFooterIfActive();

      // 2. Cari di elemen paragraf dan baris yang dirender di kanvas editor Google Docs (khusus body dokumen)
      const paragraphs = AutoTyper.queryBodyTextNodes(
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

          const opts = { bubbles: true, cancelable: true, view: window, clientX, clientY };
          p.dispatchEvent(new MouseEvent("mousedown", opts));
          p.dispatchEvent(new MouseEvent("mouseup", opts));
          p.dispatchEvent(new MouseEvent("click", opts));

          AutoTyper.focusEditor();
          return true;
        }
      }

      // 3. Fallback: Dispatch shortcut find Google Docs (Ctrl+F)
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

  AutoTyper.cursor = CursorNavigator;
  window.AutoTyper = AutoTyper;
  window.CursorNavigator = CursorNavigator;
})();
