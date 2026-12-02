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

test("mountInlinePromptEditor handles edit commit, invalid empty text, and cancel cleanly", () => {
  function makeEl(tag) {
    const classes = new Set();
    return {
      tagName: tag.toUpperCase(),
      className: "",
      style: {},
      children: [],
      textContent: "",
      value: "",
      scrollHeight: 60,
      ownerDocument: null,
      parentNode: null,
      nextSibling: null,
      classList: {
        add(c) { classes.add(c); },
        remove(c) { classes.delete(c); },
        contains(c) { return classes.has(c); }
      },
      appendChild(child) {
        child.parentNode = this;
        this.children.push(child);
        return child;
      },
      insertBefore(child, ref) {
        child.parentNode = this;
        const i = this.children.indexOf(ref);
        if (i >= 0) this.children.splice(i, 0, child);
        else this.children.push(child);
        return child;
      },
      remove() {
        if (!this.parentNode) return;
        const idx = this.parentNode.children.indexOf(this);
        if (idx >= 0) this.parentNode.children.splice(idx, 1);
      },
      focus() {},
      setSelectionRange() {}
    };
  }

  const fakeDoc = { createElement: (t) => { const el = makeEl(t); el.ownerDocument = fakeDoc; return el; } };
  const bubbleEl = fakeDoc.createElement("div");
  const topRowEl = fakeDoc.createElement("div");
  bubbleEl.appendChild(topRowEl);

  const classes = {
    editing: "editing",
    editor: "user-msg-editor",
    input: "user-msg-edit-input",
    actions: "user-msg-edit-actions",
    cancel: "user-msg-edit-cancel",
    save: "user-msg-edit-save"
  };

  let invalidMsg = "";
  let committed = "";
  const handle = chatEdit.mountInlinePromptEditor({
    bubbleEl,
    topRowEl,
    initialText: "Draft awal",
    attachments: [],
    classes,
    onInvalid: (m) => { invalidMsg = m; },
    onCommit: (t) => { committed = t; }
  });

  assert.ok(handle);
  assert.equal(bubbleEl.classList.contains("editing"), true);
  assert.equal(topRowEl.style.display, "none");

  // Duplicate mount while already editing must be ignored
  assert.equal(chatEdit.mountInlinePromptEditor({ bubbleEl, topRowEl, initialText: "x", classes }), null);

  const editorWrap = bubbleEl.children[1];
  const textarea = editorWrap.children[0];
  assert.equal(textarea.value, "Draft awal");

  // Empty prompt rejected
  textarea.value = "   ";
  handle.submitEdit();
  assert.equal(invalidMsg, "Prompt tidak boleh kosong.");
  assert.equal(committed, "");

  // Enter submits trimmed text
  textarea.value = "  Draft revisi baru  ";
  textarea.onkeydown({ key: "Enter", shiftKey: false, preventDefault() {} });
  assert.equal(committed, "Draft revisi baru");

  // Escape cancels cleanly and restores top row
  textarea.onkeydown({ key: "Escape", preventDefault() {} });
  assert.equal(bubbleEl.classList.contains("editing"), false);
  assert.equal(topRowEl.style.display, "");
});
