"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

function createUiNode(tag, attrs = {}, text = "") {
  const listeners = {};
  const node = {
    tagName: tag.toUpperCase(),
    id: attrs.id || "",
    className: attrs.className || "",
    value: attrs.value || "",
    type: attrs.type || "",
    textContent: text,
    innerText: text,
    isConnected: attrs.isConnected !== false,
    _attrs: { ...attrs },
    _events: [],
    _rect: attrs.rect || { left: 20, top: 20, width: 80, height: 24 },
    style: {
      display: attrs.display || "block",
      visibility: attrs.visibility || "visible",
      pointerEvents: "auto"
    },
    children: [],
    classList: {
      _set: new Set((attrs.className || "").split(/\s+/).filter(Boolean)),
      contains(c) { return this._set.has(c); }
    },
    getAttribute(k) { return this._attrs[k] ?? null; },
    setAttribute(k, v) { this._attrs[k] = String(v); },
    addEventListener(t, fn) { (listeners[t] = listeners[t] || []).push(fn); },
    dispatchEvent(evt) {
      this._events.push(evt.type + (evt.key ? `:${evt.key}` : ""));
      (listeners[evt.type] || []).forEach((fn) => fn(evt));
      return true;
    },
    focus() { this._events.push("focus"); },
    select() { this._events.push("select"); },
    scrollIntoView() { this._events.push("scrollIntoView"); },
    click() {
      this._events.push("nativeClick");
      (listeners.click || []).forEach((fn) => fn({ type: "click", target: this }));
    },
    getBoundingClientRect() { return { ...this._rect }; },
    matches(sel) {
      if (sel.includes(".goog-menuitem") && this.classList.contains("goog-menuitem")) return true;
      if (sel.includes("[role='menuitem']") && this.getAttribute("role") === "menuitem") return true;
      if (sel.includes("[role='button']") && this.getAttribute("role") === "button") return true;
      return false;
    },
    closest(sel) {
      if (sel.includes(".goog-menu") || sel.includes("[role='menu']")) {
        return this._menuContainer || null;
      }
      if (sel.includes("button") || sel.includes("[role='button']")) {
        return this.tagName === "BUTTON" || this.getAttribute("role") === "button" ? this : null;
      }
      return null;
    },
    contains(other) { return other === this || this.children.includes(other); }
  };
  return node;
}

function createIndonesianDocsDomHarness({ enableChildSubmenu = true, enableOmnibox = true } = {}) {
  const parentMenuContainer = createUiNode("div", { className: "goog-menu", role: "menu" });
  const childMenuContainer = createUiNode("div", { className: "goog-menu", role: "menu" });

  const insertBtn = createUiNode("div", { id: "docs-insert-menu", role: "menuitem", "aria-label": "Sisipkan" }, "Sisipkan");
  const parentBatasHalaman = createUiNode(
    "div",
    { className: "goog-menuitem", role: "menuitem", "aria-haspopup": "true" },
    "Batas halaman"
  );
  parentBatasHalaman._menuContainer = parentMenuContainer;

  const childBatasHalaman = createUiNode(
    "div",
    { className: "goog-menuitem", role: "menuitem" },
    "Batas halaman"
  );
  childBatasHalaman._menuContainer = childMenuContainer;

  const omniboxBtn = createUiNode("div", { id: "docs-omnibox-toolbar", role: "button", "aria-label": "Telusuri menu" }, "Menu");
  const omniboxInput = createUiNode("input", { id: "docs-omnibox-input", type: "text", "aria-label": "Telusuri menu" });
  const omniboxRow = createUiNode("div", { className: "ac-row", role: "option" }, "Batas halaman");

  const editor = createUiNode("div", { className: "kix-appview-editor", contenteditable: "true" });

  let insertOpen = false;
  let childSubOpen = false;
  let omniboxOpen = false;
  let pageBreaksInserted = 0;

  insertBtn.addEventListener("mousedown", () => { insertOpen = true; });
  parentBatasHalaman.addEventListener("mouseenter", () => {
    if (enableChildSubmenu && insertOpen) childSubOpen = true;
  });
  parentBatasHalaman.addEventListener("keydown", (e) => {
    if (enableChildSubmenu && insertOpen && e.key === "ArrowRight") childSubOpen = true;
  });
  childBatasHalaman.addEventListener("click", () => {
    if (childSubOpen) {
      pageBreaksInserted += 1;
      insertOpen = false;
      childSubOpen = false;
    }
  });

  omniboxBtn.addEventListener("click", () => { omniboxOpen = true; });
  omniboxInput.addEventListener("keydown", (e) => {
    if (omniboxOpen && e.key === "Enter" && /batas halaman|page break/i.test(omniboxInput.value)) {
      pageBreaksInserted += 1;
      omniboxOpen = false;
    }
  });
  omniboxRow.addEventListener("click", () => {
    if (omniboxOpen) {
      pageBreaksInserted += 1;
      omniboxOpen = false;
    }
  });

  document.__setTestDom({
    insertBtn,
    parentBatasHalaman,
    childBatasHalaman,
    omniboxBtn: enableOmnibox ? omniboxBtn : null,
    omniboxInput: enableOmnibox ? omniboxInput : null,
    omniboxRow: enableOmnibox ? omniboxRow : null,
    editor,
    isInsertOpen: () => insertOpen,
    isChildSubOpen: () => childSubOpen,
    isOmniboxOpen: () => omniboxOpen,
    openOmnibox: () => { omniboxOpen = true; },
    closeMenus: () => { insertOpen = false; childSubOpen = false; omniboxOpen = false; },
    getPageBreaks: () => pageBreaksInserted
  });

  return {
    getPageBreaks: () => pageBreaksInserted,
    isInsertOpen: () => insertOpen,
    isChildSubOpen: () => childSubOpen,
    parentBatasHalaman,
    childBatasHalaman,
    omniboxInput,
    omniboxBtn,
    editor
  };
}

function installGlobalEnv() {
  let state = null;
  globalThis.window = globalThis;
  globalThis.getComputedStyle = (el) => el.style || { display: "block", visibility: "visible" };
  globalThis.PointerEvent = function (type, opts) { return { type, ...opts }; };
  globalThis.MouseEvent = function (type, opts) { return { type, ...opts }; };
  globalThis.KeyboardEvent = function (type, opts) { return { type, ...opts }; };
  globalThis.Event = function (type, opts) { return { type, ...opts }; };
  globalThis.document = {
    activeElement: null,
    body: createUiNode("body"),
    __setTestDom(s) { state = s; },
    elementFromPoint() { return state?.editor || null; },
    getElementById(id) {
      if (!state) return null;
      if (id === "docs-insert-menu") return state.insertBtn;
      if (id === "docs-omnibox-toolbar") return state.omniboxBtn;
      if (id === "docs-omnibox-input" && state.isOmniboxOpen()) return state.omniboxInput;
      return null;
    },
    dispatchEvent(evt) {
      if (evt.key === "Escape" && state) state.closeMenus();
      if (evt.altKey && (evt.key === "/" || evt.code === "Slash") && state?.omniboxInput) {
        state.openOmnibox();
      }
      return true;
    },
    querySelector(sel) {
      return this.querySelectorAll(sel)[0] || null;
    },
    querySelectorAll(sel) {
      if (!state) return [];
      const out = [];
      const pushUnique = (el) => { if (el && !out.includes(el)) out.push(el); };
      if (sel.includes("#docs-insert-menu") || sel.includes("#docs-menubar") || (sel.includes("[role='menuitem']") && !sel.includes(".goog-menuitem"))) {
        pushUnique(state.insertBtn);
      }
      if (sel.includes("#docs-omnibox-toolbar") || sel.includes("[role='button']")) {
        if (state.omniboxBtn) pushUnique(state.omniboxBtn);
      }
      if (sel.includes("#docs-omnibox-input") || sel.includes("input")) {
        if (state.omniboxInput && state.isOmniboxOpen()) pushUnique(state.omniboxInput);
      }
      if (sel.includes(".ac-row") || sel.includes("[role='option']")) {
        if (state.omniboxRow && state.isOmniboxOpen() && state.omniboxInput.value) pushUnique(state.omniboxRow);
      }
      if (sel.includes(".goog-menuitem") || (sel.includes("[role='menuitem']") && !sel.includes("#docs-menubar"))) {
        if (state.isInsertOpen() && !sel.includes(":not([aria-haspopup='true'])")) {
          pushUnique(state.parentBatasHalaman);
        }
        if (state.isChildSubOpen()) pushUnique(state.childBatasHalaman);
      }
      return out;
    }
  };
  globalThis.chrome = undefined;
}

installGlobalEnv();

test("DocsUiScanner extracts compact UI controls and resolves text selectors", async () => {
  const scanner = require("../src/content/ui/docs_ui_scanner.js");
  createIndonesianDocsDomHarness();

  const snapshot = scanner.scanDocsUiState();
  assert.ok(Array.isArray(snapshot.elements));
  assert.ok(snapshot.elements.some((e) => /Sisipkan/i.test(e.label)));

  const found = await scanner.findUiElement("text=Sisipkan", 100);
  assert.ok(found);
  assert.equal(found.id, "docs-insert-menu");
});

test("DocsUiDriver clickMenuPath navigates Indonesian duplicate labels (Sisipkan -> Batas halaman -> leaf)", async () => {
  require("../src/content/ui/docs_ui_scanner.js");
  const driver = require("../src/content/ui/docs_ui_driver.js");
  const env = createIndonesianDocsDomHarness({ enableChildSubmenu: true, enableOmnibox: false });

  const res = await driver.insertPageBreak();
  assert.equal(res.success, true);
  assert.equal(res.method, "menu_path");
  assert.equal(env.getPageBreaks(), 1);
});

test("DocsUiDriver falls back to Google Docs Menu Search when Closure submenu hover fails", async () => {
  require("../src/content/ui/docs_ui_scanner.js");
  const driver = require("../src/content/ui/docs_ui_driver.js");
  const env = createIndonesianDocsDomHarness({ enableChildSubmenu: false, enableOmnibox: true });

  const res = await driver.insertPageBreak();
  assert.equal(res.success, true);
  assert.equal(res.method, "menu_search");
  assert.equal(env.getPageBreaks(), 1);
  assert.equal(env.isInsertOpen(), false);
});

test("DocsUiDriver runAutonomousUiGoal drives Extester-style step-by-step UI actions until done", async () => {
  require("../src/content/ui/docs_ui_scanner.js");
  const driver = require("../src/content/ui/docs_ui_driver.js");
  const env = createIndonesianDocsDomHarness({ enableChildSubmenu: true, enableOmnibox: true });

  const steps = [
    { done: false, rationale: "Buka menu Sisipkan", action: { type: "click_element", selector: "#docs-insert-menu" } },
    { done: false, rationale: "Buka submenu Batas halaman", action: { type: "hover_element", selector: "text=Batas halaman" } },
    { done: false, rationale: "Klik leaf Batas halaman", action: { type: "click_element", selector: ".goog-menuitem[role='menuitem']:not([aria-haspopup='true'])" } },
    { done: true, rationale: "Halaman baru berhasil dibuat." }
  ];
  let idx = 0;

  const result = await driver.runAutonomousUiGoal("Buat halaman baru", {
    maxSteps: 6,
    stepPlanner: async () => steps[idx++] || { done: true }
  });

  assert.equal(result.success, true);
  assert.equal(result.stepsExecuted, 3);
  assert.equal(env.getPageBreaks(), 1);
});

test("FormatProtocol and DocsFormatter support menuSearch, clickMenuPath, clickUi, and runAutonomousUi", async () => {
  require("../src/shared/format_presets.js");
  require("../src/shared/format_protocol_ext.js");
  const protocol = require("../src/shared/format_protocol.js");
  require("../src/content/ui/docs_ui_scanner.js");
  require("../src/content/ui/docs_ui_driver.js");
  require("../src/content/format/docs_dom_helpers.js");
  require("../src/content/format/page_setup_formatter.js");
  require("../src/content/format/typography_formatter.js");
  require("../src/content/format/page_number_formatter.js");
  require("../src/content/docs_formatter.js");

  const env = createIndonesianDocsDomHarness({ enableChildSubmenu: false, enableOmnibox: true });
  const parsed = protocol.parseFormatActionsBlock([
    "<<<FORMAT_AKSI>>>",
    '{"summary":"Buat halaman via Menu Search","actions":[{"type":"menuSearch","query":"Batas halaman"},{"type":"clickMenuPath","path":["Sisipkan","Batas halaman"]},{"type":"clickUi","selector":"#docs-omnibox-toolbar"}]}',
    "<<<AKHIR_FORMAT_AKSI>>>"
  ].join("\n"));

  assert.equal(parsed.hasFormatActions, true);
  assert.equal(parsed.actions.length, 3);
  assert.equal(parsed.actions[0].type, "menuSearch");
  assert.equal(parsed.actions[1].type, "clickMenuPath");
  assert.equal(parsed.actions[2].type, "clickUi");

  const res = await globalThis.DocsFormatter.applyActions([{ type: "menuSearch", query: "Batas halaman" }]);
  assert.equal(res.success, true);
  assert.equal(env.getPageBreaks(), 1);
});
