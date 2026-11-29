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
