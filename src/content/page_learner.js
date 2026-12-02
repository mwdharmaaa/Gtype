/**
 * GTyipe - Google Docs Page Learner Engine
 * Inspects active Google Docs typography, layout, margins, paragraph structure,
 * and document writing style to guide AI generation.
 */

(function initPageLearner() {
  const PageLearner = {
    cachedProfile: null,

    /**
     * Dapatkan judul dokumen aktif Google Docs.
     */
    getDocTitle() {
      const titleInput = document.querySelector(".docs-title-input") || document.querySelector("#docs-title-widget input");
      if (titleInput && titleInput.value && titleInput.value.trim()) {
        return titleInput.value.trim();
      }
      const labelInner = document.querySelector(".docs-title-input-label-inner");
      if (labelInner && labelInner.textContent && labelInner.textContent.trim()) {
        return labelInner.textContent.trim();
      }
      const rawTitle = document.title || "";
      const cleaned = rawTitle.replace(/\s*-\s*Google (?:Dokumen|Docs).*$/i, "").trim();
      return cleaned || "Dokumen Google Docs";
    },

    isHeaderOrFooterElement(el) {
      if (window.CursorNavigator?.isHeaderOrFooterNode) {
        return window.CursorNavigator.isHeaderOrFooterNode(el);
      }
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

    getFullTextCollector() {
      return window.GTyipeFullTextCollector ||
        (typeof require === "function" ? require("./learner/full_text_collector.js") : null);
    },

    buildDocInfo(docTitle, cleanParagraphs, maxLength = 120000) {
      const fullText = cleanParagraphs.join("\n\n").slice(0, maxLength);
      const totalWords = fullText.trim() ? fullText.trim().split(/\s+/).length : 0;
      const totalChars = fullText.length;

      const outlineExtractor = window.GTyipeOutlineExtractor ||
        (typeof require === "function" ? require("./learner/outline_extractor.js") : null);
      const { outline, lastHeading, lastParagraphs, lastParagraphText, continuationHint } =
        outlineExtractor ? outlineExtractor.extractOutlineAndHints(cleanParagraphs) : {
          outline: [], lastHeading: "", lastParagraphs: [], lastParagraphText: "", continuationHint: ""
        };

      return {
        docTitle,
        fullText,
        paragraphs: cleanParagraphs,
        outline,
        lastHeading,
        lastParagraphs,
        lastParagraphText,
        continuationHint,
        wordCount: totalWords,
        paragraphCount: cleanParagraphs.length,
        charCount: totalChars
      };
    },

    /**
     * Ekstraksi teks lengkap, outline, statistik, dan titik henti penulisan dokumen.
     */
    extractFullDocument(maxLength = 120000) {
      const docTitle = this.getDocTitle();
      const paragraphs = [];

      // 1. Primary: Ambil setiap alinea dari .kix-paragraphrenderer (kecuali header/footer)
      const rendererNodes = document.querySelectorAll(".kix-paragraphrenderer");
      if (rendererNodes && rendererNodes.length > 0) {
        for (const node of rendererNodes) {
          if (this.isHeaderOrFooterElement(node)) continue;
          const raw = (node.textContent || node.innerText || "")
            .replace(/\u00A0/g, " ")
            .replace(/\u200B/g, "")
            .trim();
          if (raw && raw.length > 0) {
            paragraphs.push(raw);
          }
        }
      }

      // 2. Fallback: Ekstrak dari .kix-lineview jika paragraphrenderer kosong
      if (paragraphs.length === 0) {
        const lineNodes = document.querySelectorAll(".kix-lineview");
        let currentPara = [];
        for (const line of lineNodes) {
          if (this.isHeaderOrFooterElement(line)) continue;
          const raw = (line.textContent || line.innerText || "")
            .replace(/\u00A0/g, " ")
            .replace(/\u200B/g, "")
            .trim();
          if (raw) {
            currentPara.push(raw);
          } else if (currentPara.length > 0) {
            paragraphs.push(currentPara.join(" "));
            currentPara = [];
          }
        }
        if (currentPara.length > 0) {
          paragraphs.push(currentPara.join(" "));
        }
      }

      // 3. Fallback: Ekstrak dari Canvas SVG aria-label (mode Canvas Google Docs)
      if (paragraphs.length === 0) {
        const canvasNodes = document.querySelectorAll(".kix-canvas-tile-content [aria-label], .kix-page-content-wrapper [aria-label]");
        for (const node of canvasNodes) {
          if (this.isHeaderOrFooterElement(node)) continue;
          const raw = (node.getAttribute?.("aria-label") || "").replace(/\u00A0/g, " ").replace(/\u200B/g, "").trim();
          if (raw && raw.length > 1) {
            paragraphs.push(raw);
          }
        }
      }

      // 4. Fallback: Ekstrak dari .kix-appview-editor
      if (paragraphs.length === 0) {
        const editor = document.querySelector(".kix-appview-editor");
        if (editor) {
          const raw = (editor.textContent || editor.innerText || "")
            .replace(/\u00A0/g, " ")
            .replace(/\u200B/g, "");
          const lines = raw.split(/\n+/).map(p => p.trim()).filter(Boolean);
          for (const l of lines) {
            paragraphs.push(l);
          }
        }
      }

      // Bersihkan dan de-duplikasi paragraf yang berulang akibat rendering ganda
      let cleanParagraphs = [];
      for (let i = 0; i < paragraphs.length; i++) {
        const p = paragraphs[i];
        if (i === 0 || p !== paragraphs[i - 1]) {
          cleanParagraphs.push(p);
        }
      }

      // 5. Jika halaman Canvas di luar viewport terdeteksi kosong, cek DOCS_modelChunk tersemat
      const collector = this.getFullTextCollector();
      if (collector?.hasUnrenderedCanvasPages?.(document)) {
        const modelParas = collector.extractModelChunkParagraphs?.(document) || [];
        if (modelParas.join("\n").length > cleanParagraphs.join("\n").length) {
          cleanParagraphs = modelParas;
        }
      }

      return this.buildDocInfo(docTitle, cleanParagraphs, maxLength);
    },

    getTypographyDetector() {
      return window.GTyipeTypographyDetector ||
        (typeof require === "function" ? require("./learner/typography_detector.js") : null);
    },

    detectFontFamily() {
      return this.getTypographyDetector()?.detectFontFamily() || "Times New Roman";
    },

    detectFontSize() {
      return this.getTypographyDetector()?.detectFontSize() || "12pt";
    },

    detectMarginsAndPage() {
      return this.getTypographyDetector()?.detectMarginsAndPage() || { margins: "", pageSize: "A4 (21 x 29.7 cm)", isSkripsiMargin: false };
    },

    detectAlignment() {
      return this.getTypographyDetector()?.detectAlignment() || "Justify (Rata Kanan-Kiri)";
    },

    detectLineSpacing() {
      return this.getTypographyDetector()?.detectLineSpacing() || "1.5 spasi";
    },

    detectIndentStyle(preloadedSample = null) {
      const sample = typeof preloadedSample === "string" ? preloadedSample : this.sampleDocumentText(500);
      return this.getTypographyDetector()?.detectIndentStyle(sample) || "Blok Paragraf (Pemisah baris kosong)";
    },

    /**
     * Extract a representative text sample from rendered document nodes.
     */
    sampleDocumentText(maxLength = 2500) {
      const doc = this.extractFullDocument(maxLength);
      return doc.fullText || "";
    },

    /**
     * Analyze document content to determine writing register, tone, and heading conventions.
     */
    detectToneAndStructure(sampleText) {
      const outlineExtractor = window.GTyipeOutlineExtractor ||
        (typeof require === "function" ? require("./learner/outline_extractor.js") : null);
      if (outlineExtractor?.detectToneAndStructure) {
        return outlineExtractor.detectToneAndStructure(sampleText);
      }
      return {
        writingStyle: "Dokumen Formal Standar (Bahasa Indonesia Baku & PUEBI)",
        headingPattern: "Judul dan Subjudul Berjenjang",
        genreTag: "Dokumen Formal"
      };
    },

    /**
     * Audit komprehensif kesehatan dokumen: Tipografi, PUEBI/Ejaan, dan Kelengkapan Struktur.
     * Berfungsi selayaknya asisten manusia / editor ahli yang memeriksa naskah.
     */
    auditDocumentHealth(docInfo = null, precomputed = null) {
      const auditor = window.GTyipeStyleAuditor ||
        (typeof require === "function" ? require("./learner/style_auditor.js") : null);
      if (!auditor) {
        return { score: 100, scoreCategory: "Standar", totalIssues: 0, typographyIssues: [], puebiIssues: [], slopIssues: [], structureIssues: [], healthyHighlights: [], summary: "" };
      }
      const doc = docInfo || this.extractFullDocument(120000);
      const alignment = precomputed?.alignment || this.detectAlignment();
      const indentStyle = precomputed?.indentStyle || this.detectIndentStyle((doc.fullText || "").slice(0, 500));
      return auditor.auditDocumentHealth(doc, { alignment, indentStyle });
    },

    buildProfileFromDocInfo(docInfo) {
      const fontFamily = this.detectFontFamily();
      const fontSize = this.detectFontSize();
      const { margins, pageSize, isSkripsiMargin } = this.detectMarginsAndPage();
      const alignment = this.detectAlignment();
      const lineSpacing = this.detectLineSpacing();
      const indentStyle = this.detectIndentStyle((docInfo.fullText || "").slice(0, 500));
      const { writingStyle, headingPattern, genreTag } = this.detectToneAndStructure(docInfo.fullText);

      const cleanAlign = alignment.includes("Justify") ? "Justify" : "Rata Kiri";
      const cleanSpacing = lineSpacing.split(" ")[0];
      const badgeText = `${fontFamily} ${fontSize} • Spasi ${cleanSpacing} • ${cleanAlign} • ${genreTag}`;

      const docHealth = this.auditDocumentHealth(docInfo, { alignment, indentStyle });
      const writingFingerprint = window.GTyipeAntiSlop?.analyzeWritingStyle
        ? window.GTyipeAntiSlop.analyzeWritingStyle(docInfo.paragraphs || [])
        : null;

      const profile = {
        docTitle: docInfo.docTitle || "Dokumen Google Docs",
        fontFamily,
        fontSize,
        margins,
        pageSize,
        alignment,
        lineSpacing,
        indentStyle,
        writingStyle,
        headingPattern,
        genreTag,
        isSkripsiMargin,
        outline: docInfo.outline || [],
        lastHeading: docInfo.lastHeading || "",
        lastParagraphs: docInfo.lastParagraphs || [],
        lastParagraphText: docInfo.lastParagraphText || "",
        continuationHint: docInfo.continuationHint || "",
        wordCount: docInfo.wordCount || 0,
        paragraphCount: docInfo.paragraphCount || 0,
        charCount: docInfo.charCount || 0,
        fullText: docInfo.fullText || "",
        sampleExcerpt: docInfo.fullText ? docInfo.fullText.slice(0, 1500) : "",
        badgeText,
        docHealth,
        writingFingerprint,
        timestamp: Date.now()
      };

      this.cachedProfile = profile;
      window.__gtypePageProfile = profile;
      return profile;
    },

    /**
     * Master function: Learn the page's complete typography, layout, and style profile.
     */
    learnPage() {
      const docInfo = this.extractFullDocument(120000);
      return this.buildProfileFromDocInfo(docInfo);
    },

    /**
     * Asynchronous deep reader: sweeps virtualized Canvas pages when off-screen pages are unmounted.
     */
    async learnPageAsync(options = {}) {
      const collector = this.getFullTextCollector();
      let docInfo = this.extractFullDocument(120000);
      if (collector?.hasUnrenderedCanvasPages?.(document) && collector?.sweepCanvasPagesAsync) {
        const swept = await collector.sweepCanvasPagesAsync(document, {
          onStep: options.onStep,
          isHeaderOrFooter: (el) => this.isHeaderOrFooterElement(el)
        });
        if (swept.join("\n").length > docInfo.fullText.length) {
          docInfo = this.buildDocInfo(docInfo.docTitle, swept, 120000);
        }
      }
      return this.buildProfileFromDocInfo(docInfo);
    },

    /**
     * Return cached profile or learn anew.
     */
    getProfile() {
      if (this.cachedProfile && Date.now() - this.cachedProfile.timestamp < 30000) {
        return this.cachedProfile;
      }
      return this.learnPage();
    }
  };

  window.PageLearner = PageLearner;
})();
