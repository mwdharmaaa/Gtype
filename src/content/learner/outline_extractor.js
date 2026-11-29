/**
 * GTyipe - Outline & Tone Extractor
 * Builds document outline, detects the latest chapter/section stopping point,
 * and classifies academic/business writing style patterns.
 */

(function initOutlineExtractor(root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  root.GTyipeOutlineExtractor = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function createOutlineExtractor() {
  const HEADING_RE = /^BAB\s+(?:[IVXLCDM]+|\d+)/i;
  const SUB_HEADING_RE = /^\d+\.\d+(\.\d+)?\s+[A-Z]/i;
  const MAJOR_SECTION_RE = /^(?:DAFTAR\s+ISI|DAFTAR\s+PUSTAKA|ABSTRAK|KATA\s+PENGANTAR)$/i;

  function isHeadingParagraph(text) {
    return HEADING_RE.test(text) || SUB_HEADING_RE.test(text) || MAJOR_SECTION_RE.test(text);
  }

  function extractOutlineAndHints(cleanParagraphs) {
    const outline = [];
    const outlineItems = document.querySelectorAll(
      ".navigation-item, .docs-navigation-tab-button, .docs-navigation-item, [role='treeitem']"
    );
    if (outlineItems && outlineItems.length > 0) {
      for (const item of outlineItems) {
        const t = item.textContent?.trim();
        if (t && t.length > 2 && !outline.includes(t)) {
          outline.push(t);
        }
      }
    }

    for (const p of cleanParagraphs) {
      if (isHeadingParagraph(p) && !outline.includes(p)) {
        outline.push(p);
      }
    }

    const lastParagraphs = cleanParagraphs.slice(-3);
    const lastParagraphText = cleanParagraphs.length > 0 ? cleanParagraphs[cleanParagraphs.length - 1] : "";

    let lastHeading = "";
    for (let i = cleanParagraphs.length - 1; i >= 0; i--) {
      if (isHeadingParagraph(cleanParagraphs[i])) {
        lastHeading = cleanParagraphs[i];
        break;
      }
    }
    if (!lastHeading && outline.length > 0) {
      lastHeading = outline[outline.length - 1];
    }

    let continuationHint = "";
    if (lastHeading) {
      continuationHint = `Naskah terakhir berada pada '${lastHeading}'.`;
    }
    if (lastParagraphText) {
      continuationHint += ` Alinea terakhir: "${lastParagraphText.slice(0, 160)}${lastParagraphText.length > 160 ? "..." : ""}". Pengetikan kelanjutan siap disambung di akhir dokumen.`;
    }

    return { outline, lastHeading, lastParagraphs, lastParagraphText, continuationHint };
  }

  function detectToneAndStructure(sampleText) {
    const text = sampleText || "";
    const academicKeywords = [
      "bab", "latar belakang", "rumusan masalah", "tujuan penelitian",
      "kajian pustaka", "landasan teori", "tinjauan pustaka", "metode penelitian",
      "metodologi", "hasil dan pembahasan", "kesimpulan", "saran", "penelitian",
      "berdasarkan", "signifikan", "variabel", "analisis", "efektivitas", "hipotesis"
    ];
    const businessKeywords = [
      "executive summary", "ringkasan eksekutif", "laporan kinerja", "target",
      "anggaran", "strategi", "rekomendasi", "proyek", "karyawan", "perusahaan", "kuartal"
    ];
    const englishAcademic = [
      "abstract", "introduction", "methodology", "literature review",
      "results", "discussion", "conclusion", "framework", "hypothesis"
    ];

    const lower = text.toLowerCase();
    const countHits = (kws) => kws.reduce((n, kw) => (lower.includes(kw) ? n + 1 : n), 0);

    const academicHits = countHits(academicKeywords);
    const businessHits = countHits(businessKeywords);
    const englishHits = countHits(englishAcademic);
    const hasRomanBab = /\bBAB\s+([IVXLCDM]+|[0-9]+)\b/i.test(text);
    const hasDecimalHeading = /^[0-9]+\.[0-9]+/m.test(text);

    if (englishHits >= 3) {
      return {
        writingStyle: "Academic Research Paper (Formal Academic English)",
        headingPattern: "Numbered Sections (1.0 Introduction, 2.0 Methodology)",
        genreTag: "Academic Paper"
      };
    }

    if (academicHits >= 2 || hasRomanBab) {
      return {
        writingStyle: "Karya Ilmiah / Skripsi Formal (PUEBI Baku, Bahasa Pasif Objektif)",
        headingPattern: hasRomanBab
          ? "Format BAB Romawi (BAB I) & Subbab Desimal (1.1, 1.2)"
          : "Format Subbab Desimal (1.1, 1.2, 1.3)",
        genreTag: "Skripsi Formal"
      };
    }

    if (businessHits >= 2) {
      return {
        writingStyle: "Laporan Bisnis / Korporat (Profesional, Ringkas, Solutif)",
        headingPattern: "Poin-poin Utama & Subjudul Terarah",
        genreTag: "Laporan Bisnis"
      };
    }

    return {
      writingStyle: "Dokumen Formal Standar (Bahasa Indonesia Baku & PUEBI)",
      headingPattern: hasDecimalHeading ? "Subbab Desimal (1.1, 1.2)" : "Judul dan Subjudul Berjenjang",
      genreTag: "Dokumen Formal"
    };
  }

  return { isHeadingParagraph, extractOutlineAndHints, detectToneAndStructure };
});
