/**
 * GTyipe - Draft Parser
 * Sanitizes Markdown drafts, parses headings, TOC lines, paragraphs, and tables.
 */

(function initDraftParser(root, factory) {
  const api = factory(root);
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  root.GTyipeDraftParser = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function createDraftParser(root) {
  function cleanMarkdownForDocs(text) {
    if (!text || typeof text !== "string") return "";

    let s = text;

    const draftMatch = s.match(/<{2,4}\s*DRAF[_\s]*DOKUMEN\s*>{2,4}([\s\S]*?)<{2,4}\s*AKHIR[_\s]*DRAF[_\s]*DOKUMEN\s*>{2,4}/i);
    if (draftMatch) {
      s = draftMatch[1];
    } else {
      const openMatch = s.match(/<{2,4}\s*DRAF[_\s]*DOKUMEN\s*>{2,4}/i);
      if (openMatch) {
        s = s.substring(openMatch.index + openMatch[0].length);
      }
      const closeMatch = s.match(/<{2,4}\s*AKHIR[_\s]*DRAF[_\s]*DOKUMEN\s*>{2,4}/i);
      if (closeMatch) {
        s = s.substring(0, closeMatch.index);
      }
    }

    s = s.replace(/<{2,4}\s*(?:DRAF|AKHIR)[_\s]*DOKUMEN\s*>{2,4}/gi, "");

    const academicStart = s.match(/(?:^|\n\n)(?:(?:BAB|bab|Bab)\s+(?:[IVXLCDMivxlcdm]+|\d+)|(?:DAFTAR\s+ISI|daftar\s+isi)|[A-Z0-9\s,:()\-]{15,}\n|\d+\.\d+\s+[A-Z])/);
    if (academicStart && academicStart.index !== undefined && academicStart.index > 0) {
      const splitIdx = academicStart.index === 0 ? 0 : academicStart.index + (academicStart[0].startsWith("\n\n") ? 2 : 0);
      s = s.substring(splitIdx);
    } else {
      s = s.replace(/^(?:Sebagai GTyipe|Halo|Hai|Tentu|Baik|Berikut)\b.*?\n\n/is, "");
    }

    s = s.replace(/\n+(?:Bagaimana menurut Anda|Apakah Anda|Silakan beritahu|Jika Anda ingin).*$/is, "");
    s = s.replace(/\[(?:JUDUL_\d|H\d|JUDUL_DOKUMEN|TITLE|JUDUL_UTAMA|SUBJUDUL)\]\s*/gi, "");
    s = s.replace(/^[ \t]*#+\s+(.*)$/gm, "$1");
    s = s.replace(/^```[a-zA-Z]*\r?\n/gm, "");
    s = s.replace(/\r?\n```$/gm, "");
    s = s.replace(/```/g, "");
    s = s.replace(/^[ \t]*[-*_]{3,}[ \t]*$/gm, "");
    s = s.replace(/\*{3}([^*]+)\*{3}/g, "$1");
    s = s.replace(/\*{2}([^*]+)\*{2}/g, "$1");
    s = s.replace(/\*([^*\r\n]+)\*/g, "$1");
    s = s.replace(/\*/g, "");
    s = s.replace(/`/g, "");

    if (root.GTyipeAntiSlop?.stripLeadingSlopOpeners) {
      s = root.GTyipeAntiSlop.stripLeadingSlopOpeners(s);
    }

    s = s.replace(/(\r?\n){3,}/g, "\n\n");
    return s.trim();
  }

  function toRomanNumeral(num) {
    const n = parseInt(num, 10);
    if (!Number.isFinite(n) || n <= 0 || n >= 4000) return String(num);
    const table = [
      [1000, "M"], [900, "CM"], [500, "D"], [400, "CD"],
      [100, "C"], [90, "XC"], [50, "L"], [40, "XL"],
      [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]
    ];
    let rem = n;
    let out = "";
    for (const [val, sym] of table) {
      while (rem >= val) {
        out += sym;
        rem -= val;
      }
    }
    return out;
  }

  function normalizeChapterHeadingRoman(line) {
    if (!line || typeof line !== "string") return "";
    const trimmed = line.trim();
    const m = trimmed.match(/^(?:\[(?:JUDUL_1|H1)\]\s*)?BAB\s+(\d+)(.*)$/i);
    if (!m) return trimmed;
    const isToc = isTableOfContentsLine(trimmed);
    const strippedTag = trimmed.replace(/^\[(?:JUDUL_\d|H\d)\]\s*/i, "").trim();
    if (!isToc && !isChapterHeadingText(strippedTag)) return trimmed;
    const prefixMatch = trimmed.match(/^(\[(?:JUDUL_1|H1)\]\s*)?BAB\s+\d+/i);
    const tagPrefix = prefixMatch?.[1] || "";
    return `${tagPrefix}BAB ${toRomanNumeral(m[1])}${m[2]}`;
  }

  function isChapterHeadingText(text) {
    if (!text || typeof text !== "string") return false;
    const t = text.trim();
    if (t.length === 0 || t.length > 90) return false;
    if (!/^BAB\s+(?:[IVXLCDM]+|\d+)(?:\s*[:\-]?\s*.*)?$/i.test(t)) return false;
    if (/\.\s*$/.test(t) && !/^BAB\s+(?:[IVXLCDM]+|\d+)\.$/i.test(t)) return false;
    if (/\b(?:ini|itu|adalah|merupakan|membahas|menjelaskan|berisi|menguraikan|memaparkan|bertujuan|akan|dapat|yang|dalam|pada|untuk|dengan|dari|oleh)\b/.test(t)) {
      return false;
    }
    return true;
  }

  function isHeadingLine(line) {
    if (!line || typeof line !== "string") return false;
    const trimmed = line.trim();
    if (trimmed.length === 0) return false;

    if (/^\[(?:JUDUL_\d|H\d|JUDUL_DOKUMEN|TITLE|JUDUL_UTAMA|SUBJUDUL)\]/i.test(trimmed)) return true;
    if (isChapterHeadingText(trimmed)) return true;
    if (/^(?:DAFTAR\s+ISI|DAFTAR\s+PUSTAKA|KATA\s+PENGANTAR|ABSTRAK|RINGKASAN|DAFTAR\s+TABEL|DAFTAR\s+GAMBAR|LAMPIRAN)$/i.test(trimmed)) return true;
    if (trimmed.length <= 120 && /^\d+\.\d+\.?\s+[A-Z]/.test(trimmed)) return true;
    if (trimmed.length <= 120 && /^\d+\.\d+\.\d+\.?\s+[A-Z]/.test(trimmed)) return true;
    if (trimmed.length <= 100 && /^[a-z]\.\s+[A-Z]/.test(trimmed) && !/[.!?]\s+[A-Z]/.test(trimmed)) return true;
    if (/^[A-Z0-9\s,:()\-'"\/]{15,}$/.test(trimmed) && !/[a-z]/.test(trimmed) && !/\.\s*$/.test(trimmed)) return true;

    return false;
  }

  function isPipeTableRow(line) {
    if (!line || typeof line !== "string" || !line.includes("|")) return false;
    const t = line.trim();
    if (/^\|.*\|$/.test(t)) return true;
    if (t.length > 260) return false;
    const cells = t.split("|").map((c) => c.trim());
    return cells.length >= 2 && cells.filter(Boolean).length >= 2;
  }

  function parseMarkdownTable(block) {
    if (!block || typeof block !== "string" || !block.includes("|")) return null;
    const lines = block.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (lines.length < 2 || !lines.every((l) => isPipeTableRow(l))) return null;
    const splitCells = (rowLine) => rowLine.replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());
    const isSep = (cells) => cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c));
    const firstCells = splitCells(lines[0]);
    const secondCells = splitCells(lines[1]);
    const hasHeaderSep = isSep(secondCells);
    const rawHeaders = firstCells;
    const dataLines = hasHeaderSep ? lines.slice(2) : lines.slice(1);
    const rawData = dataLines.map(splitCells).filter((r) => r.length > 0 && !isSep(r));
    const cols = Math.min(12, Math.max(rawHeaders?.length || 0, ...rawData.map((r) => r.length), 1));
    const headers = rawHeaders ? rawHeaders.slice(0, cols) : undefined;
    const maxDataRows = headers ? 19 : 20;
    const data = rawData.slice(0, maxDataRows).map((r) => r.slice(0, cols));
    const rows = Math.min(20, (headers ? 1 : 0) + data.length);
    if (rows < 1 || cols < 1) return null;
    return { rows, cols, headers, data };
  }

  function isListLine(line) {
    if (!line || typeof line !== "string") return false;
    return /^(?:[-*•]|\d+[.)])\s+/.test(line.trim());
  }

  function isTableOfContentsLine(rawLine) {
    if (!rawLine || typeof rawLine !== "string") return false;
    if (rawLine.includes("\n") || rawLine.includes("|")) return false;
    const trimmed = rawLine.trim();
    if (/\.{2,}/.test(trimmed)) return true;
    if (/(?:\.|\s)+\s*(?:[ivxlcdm]+|\d+)\s*$/i.test(trimmed)) return true;
    if (/^\[?(?:JUDUL_1|H1)?\]?\s*DAFTAR\s+ISI/i.test(trimmed)) return true;
    return false;
  }

  function splitIntoParagraphs(text) {
    if (!text || typeof text !== "string") return [];
    const lines = text.split(/\r?\n/);
    const paragraphs = [];
    let currentBody = [];
    let currentTable = [];

    const flushBody = () => {
      if (currentBody.length > 0) {
        const bodyStr = currentBody.join(" ").trim();
        if (bodyStr.length > 0) paragraphs.push(bodyStr);
        currentBody = [];
      }
    };
    const flushTable = () => {
      if (currentTable.length > 0) {
        paragraphs.push(currentTable.join("\n"));
        currentTable = [];
      }
    };

    for (let i = 0; i < lines.length; i++) {
      let line = lines[i].trim();
      if (!line) {
        flushTable();
        flushBody();
        continue;
      }
      const isOuterPiped = /^\|.*\|$/.test(line);
      const nextLine = i + 1 < lines.length ? lines[i + 1].trim() : "";
      if (isOuterPiped || (isPipeTableRow(line) && (currentTable.length > 0 || isPipeTableRow(nextLine)))) {
        flushBody();
        currentTable.push(line);
        continue;
      }
      flushTable();

      if (/^BAB\s+(?:[IVXLCDM]+|\d+)\.?$/i.test(line)) {
        let nextIdx = i + 1;
        while (nextIdx < lines.length && !lines[nextIdx].trim()) {
          nextIdx++;
        }
        if (nextIdx < lines.length) {
          const candidate = lines[nextIdx].trim();
          if (
            candidate.length > 0 &&
            candidate.length <= 70 &&
            /^[A-Z0-9\s,:()\-&\/]+$/.test(candidate) &&
            !/[a-z]/.test(candidate) &&
            !/^BAB\s+/i.test(candidate)
          ) {
            line = `${line} ${candidate}`;
            i = nextIdx;
          }
        }
      }

      if (isHeadingLine(line) || isTableOfContentsLine(line)) {
        flushBody();
        paragraphs.push(normalizeChapterHeadingRoman(line));
      } else if (isListLine(line)) {
        flushBody();
        currentBody.push(line);
      } else {
        currentBody.push(line);
      }
    }
    flushTable();
    flushBody();
    return paragraphs;
  }

  function parseLineHeading(rawLine) {
    if (!rawLine || typeof rawLine !== "string") {
      return { level: 0, text: "", isHeading: false, fontSize: 12, isBold: false, align: "justify" };
    }

    let text = rawLine.trim();
    const isExplicitDocTitle = /^\[(?:JUDUL_DOKUMEN|TITLE|JUDUL_UTAMA)\]/i.test(text);
    const isExplicitBab = /^\[(?:JUDUL_1|H1)\]/i.test(text);
    const isExplicitSub = /^\[(?:JUDUL_2|H2|SUBJUDUL)\]/i.test(text);
    const isExplicitSubSub = /^\[(?:JUDUL_3|H3|JUDUL_4|H4)\]/i.test(text);

    text = text.replace(/^\[(?:JUDUL_\d|H\d|JUDUL_DOKUMEN|TITLE|JUDUL_UTAMA|SUBJUDUL)\]\s*/i, "").trim();

    if (
      isExplicitDocTitle ||
      (/^BAB\s+/i.test(text) === false &&
        /^[A-Z0-9\s,:()\-'"\/]{15,}$/.test(text) &&
        !/[a-z]/.test(text) &&
        !/\.\s*$/.test(text))
    ) {
      return { level: 1, isDocTitle: true, isHeading: true, fontSize: 16, isBold: true, align: "center", text };
    }

    if (
      isExplicitBab ||
      isChapterHeadingText(text) ||
      /^(?:DAFTAR\s+ISI|DAFTAR\s+PUSTAKA|KATA\s+PENGANTAR|ABSTRAK|RINGKASAN|DAFTAR\s+TABEL|DAFTAR\s+GAMBAR|LAMPIRAN)$/i.test(text)
    ) {
      return { level: 1, isDocTitle: false, isHeading: true, fontSize: 14, isBold: true, align: "center", text: normalizeChapterHeadingRoman(text) };
    }

    if (isExplicitSub || (text.length <= 120 && /^\d+\.\d+\.?\s+[A-Z]/.test(text))) {
      return { level: 2, isHeading: true, fontSize: 12, isBold: true, align: "left", text };
    }

    if (isExplicitSubSub || (text.length <= 120 && /^\d+\.\d+\.\d+\.?\s+[A-Z]/.test(text)) || (text.length <= 100 && /^[a-z]\.\s+[A-Z]/.test(text) && !/[.!?]\s+[A-Z]/.test(text))) {
      return { level: 3, isHeading: true, fontSize: 12, isBold: true, align: "left", text };
    }

    return { level: 0, text, isHeading: false, fontSize: 12, isBold: false, align: "justify" };
  }

  return {
    cleanMarkdownForDocs,
    toRomanNumeral,
    normalizeChapterHeadingRoman,
    isChapterHeadingText,
    isHeadingLine,
    isPipeTableRow,
    parseMarkdownTable,
    splitIntoParagraphs,
    isListLine,
    isTableOfContentsLine,
    parseLineHeading
  };
});
