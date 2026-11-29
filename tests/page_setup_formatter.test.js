"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

test("PageSetupFormatter configures cm margins, landscape orientation, A4 paper size, and handles missing dialog", async () => {
  let menuOpen = false;
  let dialogOpen = false;
  let sizeMenuOpen = false;

  const inputs = ["top", "bottom", "left", "right"].map((dir) => ({
    type: "text",
    name: dir,
    value: "",
    getAttribute: (a) => (a === "aria-label" ? dir : null),
    focus() {},
    select() {},
    dispatchEvent() { return true; }
  }));
  const landscapeRadio = {
    textContent: "Lanskap",
    getAttribute: () => "Lanskap",
    getBoundingClientRect: () => ({ left: 10, top: 10, width: 20, height: 20 }),
    dispatchEvent(e) { if (e.type === "click") this._selected = true; return true; }
  };
  const paperBtn = {
    getBoundingClientRect: () => ({ left: 20, top: 20, width: 40, height: 20 }),
    dispatchEvent(e) { if (e.type === "click") sizeMenuOpen = true; return true; }
  };
  const a4Item = {
    textContent: "A4 (21 cm x 29.7 cm)",
    getAttribute: () => null,
    getBoundingClientRect: () => ({ left: 20, top: 45, width: 80, height: 20 }),
    dispatchEvent(e) { if (e.type === "click") { this._selected = true; sizeMenuOpen = false; } return true; }
  };
  const okBtn = {
    textContent: "Oke",
    getBoundingClientRect: () => ({ left: 80, top: 80, width: 40, height: 20 }),
    dispatchEvent(e) { if (e.type === "click") dialogOpen = false; return true; }
  };
  const fileMenu = {
    getBoundingClientRect: () => ({ left: 5, top: 5, width: 20, height: 20 }),
    dispatchEvent(e) { if (e.type === "click") menuOpen = true; return true; }
  };
  const setupItem = {
    textContent: "Penyiapan halaman",
    getAttribute: () => null,
    getBoundingClientRect: () => ({ left: 5, top: 30, width: 60, height: 20 }),
    dispatchEvent(e) { if (e.type === "click") { menuOpen = false; dialogOpen = true; } return true; }
  };

  const dialog = {
    textContent: "Penyiapan halaman Margin (sentimeter) Potret Lanskap Ukuran kertas Oke Batal",
    style: { display: "block", visibility: "visible" },
    querySelector: (s) => (s.includes("papersize") ? paperBtn : null),
    querySelectorAll: (s) => {
      if (s.includes("radio")) return [landscapeRadio];
      if (s.includes("input")) return inputs;
      if (s.includes("button")) return [okBtn];
      return [];
    }
  };

  globalThis.window = globalThis;
  globalThis.Event = class { constructor(t, o = {}) { this.type = t; Object.assign(this, o); } };
  globalThis.KeyboardEvent = class extends globalThis.Event {};
  globalThis.MouseEvent = class extends globalThis.Event {};
  globalThis.PointerEvent = class extends globalThis.Event {};
  globalThis.getComputedStyle = (el) => el?.style || { display: "block", visibility: "visible" };
  globalThis.AutoTyper = { focusEditor: () => {} };
  globalThis.document = {
    activeElement: null,
    body: { dispatchEvent() {} },
    getElementById: () => null,
    querySelector: (s) => {
      if (s.includes("Berkas")) return fileMenu;
      if (s.includes("dialog")) return dialogOpen ? dialog : null;
      return null;
    },
    querySelectorAll: (s) => {
      if (s.includes("dialog")) return dialogOpen ? [dialog] : [];
      if (s.includes("menuitem")) {
        if (menuOpen) return [setupItem];
        if (sizeMenuOpen) return [a4Item];
      }
      return [];
    }
  };

  delete globalThis.GTyipeDomHelpers;
  delete globalThis.GTyipePageSetupFormatter;
  delete require.cache[require.resolve("../src/content/format/docs_dom_helpers.js")];
  delete require.cache[require.resolve("../src/content/format/page_setup_formatter.js")];
  require("../src/content/format/docs_dom_helpers.js");
  require("../src/content/format/page_setup_formatter.js");

  const res = await globalThis.GTyipePageSetupFormatter.applyPageSetupBatch({
    margins: { topCm: 4, leftCm: 4, bottomCm: 3, rightCm: 3 },
    orientation: "landscape",
    pageSize: "A4"
  });

  assert.equal(res.success, true);
  assert.deepEqual(inputs.map((i) => i.value), ["4", "3", "4", "3"]);
  assert.equal(landscapeRadio._selected, true);
  assert.equal(a4Item._selected, true);
  assert.equal(dialogOpen, false);
});
