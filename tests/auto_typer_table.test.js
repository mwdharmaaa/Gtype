"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

function createStubTarget() {
  const listeners = {};
  return {
    tagName: "DIV",
    isConnected: true,
    innerText: "",
    textContent: "",
    style: {},
    _events: [],
    getAttribute() { return null; },
    addEventListener(t, fn) { (listeners[t] = listeners[t] || []).push(fn); },
    dispatchEvent(e) {
      this._events.push(e.type + (e.key ? `:${e.key}` : ""));
      (listeners[e.type] || []).forEach((fn) => fn(e));
      return true;
    },
    focus() {},
    getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 20 }; }
  };
}

test("AutoTyper parses Markdown tables and delegates them to GTyipeStructureInserter.insertTable during runDraftLoop", async () => {
  const target = createStubTarget();
  const typedTextCalls = [];
  const insertedTables = [];

  globalThis.window = globalThis;
  globalThis.Event = class { constructor(type, opts = {}) { this.type = type; Object.assign(this, opts); } };
  globalThis.KeyboardEvent = class extends globalThis.Event {};
  globalThis.InputEvent = class extends globalThis.Event {};
  globalThis.MouseEvent = class extends globalThis.Event {};
  globalThis.PointerEvent = class extends globalThis.Event {};
  globalThis.document = {
    activeElement: target,
    body: target,
    execCommand: () => true,
    querySelector: (sel) => (sel.includes("contenteditable") ? target : null),
    querySelectorAll: () => [],
    getElementById: () => null
  };
  globalThis.GTyipeStructureInserter = {
    insertTable: async (payload) => {
      insertedTables.push(payload);
      return { success: true };
    }
  };

  require("../src/content/auto_typer.js");
  const AutoTyper = globalThis.AutoTyper;

  assert.equal(typeof AutoTyper.parseMarkdownTable, "function");
  const parsed = AutoTyper.parseMarkdownTable([
    "| No | Aspek | Hasil |",
    "| :--- | :---: | ---: |",
    "| 1 | Kinerja | Stabil |",
    "| 2 | Kecepatan | 40ms |"
  ].join("\n"));

  assert.equal(parsed.rows, 3);
  assert.equal(parsed.cols, 3);
  assert.deepEqual(parsed.headers, ["No", "Aspek", "Hasil"]);
  assert.deepEqual(parsed.data, [["1", "Kinerja", "Stabil"], ["2", "Kecepatan", "40ms"]]);

  const origTypeText = AutoTyper.typeText;
  AutoTyper.typeText = async (txt) => {
    typedTextCalls.push(txt);
    return true;
  };
  AutoTyper.changeFontSize = async () => true;
  AutoTyper.setBold = async () => true;
  AutoTyper.applyAlignment = () => true;
  AutoTyper.insertNewline = () => true;
  AutoTyper.insertTab = () => true;
  AutoTyper.calibrateTo12 = async () => true;

  const sampleDraft = [
    "Tabel 1.1 Ringkasan Evaluasi",
    "",
    "| No | Aspek | Hasil |",
    "| --- | --- | --- |",
    "| 1 | Kinerja | Stabil |",
    "",
    "Paragraf penjelasan setelah tabel selesai disisipkan."
  ].join("\n");

  let done = false;
  await AutoTyper.typeDraft(sampleDraft, { onComplete: () => { done = true; } });
  AutoTyper.typeText = origTypeText;

  assert.equal(done, true);
  assert.equal(insertedTables.length, 1);
  assert.equal(insertedTables[0].rows, 2);
  assert.equal(insertedTables[0].cols, 3);
  assert.deepEqual(insertedTables[0].headers, ["No", "Aspek", "Hasil"]);
  assert.deepEqual(insertedTables[0].data, [["1", "Kinerja", "Stabil"]]);
  assert.ok(typedTextCalls.some((t) => t.includes("Ringkasan Evaluasi")));
  assert.ok(typedTextCalls.some((t) => t.includes("Paragraf penjelasan setelah tabel")));
  assert.equal(typedTextCalls.some((t) => t.includes("| --- |")), false);

  const bigRows = Array.from({ length: 25 }, (_, r) => `| ${Array.from({ length: 14 }, (__, c) => `r${r}c${c}`).join(" | ")} |`);
  const bigTableMd = [
    `| ${Array.from({ length: 14 }, (_, c) => `H${c}`).join(" | ")} |`,
    `| ${Array.from({ length: 14 }, () => "---").join(" | ")} |`,
    ...bigRows
  ].join("\n");
  const capped = AutoTyper.parseMarkdownTable(bigTableMd);
  assert.equal(capped.rows, 20, "parseMarkdownTable must cap rows at 20");
  assert.equal(capped.cols, 12, "parseMarkdownTable must cap cols at 12");
  assert.equal(capped.headers.length, 12);
  assert.equal(capped.data.length, 19);

  // Real-world Gemini output without outer '|' pipes and without '---' separator line
  const unpipedDraft = [
    "Tabel 2.1 Klasifikasi Varietas Utama dan Kisaran Nilai Ekonomis Ikan Koi",
    "Varietas Koi | Pola Warna Utama | Kisaran Harga Pasar",
    "Kohaku | Putih dan Merah | Rp 500.000 - Rp 5.000.000",
    "Sanke | Putih, Merah, dan Hitam | Rp 750.000 - Rp 7.500.000",
    "Showa | Hitam dengan Bercak Merah dan Putih | Rp 1.000.000 - Rp 10.000.000",
    "",
    "Paragraf penutup bab dua."
  ].join("\n");

  insertedTables.length = 0;
  typedTextCalls.length = 0;
  await AutoTyper.typeDraft(unpipedDraft);
  assert.equal(insertedTables.length, 1, "Unpiped multi-row pipe table must invoke GTyipeStructureInserter.insertTable");
  assert.equal(insertedTables[0].rows, 4);
  assert.equal(insertedTables[0].cols, 3);
  assert.deepEqual(insertedTables[0].headers, ["Varietas Koi", "Pola Warna Utama", "Kisaran Harga Pasar"]);
  assert.equal(insertedTables[0].data[0][0], "Kohaku");
  assert.equal(typedTextCalls.some((t) => t.includes("Kohaku | Putih")), false, "Table rows must not be typed as plain pipe text");
});
