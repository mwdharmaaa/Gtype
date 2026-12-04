(function initFormatProtocol(root, factory) {
  const presets = (typeof require !== "undefined")
    ? require("./format_presets.js")
    : root.GTyipeFormatPresets;
  const ext = (typeof require !== "undefined")
    ? require("./format_protocol_ext.js")
    : root.GTyipeFormatProtocolExt;
  const api = factory(presets, ext);
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  root.GTyipeFormatProtocol = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function createFormatProtocol(presets, ext) {
  const { FORMAT_PRESETS, clampNumber, resolveFontAlias, resolveAlignAlias, parseMarginShorthand } = presets;

  const normalizeScope = (scope) => (scope === "selection" || scope === "current") ? scope : "document";

  function normalizeLineSpacing(val) {
    if (typeof val === "string") {
      const low = val.trim().toLowerCase();
      if (low === "single" || low === "tunggal") return 1.0;
      if (low === "double" || low === "ganda") return 2.0;
    }
    const num = clampNumber(val, 1.0, 3.0, 1.5);
    if (num <= 1.07) return 1.0;
    if (num <= 1.32) return 1.15;
    if (num <= 1.75) return 1.5;
    return 2.0;
  }

  function normalizeFormatAction(raw) {
    if (!raw || typeof raw !== "object" || typeof raw.type !== "string") return null;
    const scope = normalizeScope(raw.scope);

    switch (raw.type) {
      case "setFontFamily": {
        const fontFamily = resolveFontAlias(raw.fontFamily || raw.font || raw.family);
        return fontFamily ? { type: "setFontFamily", fontFamily, scope } : null;
      }
      case "setFontSize":
        return { type: "setFontSize", fontSize: Math.round(clampNumber(raw.fontSize ?? raw.size, 6, 96, 12)), scope };
      case "setMargins": {
        const short = parseMarginShorthand(raw.margins || raw.preset);
        const topCm = clampNumber(raw.topCm ?? raw.top ?? short?.topCm, 0.3, 15, 2.54);
        const leftCm = clampNumber(raw.leftCm ?? raw.left ?? short?.leftCm, 0.3, 15, 2.54);
        const bottomCm = clampNumber(raw.bottomCm ?? raw.bottom ?? short?.bottomCm, 0.3, 15, 2.54);
        const rightCm = clampNumber(raw.rightCm ?? raw.right ?? short?.rightCm, 0.3, 15, 2.54);
        return { type: "setMargins", topCm, leftCm, bottomCm, rightCm };
      }
      case "setPageSize": {
        const pageSize = String(raw.pageSize || raw.size || "A4").trim().toUpperCase();
        const normalized = ["A4", "LETTER", "LEGAL", "F4"].includes(pageSize)
          ? (pageSize === "LETTER" ? "Letter" : pageSize === "LEGAL" ? "Legal" : pageSize)
          : "A4";
        return { type: "setPageSize", pageSize: normalized };
      }
      case "setOrientation": {
        const ori = String(raw.orientation || "portrait").trim().toLowerCase();
        return { type: "setOrientation", orientation: ori === "landscape" ? "landscape" : "portrait" };
      }
      case "setAlignment":
        return { type: "setAlignment", alignment: resolveAlignAlias(raw.alignment || raw.align), scope };
      case "setLineSpacing":
        return { type: "setLineSpacing", lineSpacing: normalizeLineSpacing(raw.lineSpacing ?? raw.spacing), scope };
      case "setTextStyle":
        return {
          type: "setTextStyle",
          bold: raw.bold !== undefined ? Boolean(raw.bold) : undefined,
          italic: raw.italic !== undefined ? Boolean(raw.italic) : undefined,
          underline: raw.underline !== undefined ? Boolean(raw.underline) : undefined,
          strikethrough: raw.strikethrough !== undefined ? Boolean(raw.strikethrough) : undefined,
          textColor: ext ? ext.sanitizeHexColor(raw.textColor) : undefined,
          highlightColor: ext ? ext.sanitizeHexColor(raw.highlightColor) : undefined,
          scope
        };
      case "setHeading":
        return { type: "setHeading", level: Math.round(clampNumber(raw.level, 0, 6, 0)), scope: raw.scope || "current" };
      case "setIndentation": {
        const mode = ["increase", "decrease", "first_line"].includes(raw.mode) ? raw.mode : "increase";
        return { type: "setIndentation", mode, scope };
      }
      case "clearFormatting":
        return { type: "clearFormatting", scope };
      case "insertPageNumbers": {
        const rawPos = String(raw.position || "footer").trim().toLowerCase();
        const position = (rawPos === "header" || rawPos === "atas") ? "header" : "footer";
        const defaultAlign = position === "header" ? "right" : "center";
        const alignment = raw.alignment || raw.align ? resolveAlignAlias(raw.alignment || raw.align) : defaultAlign;
        const rawFmt = String(raw.numberFormat || raw.format || "").trim().toLowerCase();
        const firstPageRoman = Boolean(raw.firstPageRoman) || rawFmt === "roman" || rawFmt === "roman_first" || rawFmt === "romawi";
        const rawRoman = String(raw.romanValue || raw.firstPageText || "").trim();
        const romanValue = /^[ivxlcdm]{1,6}$/i.test(rawRoman) ? rawRoman : "i";
        const showOnFirstPage = firstPageRoman
          ? false
          : (raw.showOnFirstPage !== undefined ? Boolean(raw.showOnFirstPage) : true);
        const startAt = Math.round(clampNumber(raw.startAt ?? 1, 0, 9999, 1));
        const out = { type: "insertPageNumbers", position, alignment, showOnFirstPage, startAt };
        if (firstPageRoman) {
          out.firstPageRoman = true;
          out.romanValue = romanValue;
        }
        return out;
      }
      case "removePageNumbers": {
        const rawPos = String(raw.position || "both").trim().toLowerCase();
        const position = ["header", "footer", "both"].includes(rawPos) ? rawPos : "both";
        return { type: "removePageNumbers", position };
      }
      case "insertBreak": {
        const rawBreak = String(raw.breakType || raw.kind || "page").trim().toLowerCase();
        const breakType = ["page", "section_next_page", "section_continuous"].includes(rawBreak) ? rawBreak : "page";
        return { type: "insertBreak", breakType };
      }
      case "selectAll":
        return { type: "selectAll" };
      case "applyPreset": {
        const key = String(raw.preset || "skripsi").trim().toLowerCase().replace(/[\s-]+/g, "_");
        return { type: "applyPreset", preset: Object.hasOwn(FORMAT_PRESETS, key) ? key : "skripsi" };
      }
      default:
        return ext
          ? ext.normalizeExtendedAction(raw, {
              clampNumber,
              resolveAlignAlias,
              normalizeScope,
              normalizeCore: normalizeFormatAction
            })
          : null;
    }
  }

  function expandFormatActions(actions) {
    if (!Array.isArray(actions)) return [];
    const out = [];
    for (const item of actions) {
      const norm = normalizeFormatAction(item);
      if (!norm) continue;
      if (norm.type === "applyPreset") {
        const presetActions = FORMAT_PRESETS[norm.preset] || [];
        for (const p of presetActions) {
          const sub = normalizeFormatAction(p);
          if (sub) out.push(sub);
        }
      } else {
        out.push(norm);
      }
    }
    return out;
  }

  function parseFormatActionsBlock(rawText) {
    if (!rawText || typeof rawText !== "string") {
      return { hasFormatActions: false, summary: "", actions: [], cleanText: "" };
    }
    const tagRe = /<{2,4}\s*FORMAT[_\s]*AKSI\s*>{2,4}([\s\S]*?)<{2,4}\s*AKHIR[_\s]*FORMAT[_\s]*AKSI\s*>{2,4}/i;
    const match = rawText.match(tagRe);
    if (!match) {
      return { hasFormatActions: false, summary: "", actions: [], cleanText: rawText };
    }

    const cleanText = rawText.replace(tagRe, "").trim();
    const body = match[1].trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();

    try {
      const parsed = JSON.parse(body);
      if (!parsed || typeof parsed !== "object") {
        return { hasFormatActions: false, summary: "", actions: [], cleanText };
      }
      const rawList = Array.isArray(parsed) ? parsed : (Array.isArray(parsed.actions) ? parsed.actions : []);
      const actions = expandFormatActions(rawList);
      const summary = (!Array.isArray(parsed) && typeof parsed.summary === "string") ? parsed.summary.trim() : "";
      return { hasFormatActions: actions.length > 0, summary, actions, cleanText };
    } catch {
      return { hasFormatActions: false, summary: "", actions: [], cleanText };
    }
  }

  function describeFormatAction(action) {
    if (!action || !action.type) return "";
    const scopeTxt = action.scope === "selection" ? "Seleksi" : (action.scope === "current" ? "Paragraf Aktif" : "Seluruh Dokumen");
    switch (action.type) {
      case "setFontFamily": return `Font: ${action.fontFamily} (${scopeTxt})`;
      case "setFontSize": return `Ukuran Font: ${action.fontSize} pt (${scopeTxt})`;
      case "setMargins": return `Margin: Atas ${action.topCm} cm, Kiri ${action.leftCm} cm, Bawah ${action.bottomCm} cm, Kanan ${action.rightCm} cm`;
      case "setPageSize": return `Ukuran Kertas: ${action.pageSize}`;
      case "setOrientation": return `Orientasi Halaman: ${action.orientation === "landscape" ? "Lanskap" : "Potret"}`;
      case "setAlignment": return `Perataan: ${action.alignment} (${scopeTxt})`;
      case "setLineSpacing": return `Spasi Baris: ${action.lineSpacing} (${scopeTxt})`;
      case "setTextStyle": {
        const flags = [
          action.bold !== undefined ? (action.bold ? "Bold" : "Unbold") : null,
          action.italic !== undefined ? (action.italic ? "Italic" : "Unitalic") : null,
          action.underline !== undefined ? (action.underline ? "Underline" : "No-Underline") : null
        ].filter(Boolean);
        return `Gaya Teks: ${flags.join(", ") || "Normal"} (${scopeTxt})`;
      }
      case "setHeading": return `Hierarki Judul: ${action.level === 0 ? "Teks Normal" : `Heading ${action.level}`}`;
      case "setIndentation": return `Indentasi: ${action.mode}`;
      case "clearFormatting": return `Bersihkan Format (${scopeTxt})`;
      case "insertPageNumbers": {
        const posLabel = action.position === "header" ? "Header (Atas)" : "Footer (Bawah)";
        if (action.firstPageRoman) {
          return `Nomor Halaman: ${posLabel}, ${action.alignment}, hal 1 Romawi (${action.romanValue || "i"}), hal 2+ mulai ${action.startAt}`;
        }
        const firstTxt = action.showOnFirstPage ? "tampil hal 1" : "lewati hal 1";
        return `Nomor Halaman: ${posLabel}, ${action.alignment}, mulai ${action.startAt} (${firstTxt})`;
      }
      case "removePageNumbers": return `Hapus Nomor Halaman (${action.position})`;
      case "insertBreak": {
        const map = { page: "Page Break", section_next_page: "Section Break (Halaman Berikutnya)", section_continuous: "Section Break (Berkelanjutan)" };
        return `Sisipkan ${map[action.breakType] || "Break"}`;
      }
      case "selectAll": return "Pilih Seluruh Dokumen";
      default: return (ext && ext.describeExtendedAction(action)) || action.type;
    }
  }

  function partitionDraftFormatActions(rawActions) {
    const actions = expandFormatActions(Array.isArray(rawActions) ? rawActions : [rawActions]);
    const preOnlyTypes = new Set(["setMargins", "setPageSize", "setOrientation", "setAlignment"]);
    const preAndPostTypes = new Set(["setFontFamily", "setLineSpacing"]);
    const preDraft = [];
    const postDraft = [];
    for (const act of actions) {
      if (preOnlyTypes.has(act.type)) {
        preDraft.push(act);
      } else if (preAndPostTypes.has(act.type) && act.scope === "document") {
        preDraft.push(act);
        postDraft.push(act);
      } else {
        postDraft.push(act);
      }
    }
    return { preDraft, postDraft };
  }

  return {
    FORMAT_PRESETS,
    normalizeFormatAction,
    expandFormatActions,
    partitionDraftFormatActions,
    parseFormatActionsBlock,
    describeFormatAction
  };
});
