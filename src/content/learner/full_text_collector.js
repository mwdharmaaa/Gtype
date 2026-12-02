/**
 * GTyipe - Full-Document Canvas & Model Text Collector
 * Recovers complete multi-chapter document text when Google Docs virtualizes off-screen pages.
 */
(function initFullTextCollector(root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  root.GTyipeFullTextCollector = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function createFullTextCollector() {
  const WHOLE_DOC_INTENT_RE =
    /\b(seluruh|keseluruhan|semua\s+bab|dari\s+awal\s+sampai\s+akhir|humanize|anti-slop|tulis\s+ulang|parafrase|puebi|dokter\s+dokumen|analis\w*|audit|outline)\b/i;
  const SINGLE_CHAPTER_ONLY_RE =
    /\b(?:buat(?:kan)?|tulis(?:kan)?|lanjut(?:kan)?|susun)\s+bab\s+(?:[ivxlcdm]+|\d+)\s*(?:saja|doang)?$/i;

  function cleanDocText(raw) {
    return String(raw || "")
      .replace(/\u00A0/g, " ")
      .replace(/\u200B/g, "")
      .replace(/\r/g, "");
  }

  function appendNonOverlappingWindow(accumulated, incoming) {
    if (!Array.isArray(incoming) || incoming.length === 0) return;
    if (accumulated.length === 0) {
      for (const p of incoming) {
        if (accumulated[accumulated.length - 1] !== p) accumulated.push(p);
      }
      return;
    }

    const maxOverlap = Math.min(accumulated.length, incoming.length, 30);
    let overlapLen = 0;
    for (let k = maxOverlap; k >= 1; k--) {
      let matches = true;
      for (let i = 0; i < k; i++) {
        if (accumulated[accumulated.length - k + i] !== incoming[i]) {
          matches = false;
          break;
        }
      }
      if (matches) {
        overlapLen = k;
        break;
      }
    }

    for (let i = overlapLen; i < incoming.length; i++) {
      const p = incoming[i];
      if (p && accumulated[accumulated.length - 1] !== p) {
        accumulated.push(p);
      }
    }
  }

  function extractModelChunkParagraphs(doc) {
    const scripts = doc?.querySelectorAll?.("script") || [];
    const chunks = [];
    for (const s of scripts) {
      const txt = s?.textContent || "";
      if (!txt.includes("DOCS_modelChunk")) continue;
      const re = /DOCS_modelChunk\s*=\s*(\[[\s\S]*?\])\s*;/g;
      let m;
      while ((m = re.exec(txt)) !== null) {
        try {
          const parsed = JSON.parse(m[1]);
          for (const item of parsed) {
            if (typeof item?.s === "string") chunks.push(item.s);
          }
        } catch {
          // Ignore malformed chunk script tags
        }
      }
    }
    if (chunks.length === 0) return [];
    const lines = cleanDocText(chunks.join(""))
      .split(/\n+/)
      .map((l) => l.trim())
      .filter(Boolean);
    const deduped = [];
    for (const l of lines) {
      if (deduped[deduped.length - 1] !== l) deduped.push(l);
    }
    return deduped;
  }

  function hasUnrenderedCanvasPages(doc) {
    if (!doc?.querySelectorAll) return false;
    const renderers = doc.querySelectorAll(".kix-paragraphrenderer");
    if (renderers && renderers.length > 0) return false;
    const pages = doc.querySelectorAll(".kix-page-paginated, .kix-page");
    if (!pages || pages.length < 2) return false;
    for (const page of pages) {
      const labels = page.querySelectorAll?.("[aria-label]") || [];
      if (labels.length === 0) return true;
    }
    return false;
  }

  async function sweepCanvasPagesAsync(doc, options = {}) {
    const editor = doc?.querySelector?.(".kix-appview-editor");
    if (!editor || typeof editor.scrollTop !== "number") return [];

    const stepWaitMs = typeof options.stepWaitMs === "number" ? options.stepWaitMs : 85;
    const maxSteps = typeof options.maxSteps === "number" ? options.maxSteps : 28;
    const isHeaderOrFooter = typeof options.isHeaderOrFooter === "function" ? options.isHeaderOrFooter : () => false;

    const savedScrollTop = editor.scrollTop;
    const scrollHeight = Math.max(0, editor.scrollHeight || 0);
    const viewHeight = Math.max(400, editor.clientHeight || 800);
    const stepSize = Math.max(300, Math.floor(viewHeight * 0.85));

    const positions = [0];
    for (let pos = stepSize; pos < scrollHeight; pos += stepSize) {
      positions.push(pos);
      if (positions.length >= maxSteps) break;
    }

    const collected = [];
    try {
      for (let i = 0; i < positions.length; i++) {
        editor.scrollTop = positions[i];
        await new Promise((r) => setTimeout(r, stepWaitMs));
        if (typeof options.onStep === "function") {
          options.onStep(i + 1, positions.length);
        }
        const nodes = doc.querySelectorAll(
          ".kix-canvas-tile-content [aria-label], .kix-page-content-wrapper [aria-label]"
        );
        const windowParas = [];
        for (const node of nodes) {
          if (isHeaderOrFooter(node)) continue;
          const raw = cleanDocText(node.getAttribute?.("aria-label") || "").trim();
          if (raw && raw.length > 1) windowParas.push(raw);
        }
        appendNonOverlappingWindow(collected, windowParas);
      }
    } finally {
      editor.scrollTop = savedScrollTop;
    }
    return collected;
  }

  const DOC_REFERENCE_CHAT_RE =
    /\b(isi(?:nya)?|dokumen|paper|skripsi|naskah|daftar\s+pustaka|referensi|kutipan|bab|kesimpulan|metode|berapa|kenapa|kok|mengapa|bagaimana|sesuai|cek|periksa|lihat|baca)\b/i;

  function isWholeDocumentPrompt(promptText, selectedText = "") {
    if (String(selectedText || "").trim().length > 0) return false;
    const clean = String(promptText || "").trim();
    if (!clean) return false;
    if (SINGLE_CHAPTER_ONLY_RE.test(clean) && !/\b(seluruh|keseluruhan|semua\s+bab)\b/i.test(clean)) {
      return false;
    }
    return WHOLE_DOC_INTENT_RE.test(clean);
  }

  function shouldScanDocumentForChat(promptText, selectedText = "", unrenderedPages = false) {
    if (!unrenderedPages || String(selectedText || "").trim().length > 0) return false;
    if (isWholeDocumentPrompt(promptText, selectedText)) return true;
    const clean = String(promptText || "").trim();
    if (!clean) return false;
    return DOC_REFERENCE_CHAT_RE.test(clean) || (clean.includes("?") && clean.split(/\s+/).length >= 3);
  }

  return {
    extractModelChunkParagraphs,
    hasUnrenderedCanvasPages,
    sweepCanvasPagesAsync,
    isWholeDocumentPrompt,
    shouldScanDocumentForChat
  };
});
