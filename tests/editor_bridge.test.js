"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

test("EditorBridge resolves iframe editable target, restores empty selection, and falls back when iframe is absent", () => {
  const editable = { focusCalls: 0, focus() { this.focusCalls += 1; } };
  const body = { focusCalls: 0, focus() { this.focusCalls += 1; } };
  const winFocus = { count: 0 };
  const rangeOps = [];
  const selection = {
    rangeCount: 0,
    removeAllRanges() { rangeOps.push("remove"); this.rangeCount = 0; },
    addRange() { rangeOps.push("add"); this.rangeCount = 1; }
  };
  const ifrDoc = {
    body,
    querySelector: (sel) => (sel.includes("contenteditable") ? editable : null),
    getSelection: () => selection,
    createRange: () => ({
      selectNodeContents(el) { rangeOps.push(el === editable ? "select-editable" : "select-other"); },
      collapse(flag) { rangeOps.push(`collapse:${flag}`); }
    })
  };
  const iframe = {
    contentDocument: ifrDoc,
    contentWindow: { focus() { winFocus.count += 1; } }
  };

  let useIframe = true;
  globalThis.window = globalThis;
  globalThis.document = {
    body,
    querySelector: (sel) => {
      if (useIframe && sel.includes("texteventtarget")) return iframe;
      if (sel.includes("kix-appview-editor [contenteditable")) return editable;
      return null;
    }
  };

  delete globalThis.GTyipeEditorBridge;
  delete require.cache[require.resolve("../src/content/typer/editor_bridge.js")];
  const bridge = require("../src/content/typer/editor_bridge.js");

  assert.equal(bridge.getEditorIframe(), iframe);
  assert.equal(bridge.getEditorTarget(), editable);

  bridge.focusEditor();
  assert.equal(winFocus.count, 1);
  assert.equal(editable.focusCalls, 1);
  assert.deepEqual(rangeOps, ["select-editable", "collapse:false", "remove", "add"]);

  // Does not clobber existing non-empty selection
  bridge.focusEditor();
  assert.equal(rangeOps.length, 4);

  // Fallback without iframe resolves appview editable or document.body
  useIframe = false;
  assert.equal(bridge.getEditorIframe(), null);
  assert.equal(bridge.getEditorTarget(), editable);
});
