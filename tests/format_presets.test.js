"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const presets = require("../src/shared/format_presets.js");

test("format_presets resolves font/align aliases, clamps numeric strings, and parses margin shorthands", () => {
  assert.equal(presets.resolveFontAlias("tnr"), "Times New Roman");
  assert.equal(presets.resolveFontAlias("Times"), "Times New Roman");
  assert.equal(presets.resolveFontAlias("  Georgia "), "Georgia");

  assert.equal(presets.resolveAlignAlias("rata kanan kiri"), "justify");
  assert.equal(presets.resolveAlignAlias("Tengah"), "center");
  assert.equal(presets.resolveAlignAlias("unknown-val"), "justify");

  assert.equal(presets.clampNumber("1,5pt", 0.5, 5, 1.15), 1.5);
  assert.equal(presets.clampNumber("200", 6, 96, 12), 96);
  assert.equal(presets.clampNumber("abc", 6, 96, 12), 12);

  assert.deepEqual(presets.parseMarginShorthand("4-4-3-3"), { topCm: 4, leftCm: 4, bottomCm: 3, rightCm: 3 });
  assert.deepEqual(presets.parseMarginShorthand("2.54"), { topCm: 2.54, leftCm: 2.54, bottomCm: 2.54, rightCm: 2.54 });
  assert.deepEqual(presets.parseMarginShorthand("2,54"), { topCm: 2.54, leftCm: 2.54, bottomCm: 2.54, rightCm: 2.54 });
  assert.deepEqual(presets.parseMarginShorthand("4, 4, 3, 3"), { topCm: 4, leftCm: 4, bottomCm: 3, rightCm: 3 });
  assert.equal(presets.parseMarginShorthand("bad"), null);

  assert.ok(Array.isArray(presets.FORMAT_PRESETS.skripsi));
  assert.ok(Array.isArray(presets.FORMAT_PRESETS.apa_7));
  assert.ok(Array.isArray(presets.FORMAT_PRESETS.laporan_formal));
  assert.ok(Array.isArray(presets.FORMAT_PRESETS.makalah));
});
