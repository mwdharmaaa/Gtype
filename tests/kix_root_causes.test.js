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

test("AutoTyper maps punctuation keyCodes safely on keydown/keyup, recovers iframe selection after mid-paragraph flush, and avoids duplicate newline/tab input events", async () => {
  const keydownCodes = [];
  const dupInputEvents = [];
  let inserted = "";
  let charCounter = 0;

  const selObj = {
    rangeCount: 1,
    removeAllRanges() { this.rangeCount = 0; },
    addRange() { this.rangeCount = 1; }
  };
  const target = {
    isConnected: true,
    focus() {},
    dispatchEvent(e) {
      if (e.type === "keydown") keydownCodes.push({ key: e.key, keyCode: e.keyCode });
      if (e.type === "beforeinput" || e.type === "input") dupInputEvents.push(e.type);
      return true;
    }
  };
  const ifrDoc = {
    body: target,
    getSelection: () => selObj,
    createRange: () => ({ selectNodeContents() {}, collapse() {} }),
    execCommand(cmd, _ui, val) {
      if (cmd === "insertText" && typeof val === "string") {
        // Simulate Kix clearing iframe selection after 210 chars; execCommand fails until selection restored
        charCounter += 1;
        if (charCounter === 210) selObj.rangeCount = 0;
        if (selObj.rangeCount === 0) return false;
        inserted += val;
        return true;
      }
      if (cmd === "insertParagraph") return true;
      return true;
    },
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

  const sample = "Domestikasi ikan koi (Cyprinus rubrofuscus) - penelitian ke-19, 100% berhasil! 'Kutipan' & \"uji\". " + "x".repeat(250);
  await globalThis.AutoTyper.typeText(sample, target, iframe);

  const dangerousKeyCodes = new Set([33, 34, 35, 36, 37, 38, 39, 40, 45, 46]);
  const badKeydowns = keydownCodes.filter((k) => dangerousKeyCodes.has(k.keyCode));
  assert.equal(badKeydowns.length, 0, `Punctuation must not send navigation/Delete keyCodes on keydown, got: ${JSON.stringify(badKeydowns)}`);
  assert.equal(inserted, sample, `Expected all ${sample.length} chars inserted despite mid-paragraph selection flush, got ${inserted.length}`);

  dupInputEvents.length = 0;
  globalThis.AutoTyper.insertNewline(target, iframe);
  globalThis.AutoTyper.insertTab(target, iframe);
  assert.equal(dupInputEvents.length, 0, `insertNewline/insertTab must not double-fire synthetic beforeinput/input when execCommand succeeds, got ${dupInputEvents.length}`);
});

test("CursorNavigator and AutoTyper ignore header/footer nodes and exit active header/footer without escaping parent overlay", async () => {
  const clickedIds = [];
  let iframeEscapeCount = 0;
  let parentEscapeCount = 0;
  let headerBarPresent = true;
  const typedText = [];

  const target = {
    isConnected: true,
    focus() {},
    blur() {},
    dispatchEvent(e) {
      if (e.type === "keydown" && e.key === "Escape") iframeEscapeCount += 1;
      return true;
    }
  };
  const selObj = {
    rangeCount: 0,
    removeAllRanges() { this.rangeCount = 0; },
    addRange() { this.rangeCount = 1; }
  };
  const ifrDoc = {
    body: target,
    execCommand(cmd, _ui, val) {
      if (cmd === "insertText" && val) typedText.push(val);
      return true;
    },
    getSelection: () => selObj,
    createRange: () => ({ selectNodeContents() {}, collapse() {} }),
    dispatchEvent() { return true; },
    querySelector: () => target
  };
  const iframe = {
    contentDocument: ifrDoc,
    contentWindow: { focus() {}, dispatchEvent() { return true; } }
  };

  const makeEl = (id, text, { headerOrFooter = false, ariaLabel = "" } = {}) => ({
    id,
    textContent: text,
    scrollIntoView() {},
    getBoundingClientRect: () => ({ top: 10, right: 200, width: 180, height: 20 }),
    getAttribute: (attr) => (attr === "aria-label" ? ariaLabel : null),
    closest(sel) {
      if (!headerOrFooter) return null;
      return /kix-page-header|kix-page-footer|kix-header-footer|docs-headerfooter-bar/.test(sel)
        ? { id: "header-footer-ancestor" }
        : null;
    },
    dispatchEvent(e) {
      if (e.type === "click") {
        clickedIds.push(id);
        if (id === "body-wrapper") headerBarPresent = false;
      }
      return true;
    }
  });

  const headerLine = makeEl("header-line", "Header", { headerOrFooter: true });
  const footerLine = makeEl("footer-line", "1", { headerOrFooter: true });
  const canvasFooterLabel = makeEl("canvas-footer", "Page 1", { headerOrFooter: true, ariaLabel: "Page 1" });
  const headerFooterBar = makeEl("header-footer-bar", "Header options");
  const bodyWrapper = makeEl("body-wrapper", "");

  globalThis.window = globalThis;
  globalThis.Event = class { constructor(t, o = {}) { this.type = t; Object.assign(this, o); } };
  globalThis.KeyboardEvent = class extends globalThis.Event {};
  globalThis.InputEvent = class extends globalThis.Event {};
  globalThis.MouseEvent = class extends globalThis.Event {};
  globalThis.PointerEvent = class extends globalThis.Event {};
  globalThis.dispatchEvent = (e) => {
    if (e.type === "keydown" && e.key === "Escape") parentEscapeCount += 1;
    return true;
  };
  globalThis.PageLearner = { getProfile: () => ({ fullText: "" }) };
  globalThis.document = {
    activeElement: target,
    body: target,
    execCommand: () => true,
    getElementById: () => null,
    dispatchEvent(e) {
      if (e.type === "keydown" && e.key === "Escape") parentEscapeCount += 1;
      return true;
    },
    querySelector(sel) {
      if (sel.includes("texteventtarget")) return iframe;
      if (sel.includes("contenteditable")) return target;
      if (sel.includes("docs-headerfooter-bar") || sel.includes("kix-header-footer")) {
        return headerBarPresent ? headerFooterBar : null;
      }
      if (sel.includes("kix-page-content-wrapper")) return bodyWrapper;
      if (sel.includes("kix-lineview-text-block")) return footerLine;
      return null;
    },
    querySelectorAll(sel) {
      if (sel.includes("kix-paragraphrenderer") || sel.includes("kix-lineview")) {
        return [headerLine, footerLine];
      }
      if (sel.includes("aria-label")) {
        return [canvasFooterLabel];
      }
      return [];
    }
  };

  delete globalThis.AutoTyper;
  delete globalThis.CursorNavigator;
  delete require.cache[require.resolve("../src/content/auto_typer.js")];
  require("../src/content/auto_typer.js");

  assert.equal(
    globalThis.AutoTyper.hasExistingDocumentContent(),
    false,
    "Header/footer text alone must not count as existing body document content"
  );

  await globalThis.CursorNavigator.moveToBottom();
  assert.equal(clickedIds.includes("header-line"), false, "moveToBottom must never click inside header");
  assert.equal(clickedIds.includes("footer-line"), false, "moveToBottom must never click inside footer");

  headerBarPresent = true;
  iframeEscapeCount = 0;
  parentEscapeCount = 0;
  await globalThis.AutoTyper.typeDraft("Body text after clearing doc.");

  assert.ok(iframeEscapeCount >= 1, "typeDraft must exit active header/footer via editor Escape");
  assert.equal(parentEscapeCount, 0, "Header/footer exit must never dispatch Escape on parent window/document");
  assert.equal(headerBarPresent, false, "Body wrapper click should dismiss header/footer active bar before typing");
  assert.ok(typedText.join("").includes("Body text"), "Draft text must still be typed after exiting header/footer");
});

test("Canvas Wiz mode detects appsKixClientUiWizHeaderFooterSurfaceDescription, sends Escape to editable target, and clicks strictly below header bar", async () => {
  const wrapperClicks = [];
  let editableEscapeCount = 0;
  let parentEscapeCount = 0;
  let wizHeaderVisible = true;
  const typedText = [];

  const editableTarget = {
    isConnected: true,
    focus() {},
    blur() {},
    dispatchEvent(e) {
      if (e.type === "keydown" && e.key === "Escape") editableEscapeCount += 1;
      return true;
    }
  };
  const ifrBody = {
    isConnected: true,
    focus() {},
    dispatchEvent() { return true; }
  };
  const selObj = {
    rangeCount: 0,
    removeAllRanges() { this.rangeCount = 0; },
    addRange() { this.rangeCount = 1; }
  };
  const ifrDoc = {
    body: ifrBody,
    activeElement: editableTarget,
    execCommand(cmd, _ui, val) {
      if (cmd === "insertText" && val) typedText.push(val);
      return true;
    },
    getSelection: () => selObj,
    createRange: () => ({ selectNodeContents() {}, collapse() {} }),
    dispatchEvent() { return true; },
    querySelector: (sel) => (sel.includes("contenteditable") || sel.includes("textbox") ? editableTarget : null)
  };
  const iframe = {
    contentDocument: ifrDoc,
    contentWindow: { focus() {}, document: ifrDoc, dispatchEvent() { return true; } }
  };

  const wizHeaderBar = {
    id: "avWBGd-12",
    className: "appsKixClientUiWizHeaderFooterSurfaceDescription",
    textContent: "Header",
    style: { display: "block", visibility: "visible" },
    getBoundingClientRect: () => ({ left: 200, top: 220, width: 503, height: 20, right: 703, bottom: 240 })
  };

  const pageWrapper = {
    className: "kix-page-content-wrapper",
    style: { display: "block", visibility: "visible" },
    scrollIntoView() {},
    getBoundingClientRect: () => ({ left: 180, top: 60, width: 816, height: 1056, right: 996, bottom: 1116 }),
    dispatchEvent(e) {
      if (e.type === "click") {
        wrapperClicks.push({ x: e.clientX, y: e.clientY });
        if (e.clientY > 240) {
          wizHeaderVisible = false;
        }
      }
      return true;
    }
  };

  globalThis.window = globalThis;
  globalThis.innerWidth = 1366;
  globalThis.innerHeight = 768;
  globalThis.getComputedStyle = (el) => el?.style || { display: "block", visibility: "visible", opacity: "1" };
  globalThis.Event = class { constructor(t, o = {}) { this.type = t; Object.assign(this, o); } };
  globalThis.KeyboardEvent = class extends globalThis.Event {};
  globalThis.InputEvent = class extends globalThis.Event {};
  globalThis.MouseEvent = class extends globalThis.Event {};
  globalThis.PointerEvent = class extends globalThis.Event {};
  globalThis.dispatchEvent = (e) => {
    if (e.type === "keydown" && e.key === "Escape") parentEscapeCount += 1;
    return true;
  };
  globalThis.PageLearner = { getProfile: () => ({ fullText: "" }) };
  globalThis.document = {
    activeElement: editableTarget,
    body: { isConnected: true, focus() {}, dispatchEvent() { return true; } },
    execCommand: () => true,
    getElementById: () => null,
    elementFromPoint: () => pageWrapper,
    dispatchEvent(e) {
      if (e.type === "keydown" && e.key === "Escape") parentEscapeCount += 1;
      return true;
    },
    querySelector(sel) {
      if (sel.includes("texteventtarget")) return iframe;
      if (sel.includes("HeaderFooterSurface") && wizHeaderVisible) return wizHeaderBar;
      if (sel.includes("kix-page-content-wrapper")) return pageWrapper;
      return null;
    },
    querySelectorAll(sel) {
      if (sel.includes("HeaderFooterSurface") && wizHeaderVisible) return [wizHeaderBar];
      if (sel.includes("kix-page-content-wrapper")) return [pageWrapper];
      return [];
    }
  };

  delete globalThis.AutoTyper;
  delete globalThis.CursorNavigator;
  delete require.cache[require.resolve("../src/content/auto_typer.js")];
  require("../src/content/auto_typer.js");

  await globalThis.AutoTyper.typeDraft("BAB 1 PENDAHULUAN");

  assert.ok(editableEscapeCount >= 1, `Expected Escape on iframe [contenteditable='true'], got ${editableEscapeCount}`);
  assert.equal(parentEscapeCount, 0, "Must never bubble Escape onto parent window/document");
  assert.equal(wizHeaderVisible, false, "Wiz HeaderFooterSurface bar must be dismissed after safe body click below header bar");
  assert.ok(wrapperClicks.length >= 1, "Expected safe body click below active header bar");
  for (const pt of wrapperClicks) {
    assert.ok(pt.y > 240, `Expected body click strictly below Wiz header bar (y > 240), got y=${pt.y}`);
  }
  assert.ok(typedText.join("").includes("BAB I PENDAHULUAN"), "Draft text must be typed in Roman numerals after exiting Wiz header");
});
