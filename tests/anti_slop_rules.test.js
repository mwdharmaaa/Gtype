"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

test("auditAiSlop detects Indonesian AI cliché phrases and repeated paragraph transitions", () => {
  const AntiSlop = require("../src/shared/anti_slop_rules.js");
  const sample = [
    "Di era digital saat ini, pemanfaatan teknologi sangat krusial bagi siswa.",
    "Tidak dapat dipungkiri bahwa hal ini memainkan peran penting secara holistik.",
    "Selain itu, pembelajaran menjadi lebih efektif.",
    "Selain itu, guru juga terbantu dalam evaluasi.",
    "Selain itu, siswa menjadi lebih aktif."
  ].join("\n\n");

  const audit = AntiSlop.auditAiSlop(sample);
  assert.equal(audit.isClean, false);
  assert.ok(audit.slopIssues.length >= 3);
  assert.ok(audit.slopPenalty > 0);
  const kinds = audit.slopIssues.map((i) => i.phrase.toLowerCase());
  assert.ok(kinds.some((k) => k.includes("era digital")));
  assert.ok(kinds.some((k) => k.includes("tidak dapat dipungkiri")));
});

test("analyzeWritingStyle extracts average sentence length and sample anchor paragraphs", () => {
  const AntiSlop = require("../src/shared/anti_slop_rules.js");
  const paragraphs = [
    "BAB 1 PENDAHULUAN",
    "Penelitian ini mengamati siswa kelas XII A2 di SMAN 1 Pekutatan selama satu semester penuh. Pengamatan difokuskan pada pencatatan jurnal umum dan buku besar perusahaan jasa. Sebagian siswa masih kesulitan membedakan akun riil dan nominal.",
    "Pendampingan dilakukan secara bertahap setiap pertemuan kelas ekonomi. Hasil latihan dicatat langsung pada lembar kerja siswa untuk melihat ketepatan posting saldo."
  ];

  const fp = AntiSlop.analyzeWritingStyle(paragraphs);
  assert.ok(fp.avgWordsPerSentence > 5);
  assert.equal(fp.sampleAnchorParagraphs.length, 2);
  assert.ok(!fp.sampleAnchorParagraphs[0].includes("BAB 1"));
});

test("stripLeadingSlopOpeners removes cliché filler opener and capitalizes remaining clause", () => {
  const AntiSlop = require("../src/shared/anti_slop_rules.js");
  const input = "Di era digital saat ini, pencatatan akuntansi membutuhkan ketelitian tinggi.\n\nTidak dapat dipungkiri bahwa akurasi data menentukan kualitas laporan.";
  const cleaned = AntiSlop.stripLeadingSlopOpeners(input);

  assert.ok(!cleaned.toLowerCase().includes("di era digital"));
  assert.ok(!cleaned.toLowerCase().includes("tidak dapat dipungkiri"));
  assert.ok(cleaned.startsWith("Pencatatan akuntansi"));
  assert.ok(cleaned.includes("Akurasi data menentukan"));
});
