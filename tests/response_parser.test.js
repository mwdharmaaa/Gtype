"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

delete globalThis.GTyipeResponseParser;
delete require.cache[require.resolve("../src/shared/format_presets.js")];
delete require.cache[require.resolve("../src/shared/format_protocol.js")];
delete require.cache[require.resolve("../src/shared/response_parser.js")];
require("../src/shared/format_presets.js");
require("../src/shared/format_protocol.js");
const parser = require("../src/shared/response_parser.js");

test("ResponseParser extracts proactive clarification options cleanly", () => {
  const raw = [
    "Siap bantu menyusun kerangka.",
    "<<<<KLARIFIKASI>>>>",
    "Pertanyaan: Mau fokus pendekatan apa?",
    "- Opsi A: Kuantitatif eksperimental",
    "- Opsi B: Kualitatif studi kasus",
    "<<<<AKHIR_KLARIFIKASI>>>>"
  ].join("\n");

  const parsed = parser.parseResponseDraft(raw);
  assert.equal(parsed.hasClarification, true);
  assert.equal(parsed.clarification.question, "Mau fokus pendekatan apa?");
  assert.equal(parsed.clarification.options.length, 2);
  assert.equal(parsed.clarification.options[0].label, "Opsi A");
  assert.equal(parsed.hasDraft, false);
});

test("ResponseParser recovers truncated unclosed draft tags and heading-based fallbacks", () => {
  const unclosed = [
    "Oke aku buatkan draf awal:",
    "<<<<DRAF_DOKUMEN>>>>",
    "BAB 1 PENDAHULUAN\n\nParagraf pembuka yang terpotong"
  ].join("\n");
  const res1 = parser.parseResponseDraft(unclosed);
  assert.equal(res1.hasDraft, true);
  assert.equal(res1.discussionText, "Oke aku buatkan draf awal:");
  assert.ok(res1.draftText.startsWith("BAB I PENDAHULUAN"));

  const headingFallback = [
    "Ini penjelasannya ya.",
    "",
    "BAB 2 METODOLOGI",
    "",
    "Paragraf metodologi.",
    "",
    "Apakah Anda ingin menambahkan sub-bab lain?"
  ].join("\n");
  const res2 = parser.parseResponseDraft(headingFallback);
  assert.equal(res2.hasDraft, true);
  assert.ok(res2.draftText.includes("Paragraf metodologi."));
  assert.equal(res2.draftText.includes("Apakah Anda"), false);
  assert.ok(res2.discussionText.includes("Ini penjelasannya ya."));
  assert.ok(res2.discussionText.includes("Apakah Anda"));

  const chatAnswerWithHeading = [
    "DAFTAR PUSTAKA di dokumen yoghurt kamu memang cuma berisi 2 sumber:",
    "1. Tamime (2007)",
    "2. Widodo (2015)"
  ].join("\n\n");
  const resChat = parser.parseResponseDraft(chatAnswerWithHeading, { allowHeuristicDraft: false });
  assert.equal(resChat.hasDraft, false, "Chat discussion mode must not hijack heading answers into a draft box");
  assert.ok(resChat.discussionText.includes("Tamime (2007)"));
});
