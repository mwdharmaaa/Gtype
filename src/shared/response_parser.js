/**
 * GTyipe - Shared Response Parser
 * Separates structured formatting actions, clarifications, discussion commentary,
 * and clean academic document drafts across sidepanel and in-page overlays.
 */

(function initResponseParser(root, factory) {
  const api = factory(root);
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  root.GTyipeResponseParser = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function createResponseParser(root) {
  function toRoman(num) {
    const n = parseInt(num, 10);
    if (!Number.isFinite(n) || n <= 0 || n >= 100) return String(num);
    const tens = ["", "X", "XX", "XXX", "XL", "L", "LX", "LXX", "LXXX", "XC"];
    const ones = ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX"];
    return `${tens[Math.floor(n / 10)]}${ones[n % 10]}`;
  }

  function normalizeDraftRomanChapters(text) {
    if (!text || typeof text !== "string") return "";
    return text.split(/\r?\n/).map((line) => {
      const trimmed = line.trim();
      const m = trimmed.match(/^BAB\s+(\d+)(.*)$/i);
      if (!m || trimmed.length > 100) return line;
      if (/\b(?:ini|itu|adalah|merupakan|membahas|menjelaskan|berisi|menguraikan|memaparkan|bertujuan|akan|dapat|yang|dalam|pada|untuk|dengan|dari|oleh)\b/.test(trimmed)) {
        return line;
      }
      return line.replace(/^([ \t]*)BAB\s+\d+/i, `$1BAB ${toRoman(m[1])}`);
    }).join("\n");
  }

  function parseResponseDraft(rawText, options = {}) {
    const allowHeuristicDraft = options?.allowHeuristicDraft !== false;
    if (!rawText || typeof rawText !== "string") {
      return {
        discussionText: "",
        draftText: "",
        clarification: null,
        formatPlan: null,
        hasDraft: false,
        hasClarification: false,
        hasFormatActions: false
      };
    }

    const protocol = root.GTyipeFormatProtocol ||
      (typeof require === "function" ? require("./format_protocol.js") : null);
    const formatParsed = protocol
      ? protocol.parseFormatActionsBlock(rawText)
      : { hasFormatActions: false, summary: "", actions: [], cleanText: rawText };
    const formatPlan = formatParsed.hasFormatActions
      ? { summary: formatParsed.summary, actions: formatParsed.actions }
      : null;
    const hasFormatActions = formatParsed.hasFormatActions;

    let textToProcess = formatParsed.cleanText;
    let clarification = null;
    let hasClarification = false;

    const clarMatch = textToProcess.match(/<{2,4}\s*KLARIFIKASI\s*>{2,4}([\s\S]*?)<{2,4}\s*AKHIR[_\s]*KLARIFIKASI\s*>{2,4}/i);
    if (clarMatch) {
      hasClarification = true;
      const clarBody = clarMatch[1].trim();
      const lines = clarBody.split("\n").map((l) => l.trim()).filter(Boolean);
      let question = "";
      const options = [];
      for (const l of lines) {
        if (/^Pertanyaan:/i.test(l)) {
          question = l.replace(/^Pertanyaan:\s*/i, "");
        } else if (/^[-*•]?\s*Opsi\s+([A-Z0-9]+)[:.-]\s*(.*)/i.test(l)) {
          const m = l.match(/^[-*•]?\s*Opsi\s+([A-Z0-9]+)[:.-]\s*(.*)/i);
          options.push({ label: `Opsi ${m[1]}`, text: m[2] });
        } else if (/^[-*•]\s*(.*)/.test(l)) {
          options.push({ label: `Pilihan ${options.length + 1}`, text: l.replace(/^[-*•]\s*/, "") });
        } else if (!question) {
          question = l;
        }
      }
      clarification = { question: question || "Mau difokuskan ke arah mana?", options };
      textToProcess = textToProcess
        .replace(/<{2,4}\s*KLARIFIKASI\s*>{2,4}[\s\S]*?<{2,4}\s*AKHIR[_\s]*KLARIFIKASI\s*>{2,4}/i, "")
        .trim();
    }

    const openMatch = allowHeuristicDraft ? textToProcess.match(/<{2,4}\s*DRAF[_\s]*DOKUMEN\s*>{2,4}/i) : null;
    if (openMatch) {
      const discussionHead = textToProcess.substring(0, openMatch.index).trim();
      const afterOpen = textToProcess.substring(openMatch.index + openMatch[0].length);
      const closeMatch = afterOpen.match(/<{2,4}\s*AKHIR[_\s]*DRAF[_\s]*DOKUMEN\s*>{2,4}/i);
      const draftText = normalizeDraftRomanChapters(
        closeMatch ? afterOpen.substring(0, closeMatch.index).trim() : afterOpen.trim()
      );
      const discussionTail = closeMatch
        ? afterOpen.substring(closeMatch.index + closeMatch[0].length).trim()
        : "";
      const discussionText = [discussionHead, discussionTail].filter(Boolean).join("\n\n").trim();

      return {
        discussionText,
        draftText,
        clarification,
        formatPlan,
        hasDraft: Boolean(draftText),
        hasClarification,
        hasFormatActions
      };
    }

    const headingRegex = /(?:^|\n+)(?:(?:BAB|bab|Bab)\s+(?:[IVXLCDMivxlcdm]+|\d+)|(?:DAFTAR\s+ISI|daftar\s+isi)|[A-Z0-9\s,:()\-]{15,}\n|\d+\.\d+\s+[A-Z])/;
    const closeMatch = allowHeuristicDraft ? textToProcess.match(/<{2,4}\s*AKHIR[_\s]*DRAF[_\s]*DOKUMEN\s*>{2,4}/i) : null;
    if (closeMatch) {
      const before = textToProcess.substring(0, closeMatch.index).trim();
      const after = textToProcess.substring(closeMatch.index + closeMatch[0].length).trim();
      const headingMatch = before.match(headingRegex);
      if (headingMatch && headingMatch.index !== undefined) {
        const splitIdx = headingMatch.index === 0 ? 0 : headingMatch.index;
        const discHead = before.substring(0, splitIdx).trim();
        const draft = before.substring(splitIdx).trim();
        const discussionText = (discHead ? discHead + "\n\n" : "") + after;
        return {
          discussionText: discussionText.trim(),
          draftText: normalizeDraftRomanChapters(draft),
          clarification,
          formatPlan,
          hasDraft: true,
          hasClarification,
          hasFormatActions
        };
      }
      return {
        discussionText: after,
        draftText: normalizeDraftRomanChapters(before),
        clarification,
        formatPlan,
        hasDraft: true,
        hasClarification,
        hasFormatActions
      };
    }

    const headingMatch = allowHeuristicDraft ? textToProcess.match(headingRegex) : null;
    if (headingMatch && headingMatch.index !== undefined) {
      if (headingMatch.index === 0) {
        return {
          discussionText: "",
          draftText: normalizeDraftRomanChapters(textToProcess.trim()),
          clarification,
          formatPlan,
          hasDraft: true,
          hasClarification,
          hasFormatActions
        };
      }
      const discHead = textToProcess.substring(0, headingMatch.index).trim();
      let draft = textToProcess.substring(headingMatch.index).trim();

      const trailMatch = draft.match(/\n+(?:Bagaimana menurut Anda|Apakah Anda|Silakan beritahu|Jika Anda ingin).*$/is);
      let discTail = "";
      if (trailMatch && trailMatch.index !== undefined) {
        discTail = draft.substring(trailMatch.index).trim();
        draft = draft.substring(0, trailMatch.index).trim();
      }
      const discussionText = [discHead, discTail].filter(Boolean).join("\n\n");
      return {
        discussionText: discussionText.trim(),
        draftText: normalizeDraftRomanChapters(draft),
        clarification,
        formatPlan,
        hasDraft: true,
        hasClarification,
        hasFormatActions
      };
    }

    const cleanText = textToProcess
      .replace(/<{2,4}\s*DRAF[_\s]*DOKUMEN\s*>{2,4}/gi, "")
      .replace(/<{2,4}\s*AKHIR[_\s]*DRAF[_\s]*DOKUMEN\s*>{2,4}/gi, "")
      .trim();

    return {
      discussionText: cleanText,
      draftText: cleanText,
      clarification,
      formatPlan,
      hasDraft: false,
      hasClarification,
      hasFormatActions
    };
  }

  return { parseResponseDraft };
});
