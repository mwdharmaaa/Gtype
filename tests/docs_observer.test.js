"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

test("DocsObserver handles metadata, profile, selection, health audit, and injects spellcheck suppressor CSS", () => {
  const listeners = [];
  const appendedHead = [];
  const spellBubble = { style: { display: "block", visibility: "visible" }, closest: () => null };
  const styleEl = { id: "", textContent: "" };

  const origSetTimeout = globalThis.setTimeout;
  globalThis.setTimeout = () => 0;

  try {
    globalThis.window = {
      location: { pathname: "/document/d/doc_123_abc/edit", href: "https://docs.google.com/document/d/doc_123_abc/edit" },
      getSelection: () => ({ toString: () => "selected passage" }),
      PageLearner: {
        getProfile: () => ({ fullText: "cached" }),
        learnPage: () => ({ fullText: "fresh" }),
        auditDocumentHealth: () => ({ score: 88, typographyIssues: [], puebiIssues: [] })
      }
    };
    globalThis.document = {
      title: "Skripsi Bab 1 - Google Docs",
      head: { appendChild(el) { appendedHead.push(el); } },
      body: { setAttribute() {} },
      createElement: () => ({ ...styleEl }),
      getElementById: (id) => (id === "gtype-spellcheck-suppressor" && appendedHead.length > 0 ? appendedHead[0] : null),
      querySelector: (sel) => (sel.includes("docs-title-input") ? { value: "Skripsi Final" } : null),
      querySelectorAll: (sel) => (sel.includes("SpellWiz") ? [spellBubble] : [])
    };
    globalThis.chrome = {
      runtime: {
        onMessage: { addListener: (fn) => listeners.push(fn) }
      }
    };

    delete require.cache[require.resolve("../src/content/docs_observer.js")];
    require("../src/content/docs_observer.js");

    assert.equal(listeners.length, 1);
    assert.equal(appendedHead.length, 1);
    const handler = listeners[0];

    let resp = null;
    handler({ action: "GET_DOC_INFO" }, {}, (r) => { resp = r; });
    assert.equal(resp.id, "doc_123_abc");
    assert.equal(resp.title, "Skripsi Final");
    assert.equal(resp.hasSelection, true);

    handler({ action: "LEARN_PAGE_FORMAT", forceRefresh: true }, {}, (r) => { resp = r; });
    assert.equal(resp.pageProfile.fullText, "fresh");

    handler({ action: "GET_SELECTED_TEXT" }, {}, (r) => { resp = r; });
    assert.equal(resp.text, "selected passage");
    assert.equal(resp.characterCount, 16);

    handler({ action: "AUDIT_DOC_HEALTH" }, {}, (r) => { resp = r; });
    assert.equal(resp.health.score, 88);

    const unknown = handler({ action: "UNKNOWN" }, {}, () => {});
    assert.equal(unknown, false);
  } finally {
    globalThis.setTimeout = origSetTimeout;
  }
});

test("DocsObserver suppresses stray unexpanded 'Pindah ke tajuk' Closure menu popups over title input", () => {
  let scheduledFn = null;
  let mutationCb = null;
  const strayPopup = {
    className: "goog-menu goog-menu-vertical",
    textContent: "Pindah ke tajuk berikutnya Ctrl+Alt+N Ctrl+Alt+H Pindah ke tajuk sebelumnya Ctrl+Alt+P Ctrl+Alt+H",
    style: { display: "block", visibility: "visible", opacity: "1", pointerEvents: "auto" },
    getBoundingClientRect: () => ({ left: 10, top: 8, width: 280, height: 50 }),
    getAttribute: () => null,
    closest: () => null
  };

  const origSetTimeout = globalThis.setTimeout;
  const origMutationObserver = globalThis.MutationObserver;
  globalThis.setTimeout = (fn) => { scheduledFn = fn; return 1; };
  globalThis.MutationObserver = function (cb) {
    mutationCb = cb;
    return { observe() {} };
  };
  globalThis.Node = { ELEMENT_NODE: 1 };

  try {
    globalThis.window = {
      location: { pathname: "/document/d/doc_1/edit", href: "https://docs.google.com/document/d/doc_1/edit" },
      getSelection: () => ({ toString: () => "" })
    };
    globalThis.document = {
      title: "Test - Google Docs",
      head: { appendChild() {} },
      body: { setAttribute() {} },
      createElement: () => ({ id: "", textContent: "" }),
      getElementById: () => null,
      querySelector: () => null,
      querySelectorAll: (sel) => {
        if (sel.includes(".goog-menu")) return [strayPopup];
        return [];
      },
      dispatchEvent() {}
    };
    globalThis.chrome = { runtime: { onMessage: { addListener() {} } } };

    delete require.cache[require.resolve("../src/content/docs_observer.js")];
    require("../src/content/docs_observer.js");

    assert.ok(mutationCb);
    mutationCb([{ addedNodes: [{ nodeType: 1, className: "goog-menu goog-menu-vertical" }] }]);
    if (scheduledFn) scheduledFn();

    assert.equal(strayPopup.style.display, "none");
    assert.equal(strayPopup.style.visibility, "hidden");
  } finally {
    globalThis.setTimeout = origSetTimeout;
    globalThis.MutationObserver = origMutationObserver;
  }
});
