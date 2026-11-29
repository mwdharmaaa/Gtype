"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

delete globalThis.GTyipeStyleAuditor;
delete require.cache[require.resolve("../src/content/learner/style_auditor.js")];
const auditor = require("../src/content/learner/style_auditor.js");

test("StyleAuditor flags PUEBI typos, missing Bab 1 subchapters, and alignment mismatches", () => {
  globalThis.window = globalThis;
  globalThis.getComputedStyle = () => ({ fontFamily: "Times New Roman", fontSize: "16px" });
  globalThis.document = {
    querySelectorAll: () => [{ textContent: "Contoh teks dokumen akademik." }]
  };

  const dirty = auditor.auditDocumentHealth(
    {
      fullText: "BAB 1 PENDAHULUAN\n\nDi era digital saat ini, analisa praktek resiko obyek terus merubah metodhe kerja tanpa sumber jelas.",
      wordCount: 350
    },
    { alignment: "Left", indentStyle: "Blok" }
  );

  assert.ok(dirty.puebiIssues.length >= 4, "Should catch multiple PUEBI errors");
  assert.ok(dirty.typographyIssues.some((i) => i.type === "alignment"));
  assert.ok(dirty.typographyIssues.some((i) => i.type === "indentation"));
  assert.ok(dirty.structureIssues.some((i) => i.component === "Latar Belakang"));
  assert.ok(dirty.structureIssues.some((i) => i.component === "Daftar Pustaka"));
  assert.ok(dirty.score < 70);

  const clean = auditor.auditDocumentHealth(
    {
      fullText: [
        "BAB 1 PENDAHULUAN",
        "Latar Belakang Masalah: kualitas air menentukan kesehatan ikan.",
        "Rumusan Masalah dan Identifikasi Masalah dijelaskan spesifik.",
        "Tujuan Penelitian dan Manfaat Penelitian mencakup aspek praktis.",
        "DAFTAR PUSTAKA"
      ].join("\n\n"),
      wordCount: 360
    },
    { alignment: "Justify (Rata Kanan-Kiri)", indentStyle: "1x Tab" }
  );

  assert.equal(clean.puebiIssues.length, 0);
  assert.equal(clean.structureIssues.length, 0);
  assert.equal(clean.score, 100);
});
