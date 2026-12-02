"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

test("AutoTyper strips duplicate list prefixes when Google Docs auto-continues numbered or bulleted lists and exits list before headings", async () => {
  const typedLines = [];
  let currentLine = "";
  let listMode = null; // null | "numbered" | "bullet"

  const makeListBtn = (id, modeName) => ({
    id,
    classList: { contains: () => false },
    getAttribute(attr) {
      if (attr === "aria-pressed") return listMode === modeName ? "true" : "false";
      return null;
    },
    getBoundingClientRect: () => ({ left: 10, top: 10, width: 20, height: 20 }),
    dispatchEvent(e) {
      if (e.type === "click" && listMode === modeName) {
        listMode = null;
      }
      return true;
    },
    click() {
      if (listMode === modeName) listMode = null;
    }
  });

  const numberedBtn = makeListBtn("numberedListButton", "numbered");
  const bulletBtn = makeListBtn("bulletedListButton", "bullet");

  const target = {
    isConnected: true,
    focus() {},
    blur() {},
    dispatchEvent() { return true; }
  };

  const ifrDoc = {
    body: target,
    getSelection: () => ({ rangeCount: 1 }),
    querySelector: () => target,
    execCommand(cmd, _ui, val) {
      if (cmd === "insertText" && typeof val === "string") {
        currentLine += val;
        if (listMode === null && /^1\.\s+$/.test(currentLine)) {
          listMode = "numbered";
        } else if (listMode === null && /^-\s+$/.test(currentLine)) {
          listMode = "bullet";
        }
        return true;
      }
      if (cmd === "insertParagraph") {
        const rendered = listMode === "numbered" && typedLines.length > 0 && !/^\d+\./.test(currentLine)
          ? `[auto-num] ${currentLine}`
          : (listMode === "bullet" && !/^[-*•]/.test(currentLine) ? `[auto-bul] ${currentLine}` : currentLine);
        typedLines.push(rendered);
        currentLine = "";
        return true;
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
  globalThis.getComputedStyle = () => ({ display: "block", visibility: "visible" });
  globalThis.document = {
    activeElement: target,
    body: target,
    execCommand: () => true,
    getElementById(id) {
      if (id === "numberedListButton") return numberedBtn;
      if (id === "bulletedListButton") return bulletBtn;
      return null;
    },
    querySelector(sel) {
      if (sel.includes("texteventtarget")) return iframe;
      if (sel.includes("numberedListButton")) return numberedBtn;
      if (sel.includes("bulletedListButton")) return bulletBtn;
      return null;
    },
    querySelectorAll: () => []
  };

  delete globalThis.AutoTyper;
  delete globalThis.CursorNavigator;
  delete globalThis.GTyipeCursorNavigator;
  delete globalThis.GTyipeEditorBridge;
  delete globalThis.GTyipeDraftParser;
  delete globalThis.GTyipeKeystrokeEngine;
  delete globalThis.GTyipeToolbarFormatter;
  delete require.cache[require.resolve("../src/content/typer/toolbar_formatter.js")];
  delete require.cache[require.resolve("../src/content/typer/draft_parser.js")];
  delete require.cache[require.resolve("../src/content/auto_typer.js")];

  require("../src/content/typer/editor_bridge.js");
  require("../src/content/typer/draft_parser.js");
  require("../src/content/typer/keystroke_engine.js");
  require("../src/content/typer/toolbar_formatter.js");
  require("../src/content/typer/cursor_navigator.js");
  require("../src/content/auto_typer.js");

  const draft = [
    "1.3 Pembatasan Masalah",
    "",
    "1. Fokus kajian pada data kependudukan.",
    "2. Pengamatan dilakukan satu semester.",
    "3. Kurun waktu tiga bulan terakhir.",
    "",
    "1.4 Rumusan Masalah",
    "",
    "- Poin pertama",
    "- Poin kedua"
  ].join("\n");

  const ok = await globalThis.AutoTyper.typeDraft(draft);
  assert.equal(ok, true);

  assert.equal(typedLines.includes("1. Fokus kajian pada data kependudukan."), true);
  assert.equal(typedLines.some((l) => l.includes("2. Pengamatan")), false, `Must NOT double type '2. ' when Docs auto-list is active: ${JSON.stringify(typedLines)}`);
  assert.equal(typedLines.some((l) => l.includes("3. Kurun waktu")), false, `Must NOT double type '3. ' when Docs auto-list is active: ${JSON.stringify(typedLines)}`);
  assert.equal(typedLines.includes("[auto-num] Pengamatan dilakukan satu semester."), true);
  assert.equal(typedLines.includes("[auto-num] Kurun waktu tiga bulan terakhir."), true);
  assert.equal(typedLines.includes("1.4 Rumusan Masalah"), true);
  assert.equal(typedLines.includes("- Poin pertama"), true);
  const allTyped = [...typedLines, ...(currentLine ? [`${listMode === "bullet" ? "[auto-bul] " : ""}${currentLine}`] : [])];
  assert.equal(allTyped.includes("[auto-bul] Poin kedua"), true);
  assert.equal(currentLine, "Poin kedua", "Final list item must NOT append trailing Enter that spawns an empty dangling bullet/number line");
});

test("AutoTyper does not leave a dangling empty '3. ' item after a 2-item numbered list at end of draft", async () => {
  const lines = [];
  let currentLine = "";
  let listMode = null;
  let danglingEmptyNumberedLine = false;

  const numberedBtn = {
    id: "numberedListButton",
    classList: { contains: () => false },
    getAttribute: (a) => (a === "aria-pressed" ? (listMode === "numbered" ? "true" : "false") : null),
    getBoundingClientRect: () => ({ left: 10, top: 10, width: 20, height: 20 }),
    dispatchEvent(e) { if (e.type === "click") listMode = null; return true; },
    click() { listMode = null; }
  };

  const target = { isConnected: true, focus() {}, blur() {}, dispatchEvent() { return true; } };
  const ifrDoc = {
    body: target,
    getSelection: () => ({ rangeCount: 1 }),
    querySelector: () => target,
    execCommand(cmd, _ui, val) {
      if (cmd === "insertText" && typeof val === "string") {
        currentLine += val;
        danglingEmptyNumberedLine = false;
        if (listMode === null && /^1\.\s+$/.test(currentLine)) listMode = "numbered";
        return true;
      }
      if (cmd === "insertParagraph") {
        lines.push(currentLine);
        currentLine = "";
        danglingEmptyNumberedLine = listMode === "numbered";
        return true;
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
  globalThis.getComputedStyle = () => ({ display: "block", visibility: "visible" });
  globalThis.document = {
    activeElement: target,
    body: target,
    execCommand: () => true,
    getElementById: (id) => (id === "numberedListButton" ? numberedBtn : null),
    querySelector: (sel) => (sel.includes("texteventtarget") ? iframe : (sel.includes("numberedListButton") ? numberedBtn : null)),
    querySelectorAll: () => []
  };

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
    "1. Manfaat Teoretis: Menambah literatur manajemen strategis.",
    "2. Manfaat Praktis: Meningkatkan efisiensi operasional."
  ].join("\n");

  const ok = await globalThis.AutoTyper.typeDraft(draft);
  assert.equal(ok, true);
  assert.equal(danglingEmptyNumberedLine, false, "Must NOT leave a dangling empty '3. ' item after final item 2");
  assert.equal(lines[0], "1. Manfaat Teoretis: Menambah literatur manajemen strategis.");
  assert.equal(currentLine, "Manfaat Praktis: Meningkatkan efisiensi operasional.");
});
