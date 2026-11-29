"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

test("DocsBridge routes revision typing, format actions, calibration, and notifications", async () => {
  const listeners = [];
  const toasts = [];
  const copied = [];
  const callOrder = [];

  const origSetTimeout = globalThis.setTimeout;
  globalThis.setTimeout = (fn) => {
    if (typeof fn === "function") fn();
    return 0;
  };

  try {
    Object.defineProperty(globalThis, "navigator", {
      configurable: true,
      value: {
        clipboard: {
          writeText: async (txt) => {
            copied.push(txt);
          }
        }
      }
    });

    globalThis.window = globalThis;
    globalThis.GTyipeFormatProtocol = {
      partitionDraftFormatActions: (acts) => ({
        preDraft: acts.filter((a) => a.type === "setFontFamily"),
        postDraft: acts.filter((a) => a.type === "insertPageNumbers")
      })
    };
    globalThis.DocsFormatter = {
      getCapabilities: () => ({ presets: ["skripsi"] }),
      applyActions: async (acts) => {
        callOrder.push(`format:${acts.map((a) => a.type).join(",")}`);
        return { success: true, appliedCount: acts.length };
      }
    };
    globalThis.CursorNavigator = {
      ensureContinuationPosition: async () => {
        callOrder.push("moveEnd");
        return true;
      }
    };
    globalThis.AutoTyper = {
      cleanMarkdownForDocs: (t) => t.replace(/\*\*/g, ""),
      instantInsert: (t) => {
        callOrder.push(`instant:${t}`);
        return true;
      },
      calibrateTo12: async () => 12,
      typeDraft: async (txt, opts) => {
        callOrder.push(`typeDraft:${txt}`);
        await opts.onComplete();
        return true;
      }
    };
    globalThis.document = {
      getElementById: () => null,
      querySelector: () => null,
      createElement: () => ({ id: "", style: {}, textContent: "", remove() {} }),
      body: {
        appendChild(el) {
          toasts.push(el.textContent);
        }
      }
    };
    globalThis.chrome = {
      runtime: {
        onMessage: { addListener: (fn) => listeners.push(fn) }
      }
    };

    delete globalThis.DocsBridge;
    delete require.cache[require.resolve("../src/content/docs_bridge.js")];
    require("../src/content/docs_bridge.js");

    assert.equal(listeners.length, 1);
    const handler = listeners[0];

    let capResp = null;
    handler({ action: "GET_FORMAT_CAPABILITIES" }, {}, (r) => { capResp = r; });
    assert.deepEqual(capResp, { success: true, capabilities: { presets: ["skripsi"] } });

    const autoRes = await new Promise((resolve) => {
      handler({
        action: "AUTO_TYPE_REVISION",
        text: "Draft bab 1",
        formatActions: [{ type: "setFontFamily" }, { type: "insertPageNumbers" }]
      }, {}, resolve);
    });
    assert.equal(autoRes.success, true);
    assert.deepEqual(callOrder, [
      "format:setFontFamily",
      "moveEnd",
      "typeDraft:Draft bab 1",
      "format:insertPageNumbers"
    ]);

    globalThis.DocsBridge.injectText("**Hello**");
    await new Promise((r) => origSetTimeout(r, 15));
    assert.deepEqual(copied, ["Hello"]);
    assert.ok(toasts.some((t) => t.includes("Revisi berhasil dimasukkan")));
  } finally {
    globalThis.setTimeout = origSetTimeout;
  }
});
