"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

function createMockNode(tag, attrs = {}, text = "") {
  const listeners = {};
  const children = [];
  return {
    tagName: tag.toUpperCase(),
    id: attrs.id || "",
    className: attrs.className || "",
    value: attrs.value || "",
    type: attrs.type || "",
    checked: Boolean(attrs.checked),
    textContent: text,
    innerText: text,
    children,
    style: { display: attrs.display || "block", visibility: "visible" },
    classList: {
      _set: new Set((attrs.className || "").split(/\s+/).filter(Boolean)),
      contains(c) { return this._set.has(c); }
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
}

function setupPageNumberDocsEnv() {
  const editorTarget = createMockNode("div", { contenteditable: "true" });
  const insertMenuBtn = createMockNode("div", { id: "docs-insert-menu" }, "Insert");
  const pageNumbersMenu = createMockNode("div", { className: "goog-menuitem", role: "menuitem" }, "Page numbers");
  const moreOptionsItem = createMockNode("div", { className: "goog-menuitem", role: "menuitem" }, "More options");
  const breakMenu = createMockNode("div", { className: "goog-menuitem", role: "menuitem" }, "Break");
  const sectionBreakItem = createMockNode("div", { className: "goog-menuitem", role: "menuitem" }, "Section break (next page)");

  const headerRadio = createMockNode("div", { role: "radio", "aria-checked": "false" }, "Header");
  const footerRadio = createMockNode("div", { role: "radio", "aria-checked": "false" }, "Footer");
  const firstPageCheckbox = createMockNode("div", { role: "checkbox", "aria-checked": "true" }, "Show on first page");
  const startAtInput = createMockNode("input", { type: "text", "aria-label": "Start at", value: "1" });
  const applyBtn = createMockNode("button", { name: "ok", className: "goog-buttonset-default" }, "Apply");

  const dialog = createMockNode("div", { className: "docs-pagenumbers-dialog", role: "dialog" }, "Page numbers");
  dialog.querySelectorAll = (sel) => {
    if (sel.includes("radio")) return [headerRadio, footerRadio];
    if (sel.includes("checkbox")) return [firstPageCheckbox];
    if (sel.includes("input")) return [startAtInput];
    if (sel.includes("button")) return [applyBtn];
    return [];
  };
  dialog.querySelector = (sel) => (sel.includes("ok") || sel.includes("default") ? applyBtn : null);

  let activeMenu = null;
  let dialogOpen = false;
  let lastAlign = null;
  const headerArea = createMockNode("div", { className: "kix-page-header" }, "1");
  const footerArea = createMockNode("div", { className: "kix-page-footer" }, "1");

  insertMenuBtn.addEventListener("click", () => { activeMenu = "insert"; });
  pageNumbersMenu.addEventListener("click", () => { activeMenu = "pagenum_sub"; });
  pageNumbersMenu.addEventListener("mouseover", () => { activeMenu = "pagenum_sub"; });
  breakMenu.addEventListener("click", () => { activeMenu = "break_sub"; });
  breakMenu.addEventListener("mouseover", () => { activeMenu = "break_sub"; });
  moreOptionsItem.addEventListener("click", () => { dialogOpen = true; activeMenu = null; });
  headerRadio.addEventListener("click", () => {
    headerRadio.setAttribute("aria-checked", "true");
    footerRadio.setAttribute("aria-checked", "false");
  });
  footerRadio.addEventListener("click", () => {
    footerRadio.setAttribute("aria-checked", "true");
    headerRadio.setAttribute("aria-checked", "false");
  });
  firstPageCheckbox.addEventListener("click", () => {
    const next = firstPageCheckbox.getAttribute("aria-checked") !== "true";
    firstPageCheckbox.setAttribute("aria-checked", String(next));
  });
  applyBtn.addEventListener("click", () => { dialogOpen = false; });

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
    querySelector: (sel) => {
      if (sel.includes("dialog")) return dialogOpen ? dialog : null;
      if (sel.includes("docs-insert-menu")) return insertMenuBtn;
      if (sel.includes("kix-page-header")) return headerArea;
      if (sel.includes("kix-page-footer")) return footerArea;
      if (sel.includes("contenteditable")) return editorTarget;
      return null;
    },
    querySelectorAll: (sel) => {
      if (sel.includes("menuitem")) {
        if (activeMenu === "insert") return [pageNumbersMenu, breakMenu];
        if (activeMenu === "pagenum_sub") return [moreOptionsItem];
        if (activeMenu === "break_sub") return [sectionBreakItem];
        return [];
      }
      if (sel.includes("kix-page-header")) return [headerArea];
      if (sel.includes("kix-page-footer")) return [footerArea];
      return [];
    }
  };

  globalThis.AutoTyper = {
    currentAlign: null,
    getEditorTarget: () => editorTarget,
    getEditorIframe: () => null,
    focusEditor: () => {},
    clickElement: (el) => { el.click(); return true; },
    applyAlignment: (a) => { lastAlign = a; return true; }
  };
  globalThis.PageLearner = { learnPage: () => ({}) };

  return {
    editorTarget,
    headerRadio,
    footerRadio,
    firstPageCheckbox,
    startAtInput,
    sectionBreakItem,
    getLastAlign: () => lastAlign,
    isDialogOpen: () => dialogOpen
  };
}

test("PageNumberFormatter inserts native Google Docs page numbers with position, first-page toggle, startAt, and alignment", async () => {
  const env = setupPageNumberDocsEnv();
  require("../src/shared/format_presets.js");
  require("../src/shared/format_protocol.js");
  require("../src/content/format/docs_dom_helpers.js");
  require("../src/content/format/page_setup_formatter.js");
  require("../src/content/format/typography_formatter.js");
  require("../src/content/format/page_number_formatter.js");
  require("../src/content/docs_formatter.js");

  const res = await globalThis.DocsFormatter.applyActions([
    {
      type: "insertPageNumbers",
      position: "footer",
      alignment: "center",
      showOnFirstPage: false,
      startAt: 2
    }
  ]);

  assert.equal(res.success, true);
  assert.equal(env.footerRadio.getAttribute("aria-checked"), "true");
  assert.equal(env.firstPageCheckbox.getAttribute("aria-checked"), "false");
  assert.equal(env.startAtInput.value, "2");
  assert.equal(env.getLastAlign(), "center");
  assert.equal(env.isDialogOpen(), false);
  assert.ok(env.editorTarget._events.includes("keydown:Escape"));
});

test("PageNumberFormatter inserts section break via Insert -> Break menu", async () => {
  const env = setupPageNumberDocsEnv();
  const res = await globalThis.DocsFormatter.applyActions([
    { type: "insertBreak", breakType: "section_next_page" }
  ]);

  assert.equal(res.success, true);
  assert.ok(env.sectionBreakItem._events.includes("nativeClick"));
});

test("PageNumberFormatter traverses nested Elemen halaman -> Nomor halaman and matches preset tile via aria-label even when textContent is '1 2'", async () => {
  const editorTarget = createMockNode("div", { contenteditable: "true" });
  const insertMenuBtn = createMockNode("div", { id: "docs-insert-menu", role: "menuitem" }, "Sisipkan");
  const pageElementsItem = createMockNode("div", { className: "goog-menuitem", role: "menuitem", "aria-haspopup": "true" }, "Elemen halaman");
  const pageNumbersItem = createMockNode("div", { className: "goog-menuitem", role: "menuitem", "aria-haspopup": "true" }, "Nomor halaman");
  const presetTopTile = createMockNode("div", { className: "goog-menuitem", role: "menuitem", "aria-label": "Nomor halaman di header kanan atas" }, "1 2");
  const presetBottomTile = createMockNode("div", { className: "goog-menuitem", role: "menuitem", "aria-label": "Nomor halaman di footer kanan bawah" }, "1 2");
  const footerArea = createMockNode("div", { className: "kix-page-footer" }, "");

  let activeMenu = null;
  let footerDoubleClicked = false;
  insertMenuBtn.addEventListener("click", () => { activeMenu = "insert"; });
  pageElementsItem.addEventListener("mouseenter", () => { if (activeMenu === "insert") activeMenu = "page_elements"; });
  pageNumbersItem.addEventListener("mouseenter", () => { if (activeMenu === "page_elements") activeMenu = "pagenum_tiles"; });
  presetBottomTile.addEventListener("click", () => { activeMenu = null; });
  footerArea.addEventListener("dblclick", () => { footerDoubleClicked = true; });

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
    querySelector: (sel) => {
      if (sel.includes("docs-insert-menu")) return insertMenuBtn;
      if (sel.includes("kix-page-footer")) return footerArea;
      if (sel.includes("contenteditable")) return editorTarget;
      return null;
    },
    querySelectorAll: (sel) => {
      if (sel.includes("menuitem")) {
        if (activeMenu === "insert") return [pageElementsItem];
        if (activeMenu === "page_elements") return [pageNumbersItem];
        if (activeMenu === "pagenum_tiles") return [presetTopTile, presetBottomTile];
        return [];
      }
      return [];
    }
  };
  globalThis.AutoTyper = {
    currentAlign: null,
    getEditorTarget: () => editorTarget,
    getEditorIframe: () => null,
    focusEditor: () => {},
    applyAlignment: () => true
  };

  delete globalThis.GTyipeDomHelpers;
  delete globalThis.GTyipePageNumberFormatter;
  delete globalThis.DocsFormatter;
  delete require.cache[require.resolve("../src/content/format/docs_dom_helpers.js")];
  delete require.cache[require.resolve("../src/content/format/page_number_formatter.js")];
  delete require.cache[require.resolve("../src/content/docs_formatter.js")];
  require("../src/content/format/docs_dom_helpers.js");
  require("../src/content/format/typography_formatter.js");
  require("../src/content/format/page_number_formatter.js");
  require("../src/content/docs_formatter.js");

  const res = await globalThis.DocsFormatter.applyActions([
    { type: "insertPageNumbers", position: "footer", alignment: "center", showOnFirstPage: true, startAt: 1 }
  ]);

  assert.equal(res.success, true, `Expected nested Elemen halaman -> Nomor halaman to succeed, got: ${JSON.stringify(res)}`);
  assert.ok(presetBottomTile._events.includes("nativeClick"), "Must match footer preset tile via aria-label even when textContent is '1 2'");
  assert.equal(footerDoubleClicked, true, "Must focus .kix-page-footer before aligning page number");
});

test("PageNumberFormatter skips hidden dialogs, selects GM3 Wiz Footer + Dimulai dari, and clicks Terapkan without overwriting body alignment", async () => {
  const editorTarget = createMockNode("div", { contenteditable: "true" });
  const insertMenuBtn = createMockNode("div", { id: "docs-insert-menu", role: "menuitem" }, "Sisipkan");
  const pageNumbersItem = createMockNode("div", { className: "goog-menuitem", role: "menuitem" }, "Nomor halaman");
  const moreOptionsItem = createMockNode("div", { className: "goog-menuitem", role: "menuitem" }, "Opsi lainnya");

  const hiddenDialog = createMockNode("div", { role: "dialog" }, "Share settings");
  hiddenDialog.style = { display: "none", visibility: "hidden" };
  hiddenDialog.getBoundingClientRect = () => ({ left: 0, top: 0, width: 0, height: 0 });
  hiddenDialog.querySelectorAll = () => [];

  const wizDialog = createMockNode("div", { role: "dialog", "aria-modal": "true" }, "Nomor halaman Posisi Header Footer Tampilkan di halaman pertama Penomoran Dimulai dari Lanjutkan dari bagian sebelumnya Batal Terapkan");
  const headerRadio = createMockNode("input", { type: "radio", id: "pn-pos-h", "aria-checked": "true" }, "");
  headerRadio.checked = true;
  const headerLabel = createMockNode("label", { for: "pn-pos-h" }, "Header");
  const footerRadio = createMockNode("input", { type: "radio", id: "pn-pos-f", "aria-checked": "false" }, "");
  footerRadio.checked = false;
  const footerLabel = createMockNode("label", { for: "pn-pos-f" }, "Footer");
  const firstPageCb = createMockNode("input", { type: "checkbox", id: "pn-first", "aria-checked": "true" }, "");
  firstPageCb.checked = true;
  const firstPageLabel = createMockNode("label", { for: "pn-first" }, "Tampilkan di halaman pertama");
  const startRadio = createMockNode("input", { type: "radio", id: "pn-start", "aria-checked": "true" }, "");
  startRadio.checked = true;
  const startLabel = createMockNode("label", { for: "pn-start" }, "Dimulai dari");
  const startInput = createMockNode("input", { type: "number", value: "1" }, "");
  const cancelBtn = createMockNode("button", { type: "button" }, "Batal");
  const applyBtn = createMockNode("button", { type: "button" }, " \u200B Terapkan \n ");

  wizDialog.querySelectorAll = (sel) => {
    const out = [];
    if (sel.includes("radio")) out.push(headerRadio, footerRadio, startRadio);
    if (sel.includes("label")) out.push(headerLabel, footerLabel, firstPageLabel, startLabel);
    if (sel.includes("checkbox")) out.push(firstPageCb);
    if (sel.includes("input")) out.push(startInput);
    if (sel.includes("button")) out.push(cancelBtn, applyBtn);
    return out;
  };
  wizDialog.querySelector = () => null;

  let activeMenu = null;
  let dialogOpen = false;
  let alignCalls = 0;

  insertMenuBtn.addEventListener("click", () => { activeMenu = "insert"; });
  pageNumbersItem.addEventListener("mouseenter", () => { if (activeMenu === "insert") activeMenu = "pagenum"; });
  moreOptionsItem.addEventListener("click", () => { dialogOpen = true; activeMenu = null; });
  footerRadio.addEventListener("click", () => {
    footerRadio.checked = true;
    footerRadio.setAttribute("aria-checked", "true");
    headerRadio.checked = false;
    headerRadio.setAttribute("aria-checked", "false");
  });
  footerLabel.addEventListener("click", () => { footerRadio.click(); });
  applyBtn.addEventListener("click", () => { dialogOpen = false; });

  globalThis.window = globalThis;
  globalThis.Event = class { constructor(type, opts = {}) { this.type = type; Object.assign(this, opts); } };
  globalThis.KeyboardEvent = class extends globalThis.Event {};
  globalThis.MouseEvent = class extends globalThis.Event {};
  globalThis.PointerEvent = class extends globalThis.Event {};
  globalThis.getComputedStyle = (el) => el?.style || { display: "block", visibility: "visible" };
  globalThis.document = {
    activeElement: editorTarget,
    body: editorTarget,
    execCommand: () => true,
    getElementById: (id) => {
      if (id === "docs-insert-menu") return insertMenuBtn;
      if (id === "pn-pos-f") return footerRadio;
      if (id === "pn-pos-h") return headerRadio;
      if (id === "pn-first") return firstPageCb;
      if (id === "pn-start") return startRadio;
      return null;
    },
    querySelector: (sel) => {
      if (sel.includes("docs-insert-menu")) return insertMenuBtn;
      if (sel.includes("dialog")) return hiddenDialog;
      if (sel.includes("contenteditable")) return editorTarget;
      return null;
    },
    querySelectorAll: (sel) => {
      if (sel.includes("dialog")) return dialogOpen ? [hiddenDialog, wizDialog] : [hiddenDialog];
      if (sel.includes("menuitem")) {
        if (activeMenu === "insert") return [pageNumbersItem];
        if (activeMenu === "pagenum") return [moreOptionsItem];
        return [];
      }
      return [];
    }
  };
  globalThis.AutoTyper = {
    currentAlign: null,
    getEditorTarget: () => editorTarget,
    getEditorIframe: () => null,
    focusEditor: () => {},
    applyAlignment: () => { alignCalls += 1; return true; }
  };

  delete globalThis.GTyipeDomHelpers;
  delete globalThis.GTyipePageNumberFormatter;
  delete globalThis.DocsFormatter;
  delete require.cache[require.resolve("../src/content/format/docs_dom_helpers.js")];
  delete require.cache[require.resolve("../src/content/format/page_number_formatter.js")];
  delete require.cache[require.resolve("../src/content/docs_formatter.js")];
  require("../src/content/format/docs_dom_helpers.js");
  require("../src/content/format/typography_formatter.js");
  require("../src/content/format/page_number_formatter.js");
  require("../src/content/docs_formatter.js");

  const res = await globalThis.DocsFormatter.applyActions([
    { type: "insertPageNumbers", position: "footer", alignment: "center", showOnFirstPage: true, startAt: 1 }
  ]);

  assert.equal(res.success, true, `Expected Wiz dialog Terapkan to succeed, got: ${JSON.stringify(res)}`);
  assert.equal(footerRadio.checked, true, "Footer radio must be selected");
  assert.equal(dialogOpen, false, "Terapkan button must be clicked to close dialog");
  assert.equal(alignCalls, 0, "Must not overwrite whole essay body alignment when Canvas mode has no open header/footer DOM area");
});

test("PageNumberFormatter maps showOnFirstPage=false & startAt=1 to Docs Start at '0' so page 2 prints number 1, and checks runtime.lastError safely", async () => {
  const env = setupPageNumberDocsEnv();
  let lastErrorAccessed = false;
  globalThis.chrome = {
    runtime: {
      id: "ext-id",
      get lastError() {
        lastErrorAccessed = true;
        return { message: "Simulated transient disconnect" };
      },
      sendMessage(_msg, cb) {
        cb(undefined);
      }
    }
  };

  delete globalThis.GTyipeDomHelpers;
  delete globalThis.GTyipePageNumberFormatter;
  delete globalThis.DocsFormatter;
  delete require.cache[require.resolve("../src/content/format/docs_dom_helpers.js")];
  delete require.cache[require.resolve("../src/content/format/page_number_formatter.js")];
  delete require.cache[require.resolve("../src/content/docs_formatter.js")];
  require("../src/content/format/docs_dom_helpers.js");
  require("../src/content/format/typography_formatter.js");
  require("../src/content/format/page_number_formatter.js");
  require("../src/content/docs_formatter.js");

  const res = await globalThis.DocsFormatter.applyActions([
    { type: "insertPageNumbers", position: "footer", alignment: "center", showOnFirstPage: false, startAt: 1 }
  ]);
  assert.equal(res.success, true);
  assert.equal(env.firstPageCheckbox.getAttribute("aria-checked"), "false");
  assert.equal(env.startAtInput.value, "0", "Skipping page 1 and starting page 2 at 1 must write 0 into Docs 'Start at' box");

  // Also test runtime.lastError read check on tryMainWorldMenuSearch fallback path
  env.startAtInput.value = "1";
  globalThis.document.getElementById = () => null;
  globalThis.document.querySelector = () => null;
  globalThis.document.querySelectorAll = () => [];
  await globalThis.DocsFormatter.applyActions([
    { type: "insertPageNumbers", position: "footer", alignment: "center", showOnFirstPage: false, startAt: 1 }
  ]);
  assert.equal(lastErrorAccessed, true, "Must inspect chrome.runtime.lastError inside sendMessage callback");
  delete globalThis.chrome;
});

test("PageNumberFormatter puts Roman numeral 'i' on Page 1 first-page footer and Arabic 1+ starting on Page 2", async () => {
  const env = setupPageNumberDocsEnv();
  const typedCalls = [];
  let scrolledTop = 500;
  const fakeEditor = { scrollTop: scrolledTop };
  const origQuerySelector = globalThis.document.querySelector;
  globalThis.document.querySelector = (sel) => {
    if (sel.includes("kix-appview-editor")) return fakeEditor;
    return origQuerySelector(sel);
  };
  globalThis.AutoTyper = {
    ...globalThis.AutoTyper,
    async typeText(txt, _t, _i, opts) {
      typedCalls.push({ txt, opts });
      return true;
    }
  };

  delete globalThis.GTyipeDomHelpers;
  delete globalThis.GTyipePageNumberFormatter;
  delete globalThis.DocsFormatter;
  delete require.cache[require.resolve("../src/content/format/docs_dom_helpers.js")];
  delete require.cache[require.resolve("../src/content/format/page_number_formatter.js")];
  delete require.cache[require.resolve("../src/content/docs_formatter.js")];
  require("../src/content/format/docs_dom_helpers.js");
  require("../src/content/format/typography_formatter.js");
  require("../src/content/format/page_number_formatter.js");
  require("../src/content/docs_formatter.js");

  const res = await globalThis.DocsFormatter.applyActions([
    {
      type: "insertPageNumbers",
      position: "footer",
      alignment: "center",
      showOnFirstPage: false,
      startAt: 1,
      firstPageRoman: true,
      romanValue: "i"
    }
  ]);

  assert.equal(res.success, true);
  assert.equal(env.firstPageCheckbox.getAttribute("aria-checked"), "false");
  assert.equal(env.startAtInput.value, "0");
  assert.ok(typedCalls.some((c) => c.txt === "i" && c.opts?.allowHeaderFooter === true), "Must type Roman numeral 'i' into Page 1 footer slot");
  assert.equal(env.getLastAlign(), "center");
});
