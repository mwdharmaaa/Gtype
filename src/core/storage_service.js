/**
 * Docs Paper Copilot - Storage Service
 * Unified settings and credentials storage via chrome.storage.local.
 */

const DEFAULT_SETTINGS = {
  provider: "gemini",
  apiKey: "",
  model: "gemini-3.8-flash",
  academicStyle: "formal-id",
  temperature: 0.35,
  autoCopyOnGenerate: true,
  speed: "0"
};

function normalizeModel(model) {
  if (!model) return "gemini-3.8-flash";
  if (
    model.includes("gemini-3.5") ||
    model.includes("gemini-3.0") ||
    model.includes("gemini-2.5") ||
    model.includes("gemini-2.0") ||
    model.includes("gemini-1.5")
  ) {
    return model.includes("pro") ? "gemini-3.8-pro" : "gemini-3.8-flash";
  }
  return model;
}

function sanitizeSettingsPatch(patch = {}) {
  const next = { ...patch };
  if (next.model !== undefined) {
    next.model = normalizeModel(next.model);
  }
  if (next.provider !== undefined) {
    next.provider = next.provider === "openai" ? "openai" : "gemini";
  }
  if (next.temperature !== undefined) {
    const t = Number(next.temperature);
    next.temperature = Number.isFinite(t) ? Math.min(1, Math.max(0, Math.round(t * 100) / 100)) : DEFAULT_SETTINGS.temperature;
  }
  return next;
}

export const StorageService = {
  async getSettings() {
    if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
      return new Promise((resolve) => {
        chrome.storage.local.get(DEFAULT_SETTINGS, (items) => {
          const merged = { ...DEFAULT_SETTINGS, ...items };
          const normalized = normalizeModel(merged.model);
          if (normalized !== merged.model) {
            merged.model = normalized;
            chrome.storage.local.set({ model: normalized });
          }
          resolve(merged);
        });
      });
    }

    try {
      const stored = localStorage.getItem("docs_copilot_settings");
      const current = stored ? { ...DEFAULT_SETTINGS, ...JSON.parse(stored) } : DEFAULT_SETTINGS;
      current.model = normalizeModel(current.model);
      return current;
    } catch {
      return DEFAULT_SETTINGS;
    }
  },

  async saveSettings(newSettings) {
    const sanitized = sanitizeSettingsPatch(newSettings);
    if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
      return new Promise((resolve) => {
        chrome.storage.local.set(sanitized, () => {
          resolve(true);
        });
      });
    }

    try {
      const current = await this.getSettings();
      const merged = { ...current, ...sanitized };
      localStorage.setItem("docs_copilot_settings", JSON.stringify(merged));
      return true;
    } catch {
      return false;
    }
  }
};
