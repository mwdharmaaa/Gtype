/**
 * mana.ai - Provider Registry & Key Sanitization
 * Central definitions for supported AI providers, endpoints, default models, and composite selection keys.
 */

export const PROVIDER_IDS = ["gemini", "openai", "anthropic", "openrouter", "opencode-go", "opencode", "custom"];

export const PROVIDER_REGISTRY = {
  gemini: {
    id: "gemini",
    label: "Google Gemini",
    protocol: "gemini",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta",
    defaultModel: "gemini-3.8-flash",
    keyPlaceholder: "AIza...",
    models: [
      { id: "gemini-3.8-flash", label: "Gemini 3.8 Flash" },
      { id: "gemini-3.8-pro", label: "Gemini 3.8 Pro" },
      { id: "gemini-4-hydrogen", label: "Gemini 4 Hydrogen" },
      { id: "gemini-4-carbon", label: "Gemini 4 Carbon" },
      { id: "gemini-3.6-flash", label: "Gemini 3.6 Flash" }
    ]
  },
  openai: {
    id: "openai",
    label: "OpenAI",
    protocol: "openai_compatible",
    baseUrl: "https://api.openai.com/v1",
    defaultModel: "gpt-4o",
    keyPlaceholder: "sk-...",
    models: [
      { id: "gpt-4o", label: "GPT-4o" },
      { id: "gpt-4.1", label: "GPT-4.1" },
      { id: "o3-mini", label: "o3-mini" }
    ]
  },
  anthropic: {
    id: "anthropic",
    label: "Anthropic Claude",
    protocol: "anthropic",
    baseUrl: "https://api.anthropic.com/v1",
    defaultModel: "claude-sonnet-4-5",
    keyPlaceholder: "sk-ant-...",
    models: [
      { id: "claude-sonnet-4-5", label: "Claude Sonnet 4.5" },
      { id: "claude-3-7-sonnet-latest", label: "Claude 3.7 Sonnet" },
      { id: "claude-3-5-haiku-latest", label: "Claude 3.5 Haiku" }
    ]
  },
  openrouter: {
    id: "openrouter",
    label: "OpenRouter",
    protocol: "openai_compatible",
    baseUrl: "https://openrouter.ai/api/v1",
    defaultModel: "anthropic/claude-sonnet-4",
    keyPlaceholder: "sk-or-...",
    models: [
      { id: "anthropic/claude-sonnet-4", label: "Claude Sonnet 4 (OpenRouter)" },
      { id: "openai/gpt-4o", label: "GPT-4o (OpenRouter)" },
      { id: "google/gemini-2.5-pro", label: "Gemini 2.5 Pro (OpenRouter)" },
      { id: "deepseek/deepseek-chat-v3-0324", label: "DeepSeek V3 (OpenRouter)" }
    ]
  },
  "opencode-go": {
    id: "opencode-go",
    label: "OpenCode Go (Langganan)",
    protocol: "openai_compatible",
    baseUrl: "https://opencode.ai/zen/go/v1",
    defaultModel: "glm-5.4",
    keyPlaceholder: "OpenCode API Key...",
    models: [
      { id: "glm-5.4", label: "GLM-5.4 (Go)" },
      { id: "glm-5.3", label: "GLM-5.3 (Go)" },
      { id: "glm-5.3-flash", label: "GLM-5.3-Flash (Go)" },
      { id: "kimi-k3.1-pro", label: "Kimi K3.1 Pro (Go)" },
      { id: "kimi-k3", label: "Kimi K3 (Go)" },
      { id: "deepseek-v4.1-flash", label: "DeepSeek V4.1 Flash (Go)" },
      { id: "deepseek-v4-pro", label: "DeepSeek V4 Pro (Go)" },
      { id: "minimax-m4", label: "MiniMax M4 (Go)" },
      { id: "minimax-m3.1-flash", label: "MiniMax M3.1 Flash (Go)" },
      { id: "qwen4-max", label: "Qwen4 Max (Go)" },
      { id: "qwen3.8-max", label: "Qwen3.8 Max (Go)" },
      { id: "gpt-6-luna", label: "GPT-6 Luna (Go)" },
      { id: "claude-haiku-5-5", label: "Claude Haiku 5.5 (Go)" },
      { id: "gemini-4-argon", label: "Gemini 4 Argon (Go)" },
      { id: "grok-4.7", label: "Grok 4.7 (Go)" }
    ]
  },
  opencode: {
    id: "opencode",
    label: "OpenCode Zen (Balance)",
    protocol: "openai_compatible",
    baseUrl: "https://opencode.ai/zen/v1",
    defaultModel: "deepseek-v4-pro",
    keyPlaceholder: "OpenCode API Key...",
    models: [
      { id: "deepseek-v4-pro", label: "DeepSeek V4 Pro" },
      { id: "deepseek-v4.1-flash", label: "DeepSeek V4.1 Flash" },
      { id: "gpt-6.1-sol", label: "GPT-6.1 Sol" },
      { id: "claude-sonnet-5.5", label: "Claude Sonnet 5.5" },
      { id: "qwen3.6-plus-free", label: "Qwen 3.6 Plus Free" },
      { id: "glm-5.3", label: "GLM-5.3" }
    ]
  },
  custom: {
    id: "custom",
    label: "Custom OpenAI-Compatible",
    protocol: "openai_compatible",
    baseUrl: "",
    defaultModel: "",
    keyPlaceholder: "API Key endpoint kustom...",
    models: []
  }
};

export function normalizeProviderId(provider) {
  const key = String(provider || "").trim().toLowerCase();
  return PROVIDER_REGISTRY[key] ? key : "gemini";
}

export function getProviderMeta(provider) {
  return PROVIDER_REGISTRY[normalizeProviderId(provider)];
}

export function sanitizeApiKey(rawKey) {
  let key = String(rawKey || "").trim();
  if (!key) return "";
  key = key.replace(/^(?:GEMINI_API_KEY|OPENAI_API_KEY|ANTHROPIC_API_KEY|OPENROUTER_API_KEY|OPENCODE_API_KEY|API_KEY)\s*=\s*/i, "");
  key = key.replace(/^Bearer\s+/i, "");
  key = key.replace(/^['"`]+|['"`]+$/g, "");
  return key.replace(/[\r\n\t]+/g, "").trim();
}

export function getDefaultModelForProvider(provider, customModel = "") {
  const pid = normalizeProviderId(provider);
  if (pid === "custom") {
    return String(customModel || "").trim() || "gpt-4o-mini";
  }
  return PROVIDER_REGISTRY[pid].defaultModel;
}

export function encodeModelChoice(provider, modelId) {
  const pid = normalizeProviderId(provider);
  const mid = String(modelId || getDefaultModelForProvider(pid)).trim();
  return `${pid}::${mid}`;
}

export function decodeModelChoice(value, fallbackProvider = "gemini") {
  const raw = String(value || "").trim();
  const sep = raw.indexOf("::");
  if (sep > 0) {
    const pid = normalizeProviderId(raw.slice(0, sep));
    const mid = raw.slice(sep + 2).trim();
    return { provider: pid, model: mid || getDefaultModelForProvider(pid) };
  }
  const pid = normalizeProviderId(fallbackProvider);
  return { provider: pid, model: raw || getDefaultModelForProvider(pid) };
}
