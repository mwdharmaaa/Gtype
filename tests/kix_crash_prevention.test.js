"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

test("ToolbarFormatter recognizes Indonesian 'Tajuk 1..3' labels without opening dropdown menu", async () => {
  let currentStyle = "Teks normal";
  let dropdownOpened = 0;

  const target = {
    isConnected: true,
    focus() {},
    dispatchEvent(e) {
      if (e.type === "keydown" && e.ctrlKey && e.altKey) {
        if (e.key === "0") currentStyle = "Teks normal";
        if (e.key === "1") currentStyle = "Tajuk 1";
        if (e.key === "2") currentStyle = "Tajuk 2";
        if (e.key === "3") currentStyle = "Tajuk 3";
      }
      return true;
    }
  };
  const ifrDoc = { body: target, getSelection: () => ({ rangeCount: 1 }), querySelector: () => target };
  const iframe = { contentDocument: ifrDoc, contentWindow: { focus() {} } };

  const headingSelectBtn = {
    id: "headingStyleSelect",
    style: { display: "block", visibility: "visible" },
    get textContent() { return currentStyle; },
    getAttribute: (a) => (a === "aria-label" ? `Gaya: ${currentStyle}` : null),
    getBoundingClientRect: () => ({ left: 10, top: 10, width: 90, height: 22 }),
    dispatchEvent(e) { if (e.type === "click") dropdownOpened += 1; return true; },
    click() { dropdownOpened += 1; }
  };

  globalThis.window = globalThis;
  globalThis.Event = class { constructor(t, o = {}) { this.type = t; Object.assign(this, o); } };
  globalThis.KeyboardEvent = class extends globalThis.Event {};
  globalThis.MouseEvent = class extends globalThis.Event {};
  globalThis.PointerEvent = class extends globalThis.Event {};
  globalThis.getComputedStyle = (el) => el?.style || { display: "block", visibility: "visible" };
  globalThis.document = {
    activeElement: target,
    body: target,
    getElementById: (id) => (id === "headingStyleSelect" ? headingSelectBtn : null),
    querySelector: (sel) => (sel.includes("texteventtarget") ? iframe : (sel.includes("headingStyleSelect") ? headingSelectBtn : null)),
    querySelectorAll: () => [],
    dispatchEvent: () => true
  };

  delete globalThis.GTyipeToolbarFormatter;
  delete require.cache[require.resolve("../src/content/typer/editor_bridge.js")];
  delete require.cache[require.resolve("../src/content/typer/toolbar_formatter.js")];
  require("../src/content/typer/editor_bridge.js");
  const tb = require("../src/content/typer/toolbar_formatter.js");

  await tb.applyParagraphStyle(1, target, iframe, {});
  assert.equal(currentStyle, "Tajuk 1");
  assert.equal(tb.isParagraphHeadingActive(), true, "Must detect 'Tajuk 1' as an active heading style");
  assert.equal(dropdownOpened, 0, "Must NOT open #headingStyleSelect dropdown when Ctrl+Alt+1 already set 'Tajuk 1'");
});

test("CursorNavigator.moveToBottom clicks visible Canvas page body when document is empty", async () => {
  let pageClicked = false;
  const target = { isConnected: true, focus() {}, dispatchEvent() { return true; } };
  const ifrDoc = { activeElement: target, body: target, getSelection: () => ({ rangeCount: 1 }), querySelector: () => target };
  const iframe = { contentDocument: ifrDoc, contentWindow: { focus() {} } };

  const pageWrapper = {
    style: { display: "block", visibility: "visible" },
    getBoundingClientRect: () => ({ left: 100, top: 80, width: 800, height: 1000, right: 900, bottom: 1080 }),
    dispatchEvent(e) {
      if (e.type === "click") pageClicked = true;
      return true;
    }
  };

  globalThis.window = globalThis;
  globalThis.innerWidth = 1280;
  globalThis.innerHeight = 800;
  globalThis.Event = class { constructor(t, o = {}) { this.type = t; Object.assign(this, o); } };
  globalThis.KeyboardEvent = class extends globalThis.Event {};
  globalThis.MouseEvent = class extends globalThis.Event {};
  globalThis.PointerEvent = class extends globalThis.Event {};
  globalThis.getComputedStyle = (el) => el?.style || { display: "block", visibility: "visible" };
  globalThis.document = {
    activeElement: { tagName: "DIV" }, // Focus was NOT in editor iframe yet
    body: target,
    elementFromPoint: () => pageWrapper,
    querySelector: (sel) => (sel.includes("texteventtarget") ? iframe : (sel.includes("kix-page-content-wrapper") ? pageWrapper : null)),
    querySelectorAll: (sel) => (sel.includes("kix-page-content-wrapper") ? [pageWrapper] : [])
  };

  delete globalThis.AutoTyper;
  delete globalThis.GTyipeCursorNavigator;
  delete globalThis.CursorNavigator;
  delete require.cache[require.resolve("../src/content/typer/cursor_navigator.js")];
  const nav = require("../src/content/typer/cursor_navigator.js");

  const ok = await nav.moveToBottom();
  assert.equal(ok, true);
  assert.equal(pageClicked, true, "Empty Canvas document must receive a safe body click so Kix activates a caret");
});

test("DocsDomHelpers.setInputValue does not call document.execCommand('selectAll') when input is not activeElement", () => {
  let rogueSelectAll = false;
  const inputEl = {
    value: "",
    focus() {},
    select() {},
    dispatchEvent() { return true; }
  };

  globalThis.window = globalThis;
  globalThis.Event = class { constructor(t, o = {}) { this.type = t; Object.assign(this, o); } };
  globalThis.document = {
    activeElement: { id: "something-else" },
    execCommand(cmd) {
      if (cmd === "selectAll") rogueSelectAll = true;
      return true;
    }
  };

  delete globalThis.GTyipeDomHelpers;
  delete require.cache[require.resolve("../src/content/format/docs_dom_helpers.js")];
  require("../src/content/format/docs_dom_helpers.js");

  globalThis.GTyipeDomHelpers.setInputValue(inputEl, "12");
  assert.equal(rogueSelectAll, false, "Must NOT run document.execCommand('selectAll') when inputEl is not activeElement");
  assert.equal(inputEl.value, "12");
});

test("EditorBridge.focusEditor blurs stray toolbar inputs before focusing editor iframe", () => {
  let blurred = false;
  let iframeFocused = false;
  let targetFocused = false;

  const fontInput = { id: "fontSizeInputElement", blur() { blurred = true; } };
  const target = { isConnected: true, focus() { targetFocused = true; } };
  const ifrDoc = {
    body: target,
    getSelection: () => ({ rangeCount: 1 }),
    querySelector: () => target
  };
  const iframe = {
    contentDocument: ifrDoc,
    contentWindow: { focus() { iframeFocused = true; } }
  };

  globalThis.window = globalThis;
  globalThis.document = {
    activeElement: fontInput,
    body: { tagName: "BODY" },
    querySelector: (sel) => (sel.includes("texteventtarget") ? iframe : null)
  };

  delete globalThis.GTyipeEditorBridge;
  delete require.cache[require.resolve("../src/content/typer/editor_bridge.js")];
  const bridge = require("../src/content/typer/editor_bridge.js");

  bridge.focusEditor();
  assert.equal(blurred, true, "Must blur stray toolbar input before refocusing editor");
  assert.equal(iframeFocused, true);
  assert.equal(targetFocused, true);
});

test("CursorNavigator.moveToBottom still clicks empty Canvas body even when document.activeElement already equals iframe", async () => {
  let pageClicked = false;
  const target = { isConnected: true, focus() {}, dispatchEvent() { return true; } };
  const ifrDoc = { activeElement: target, body: target, getSelection: () => ({ rangeCount: 1 }), querySelector: () => target };
  const iframe = { contentDocument: ifrDoc, contentWindow: { focus() {} } };

  const pageWrapper = {
    style: { display: "block", visibility: "visible" },
    getBoundingClientRect: () => ({ left: 100, top: 80, width: 800, height: 1000, right: 900, bottom: 1080 }),
    dispatchEvent(e) {
      if (e.type === "click") pageClicked = true;
      return true;
    }
  };

  globalThis.window = globalThis;
  globalThis.innerWidth = 1280;
  globalThis.innerHeight = 800;
  globalThis.Event = class { constructor(t, o = {}) { this.type = t; Object.assign(this, o); } };
  globalThis.KeyboardEvent = class extends globalThis.Event {};
  globalThis.MouseEvent = class extends globalThis.Event {};
  globalThis.PointerEvent = class extends globalThis.Event {};
  globalThis.getComputedStyle = (el) => el?.style || { display: "block", visibility: "visible" };
  globalThis.document = {
    activeElement: iframe, // Already focused by AutoTyper.focusEditor() before moveToBottom!
    body: target,
    elementFromPoint: () => pageWrapper,
    querySelector: (sel) => (sel.includes("texteventtarget") ? iframe : (sel.includes("kix-page-content-wrapper") ? pageWrapper : null)),
    querySelectorAll: (sel) => (sel.includes("kix-page-content-wrapper") ? [pageWrapper] : [])
  };

  delete globalThis.AutoTyper;
  delete globalThis.GTyipeCursorNavigator;
  delete globalThis.CursorNavigator;
  delete require.cache[require.resolve("../src/content/typer/cursor_navigator.js")];
  const nav = require("../src/content/typer/cursor_navigator.js");

  await nav.moveToBottom();
  assert.equal(pageClicked, true, "Empty Canvas page must still be clicked to place Kix caret even when iframe was pre-focused");
});

test("EditorBridge.focusEditor resets selection when existing anchorNode sits outside contenteditable target", () => {
  let rangeReset = 0;
  const ifrBody = { tagName: "BODY" };
  const editable = {
    isConnected: true,
    focus() {},
    contains: (node) => node === editable
  };
  const selObj = {
    rangeCount: 1,
    anchorNode: ifrBody, // Pointing outside editable!
    removeAllRanges() { this.rangeCount = 0; },
    addRange() { rangeReset += 1; this.rangeCount = 1; this.anchorNode = editable; }
  };
  const ifrDoc = {
    body: ifrBody,
    getSelection: () => selObj,
    createRange: () => ({ selectNodeContents() {}, collapse() {} }),
    querySelector: (sel) => (sel.includes("contenteditable") ? editable : null)
  };
  const iframe = { contentDocument: ifrDoc, contentWindow: { focus() {} } };

  globalThis.window = globalThis;
  globalThis.document = {
    activeElement: iframe,
    body: { tagName: "BODY" },
    querySelector: (sel) => (sel.includes("texteventtarget") ? iframe : null)
  };

  delete globalThis.GTyipeEditorBridge;
  delete require.cache[require.resolve("../src/content/typer/editor_bridge.js")];
  const bridge = require("../src/content/typer/editor_bridge.js");

  bridge.focusEditor();
  assert.equal(rangeReset, 1, "Must reset collapsed selection into editable target when anchorNode is outside");
});

test("DocsUiDriver.searchMenuAndRun does not press blind Enter and returns false when no autocomplete row matches", async () => {
  let enterPressed = false;
  const omniInput = {
    id: "docs-omnibox-input",
    value: "",
    style: { display: "block", visibility: "visible" },
    getAttribute: () => null,
    getBoundingClientRect: () => ({ left: 10, top: 10, width: 120, height: 24 }),
    focus() {},
    select() {},
    dispatchEvent(e) {
      if (e.type === "keydown" && e.key === "Enter") enterPressed = true;
      return true;
    }
  };

  globalThis.window = globalThis;
  globalThis.PointerEvent = class { constructor(t, o) { this.type = t; Object.assign(this, o); } };
  globalThis.MouseEvent = class { constructor(t, o) { this.type = t; Object.assign(this, o); } };
  globalThis.KeyboardEvent = class { constructor(t, o) { this.type = t; Object.assign(this, o); } };
  globalThis.Event = class { constructor(t, o) { this.type = t; Object.assign(this, o); } };
  globalThis.getComputedStyle = () => ({ display: "block", visibility: "visible" });
  globalThis.document = {
    activeElement: omniInput,
    body: { dispatchEvent() { return true; } },
    dispatchEvent() { return true; },
    getElementById: (id) => (id === "docs-omnibox-input" ? omniInput : null),
    querySelector: (sel) => (sel.includes("docs-omnibox-input") ? omniInput : null),
    querySelectorAll: (sel) => (sel.includes("docs-omnibox-input") ? [omniInput] : [])
  };

  delete globalThis.GTyipeDocsUiScanner;
  delete globalThis.GTyipeDocsUiDriver;
  delete require.cache[require.resolve("../src/content/ui/docs_ui_scanner.js")];
  delete require.cache[require.resolve("../src/content/ui/docs_ui_driver.js")];
  require("../src/content/ui/docs_ui_scanner.js");
  const driver = require("../src/content/ui/docs_ui_driver.js");

  const res = await driver.searchMenuAndRun("Times New Roman");
  assert.equal(enterPressed, false, "Must NOT press blind Enter when no omnibox match row appeared");
  assert.equal(res.success, false, "Must return success: false when no match row found");
});


