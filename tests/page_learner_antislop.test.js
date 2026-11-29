"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

test("PageLearner audits AI slop and extracts writingFingerprint while AutoTyper strips cliché openers", () => {
  const p1 = { innerText: "Di era digital saat ini, penelitian mengamati siswa kelas XII A2 di SMAN 1 Pekutatan dalam menyusun jurnal umum perusahaan jasa secara teliti.", textContent: "" };
  p1.textContent = p1.innerText;
  const p2 = { innerText: "Tidak dapat dipungkiri bahwa pencatatan transaksi secara berkala memengaruhi ketepatan neraca saldo akhir.", textContent: "" };
  p2.textContent = p2.innerText;

  globalThis.window = globalThis;
  globalThis.document = {
    title: "KTI Ekonomi - Google Docs",
    querySelector: () => null,
    getElementById: () => null,
    querySelectorAll: (sel) => (sel.includes("kix-paragraphrenderer") ? [p1, p2] : [])
  };

  require("../src/shared/anti_slop_rules.js");
  require("../src/content/page_learner.js");
  require("../src/content/auto_typer.js");

  const profile = globalThis.PageLearner.learnPage();
  assert.ok(profile.writingFingerprint);
  assert.equal(profile.writingFingerprint.sampleAnchorParagraphs.length, 2);
  assert.ok(profile.docHealth.slopIssues.length >= 2);
  assert.ok(profile.docHealth.score < 100);

  const cleaned = globalThis.AutoTyper.cleanMarkdownForDocs("Di era digital saat ini, siswa kelas XII A2 mencatat jurnal umum.");
  assert.ok(cleaned.startsWith("Siswa kelas XII A2"));
});

test("PageLearner.extractFullDocument skips .kix-page-header, .kix-page-footer, and Wiz HeaderFooterSurface nodes", () => {
  const headerP = {
    textContent: "Header Noise",
    innerText: "Header Noise",
    closest: (sel) => (sel.includes("kix-page-header") ? { id: "hdr" } : null)
  };
  const footerP = {
    textContent: "1",
    innerText: "1",
    closest: (sel) => (sel.includes("kix-page-footer") ? { id: "ftr" } : null)
  };
  const bodyP = {
    textContent: "Isi paragraf dokumen utama.",
    innerText: "Isi paragraf dokumen utama.",
    closest: () => null
  };

  globalThis.window = globalThis;
  globalThis.document = {
    title: "Test Doc - Google Docs",
    querySelector: () => null,
    getElementById: () => null,
    querySelectorAll: (sel) => (sel.includes("kix-paragraphrenderer") ? [headerP, bodyP, footerP] : [])
  };

  delete globalThis.CursorNavigator;
  delete globalThis.PageLearner;
  delete require.cache[require.resolve("../src/content/page_learner.js")];
  require("../src/content/page_learner.js");

  const doc = globalThis.PageLearner.extractFullDocument();
  assert.equal(doc.fullText, "Isi paragraf dokumen utama.");
});
