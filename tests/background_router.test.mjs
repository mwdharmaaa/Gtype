import test from "node:test";
import assert from "node:assert/strict";
import { StorageService } from "../src/core/storage_service.js";
import { AIClient } from "../src/core/ai_client.js";
import { UiAgentService } from "../src/core/ui_agent_service.js";

test("background.js routes PING, GET_ACTIVE_TAB, ASK_GEMINI, REFINE_TEXT, EXECUTE_MAIN_UI_ACTION, and RUN_DOCS_UI_STEP", async () => {
  const listeners = [];
  globalThis.chrome = {
    runtime: {
      onInstalled: { addListener() {} },
      onMessage: { addListener: (fn) => listeners.push(fn) }
    },
    sidePanel: { setPanelBehavior: async () => {}, open: async () => {} },
    action: { onClicked: { addListener() {} } },
    tabs: { query: async () => [{ id: 42, title: "Essay - Google Docs" }] }
  };

  await import("../background.js");
  assert.equal(listeners.length, 1);
  const onMessage = listeners[0];

  let pingRes = null;
  const syncRet = onMessage({ type: "PING" }, {}, (r) => { pingRes = r; });
  assert.equal(syncRet, false);
  assert.deepEqual(pingRes, { status: "PONG", version: "2.0.0" });

  const tabRes = await new Promise((resolve) => {
    const keepOpen = onMessage({ type: "GET_ACTIVE_TAB" }, {}, resolve);
    assert.equal(keepOpen, true);
  });
  assert.equal(tabRes.tab.id, 42);

  const origGetSettings = StorageService.getSettings;
  const origChat = AIClient.generateChat;
  const origGen = AIClient.generate;
  const origMain = UiAgentService.executeMainWorldAction;
  const origPlan = UiAgentService.planNextUiStep;

  StorageService.getSettings = async () => ({ provider: "gemini", apiKey: "k", model: "gemini-3.5-flash" });
  AIClient.generateChat = async (_s, opts) => `chat:${opts.prompt}`;
  AIClient.generate = async () => "refined-ok";
  UiAgentService.executeMainWorldAction = async (tabId, action) => ({ success: true, tabId, action });
  UiAgentService.planNextUiStep = async () => ({ done: true, rationale: "done" });

  try {
    const askRes = await new Promise((resolve) => {
      onMessage({ type: "ASK_GEMINI", prompt: "hello" }, {}, resolve);
    });
    assert.deepEqual(askRes, { success: true, text: "chat:hello" });

    const refRes = await new Promise((resolve) => {
      onMessage({ type: "REFINE_TEXT", text: "draft", refineType: "expand" }, {}, resolve);
    });
    assert.deepEqual(refRes, { success: true, text: "refined-ok" });

    const uiRes = await new Promise((resolve) => {
      onMessage({ type: "EXECUTE_MAIN_UI_ACTION", action: "menu_search", target: { query: "Break" } }, { tab: { id: 99 } }, resolve);
    });
    assert.deepEqual(uiRes, { success: true, tabId: 99, action: "menu_search" });

    const stepRes = await new Promise((resolve) => {
      onMessage({ type: "RUN_DOCS_UI_STEP", goal: "test", step: 1, uiState: {} }, {}, resolve);
    });
    assert.equal(stepRes.done, true);

    assert.equal(onMessage({ type: "UNSUPPORTED" }, {}, () => {}), false);
  } finally {
    StorageService.getSettings = origGetSettings;
    AIClient.generateChat = origChat;
    AIClient.generate = origGen;
    UiAgentService.executeMainWorldAction = origMain;
    UiAgentService.planNextUiStep = origPlan;
  }
});
