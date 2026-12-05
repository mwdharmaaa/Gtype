import test from "node:test";
import assert from "node:assert/strict";
import { StorageService } from "../src/core/storage_service.js";

test("StorageService normalizes deprecated Gemini models, persists per-provider apiKeys, and migrates legacy localStorage", async () => {
  const savedWrites = [];
  const mem = { provider: "gemini", apiKey: ' "k1" ', model: "gemini-1.5-pro", temperature: 0.4 };
  globalThis.chrome = {
    storage: {
      local: {
        get(_defaults, cb) {
          cb({ ...mem });
        },
        set(obj, cb) {
          Object.assign(mem, obj);
          savedWrites.push(obj);
          if (cb) cb();
        }
      }
    }
  };

  const settings = await StorageService.getSettings();
  assert.equal(settings.model, "gemini-3.8-pro");
  assert.equal(settings.apiKey, "k1");
  assert.equal(settings.apiKeys.gemini, "k1");
  assert.equal(savedWrites[0].model, "gemini-3.8-pro");

  await StorageService.saveSettings({ temperature: 0.25 });
  assert.equal(savedWrites[1].temperature, 0.25);

  await StorageService.saveSettings({
    provider: "opencode",
    apiKeys: { opencode: "oc-secret", openai: "oai-secret" },
    model: "deepseek-v4-pro"
  });
  const afterMulti = await StorageService.getSettings();
  assert.equal(afterMulti.provider, "opencode");
  assert.equal(afterMulti.apiKey, "oc-secret");
  assert.equal(afterMulti.apiKeys.gemini, "k1");
  assert.equal(afterMulti.apiKeys.openai, "oai-secret");
  assert.equal(afterMulti.apiKeys.opencode, "oc-secret");

  // Switching to opencode-go reuses opencode key automatically if opencode-go key is unset
  await StorageService.saveSettings({ provider: "opencode-go", model: "glm-5.4" });
  const afterGo = await StorageService.getSettings();
  assert.equal(afterGo.provider, "opencode-go");
  assert.equal(afterGo.apiKey, "oc-secret");

  // Fallback to localStorage when chrome.storage is absent
  delete globalThis.chrome;
  const store = new Map([["docs_copilot_settings", JSON.stringify({ model: "gemini-2.0-flash", apiKey: "ls-key" })]]);
  globalThis.localStorage = {
    getItem: (k) => store.get(k) || null,
    setItem: (k, v) => store.set(k, v)
  };

  const lsSettings = await StorageService.getSettings();
  assert.equal(lsSettings.model, "gemini-3.8-flash");
  assert.equal(lsSettings.apiKey, "ls-key");

  const ok = await StorageService.saveSettings({ provider: "openai", temperature: 9, model: "gemini-3.5-flash" });
  assert.equal(ok, true);
  const storedObj = JSON.parse(store.get("mana_ai_settings"));
  assert.equal(storedObj.provider, "openai");
  assert.equal(storedObj.temperature, 1);
  assert.equal(storedObj.model, "gemini-3.8-flash");
  assert.equal(storedObj.apiKeys.gemini, "ls-key");
});
