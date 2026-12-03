"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const FormatProtocol = require("../src/shared/format_protocol.js");

test("parseFormatActionsBlock extracts JSON payload and preserves remaining text", () => {
  const input = [
    "Format dokumen akan disesuaikan ke standar skripsi.",
    "<<<FORMAT_AKSI>>>",
    JSON.stringify({
      summary: "Standar Skripsi 4-4-3-3",
      actions: [
        { type: "setFontFamily", fontFamily: "Times New Roman", scope: "document" },
        { type: "setFontSize", fontSize: "12pt", scope: "document" },
        { type: "setMargins", topCm: 4, leftCm: 4, bottomCm: 3, rightCm: 3 }
      ]
    }),
    "<<<AKHIR_FORMAT_AKSI>>>",
    "<<<DRAF_DOKUMEN>>>",
    "BAB 1 PENDAHULUAN",
    "<<<AKHIR_DRAF_DOKUMEN>>>"
  ].join("\n");

  const parsed = FormatProtocol.parseFormatActionsBlock(input);
  assert.equal(parsed.hasFormatActions, true);
  assert.equal(parsed.summary, "Standar Skripsi 4-4-3-3");
  assert.equal(parsed.actions.length, 3);
  assert.equal(parsed.actions[0].fontFamily, "Times New Roman");
  assert.equal(parsed.actions[1].fontSize, 12);
  assert.equal(parsed.actions[2].topCm, 4);
  assert.equal(parsed.actions[2].rightCm, 3);
  assert.ok(!parsed.cleanText.includes("FORMAT_AKSI"));
  assert.ok(parsed.cleanText.includes("<<<DRAF_DOKUMEN>>>"));
});

test("parseFormatActionsBlock handles fenced json codeblocks inside tag", () => {
  const input = [
    "<<<FORMAT_AKSI>>>",
    "```json",
    '[{"type":"setAlignment","alignment":"rata kanan kiri","scope":"document"}]',
    "```",
    "<<<AKHIR_FORMAT_AKSI>>>"
  ].join("\n");

  const parsed = FormatProtocol.parseFormatActionsBlock(input);
  assert.equal(parsed.hasFormatActions, true);
  assert.equal(parsed.actions.length, 1);
  assert.equal(parsed.actions[0].type, "setAlignment");
  assert.equal(parsed.actions[0].alignment, "justify");
});

test("parseFormatActionsBlock returns empty gracefully when tag is missing or invalid", () => {
  const noTag = FormatProtocol.parseFormatActionsBlock("Hanya teks biasa tanpa format aksi.");
  assert.equal(noTag.hasFormatActions, false);
  assert.deepEqual(noTag.actions, []);

  const badJson = FormatProtocol.parseFormatActionsBlock("<<<FORMAT_AKSI>>>{invalid json<<<AKHIR_FORMAT_AKSI>>>");
  assert.equal(badJson.hasFormatActions, false);
  assert.deepEqual(badJson.actions, []);
});

test("normalizeFormatAction clamps values and resolves aliases", () => {
  const font = FormatProtocol.normalizeFormatAction({ type: "setFontFamily", fontFamily: "tnr" });
  assert.equal(font.fontFamily, "Times New Roman");
  assert.equal(font.scope, "document");

  const size = FormatProtocol.normalizeFormatAction({ type: "setFontSize", fontSize: 200 });
  assert.equal(size.fontSize, 96);

  const marginShorthand = FormatProtocol.normalizeFormatAction({ type: "setMargins", margins: "4-4-3-3" });
  assert.deepEqual(
    { top: marginShorthand.topCm, left: marginShorthand.leftCm, bottom: marginShorthand.bottomCm, right: marginShorthand.rightCm },
    { top: 4, left: 4, bottom: 3, right: 3 }
  );

  const spacing = FormatProtocol.normalizeFormatAction({ type: "setLineSpacing", lineSpacing: "double" });
  assert.equal(spacing.lineSpacing, 2);

  const invalid = FormatProtocol.normalizeFormatAction({ type: "rmRfSlash" });
  assert.equal(invalid, null);
});

test("expandFormatActions expands applyPreset into concrete actions", () => {
  const expanded = FormatProtocol.expandFormatActions([
    { type: "applyPreset", preset: "skripsi" }
  ]);
  const types = expanded.map((a) => a.type);
  assert.ok(types.includes("setMargins"));
  assert.ok(types.includes("setPageSize"));
  assert.ok(types.includes("setFontFamily"));
  assert.ok(types.includes("setFontSize"));
  assert.ok(types.includes("setLineSpacing"));
  assert.ok(types.includes("setAlignment"));
});

test("describeFormatAction produces clean human-readable labels without emojis or em dashes", () => {
  const label = FormatProtocol.describeFormatAction({
    type: "setMargins",
    topCm: 4,
    leftCm: 4,
    bottomCm: 3,
    rightCm: 3
  });
  assert.ok(label.includes("4"));
  assert.ok(label.includes("3"));
  assert.ok(!label.includes("\u2014"));
});

test("normalizeFormatAction supports insertPageNumbers, removePageNumbers, and insertBreak", () => {
  const pn = FormatProtocol.normalizeFormatAction({
    type: "insertPageNumbers",
    position: "bawah",
    alignment: "tengah",
    showOnFirstPage: false,
    startAt: 3
  });
  assert.equal(pn.type, "insertPageNumbers");
  assert.equal(pn.position, "footer");
  assert.equal(pn.alignment, "center");
  assert.equal(pn.showOnFirstPage, false);
  assert.equal(pn.startAt, 3);

  const rm = FormatProtocol.normalizeFormatAction({ type: "removePageNumbers", position: "header" });
  assert.equal(rm.type, "removePageNumbers");
  assert.equal(rm.position, "header");

  const br = FormatProtocol.normalizeFormatAction({ type: "insertBreak", breakType: "section_next_page" });
  assert.equal(br.type, "insertBreak");
  assert.equal(br.breakType, "section_next_page");

  const desc = FormatProtocol.describeFormatAction(pn);
  assert.ok(desc.includes("Footer"));
  assert.ok(desc.includes("mulai 3"));
});

test("normalizeFormatAction supports findAndReplace, setIndentationOptions, setList, setParagraphSpacing, colors, insertTable, insertTableOfContents, setHeaderFooterText, and formatByTarget", () => {
  const fr = FormatProtocol.normalizeFormatAction({
    type: "findAndReplace",
    find: "analisa",
    replace: "analisis",
    matchCase: false,
    replaceAll: true
  });
  assert.equal(fr.type, "findAndReplace");
  assert.equal(fr.find, "analisa");
  assert.equal(fr.replace, "analisis");
  assert.equal(fr.replaceAll, true);

  const ind = FormatProtocol.normalizeFormatAction({
    type: "setIndentationOptions",
    hangingCm: 1.27,
    scope: "selection"
  });
  assert.equal(ind.hangingCm, 1.27);
  assert.equal(ind.scope, "selection");

  const lst = FormatProtocol.normalizeFormatAction({ type: "setList", listType: "numbered" });
  assert.equal(lst.listType, "numbered");

  const psp = FormatProtocol.normalizeFormatAction({ type: "setParagraphSpacing", removeAfter: true, spaceBeforePt: 6 });
  assert.equal(psp.removeAfter, true);
  assert.equal(psp.spaceBeforePt, 6);

  const col = FormatProtocol.normalizeFormatAction({ type: "setTextStyle", bold: true, textColor: "#cc0000", highlightColor: "#ffff00" });
  assert.equal(col.textColor, "#cc0000");
  assert.equal(col.highlightColor, "#ffff00");

  const tbl = FormatProtocol.normalizeFormatAction({ type: "insertTable", rows: 4, cols: 3, headers: ["No", "Nama", "Nilai"] });
  assert.equal(tbl.rows, 4);
  assert.equal(tbl.cols, 3);
  assert.equal(tbl.headers.length, 3);

  const toc = FormatProtocol.normalizeFormatAction({ type: "insertTableOfContents", style: "dotted" });
  assert.equal(toc.style, "dotted");

  const hf = FormatProtocol.normalizeFormatAction({ type: "setHeaderFooterText", position: "header", text: "BAB I PENDAHULUAN", alignment: "right" });
  assert.equal(hf.position, "header");
  assert.equal(hf.alignment, "right");

  const tgt = FormatProtocol.normalizeFormatAction({
    type: "formatByTarget",
    query: "BAB 2",
    matchType: "section",
    actions: [{ type: "setFontSize", fontSize: 14 }, { type: "setTextStyle", bold: true }]
  });
  assert.equal(tgt.type, "formatByTarget");
  assert.equal(tgt.actions.length, 2);
  assert.equal(tgt.actions[0].scope, "selection");
});

test("partitionDraftFormatActions splits pre-draft setup and post-draft page numbers/font actions", () => {
  const buckets = FormatProtocol.partitionDraftFormatActions([
    { type: "setFontFamily", fontFamily: "Times New Roman", scope: "document" },
    { type: "setMargins", topCm: 4, leftCm: 4, bottomCm: 3, rightCm: 3 },
    { type: "insertPageNumbers", position: "footer", alignment: "center", startAt: 1 }
  ]);

  assert.ok(buckets.preDraft.some((a) => a.type === "setFontFamily"));
  assert.ok(buckets.preDraft.some((a) => a.type === "setMargins"));
  assert.equal(buckets.preDraft.some((a) => a.type === "insertPageNumbers"), false);
  assert.ok(buckets.postDraft.some((a) => a.type === "insertPageNumbers"));
  assert.ok(buckets.postDraft.some((a) => a.type === "setFontFamily"));
});

test("insertPageNumbers normalizes Roman numeral options for first page cleanly", () => {
  const act = FormatProtocol.normalizeFormatAction({
    type: "insertPageNumbers",
    position: "footer",
    alignment: "center",
    numberFormat: "roman_first",
    romanValue: "ii"
  });
  assert.equal(act.firstPageRoman, true);
  assert.equal(act.romanValue, "ii");
  assert.equal(act.showOnFirstPage, false);
  assert.equal(act.startAt, 1);

  const invalidRoman = FormatProtocol.normalizeFormatAction({
    type: "insertPageNumbers",
    firstPageRoman: true,
    romanValue: "Paragraph body sentence"
  });
  assert.equal(invalidRoman.firstPageRoman, true);
  assert.equal(invalidRoman.romanValue, "i");

  const desc = FormatProtocol.describeFormatAction(act);
  assert.ok(desc.includes("Romawi (ii)"));
});
