"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

test("CSS and docs_observer avoid expensive global :has() selectors and destructive .remove() on Docs bubbles", () => {
  const css = fs.readFileSync(path.join(__dirname, "../src/content/in_page_agent.css"), "utf8");
  const obs = fs.readFileSync(path.join(__dirname, "../src/content/docs_observer.js"), "utf8");

  assert.equal(css.includes(":has("), false, "in_page_agent.css must not use expensive :has() selectors on Google Docs DOM");
  assert.equal(obs.includes(":has("), false, "docs_observer.js must not inject :has() selectors");
  assert.equal(obs.includes(".remove()"), false, "docs_observer.js should hide Closure popups without detaching Google Docs internal nodes");
});

test("AutoTyper.typeText dispatches keypress + insertText per char so Google Docs Kix never drops text", async () => {
  let execCount = 0;
  let keypressCount = 0;
  let totalInserted = 0;
  const editorTarget = {
    isConnected: true,
    focus() {},
    blur() {},
    dispatchEvent(e) {
      if (e && e.type === "keypress") keypressCount += 1;
      return true;
    }
  };
  const iframe = {
    contentWindow: { focus() {}, dispatchEvent() {} },
    contentDocument: {
      body: editorTarget,
      execCommand(cmd, _ui, val) {
        if (cmd === "insertText" && typeof val === "string") {
          execCount += 1;
          totalInserted += val.length;
        }
        return true;
      },
      querySelector: () => editorTarget,
      dispatchEvent() {}
    }
  };

  globalThis.window = globalThis;
  globalThis.Event = class { constructor(type, opts = {}) { this.type = type; Object.assign(this, opts); } };
  globalThis.KeyboardEvent = class extends globalThis.Event {};
  globalThis.InputEvent = class extends globalThis.Event {};
  globalThis.MouseEvent = class extends globalThis.Event {};
  globalThis.PointerEvent = class extends globalThis.Event {};
  globalThis.document = {
    activeElement: editorTarget,
    body: editorTarget,
    execCommand: () => true,
    getElementById: () => null,
    querySelector: (sel) => (sel.includes("texteventtarget") ? iframe : (sel.includes("contenteditable") ? editorTarget : null)),
    querySelectorAll: () => []
  };

  delete globalThis.AutoTyper;
  delete require.cache[require.resolve("../src/content/auto_typer.js")];
  require("../src/content/auto_typer.js");

  const sample = "Bab 1 Pendahuluan test.";
  await globalThis.AutoTyper.typeText(sample, editorTarget, iframe);
  assert.equal(totalInserted, sample.length);
  assert.equal(execCount, sample.length);
  assert.equal(keypressCount, sample.length, "Google Docs requires keypress per char or it only registers Enters");
});

test("DocsUiDriver clickElement fires single click event on Closure goog-menuitem without duplicate nativeClick", () => {
  globalThis.window = globalThis;
  globalThis.PointerEvent = class { constructor(t, o) { this.type = t; Object.assign(this, o); } };
  globalThis.MouseEvent = class { constructor(t, o) { this.type = t; Object.assign(this, o); } };
  globalThis.KeyboardEvent = class { constructor(t, o) { this.type = t; Object.assign(this, o); } };
  globalThis.Event = class { constructor(t, o) { this.type = t; Object.assign(this, o); } };

  let clickCount = 0;
  const menuItem = {
    id: "",
    tagName: "DIV",
    className: "goog-menuitem",
    _events: [],
    classList: { contains: (c) => c === "goog-menuitem" },
    getAttribute: (k) => (k === "role" ? "menuitem" : null),
    focus() {},
    scrollIntoView() {},
    getBoundingClientRect() { return { left: 10, top: 10, width: 60, height: 22 }; },
    dispatchEvent(e) {
      if (e.type === "click") clickCount += 1;
      this._events.push(e.type);
      return true;
    },
    click() {
      clickCount += 1;
      this._events.push("nativeClick");
    }
  };

  delete globalThis.GTyipeDocsUiDriver;
  delete require.cache[require.resolve("../src/content/ui/docs_ui_driver.js")];
  const driver = require("../src/content/ui/docs_ui_driver.js");
  driver.clickElement(menuItem);

  assert.equal(clickCount, 1, `Expected single click dispatch on goog-menuitem, got ${clickCount}`);
});

test("PageLearner caps getComputedStyle scans, avoids innerText reflow, and in_page_agent uses cached profile", () => {
  let computedStyleCalls = 0;
  let innerTextReads = 0;
  const makePara = (text) => ({
    textContent: text,
    get innerText() {
      innerTextReads += 1;
      return text;
    }
  });
  const makeSpan = (text) => ({ textContent: text });

  const manyParas = Array.from({ length: 80 }, (_, i) => makePara(`Paragraf ${i} penelitian ekonomi.`));
  const manySpans = Array.from({ length: 120 }, () => makeSpan("Times New Roman sample text"));

  globalThis.window = globalThis;
  globalThis.getComputedStyle = () => {
    computedStyleCalls += 1;
    return { fontFamily: "Times New Roman", fontSize: "16px", textAlign: "justify", lineHeight: "24px", textIndent: "0px" };
  };
  globalThis.document = {
    title: "Skripsi - Google Docs",
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: (sel) => {
      if (sel.includes("kix-paragraphrenderer") && sel.includes("span")) return manySpans;
      if (sel.includes("kix-paragraphrenderer")) return manyParas;
      return [];
    }
  };

  delete globalThis.PageLearner;
  delete require.cache[require.resolve("../src/content/page_learner.js")];
  require("../src/content/page_learner.js");

  globalThis.PageLearner.learnPage();
  assert.equal(innerTextReads, 0, `extractFullDocument should use textContent instead of innerText to avoid layout reflow, got ${innerTextReads}`);
  assert.ok(computedStyleCalls <= 80, `Expected bounded getComputedStyle calls (<= 80) across uniform doc, got ${computedStyleCalls}`);

  const inPage = fs.readFileSync(path.join(__dirname, "../src/content/in_page_agent.js"), "utf8");
  assert.equal(
    inPage.includes("window.PageLearner.learnPage() : activePageProfile"),
    false,
    "submitPrompt should use cached getProfile() instead of forcing learnPage() on every chat turn"
  );
});

test("AutoTyper yields periodically during long typeText, skips redundant focusEditor per paragraph, and skips duplicate menu fallback", async () => {
  let focusCalls = 0;
  let insertMenuClicks = 0;
  const target = {
    isConnected: true,
    focus() { focusCalls += 1; },
    blur() {},
    dispatchEvent() { return true; }
  };
  const selObj = { rangeCount: 1, removeAllRanges() {}, addRange() {} };
  const ifrDoc = {
    body: target,
    execCommand: () => true,
    getSelection: () => selObj,
    createRange: () => ({ selectNodeContents() {}, collapse() {} }),
    querySelector: () => target
  };
  const iframe = {
    contentDocument: ifrDoc,
    contentWindow: { focus() {} }
  };
  const insertMenu = {
    id: "docs-insert-menu",
    dispatchEvent() { insertMenuClicks += 1; return true; },
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 20, height: 20 })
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
    getElementById: (id) => (id === "docs-insert-menu" ? insertMenu : (id === "fontSizeInputElement" ? { value: "12", getAttribute: () => "12" } : null)),
    querySelector: (sel) => (sel.includes("texteventtarget") ? iframe : (sel.includes("docs-insert-menu") ? insertMenu : target)),
    querySelectorAll: () => []
  };
  globalThis.GTyipeDocsUiDriver = {
    async insertPageBreak() { return { success: false, error: "menu unavailable" }; }
  };

  delete globalThis.AutoTyper;
  delete require.cache[require.resolve("../src/content/auto_typer.js")];
  require("../src/content/auto_typer.js");

  let yielded = false;
  const origSetTimeout = globalThis.setTimeout;
  let typeYieldCount = 0;
  globalThis.setTimeout = (fn, ms, ...args) => {
    if (ms === 0) typeYieldCount += 1;
    yielded = true;
    return origSetTimeout(fn, ms, ...args);
  };
  try {
    await globalThis.AutoTyper.typeText("A".repeat(600), target, iframe);
  } finally {
    globalThis.setTimeout = origSetTimeout;
  }
  assert.ok(yielded && typeYieldCount >= 2, `Expected >= 2 cooperative yields for 600-char typeText, got ${typeYieldCount}`);

  focusCalls = 0;
  await globalThis.AutoTyper.runDraftLoop({
    paragraphs: ["Paragraf satu.", "Paragraf dua.", "Paragraf tiga.", "Paragraf empat."],
    currentIndex: 0,
    inTocBlock: false,
    hasExistingDocContent: false,
    cursorOnEmptyTrailingPage: false,
    lastInsertedWasPageBreak: false,
    hasContentSinceBreak: false,
    prevWasDocTitle: false,
    options: {}
  });
  assert.ok(focusCalls <= 1, `Expected focusEditor not to re-focus on every connected paragraph with active selection, got ${focusCalls}`);

  await globalThis.AutoTyper.insertPageBreak(target, iframe);
  assert.equal(insertMenuClicks, 0, "Must not repeat legacy Insert menu click after GTyipeDocsUiDriver already failed");
  delete globalThis.GTyipeDocsUiDriver;
});
