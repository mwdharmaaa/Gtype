import test from "node:test";
import assert from "node:assert/strict";
import { ActionHandlers } from "../src/sidepanel/action_handlers.js";

test("ActionHandlers routes tab messages, handles clipboard fallback, and wraps askGemini/refineText", async () => {
  const sentTabMsgs = [];
  const copied = [];

  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: { clipboard: { writeText: async (t) => copied.push(t) } }
  });

  globalThis.chrome = {
    runtime: {
      lastError: null,
      sendMessage(msg, cb) {
        if (msg.type === "ASK_GEMINI") return cb({ success: true, text: `reply:${msg.prompt}` });
        if (msg.type === "REFINE_TEXT") return cb({ success: true, text: `refined:${msg.refineType}` });
        cb({ success: false, error: "unknown" });
      }
    },
    tabs: {
      query: async () => [{ id: 101, title: "Proposal - Google Docs" }],
      sendMessage: async (tabId, payload) => {
        sentTabMsgs.push({ tabId, payload });
        if (payload.action === "GET_DOC_INFO") return { title: "Proposal", hasSelection: true };
        if (payload.action === "GET_SELECTED_TEXT") return { text: "selected words" };
        if (payload.action === "APPLY_REVISION") throw new Error("tab disconnected");
        return { success: true };
      }
    }
  };

  const info = await ActionHandlers.fetchDocInfo();
  assert.equal(info.title, "Proposal");
  assert.equal(await ActionHandlers.fetchDocsSelection(), "selected words");

  await assert.rejects(() => ActionHandlers.applyFormatActions([]), /Tidak ada aksi format/);
  await ActionHandlers.applyFormatActions([{ type: "setFontFamily", fontFamily: "Times New Roman" }]);
  await ActionHandlers.autoTypeToDocs("BAB 1", 0, null, "end", [{ type: "insertPageNumbers" }]);

  assert.equal(sentTabMsgs[2].payload.action, "APPLY_FORMAT_ACTIONS");
  assert.equal(sentTabMsgs[3].payload.action, "AUTO_TYPE_REVISION");

  const insRes = await ActionHandlers.insertToDocs("Clipboard fallback text");
  assert.equal(insRes.fallbackCopied, true);
  assert.deepEqual(copied, ["Clipboard fallback text"]);

  assert.equal(await ActionHandlers.askGemini("Buat bab 1"), "reply:Buat bab 1");
  assert.equal(await ActionHandlers.refineText("teks", "shorten"), "refined:shorten");
});
