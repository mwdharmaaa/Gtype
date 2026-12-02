"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

test("ToolbarFormatter handles bold state, direct font size input, step shortcuts, alignment, and heading keys", async () => {
  const keyEvents = [];
  let boldPressed = "false";
  let fontInputVal = "11";
  let alignJChecked = false;

  const target = {
    isConnected: true,
    focus() {},
    dispatchEvent(e) {
      keyEvents.push({ key: e.key, ctrlKey: Boolean(e.ctrlKey), shiftKey: Boolean(e.shiftKey), altKey: Boolean(e.altKey) });
      return true;
    }
  };
  const boldBtn = {
    getAttribute: (a) => (a === "aria-pressed" ? boldPressed : null),
    classList: { contains: () => false },
    dispatchEvent(e) {
      if (e.type === "click") boldPressed = boldPressed === "true" ? "false" : "true";
      return true;
    }
  };
  const fontInput = {
    value: fontInputVal,
    style: { display: "block", visibility: "visible" },
    getAttribute: () => fontInputVal,
    focus() {},
    select() {},
    dispatchEvent(e) {
      if (e.type === "change") fontInputVal = this.value;
      return true;
    }
  };
  const alignCenterBtn = {
    getAttribute: () => (alignJChecked ? "true" : "false"),
    classList: { contains: () => false },
    getBoundingClientRect: () => ({ left: 10, top: 10, width: 20, height: 20 }),
    dispatchEvent(e) {
      if (e.type === "click") alignJChecked = true;
      return true;
    }
  };

  globalThis.window = globalThis;
  globalThis.Event = class { constructor(t, o = {}) { this.type = t; Object.assign(this, o); } };
  globalThis.KeyboardEvent = class extends globalThis.Event {};
  globalThis.MouseEvent = class extends globalThis.Event {};
  globalThis.PointerEvent = class extends globalThis.Event {};
  globalThis.getComputedStyle = (el) => el?.style || { display: "block", visibility: "visible" };
  globalThis.document = {
    activeElement: target,
    body: target,
    getElementById: (id) => {
      if (id === "boldButton") return boldBtn;
      if (id === "fontSizeInputElement") return fontInput;
      if (id === "alignCenter") return alignCenterBtn;
      return null;
    },
    querySelector: (sel) => {
      if (sel.includes("alignCenter")) return alignCenterBtn;
      if (sel.includes("contenteditable")) return target;
      return null;
    },
    querySelectorAll: () => []
  };

  delete globalThis.GTyipeToolbarFormatter;
  delete require.cache[require.resolve("../src/content/typer/toolbar_formatter.js")];
  const fmt = require("../src/content/typer/toolbar_formatter.js");

  const state = {};
  await fmt.setBold(true, target, null, state);
  assert.equal(boldPressed, "true");
  assert.equal(state.currentBold, true);

  await fmt.changeFontSize(14, target, null, state);
  assert.equal(fontInputVal, "14");
  assert.equal(state.currentFontSize, 14);

  fmt.applyAlignment("center", target, null, state);
  assert.equal(alignJChecked, true);
  assert.equal(state.currentAlign, "center");

  fmt.applyHeading(2, target);
  assert.ok(keyEvents.some((k) => k.key === "2" && k.ctrlKey && k.altKey));
});

test("ToolbarFormatter skips heading dropdown click after Ctrl+Alt shortcut settles and ignores hidden ancestor .goog-menu items", async () => {
  let headingClicks = 0;
  let hiddenItemClicked = false;
  let styleLabel = "Teks normal";
  const escEvents = [];

  const hiddenMenuParent = {
    style: { display: "none", visibility: "visible", opacity: "1" },
    getAttribute: () => null,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 0, height: 0 }),
    parentElement: null
  };
  const hiddenMenuItem = {
    textContent: "Judul 1",
    style: { display: "block", visibility: "visible", opacity: "1" },
    parentElement: hiddenMenuParent,
    closest: (sel) => (sel.includes(".goog-menu") ? hiddenMenuParent : null),
    getAttribute: () => null,
    getBoundingClientRect: () => ({ left: 10, top: 10, width: 120, height: 24 }),
    dispatchEvent() { hiddenItemClicked = true; }
  };
  const strayNavMenu = {
    textContent: "Pindah ke tajuk berikutnya Ctrl+Alt+N Ctrl+Alt+H Pindah ke tajuk sebelumnya Ctrl+Alt+P Ctrl+Alt+H",
    style: { display: "block", visibility: "visible" },
    getBoundingClientRect: () => ({ left: 12, top: 8, width: 280, height: 52 }),
    getAttribute: () => null,
    closest: () => null
  };

  const headingSelectBtn = {
    id: "headingStyleSelect",
    get textContent() { return styleLabel; },
    getAttribute: () => styleLabel,
    dispatchEvent() { headingClicks++; },
    focus() {}
  };

  const target = {
    isConnected: true,
    focus() {},
    dispatchEvent(e) {
      if (e.type === "keydown" && e.ctrlKey && e.altKey && e.key === "1") {
        setTimeout(() => { styleLabel = "Judul 1"; }, 8);
      }
      if (e.key === "Escape") escEvents.push(e);
    }
  };

  globalThis.window = globalThis;
  globalThis.KeyboardEvent = function (type, opts = {}) { return { type, ...opts }; };
  globalThis.MouseEvent = function (type, opts = {}) { return { type, ...opts }; };
  globalThis.PointerEvent = function (type, opts = {}) { return { type, ...opts }; };
  globalThis.getComputedStyle = (el) => el.style || { display: "block", visibility: "visible", opacity: "1" };
  globalThis.document = {
    getElementById: (id) => (id === "headingStyleSelect" ? headingSelectBtn : null),
    querySelector: (sel) => (sel.includes("headingStyleSelect") ? headingSelectBtn : null),
    querySelectorAll: (sel) => {
      if (sel.includes(".goog-menuitem")) return [hiddenMenuItem];
      if (sel.includes(".goog-menu")) return [hiddenMenuParent, strayNavMenu];
      return [];
    },
    dispatchEvent(e) {
      if (e.key === "Escape") escEvents.push(e);
    }
  };
  globalThis.GTyipeEditorBridge = { getEditorTarget: () => target, getEditorIframe: () => null, focusEditor() {} };

  delete globalThis.GTyipeToolbarFormatter;
  delete require.cache[require.resolve("../src/content/typer/toolbar_formatter.js")];
  const fmt = require("../src/content/typer/toolbar_formatter.js");

  await fmt.applyParagraphStyle(1, target, null, {});
  assert.equal(headingClicks, 0, "Should wait briefly for Ctrl+Alt+1 label update without opening dropdown");
  assert.equal(hiddenItemClicked, false, "Must never click items inside a hidden ancestor .goog-menu");

  // Also test direct dismissal of stray 'Pindah ke tajuk' menu
  assert.equal(typeof fmt.dismissStrayHeadingMenus, "function");
  fmt.dismissStrayHeadingMenus();
  assert.equal(strayNavMenu.style.display, "none");
  assert.ok(escEvents.length >= 1);
});
