/**
 * mana.ai - Provider Adapters
 * Execution, model discovery, and live key validation for OpenAI-compatible (OpenAI, OpenRouter, OpenCode Zen, Custom) and Anthropic Claude.
 */

import {
  PROVIDER_REGISTRY,
  normalizeProviderId,
  sanitizeApiKey,
  getProviderMeta
} from "./provider_registry.js";

const DEFAULT_TIMEOUT_MS = 75000;

export function resolveProviderBaseUrl(provider, settings = {}) {
  const pid = normalizeProviderId(provider);
  if (pid === "custom") {
    return String(settings?.customBaseUrl || "").trim().replace(/\/+$/, "");
  }
  if (pid === "opencode-go") {
    return String(settings?.opencodeGoBaseUrl || PROVIDER_REGISTRY["opencode-go"].baseUrl).trim().replace(/\/+$/, "");
  }
  if (pid === "opencode") {
    return String(settings?.opencodeBaseUrl || PROVIDER_REGISTRY.opencode.baseUrl).trim().replace(/\/+$/, "");
  }
  return PROVIDER_REGISTRY[pid].baseUrl;
}

export function buildProviderHeaders(provider, apiKey, extra = {}) {
  const pid = normalizeProviderId(provider);
  const cleanKey = sanitizeApiKey(apiKey);
  if (pid === "anthropic") {
    return {
      "Content-Type": "application/json",
      "x-api-key": cleanKey,
      "anthropic-version": "2023-06-01",
      "anthropic-dangerous-direct-browser-access": "true"
    };
  }
  const headers = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${cleanKey}`
  };
  if (pid === "openrouter") {
    headers["HTTP-Referer"] = "https://docs.google.com";
    headers["X-Title"] = "mana.ai";
  }
  if (pid === "opencode-go" || pid === "opencode") {
    headers["x-opencode-session"] = String(extra?.sessionId || "mana-ai-docs-session").trim() || "mana-ai-docs-session";
  }
  return headers;
}

function buildChatCompletionsUrl(baseUrl) {
  const clean = String(baseUrl || "").trim().replace(/\/+$/, "");
  if (!clean) throw new Error("Base URL endpoint kustom belum diisi di Pengaturan.");
  return /\/chat\/completions$/i.test(clean) ? clean : `${clean}/chat/completions`;
}

function toAnthropicMessages(messages = [], prompt = "") {
  const src = Array.isArray(messages) && messages.length > 0
    ? messages
    : (prompt ? [{ role: "user", content: prompt }] : []);
  const out = [];
  for (const m of src) {
    if (!m) continue;
    const role = (m.role === "assistant" || m.role === "model") ? "assistant" : "user";
    if (Array.isArray(m.content)) {
      const blocks = [];
      for (const part of m.content) {
        if (part?.type === "text" && part.text) {
          blocks.push({ type: "text", text: part.text });
        } else if (part?.type === "image_url" && typeof part.image_url?.url === "string") {
          const match = part.image_url.url.match(/^data:([^;]+);base64,(.+)$/i);
          if (match) {
            blocks.push({
              type: "image",
              source: { type: "base64", media_type: match[1], data: match[2] }
            });
          }
        }
      }
      if (blocks.length > 0) out.push({ role, content: blocks });
    } else {
      const text = String(m.content !== undefined ? m.content : (m.text || "")).trim();
      if (text) out.push({ role, content: text });
    }
  }
  return out;
}

async function fetchWithTimeout(url, options, timeoutLabel = "Server AI") {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    try {
      controller.abort(new Error(`Batas waktu (timeout) terlampaui. ${timeoutLabel} membutuhkan waktu lebih lama.`));
    } catch {
      controller.abort();
    }
  }, DEFAULT_TIMEOUT_MS);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (err) {
    if (err?.name === "AbortError" || (err?.message && err.message.toLowerCase().includes("abort"))) {
      throw new Error(`Permintaan timeout: ${timeoutLabel} membutuhkan waktu lebih lama untuk merespons permintaan ini.`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export const ProviderAdapters = {
  resolveProviderBaseUrl,
  buildProviderHeaders,

  async executeOpenAICompatible({ provider = "openai", apiKey, baseUrl, model, prompt, messages, systemDirective, temperature = 0.45, sessionId = "" }) {
    const pid = normalizeProviderId(provider);
    const meta = getProviderMeta(pid);
    const cleanKey = sanitizeApiKey(apiKey);
    if (!cleanKey) {
      throw new Error(`${meta.label} API Key belum diisi. Masukkan API Key di menu Pengaturan.`);
    }

    const endpoint = buildChatCompletionsUrl(baseUrl || resolveProviderBaseUrl(pid));
    const formattedMessages = [];
    if (systemDirective) formattedMessages.push({ role: "system", content: systemDirective });
    if (Array.isArray(messages) && messages.length > 0) {
      for (const m of messages) {
        if (!m) continue;
        formattedMessages.push({
          role: (m.role === "assistant" || m.role === "model") ? "assistant" : "user",
          content: m.content !== undefined ? m.content : (m.text || "")
        });
      }
    } else if (prompt) {
      formattedMessages.push({ role: "user", content: prompt });
    }

    const payload = {
      model: model || meta.defaultModel || "gpt-4o",
      messages: formattedMessages,
      temperature: parseFloat(temperature) || 0.35,
      max_tokens: 8192
    };

    const response = await fetchWithTimeout(endpoint, {
      method: "POST",
      headers: buildProviderHeaders(pid, cleanKey, { sessionId }),
      body: JSON.stringify(payload)
    }, meta.label);

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      const message = errorData.error?.message || errorData.message || `HTTP ${response.status}: ${response.statusText}`;
      throw new Error(`${meta.label} API Error: ${message}`);
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content;
    if (!content) {
      throw new Error(`Model ${meta.label} tidak mengembalikan konten balasan.`);
    }
    return String(content).trim();
  },

  async executeAnthropic({ apiKey, model, prompt, messages, systemDirective, temperature = 0.45 }) {
    const cleanKey = sanitizeApiKey(apiKey);
    if (!cleanKey) {
      throw new Error("Anthropic Claude API Key belum diisi. Masukkan API Key di menu Pengaturan.");
    }

    const endpoint = `${PROVIDER_REGISTRY.anthropic.baseUrl}/messages`;
    const payload = {
      model: model || PROVIDER_REGISTRY.anthropic.defaultModel,
      max_tokens: 8192,
      temperature: parseFloat(temperature) || 0.35,
      messages: toAnthropicMessages(messages, prompt)
    };
    if (systemDirective) payload.system = systemDirective;

    const response = await fetchWithTimeout(endpoint, {
      method: "POST",
      headers: buildProviderHeaders("anthropic", cleanKey),
      body: JSON.stringify(payload)
    }, "Anthropic Claude");

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      const message = errorData.error?.message || errorData.message || `HTTP ${response.status}: ${response.statusText}`;
      throw new Error(`Anthropic API Error: ${message}`);
    }

    const data = await response.json();
    const blocks = Array.isArray(data?.content) ? data.content : [];
    const text = blocks.filter((b) => b?.type === "text" && typeof b.text === "string").map((b) => b.text).join("").trim();
    if (!text) {
      throw new Error("Model Anthropic Claude tidak mengembalikan konten balasan.");
    }
    return text;
  },

  async listProviderModels({ provider = "gemini", apiKey = "", baseUrl = "" }) {
    const pid = normalizeProviderId(provider);
    const meta = getProviderMeta(pid);
    const cleanKey = sanitizeApiKey(apiKey);
    const fallback = meta.models || [];
    const isPublicOpencodeCatalog = pid === "opencode-go" || pid === "opencode";
    if (!cleanKey && !isPublicOpencodeCatalog) return fallback;

    try {
      if (pid === "gemini") {
        const res = await fetch(`${meta.baseUrl}/models?key=${encodeURIComponent(cleanKey)}`);
        if (!res.ok) return fallback;
        const data = await res.json().catch(() => ({}));
        const blockedRe = /(?:embedding|imagen|veo|tts|robotics|aqa|bisect)/i;
        const live = (data.models || [])
          .filter((m) => {
            const id = String(m?.name || "").replace(/^models\//i, "").trim();
            const methods = Array.isArray(m?.supportedGenerationMethods) ? m.supportedGenerationMethods : [];
            return id && id.toLowerCase().startsWith("gemini-") && !blockedRe.test(id) && (methods.length === 0 || methods.includes("generateContent"));
          })
          .map((m) => ({ id: String(m.name).replace(/^models\//i, "").trim(), label: m.displayName || m.name }));
        return live.length > 0 ? live : fallback;
      }

      const resolvedBase = (baseUrl || resolveProviderBaseUrl(pid)).replace(/\/+$/, "");
      if (!resolvedBase) return fallback;
      const headers = pid === "anthropic"
        ? buildProviderHeaders("anthropic", cleanKey)
        : (cleanKey ? { Authorization: `Bearer ${cleanKey}` } : {});
      const res = await fetch(`${resolvedBase}/models`, { headers });
      if (!res.ok) return fallback;
      const data = await res.json().catch(() => ({}));
      const list = Array.isArray(data?.data) ? data.data : [];
      const live = list
        .filter((m) => {
          if (!m?.id) return false;
          if (isPublicOpencodeCatalog) {
            const type = String(m.type || "").toLowerCase();
            const rec = String(m.recommended_api || "").toLowerCase();
            if (type === "embeddings" || rec === "embeddings" || rec === "systemone") return false;
          }
          return true;
        })
        .map((m) => ({
          id: m.id,
          label: pid === "opencode-go" ? `${m.name || m.id} (Go)` : (m.name || m.display_name || m.id)
        }));
      return live.length > 0 ? live : fallback;
    } catch {
      return fallback;
    }
  },

  async testProviderConnection({ provider = "gemini", apiKey = "", baseUrl = "", model = "" }) {
    const pid = normalizeProviderId(provider);
    const meta = getProviderMeta(pid);
    const cleanKey = sanitizeApiKey(apiKey);
    if (!cleanKey) return { ok: false, error: `${meta.label} API Key belum diisi.` };

    try {
      if (pid === "gemini") {
        const res = await fetch(`${meta.baseUrl}/models?key=${encodeURIComponent(cleanKey)}`);
        const data = await res.json().catch(() => ({}));
        if (!res.ok) return { ok: false, error: data.error?.message || `HTTP ${res.status}` };
        return { ok: true, count: Array.isArray(data.models) ? data.models.length : 0 };
      }

      const resolvedBase = (baseUrl || resolveProviderBaseUrl(pid)).replace(/\/+$/, "");
      if (!resolvedBase) return { ok: false, error: "Base URL belum diisi." };

      if (pid === "opencode-go" || pid === "opencode") {
        const res = await fetch(`${resolvedBase}/chat/completions`, {
          method: "POST",
          headers: buildProviderHeaders(pid, cleanKey, { sessionId: "mana-ai-key-test" }),
          body: JSON.stringify({
            model: model || meta.defaultModel,
            messages: [{ role: "user", content: "hi" }],
            max_tokens: 1
          })
        });
        const data = await res.json().catch(() => ({}));
        if (res.status === 401 || res.status === 403 || !res.ok) {
          return { ok: false, error: data.error?.message || data.message || `HTTP ${res.status}` };
        }
        return { ok: true };
      }

      const headers = pid === "anthropic"
        ? buildProviderHeaders("anthropic", cleanKey)
        : { Authorization: `Bearer ${cleanKey}` };
      const res = await fetch(`${resolvedBase}/models`, { headers });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return { ok: false, error: data.error?.message || data.message || `HTTP ${res.status}` };
      return { ok: true, count: Array.isArray(data.data) ? data.data.length : 0 };
    } catch (err) {
      return { ok: false, error: err?.message || "Gagal menghubungi server provider." };
    }
  }
};
