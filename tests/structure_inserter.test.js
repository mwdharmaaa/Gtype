"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

function createMockNode(tag, attrs = {}, text = "") {
  const listeners = {};
  return {
    tagName: tag.toUpperCase(),
    id: attrs.id || "",
    className: attrs.className || "",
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
    click() {
      this._events.push("nativeClick");
      (listeners.click || []).forEach((fn) => fn({ type: "click", target: this }));
    },
    getBoundingClientRect() { return { left: 10, top: 10, width: 40, height: 20 }; }
  };
}

function setupStructureEnv() {
  const editorTarget = createMockNode("div", { contenteditable: "true" });
  const insertMenuBtn = createMockNode("div", { id: "docs-insert-menu" }, "Insert");
  const tableMenu = createMockNode("div", { className: "goog-menuitem", role: "menuitem" }, "Table");
  const tocMenu = createMockNode("div", { className: "goog-menuitem", role: "menuitem" }, "Table of contents");
  const hfMenu = createMockNode("div", { className: "goog-menuitem", role: "menuitem" }, "Headers & footers");

  const gridCell2x3 = createMockNode("div", { className: "goog-dimension-picker-cell", "aria-label": "2x3" });
  const tocDotted = createMockNode("div", { className: "goog-menuitem", role: "menuitem" }, "With page numbers dotted");
  const headerItem = createMockNode("div", { className: "goog-menuitem", role: "menuitem" }, "Header");

  let activeMenu = null;
  const typedChunks = [];
  insertMenuBtn.addEventListener("click", () => { activeMenu = "insert"; });
  tableMenu.addEventListener("mouseover", () => { activeMenu = "table_grid"; });
  tableMenu.addEventListener("click", () => { activeMenu = "table_grid"; });
  tocMenu.addEventListener("mouseover", () => { activeMenu = "toc_sub"; });
  tocMenu.addEventListener("click", () => { activeMenu = "toc_sub"; });
  hfMenu.addEventListener("mouseover", () => { activeMenu = "hf_sub"; });
  hfMenu.addEventListener("click", () => { activeMenu = "hf_sub"; });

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
    getElementById: (id) => (id === "docs-insert-menu" ? insertMenuBtn : null),
    querySelector: (sel) => (sel.includes("contenteditable") ? editorTarget : (sel.includes("docs-insert-menu") ? insertMenuBtn : null)),
    querySelectorAll: (sel) => {
      if (sel.includes("dimension-picker")) return activeMenu === "table_grid" ? [gridCell2x3] : [];
      if (sel.includes("menuitem")) {
        if (activeMenu === "insert") return [tableMenu, tocMenu, hfMenu];
        if (activeMenu === "toc_sub") return [tocDotted];
        if (activeMenu === "hf_sub") return [headerItem];
        return [];
      }
      return [];
    }
  };
  globalThis.AutoTyper = {
    getEditorTarget: () => editorTarget,
    getEditorIframe: () => null,
    focusEditor: () => {},
    clickElement: (el) => { el.click(); return true; },
    typeText: async (txt) => { typedChunks.push(txt); return true; },
    applyAlignment: () => true
  };
  globalThis.GTyipeTypographyFormatter = {
    setAlignment: async () => ({ success: true })
  };

  return { editorTarget, gridCell2x3, tocDotted, headerItem, typedChunks };
}

test("StructureInserter inserts native table, native TOC, and header/footer text", async () => {
  const env = setupStructureEnv();
  require("../src/content/format/docs_dom_helpers.js");
  require("../src/content/format/structure_inserter.js");

  const rTbl = await globalThis.GTyipeStructureInserter.insertTable({
    rows: 2,
    cols: 3,
    headers: ["No", "Aspek", "Skor"],
    data: [["1", "Kejelasan", "95"]]
  });
  assert.equal(rTbl.success, true);
  assert.ok(env.gridCell2x3._events.includes("nativeClick"));
  assert.ok(env.typedChunks.includes("No"));
  assert.ok(env.typedChunks.includes("95"));

  const rToc = await globalThis.GTyipeStructureInserter.insertTableOfContents({ style: "dotted" });
  assert.equal(rToc.success, true);
  assert.ok(env.tocDotted._events.includes("nativeClick"));

  const rHf = await globalThis.GTyipeStructureInserter.setHeaderFooterText({
    position: "header",
    text: "BAB I PENDAHULUAN",
    alignment: "right",
    clearExisting: true
  });
  assert.equal(rHf.success, true);
  assert.ok(env.headerItem._events.includes("nativeClick"));
  assert.ok(env.typedChunks.includes("BAB I PENDAHULUAN"));
  assert.ok(env.editorTarget._events.includes("keydown:Escape"));
});
