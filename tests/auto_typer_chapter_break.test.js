"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

function setupAutoTyperEnv(existingTextNodes = []) {
  const listeners = {};
  const events = [];
  const editorTarget = {
    isConnected: true,
    focus() {},
    blur() {},
    addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); },
    dispatchEvent(evt) {
      events.push({
        type: evt.type,
        key: evt.key,
        ctrlKey: Boolean(evt.ctrlKey),
        altKey: Boolean(evt.altKey),
        shiftKey: Boolean(evt.shiftKey),
        data: evt.data
      });
      return true;
    }
  };

  const fontInput = { value: "12", focus() {}, select() {}, dispatchEvent() {}, getAttribute: () => "12" };
  const boldBtn = { getAttribute: () => "false", classList: { contains: () => false }, dispatchEvent() {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 10, height: 10 }) };
  const justifyBtn = { getAttribute: () => "true", classList: { contains: () => true }, dispatchEvent() {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 10, height: 10 }) };

  globalThis.window = globalThis;
  globalThis.Event = class { constructor(type, opts = {}) { this.type = type; Object.assign(this, opts); } };
  globalThis.KeyboardEvent = class extends globalThis.Event {};
  globalThis.InputEvent = class extends globalThis.Event {};
  globalThis.MouseEvent = class extends globalThis.Event {};
  globalThis.PointerEvent = class extends globalThis.Event {};
  globalThis.Node = { ELEMENT_NODE: 1 };
  globalThis.document = {
    activeElement: editorTarget,
    body: editorTarget,
    execCommand: () => true,
    getElementById: (id) => {
      if (id === "fontSizeInputElement") return fontInput;
      if (id === "boldButton") return boldBtn;
      if (id === "alignJustify") return justifyBtn;
      return null;
    },
    querySelector: (sel) => {
      if (sel.includes("texteventtarget")) return null;
      if (sel.includes("contenteditable")) return editorTarget;
      if (sel.includes("kix-lineview-text-block")) return existingTextNodes[0] || null;
      return null;
    },
    querySelectorAll: (sel) => {
      if (sel.includes("kix-paragraphrenderer") || sel.includes("kix-lineview")) return existingTextNodes;
      return [];
    }
  };
  globalThis.PageLearner = {
    getProfile: () => ({
      fullText: existingTextNodes.map((n) => n.textContent).join("\n"),
      wordCount: existingTextNodes.length > 0 ? 50 : 0
    })
  };

  return { events, editorTarget };
}

test("AutoTyper inserts page break before BAB 2 and BAB 3 in a multi-chapter draft, not before BAB 1 on empty doc", async () => {
  const env = setupAutoTyperEnv([]);
  delete globalThis.AutoTyper;
  delete require.cache[require.resolve("../src/content/auto_typer.js")];
  require("../src/content/auto_typer.js");

  const draft = [
    "BAB 1 PENDAHULUAN",
    "",
    "1.1 Latar Belakang",
    "",
    "Paragraf pertama bab satu.",
    "",
    "BAB 2 TINJAUAN PUSTAKA",
    "",
    "2.1 Landasan Teori",
    "",
    "Paragraf pertama bab dua.",
    "",
    "BAB 3 METODOLOGI PENELITIAN",
    "",
    "Paragraf pertama bab tiga."
  ].join("\n");

  let pageBreaks = 0;
  const origBreak = globalThis.AutoTyper.insertPageBreak;
  assert.equal(typeof origBreak, "function", "AutoTyper.insertPageBreak must exist");
  globalThis.AutoTyper.insertPageBreak = function (...args) {
    pageBreaks++;
    return origBreak.apply(this, args);
  };

  await globalThis.AutoTyper.typeDraft(draft, { targetPosition: "cursor" });

  assert.equal(pageBreaks, 2, "Expected page breaks before BAB 2 and BAB 3 only");
  const ctrlEnters = env.events.filter((e) => e.type === "keydown" && e.key === "Enter" && e.ctrlKey);
  assert.equal(ctrlEnters.length, 2);
});

test("AutoTyper inserts page break before BAB 3 when continuing on a document that already has BAB 2 content", async () => {
  const existingNode = {
    textContent: "Akhir dari Bab 2 di halaman 6.",
    scrollIntoView() {},
    getBoundingClientRect: () => ({ left: 10, top: 10, right: 200, width: 190, height: 18 }),
    dispatchEvent() {}
  };
  const env = setupAutoTyperEnv([existingNode]);
  delete globalThis.AutoTyper;
  delete require.cache[require.resolve("../src/content/auto_typer.js")];
  require("../src/content/auto_typer.js");

  let pageBreaks = 0;
  const origBreak = globalThis.AutoTyper.insertPageBreak;
  assert.equal(typeof origBreak, "function", "AutoTyper.insertPageBreak must exist");
  globalThis.AutoTyper.insertPageBreak = function (...args) {
    pageBreaks++;
    return origBreak.apply(this, args);
  };

  await globalThis.AutoTyper.typeDraft("BAB 3 METODOLOGI\n\nParagraf pembuka bab tiga.", {
    targetPosition: "end",
    isContinuation: true
  });

  assert.equal(pageBreaks, 1, "Expected page break before BAB 3 when existing document has content");
  const ctrlEnters = env.events.filter((e) => e.type === "keydown" && e.key === "Enter" && e.ctrlKey);
  assert.equal(ctrlEnters.length, 1);
});

test("insertPageBreak dispatches Ctrl+Enter once without bubbling duplicates across iframe ancestors", async () => {
  const allTargetsEvents = [];
  const makeTarget = (name) => ({
    isConnected: true,
    focus() {},
    dispatchEvent(evt) {
      allTargetsEvents.push({ target: name, type: evt.type, key: evt.key, ctrlKey: Boolean(evt.ctrlKey) });
      return true;
    }
  });
  const tgt = makeTarget("editable");
  const body = makeTarget("body");
  const doc = makeTarget("doc");
  const win = makeTarget("win");
  const ifr = { contentWindow: win, contentDocument: { ...doc, body, dispatchEvent: doc.dispatchEvent, querySelector: () => tgt } };

  globalThis.window = globalThis;
  globalThis.Event = class { constructor(type, opts = {}) { this.type = type; Object.assign(this, opts); } };
  globalThis.KeyboardEvent = class extends globalThis.Event {};
  globalThis.InputEvent = class extends globalThis.Event {};
  globalThis.MouseEvent = class extends globalThis.Event {};
  globalThis.PointerEvent = class extends globalThis.Event {};
  globalThis.document = { activeElement: tgt, body: tgt, querySelector: () => ifr, querySelectorAll: () => [], getElementById: () => null };

  delete globalThis.AutoTyper;
  delete require.cache[require.resolve("../src/content/auto_typer.js")];
  require("../src/content/auto_typer.js");

  await globalThis.AutoTyper.insertPageBreak(tgt, ifr);
  const keydowns = allTargetsEvents.filter((e) => e.type === "keydown" && e.key === "Enter" && e.ctrlKey);
  assert.equal(keydowns.length, 1, `Expected exactly 1 Ctrl+Enter keydown, got ${keydowns.length}`);
});

test("AutoTyper does not treat body sentences starting with 'Bab 2...' as chapters and skips break if trailing page is already empty", async () => {
  const env = setupAutoTyperEnv([]);
  globalThis.document.querySelectorAll = (sel) => {
    if (sel.includes("kix-page")) {
      return [
        { textContent: "Isi halaman 1" },
        { textContent: "   " }
      ];
    }
    return [];
  };
  delete globalThis.AutoTyper;
  delete require.cache[require.resolve("../src/content/auto_typer.js")];
  require("../src/content/auto_typer.js");

  const draft = [
    "BAB 2 TINJAUAN PUSTAKA",
    "",
    "Bab 2 ini membahas landasan teori dan kerangka berpikir penelitian secara mendalam."
  ].join("\n");

  await globalThis.AutoTyper.typeDraft(draft, { targetPosition: "cursor" });
  const ctrlEnters = env.events.filter((e) => e.type === "keydown" && e.key === "Enter" && e.ctrlKey);
  assert.equal(ctrlEnters.length, 0, "Should not insert page break for empty trailing page or prose sentence 'Bab 2 ini...'");
});

test("AutoTyper inserts native menu Page Break on continuation even in Google Docs Canvas mode where kix-page has empty textContent", async () => {
  const existingPara = {
    textContent: "2. Manfaat Praktis: Memberikan panduan strategis.",
    scrollIntoView() {},
    getBoundingClientRect: () => ({ left: 10, top: 10, right: 200, width: 190, height: 18 }),
    dispatchEvent() {}
  };
  const canvasPage = { textContent: "" };

  const env = setupAutoTyperEnv([existingPara]);
  let menu = null;
  let pageBreakClicked = false;
  const makeMenuBtn = (text, onClick) => {
    const ls = {};
    return {
      textContent: text,
      innerText: text,
      style: { display: "block", visibility: "visible" },
      getAttribute: () => null,
      addEventListener(t, fn) { (ls[t] = ls[t] || []).push(fn); },
      dispatchEvent(evt) {
        if (evt.type === "click") onClick?.();
        (ls[evt.type] || []).forEach((fn) => fn(evt));
        return true;
      },
      click() { onClick?.(); (ls.click || []).forEach((fn) => fn({ type: "click" })); },
      getBoundingClientRect: () => ({ left: 10, top: 10, width: 40, height: 20 })
    };
  };
  const insertMenu = makeMenuBtn("Insert", () => { menu = "insert"; });
  const breakItem = makeMenuBtn("Break", () => { menu = "break_sub"; });
  const pageBreakItem = makeMenuBtn("Page break", () => { pageBreakClicked = true; menu = null; });

  const origGetById = globalThis.document.getElementById;
  const origQuery = globalThis.document.querySelector;
  globalThis.document.getElementById = (id) => (id === "docs-insert-menu" ? insertMenu : origGetById(id));
  globalThis.document.querySelector = (sel) => (sel.includes("docs-insert-menu") ? insertMenu : origQuery(sel));
  globalThis.document.querySelectorAll = (sel) => {
    if (sel.includes("kix-page")) return [canvasPage];
    if (sel.includes("kix-paragraphrenderer") || sel.includes("kix-lineview")) return [existingPara];
    if (sel.includes("menuitem")) {
      if (menu === "insert") return [breakItem];
      if (menu === "break_sub") return [pageBreakItem];
      return [];
    }
    return [];
  };

  delete globalThis.AutoTyper;
  delete require.cache[require.resolve("../src/content/auto_typer.js")];
  require("../src/content/auto_typer.js");

  await globalThis.AutoTyper.typeDraft("BAB 2 TINJAUAN PUSTAKA\n\n2.1 Kajian Teoretis\n\nIsi bab dua.", {
    targetPosition: "end",
    isContinuation: true
  });

  assert.equal(pageBreakClicked, true, "Must click Insert -> Break -> Page break before BAB 2 in Canvas mode");
});

test("AutoTyper clicks Indonesian Insert -> Pemisah -> Pemisah halaman and merges split BAB II + TINJAUAN PUSTAKA", async () => {
  const existingPara = {
    textContent: "Akhir Bab 1 tepat sasaran.",
    scrollIntoView() {},
    getBoundingClientRect: () => ({ left: 10, top: 10, right: 200, width: 190, height: 18 }),
    dispatchEvent() {}
  };
  const env = setupAutoTyperEnv([existingPara]);
  let menu = null;
  let pemisahHalamanClicked = false;
  const makeMenuBtn = (text, onClick) => {
    const ls = {};
    return {
      textContent: text,
      innerText: text,
      style: { display: "block", visibility: "visible" },
      getAttribute: () => null,
      addEventListener(t, fn) { (ls[t] = ls[t] || []).push(fn); },
      dispatchEvent(evt) {
        if (evt.type === "click") onClick?.();
        (ls[evt.type] || []).forEach((fn) => fn(evt));
        return true;
      },
      click() { onClick?.(); (ls.click || []).forEach((fn) => fn({ type: "click" })); },
      getBoundingClientRect: () => ({ left: 10, top: 10, width: 40, height: 20 })
    };
  };
  const insertMenu = makeMenuBtn("Sisipkan", () => { menu = "insert"; });
  const pemisahItem = makeMenuBtn("Pemisah", () => { menu = "break_sub"; });
  const pemisahHalamanItem = makeMenuBtn("Pemisah halaman", () => { pemisahHalamanClicked = true; menu = null; });

  const origGetById = globalThis.document.getElementById;
  const origQuery = globalThis.document.querySelector;
  globalThis.document.getElementById = (id) => (id === "docs-insert-menu" ? insertMenu : origGetById(id));
  globalThis.document.querySelector = (sel) => (sel.includes("docs-insert-menu") ? insertMenu : origQuery(sel));
  globalThis.document.querySelectorAll = (sel) => {
    if (sel.includes("kix-paragraphrenderer") || sel.includes("kix-lineview")) return [existingPara];
    if (sel.includes("menuitem")) {
      if (menu === "insert") return [pemisahItem];
      if (menu === "break_sub") return [pemisahHalamanItem];
      return [];
    }
    return [];
  };

  delete globalThis.AutoTyper;
  delete require.cache[require.resolve("../src/content/auto_typer.js")];
  require("../src/content/auto_typer.js");

  const splitParas = globalThis.AutoTyper.splitIntoParagraphs("BAB II\nTINJAUAN PUSTAKA\n\n2.1 Kajian Teoretis");
  assert.equal(splitParas[0], "BAB II TINJAUAN PUSTAKA");
  const parsedHeading = globalThis.AutoTyper.parseLineHeading(splitParas[0]);
  assert.equal(parsedHeading.fontSize, 14);
  assert.equal(Boolean(parsedHeading.isDocTitle), false);

  await globalThis.AutoTyper.typeDraft("BAB II\nTINJAUAN PUSTAKA\n\n2.1 Kajian Teoretis\n\nIsi kajian.", {
    targetPosition: "end",
    isContinuation: true
  });

  assert.equal(pemisahHalamanClicked, true, "Must click Pemisah -> Pemisah halaman in Indonesian Docs");
});

test("AutoTyper detects existing Canvas-mode SVG aria-label content on separate prompts and opens Insert menu with a single click", async () => {
  const env = setupAutoTyperEnv([]);
  const svgRect = { getAttribute: (k) => (k === "aria-label" ? "Akhir bab 1 di canvas Google Docs." : null) };
  let insertMenuClickCount = 0;
  let menuOpen = false;
  let submenuOpen = false;
  let pageBreakClicked = false;

  const makeMenu = (text, opts = {}) => {
    const ls = {};
    return {
      textContent: text,
      innerText: text,
      style: { display: "block", visibility: "visible" },
      getAttribute: () => null,
      addEventListener(t, fn) { (ls[t] = ls[t] || []).push(fn); },
      dispatchEvent(evt) {
        (ls[evt.type] || []).forEach((fn) => fn(evt));
        if (evt.type === "click") opts.onClick?.();
        if (evt.type === "keydown" && evt.key === "ArrowRight") opts.onArrowRight?.();
        return true;
      },
      click() { opts.onNativeClick?.(); },
      getBoundingClientRect: () => ({ left: 10, top: 10, width: 40, height: 20 })
    };
  };

  // Toggle behavior like Google Closure: each click toggles menuOpen!
  const insertMenu = makeMenu("Sisipkan", {
    onClick: () => { insertMenuClickCount++; menuOpen = !menuOpen; },
    onNativeClick: () => { insertMenuClickCount++; menuOpen = !menuOpen; }
  });
  const pemisahSubmenu = makeMenu("Pemisah", {
    onArrowRight: () => { submenuOpen = true; }
  });
  const pageBreakItem = makeMenu("Pemisah halaman", {
    onClick: () => { pageBreakClicked = true; menuOpen = false; submenuOpen = false; }
  });

  const origGetById = globalThis.document.getElementById;
  const origQuery = globalThis.document.querySelector;
  globalThis.document.getElementById = (id) => (id === "docs-insert-menu" ? insertMenu : origGetById(id));
  globalThis.document.querySelector = (sel) => (sel.includes("docs-insert-menu") ? insertMenu : origQuery(sel));
  globalThis.document.querySelectorAll = (sel) => {
    if (sel.includes("canvas-tile-content") || sel.includes("aria-label")) return [svgRect];
    if (sel.includes("menuitem")) {
      if (submenuOpen) return [pemisahSubmenu, pageBreakItem];
      if (menuOpen) return [pemisahSubmenu];
      return [];
    }
    return [];
  };

  delete globalThis.AutoTyper;
  delete require.cache[require.resolve("../src/content/auto_typer.js")];
  require("../src/content/auto_typer.js");

  assert.equal(globalThis.AutoTyper.hasExistingDocumentContent(), true, "Must detect Canvas SVG aria-label text");

  await globalThis.AutoTyper.typeDraft("BAB 2 TINJAUAN PUSTAKA\n\nIsi bab dua.", {
    targetPosition: "end",
    isContinuation: true
  });

  assert.equal(insertMenuClickCount, 1, `Insert menu must be clicked once (no double toggle), got ${insertMenuClickCount}`);
  assert.equal(pageBreakClicked, true, "Must open Pemisah via ArrowRight/hover and click Pemisah halaman");
});

test("AutoTyper clicks child leaf 'Batas halaman' (not parent submenu) and never calls selectAll when font input is unfocused", async () => {
  const existingPara = {
    textContent: "Akhir Bab 1.",
    scrollIntoView() {},
    getBoundingClientRect: () => ({ left: 10, top: 10, right: 200, width: 190, height: 18 }),
    dispatchEvent() {}
  };
  const env = setupAutoTyperEnv([existingPara]);

  let menuOpen = false;
  let submenuOpen = false;
  let parentClickCount = 0;
  let childClickCount = 0;
  let selectAllCalledOutsideInput = false;

  const makeMenu = (text, opts = {}) => {
    const ls = {};
    return {
      textContent: text,
      innerText: text,
      style: { display: "block", visibility: "visible" },
      getAttribute: (k) => (opts.attrs ? opts.attrs[k] ?? null : null),
      closest: () => opts.menuContainer || null,
      addEventListener(t, fn) { (ls[t] = ls[t] || []).push(fn); },
      dispatchEvent(evt) {
        (ls[evt.type] || []).forEach((fn) => fn(evt));
        if (evt.type === "click") opts.onClick?.();
        if (evt.type === "keydown" && evt.key === "ArrowRight") opts.onArrowRight?.();
        return true;
      },
      click() {},
      getBoundingClientRect: () => ({ left: 10, top: 10, width: 80, height: 20 })
    };
  };

  const parentMenuContainer = { id: "insert-popup" };
  const childMenuContainer = { id: "batas-submenu" };
  const insertMenu = makeMenu("Sisipkan", { onClick: () => { menuOpen = true; } });
  const batasParent = makeMenu("Batas halaman", {
    attrs: { "aria-haspopup": "true" },
    menuContainer: parentMenuContainer,
    onClick: () => { parentClickCount++; },
    onArrowRight: () => { submenuOpen = true; }
  });
  const batasLeaf = makeMenu("Batas halaman", {
    menuContainer: childMenuContainer,
    onClick: () => { childClickCount++; menuOpen = false; submenuOpen = false; }
  });

  const titleInput = { value: "Dokumen tanpa judul" };
  const hiddenFontInput = {
    value: "11",
    focus() {}, // fails to acquire activeElement because hidden in collapsed toolbar
    select() {},
    dispatchEvent() {},
    getAttribute: () => "11"
  };

  globalThis.document.activeElement = titleInput;
  globalThis.document.execCommand = (cmd) => {
    if (cmd === "selectAll" && globalThis.document.activeElement !== hiddenFontInput) {
      selectAllCalledOutsideInput = true;
    }
    return true;
  };
  globalThis.document.getElementById = (id) => {
    if (id === "docs-insert-menu") return insertMenu;
    if (id === "fontSizeInputElement") return hiddenFontInput;
    return null;
  };
  globalThis.document.querySelector = (sel) => (sel.includes("docs-insert-menu") ? insertMenu : null);
  globalThis.document.querySelectorAll = (sel) => {
    if (sel.includes("kix-paragraphrenderer") || sel.includes("kix-lineview")) return [existingPara];
    if (sel.includes("menuitem")) {
      if (submenuOpen) return [batasParent, batasLeaf];
      if (menuOpen) return [batasParent];
      return [];
    }
    return [];
  };

  delete globalThis.AutoTyper;
  delete require.cache[require.resolve("../src/content/auto_typer.js")];
  require("../src/content/auto_typer.js");

  await globalThis.AutoTyper.typeDraft("BAB 2 TINJAUAN PUSTAKA\n\nIsi bab dua.", {
    targetPosition: "end",
    isContinuation: true
  });

  assert.equal(selectAllCalledOutsideInput, false, "Must NOT run document.execCommand('selectAll') when fontSizeInputElement is not activeElement");
  assert.equal(childClickCount, 1, "Must click leaf 'Batas halaman' inside child submenu");
  assert.equal(parentClickCount, 0, "Must NOT click parent 'Batas halaman' as if it were the leaf action");
  assert.equal(menuOpen, false, "Sisipkan menu must be closed after Page Break");
});

test("AutoTyper pause/resume/togglePauseResume/stop preserve state transitions cleanly", async () => {
  const inserted = [];
  let pausedAt = null;
  let resumedAt = null;
  let completed = false;
  let cancelled = false;

  const target = { isConnected: true, focus() {}, blur() {}, dispatchEvent() { return true; } };
  const ifrDoc = {
    body: target,
    execCommand(cmd, _ui, val) { if (cmd === "insertText" && val) inserted.push(val); return true; },
    getSelection: () => ({ rangeCount: 1 }),
    querySelector: () => target
  };
  const iframe = { contentDocument: ifrDoc, contentWindow: { focus() {} } };

  globalThis.window = globalThis;
  globalThis.Event = class { constructor(t, o = {}) { this.type = t; Object.assign(this, o); } };
  globalThis.KeyboardEvent = class extends globalThis.Event {};
  globalThis.InputEvent = class extends globalThis.Event {};
  globalThis.MouseEvent = class extends globalThis.Event {};
  globalThis.PointerEvent = class extends globalThis.Event {};
  globalThis.PageLearner = { getProfile: () => ({ fullText: "" }) };
  globalThis.document = {
    activeElement: target,
    body: target,
    execCommand: () => true,
    getElementById: () => null,
    querySelector: (sel) => (sel.includes("texteventtarget") ? iframe : null),
    querySelectorAll: () => []
  };

  delete globalThis.AutoTyper;
  delete require.cache[require.resolve("../src/content/auto_typer.js")];
  require("../src/content/auto_typer.js");

  const draft = "Paragraf pertama isi.\n\nParagraf kedua isi.\n\nParagraf ketiga isi.";
  const typingPromise = globalThis.AutoTyper.typeDraft(draft, {
    onProgress: (p) => {
      if (p.current === 1 && !globalThis.AutoTyper.isPaused && pausedAt === null) {
        globalThis.AutoTyper.pause();
      }
    },
    onPause: (p) => { pausedAt = p.current; },
    onResume: (p) => { resumedAt = p.percent; },
    onComplete: () => { completed = true; }
  });

  const firstRunDone = await typingPromise;
  assert.equal(firstRunDone, false, "Paused draft must resolve false until resumed");
  assert.equal(pausedAt, 1);
  assert.equal(globalThis.AutoTyper.isPaused, true);

  const resumedDone = await globalThis.AutoTyper.togglePauseResume();
  assert.equal(resumedDone, true);
  assert.equal(completed, true);
  assert.ok(resumedAt > 0);
  assert.ok(inserted.join("").includes("Paragraf ketiga isi."));

  globalThis.AutoTyper.isTyping = true;
  globalThis.AutoTyper.currentDraftContext = { options: { onCancel: () => { cancelled = true; } } };
  globalThis.AutoTyper.stop();
  assert.equal(cancelled, true);
  assert.equal(globalThis.AutoTyper.isTyping, false);
});
