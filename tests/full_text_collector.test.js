import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const collector = require("../src/content/learner/full_text_collector.js");

test("extractModelChunkParagraphs parses embedded DOCS_modelChunk scripts into paragraphs", () => {
  const fakeDoc = {
    querySelectorAll: (sel) => {
      if (sel === "script") {
        return [
          { textContent: "var x = 1;" },
          {
            textContent:
              'DOCS_modelChunk = [{"ty":"is","ibi":1,"s":"BAB I PENDAHULUAN\\n\\nLatar belakang masalah penelitian ini.\\nBAB II TINJAUAN PUSTAKA\\nTeori dasar kajian."}];'
          }
        ];
      }
      return [];
    }
  };

  const paras = collector.extractModelChunkParagraphs(fakeDoc);
  assert.deepEqual(paras, [
    "BAB I PENDAHULUAN",
    "Latar belakang masalah penelitian ini.",
    "BAB II TINJAUAN PUSTAKA",
    "Teori dasar kajian."
  ]);
});

test("hasUnrenderedCanvasPages detects multi-page Canvas docs with unmounted off-screen pages", () => {
  const pageWithTiles = {
    querySelectorAll: (sel) => (sel.includes("[aria-label]") ? [{ getAttribute: () => "BAB I" }] : [])
  };
  const blankPage = {
    querySelectorAll: () => []
  };
  const docPartial = {
    querySelectorAll: (sel) => {
      if (sel.includes("kix-paragraphrenderer")) return [];
      if (sel.includes("kix-page-paginated")) return [pageWithTiles, blankPage];
      return [];
    }
  };
  assert.equal(collector.hasUnrenderedCanvasPages(docPartial), true);

  const docRendered = {
    querySelectorAll: (sel) => {
      if (sel.includes("kix-paragraphrenderer")) return [];
      if (sel.includes("kix-page-paginated")) return [pageWithTiles, pageWithTiles];
      return [];
    }
  };
  assert.equal(collector.hasUnrenderedCanvasPages(docRendered), false);
});

test("sweepCanvasPagesAsync walks virtual scroll positions to collect all chapters and restores scrollTop", async () => {
  const pageDataByWindow = {
    0: ["BAB I PENDAHULUAN", "Paragraf pembuka bab satu."],
    800: ["BAB II TINJAUAN PUSTAKA", "Teori penelitian terdahulu."],
    1600: ["BAB III METODOLOGI", "Desain penelitian kuantitatif."]
  };

  const editor = {
    scrollTop: 120,
    scrollHeight: 2400,
    clientHeight: 900
  };

  const pageEls = [
    { offsetTop: 0, querySelectorAll: () => [{ getAttribute: () => "BAB I PENDAHULUAN" }] },
    { offsetTop: 850, querySelectorAll: () => [] },
    { offsetTop: 1700, querySelectorAll: () => [] }
  ];

  const fakeDoc = {
    querySelector: (sel) => (sel.includes("kix-appview-editor") ? editor : null),
    querySelectorAll: (sel) => {
      if (sel.includes("kix-page-paginated")) return pageEls;
      if (sel.includes("kix-canvas-tile-content")) {
        const key = editor.scrollTop < 600 ? 0 : editor.scrollTop < 1400 ? 800 : 1600;
        return pageDataByWindow[key].map((txt) => ({
          getAttribute: () => txt,
          closest: () => null
        }));
      }
      return [];
    }
  };

  const merged = await collector.sweepCanvasPagesAsync(fakeDoc, {
    stepWaitMs: 5,
    isHeaderOrFooter: () => false
  });

  assert.equal(editor.scrollTop, 120, "Original scrollTop must be restored after scanning");
  assert.ok(merged.includes("BAB I PENDAHULUAN"));
  assert.ok(merged.includes("BAB II TINJAUAN PUSTAKA"));
  assert.ok(merged.includes("BAB III METODOLOGI"));
});

test("isWholeDocumentPrompt recognizes whole-doc humanize, paraphrase, and audit intents", () => {
  assert.equal(collector.isWholeDocumentPrompt("Tulis ulang seluruh isi naskah agar alami", ""), true);
  assert.equal(collector.isWholeDocumentPrompt("Humanize / Anti-Slop", ""), true);
  assert.equal(collector.isWholeDocumentPrompt("ini kok cuma bab 1? perbaiki keseluruhan", ""), true);
  assert.equal(collector.isWholeDocumentPrompt("Perbaiki bagian ini", "Teks yang diseleksi user"), false);
  assert.equal(collector.isWholeDocumentPrompt("Buatkan BAB II saja", ""), false);
  assert.equal(collector.shouldScanDocumentForChat("sesuai isinya, jadi daftar pustakanya cuma 2?", "", true), true);
  assert.equal(collector.shouldScanDocumentForChat("sesuai isinya?", "blok teks", true), false);
  assert.equal(collector.shouldScanDocumentForChat("halo", "", false), false);
});
