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

    // 3. OpenAI bibliography search enriches prompt via Crossref/OpenAlex and populates grounding
    calls.length = 0;
    globalThis.fetch = async (url, init) => {
      if (url.includes("api.crossref.org")) {
        return {
          ok: true,
          json: async () => ({
            message: {
              items: [
                {
                  title: ["Yoghurt Fermentation Study"],
                  author: [{ family: "Putra", given: "Adi" }],
                  published: { "date-parts": [[2023]] },
                  "container-title": ["Jurnal Biologi"],
                  URL: "https://doi.org/10.9999/jb.2023"
                }
              ]
            }
          })
        };
      }
      if (url.includes("api.openalex.org") || url.includes("wikipedia.org")) {
        return { ok: false, status: 503, json: async () => ({}) };
      }
      const body = JSON.parse(init.body);
      calls.push({ url, body });
      return {
        ok: true,
        status: 200,
        json: async () => ({ choices: [{ message: { content: "Putra, A. (2023). Yoghurt Fermentation Study." } }] })
      };
    };

    const oaiDetailed = await AIClient.generateChatDetailed(
      { provider: "openai", apiKey: "o-key", model: "gpt-4o" },
      { prompt: "Carikan daftar pustaka tentang yoghurt", mode: "chat" }
    );
    assert.ok(oaiDetailed.text.includes("Putra"));
    assert.equal(oaiDetailed.grounding.sources[0].uri, "https://doi.org/10.9999/jb.2023");
    assert.ok(calls[0].body.messages[1].content.includes("HASIL PENCARIAN REFERENSI TERVERIFIKASI"));

    // 4. HTTP 429 quota exceeded on google_search tools falls back to plain Gemini + WebResearchService
    calls.length = 0;
    globalThis.fetch = async (url, init) => {
      if (url.includes("api.crossref.org")) {
        return {
          ok: true,
          json: async () => ({
            message: {
              items: [
                {
                  title: ["Biologi SMP Kelas IX: Bioteknologi Pangan"],
                  author: [{ family: "Kementerian Pendidikan", given: "T." }],
                  published: { "date-parts": [[2022]] },
                  "container-title": ["Kemdikbudristek"],
                  URL: "https://buku.kemdikbud.go.id/ipa-smp"
                }
              ]
            }
          })
        };
      }
      if (url.includes("api.openalex.org") || url.includes("wikipedia.org")) {
        return { ok: false, status: 503, json: async () => ({}) };
      }
      const body = JSON.parse(init.body);
      calls.push({ url, body });
      if (body.tools) {
        return {
          ok: false,
          status: 429,
          statusText: "Too Many Requests",
          json: async () => ({ error: { message: "You exceeded your current quota, please check your plan and billing details." } })
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({ candidates: [{ content: { parts: [{ text: "Daftar Pustaka:\nKementerian Pendidikan (2022)." }] } }] })
      };
    };

    const quotaFallback = await AIClient.generateChatDetailed(
      { provider: "gemini", apiKey: "g-key", model: "gemini-3.8-flash" },
      { prompt: "coba sekarang cariin daftar pustaka yang relevan", mode: "chat" }
    );
    assert.ok(quotaFallback.text.includes("Kementerian Pendidikan"));
    assert.equal(quotaFallback.grounding.sources[0].uri, "https://buku.kemdikbud.go.id/ipa-smp");
    assert.ok(calls.some((c) => !c.body.tools && c.body.contents[0].parts[0].text.includes("HASIL PENCARIAN REFERENSI TERVERIFIKASI")));

    // 5. All models returning HTTP 429 quota exceeded should report 429 quota error (NOT false 503 high demand)
    globalThis.fetch = async (url) => {
      if (url.includes("/v1beta/models?key=")) return { ok: true, status: 200, json: async () => ({ models: [] }) };
      return {
        ok: false,
        status: 429,
        statusText: "Too Many Requests",
        json: async () => ({ error: { message: "You exceeded your current quota, please check your plan and billing details." } })
      };
    };
    await assert.rejects(
      () => AIClient.executeGemini({ apiKey: "g-key", model: "gemini-3.8-flash", prompt: "Hi", retryDelayMs: 1 }),
      (err) => err.message.includes("429") && /kuota|quota/i.test(err.message) && !err.message.includes("503 high demand")
    );
  } finally {
    globalThis.fetch = origFetch;
  }
});
