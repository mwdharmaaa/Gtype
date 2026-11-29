"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

delete globalThis.GTyipeOutlineExtractor;
delete require.cache[require.resolve("../src/content/learner/outline_extractor.js")];
const extractor = require("../src/content/learner/outline_extractor.js");

test("OutlineExtractor builds deduplicated outline, tracks lastHeading, and classifies genre styles", () => {
  globalThis.document = {
    querySelectorAll: () => [{ textContent: "KATA PENGANTAR" }, { textContent: "BAB I PENDAHULUAN" }]
  };

  const info = extractor.extractOutlineAndHints([
    "BAB I PENDAHULUAN",
    "1.1 Latar Belakang",
    "Paragraf pertama tentang penelitian koi."
  ]);

  assert.deepEqual(info.outline, ["KATA PENGANTAR", "BAB I PENDAHULUAN", "1.1 Latar Belakang"]);
  assert.equal(info.lastHeading, "1.1 Latar Belakang");
  assert.ok(info.continuationHint.includes("1.1 Latar Belakang"));

  const eng = extractor.detectToneAndStructure("Abstract: methodology and hypothesis with discussion and conclusion.");
  assert.equal(eng.genreTag, "Academic Paper");

  const idAcad = extractor.detectToneAndStructure("BAB I membahas latar belakang, rumusan masalah, tujuan penelitian, dan tinjauan pustaka.");
  assert.equal(idAcad.genreTag, "Skripsi Formal");

  const biz = extractor.detectToneAndStructure("Executive summary mencakup target anggaran kuartal dan strategi perusahaan.");
  assert.equal(biz.genreTag, "Laporan Bisnis");
});
