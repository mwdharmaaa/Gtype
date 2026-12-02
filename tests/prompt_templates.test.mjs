import test from "node:test";
import assert from "node:assert/strict";
import { PromptTemplates } from "../src/core/prompt_templates.js";

test("PromptTemplates directives expose live format engineering and anti-slop prose rules", () => {
  const discussDirective = PromptTemplates.getSystemDirective("discuss", {
    docTitle: "Skripsi Bab 1",
    fontFamily: "Arial",
    fontSize: "11pt",
    writingFingerprint: {
      styleSummary: "Rata-rata 14.5 kata/kalimat",
      sampleAnchorParagraphs: ["Siswa kelas XII A2 mencatat transaksi jasa pada jurnal umum."]
    }
  });
  assert.ok(discussDirective.includes("<<<FORMAT_AKSI>>>"));
  assert.ok(discussDirective.includes("setMargins"));
  assert.ok(discussDirective.includes("setFontFamily"));
  assert.ok(discussDirective.includes("insertPageNumbers"));
  assert.ok(discussDirective.includes("findAndReplace"));
  assert.ok(discussDirective.includes("setIndentationOptions"));
  assert.ok(discussDirective.includes("insertTable"));
  assert.ok(discussDirective.includes("insertTableOfContents"));
  assert.ok(discussDirective.includes("formatByTarget"));
  assert.ok(discussDirective.includes("applyPreset"));
  assert.ok(discussDirective.includes("ANTI-AI-SLOP"));
  assert.ok(discussDirective.includes("STYLE MIRRORING"));
  assert.ok(discussDirective.includes("Siswa kelas XII A2"));

  const writeDirective = PromptTemplates.getSystemDirective("write", null);
  assert.ok(writeDirective.includes("<<<FORMAT_AKSI>>>"));
  assert.ok(writeDirective.includes("ANTI-AI-SLOP"));

  const humanizePrompt = PromptTemplates.refine("Di era digital saat ini, siswa belajar.", "humanize");
  assert.ok(humanizePrompt.includes("bebas dari gaya klise AI"));
  assert.ok(humanizePrompt.includes("Adapun"));
  assert.ok(humanizePrompt.includes("Sejalan dengan"));
  assert.ok(humanizePrompt.includes("tanpa mengubah format"));
  assert.ok(discussDirective.includes("GAYA BAHASA AKADEMIK MANUSIAWI"));
  assert.ok(writeDirective.includes("GAYA BAHASA AKADEMIK MANUSIAWI"));
  assert.ok(discussDirective.includes("ATURAN MUTLAK PENOMORAN BAB"));
  assert.ok(writeDirective.includes("ATURAN MUTLAK PENOMORAN BAB"));
  assert.ok(discussDirective.includes("BAB I PENDAHULUAN"));
  assert.equal(discussDirective.includes("BAB 1 PENDAHULUAN"), false);
  assert.ok(discussDirective.includes("SEMUA bab yang diminta"));
  assert.ok(discussDirective.includes("WHOLE-DOCUMENT REWRITE"));
  assert.ok(discussDirective.includes("SELURUH isi dokumen aktif"));
  assert.ok(discussDirective.includes("DILARANG KERAS berhenti hanya di BAB I"));
  assert.ok(discussDirective.includes("ATURAN DETEKSI PERTANYAAN vs PENULISAN DRAF"));
  assert.ok(humanizePrompt.includes("SELURUH bagian dan semua bab"));
  assert.ok(discussDirective.includes("SATU BARIS"));
  assert.ok(discussDirective.includes("menuSearch"));
  assert.ok(discussDirective.includes("clickMenuPath"));
  assert.ok(discussDirective.includes("runAutonomousUi"));

  const chatDirective = PromptTemplates.getSystemDirective("chat", {
    docTitle: "Pembuatan Yoghurt Probiotik",
    fullText: "Pembuatan yoghurt menggunakan bakteri Lactobacillus bulgaricus.\n\nDAFTAR PUSTAKA\nTamime (2007)\nWidodo (2015)"
  });
  assert.ok(chatDirective.includes("MODE DISKUSI TANYA JAWAB MURNI"));
  assert.ok(chatDirective.includes("Pembuatan Yoghurt Probiotik"));
  assert.ok(chatDirective.includes("Tamime (2007)"));
  assert.ok(chatDirective.includes("DILARANG KERAS mengeluarkan blok <<<DRAF_DOKUMEN>>>"));
  assert.equal(chatDirective.includes("Sugiyono"), false, "Chat mode must not inject unrelated sample bibliography names");
});
