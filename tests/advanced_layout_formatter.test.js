"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

function createMockNode(tag, attrs = {}, text = "") {
  const listeners = {};
  return {
    tagName: tag.toUpperCase(),
    id: attrs.id || "",
    className: attrs.className || "",
    value: attrs.value || "",
    type: attrs.type || "",
    textContent: text,
    innerText: text,
    style: { display: "block", visibility: "visible" },
    classList: { contains: (c) => (attrs.className || "").includes(c) },
    _attrs: { ...attrs },
    _events: [],
    getAttribute(k) { return this._attrs[k] ?? null; },
    setAttribute(k, v) { this._attrs[k] = String(v); },
    addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); },
    dispatchEvent(evt) {
      this._events.push(evt.type + (evt.key ? `:${evt.key}` : ""));
      (listeners[evt.type] || []).forEach((fn) => fn(evt));
      return true;
    },
    focus() {},
    select() {},
    click() {
      this._events.push("nativeClick");
      (listeners.click || []).forEach((fn) => fn({ type: "click", target: this }));
    },
    getBoundingClientRect() { return { left: 10, top: 10, width: 40, height: 20 }; }
  };
}

function setupLayoutEnv() {
  const editorTarget = createMockNode("div", { contenteditable: "true" });
  const formatMenuBtn = createMockNode("div", { id: "docs-format-menu" }, "Format");
  const alignIndentItem = createMockNode("div", { className: "goog-menuitem", role: "menuitem" }, "Align & indent");
  const indentOptsItem = createMockNode("div", { className: "goog-menuitem", role: "menuitem" }, "Indentation options");
  const bulletBtn = createMockNode("div", { id: "bulletedListButton", "aria-pressed": "false" });
  const numberedBtn = createMockNode("div", { id: "numberedListButton", "aria-pressed": "false" });
  const spacingBtn = createMockNode("div", { id: "lineSpacingMenuButton" }, "1.5");
  const removeAfterItem = createMockNode("div", { className: "goog-menuitem", role: "menuitem" }, "Remove space after paragraph");
  const textColorBtn = createMockNode("div", { id: "textColorButton" });
  const redSwatch = createMockNode("div", { className: "docs-material-colorpalette-cell", "aria-label": "#cc0000", "data-color": "#cc0000" });

  const leftInp = createMockNode("input", { type: "text", "aria-label": "Left", value: "0" });
  const rightInp = createMockNode("input", { type: "text", "aria-label": "Right", value: "0" });
  const specialDropdown = createMockNode("div", { className: "goog-menu-button", "aria-label": "Special indent" }, "None");
  const hangingOpt = createMockNode("div", { className: "goog-menuitem", role: "menuitem" }, "Hanging");
  const specialValInp = createMockNode("input", { type: "text", "aria-label": "Special indent value", value: "0" });
  const applyBtn = createMockNode("button", { name: "ok", className: "goog-buttonset-default" }, "Apply");
  const dialog = createMockNode("div", { className: "docs-indentation-dialog", role: "dialog" }, "Indentation options (cm)");
  dialog.querySelectorAll = (sel) => {
    if (sel.includes("input")) return [leftInp, rightInp, specialValInp];
    if (sel.includes("button")) return [applyBtn];
    return [];
  };
  dialog.querySelector = (sel) => {
    if (sel.includes("menu-button") || sel.includes("Special")) return specialDropdown;
    if (sel.includes("ok") || sel.includes("default")) return applyBtn;
    return null;
  };

  let menu = null;
  let dialogOpen = false;
  formatMenuBtn.addEventListener("click", () => { menu = "format"; });
  alignIndentItem.addEventListener("mouseover", () => { menu = "align_sub"; });
  alignIndentItem.addEventListener("click", () => { menu = "align_sub"; });
  indentOptsItem.addEventListener("click", () => { dialogOpen = true; menu = null; });
  specialDropdown.addEventListener("click", () => { menu = "special_sub"; });
  applyBtn.addEventListener("click", () => { dialogOpen = false; });
  spacingBtn.addEventListener("click", () => { menu = "spacing"; });
  textColorBtn.addEventListener("click", () => { menu = "colors"; });

  const byId = {
    "docs-format-menu": formatMenuBtn,
    bulletedListButton: bulletBtn,
    numberedListButton: numberedBtn,
    lineSpacingMenuButton: spacingBtn,
    textColorButton: textColorBtn
  };

  globalThis.window = globalThis;
  globalThis.Event = class { constructor(type, opts = {}) { this.type = type; Object.assign(this, opts); } };
  globalThis.KeyboardEvent = class extends globalThis.Event {};
  globalThis.MouseEvent = class extends globalThis.Event {};
  globalThis.PointerEvent = class extends globalThis.Event {};
  globalThis.getComputedStyle = () => ({ display: "block", visibility: "visible" });
  globalThis.document = {
    activeElement: editorTarget,
    body: editorTarget,
    execCommand: () => true,
    getElementById: (id) => byId[id] || null,
    querySelector: (sel) => {
      if (sel.includes("dialog")) return dialogOpen ? dialog : null;
      if (sel.includes("docs-format-menu")) return formatMenuBtn;
      if (sel.includes("bulletedListButton")) return bulletBtn;
      if (sel.includes("numberedListButton")) return numberedBtn;
      if (sel.includes("lineSpacingMenuButton")) return spacingBtn;
      if (sel.includes("textColorButton")) return textColorBtn;
      if (sel.includes("contenteditable")) return editorTarget;
      return null;
    },
    querySelectorAll: (sel) => {
      if (sel.includes("menuitem")) {
        if (menu === "format") return [alignIndentItem];
        if (menu === "align_sub") return [indentOptsItem];
        if (menu === "special_sub") return [hangingOpt];
        if (menu === "spacing") return [removeAfterItem];
        return [];
      }
      if (sel.includes("colorpalette") || sel.includes("data-color")) {
        return menu === "colors" ? [redSwatch] : [];
      }
      return [];
    }
  };
  globalThis.AutoTyper = {
    getEditorTarget: () => editorTarget,
    getEditorIframe: () => null,
    focusEditor: () => {},
    clickElement: (el) => { el.click(); return true; }
  };

  return { specialValInp, hangingOpt, numberedBtn, removeAfterItem, redSwatch, isDialogOpen: () => dialogOpen };
}

test("AdvancedLayoutFormatter handles indentation options, lists, paragraph spacing, and text colors", async () => {
  const env = setupLayoutEnv();
  require("../src/content/format/docs_dom_helpers.js");
  require("../src/content/format/advanced_layout_formatter.js");

  const r1 = await globalThis.GTyipeAdvancedLayoutFormatter.setIndentationOptions({ hangingCm: 1.27, scope: "selection" });
  assert.equal(r1.success, true);
  assert.ok(env.hangingOpt._events.includes("nativeClick"));
  assert.equal(env.specialValInp.value, "1.27");
  assert.equal(env.isDialogOpen(), false);

  const r2 = await globalThis.GTyipeAdvancedLayoutFormatter.setList({ listType: "numbered", scope: "selection" });
  assert.equal(r2.success, true);
  assert.ok(env.numberedBtn._events.includes("nativeClick"));

  const r3 = await globalThis.GTyipeAdvancedLayoutFormatter.setParagraphSpacing({ removeAfter: true, scope: "document" });
  assert.equal(r3.success, true);
  assert.ok(env.removeAfterItem._events.includes("nativeClick"));

  const r4 = await globalThis.GTyipeAdvancedLayoutFormatter.applyTextColors({ textColor: "#cc0000" });
  assert.equal(r4.success, true);
  assert.ok(env.redSwatch._events.includes("nativeClick"));
});
