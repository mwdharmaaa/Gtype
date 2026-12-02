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

test("CursorNavigator detects Canvas iframe aria-label Footer/Header and clamps body exit click inside viewport when scrolled empty page", async () => {
  const clickedPoints = [];
  let iframeAriaLabel = "Footer content";
  let scrolledIntoView = false;

  const target = {
    isConnected: true,
    getAttribute(k) { return k === "aria-label" ? iframeAriaLabel : null; },
    focus() {},
    dispatchEvent(e) {
      if (e.type === "keydown" && e.key === "Escape") {
        // Simulate Docs needing the viewport body click to exit when Escape alone didn't clear focus
      }
      return true;
    }
  };
  const ifrDoc = {
    activeElement: target,
    body: target,
    getSelection: () => ({ rangeCount: 1 }),
    querySelector: () => target
  };
  const iframe = { contentDocument: ifrDoc, contentWindow: { focus() {} } };

  // Scrolled near bottom footer on an empty page (rect.top is -700, height 1122 -> bottom 422)
  const pageWrapper = {
    style: { display: "block", visibility: "visible" },
    scrollIntoView() { scrolledIntoView = true; },
    getBoundingClientRect: () => ({ left: 100, top: -700, width: 800, height: 1122, right: 900, bottom: 422 }),
    dispatchEvent(e) {
      if (e.type === "click") {
        clickedPoints.push({ x: e.clientX, y: e.clientY });
        if (e.clientY >= 80 && e.clientY <= 720) {
          iframeAriaLabel = "Document content";
        }
      }
      return true;
    }
  };

  globalThis.window = globalThis;
  globalThis.innerWidth = 1280;
  globalThis.innerHeight = 800;
  globalThis.Event = class { constructor(t, o = {}) { this.type = t; Object.assign(this, o); } };
  globalThis.KeyboardEvent = class extends globalThis.Event {};
  globalThis.MouseEvent = class extends globalThis.Event {};
  globalThis.PointerEvent = class extends globalThis.Event {};
  globalThis.getComputedStyle = (el) => el?.style || { display: "block", visibility: "visible" };
  globalThis.document = {
    activeElement: target,
    body: target,
    elementFromPoint: (x, y) => (y >= 0 && y <= 800 ? pageWrapper : null),
    querySelector(sel) {
      if (sel.includes("texteventtarget")) return iframe;
      if (sel.includes("kix-page-content-wrapper")) return pageWrapper;
      return null;
    },
    querySelectorAll(sel) {
      if (sel.includes("kix-page-content-wrapper")) return [pageWrapper];
      return [];
    }
  };

  delete globalThis.AutoTyper;
  delete globalThis.GTyipeCursorNavigator;
  delete globalThis.CursorNavigator;
  delete require.cache[require.resolve("../src/content/typer/cursor_navigator.js")];
  const nav = require("../src/content/typer/cursor_navigator.js");

  assert.equal(nav.isHeaderFooterActive(), true, "Must detect active Footer via Canvas iframe aria-label");
  const exited = await nav.exitHeaderFooterIfActive();
  assert.equal(exited, true);
  assert.equal(clickedPoints.length >= 1, true);
  assert.ok(clickedPoints[0].y >= 80 && clickedPoints[0].y <= 720, `Click Y must be viewport-visible, got ${clickedPoints[0].y}`);
  assert.equal(nav.isHeaderFooterActive(), false, "Footer surface must be exited after viewport-safe body click");
  assert.equal(typeof scrolledIntoView, "boolean");
});

test("CursorNavigator.ensureContinuationPosition exits active list after continuation newline", async () => {
  let listPressed = true;
  let newlineInserted = false;
  const target = {
    isConnected: true,
    getAttribute: () => "Document content",
    focus() {},
    dispatchEvent() { return true; }
  };
  const ifrDoc = {
    activeElement: target,
    body: target,
    getSelection: () => ({ rangeCount: 1 }),
    querySelector: () => target,
    execCommand(cmd) {
      if (cmd === "insertParagraph") newlineInserted = true;
      return true;
    }
  };
  const iframe = { contentDocument: ifrDoc, contentWindow: { focus() {} } };
  const bodyNode = {
    textContent: "2. Manfaat Praktis: Selesai.",
    scrollIntoView() {},
    getBoundingClientRect: () => ({ left: 100, top: 200, width: 600, height: 24, right: 700, bottom: 224 }),
    dispatchEvent() { return true; },
    closest: () => null
  };
  const numberedBtn = {
    id: "numberedListButton",
    classList: { contains: () => false },
    getAttribute: (a) => (a === "aria-pressed" ? (listPressed ? "true" : "false") : null),
    getBoundingClientRect: () => ({ left: 10, top: 10, width: 20, height: 20 }),
    dispatchEvent(e) { if (e.type === "click") listPressed = false; return true; },
    click() { listPressed = false; }
  };

  globalThis.window = globalThis;
  globalThis.Event = class { constructor(t, o = {}) { this.type = t; Object.assign(this, o); } };
  globalThis.KeyboardEvent = class extends globalThis.Event {};
  globalThis.MouseEvent = class extends globalThis.Event {};
  globalThis.PointerEvent = class extends globalThis.Event {};
  globalThis.getComputedStyle = () => ({ display: "block", visibility: "visible" });
  globalThis.document = {
    activeElement: target,
    body: target,
    getElementById: (id) => (id === "numberedListButton" ? numberedBtn : null),
    querySelector: (sel) => (sel.includes("texteventtarget") ? iframe : (sel.includes("numberedListButton") ? numberedBtn : null)),
    querySelectorAll: (sel) => (sel.includes("kix-lineview-text-block") || sel.includes("kix-paragraphrenderer") ? [bodyNode] : [])
  };

  delete globalThis.AutoTyper;
  delete globalThis.GTyipeCursorNavigator;
  delete globalThis.CursorNavigator;
  delete globalThis.GTyipeToolbarFormatter;
  delete require.cache[require.resolve("../src/content/typer/toolbar_formatter.js")];
  delete require.cache[require.resolve("../src/content/typer/cursor_navigator.js")];
  require("../src/content/typer/toolbar_formatter.js");
  const nav = require("../src/content/typer/cursor_navigator.js");

  const ok = await nav.ensureContinuationPosition();
  assert.equal(ok, true);
  assert.equal(newlineInserted, true);
  assert.equal(listPressed, false, "ensureContinuationPosition must exit active numbered/bullet list after newline");
});
