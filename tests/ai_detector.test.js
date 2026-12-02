"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

test("AiDetector returns insufficient status honestly for short text without fake scores", () => {
  require("../src/shared/anti_slop_rules.js");
  const AiDetector = require("../src/shared/ai_detector.js");

  const report = AiDetector.analyzeDraft("BAB 1 PENDAHULUAN\n\nPenelitian ini dilakukan pada siswa.");
  assert.equal(report.insufficientData, true);
  assert.equal(report.riskLevel, "insufficient");
  assert.equal(report.riskLabel, "Belum Cukup Data");
  assert.equal("aiProbabilityPercent" in report, false);
  assert.ok(report.honestDisclaimer.toLowerCase().includes("turnitin"));
});

test("AiDetector flags AI clichés, repeated openers, uniform sentence cadence, and template closings", () => {
  require("../src/shared/anti_slop_rules.js");
  const AiDetector = require("../src/shared/ai_detector.js");

  const aiLikeDraft = [
    "Di era digital saat ini, pemanfaatan teknologi informasi berkembang sangat cepat bagi pelajar di berbagai sekolah menengah atas.",
    "Tidak dapat dipungkiri bahwa perangkat pintar memainkan peran krusial dalam membantu kegiatan belajar siswa di kelas ekonomi.",
    "Selain itu, penggunaan aplikasi pembelajaran daring mendorong efektivitas pencatatan transaksi akuntansi perusahaan jasa secara menyeluruh dan terpadu.",
    "Selain itu, pendampingan guru sangatlah penting untuk memastikan siswa memahami setiap tahap siklus akuntansi dengan baik dan benar.",
    "Dengan demikian, dapat disimpulkan bahwa integrasi teknologi secara holistik memberikan kontribusi signifikan dalam berbagai aspek pembelajaran."
  ].join("\n\n");

  const report = AiDetector.analyzeDraft(aiLikeDraft, { sourceContext: "" });
  assert.equal(report.insufficientData, false);
  assert.equal(report.riskLevel, "high");
  assert.equal(report.riskLabel, "Risiko Pola AI Tinggi");
  assert.ok(report.metrics.sentenceCount >= 5);
  assert.ok(report.metrics.sentenceStdDev < 3.5);
  assert.ok(report.findings.some((f) => f.category === "cliche"));
  assert.ok(report.findings.some((f) => f.category === "opener_repetition"));
  assert.ok(report.findings.some((f) => f.category === "burstiness"));
  assert.ok(report.flaggedSnippets.length >= 2);
  assert.ok(report.flaggedSnippets.some((s) => s.sentence.includes("Di era digital")));
});

test("AiDetector rates varied human-like Indonesian academic prose low when citations match source context", () => {
  require("../src/shared/anti_slop_rules.js");
  const AiDetector = require("../src/shared/ai_detector.js");

  const humanLikeDraft = [
    "Mahasiswa kerap kesulitan melepas kebiasaan memeriksa notifikasi ponsel ketika sedang belajar mandiri di asrama. Dalam pengamatan awal di UIN Sunan Gunung Djati Bandung, beberapa responden menghabiskan lebih dari tiga jam sehari hanya untuk menggulir linimasa media sosial. Kebiasaan tersebut membuat waktu belajar efektif mereka tersita.",
    "Adapun kecenderungan ini dimungkinkan karena individu yang cemas saat bertatap muka mencari ruang aman di dunia maya. Kandell (1998) menyatakan bahwa mahasiswa berada pada fase transisi yang rentan terhadap ketergantungan internet. Hal ini sejalan dengan data lapangan bahwa 74.6% responden berada pada kategori kecemasan sosial sedang, meski faktor lain di luar penelitian ini bisa jadi turut memengaruhi."
  ].join("\n\n");

  const sourceContext = "Observasi mahasiswa UIN Sunan Gunung Djati Bandung merujuk teori Kandell (1998) dengan temuan 74.6% kategori sedang.";
  const report = AiDetector.analyzeDraft(humanLikeDraft, {
    sourceContext,
    writingFingerprint: { avgWordsPerSentence: 16 }
  });

  assert.equal(report.insufficientData, false);
  assert.equal(report.riskLevel, "low");
  assert.equal(report.riskLabel, "Risiko Pola AI Rendah");
  assert.ok(report.metrics.sentenceStdDev >= 3.5);
  assert.equal(report.unverifiedClaims.length, 0);
  assert.equal(report.sourceVerificationStatus, "verified_against_source");
});

test("AiDetector flags unverified citations/statistics and cadence drift honestly", () => {
  require("../src/shared/anti_slop_rules.js");
  const AiDetector = require("../src/shared/ai_detector.js");

  const draftWithUnverifiedData = [
    "Siswa kelas XII mencatat transaksi jurnal umum di buku kerja. Latihan dilakukan setiap pekan.",
    "Menurut Wijaya (2023), penggunaan media interaktif meningkatkan ketelitian siswa hingga 88.5% dalam satu semester penuh. Hal ini terjadi karena peserta didik bisa memeriksa ulang saldo akun secara mandiri dan teratur setiap kali selesai menyusun neraca lajur di laboratorium."
  ].join("\n\n");

  const report = AiDetector.analyzeDraft(draftWithUnverifiedData, {
    sourceContext: "Siswa kelas XII mencatat transaksi jurnal umum pada mata pelajaran ekonomi.",
    writingFingerprint: { avgWordsPerSentence: 6 }
  });

  assert.equal(report.sourceVerificationStatus, "unverified_claims_found");
  assert.ok(report.unverifiedClaims.some((c) => c.value.includes("Wijaya") && c.value.includes("2023")));
  assert.ok(report.unverifiedClaims.some((c) => c.value.includes("88.5%")));
  assert.ok(report.findings.some((f) => f.category === "cadence_drift"));
  assert.notEqual(report.riskLevel, "low");
});
