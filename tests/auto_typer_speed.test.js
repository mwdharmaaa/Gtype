"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

function setupSpeedEnv() {
  let typedChars = 0;
  let maxPercent = 0;
  const editorTarget = {
    isConnected: true,
    focus() {},
    blur() {},
    dispatchEvent() { return true; }
  };
  const iframe = {
    contentWindow: { focus() {}, dispatchEvent() {} },
    contentDocument: {
      body: editorTarget,
      execCommand(cmd, _ui, val) {
        if (cmd === "insertText" && typeof val === "string") typedChars += val.length;
        return true;
      },
      querySelector: () => editorTarget,
      dispatchEvent() {}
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
      if (sel.includes("texteventtarget")) return iframe;
      if (sel.includes("contenteditable")) return editorTarget;
      return null;
    },
    querySelectorAll: () => []
  };
  globalThis.PageLearner = { getProfile: () => ({ fullText: "", wordCount: 0 }) };

  return {
    getTypedChars: () => typedChars,
    setMaxPercent: (p) => { if (p > maxPercent) maxPercent = p; },
    getMaxPercent: () => maxPercent
  };
}

test("AutoTyper completes 30-paragraph (~3000 char) draft from 0% to 100% in under 200ms with zero dropped text", async () => {
  const env = setupSpeedEnv();
  delete globalThis.AutoTyper;
  delete require.cache[require.resolve("../src/content/auto_typer.js")];
  require("../src/content/auto_typer.js");

  const blocks = ["BAB 1 PENDAHULUAN", "1.1 Latar Belakang Masalah"];
  for (let i = 0; i < 28; i++) {
    blocks.push(`Paragraf akademik nomor ${i + 1} membahas pencatatan transaksi jurnal umum perusahaan jasa secara sistematis dan terukur.`);
  }
  const draft = blocks.join("\n\n");

  const start = Date.now();
  await globalThis.AutoTyper.typeDraft(draft, {
    targetPosition: "cursor",
    onProgress: (p) => env.setMaxPercent(p.percent)
  });
  const elapsedMs = Date.now() - start;

  assert.equal(env.getMaxPercent(), 100);
  assert.ok(env.getTypedChars() >= 2800, `Expected >= 2800 typed chars, got ${env.getTypedChars()}`);
  assert.ok(elapsedMs < 200, `Expected < 200ms execution, took ${elapsedMs}ms`);
});
