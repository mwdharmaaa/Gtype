import test from "node:test";
import assert from "node:assert/strict";
import {
  PROVIDER_IDS,
  PROVIDER_REGISTRY,
  sanitizeApiKey,
  normalizeProviderId,
  encodeModelChoice,
  decodeModelChoice
} from "../src/core/provider_registry.js";

test("ProviderRegistry defines all 7 providers including opencode-go and opencode and sanitizes accidental API key wrappers", () => {
  for (const id of ["gemini", "openai", "anthropic", "openrouter", "opencode-go", "opencode", "custom"]) {
    assert.ok(PROVIDER_IDS.includes(id));
    assert.ok(PROVIDER_REGISTRY[id]);
  }
  assert.equal(PROVIDER_REGISTRY["opencode-go"].baseUrl, "https://opencode.ai/zen/go/v1");
  assert.equal(PROVIDER_REGISTRY["opencode-go"].defaultModel, "glm-5.4");
  assert.equal(PROVIDER_REGISTRY.opencode.baseUrl, "https://opencode.ai/zen/v1");
  assert.equal(PROVIDER_REGISTRY.anthropic.protocol, "anthropic");

  assert.equal(sanitizeApiKey('  "AIzaSyTest123" \n'), "AIzaSyTest123");
  assert.equal(sanitizeApiKey("GEMINI_API_KEY='AIzaSyTest456'"), "AIzaSyTest456");
  assert.equal(sanitizeApiKey("Bearer sk-or-v1-abc"), "sk-or-v1-abc");
  assert.equal(normalizeProviderId("OpenCode"), "opencode");
  assert.equal(normalizeProviderId("unknown"), "gemini");

  const encoded = encodeModelChoice("opencode", "claude-sonnet-5.5");
  assert.equal(encoded, "opencode::claude-sonnet-5.5");
  assert.deepEqual(decodeModelChoice(encoded), { provider: "opencode", model: "claude-sonnet-5.5" });
  assert.deepEqual(decodeModelChoice("gpt-4o", "openai"), { provider: "openai", model: "gpt-4o" });
});
