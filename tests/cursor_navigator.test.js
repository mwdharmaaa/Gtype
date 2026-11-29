"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

test("CursorNavigator.moveToSection uses outline item when matched and exits Footer bar cleanly via upper body click", async () => {
  const clicked = [];
  let footerBarVisible = true;
  const target = { isConnected: true, focus() {}, dispatchEvent() { return true; } };
  const ifrDoc = { body: target, getSelection: () => ({ rangeCount: 1 }), querySelector: () => target };
  const iframe = { contentDocument: ifrDoc, contentWindow: { focus() {} } };

  const outlineBab2 = {
    textContent: "BAB 2 TINJAUAN PUSTAKA",
    click() { clicked.push("outline-bab2"); }
  };
  const footerBar = {
    textContent: "Footer",
    style: { display: "block", visibility: "visible" },
    getBoundingClientRect: () => ({ left: 200, top: 960, width: 500, height: 20, right: 700, bottom: 980 })
  };
  const pageWrapper = {
    style: { display: "block", visibility: "visible" },
    getBoundingClientRect: () => ({ left: 180, top: 60, width: 800, height: 1050, right: 980, bottom: 1110 }),
    dispatchEvent(e) {
      if (e.type === "click") {
        clicked.push(`page:${Math.round(e.clientY)}`);
        if (e.clientY < 960) footerBarVisible = false;
      }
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
    elementFromPoint: () => pageWrapper,
    querySelector(sel) {
      if (sel.includes("texteventtarget")) return iframe;
      if (sel.includes("docs-headerfooter-bar") && footerBarVisible) return footerBar;
      if (sel.includes("kix-page-content-wrapper")) return pageWrapper;
      return null;
    },
    querySelectorAll(sel) {
      if (sel.includes("docs-navigation")) return [outlineBab2];
      if (sel.includes("docs-headerfooter-bar") && footerBarVisible) return [footerBar];
      if (sel.includes("kix-page-content-wrapper")) return [pageWrapper];
      return [];
    }
  };

  delete globalThis.AutoTyper;
  delete globalThis.GTyipeCursorNavigator;
  delete globalThis.CursorNavigator;
  delete require.cache[require.resolve("../src/content/typer/cursor_navigator.js")];
  const nav = require("../src/content/typer/cursor_navigator.js");

  const exited = await nav.exitHeaderFooterIfActive();
  assert.equal(exited, true);
  assert.equal(footerBarVisible, false, "Footer bar must dismiss via upper body click above footer");
  const clickY = Number(clicked.find((c) => c.startsWith("page:")).split(":")[1]);
  assert.ok(clickY < 900 && clickY >= 200, `Expected upper body click strictly inside body above footer, got y=${clickY}`);

  const found = await nav.moveToSection("BAB 2");
  assert.equal(found, true);
  assert.equal(clicked.includes("outline-bab2"), true);
});
