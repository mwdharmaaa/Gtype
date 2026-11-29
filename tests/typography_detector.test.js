"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

test("TypographyDetector identifies Skripsi margins, toolbar font family/size, spacing, alignment, and indent style", () => {
  const fontInput = { value: "12", getAttribute: () => "12" };
  const fontFamilyEl = { value: "Times New Roman", getAttribute: () => "Font: Times New Roman" };
  const spacingEl = { textContent: "", getAttribute: (a) => (a === "aria-label" ? "Jarak antarbaris (1,5)" : null) };
  const alignBtn = {
    getAttribute: (a) => (a === "aria-pressed" ? "true" : null),
    classList: { contains: () => false }
  };
  const pageWrapper = {
    style: { paddingLeft: "151px", paddingTop: "151px", paddingRight: "113px", paddingBottom: "113px", width: "794px" }
  };

  globalThis.window = globalThis;
  globalThis.getComputedStyle = (el) => el?.style || {};
  globalThis.document = {
    getElementById: (id) => {
      if (id === "fontSizeInputElement") return fontInput;
      if (id === "alignJustify") return alignBtn;
      if (id === "lineSpacingMenuButton") return spacingEl;
      return null;
    },
    querySelector: (sel) => {
      if (sel.includes("fontFamily") || sel.includes("font-family")) return fontFamilyEl;
      if (sel.includes("kix-page-content-wrapper")) return pageWrapper;
      return null;
    },
    querySelectorAll: () => []
  };

  delete globalThis.GTyipeTypographyDetector;
  delete require.cache[require.resolve("../src/content/learner/typography_detector.js")];
  const det = require("../src/content/learner/typography_detector.js");

  assert.equal(det.detectFontFamily(), "Times New Roman");
  assert.equal(det.detectFontSize(), "12pt");
  assert.equal(det.detectAlignment(), "Justify (Rata Kanan-Kiri)");
  assert.equal(det.detectLineSpacing(), "1.5 spasi");
  assert.equal(det.detectMarginsAndPage().isSkripsiMargin, true);
  assert.ok(det.detectMarginsAndPage().pageSize.startsWith("A4"));
  assert.ok(det.detectIndentStyle("    Paragraf menjorok.").includes("Alinea Menjorok"));
  assert.ok(det.detectIndentStyle("Paragraf blok.").includes("Blok Paragraf"));
});
