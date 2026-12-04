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
  const getCursorNavigator = () =>
    globalThis.GTyipeCursorNavigator ||
    (typeof require === "function" ? require("./typer/cursor_navigator.js") : null);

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
    currentHeadingStyle: 0,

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

    isListActive(listType = "numbered") {
      return Boolean(getToolbarFormatter()?.isListActive?.(listType));
    },

    async exitActiveList(target = null, iframe = null) {
      return Boolean(await getToolbarFormatter()?.exitActiveList?.(target, iframe));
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
      await this.applyParagraphStyle(0, target, iframe);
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

    isParagraphHeadingActive() {
      return Boolean(getToolbarFormatter()?.isParagraphHeadingActive?.());
    },

    async applyParagraphStyle(styleLevel = 0, target = null, iframe = null) {
      const fn = getToolbarFormatter()?.applyParagraphStyle;
      if (typeof fn === "function") {
        return Boolean(await fn(styleLevel, target, iframe, this));
      }
      const lvl = styleLevel === "title" ? 1 : (parseInt(styleLevel, 10) || 0);
      this.currentHeadingStyle = styleLevel;
      return this.applyHeading(lvl, target);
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

    async typeText(text, target = null, iframe = null, opts = {}) {
      if (!opts?.allowHeaderFooter && this.isHeaderFooterLocked(getCursorNavigator())) {
        return false;
      }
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
      return Boolean(getCursorNavigator()?.isHeaderOrFooterNode(el));
    },

    isHeaderFooterLocked(nav = null) {
      const navigator = nav || getCursorNavigator();
      if (navigator?.isHeaderFooterActive?.()) return true;
      if (navigator?.findVisibleHeaderFooterBar?.()) return true;
      if (this.isHeaderOrFooterNode(document.activeElement)) return true;
      if (this.isHeaderOrFooterNode(document.querySelector?.(".kix-cursor"))) return true;
      return false;
    },

    queryBodyTextNodes(selector) {
      return getCursorNavigator()?.queryBodyTextNodes(selector) || [];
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
        if (globalThis.GTyipeDocsUiDriver?.closeMenus) {
          await globalThis.GTyipeDocsUiDriver.closeMenus({ onlyIfOpen: true });
        }

        const nav = getCursorNavigator();
        this.focusEditor();
        if (nav && typeof nav.exitHeaderFooterIfActive === "function") {
          await nav.exitHeaderFooterIfActive();
        }
        if (this.isHeaderFooterLocked(nav)) {
          this.isTyping = false;
          if (options.onError) {
            options.onError("DIBLOKIR (Aturan Mutlak): Kursor masih berada di area Header/Footer (slot nomor halaman). GTyipe dilarang menulis isi naskah di slot halaman. Klik area tengah halaman dokumen lalu coba lagi.");
          }
          return false;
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
        if (options.targetSection && nav) {
          await nav.moveToSection(options.targetSection);
        } else if (options.targetPosition === "end" || options.isContinuation || options.targetPosition !== "cursor") {
          if (nav) {
            await nav.ensureContinuationPosition();
          }
        }
        if (this.isHeaderFooterLocked(nav)) {
          this.isTyping = false;
          if (options.onError) {
            options.onError("DIBLOKIR (Aturan Mutlak): Kursor masih berada di area Header/Footer (slot nomor halaman). GTyipe dilarang menulis isi naskah di slot halaman. Klik area tengah halaman dokumen lalu coba lagi.");
          }
          return false;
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

        const nav = getCursorNavigator();
        if (this.isHeaderFooterLocked(nav)) {
          if (nav?.exitHeaderFooterIfActive) {
            await nav.exitHeaderFooterIfActive();
          }
          if (this.isHeaderFooterLocked(nav)) {
            this.isTyping = false;
            this.isPaused = false;
            this.currentDraftContext = null;
            if (onError) {
              onError("DIBLOKIR (Aturan Mutlak): Kursor masuk ke area Header/Footer (slot nomor halaman). Pengetikan dihentikan.");
            }
            return false;
          }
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
        const numberedMatch = !tableSpec && !hInfo.isHeading && !isTocLine ? block.match(/^\d+[.)]\s+(.*)$/) : null;
        const bulletMatch = !tableSpec && !hInfo.isHeading && !isTocLine ? block.match(/^[-*•]\s+(.*)$/) : null;
        const isListBlock = Boolean(numberedMatch || bulletMatch);

        if (!isListBlock && (this.isListActive("numbered") || this.isListActive("bullet"))) {
          await this.exitActiveList(target, iframe);
        }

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
          // EKSEKUSI FORMAT JUDUL (HEADINGS & OUTLINE DOCS):
          // - Judul Dokumen Utama: Title (16 pt, BOLD, Center)
          // - Judul Bab / Bagian Utama: Heading 1 (14 pt, BOLD, Center)
          // - Sub-judul (1.1): Heading 2 (12 pt, BOLD, Left)
          // - Sub-sub-judul (1.1.1): Heading 3 (12 pt, BOLD, Left)
          // ATURAN MUTLAK: Judul WAJIB terpisah ke paragraf sendiri dan langsung di-reset ke Normal text (0) setelah Enter!
          // ========================================================
          const headingStyle = hInfo.isDocTitle ? "title" : Math.max(1, Math.min(3, hInfo.level || 1));
          await this.applyParagraphStyle(headingStyle, target, iframe);
          await this.changeFontSize(hInfo.fontSize, target, iframe);
          await this.setBold(true, target, iframe);
          this.applyAlignment(hInfo.align || "center", target, iframe);

          // Ketik teks judul ke Google Docs
          await this.typeText(hInfo.text, target, iframe);

          // Selesaikan baris judul (Enter 1), lalu paksa kembali ke Normal text agar judul tidak pernah menyatu dengan isi
          this.insertNewline(target, iframe);
          await this.applyParagraphStyle(0, target, iframe);

          // WAJIB: Masukkan 1 baris kosong pemisah (Enter 2) dalam kondisi Normal text
          this.insertNewline(target, iframe);
          if (this.isParagraphHeadingActive()) {
            await this.applyParagraphStyle(0, target, iframe);
          }

          // Kembalikan ke standar teks isi (12 pt, unbold, Justified)
          await this.changeFontSize(12, target, iframe);
          await this.setBold(false, target, iframe);
          this.applyAlignment("justify", target, iframe);
        } else if (isTocLine) {
          if (this.currentHeadingStyle !== 0 || this.isParagraphHeadingActive()) {
            await this.applyParagraphStyle(0, target, iframe);
          }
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

          const rawTocText = block.replace(/^\[(?:JUDUL_\d|H\d)\]\s*/i, "").trim();
          const cleanTocText = getDraftParser()?.normalizeChapterHeadingRoman?.(rawTocText) || rawTocText;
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
          // Pastikan isi dokumen / daftar SELALU memakai gaya Normal text (bukan gaya Heading)
          if (this.currentHeadingStyle !== 0 || this.isParagraphHeadingActive()) {
            await this.applyParagraphStyle(0, target, iframe);
          }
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

          const isList = isListBlock;
          let textToType = block;

          if (textToType.startsWith("\t")) {
            textToType = textToType.replace(/^\t+/, "");
          }

          // Cegah nomor/bullet ganda jika Google Docs sudah otomatis melanjutkan daftar
          if (numberedMatch && this.isListActive("numbered")) {
            textToType = numberedMatch[1];
          } else if (bulletMatch && this.isListActive("bullet")) {
            textToType = bulletMatch[1];
          }

          // WAJIB 1x Tab pada awal paragraf baru jika bukan daftar poin
          if (!isList && textToType.length > 0) {
            this.insertTab(target, iframe);
          }

          // Ketik teks alinea menggunakan sequence event keyboard asli Docs
          await this.typeText(textToType, target, iframe);

          // Jangan tekan Enter di ujung poin daftar terakhir agar Docs tidak memunculkan nomor kosong (mis. "3. |")
          if (!isList || i + 1 < total) {
            this.insertNewline(target, iframe);
            if (isList && i + 1 < total) {
              await new Promise((r) => setTimeout(r, 15));
            }
          }

          // Jika blok berikutnya adalah Sub-bab baru:
          // Tambahkan 1 baris kosong pemisah agar sub-bab TIDAK PERNAH MENYATU dengan teks paragraf sebelumnya!
          // Untuk Bab level 1 baru, pemisahan halaman ditangani via Page Break sebelum bab baru dimulai.
          if (i + 1 < total) {
            const nextBlock = paragraphs[i + 1].trim();
            const nextHInfo = this.parseLineHeading(nextBlock);
            const isNextChapter = nextHInfo.isHeading && nextHInfo.level === 1 && !nextHInfo.isDocTitle;
            if (nextHInfo.isHeading && !this.isTableOfContentsLine(nextBlock) && !isNextChapter) {
              if (isList) {
                await this.exitActiveList(target, iframe);
              }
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

  const CursorNavigator = getCursorNavigator();
  AutoTyper.cursor = CursorNavigator;
  window.AutoTyper = AutoTyper;
  window.CursorNavigator = CursorNavigator;
})();
