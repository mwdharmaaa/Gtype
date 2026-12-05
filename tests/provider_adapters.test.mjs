import test from "node:test";
import assert from "node:assert/strict";
import { ProviderAdapters } from "../src/core/provider_adapters.js";
import { AIClient } from "../src/core/ai_client.js";

test("ProviderAdapters routes OpenCode Zen, OpenRouter, Anthropic Claude, Custom endpoints, and validates keys", async () => {
  const calls = [];
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    const body = init.body ? JSON.parse(init.body) : null;
    calls.push({ url, method: init.method || "GET", headers: init.headers || {}, body });

    if (url.startsWith("https://opencode.ai/zen/v1/chat/completions")) {
      return {
        ok: true,
        status: 200,
        json: async () => ({ choices: [{ message: { content: "OpenCode ok" } }] })
      };
    }
    if (url.startsWith("https://openrouter.ai/api/v1/chat/completions")) {
      return {
        ok: true,
        status: 200,
        json: async () => ({ choices: [{ message: { content: "OpenRouter ok" } }] })
      };
    }
    if (url.startsWith("https://api.anthropic.com/v1/messages")) {
      return {
        ok: true,
        status: 200,
        json: async () => ({ content: [{ type: "text", text: "Claude ok" }] })
      };
    }
    if (url.startsWith("https://custom.example.ai/v1/chat/completions")) {
      return {
        ok: true,
        status: 200,
        json: async () => ({ choices: [{ message: { content: "Custom ok" } }] })
      };
    }
    if (url.includes("/v1beta/models?key=bad-key")) {
      return {
        ok: false,
        status: 400,
        json: async () => ({ error: { message: "API key not valid. Please pass a valid API key." } })
      };
    }
    if (url.includes("generativelanguage.googleapis.com") && url.includes("key=bad-key")) {
      return {
        ok: false,
        status: 400,
        statusText: "Bad Request",
        json: async () => ({ error: { message: "API key not valid. Please pass a valid API key." } })
      };
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({ data: [{ id: "deepseek-v4-pro", name: "DeepSeek V4 Pro" }] })
    };
  };

  try {
    const ocRes = await AIClient.generateChat(
      { provider: "opencode", apiKeys: { opencode: ' "oc-key-1" ' }, model: "deepseek-v4-pro" },
      { prompt: "Ringkas paragraf", mode: "chat" }
    );
    assert.equal(ocRes, "OpenCode ok");
    assert.equal(calls[0].url, "https://opencode.ai/zen/v1/chat/completions");
    assert.equal(calls[0].headers.Authorization, "Bearer oc-key-1");
    assert.equal(calls[0].body.model, "deepseek-v4-pro");

    const orRes = await AIClient.generateChat(
      { provider: "openrouter", apiKeys: { openrouter: "sk-or-1" }, model: "anthropic/claude-sonnet-4" },
      { prompt: "Bantu revisi", mode: "discuss" }
    );
    assert.equal(orRes, "OpenRouter ok");
    assert.equal(calls[1].headers["X-Title"], "mana.ai");

    const antRes = await AIClient.generateChat(
      { provider: "anthropic", apiKeys: { anthropic: "sk-ant-1" }, model: "claude-sonnet-4-5" },
      {
        prompt: "Review gambar ini",
        mode: "discuss",
        attachments: [{ kind: "inline", name: "img.png", mimeType: "image/png", data: "AAAA", sizeBytes: 10 }]
      }
    );
    assert.equal(antRes, "Claude ok");
    assert.equal(calls[2].headers["x-api-key"], "sk-ant-1");
    assert.equal(calls[2].headers["anthropic-dangerous-direct-browser-access"], "true");
    assert.equal(calls[2].body.messages[0].content[1].type, "image");

    const customRes = await AIClient.generateChat(
      { provider: "custom", apiKeys: { custom: "cust-1" }, customBaseUrl: "https://custom.example.ai/v1/", customModel: "my-local-llm" },
      { prompt: "Halo" }
    );
    assert.equal(customRes, "Custom ok");
    assert.equal(calls[3].body.model, "my-local-llm");

    // Gemini HTTP 400 API key not valid must fail fast on first model without looping 7 fallback models
    calls.length = 0;
    await assert.rejects(
      () => AIClient.executeGemini({ apiKey: "bad-key", model: "gemini-3.8-flash", prompt: "Hi" }),
      /Gemini API Key ditolak.*API key not valid/i
    );
    assert.equal(calls.length, 1, "Invalid API key 400 must fail immediately without fallback pool loop");

    const badTest = await ProviderAdapters.testProviderConnection({ provider: "gemini", apiKey: "bad-key" });
    assert.equal(badTest.ok, false);
    assert.ok(badTest.error.includes("API key not valid"));

    const ocModels = await ProviderAdapters.listProviderModels({ provider: "opencode", apiKey: "oc-key-1" });
    assert.equal(ocModels[0].id, "deepseek-v4-pro");
  } finally {
    globalThis.fetch = origFetch;
  }
});
