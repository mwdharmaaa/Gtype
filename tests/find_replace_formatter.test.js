"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

function createMockNode(tag, attrs = {}, text = "") {
  const listeners = {};
  return {
    tagName: tag.toUpperCase(),
    id: attrs.id || "",
    className: attrs.className || "",
    value: attrs.value || "",
    type: attrs.type || "",
    textContent: text,
    innerText: text,
    style: { display: "block", visibility: "visible" },
    classList: { contains: (c) => (attrs.className || "").includes(c) },
    _attrs: { ...attrs },
    _events: [],
    getAttribute(k) { return this._attrs[k] ?? null; },
    setAttribute(k, v) { this._attrs[k] = String(v); },
    addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); },
    dispatchEvent(evt) {
      this._events.push(evt.type + (evt.key ? `:${evt.key}` : ""));
      (listeners[evt.type] || []).forEach((fn) => fn(evt));
      return true;
    },
    focus() {},
    select() {},
    scrollIntoView() {},
    click() {
      this._events.push("nativeClick");
      (listeners.click || []).forEach((fn) => fn({ type: "click", target: this }));
    },
    getBoundingClientRect() { return { left: 10, top: 10, width: 120, height: 20 }; }
  };
}

function setupEnv() {
  const editorTarget = createMockNode("div", { contenteditable: "true" });
  const findInput = createMockNode("input", { type: "text", "aria-label": "Find" });
  const replaceInput = createMockNode("input", { type: "text", "aria-label": "Replace with" });
  const matchCaseCb = createMockNode("div", { role: "checkbox", "aria-checked": "false", "aria-label": "Match case" });
  const replaceAllBtn = createMockNode("button", {}, "Replace all");
  const closeBtn = createMockNode("button", { "aria-label": "Close" }, "Done");
  const dialog = createMockNode("div", { className: "docs-findandreplacedialog", role: "dialog" }, "Find and replace");

  dialog.querySelectorAll = (sel) => {
    if (sel.includes("input")) return [findInput, replaceInput];
    if (sel.includes("checkbox")) return [matchCaseCb];
    if (sel.includes("button")) return [replaceAllBtn, closeBtn];
    return [];
  };
  dialog.querySelector = () => null;

  const p1 = createMockNode("div", { className: "kix-paragraphrenderer" }, "BAB 1 PENDAHULUAN");
  const p2 = createMockNode("div", { className: "kix-paragraphrenderer" }, "Paragraf isi biasa.");

  let dialogOpen = false;
  editorTarget.addEventListener("keydown", (e) => {
    if (e.ctrlKey && e.key === "h") dialogOpen = true;
  });
  closeBtn.addEventListener("click", () => { dialogOpen = false; });

  const appliedSubActions = [];
  globalThis.window = globalThis;
  globalThis.Event = class { constructor(type, opts = {}) { this.type = type; Object.assign(this, opts); } };
  globalThis.KeyboardEvent = class extends globalThis.Event {};
  globalThis.MouseEvent = class extends globalThis.Event {};
  globalThis.PointerEvent = class extends globalThis.Event {};
  globalThis.getComputedStyle = () => ({ display: "block", visibility: "visible" });
  globalThis.document = {
    activeElement: editorTarget,
    body: editorTarget,
    execCommand: () => true,
    getElementById: () => null,
    querySelector: (sel) => {
      if (sel.includes("dialog")) return dialogOpen ? dialog : null;
      if (sel.includes("contenteditable")) return editorTarget;
      return null;
    },
    querySelectorAll: (sel) => {
      if (sel.includes("kix-paragraphrenderer")) return [p1, p2];
      return [];
    }
  };
  globalThis.AutoTyper = {
    getEditorTarget: () => editorTarget,
    getEditorIframe: () => null,
    focusEditor: () => {},
    clickElement: (el) => { el.click(); return true; },
    isHeadingLine: (t) => t.startsWith("BAB")
  };
  globalThis.PageLearner = {
    auditDocumentHealth: () => ({
      puebiIssues: [{ wrong: "analisa", fix: "analisis", count: 2 }]
    })
  };

  return {
    findInput,
    replaceInput,
    replaceAllBtn,
    p1,
    isDialogOpen: () => dialogOpen,
    appliedSubActions
  };
}

test("FindReplaceFormatter executes Ctrl+H findAndReplace and autoFixPuebi", async () => {
  const env = setupEnv();
  require("../src/shared/format_presets.js");
  require("../src/shared/format_protocol_ext.js");
  require("../src/shared/format_protocol.js");
  require("../src/content/format/docs_dom_helpers.js");
  require("../src/content/format/find_replace_formatter.js");

  const res = await globalThis.GTyipeFindReplaceFormatter.autoFixPuebi();
  assert.equal(res.success, true);
  assert.equal(res.fixedCount, 1);
  assert.equal(env.findInput.value, "analisa");
  assert.equal(env.replaceInput.value, "analisis");
  assert.ok(env.replaceAllBtn._events.includes("nativeClick"));
  assert.equal(env.isDialogOpen(), false);
});

test("FindReplaceFormatter formats targeted headings/section via formatByTarget", async () => {
  const env = setupEnv();
  const res = await globalThis.GTyipeFindReplaceFormatter.formatByTarget(
    {
      type: "formatByTarget",
      query: "BAB 1",
      matchType: "section",
      actions: [{ type: "setFontSize", fontSize: 14, scope: "selection" }]
    },
    async (act) => {
      env.appliedSubActions.push(act);
      return { success: true };
    }
  );
  assert.equal(res.success, true);
  assert.ok(env.p1._events.includes("click"));
  assert.equal(env.appliedSubActions.length, 1);
  assert.equal(env.appliedSubActions[0].fontSize, 14);
});
