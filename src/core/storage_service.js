/**
 * mana.ai - Storage Service
 * Unified settings and per-provider API key storage via chrome.storage.local with legacy migration.
 */

import {
  PROVIDER_IDS,
  normalizeProviderId,
  sanitizeApiKey,
  getDefaultModelForProvider
} from "./provider_registry.js";

const STORAGE_KEY = "mana_ai_settings";
const LEGACY_STORAGE_KEY = "docs_copilot_settings";

function emptyApiKeys() {
  return PROVIDER_IDS.reduce((acc, id) => {
    acc[id] = "";
    return acc;
  }, {});
}

const DEFAULT_SETTINGS = {
  provider: "gemini",
  apiKey: "",
  apiKeys: emptyApiKeys(),
  customBaseUrl: "",
  customModel: "",
  opencodeGoBaseUrl: "https://opencode.ai/zen/go/v1",
  opencodeBaseUrl: "https://opencode.ai/zen/v1",
  model: "gemini-3.8-flash",
  academicStyle: "formal-id",
  temperature: 0.35,
  autoCopyOnGenerate: true,
  speed: "0"
};

function resolveEffectiveApiKey(apiKeys, provider) {
  if (apiKeys[provider]) return apiKeys[provider];
  if (provider === "opencode-go") return apiKeys.opencode || "";
  if (provider === "opencode") return apiKeys["opencode-go"] || "";
  return "";
}

function normalizeModel(model, provider = "gemini") {
  if (!model) return getDefaultModelForProvider(provider);
  if (
    model.includes("gemini-3.5") ||
    model.includes("gemini-3.0") ||
    model.includes("gemini-2.5") ||
    model.includes("gemini-2.0") ||
    model.includes("gemini-1.5")
  ) {
    return model.includes("pro") ? "gemini-3.8-pro" : "gemini-3.8-flash";
  }
  return String(model).trim();
}

function mergeNormalizedSettings(raw = {}) {
  const provider = normalizeProviderId(raw.provider);
  const apiKeys = emptyApiKeys();
  if (raw.apiKeys && typeof raw.apiKeys === "object") {
    for (const id of PROVIDER_IDS) {
      apiKeys[id] = sanitizeApiKey(raw.apiKeys[id] || "");
    }
  }
  const legacySingleKey = sanitizeApiKey(raw.apiKey || "");
  if (legacySingleKey && !apiKeys[provider]) {
    apiKeys[provider] = legacySingleKey;
  }

  const customBaseUrl = String(raw.customBaseUrl || "").trim();
  const customModel = String(raw.customModel || "").trim();
  const opencodeGoBaseUrl = String(raw.opencodeGoBaseUrl || DEFAULT_SETTINGS.opencodeGoBaseUrl).trim() || DEFAULT_SETTINGS.opencodeGoBaseUrl;
  const opencodeBaseUrl = String(raw.opencodeBaseUrl || DEFAULT_SETTINGS.opencodeBaseUrl).trim() || DEFAULT_SETTINGS.opencodeBaseUrl;
  const model = normalizeModel(raw.model, provider);
  const rawTemp = Number(raw.temperature);
  const temperature = Number.isFinite(rawTemp)
    ? Math.min(1, Math.max(0, Math.round(rawTemp * 100) / 100))
    : DEFAULT_SETTINGS.temperature;

  return {
    ...DEFAULT_SETTINGS,
    ...raw,
    provider,
    apiKeys,
    apiKey: resolveEffectiveApiKey(apiKeys, provider),
    customBaseUrl,
    customModel,
    opencodeGoBaseUrl,
    opencodeBaseUrl,
    model,
    temperature
  };
}

function buildSettingsPatch(current, patch = {}) {
  const targetProvider = patch.provider !== undefined
    ? normalizeProviderId(patch.provider)
    : normalizeProviderId(current.provider);

  const nextApiKeys = { ...emptyApiKeys(), ...(current.apiKeys || {}) };
  if (patch.apiKeys && typeof patch.apiKeys === "object") {
    for (const id of PROVIDER_IDS) {
      if (patch.apiKeys[id] !== undefined) {
        nextApiKeys[id] = sanitizeApiKey(patch.apiKeys[id]);
      }
    }
  }
  if (patch.apiKey !== undefined) {
    nextApiKeys[targetProvider] = sanitizeApiKey(patch.apiKey);
  }

  const nextCustomBaseUrl = patch.customBaseUrl !== undefined
    ? String(patch.customBaseUrl || "").trim()
    : (current.customBaseUrl || "");
  const nextCustomModel = patch.customModel !== undefined
    ? String(patch.customModel || "").trim()
    : (current.customModel || "");
  const nextOpencodeGoBaseUrl = patch.opencodeGoBaseUrl !== undefined
    ? (String(patch.opencodeGoBaseUrl || "").trim() || DEFAULT_SETTINGS.opencodeGoBaseUrl)
    : (current.opencodeGoBaseUrl || DEFAULT_SETTINGS.opencodeGoBaseUrl);
  const nextOpencodeBaseUrl = patch.opencodeBaseUrl !== undefined
    ? (String(patch.opencodeBaseUrl || "").trim() || DEFAULT_SETTINGS.opencodeBaseUrl)
    : (current.opencodeBaseUrl || DEFAULT_SETTINGS.opencodeBaseUrl);

  const next = { ...patch };
  next.provider = targetProvider;
  next.apiKeys = nextApiKeys;
  next.apiKey = resolveEffectiveApiKey(nextApiKeys, targetProvider);
  next.customBaseUrl = nextCustomBaseUrl;
  next.customModel = nextCustomModel;
  next.opencodeGoBaseUrl = nextOpencodeGoBaseUrl;
  next.opencodeBaseUrl = nextOpencodeBaseUrl;

  if (next.model !== undefined) {
    next.model = normalizeModel(next.model, targetProvider);
  } else if (patch.provider !== undefined && patch.provider !== current.provider) {
    next.model = getDefaultModelForProvider(targetProvider, nextCustomModel);
  }

  if (next.temperature !== undefined) {
    const t = Number(next.temperature);
    next.temperature = Number.isFinite(t)
      ? Math.min(1, Math.max(0, Math.round(t * 100) / 100))
      : DEFAULT_SETTINGS.temperature;
  }
  return next;
}

export const StorageService = {
  async getSettings() {
    if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
      return new Promise((resolve) => {
        chrome.storage.local.get(DEFAULT_SETTINGS, (items) => {
          const merged = mergeNormalizedSettings(items);
          if (merged.model !== items?.model) {
            chrome.storage.local.set({ model: merged.model });
          }
          resolve(merged);
        });
      });
    }

    try {
      const stored = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_STORAGE_KEY);
      return stored ? mergeNormalizedSettings(JSON.parse(stored)) : mergeNormalizedSettings({});
    } catch {
      return mergeNormalizedSettings({});
    }
  },

  async saveSettings(newSettings = {}) {
    const current = await this.getSettings();
    const sanitized = buildSettingsPatch(current, newSettings);
    if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
      return new Promise((resolve) => {
        chrome.storage.local.set(sanitized, () => {
          resolve(true);
        });
      });
    }

    try {
      const merged = mergeNormalizedSettings({ ...current, ...sanitized });
      localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
      localStorage.setItem(LEGACY_STORAGE_KEY, JSON.stringify(merged));
      return true;
    } catch {
      return false;
    }
  }
};
