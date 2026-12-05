/**
 * mana.ai - Background Service Worker
 * Manages mana.ai Google Docs orchestration, multi-provider AI routing, and cross-context messaging.
 */

import { StorageService } from "./src/core/storage_service.js";
import { ChatHistoryStore } from "./src/core/chat_history_store.js";
import { AIClient } from "./src/core/ai_client.js";
import { PromptTemplates } from "./src/core/prompt_templates.js";
import { UiAgentService } from "./src/core/ui_agent_service.js";
import { decodeModelChoice, normalizeProviderId } from "./src/core/provider_registry.js";
import { ProviderAdapters } from "./src/core/provider_adapters.js";

chrome.runtime.onInstalled.addListener(() => {
  ChatHistoryStore.migrateIfNeeded().catch((err) => {
    console.warn("Chat history migration:", err);
  });
  if (chrome.sidePanel && chrome.sidePanel.setPanelBehavior) {
    chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch((err) => {
      console.warn("Side panel behavior setup fallback:", err);
    });
  }
});

if (chrome.action && chrome.action.onClicked) {
  chrome.action.onClicked.addListener(async (tab) => {
    if (tab && tab.id && chrome.sidePanel && chrome.sidePanel.open) {
      await chrome.sidePanel.open({ tabId: tab.id }).catch(() => {});
    }
  });
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || !message.type) return false;

  if (message.type === "PING") {
    sendResponse({ status: "PONG", version: "2.0.0" });
    return false;
  }

  if (message.type === "GET_ACTIVE_TAB") {
    chrome.tabs.query({ active: true, currentWindow: true }).then(([tab]) => {
      sendResponse({ tab: tab || null });
    }).catch((err) => {
      sendResponse({ tab: null, error: err.message });
    });
    return true;
  }

  if (message.type === "GET_SETTINGS") {
    (async () => {
      try {
        const settings = await StorageService.getSettings();
        sendResponse({ success: true, settings });
      } catch (err) {
        sendResponse({ success: false, error: err.message });
      }
    })();
    return true;
  }

  if (message.type === "SAVE_SETTINGS") {
    (async () => {
      try {
        const ok = await StorageService.saveSettings(message.settings || {});
        const updated = await StorageService.getSettings();
        sendResponse({ success: Boolean(ok), settings: updated });
      } catch (err) {
        sendResponse({ success: false, error: err.message });
      }
    })();
    return true;
  }

  if (message.type === "GET_CHAT_STATE") {
    (async () => {
      try {
        const state = await ChatHistoryStore.getState(message.docKey || "doc:global");
        sendResponse({ success: true, ...state });
      } catch (err) {
        sendResponse({ success: false, sessions: [], activeByDoc: {}, activeSessionId: null, error: err.message });
      }
    })();
    return true;
  }

  if (message.type === "UPSERT_CHAT_SESSION") {
    (async () => {
      try {
        const res = await ChatHistoryStore.upsertSession(message.session);
        sendResponse({ success: Boolean(res.ok), ...res });
      } catch (err) {
        sendResponse({ success: false, error: err.message });
      }
    })();
    return true;
  }

  if (message.type === "SET_ACTIVE_CHAT_SESSION") {
    (async () => {
      try {
        const res = await ChatHistoryStore.setActiveSession(message.docKey || "doc:global", message.sessionId || null);
        sendResponse({ success: Boolean(res.ok), ...res });
      } catch (err) {
        sendResponse({ success: false, error: err.message });
      }
    })();
    return true;
  }

  if (message.type === "DELETE_CHAT_SESSION") {
    (async () => {
      try {
        const res = await ChatHistoryStore.deleteSession(message.sessionId, message.docKey || "doc:global");
        sendResponse({ success: Boolean(res.ok), ...res });
      } catch (err) {
        sendResponse({ success: false, error: err.message });
      }
    })();
    return true;
  }

  if (message.type === "CLEAR_CHAT_SESSIONS") {
    (async () => {
      try {
        const res = await ChatHistoryStore.clearAll();
        sendResponse({ success: Boolean(res.ok), ...res });
      } catch (err) {
        sendResponse({ success: false, error: err.message });
      }
    })();
    return true;
  }

  if (message.type === "LIST_GEMINI_MODELS") {
    (async () => {
      try {
        const settings = await StorageService.getSettings();
        const models = await AIClient.listGeminiModels(settings.apiKeys?.gemini || settings.apiKey);
        sendResponse({ success: true, models });
      } catch (err) {
        sendResponse({ success: false, models: [], error: err.message });
      }
    })();
    return true;
  }

  if (message.type === "LIST_PROVIDER_MODELS") {
    (async () => {
      try {
        const settings = await StorageService.getSettings();
        const pid = normalizeProviderId(message.provider || settings.provider);
        const fallbackKey = pid === "opencode-go"
          ? (settings.apiKeys?.["opencode-go"] || settings.apiKeys?.opencode || "")
          : (pid === "opencode" ? (settings.apiKeys?.opencode || settings.apiKeys?.["opencode-go"] || "") : (settings.apiKeys?.[pid] || ""));
        const key = message.apiKey !== undefined ? message.apiKey : fallbackKey;
        const baseUrl = message.baseUrl || (
          pid === "custom"
            ? settings.customBaseUrl
            : (pid === "opencode-go" ? settings.opencodeGoBaseUrl : (pid === "opencode" ? settings.opencodeBaseUrl : ""))
        );
        const models = await ProviderAdapters.listProviderModels({
          provider: pid,
          apiKey: key,
          baseUrl
        });
        sendResponse({ success: true, provider: pid, models });
      } catch (err) {
        sendResponse({ success: false, models: [], error: err.message });
      }
    })();
    return true;
  }

  if (message.type === "TEST_PROVIDER_KEY") {
    (async () => {
      try {
        const settings = await StorageService.getSettings();
        const pid = normalizeProviderId(message.provider || settings.provider);
        const fallbackKey = pid === "opencode-go"
          ? (settings.apiKeys?.["opencode-go"] || settings.apiKeys?.opencode || "")
          : (pid === "opencode" ? (settings.apiKeys?.opencode || settings.apiKeys?.["opencode-go"] || "") : (settings.apiKeys?.[pid] || ""));
        const key = message.apiKey !== undefined ? message.apiKey : fallbackKey;
        const baseUrl = message.baseUrl || (
          pid === "custom"
            ? settings.customBaseUrl
            : (pid === "opencode-go" ? settings.opencodeGoBaseUrl : (pid === "opencode" ? settings.opencodeBaseUrl : ""))
        );
        const res = await ProviderAdapters.testProviderConnection({
          provider: pid,
          apiKey: key,
          baseUrl,
          model: message.model || settings.model
        });
        sendResponse(res);
      } catch (err) {
        sendResponse({ ok: false, error: err.message });
      }
    })();
    return true;
  }

  if (message.type === "EXECUTE_AGENT_PROMPT" || message.type === "ASK_GEMINI") {
    (async () => {
      try {
        const { prompt, history = [], mode = "discuss", selectedContext = "", pageProfile = null, attachments = [], model, provider } = message;
        const baseSettings = await StorageService.getSettings();
        let settings = { ...baseSettings };
        if (model && typeof model === "string") {
          const decoded = decodeModelChoice(model, provider || baseSettings.provider);
          settings.provider = provider ? normalizeProviderId(provider) : decoded.provider;
          settings.model = decoded.model;
        } else if (provider && typeof provider === "string") {
          settings.provider = normalizeProviderId(provider);
        }
        settings.apiKey = settings.apiKeys?.[settings.provider] ?? settings.apiKey ?? "";
        AIClient._lastGrounding = null;
        const text = await AIClient.generateChat(settings, {
          prompt,
          history,
          mode,
          selectedContext,
          pageProfile,
          attachments
        });
        const grounding = AIClient._lastGrounding;
        AIClient._lastGrounding = null;
        const payload = { success: true, text };
        if (grounding && ((grounding.sources && grounding.sources.length > 0) || (grounding.queries && grounding.queries.length > 0))) {
          payload.grounding = grounding;
        }
        sendResponse(payload);
      } catch (err) {
        sendResponse({ success: false, error: err.message });
      }
    })();
    return true;
  }

  if (message.type === "REFINE_TEXT") {
    (async () => {
      try {
        const { text, refineType } = message;
        const settings = await StorageService.getSettings();
        const fullPrompt = PromptTemplates.refine(text, refineType);
        const refined = await AIClient.generate(settings, fullPrompt);
        sendResponse({ success: true, text: refined });
      } catch (err) {
        sendResponse({ success: false, error: err.message });
      }
    })();
    return true;
  }

  if (message.type === "EXECUTE_MAIN_UI_ACTION") {
    (async () => {
      try {
        let tabId = sender?.tab?.id;
        if (!tabId) {
          const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
          tabId = tab?.id;
        }
        const res = await UiAgentService.executeMainWorldAction(tabId, message.action, message.target || {});
        sendResponse(res);
      } catch (err) {
        sendResponse({ success: false, error: err.message });
      }
    })();
    return true;
  }

  if (message.type === "RUN_DOCS_UI_STEP") {
    (async () => {
      try {
        const settings = await StorageService.getSettings();
        const decision = await UiAgentService.planNextUiStep(settings, message);
        sendResponse(decision);
      } catch (err) {
        sendResponse({ done: true, rationale: err.message });
      }
    })();
    return true;
  }

  return false;
});
