"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

test("TypographyFormatter handles line spacing, right align, italic/underline, indentation, clear formatting, and menuSearch fallback", async () => {
  const events = [];
  let lineMenuOpen = false;

  const editorTarget = {
    isConnected: true,
    focus() {},
    dispatchEvent(e) {
      if (e.type === "keydown") events.push(`${e.ctrlKey ? "Ctrl+" : ""}${e.altKey ? "Alt+" : ""}${e.shiftKey ? "Shift+" : ""}${e.key}`);
      return true;
    }
  };
  const lineBtn = {
    getBoundingClientRect: () => ({ left: 10, top: 10, width: 20, height: 20 }),
    dispatchEvent(e) {
      if (e.type === "click") lineMenuOpen = true;
      return true;
    }
  };
  const spacing15 = {
    textContent: "1,5",
    getAttribute: () => null,
    getBoundingClientRect: () => ({ left: 10, top: 30, width: 40, height: 20 }),
    dispatchEvent(e) {
      if (e.type === "click") {
        events.push("clicked-1.5");
        lineMenuOpen = false;
      }
      return true;
    }
  };
  const italicBtn = {
    getAttribute: () => "false",
    classList: { contains: () => false },
    getBoundingClientRect: () => ({ left: 50, top: 10, width: 20, height: 20 }),
    dispatchEvent(e) {
      if (e.type === "click") events.push("clicked-italic");
      return true;
    }
  };

  globalThis.window = globalThis;
  globalThis.Event = class { constructor(t, o = {}) { this.type = t; Object.assign(this, o); } };
  globalThis.KeyboardEvent = class extends globalThis.Event {};
  globalThis.MouseEvent = class extends globalThis.Event {};
  globalThis.PointerEvent = class extends globalThis.Event {};
  globalThis.getComputedStyle = () => ({ display: "block", visibility: "visible" });
  globalThis.AutoTyper = { getEditorTarget: () => editorTarget, getEditorIframe: () => null, focusEditor: () => {} };
  globalThis.GTyipeDocsUiDriver = { searchMenuAndRun: async (q) => ({ success: q === "Georgia" }) };
  globalThis.document = {
    activeElement: editorTarget,
    body: editorTarget,
    getElementById: (id) => {
      if (id === "lineSpacingMenuButton") return lineBtn;
      if (id === "italicButton") return italicBtn;
      return null;
    },
    querySelector: (sel) => (sel.includes("lineSpacingMenuButton") ? lineBtn : (sel.includes("italicButton") ? italicBtn : null)),
    querySelectorAll: (sel) => (sel.includes("menuitem") && lineMenuOpen ? [spacing15] : [])
  };

  delete globalThis.GTyipeDomHelpers;
  delete globalThis.GTyipeTypographyFormatter;
  delete require.cache[require.resolve("../src/content/format/docs_dom_helpers.js")];
  delete require.cache[require.resolve("../src/content/format/typography_formatter.js")];
  require("../src/content/format/docs_dom_helpers.js");
  require("../src/content/format/typography_formatter.js");

  const typo = globalThis.GTyipeTypographyFormatter;
  assert.equal((await typo.setFontFamily({ fontFamily: "Georgia", scope: "selection" })).method, "menu_search");
  assert.equal((await typo.setLineSpacing({ lineSpacing: 1.5, scope: "selection" })).success, true);
  assert.ok(events.includes("clicked-1.5"));

  await typo.setAlignment({ alignment: "right", scope: "selection" });
  assert.ok(events.includes("Ctrl+Shift+R"));

  await typo.setTextStyle({ italic: true, underline: true, strikethrough: true, scope: "selection" });
  assert.ok(events.includes("clicked-italic"));
  assert.ok(events.includes("Ctrl+u"));
  assert.ok(events.includes("Alt+Shift+5"));

  await typo.setIndentation({ mode: "increase" });
  await typo.setIndentation({ mode: "decrease" });
  assert.ok(events.includes("Ctrl+]"));
  assert.ok(events.includes("Ctrl+["));

  await typo.clearFormatting({ scope: "selection" });
  assert.ok(events.includes("Ctrl+\\"));
});
