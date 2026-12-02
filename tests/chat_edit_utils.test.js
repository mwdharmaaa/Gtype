import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const chatEdit = require("../src/shared/chat_edit_utils.js");

test("sliceHistoryForEdit truncates from target user turn and preserves prior turns immutably", () => {
  const history = [
    { role: "user", text: "Prompt 1", attachments: [] },
    { role: "model", text: "Answer 1" },
    { role: "user", text: "Prompt 2", attachments: [{ kind: "text", name: "notes.txt", text: "abc" }] },
    { role: "model", text: "Answer 2" },
    { role: "user", text: "Prompt 3", attachments: [] },
    { role: "model", text: "Answer 3" }
  ];

  const res = chatEdit.sliceHistoryForEdit(history, 1);
  assert.equal(res.entryIndex, 2);
  assert.equal(res.nextHistory.length, 2);
  assert.deepEqual(res.nextHistory.map((m) => m.text), ["Prompt 1", "Answer 1"]);
  assert.equal(res.originalEntry.text, "Prompt 2");
  assert.equal(res.originalEntry.attachments[0].name, "notes.txt");
  // Original array must remain untouched
  assert.equal(history.length, 6);
});

test("sliceHistoryForEdit clears everything when editing the first user turn (index 0)", () => {
  const history = [
    { role: "user", text: "First prompt", attachments: [] },
    { role: "model", text: "First answer" }
  ];

  const res = chatEdit.sliceHistoryForEdit(history, 0);
  assert.equal(res.entryIndex, 0);
  assert.deepEqual(res.nextHistory, []);
  assert.equal(res.originalEntry.text, "First prompt");
});

test("sliceHistoryForEdit keeps committed turns when editing an uncommitted errored DOM user bubble", () => {
  const history = [
    { role: "user", text: "Turn 0", attachments: [] },
    { role: "model", text: "Reply 0" }
  ];

  const res = chatEdit.sliceHistoryForEdit(history, 1);
  assert.equal(res.entryIndex, 2);
  assert.equal(res.nextHistory.length, 2);
  assert.equal(res.originalEntry, null);
});

test("sliceHistoryForEdit handles invalid ordinal or empty history safely", () => {
  const history = [{ role: "user", text: "Only" }];
  const neg = chatEdit.sliceHistoryForEdit(history, -1);
  assert.equal(neg.entryIndex, -1);
  assert.equal(neg.nextHistory.length, 1);

  const empty = chatEdit.sliceHistoryForEdit(null, 0);
  assert.equal(empty.entryIndex, 0);
  assert.deepEqual(empty.nextHistory, []);
});

test("canSubmitEditedPrompt validates text and preserves attachment-only edits", () => {
  assert.deepEqual(chatEdit.canSubmitEditedPrompt("   ", []), {
    ok: false,
    cleanText: "",
    reason: "Prompt tidak boleh kosong."
  });

  const withText = chatEdit.canSubmitEditedPrompt("  Tolong perbaiki paragraf ini  ", []);
  assert.equal(withText.ok, true);
  assert.equal(withText.cleanText, "Tolong perbaiki paragraf ini");

  const attOnly = chatEdit.canSubmitEditedPrompt("   ", [{ name: "chart.png" }]);
  assert.equal(attOnly.ok, true);
  assert.equal(attOnly.cleanText, "Tolong analisis dan jelaskan isi lampiran berikut.");
});

test("removeNodesFrom removes start node and all trailing siblings without touching earlier nodes", () => {
  const n0 = { id: "u0", removed: false, remove() { this.removed = true; } };
  const n1 = { id: "u1", removed: false, remove() { this.removed = true; } };
  const n2 = { id: "a1", removed: false, remove() { this.removed = true; } };
  const n3 = { id: "u2", removed: false, remove() { this.removed = true; } };
  n0.nextSibling = n1;
  n1.nextSibling = n2;
  n2.nextSibling = n3;
  n3.nextSibling = null;

  const removedCount = chatEdit.removeNodesFrom(n1);
  assert.equal(removedCount, 3);
  assert.equal(n0.removed, false);
  assert.equal(n1.removed, true);
  assert.equal(n2.removed, true);
  assert.equal(n3.removed, true);
  assert.equal(chatEdit.removeNodesFrom(null), 0);
});

test("computeUserBubbleIndex returns 0-based index across user elements", () => {
  const u0 = { id: "u0" };
  const u1 = { id: "u1" };
  const u2 = { id: "u2" };
  assert.equal(chatEdit.computeUserBubbleIndex([u0, u1, u2], u1), 1);
  assert.equal(chatEdit.computeUserBubbleIndex([u0, u1, u2], {}), -1);
  assert.equal(chatEdit.computeUserBubbleIndex(null, u0), -1);
});
