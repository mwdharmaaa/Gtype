"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

// Minimal DOM harness for testing DocsFormatter without external dependencies
function createMockElement(tag, attrs = {}, text = "") {
  const listeners = {};
  const children = [];
  const el = {
    tagName: tag.toUpperCase(),
    id: attrs.id || "",
    className: attrs.className || "",
    value: attrs.value || "",
    name: attrs.name || "",
    type: attrs.type || "",
    textContent: text,
    innerText: text,
    children,
    style: { display: attrs.display || "block", visibility: "visible" },
    classList: {
      _set: new Set((attrs.className || "").split(/\s+/).filter(Boolean)),
      contains(c) { return this._set.has(c); },
      add(c) { this._set.add(c); },
      remove(c) { this._set.delete(c); }
    },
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
    focus() { this._events.push("focus"); },
    select() { this._events.push("select"); },
    click() {
      this._events.push("nativeClick");
      (listeners.click || []).forEach((fn) => fn({ type: "click", target: this }));
    },
    getBoundingClientRect() { return { left: 10, top: 10, width: 40, height: 20 }; },
    appendChild(child) { children.push(child); return child; }
  };
  return el;
}

function setupMockDocsEnv(useInches = false) {
  const editorTarget = createMockElement("div", { contenteditable: "true" });
  const fontInput = createMockElement("input", { id: "fontSizeInputElement", value: "11" });
  const fontFamilyBtn = createMockElement("div", { id: "fontFamilySelect", className: "docs-font-family-select" }, "Arial");
  const lineSpacingBtn = createMockElement("div", { id: "lineSpacingMenuButton" }, "1.15");
  const boldBtn = createMockElement("div", { id: "boldButton", "aria-pressed": "false" });
  const italicBtn = createMockElement("div", { id: "italicButton", "aria-pressed": "false" });
  const alignJustifyBtn = createMockElement("div", { id: "alignJustify", "aria-pressed": "false" });
  const fileMenuBtn = createMockElement("div", { id: "docs-file-menu" }, "File");

  const tnrMenuItem = createMockElement("div", { className: "goog-menuitem docs-fontmenu-item", role: "menuitem" }, "Times New Roman");
  const spacing15Item = createMockElement("div", { className: "goog-menuitem", role: "menuitem" }, "1.5");
  const pageSetupMenuItem = createMockElement("div", { className: "goog-menuitem", role: "menuitem" }, "Page setup");

  const topInput = createMockElement("input", { "aria-label": useInches ? "Top (inches)" : "Top (cm)", value: useInches ? "1" : "2.54" });
  const bottomInput = createMockElement("input", { "aria-label": useInches ? "Bottom (inches)" : "Bottom (cm)", value: useInches ? "1" : "2.54" });
  const leftInput = createMockElement("input", { "aria-label": useInches ? "Left (inches)" : "Left (cm)", value: useInches ? "1" : "2.54" });
  const rightInput = createMockElement("input", { "aria-label": useInches ? "Right (inches)" : "Right (cm)", value: useInches ? "1" : "2.54" });
  const okBtn = createMockElement("button", { name: "ok", className: "goog-buttonset-default" }, "OK");
  const dialog = createMockElement(
    "div",
    { className: "docs-pagesetup-dialog", role: "dialog" },
    useInches ? "Margins (inches)" : "Margins (cm)"
  );
  dialog.appendChild(topInput);
  dialog.appendChild(bottomInput);
  dialog.appendChild(leftInput);
  dialog.appendChild(rightInput);
  dialog.appendChild(okBtn);
  dialog.querySelectorAll = (sel) => {
    if (sel.includes("input")) return [topInput, bottomInput, leftInput, rightInput];
    if (sel.includes("button") || sel.includes("ok")) return [okBtn];
    return [];
  };
  dialog.querySelector = (sel) => (sel.includes("ok") || sel.includes("default") ? okBtn : null);

  let menuOpen = null;
  let dialogOpen = false;
  fontFamilyBtn.addEventListener("click", () => { menuOpen = "font"; });
  lineSpacingBtn.addEventListener("click", () => { menuOpen = "spacing"; });
  fileMenuBtn.addEventListener("click", () => { menuOpen = "file"; });
  pageSetupMenuItem.addEventListener("click", () => { dialogOpen = true; menuOpen = null; });
  okBtn.addEventListener("click", () => { dialogOpen = false; });

  const byId = {
    fontSizeInputElement: fontInput,
    fontFamilySelect: fontFamilyBtn,
    lineSpacingMenuButton: lineSpacingBtn,
    boldButton: boldBtn,
    italicButton: italicBtn,
    alignJustify: alignJustifyBtn,
    "docs-file-menu": fileMenuBtn
  };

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
    getElementById: (id) => byId[id] || null,
    querySelector: (sel) => {
      if (sel.includes("pagesetup") || sel.includes("dialog")) return dialogOpen ? dialog : null;
      if (sel.includes("fontSizeInputElement")) return fontInput;
      if (sel.includes("fontFamilySelect") || sel.includes("docs-font-family-select")) return fontFamilyBtn;
      if (sel.includes("lineSpacingMenuButton")) return lineSpacingBtn;
      if (sel.includes("boldButton")) return boldBtn;
      if (sel.includes("italicButton")) return italicBtn;
      if (sel.includes("alignJustify")) return alignJustifyBtn;
      if (sel.includes("docs-file-menu")) return fileMenuBtn;
      if (sel.includes("contenteditable")) return editorTarget;
      return null;
    },
    querySelectorAll: (sel) => {
      if (sel.includes("menuitem") || sel.includes("fontmenu") || sel.includes("option")) {
        if (menuOpen === "font") return [tnrMenuItem];
        if (menuOpen === "spacing") return [spacing15Item];
        if (menuOpen === "file") return [pageSetupMenuItem];
        return [];
      }
      return [];
    }
  };

  globalThis.AutoTyper = {
    currentFontSize: 11,
    currentAlign: null,
    getEditorTarget: () => editorTarget,
    getEditorIframe: () => null,
    focusEditor: () => {},
    clickElement: (el) => { el.click(); return true; },
    changeFontSize: async (pt) => { fontInput.value = String(pt); return pt; },
    setBold: async (b) => { boldBtn.setAttribute("aria-pressed", String(Boolean(b))); return Boolean(b); },
    applyAlignment: (a) => { alignJustifyBtn.setAttribute("aria-pressed", String(a === "justify")); return true; },
    applyHeading: () => true
  };

  let learnCalled = false;
  globalThis.PageLearner = {
    learnPage: () => { learnCalled = true; return { fontFamily: "Times New Roman" }; }
  };

  return {
    editorTarget,
    fontInput,
    fontFamilyBtn,
    tnrMenuItem,
    spacing15Item,
    topInput,
    bottomInput,
    leftInput,
    rightInput,
    okBtn,
    isLearnCalled: () => learnCalled,
    isDialogOpen: () => dialogOpen
  };
}

test("DocsFormatter executes font, size, line spacing, alignment, and Page Setup margins (cm)", async () => {
  const env = setupMockDocsEnv(false);
  require("../src/shared/format_presets.js");
  require("../src/shared/format_protocol.js");
  require("../src/content/format/docs_dom_helpers.js");
  require("../src/content/format/page_setup_formatter.js");
  require("../src/content/format/typography_formatter.js");
  require("../src/content/docs_formatter.js");

  const res = await globalThis.DocsFormatter.applyActions([
    { type: "applyPreset", preset: "skripsi" }
  ]);

  assert.equal(res.success, true);
  assert.ok(res.appliedCount >= 5);
  assert.equal(env.fontInput.value, "12");
  assert.ok(env.tnrMenuItem._events.includes("nativeClick"));
  assert.ok(env.spacing15Item._events.includes("nativeClick"));
  assert.equal(env.topInput.value, "4");
  assert.equal(env.leftInput.value, "4");
  assert.equal(env.bottomInput.value, "3");
  assert.equal(env.rightInput.value, "3");
  assert.equal(env.isDialogOpen(), false);
  assert.equal(env.isLearnCalled(), true);
});

test("PageSetupFormatter converts cm to inches when Google Docs Page Setup uses inches", async () => {
  const env = setupMockDocsEnv(true);
  const res = await globalThis.DocsFormatter.applyActions([
    { type: "setMargins", topCm: 4, leftCm: 4, bottomCm: 3, rightCm: 3 }
  ]);

  assert.equal(res.success, true);
  assert.equal(env.topInput.value, "1.57");
  assert.equal(env.bottomInput.value, "1.18");
});

test("TypographyFormatter.setFontFamily supports #docs-font-family toggle and role='menuitemradio' items", async () => {
  const env = setupMockDocsEnv(false);
  const radioTnr = createMockElement("div", { className: "goog-menuitem", role: "menuitemradio" }, "Times New Roman");
  const docsFontBtn = createMockElement("div", { id: "docs-font-family", role: "button", "aria-label": "Font: Arial" }, "Arial");
  let fontMenuOpen = false;
  docsFontBtn.addEventListener("click", () => { fontMenuOpen = !fontMenuOpen; });
  radioTnr.addEventListener("click", () => { fontMenuOpen = false; });

  globalThis.document.getElementById = (id) => (id === "docs-font-family" ? docsFontBtn : null);
  globalThis.document.querySelector = (sel) => (sel.includes("docs-font-family") ? docsFontBtn : (sel.includes("contenteditable") ? env.editorTarget : null));
  globalThis.document.querySelectorAll = (sel) => {
    if (fontMenuOpen && sel.includes("menuitemradio")) return [radioTnr];
    return [];
  };

  delete globalThis.GTyipeDomHelpers;
  delete globalThis.GTyipeTypographyFormatter;
  delete globalThis.DocsFormatter;
  delete require.cache[require.resolve("../src/content/format/docs_dom_helpers.js")];
  delete require.cache[require.resolve("../src/content/format/typography_formatter.js")];
  delete require.cache[require.resolve("../src/content/docs_formatter.js")];
  require("../src/content/format/docs_dom_helpers.js");
  require("../src/content/format/typography_formatter.js");
  require("../src/content/docs_formatter.js");

  const res = await globalThis.DocsFormatter.applyActions([
    { type: "setFontFamily", fontFamily: "Times New Roman", scope: "document" }
  ]);
  assert.equal(res.success, true, "setFontFamily must find #docs-font-family and click role='menuitemradio' Times New Roman");
  assert.equal(fontMenuOpen, false);
});
