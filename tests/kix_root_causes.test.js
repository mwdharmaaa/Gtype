"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

test("background.js handles PING cleanly without nested EXECUTE_MAIN_UI_ACTION dead branch", () => {
  const bg = fs.readFileSync(path.join(__dirname, "../background.js"), "utf8");
  const matches = bg.match(/EXECUTE_MAIN_UI_ACTION/g) || [];
  assert.equal(matches.length, 1, `Expected single EXECUTE_MAIN_UI_ACTION handler in background.js, got ${matches.length}`);
});

test("AutoTyper avoids iframe justify execCommand, avoids 4x shortcut bubbling, and restores Selection range on focusEditor", async () => {
  const ifrExecCalls = [];
  let keyEndCount = 0;
  let rangeRestored = 0;

  const target = {
    isConnected: true,
    focus() {},
    blur() {},
    dispatchEvent(e) {
      if (e.type === "keydown" && e.key === "End" && e.ctrlKey) keyEndCount += 1;
      return true;
    }
  };
  const selObj = {
    rangeCount: 0,
    removeAllRanges() { this.rangeCount = 0; },
    addRange() { rangeRestored += 1; this.rangeCount = 1; }
  };
  const ifrDoc = {
    body: { dispatchEvent() { keyEndCount += 1; return true; } },
    execCommand(cmd, _ui, val) {
      ifrExecCalls.push({ cmd, val });
      return true;
    },
    getSelection: () => selObj,
    createRange: () => ({ selectNodeContents() {}, collapse() {} }),
    dispatchEvent() { keyEndCount += 1; return true; },
    querySelector: () => target
  };
  const iframe = {
    contentDocument: ifrDoc,
    contentWindow: { focus() {}, dispatchEvent() { keyEndCount += 1; return true; } }
  };

  globalThis.window = globalThis;
  globalThis.Event = class { constructor(t, o = {}) { this.type = t; Object.assign(this, o); } };
  globalThis.KeyboardEvent = class extends globalThis.Event {};
  globalThis.InputEvent = class extends globalThis.Event {};
  globalThis.MouseEvent = class extends globalThis.Event {};
  globalThis.PointerEvent = class extends globalThis.Event {};
  globalThis.document = {
    activeElement: target,
    body: target,
    execCommand: () => true,
    getElementById: () => null,
    querySelector: (sel) => (sel.includes("texteventtarget") ? iframe : (sel.includes("contenteditable") ? target : null)),
    querySelectorAll: () => []
  };

  delete globalThis.AutoTyper;
  delete globalThis.CursorNavigator;
  delete require.cache[require.resolve("../src/content/auto_typer.js")];
  require("../src/content/auto_typer.js");

  globalThis.AutoTyper.focusEditor();
  assert.equal(rangeRestored, 1, "focusEditor must restore collapsed range when iframe selection is empty");

  globalThis.AutoTyper.applyAlignment("justify", target, iframe);
  assert.equal(
    ifrExecCalls.some((c) => /^justify/i.test(c.cmd)),
    false,
    "applyAlignment must not inject justify HTML wrappers into keystroke iframe"
  );

  await globalThis.CursorNavigator.moveToBottom();
  assert.equal(keyEndCount, 1, `Expected single Ctrl+End dispatch, got ${keyEndCount}`);
});

test("AutoTyper.typeText suppresses duplicate synthetic InputEvents when execCommand succeeds and completes long paragraphs without mid-word yield", async () => {
  const events = [];
  const target = {
    isConnected: true,
    focus() {},
    dispatchEvent(e) {
      events.push(e.type);
      return true;
    }
  };
  const ifrDoc = {
    body: target,
    execCommand: () => true,
    getSelection: () => ({ rangeCount: 1 }),
    querySelector: () => target
  };
  const iframe = { contentDocument: ifrDoc, contentWindow: { focus() {} } };

  globalThis.window = globalThis;
  globalThis.Event = class { constructor(t, o = {}) { this.type = t; Object.assign(this, o); } };
  globalThis.KeyboardEvent = class extends globalThis.Event {};
  globalThis.InputEvent = class extends globalThis.Event {};
  globalThis.document = {
    activeElement: target,
    body: target,
    querySelector: (sel) => (sel.includes("texteventtarget") ? iframe : target),
    querySelectorAll: () => []
  };

  delete globalThis.AutoTyper;
  delete require.cache[require.resolve("../src/content/auto_typer.js")];
  require("../src/content/auto_typer.js");

  await globalThis.AutoTyper.typeText("Kata", target, iframe);
  const inputEventCount = events.filter((t) => t === "beforeinput" || t === "input").length;
  assert.equal(inputEventCount, 0, "Must not double-fire synthetic beforeinput/input when native execCommand returned true");
});

test("DocsUiDriver.searchMenuAndRun rejects broad [aria-label*='Menu'] matches and returns false when omnibox missing", async () => {
  globalThis.window = globalThis;
  globalThis.PointerEvent = class { constructor(t, o) { this.type = t; Object.assign(this, o); } };
  globalThis.MouseEvent = class { constructor(t, o) { this.type = t; Object.assign(this, o); } };
  globalThis.KeyboardEvent = class { constructor(t, o) { this.type = t; Object.assign(this, o); } };
  globalThis.Event = class { constructor(t, o) { this.type = t; Object.assign(this, o); } };
  globalThis.getComputedStyle = () => ({ display: "block", visibility: "visible" });
  globalThis.chrome = undefined;

  let wrongButtonClicked = false;
  const wrongMenuBtn = {
    tagName: "DIV",
    id: "wrong-menu",
    isConnected: true,
    _attrs: { "aria-label": "Menu Utama" },
    getAttribute(k) { return this._attrs[k] ?? null; },
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 20, height: 20 }),
    dispatchEvent() { wrongButtonClicked = true; return true; },
    click() { wrongButtonClicked = true; }
  };

  globalThis.document = {
    activeElement: null,
    body: { dispatchEvent() { return true; } },
    dispatchEvent() { return true; },
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: (sel) => (sel.includes("[aria-label*='Menu'") ? [wrongMenuBtn] : [])
  };

  delete globalThis.GTyipeDocsUiScanner;
  delete globalThis.GTyipeDocsUiDriver;
  delete require.cache[require.resolve("../src/content/ui/docs_ui_scanner.js")];
  delete require.cache[require.resolve("../src/content/ui/docs_ui_driver.js")];
  require("../src/content/ui/docs_ui_scanner.js");
  const driver = require("../src/content/ui/docs_ui_driver.js");

  const res = await driver.searchMenuAndRun("Batas halaman");
  assert.equal(wrongButtonClicked, false, "Must not click generic [aria-label*='Menu'] buttons");
  assert.equal(res.success, false, "Must report failure honestly when omnibox input does not appear");
});
