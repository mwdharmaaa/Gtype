(function initFormatProtocolExt(root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  root.GTyipeFormatProtocolExt = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function createFormatProtocolExt() {
  const HEX_RE = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

  function sanitizeHexColor(val) {
    if (!val || typeof val !== "string") return undefined;
    const trimmed = val.trim();
    if (trimmed.toLowerCase() === "none" || trimmed.toLowerCase() === "transparent") return "none";
    return HEX_RE.test(trimmed) ? trimmed.toLowerCase() : undefined;
  }

  function normalizeExtendedAction(raw, helpers) {
    const { clampNumber, resolveAlignAlias, normalizeScope, normalizeCore } = helpers;
    const scope = normalizeScope(raw.scope);

    switch (raw.type) {
      case "findAndReplace": {
        const find = typeof raw.find === "string" ? raw.find : "";
        if (!find) return null;
        return {
          type: "findAndReplace",
          find,
          replace: typeof raw.replace === "string" ? raw.replace : "",
          matchCase: Boolean(raw.matchCase),
          replaceAll: raw.replaceAll !== undefined ? Boolean(raw.replaceAll) : true
        };
      }
      case "setIndentationOptions":
        return {
          type: "setIndentationOptions",
          firstLineCm: raw.firstLineCm !== undefined ? clampNumber(raw.firstLineCm, 0, 10, 1.27) : undefined,
          hangingCm: raw.hangingCm !== undefined ? clampNumber(raw.hangingCm, 0, 10, 1.27) : undefined,
          leftCm: raw.leftCm !== undefined ? clampNumber(raw.leftCm, 0, 10, 0) : undefined,
          rightCm: raw.rightCm !== undefined ? clampNumber(raw.rightCm, 0, 10, 0) : undefined,
          scope
        };
      case "setList": {
        const rawList = String(raw.listType || raw.kind || "bullet").trim().toLowerCase();
        const listType = ["bullet", "numbered", "none"].includes(rawList) ? rawList : "bullet";
        return { type: "setList", listType, scope };
      }
      case "setParagraphSpacing":
        return {
          type: "setParagraphSpacing",
          spaceBeforePt: raw.spaceBeforePt !== undefined ? clampNumber(raw.spaceBeforePt, 0, 72, 0) : undefined,
          spaceAfterPt: raw.spaceAfterPt !== undefined ? clampNumber(raw.spaceAfterPt, 0, 72, 0) : undefined,
          removeBefore: raw.removeBefore !== undefined ? Boolean(raw.removeBefore) : undefined,
          removeAfter: raw.removeAfter !== undefined ? Boolean(raw.removeAfter) : undefined,
          scope
        };
      case "insertTable": {
        const headers = Array.isArray(raw.headers) ? raw.headers.slice(0, 12).map(String) : undefined;
        const rawData = Array.isArray(raw.data) ? raw.data.slice(0, 20) : undefined;
        const minCols = Math.max(headers?.length || 0, rawData?.[0]?.length || 0, 1);
        const minRows = (headers?.length ? 1 : 0) + (rawData?.length || 0);
        const cols = Math.round(clampNumber(Math.max(Number(raw.cols ?? minCols) || 3, minCols), 1, 12, 3));
        const rows = Math.round(clampNumber(Math.max(Number(raw.rows ?? (minRows || 3)) || 3, minRows || 1), 1, 20, 3));
        const normHeaders = headers ? headers.slice(0, cols) : undefined;
        const data = rawData ? rawData.slice(0, rows).map((r) => (Array.isArray(r) ? r.slice(0, cols).map(String) : [])) : undefined;
        return { type: "insertTable", rows, cols, headers: normHeaders, data };
      }
      case "insertTableOfContents": {
        const rawStyle = String(raw.style || "dotted").trim().toLowerCase();
        const style = ["numbered", "dotted", "links"].includes(rawStyle) ? rawStyle : "dotted";
        return { type: "insertTableOfContents", style };
      }
      case "setHeaderFooterText": {
        const rawPos = String(raw.position || "header").trim().toLowerCase();
        const position = (rawPos === "footer" || rawPos === "bawah") ? "footer" : "header";
        return {
          type: "setHeaderFooterText",
          position,
          text: typeof raw.text === "string" ? raw.text : "",
          alignment: raw.alignment ? resolveAlignAlias(raw.alignment) : (position === "header" ? "right" : "center"),
          clearExisting: raw.clearExisting !== undefined ? Boolean(raw.clearExisting) : true
        };
      }
      case "formatByTarget": {
        const query = typeof raw.query === "string" ? raw.query.trim() : "";
        const matchType = ["exact", "headings", "section"].includes(raw.matchType) ? raw.matchType : "exact";
        if (!query && matchType !== "headings") return null;
        const subRaw = Array.isArray(raw.actions) ? raw.actions : [];
        const actions = subRaw.map((a) => normalizeCore({ ...a, scope: "selection" })).filter(Boolean);
        return actions.length > 0 ? { type: "formatByTarget", query, matchType, actions } : null;
      }
      case "menuSearch": {
        const query = typeof raw.query === "string" ? raw.query.trim() : "";
        return query ? { type: "menuSearch", query } : null;
      }
      case "clickMenuPath": {
        const path = Array.isArray(raw.path) ? raw.path.map((p) => String(p).trim()).filter(Boolean) : [];
        return path.length > 0 ? { type: "clickMenuPath", path } : null;
      }
      case "clickUi": {
        const selector = typeof raw.selector === "string" ? raw.selector.trim() : "";
        return selector ? { type: "clickUi", selector } : null;
      }
      case "runAutonomousUi": {
        const goal = typeof raw.goal === "string" ? raw.goal.trim() : "";
        return goal ? { type: "runAutonomousUi", goal, maxSteps: clampNumber(raw.maxSteps ?? 8, 1, 15, 8) } : null;
      }
      default:
        return null;
    }
  }

  function describeExtendedAction(action) {
    switch (action.type) {
      case "findAndReplace": return `Cari & Ganti: "${action.find}" -> "${action.replace}"`;
      case "setIndentationOptions": {
        const parts = [
          action.firstLineCm !== undefined ? `First-line ${action.firstLineCm} cm` : null,
          action.hangingCm !== undefined ? `Hanging ${action.hangingCm} cm` : null,
          action.leftCm !== undefined ? `Kiri ${action.leftCm} cm` : null
        ].filter(Boolean);
        return `Indentasi Khusus: ${parts.join(", ") || "Default"}`;
      }
      case "setList": return `Daftar Poin: ${action.listType}`;
      case "setParagraphSpacing": return `Spasi Paragraf: ${action.removeAfter ? "Hapus sesudah" : (action.spaceAfterPt ?? 0) + " pt"}`;
      case "insertTable": return `Sisipkan Tabel: ${action.rows} baris x ${action.cols} kolom`;
      case "insertTableOfContents": return `Sisipkan Daftar Isi Native (${action.style})`;
      case "setHeaderFooterText": return `Teks ${action.position === "header" ? "Header" : "Footer"}: "${action.text.slice(0, 30)}"`;
      case "formatByTarget": return `Format Target "${action.query || action.matchType}" (${action.actions.length} aksi)`;
      case "menuSearch": return `Klik Menu Docs: "${action.query}"`;
      case "clickMenuPath": return `Navigasi Menu: ${action.path.join(" -> ")}`;
      case "clickUi": return `Klik Elemen UI: ${action.selector}`;
      case "runAutonomousUi": return `Autopilot UI Docs: "${action.goal}"`;
      default: return null;
    }
  }

  return { sanitizeHexColor, normalizeExtendedAction, describeExtendedAction };
});
