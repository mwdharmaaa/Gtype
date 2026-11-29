import test from "node:test";
import assert from "node:assert/strict";
import { AIClient } from "../src/core/ai_client.js";

test("AIClient validates missing keys, strips unsupported systemInstruction on retry, and routes OpenAI payloads", async () => {
  await assert.rejects(() => AIClient.executeGemini({ apiKey: "", prompt: "hi" }), /API Key belum diisi/);
  await assert.rejects(() => AIClient.executeOpenAI({ apiKey: "", prompt: "hi" }), /OpenAI API Key belum diisi/);

  const calls = [];
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    const body = JSON.parse(init.body);
    calls.push({ url, body });
    if (url.includes("generativelanguage.googleapis.com")) {
      if (body.systemInstruction) {
        return {
          ok: false,
          status: 400,
          statusText: "Bad Request",
          json: async () => ({ error: { message: "Unknown name \"systemInstruction\"" } })
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({ candidates: [{ content: { parts: [{ text: "Gemini ok" }] } }] })
      };
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({ choices: [{ message: { content: "OpenAI ok" } }] })
    };
  };

  try {
    const gem = await AIClient.generateChat(
      { provider: "gemini", apiKey: "g-key", model: "gemini-2.5-pro" },
      {
        prompt: "Ringkas bab 1",
        history: [{ role: "user", text: "Halo" }],
        mode: "discuss",
        pageProfile: { docTitle: "Koi Paper", fontFamily: "Times New Roman", fontSize: 12, lineSpacing: 1.5, alignment: "justify", margins: "4-4-3-3", lastHeading: "BAB 1" }
      }
    );
    assert.equal(gem, "Gemini ok");
    assert.ok(calls[0].url.includes("gemini-3.8-pro"), "Deprecated pro model should upgrade to gemini-3.8-pro");
    assert.equal(calls[1].body.systemInstruction, undefined, "Fallback retry strips systemInstruction");
    assert.ok(calls[0].body.contents[1].parts[0].text.includes("Koi Paper"));

    const oai = await AIClient.generateChat(
      { provider: "openai", apiKey: "o-key", model: "gpt-4o" },
      { prompt: "Perbaiki kalimat", selectedContext: "Kalimat sumber" }
    );
    assert.equal(oai, "OpenAI ok");
    const lastCall = calls[calls.length - 1];
    assert.equal(lastCall.body.model, "gpt-4o");
    assert.ok(lastCall.body.messages.some((m) => m.role === "user" && m.content.includes("Kalimat sumber")));

    globalThis.fetch = async () => ({
      ok: false,
      status: 401,
      statusText: "Unauthorized",
      json: async () => ({ error: { message: "Invalid OpenAI key" } })
    });
    await assert.rejects(() => AIClient.executeOpenAI({ apiKey: "bad", prompt: "hi" }), /OpenAI API Error: Invalid OpenAI key/);

    globalThis.fetch = async () => {
      const err = new Error("aborted");
      err.name = "AbortError";
      throw err;
    };
    await assert.rejects(() => AIClient.executeOpenAI({ apiKey: "k", prompt: "hi" }), /Permintaan timeout/);
  } finally {
    globalThis.fetch = origFetch;
  }
});
