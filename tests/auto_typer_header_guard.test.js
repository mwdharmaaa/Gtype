"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

function createLockedFooterEnv() {
  const typedChars = [];
  const target = {
    isConnected: true,
    getAttribute(k) { return k === "aria-label" ? "Footer" : null; },
    focus() {},
    blur() {},
    dispatchEvent() { return true; }
  };
  const ifrDoc = {
    activeElement: target,
    body: target,
    execCommand(_cmd, _ui, val) {
      if (typeof val === "string") typedChars.push(val);
      return true;
    },
    getSelection: () => ({ rangeCount: 1 }),
    querySelector: () => target
  };
  const iframe = { contentDocument: ifrDoc, contentWindow: { focus() {} } };
  const footerBar = {
    className: "docs-headerfooter-bar",
    textContent: "Footer",
    style: { display: "block", visibility: "visible" },
    getBoundingClientRect: () => ({ left: 100, top: 700, width: 600, height: 24, right: 700, bottom: 724 })
  };

  globalThis.window = globalThis;
  globalThis.innerWidth = 1280;
  globalThis.innerHeight = 800;
  globalThis.Event = class { constructor(t, o = {}) { this.type = t; Object.assign(this, o); } };
  globalThis.KeyboardEvent = class extends globalThis.Event {};
  globalThis.InputEvent = class extends globalThis.Event {};
  globalThis.MouseEvent = class extends globalThis.Event {};
  globalThis.PointerEvent = class extends globalThis.Event {};
  globalThis.getComputedStyle = (el) => el?.style || { display: "block", visibility: "visible" };
  globalThis.document = {
    activeElement: target,
    body: target,
    execCommand: () => true,
    getElementById: () => null,
    elementFromPoint: () => null,
    querySelector(sel) {
      if (sel.includes("texteventtarget")) return iframe;
      if (sel.includes("docs-headerfooter-bar")) return footerBar;
      return null;
    },
    querySelectorAll(sel) {
      if (sel.includes("docs-headerfooter-bar")) return [footerBar];
      return [];
    }
  };

  return { typedChars, target, iframe };
}

test("AutoTyper enforces absolute block when cursor remains trapped in Header/Footer page-number slot", async () => {
  const { typedChars, target, iframe } = createLockedFooterEnv();

  delete globalThis.AutoTyper;
  delete globalThis.CursorNavigator;
  delete globalThis.GTyipeCursorNavigator;
  delete globalThis.GTyipeEditorBridge;
  delete globalThis.GTyipeDraftParser;
  delete globalThis.GTyipeKeystrokeEngine;
  delete globalThis.GTyipeToolbarFormatter;
  delete require.cache[require.resolve("../src/content/typer/cursor_navigator.js")];
  delete require.cache[require.resolve("../src/content/auto_typer.js")];

  require("../src/content/typer/editor_bridge.js");
  require("../src/content/typer/draft_parser.js");
  require("../src/content/typer/keystroke_engine.js");
  require("../src/content/typer/toolbar_formatter.js");
  require("../src/content/typer/cursor_navigator.js");
  require("../src/content/auto_typer.js");

  let errMsg = "";
  const ok = await globalThis.AutoTyper.typeDraft("BAB 1 PENDAHULUAN\n\nIni adalah isi paragraf.", {
    onError: (msg) => { errMsg = msg; }
  });

  assert.equal(ok, false, "AutoTyper.typeDraft must abort when cursor cannot leave header/footer slot");
  assert.ok(errMsg.includes("Aturan Mutlak"), `Expected absolute rule block error, got: ${errMsg}`);
  assert.equal(typedChars.length, 0, "Zero characters may be typed into header/footer slot");

  const textOk = await globalThis.AutoTyper.typeText("Paragraf nyasar", target, iframe);
  assert.equal(textOk, false, "AutoTyper.typeText must block direct body typing inside header/footer slot");
  assert.equal(typedChars.length, 0);
});

test("StructureInserter.setHeaderFooterText blocks multi-line or body-length content inside Header/Footer", async () => {
  globalThis.window = globalThis;
  globalThis.GTyipeDomHelpers = {
    queryFirst: () => null
  };
  delete require.cache[require.resolve("../src/content/format/structure_inserter.js")];
  require("../src/content/format/structure_inserter.js");

  const resMultiLine = await globalThis.GTyipeStructureInserter.setHeaderFooterText({
    position: "footer",
    text: "BAB 1 PENDAHULUAN\nParagraf isi dokumen tidak boleh di sini."
  });
  assert.equal(resMultiLine.success, false);
  assert.ok(resMultiLine.error.includes("Aturan Mutlak"));

  const resLong = await globalThis.GTyipeStructureInserter.setHeaderFooterText({
    position: "header",
    text: "Ini adalah sebuah paragraf panjang sekali yang mencoba menyelundupkan isi halaman dokumen ke dalam slot header."
  });
  assert.equal(resLong.success, false);
  assert.ok(resLong.error.includes("Aturan Mutlak"));
});

test("DocsBridge blocks APPLY_REVISION and AUTO_TYPE_REVISION when cursor remains in Header/Footer slot", async () => {
  const { typedChars } = createLockedFooterEnv();
  let listenerFn = null;
  globalThis.chrome = {
    runtime: {
      onMessage: {
        addListener(fn) { listenerFn = fn; }
      }
    }
  };
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: { clipboard: { writeText: async () => {} } }
  });
  globalThis.document.body.appendChild = () => {};
  globalThis.document.getElementById = () => null;
  globalThis.document.createElement = () => ({ style: {}, remove() {} });

  delete globalThis.DocsBridge;
  delete globalThis.AutoTyper;
  delete globalThis.CursorNavigator;
  delete globalThis.GTyipeCursorNavigator;
  delete require.cache[require.resolve("../src/content/typer/cursor_navigator.js")];
  delete require.cache[require.resolve("../src/content/docs_bridge.js")];

  require("../src/content/typer/cursor_navigator.js");
  require("../src/content/docs_bridge.js");

  const applyRes = await new Promise((resolve) => {
    listenerFn({ action: "APPLY_REVISION", text: "Isi bab dokumen" }, {}, resolve);
  });
  assert.equal(applyRes.success, false);
  assert.ok(applyRes.error.includes("Aturan Mutlak"));

  const autoRes = await new Promise((resolve) => {
    listenerFn({ action: "AUTO_TYPE_REVISION", text: "Isi bab dokumen" }, {}, resolve);
  });
  assert.equal(autoRes.success, false);
  assert.ok(autoRes.error.includes("Aturan Mutlak"));
  assert.equal(typedChars.length, 0);
});
