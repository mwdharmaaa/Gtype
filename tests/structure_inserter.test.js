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

test("StructureInserter clicks exact cols x rows grid in Indonesian Docs and navigates cells with Tab + exits table", async () => {
  const listeners = {};
  const makeNode = (tag, attrs = {}, text = "") => ({
    tagName: tag.toUpperCase(),
    id: attrs.id || "",
    className: attrs.className || "",
    textContent: text,
    innerText: text,
    isConnected: true,
    _attrs: { ...attrs },
    _events: [],
    style: { display: "block", visibility: "visible" },
    classList: { contains: (c) => (attrs.className || "").includes(c) },
    getAttribute(k) { return this._attrs[k] ?? null; },
    setAttribute(k, v) { this._attrs[k] = String(v); },
    addEventListener(t, fn) { (listeners[attrs.key || text || t] = listeners[attrs.key || text || t] || {}); (listeners[attrs.key || text || t][t] = listeners[attrs.key || text || t][t] || []).push(fn); },
    dispatchEvent(evt) {
      this._events.push(evt.type + (evt.key ? `:${evt.key}` : ""));
      const map = listeners[attrs.key || text || evt.type] || {};
      (map[evt.type] || []).forEach((fn) => fn(evt));
      return true;
    },
    click() {
      this._events.push("nativeClick");
      const map = listeners[attrs.key || text || "click"] || {};
      (map.click || []).forEach((fn) => fn({ type: "click", target: this }));
    },
    focus() {},
    scrollIntoView() {},
    getBoundingClientRect() { return { left: 10, top: 10, width: 40, height: 20 }; },
    closest() { return null; }
  });

  const editorTarget = makeNode("div", { key: "editor", contenteditable: "true" });
  const insertBtn = makeNode("div", { key: "insert", id: "docs-insert-menu", role: "menuitem", "aria-label": "Sisipkan" }, "Sisipkan");
  const tabelItem = makeNode("div", { key: "tabel", className: "goog-menuitem", role: "menuitem", "aria-haspopup": "true" }, "Tabel");
  const cellWrongOrder = makeNode("div", { key: "c23", className: "goog-dimension-picker-cell", "aria-label": "2 x 3" });
  const cellExactColsRows = makeNode("div", { key: "c32", className: "goog-dimension-picker-cell", "aria-label": "3 x 2" });

  let menuState = null;
  insertBtn.addEventListener("mousedown", () => { menuState = "insert"; });
  tabelItem.addEventListener("mouseenter", () => { if (menuState === "insert") menuState = "table_grid"; });

  const typed = [];
  let tabCount = 0;
  let exitedDown = false;
  editorTarget.addEventListener("keydown", (e) => {
    if (e.key === "Tab") tabCount += 1;
    if (e.key === "ArrowDown") exitedDown = true;
  });

  globalThis.window = globalThis;
  globalThis.getComputedStyle = () => ({ display: "block", visibility: "visible" });
  globalThis.document = {
    activeElement: editorTarget,
    body: editorTarget,
    execCommand: () => true,
    dispatchEvent: () => true,
    getElementById: (id) => (id === "docs-insert-menu" ? insertBtn : null),
    querySelector: (sel) => (sel.includes("docs-insert-menu") ? insertBtn : (sel.includes("contenteditable") ? editorTarget : null)),
    querySelectorAll: (sel) => {
      if (sel.includes("dimension-picker")) return menuState === "table_grid" ? [cellWrongOrder, cellExactColsRows] : [];
      if (sel.includes("goog-menuitem") || sel.includes("[role='menuitem']")) return menuState === "insert" ? [tabelItem] : [];
      if (sel.includes("#docs-insert-menu")) return [insertBtn];
      return [];
    }
  };
  globalThis.AutoTyper = {
    getEditorTarget: () => editorTarget,
    getEditorIframe: () => null,
    focusEditor: () => {},
    typeText: async (t) => { typed.push(t); return true; }
  };

  require("../src/content/ui/docs_ui_scanner.js");
  require("../src/content/ui/docs_ui_driver.js");
  require("../src/content/format/docs_dom_helpers.js");
  require("../src/content/format/structure_inserter.js");

  // 2 rows x 3 cols -> Google Docs aria-label is "3 x 2" (cols x rows)
  const res = await globalThis.GTyipeStructureInserter.insertTable({
    rows: 2,
    cols: 3,
    headers: ["No", "Nama", "Nilai"],
    data: [["1", "Budi", "90"]]
  });

  assert.equal(res.success, true);
  assert.ok(cellExactColsRows._events.includes("nativeClick"));
  assert.equal(cellWrongOrder._events.includes("nativeClick"), false);
  assert.deepEqual(typed, ["No", "Nama", "Nilai", "1", "Budi", "90"]);
  assert.equal(tabCount, 5);
  assert.equal(exitedDown, true);
});

test("StructureInserter inserts lightweight HTML table via single ClipboardEvent paste when Docs intercepts paste", async () => {
  let menuClicked = false;
  let typedCellCount = 0;
  let capturedPaste = null;

  const editorTarget = {
    tagName: "DIV",
    isConnected: true,
    dispatchEvent(evt) {
      if (evt.type === "paste") {
        capturedPaste = {
          html: evt.clipboardData?.getData("text/html") || "",
          plain: evt.clipboardData?.getData("text/plain") || ""
        };
        return false; // Simulate Google Docs Kix calling preventDefault()
      }
      return true;
    },
    focus() {}
  };
  const iframe = {
    contentWindow: { focus() {} },
    contentDocument: { body: editorTarget, querySelector: () => editorTarget }
  };

  globalThis.window = globalThis;
  globalThis.DataTransfer = class {
    constructor() { this._map = {}; }
    setData(type, val) { this._map[type] = val; }
    getData(type) { return this._map[type] || ""; }
  };
  globalThis.ClipboardEvent = class {
    constructor(type, opts = {}) {
      this.type = type;
      Object.assign(this, opts);
    }
  };
  globalThis.Event = class { constructor(type, opts = {}) { this.type = type; Object.assign(this, opts); } };
  globalThis.KeyboardEvent = class extends globalThis.Event {};
  globalThis.MouseEvent = class extends globalThis.Event {};
  globalThis.PointerEvent = class extends globalThis.Event {};
  globalThis.document = {
    activeElement: editorTarget,
    body: editorTarget,
    getElementById: (id) => (id === "docs-insert-menu" ? { click() { menuClicked = true; }, dispatchEvent() { menuClicked = true; } } : null),
    querySelector: (sel) => (sel.includes("texteventtarget") ? iframe : null),
    querySelectorAll: () => []
  };
  globalThis.AutoTyper = {
    getEditorTarget: () => editorTarget,
    getEditorIframe: () => iframe,
    focusEditor: () => {},
    typeText: async () => { typedCellCount += 1; return true; }
  };

  try {
    delete require.cache[require.resolve("../src/content/format/structure_inserter.js")];
    require("../src/content/format/structure_inserter.js");

    const res = await globalThis.GTyipeStructureInserter.insertTable({
      rows: 2,
      cols: 2,
      headers: ["Parameter <Uji>", "Nilai & Satuan"],
      data: [["Suhu", "28 C"]]
    });

    assert.equal(res.success, true);
    assert.equal(res.method, "html_paste");
    assert.equal(menuClicked, false, "HTML paste must skip opening Insert -> Table menu");
    assert.equal(typedCellCount, 0, "HTML paste must not invoke per-cell AutoTyper.typeText");
    assert.ok(capturedPaste && capturedPaste.html.includes("<table"));
    assert.ok(capturedPaste.html.includes("Parameter &lt;Uji&gt;"));
    assert.ok(capturedPaste.html.includes("Nilai &amp; Satuan"));
    assert.ok(capturedPaste.html.includes("28 C"));
  } finally {
    delete globalThis.ClipboardEvent;
    delete globalThis.DataTransfer;
  }
});
