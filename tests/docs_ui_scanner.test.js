"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

test("DocsUiScanner checks visibility, resolves text/has-text selectors, and caps UI snapshot to 60 items", async () => {
  const hidden = { isConnected: true, style: { display: "none" }, getAttribute: () => null };
  const ariaHidden = { isConnected: true, style: {}, getAttribute: (a) => (a === "aria-hidden" ? "true" : null) };
  const visibleBtn = {
    id: "btn-apply",
    tagName: "BUTTON",
    isConnected: true,
    style: { display: "block" },
    textContent: "Terapkan",
    getAttribute: (a) => (a === "role" ? "button" : null),
    getBoundingClientRect: () => ({ width: 50, height: 24 })
  };

  const manyItems = Array.from({ length: 75 }, (_, i) => ({
    id: `item-${i}`,
    tagName: "DIV",
    isConnected: true,
    style: { display: "block" },
    textContent: `Action ${i}`,
    getAttribute: (a) => (a === "role" ? "menuitem" : null),
    getBoundingClientRect: () => ({ width: 40, height: 20 })
  }));

  globalThis.window = { location: { href: "https://docs.google.com/document/d/abc/edit" } };
  globalThis.getComputedStyle = (el) => el.style || { display: "block" };
  globalThis.document = {
    title: "Koi Paper - Google Docs",
    getElementById: (id) => (id === "btn-apply" ? visibleBtn : null),
    querySelector: () => null,
    querySelectorAll: (sel) => {
      if (sel.includes("#docs-menubar")) return [hidden, ariaHidden, visibleBtn, ...manyItems];
      if (sel.includes("button")) return [visibleBtn];
      return [];
    }
  };

  delete globalThis.GTyipeDocsUiScanner;
  delete require.cache[require.resolve("../src/content/ui/docs_ui_scanner.js")];
  const scanner = require("../src/content/ui/docs_ui_scanner.js");

  assert.equal(scanner.isElementVisible(hidden), false);
  assert.equal(scanner.isElementVisible(ariaHidden), false);
  assert.equal(scanner.isElementVisible(visibleBtn), true);

  assert.equal(scanner.findByText(/terapkan/i), visibleBtn);
  assert.equal(await scanner.findUiElement("text=Terapkan", 0), visibleBtn);
  assert.equal(await scanner.findUiElement("button:has-text('Terapkan')", 0), visibleBtn);
  assert.equal(await scanner.findUiElement("#btn-apply", 0), visibleBtn);

  const state = scanner.scanDocsUiState();
  assert.equal(state.elements.length, 60, "scanDocsUiState must cap reported controls to 60");
  assert.equal(state.elements[0].selector, "#btn-apply");
});
