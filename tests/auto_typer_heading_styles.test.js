"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

function createDocsStyleEnv() {
  const paragraphs = [];
  let currentText = "";
  let currentStyle = "Normal text";
  let currentFontSize = "12";
  let boldPressed = "false";
  let menuState = null;

  const makeMenu = (text, opts = {}) => ({
    textContent: text,
    innerText: text,
    style: { display: "block", visibility: "visible" },
    getAttribute: (a) => (a === "aria-haspopup" ? (opts.hasPopup ? "true" : null) : null),
    closest: () => opts.container || null,
    getBoundingClientRect: () => ({ left: 10, top: 10, width: 80, height: 20 }),
    dispatchEvent(e) {
      if (e.type === "mouseover" || e.type === "mouseenter") opts.onHover?.();
      if (e.type === "click") opts.onClick?.();
      return true;
    },
    click() { opts.onClick?.(); }
  });

  const mainMenuContainer = { id: "styles-menu" };
  const subMenuContainer = { id: "styles-sub" };
  let activeSubStyle = "";

  const applySubItem = makeMenu("Apply", {
    container: subMenuContainer,
    onClick() {
      currentStyle = activeSubStyle;
      if (activeSubStyle === "Title") currentFontSize = "26";
      else if (activeSubStyle === "Heading 1") currentFontSize = "20";
      else if (activeSubStyle === "Heading 2") currentFontSize = "16";
      else if (activeSubStyle === "Heading 3") currentFontSize = "14";
      else currentFontSize = "11";
      menuState = null;
    }
  });
  Object.defineProperty(applySubItem, "textContent", {
    get: () => `Apply '${activeSubStyle}'`
  });

  const styleItems = ["Normal text", "Title", "Heading 1", "Heading 2", "Heading 3"].map((name) =>
    makeMenu(name, {
      hasPopup: true,
      container: mainMenuContainer,
      onHover() { activeSubStyle = name; menuState = "sub"; },
      onClick() { activeSubStyle = name; menuState = "sub"; }
    })
  );

  const headingSelectBtn = {
    id: "headingStyleSelect",
    style: { display: "block", visibility: "visible" },
    get textContent() { return currentStyle; },
    getAttribute: (a) => (a === "aria-label" ? `Styles: ${currentStyle}` : null),
    getBoundingClientRect: () => ({ left: 10, top: 10, width: 90, height: 22 }),
    dispatchEvent(e) { if (e.type === "click") menuState = "main"; return true; },
    click() { menuState = "main"; }
  };

  const boldBtn = {
    id: "boldButton",
    classList: { contains: () => false },
    getAttribute: (a) => (a === "aria-pressed" ? boldPressed : null),
    dispatchEvent(e) { if (e.type === "click") boldPressed = boldPressed === "true" ? "false" : "true"; return true; }
  };

  const fontInput = {
    id: "fontSizeInputElement",
    style: { display: "block", visibility: "visible" },
    get value() { return currentFontSize; },
    set value(v) { currentFontSize = String(v); },
    getAttribute: () => currentFontSize,
    focus() {},
    select() {},
    dispatchEvent() { return true; }
  };

  const target = {
    isConnected: true,
    focus() {},
    blur() {},
    dispatchEvent(e) {
      if (e.type === "keydown" && e.ctrlKey && e.altKey) {
        if (e.key === "0") { currentStyle = "Normal text"; currentFontSize = "11"; }
        if (e.key === "1") { currentStyle = "Heading 1"; currentFontSize = "20"; }
        if (e.key === "2") { currentStyle = "Heading 2"; currentFontSize = "16"; }
        if (e.key === "3") { currentStyle = "Heading 3"; currentFontSize = "14"; }
      }
      return true;
    }
  };

  const ifrDoc = {
    body: target,
    getSelection: () => ({ rangeCount: 1 }),
    querySelector: () => target,
    execCommand(cmd, _ui, val) {
      if (cmd === "insertText" && typeof val === "string") currentText += val;
      if (cmd === "insertParagraph") {
        paragraphs.push({
          text: currentText,
          style: currentStyle,
          fontSize: currentFontSize,
          bold: boldPressed === "true"
        });
        currentText = "";
        // Simulate Google Docs NOT auto-resetting Heading style on Enter unless explicitly reset to Normal text
      }
      return true;
    }
  };
  const iframe = { contentDocument: ifrDoc, contentWindow: { focus() {} } };

  globalThis.window = globalThis;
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
    getElementById(id) {
      if (id === "headingStyleSelect") return headingSelectBtn;
      if (id === "boldButton") return boldBtn;
      if (id === "fontSizeInputElement") return fontInput;
      return null;
    },
    querySelector(sel) {
      if (sel.includes("texteventtarget")) return iframe;
      if (sel.includes("headingStyleSelect")) return headingSelectBtn;
      if (sel.includes("boldButton")) return boldBtn;
      if (sel.includes("fontSizeInputElement")) return fontInput;
      return null;
    },
    querySelectorAll(sel) {
      if (sel.includes("menuitem")) {
        if (menuState === "main") return styleItems;
        if (menuState === "sub") return [...styleItems, applySubItem];
      }
      return [];
    }
  };

  return {
    paragraphs,
    getCurrentText: () => currentText,
    getCurrentStyle: () => currentStyle,
    getCurrentFontSize: () => currentFontSize
  };
}

test("AutoTyper applies native Docs Title/Heading 1-3 styles and isolates Normal text paragraphs without merging", async () => {
  const env = createDocsStyleEnv();

  delete globalThis.AutoTyper;
  delete globalThis.CursorNavigator;
  delete globalThis.GTyipeCursorNavigator;
  delete globalThis.GTyipeEditorBridge;
  delete globalThis.GTyipeDraftParser;
  delete globalThis.GTyipeKeystrokeEngine;
  delete globalThis.GTyipeToolbarFormatter;
  delete require.cache[require.resolve("../src/content/typer/toolbar_formatter.js")];
  delete require.cache[require.resolve("../src/content/auto_typer.js")];

  require("../src/content/typer/editor_bridge.js");
  require("../src/content/typer/draft_parser.js");
  require("../src/content/typer/keystroke_engine.js");
  require("../src/content/typer/toolbar_formatter.js");
  require("../src/content/typer/cursor_navigator.js");
  require("../src/content/auto_typer.js");

  const draft = [
    "PEMANFAATAN AI DALAM SIKLUS AKUNTANSI",
    "",
    "BAB I PENDAHULUAN",
    "",
    "1.1 Latar Belakang",
    "",
    "Perkembangan teknologi mempermudah siswa mencatat transaksi akuntansi.",
    "",
    "1.1.1 Fokus Kajian",
    "",
    "Kajian difokuskan pada siklus perusahaan jasa."
  ].join("\n");

  const ok = await globalThis.AutoTyper.typeDraft(draft);
  assert.equal(ok, true);

  const allParas = [
    ...env.paragraphs,
    ...(env.getCurrentText() ? [{ text: env.getCurrentText(), style: env.getCurrentStyle(), fontSize: env.getCurrentFontSize() }] : [])
  ];

  const docTitle = allParas.find((p) => p.text.includes("PEMANFAATAN AI"));
  assert.ok(docTitle);
  assert.equal(docTitle.style, "Title");
  assert.equal(docTitle.fontSize, "16");

  const bab1 = allParas.find((p) => p.text.includes("BAB I PENDAHULUAN"));
  assert.ok(bab1);
  assert.equal(bab1.style, "Heading 1");
  assert.equal(bab1.fontSize, "14");

  const sub11 = allParas.find((p) => p.text.includes("1.1 Latar Belakang"));
  assert.ok(sub11);
  assert.equal(sub11.style, "Heading 2");
  assert.equal(sub11.fontSize, "12");

  const sub111 = allParas.find((p) => p.text.includes("1.1.1 Fokus Kajian"));
  assert.ok(sub111);
  assert.equal(sub111.style, "Heading 3");
  assert.equal(sub111.fontSize, "12");

  const body1 = allParas.find((p) => p.text.includes("Perkembangan teknologi"));
  assert.ok(body1);
  assert.equal(body1.style, "Normal text", "Body paragraph after Heading 2 MUST be Normal text, never merged into Heading!");
  assert.equal(body1.fontSize, "12");
  assert.equal(body1.bold, false);

  const body2 = allParas.find((p) => p.text.includes("Kajian difokuskan"));
  assert.ok(body2);
  assert.equal(body2.style, "Normal text", "Body paragraph after Heading 3 MUST be Normal text!");
  assert.equal(body2.fontSize, "12");
});
