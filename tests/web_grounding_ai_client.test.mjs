import test from "node:test";
import assert from "node:assert/strict";
import { AIClient } from "../src/core/ai_client.js";

test("AIClient enables google_search grounding, skips thought parts, extracts grounding sources, and retries cleanly if tools unsupported", async () => {
  const calls = [];
  const origFetch = globalThis.fetch;

  try {
    // 1. Happy path with google_search + url_context + multi-part response + groundingMetadata
    globalThis.fetch = async (url, init) => {
      const body = JSON.parse(init.body);
      calls.push({ url, body });
      return {
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [
            {
              content: {
                parts: [
                  { thought: true, text: "Internal thinking..." },
                  { text: "Berikut referensi nyata " },
                  { text: "tentang fermentasi yoghurt." }
                ]
              },
              groundingMetadata: {
                webSearchQueries: ["referensi pembuatan yoghurt IPA SMP"],
                groundingChunks: [
                  { web: { uri: "https://buku.kemdikbud.go.id/ipa-smp-9", title: "Buku IPA SMP Kelas IX" } },
                  { web: { uri: "https://buku.kemdikbud.go.id/ipa-smp-9", title: "Duplicate link" } },
                  { web: { uri: "https://scholar.google.com/example", title: "Jurnal Fermentasi Susu" } }
                ]
              }
            }
          ]
        })
      };
    };

    const res = await AIClient.generateChatDetailed(
      { provider: "gemini", apiKey: "g-key", model: "gemini-3.8-flash" },
      {
        prompt: "Cari referensi dari https://buku.kemdikbud.go.id tentang fermentasi yoghurt",
        mode: "chat"
      }
    );

    assert.equal(res.text, "Berikut referensi nyata tentang fermentasi yoghurt.");
    assert.deepEqual(res.grounding.queries, ["referensi pembuatan yoghurt IPA SMP"]);
    assert.equal(res.grounding.sources.length, 2);
    assert.equal(res.grounding.sources[0].title, "Buku IPA SMP Kelas IX");
    assert.ok(calls[0].body.tools.some((t) => t.google_search));
    assert.ok(calls[0].body.tools.some((t) => t.url_context));

    // 2. Fallback when model rejects tools with 400
    calls.length = 0;
    globalThis.fetch = async (url, init) => {
      const body = JSON.parse(init.body);
      calls.push({ url, body });
      if (body.tools) {
        return {
          ok: false,
          status: 400,
          statusText: "Bad Request",
          json: async () => ({ error: { message: "Unknown name \"google_search\" in tools" } })
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({ candidates: [{ content: { parts: [{ text: "Fallback without tools ok" }] } }] })
      };
    };

    const fallbackText = await AIClient.executeGemini({
      apiKey: "g-key",
      model: "gemini-3.8-flash",
      prompt: "Tes"
    });
    assert.equal(fallbackText, "Fallback without tools ok");
    assert.equal(calls.length, 2);
    assert.equal(calls[1].body.tools, undefined);
  } finally {
    globalThis.fetch = origFetch;
  }
});
