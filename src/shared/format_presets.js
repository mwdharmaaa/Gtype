(function initFormatPresets(root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  root.GTyipeFormatPresets = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function createFormatPresets() {
  const FONT_ALIASES = {
    tnr: "Times New Roman",
    times: "Times New Roman",
    "times new roman": "Times New Roman",
    arial: "Arial",
    calibri: "Calibri",
    cambria: "Cambria",
    georgia: "Georgia",
    garamond: "Garamond",
    roboto: "Roboto",
    verdana: "Verdana",
    tahoma: "Tahoma",
    "courier new": "Courier New"
  };

  const ALIGN_ALIASES = {
    left: "left",
    kiri: "left",
    "rata kiri": "left",
    center: "center",
    tengah: "center",
    "rata tengah": "center",
    right: "right",
    kanan: "right",
    "rata kanan": "right",
    justify: "justify",
    justified: "justify",
    "rata kanan kiri": "justify",
    "rata kiri kanan": "justify",
    "kanan kiri": "justify",
    "kiri kanan": "justify"
  };

  const FORMAT_PRESETS = {
    skripsi: [
      { type: "setPageSize", pageSize: "A4" },
      { type: "setMargins", topCm: 4, leftCm: 4, bottomCm: 3, rightCm: 3 },
      { type: "setFontFamily", fontFamily: "Times New Roman", scope: "document" },
      { type: "setFontSize", fontSize: 12, scope: "document" },
      { type: "setLineSpacing", lineSpacing: 1.5, scope: "document" },
      { type: "setAlignment", alignment: "justify", scope: "document" }
    ],
    apa_7: [
      { type: "setPageSize", pageSize: "Letter" },
      { type: "setMargins", topCm: 2.54, leftCm: 2.54, bottomCm: 2.54, rightCm: 2.54 },
      { type: "setFontFamily", fontFamily: "Times New Roman", scope: "document" },
      { type: "setFontSize", fontSize: 12, scope: "document" },
      { type: "setLineSpacing", lineSpacing: 2.0, scope: "document" },
      { type: "setAlignment", alignment: "left", scope: "document" }
    ],
    laporan_formal: [
      { type: "setPageSize", pageSize: "A4" },
      { type: "setMargins", topCm: 2.54, leftCm: 2.54, bottomCm: 2.54, rightCm: 2.54 },
      { type: "setFontFamily", fontFamily: "Arial", scope: "document" },
      { type: "setFontSize", fontSize: 11, scope: "document" },
      { type: "setLineSpacing", lineSpacing: 1.15, scope: "document" },
      { type: "setAlignment", alignment: "justify", scope: "document" }
    ],
    makalah: [
      { type: "setPageSize", pageSize: "A4" },
      { type: "setMargins", topCm: 3, leftCm: 4, bottomCm: 3, rightCm: 3 },
      { type: "setFontFamily", fontFamily: "Times New Roman", scope: "document" },
      { type: "setFontSize", fontSize: 12, scope: "document" },
      { type: "setLineSpacing", lineSpacing: 1.5, scope: "document" },
      { type: "setAlignment", alignment: "justify", scope: "document" }
    ]
  };

  function clampNumber(val, min, max, fallback) {
    const num = typeof val === "string" ? parseFloat(val.replace(",", ".").replace(/[^\d.-]/g, "")) : Number(val);
    if (!Number.isFinite(num)) return fallback;
    return Math.min(max, Math.max(min, Math.round(num * 100) / 100));
  }

  function resolveFontAlias(name) {
    if (!name || typeof name !== "string") return "";
    const trimmed = name.trim();
    return FONT_ALIASES[trimmed.toLowerCase()] || trimmed;
  }

  function resolveAlignAlias(align) {
    if (!align || typeof align !== "string") return "justify";
    return ALIGN_ALIASES[align.trim().toLowerCase()] || "justify";
  }

  function parseMarginShorthand(raw) {
    if (!raw || typeof raw !== "string") return null;
    const parts = raw.split(/[-,\s/]+/).map((p) => parseFloat(p.replace(",", "."))).filter(Number.isFinite);
    if (parts.length === 1) {
      return { topCm: parts[0], leftCm: parts[0], bottomCm: parts[0], rightCm: parts[0] };
    }
    if (parts.length === 4) {
      // Standard Indonesian academic shorthand: 4-4-3-3 (top-left-bottom-right or left-top-right-bottom, both 4/4/3/3)
      return { topCm: parts[0], leftCm: parts[1], bottomCm: parts[2], rightCm: parts[3] };
    }
    return null;
  }

  return {
    FONT_ALIASES,
    ALIGN_ALIASES,
    FORMAT_PRESETS,
    clampNumber,
    resolveFontAlias,
    resolveAlignAlias,
    parseMarginShorthand
  };
});
