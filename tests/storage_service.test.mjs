import test from "node:test";
import assert from "node:assert/strict";
import { StorageService } from "../src/core/storage_service.js";

test("StorageService normalizes deprecated Gemini models and supports both chrome.storage.local and localStorage", async () => {
  const savedWrites = [];
  globalThis.chrome = {
    storage: {
      local: {
        get(_defaults, cb) {
          cb({ provider: "gemini", apiKey: "k1", model: "gemini-1.5-pro", temperature: 0.4 });
        },
        set(obj, cb) {
          savedWrites.push(obj);
          if (cb) cb();
        }
      }
    }
  };

  const settings = await StorageService.getSettings();
  assert.equal(settings.model, "gemini-3.8-pro");
  assert.equal(savedWrites[0].model, "gemini-3.8-pro");

  await StorageService.saveSettings({ temperature: 0.25 });
  assert.equal(savedWrites[1].temperature, 0.25);

  // Fallback to localStorage when chrome.storage is absent
  delete globalThis.chrome;
  const store = new Map([["docs_copilot_settings", JSON.stringify({ model: "gemini-2.0-flash", apiKey: "ls-key" })]]);
  globalThis.localStorage = {
    getItem: (k) => store.get(k) || null,
    setItem: (k, v) => store.set(k, v)
  };

  const lsSettings = await StorageService.getSettings();
  assert.equal(lsSettings.model, "gemini-3.5-flash");
  assert.equal(lsSettings.apiKey, "ls-key");

  const ok = await StorageService.saveSettings({ provider: "openai", temperature: 9, model: "gemini-1.5-flash" });
  assert.equal(ok, true);
  const storedObj = JSON.parse(store.get("docs_copilot_settings"));
  assert.equal(storedObj.provider, "openai");
  assert.equal(storedObj.temperature, 1);
  assert.equal(storedObj.model, "gemini-3.5-flash");
});
