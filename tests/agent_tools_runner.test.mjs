import test from "node:test";
import assert from "node:assert/strict";
import { AgentToolsRunner } from "../src/core/agent_tools_runner.js";
import { AIClient } from "../src/core/ai_client.js";

test("AgentToolsRunner executes multi-turn Gemini functionCall -> search_web -> fetch_webpage -> final response", async () => {
  const origFetch = globalThis.fetch;
  let geminiTurn = 0;
  const geminiRequests = [];

  globalThis.fetch = async (url, init) => {
    if (url.includes("generativelanguage.googleapis.com")) {
      const body = JSON.parse(init.body);
      geminiRequests.push(body);
      geminiTurn += 1;

      if (geminiTurn === 1) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            candidates: [
              {
                content: {
                  role: "model",
                  parts: [
                    {
                      functionCall: {
                        name: "search_web",
                        args: { query: "fermentasi yoghurt Lactobacillus bulgaricus Kemdikbud", focus: "books" }
                      }
                    }
                  ]
                }
              }
            ]
          })
        };
      }
      if (geminiTurn === 2) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            candidates: [
              {
                content: {
                  role: "model",
                  parts: [
                    {
                      functionCall: {
                        name: "fetch_webpage",
                        args: { url: "https://buku.kemdikbud.go.id/ipa9" }
                      }
                    }
                  ]
                }
              }
            ]
          })
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [
            {
              content: {
                role: "model",
                parts: [{ text: "Daftar Pustaka:\nZubaidah, S. (2018). Ilmu Pengetahuan Alam SMP Kelas IX. Jakarta: Kemendikbud." }]
              }
            }
          ]
        })
      };
    }

    if (url.includes("googleapis.com/books")) {
      return {
        ok: true,
        json: async () => ({
          items: [
            {
              volumeInfo: {
                title: "Ilmu Pengetahuan Alam SMP Kelas IX",
                authors: ["Siti Zubaidah"],
                publishedDate: "2018",
                publisher: "Kemendikbud",
                infoLink: "https://buku.kemdikbud.go.id/ipa9"
              }
            }
          ]
        })
      };
    }
    if (url.includes("buku.kemdikbud.go.id")) {
      return {
        ok: true,
        text: async () => "<html><body>Materi Bioteknologi Pangan SMP: Fermentasi susu menggunakan Lactobacillus bulgaricus.</body></html>"
      };
    }
    return { ok: false, status: 404, json: async () => ({}) };
  };

  try {
    const res = await AgentToolsRunner.runGeminiToolLoop({
      apiKey: "g-key",
      model: "gemini-3.8-flash",
      contents: [{ role: "user", parts: [{ text: "coba cariin daftar pustaka yang relevan" }] }],
      systemDirective: "Bantu cari daftar pustaka.",
      temperature: 0.3
    });

    assert.equal(geminiTurn, 3);
    assert.ok(res.text.includes("Zubaidah"));
    assert.equal(res.grounding.queries[0], "fermentasi yoghurt Lactobacillus bulgaricus Kemdikbud");
    assert.equal(res.grounding.sources[0].uri, "https://buku.kemdikbud.go.id/ipa9");
    assert.ok(geminiRequests[1].contents.some((c) => c.role === "user" && c.parts.some((p) => p.functionResponse?.name === "search_web")));
    assert.ok(geminiRequests[2].contents.some((c) => c.role === "user" && c.parts.some((p) => p.functionResponse?.name === "fetch_webpage")));
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("AIClient delegates to AgentToolsRunner when google_search grounding hits HTTP 429 quota", async () => {
  const origFetch = globalThis.fetch;
  let plainTurn = 0;

  globalThis.fetch = async (url, init) => {
    if (url.includes("generativelanguage.googleapis.com")) {
      const body = JSON.parse(init.body);
      if (body.tools?.some((t) => t.google_search)) {
        return {
          ok: false,
          status: 429,
          statusText: "Too Many Requests",
          json: async () => ({ error: { message: "You exceeded your current quota." } })
        };
      }
      plainTurn += 1;
      if (plainTurn === 1) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            candidates: [
              {
                content: {
                  role: "model",
                  parts: [{ functionCall: { name: "search_web", args: { query: "yoghurt bakteri asam laktat", focus: "academic" } } }]
                }
              }
            ]
          })
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [
            {
              content: {
                role: "model",
                parts: [{ text: "Sumber ditemukan: Santoso (2021) tentang fermentasi yoghurt." }]
              }
            }
          ]
        })
      };
    }

    if (url.includes("api.crossref.org")) {
      return {
        ok: true,
        json: async () => ({
          message: {
            items: [
              {
                title: ["Fermentasi Yoghurt Susu Sapi"],
                author: [{ family: "Santoso", given: "Budi" }],
                published: { "date-parts": [[2021]] },
                "container-title": ["Jurnal Bioteknologi"],
                URL: "https://doi.org/10.1111/jb.2021"
              }
            ]
          }
        })
      };
    }
    return { ok: false, status: 404, json: async () => ({}) };
  };

  try {
    const res = await AIClient.generateChatDetailed(
      { provider: "gemini", apiKey: "g-key", model: "gemini-3.8-flash" },
      { prompt: "coba cariin daftar pustaka yang relevan", mode: "chat" }
    );
    assert.ok(res.text.includes("Santoso"));
    assert.equal(res.grounding.sources[0].uri, "https://doi.org/10.1111/jb.2021");
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("AgentToolsRunner falls back across Gemini models on HTTP 429 and enforces initial search_web toolConfig", async () => {
  const origFetch = globalThis.fetch;
  const seenModels = [];
  const step0Bodies = [];
  let hydrogenTurn = 0;

  globalThis.fetch = async (url, init) => {
    if (url.includes("generativelanguage.googleapis.com")) {
      const modelMatch = url.match(/models\/([^:?]+):generateContent/);
      const modelName = modelMatch ? modelMatch[1] : "";
      seenModels.push(modelName);
      const body = JSON.parse(init.body);

      if (modelName === "gemini-3.8-flash") {
        return {
          ok: false,
          status: 429,
          statusText: "Too Many Requests",
          json: async () => ({ error: { message: "You exceeded your current quota." } })
        };
      }

      if (modelName === "gemini-4-hydrogen") {
        hydrogenTurn += 1;
        if (hydrogenTurn === 1) {
          step0Bodies.push(body);
          return {
            ok: true,
            status: 200,
            json: async () => ({
              candidates: [
                {
                  content: {
                    role: "model",
                    parts: [{ functionCall: { name: "search_web", args: { query: "pembuatan yoghurt Lactobacillus bulgaricus", focus: "books" } } }]
                  }
                }
              ]
            })
          };
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({
            candidates: [
              {
                content: {
                  role: "model",
                  parts: [{ text: "Berikut daftar pustaka yoghurt: Fardiaz (1992) dan Zubaidah (2018)." }]
                }
              }
            ]
          })
        };
      }
    }

    if (url.includes("googleapis.com/books")) {
      return {
        ok: true,
        json: async () => ({
          items: [
            {
              volumeInfo: {
                title: "Ilmu Pengetahuan Alam SMP Kelas IX",
                authors: ["Siti Zubaidah"],
                publishedDate: "2018",
                publisher: "Kemendikbud",
                infoLink: "https://buku.kemdikbud.go.id/ipa9"
              }
            }
          ]
        })
      };
    }

    return { ok: false, status: 404, json: async () => ({}) };
  };

  try {
    const res = await AgentToolsRunner.runGeminiToolLoop({
      apiKey: "g-key",
      model: "gemini-3.8-flash",
      contents: [{ role: "user", parts: [{ text: "BAB I PENDAHULUAN\n...\n3.3 Kesimpulan yoghurt\ncariin daftar pustaka yang sesuai" }] }],
      systemDirective: "Bantu cari daftar pustaka.",
      temperature: 0.3
    });

    assert.ok(seenModels.includes("gemini-3.8-flash"));
    assert.ok(seenModels.includes("gemini-4-hydrogen"));
    assert.equal(step0Bodies[0].toolConfig?.functionCallingConfig?.mode, "ANY");
    assert.deepEqual(step0Bodies[0].toolConfig?.functionCallingConfig?.allowedFunctionNames, ["search_web"]);
    assert.ok(res.text.includes("Fardiaz"));
    assert.equal(res.grounding.sources[0].uri, "https://buku.kemdikbud.go.id/ipa9");
  } finally {
    globalThis.fetch = origFetch;
  }
});
