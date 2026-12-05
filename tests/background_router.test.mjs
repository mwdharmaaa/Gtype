import test from "node:test";
import assert from "node:assert/strict";
import { StorageService } from "../src/core/storage_service.js";
import { ChatHistoryStore } from "../src/core/chat_history_store.js";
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
  const origSaveSettings = StorageService.saveSettings;
  const origListModels = AIClient.listGeminiModels;
  const origChat = AIClient.generateChat;
  const origGen = AIClient.generate;
  const origMain = UiAgentService.executeMainWorldAction;
  const origPlan = UiAgentService.planNextUiStep;

  const origGetChatState = ChatHistoryStore.getState;
  const origUpsertChat = ChatHistoryStore.upsertSession;
  const origSetActiveChat = ChatHistoryStore.setActiveSession;
  const origDeleteChat = ChatHistoryStore.deleteSession;
  const origClearChat = ChatHistoryStore.clearAll;

  let savedPatch = null;
  StorageService.getSettings = async () => ({ provider: "gemini", apiKey: "k", model: "gemini-3.8-flash" });
  StorageService.saveSettings = async (patch) => { savedPatch = patch; return true; };
  ChatHistoryStore.getState = async (docKey) => ({ sessions: [{ id: "s1", docKey }], activeByDoc: { [docKey]: "s1" }, activeSessionId: "s1" });
  ChatHistoryStore.upsertSession = async (session) => ({ ok: true, session, sessions: [session], activeSessionId: session.id });
  ChatHistoryStore.setActiveSession = async (docKey, sessionId) => ({ ok: true, sessions: [], activeSessionId: sessionId });
  ChatHistoryStore.deleteSession = async () => ({ ok: true, sessions: [], activeSessionId: null });
  ChatHistoryStore.clearAll = async () => ({ ok: true, sessions: [], activeSessionId: null });
  AIClient.listGeminiModels = async () => [{ id: "gemini-3.8-flash", label: "Gemini 3.8 Flash" }, { id: "gemini-4-hydrogen", label: "Gemini 4 Hydrogen" }];
  AIClient.generateChat = async (s, opts) => `chat:${s.model}:${opts.prompt}`;
  AIClient.generate = async () => "refined-ok";
  UiAgentService.executeMainWorldAction = async (tabId, action) => ({ success: true, tabId, action });
  UiAgentService.planNextUiStep = async () => ({ done: true, rationale: "done" });

  try {
    const chatStateRes = await new Promise((resolve) => {
      onMessage({ type: "GET_CHAT_STATE", docKey: "doc:1" }, {}, resolve);
    });
    assert.equal(chatStateRes.success, true);
    assert.equal(chatStateRes.activeSessionId, "s1");

    const upsertRes = await new Promise((resolve) => {
      onMessage({ type: "UPSERT_CHAT_SESSION", session: { id: "s2", docKey: "doc:1", messages: [] } }, {}, resolve);
    });
    assert.equal(upsertRes.success, true);
    assert.equal(upsertRes.activeSessionId, "s2");

    const setActiveRes = await new Promise((resolve) => {
      onMessage({ type: "SET_ACTIVE_CHAT_SESSION", docKey: "doc:1", sessionId: "s2" }, {}, resolve);
    });
    assert.equal(setActiveRes.success, true);

    const delRes = await new Promise((resolve) => {
      onMessage({ type: "DELETE_CHAT_SESSION", sessionId: "s2", docKey: "doc:1" }, {}, resolve);
    });
    assert.equal(delRes.success, true);

    const clrRes = await new Promise((resolve) => {
      onMessage({ type: "CLEAR_CHAT_SESSIONS" }, {}, resolve);
    });
    assert.equal(clrRes.success, true);
    const askRes = await new Promise((resolve) => {
      onMessage({ type: "ASK_GEMINI", prompt: "hello" }, {}, resolve);
    });
    assert.deepEqual(askRes, { success: true, text: "chat:gemini-3.8-flash:hello" });

    const askOverrideRes = await new Promise((resolve) => {
      onMessage({ type: "ASK_GEMINI", prompt: "hi", model: "gemini-3.8-pro" }, {}, resolve);
    });
    assert.deepEqual(askOverrideRes, { success: true, text: "chat:gemini-3.8-pro:hi" });

    const askCompositeRes = await new Promise((resolve) => {
      onMessage({ type: "ASK_GEMINI", prompt: "hi", model: "opencode::deepseek-v4-pro" }, {}, resolve);
    });
    assert.deepEqual(askCompositeRes, { success: true, text: "chat:deepseek-v4-pro:hi" });

    const listProviderRes = await new Promise((resolve) => {
      onMessage({ type: "LIST_PROVIDER_MODELS", provider: "opencode", apiKey: "" }, {}, resolve);
    });
    assert.equal(listProviderRes.success, true);
    assert.ok(listProviderRes.models.some((m) => m.id === "deepseek-v4-pro"));

    const getSettingsRes = await new Promise((resolve) => {
      onMessage({ type: "GET_SETTINGS" }, {}, resolve);
    });
    assert.equal(getSettingsRes.success, true);
    assert.equal(getSettingsRes.settings.model, "gemini-3.8-flash");

    const saveSettingsRes = await new Promise((resolve) => {
      onMessage({ type: "SAVE_SETTINGS", settings: { model: "gemini-3.8-pro" } }, {}, resolve);
    });
    assert.equal(saveSettingsRes.success, true);
    assert.equal(savedPatch.model, "gemini-3.8-pro");

    const listRes = await new Promise((resolve) => {
      onMessage({ type: "LIST_GEMINI_MODELS" }, {}, resolve);
    });
    assert.equal(listRes.success, true);
    assert.equal(listRes.models.length, 2);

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
    StorageService.saveSettings = origSaveSettings;
    ChatHistoryStore.getState = origGetChatState;
    ChatHistoryStore.upsertSession = origUpsertChat;
    ChatHistoryStore.setActiveSession = origSetActiveChat;
    ChatHistoryStore.deleteSession = origDeleteChat;
    ChatHistoryStore.clearAll = origClearChat;
    AIClient.listGeminiModels = origListModels;
    AIClient.generateChat = origChat;
    AIClient.generate = origGen;
    UiAgentService.executeMainWorldAction = origMain;
    UiAgentService.planNextUiStep = origPlan;
  }
});
