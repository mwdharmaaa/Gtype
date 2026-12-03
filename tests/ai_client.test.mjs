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
    assert.ok(calls[0].body.generationConfig.maxOutputTokens >= 32768, "Output token limit must handle multi-chapter rewrites");
    assert.equal(calls[1].body.systemInstruction, undefined, "Fallback retry strips systemInstruction");
    assert.ok(calls[0].body.contents[1].parts[0].text.includes("Koi Paper"));

    // Multi-chapter outline should be injected into active document turn context
    await AIClient.generateChat(
      { provider: "gemini", apiKey: "g-key", model: "gemini-3.5-flash" },
      {
        prompt: "Humanize seluruh dokumen",
        mode: "discuss",
        pageProfile: {
          docTitle: "Skripsi Lengkap",
          fontFamily: "Times New Roman",
          fontSize: "12pt",
          lineSpacing: "1.5",
          alignment: "Justify",
          margins: "4-4-3-3 cm",
          outline: ["BAB I PENDAHULUAN", "BAB II TINJAUAN PUSTAKA", "BAB III METODOLOGI"]
        }
      }
    );
    const multiCall = calls[calls.length - 1];
    assert.ok(multiCall.body.contents[0].parts[0].text.includes("BAB II TINJAUAN PUSTAKA"));
    assert.ok(multiCall.body.contents[0].parts[0].text.includes("BAB III METODOLOGI"));

    await AIClient.generateChat(
      { provider: "gemini", apiKey: "g-key", model: "gemini-3.5-flash" },
      {
        prompt: "Sesuai isinya, jadi daftar pustakanya cuma 2?",
        mode: "chat",
        pageProfile: {
          docTitle: "Penelitian Yoghurt",
          fullText: "Fermentasi yoghurt susu sapi.\nDAFTAR PUSTAKA\nA (2020)\nB (2021)"
        }
      }
    );
    const chatCall = calls[calls.length - 1];
    assert.ok(chatCall.body.generationConfig.temperature <= 0.35);
    assert.ok(chatCall.body.contents[0].parts[0].text.includes("Diskusi Tanya Jawab Murni"));
    assert.equal(AIClient.normalizeGeminiModel("gemini-2.5-flash"), "gemini-3.8-flash");
    assert.equal(AIClient.normalizeGeminiModel("gemini-3.5-flash"), "gemini-3.8-flash");
    assert.equal(AIClient.normalizeGeminiModel("gemini-2.5-pro"), "gemini-3.8-pro");
    assert.ok(chatCall.url.includes("gemini-3.8-flash"), "Minimum default Gemini model must be at least gemini-3.8-flash");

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

    // Verify multimodal inlineData attachments (image + PDF + text) pass into Gemini payload
    calls.length = 0;
    globalThis.fetch = async (url, init) => {
      const body = JSON.parse(init.body);
      calls.push({ url, body });
      return {
        ok: true,
        status: 200,
        json: async () => ({ candidates: [{ content: { parts: [{ text: "Analisis lampiran selesai." }] } }] })
      };
    };
    const mmRes = await AIClient.generateChat(
      { provider: "gemini", apiKey: "g-key", model: "gemini-3.5-flash" },
      {
        prompt: "Ringkas foto tabel dan jurnal PDF ini.",
        mode: "discuss",
        attachments: [
          { kind: "inline", name: "tabel.png", mimeType: "image/png", data: "iVBORw0KGgo=", sizeBytes: 120 },
          { kind: "inline", name: "jurnal.pdf", mimeType: "application/pdf", data: "JVBERi0xLjQ=", sizeBytes: 400 },
          { kind: "text", name: "catatan.txt", mimeType: "text/plain", textContent: "Catatan tambahan", sizeBytes: 16 }
        ]
      }
    );
    assert.equal(mmRes, "Analisis lampiran selesai.");
    const sentParts = calls[0].body.contents[0].parts;
    assert.ok(sentParts[0].text.includes("catatan.txt"));
    assert.ok(sentParts[0].text.includes("Catatan tambahan"));
    assert.deepEqual(sentParts[1], { inlineData: { mimeType: "image/png", data: "iVBORw0KGgo=" } });
    assert.deepEqual(sentParts[2], { inlineData: { mimeType: "application/pdf", data: "JVBERi0xLjQ=" } });

    // Skip redundant retries on 404 and fall back cleanly to live v1beta/models discovery
    calls.length = 0;
    globalThis.fetch = async (url, init) => {
      calls.push({ url });
      if (url.includes("/v1beta/models?key=")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            models: [
              { name: "models/text-embedding-004", supportedGenerationMethods: ["embedContent"] },
              { name: "models/gemini-4-hydrogen", displayName: "Gemini 4 Hydrogen", supportedGenerationMethods: ["generateContent"] }
            ]
          })
        };
      }
      if (url.includes("gemini-4-hydrogen:generateContent")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ candidates: [{ content: { parts: [{ text: "Fallback hydrogen ok" }] } }] })
        };
      }
      return {
        ok: false,
        status: 404,
        statusText: "Not Found",
        json: async () => ({ error: { message: "Model not found" } })
      };
    };

    const listed = await AIClient.listGeminiModels("g-key");
    assert.deepEqual(listed.map((m) => m.id), ["gemini-4-hydrogen"]);

    calls.length = 0;
    const discoveredRes = await AIClient.executeGemini({
      apiKey: "g-key",
      model: "gemini-3.8-flash",
      prompt: "Tes"
    });
    assert.equal(discoveredRes, "Fallback hydrogen ok");
    const firstModelHits = calls.filter((c) => c.url.includes("gemini-3.8-flash:generateContent")).length;
    assert.equal(firstModelHits, 1, "404 Not Found should immediately skip to next model without retrying twice");

    // When all models return 503 high demand, error message must name the chosen primary model clearly
    globalThis.fetch = async (url) => {
      if (url.includes("/v1beta/models?key=")) {
        return { ok: true, status: 200, json: async () => ({ models: [] }) };
      }
      return {
        ok: false,
        status: 503,
        statusText: "Service Unavailable",
        json: async () => ({ error: { message: "This model is currently experiencing high demand." } })
      };
    };
    await assert.rejects(
      () => AIClient.executeGemini({ apiKey: "g-key", model: "gemini-3.8-flash", prompt: "Hi", retryDelayMs: 1 }),
      (err) => err.message.includes("gemini-3.8-flash") && err.message.includes("503")
    );
  } finally {
    globalThis.fetch = origFetch;
  }
});
