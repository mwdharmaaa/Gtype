import test from "node:test";
import assert from "node:assert/strict";
import "../src/shared/format_presets.js";
import "../src/shared/format_protocol.js";
import { parseResponseDraft } from "../src/sidepanel/gemini_card.js";

test("gemini_card parseResponseDraft separates formatPlan, discussionText, and draftText", () => {
  const sample = [
    "Format dokumen siap diubah ke Times New Roman 12pt dengan margin 4-4-3-3 cm.",
    "<<<FORMAT_AKSI>>>",
    '{"summary":"Format Skripsi","actions":[{"type":"setFontFamily","fontFamily":"Times New Roman"},{"type":"setMargins","margins":"4-4-3-3"}]}',
    "<<<AKHIR_FORMAT_AKSI>>>",
    "<<<DRAF_DOKUMEN>>>",
    "BAB 1 PENDAHULUAN\n\n1.1 Latar Belakang",
    "<<<AKHIR_DRAF_DOKUMEN>>>"
  ].join("\n");

  const res = parseResponseDraft(sample);
  assert.equal(res.hasFormatActions, true);
  assert.equal(res.formatPlan.summary, "Format Skripsi");
  assert.equal(res.formatPlan.actions.length, 2);
  assert.equal(res.hasDraft, true);
  assert.ok(res.draftText.includes("BAB 1 PENDAHULUAN"));
  assert.ok(!res.discussionText.includes("FORMAT_AKSI"));
  assert.ok(res.discussionText.includes("Times New Roman 12pt"));
});
