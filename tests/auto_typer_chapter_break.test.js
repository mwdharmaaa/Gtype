"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

function setupAutoTyperEnv(existingTextNodes = []) {
  const listeners = {};
  const events = [];
  const editorTarget = {
    isConnected: true,
    focus() {},
    blur() {},
    addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); },
    dispatchEvent(evt) {
      events.push({
        type: evt.type,
        key: evt.key,
        ctrlKey: Boolean(evt.ctrlKey),
        altKey: Boolean(evt.altKey),
        shiftKey: Boolean(evt.shiftKey),
        data: evt.data
      });
      return true;
    }
  };

  const fontInput = { value: "12", focus() {}, select() {}, dispatchEvent() {}, getAttribute: () => "12" };
  const boldBtn = { getAttribute: () => "false", classList: { contains: () => false }, dispatchEvent() {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 10, height: 10 }) };
  const justifyBtn = { getAttribute: () => "true", classList: { contains: () => true }, dispatchEvent() {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 10, height: 10 }) };

  globalThis.window = globalThis;
  globalThis.Event = class { constructor(type, opts = {}) { this.type = type; Object.assign(this, opts); } };
  globalThis.KeyboardEvent = class extends globalThis.Event {};
  globalThis.InputEvent = class extends globalThis.Event {};
  globalThis.MouseEvent = class extends globalThis.Event {};
  globalThis.PointerEvent = class extends globalThis.Event {};
  globalThis.Node = { ELEMENT_NODE: 1 };
  globalThis.document = {
    activeElement: editorTarget,
    body: editorTarget,
    execCommand: () => true,
    getElementById: (id) => {
      if (id === "fontSizeInputElement") return fontInput;
      if (id === "boldButton") return boldBtn;
      if (id === "alignJustify") return justifyBtn;
      return null;
    },
    querySelector: (sel) => {
      if (sel.includes("texteventtarget")) return null;
      if (sel.includes("contenteditable")) return editorTarget;
      if (sel.includes("kix-lineview-text-block")) return existingTextNodes[0] || null;
      return null;
    },
    querySelectorAll: (sel) => {
      if (sel.includes("kix-paragraphrenderer") || sel.includes("kix-lineview")) return existingTextNodes;
      return [];
    }
  };
  globalThis.PageLearner = {
    getProfile: () => ({
      fullText: existingTextNodes.map((n) => n.textContent).join("\n"),
      wordCount: existingTextNodes.length > 0 ? 50 : 0
    })
  };

  return { events, editorTarget };
}

test("AutoTyper inserts page break before BAB 2 and BAB 3 in a multi-chapter draft, not before BAB 1 on empty doc", async () => {
  const env = setupAutoTyperEnv([]);
  delete globalThis.AutoTyper;
  delete require.cache[require.resolve("../src/content/auto_typer.js")];
  require("../src/content/auto_typer.js");

  const draft = [
    "BAB 1 PENDAHULUAN",
    "",
    "1.1 Latar Belakang",
    "",
    "Paragraf pertama bab satu.",
    "",
    "BAB 2 TINJAUAN PUSTAKA",
    "",
    "2.1 Landasan Teori",
    "",
    "Paragraf pertama bab dua.",
    "",
    "BAB 3 METODOLOGI PENELITIAN",
    "",
    "Paragraf pertama bab tiga."
  ].join("\n");

  let pageBreaks = 0;
  const origBreak = globalThis.AutoTyper.insertPageBreak;
  assert.equal(typeof origBreak, "function", "AutoTyper.insertPageBreak must exist");
  globalThis.AutoTyper.insertPageBreak = function (...args) {
    pageBreaks++;
    return origBreak.apply(this, args);
  };

  await globalThis.AutoTyper.typeDraft(draft, { targetPosition: "cursor" });

  assert.equal(pageBreaks, 2, "Expected page breaks before BAB 2 and BAB 3 only");
  const ctrlEnters = env.events.filter((e) => e.type === "keydown" && e.key === "Enter" && e.ctrlKey);
  assert.equal(ctrlEnters.length, 2);
});

test("AutoTyper inserts page break before BAB 3 when continuing on a document that already has BAB 2 content", async () => {
  const existingNode = {
    textContent: "Akhir dari Bab 2 di halaman 6.",
    scrollIntoView() {},
    getBoundingClientRect: () => ({ left: 10, top: 10, right: 200, width: 190, height: 18 }),
    dispatchEvent() {}
  };
  const env = setupAutoTyperEnv([existingNode]);
  delete globalThis.AutoTyper;
  delete require.cache[require.resolve("../src/content/auto_typer.js")];
  require("../src/content/auto_typer.js");

  let pageBreaks = 0;
  const origBreak = globalThis.AutoTyper.insertPageBreak;
  assert.equal(typeof origBreak, "function", "AutoTyper.insertPageBreak must exist");
  globalThis.AutoTyper.insertPageBreak = function (...args) {
    pageBreaks++;
    return origBreak.apply(this, args);
  };

  await globalThis.AutoTyper.typeDraft("BAB 3 METODOLOGI\n\nParagraf pembuka bab tiga.", {
    targetPosition: "end",
    isContinuation: true
  });

  assert.equal(pageBreaks, 1, "Expected page break before BAB 3 when existing document has content");
  const ctrlEnters = env.events.filter((e) => e.type === "keydown" && e.key === "Enter" && e.ctrlKey);
  assert.equal(ctrlEnters.length, 1);
});
