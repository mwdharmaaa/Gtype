import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { WebResearchService } from "../src/core/web_research_service.js";
import { AgentToolsRunner } from "../src/core/agent_tools_runner.js";
import { ChatHistoryStore } from "../src/core/chat_history_store.js";
import { AIClient } from "../src/core/ai_client.js";
import { UiAgentService } from "../src/core/ui_agent_service.js";
import { buildDetectorPanelHtml } from "../src/sidepanel/ai_detector_panel.js";

const require = createRequire(import.meta.url);
const ChatHistoryUtils = require("../src/shared/chat_history_utils.js");
const ResponseParser = require("../src/shared/response_parser.js");
const DraftParser = require("../src/content/typer/draft_parser.js");
const FormatProtocol = require("../src/shared/format_protocol.js");
const AiDetector = require("../src/shared/ai_detector.js");

test("SAMSAK 1: WebResearchService blocks IPv6 loopback, credential URLs, metadata hosts, 302 SSRF redirects, binary payloads, and parses single-quoted DDG HTML", async () => {
  const blockedUrls = [
    "http://[::ffff:127.0.0.1]/admin",
    "http://[::ffff:7f00:1]/secret",
    "http://[::]/metrics",
    "http://metadata.google.internal/computeMetadata/v1/",
    "https://user:pass@localhost/private",
    "https://service.internal/config"
  ];
  for (const url of blockedUrls) {
    const res = await WebResearchService.fetchWebpage(url);
    assert.equal(res.ok, false, `SSRF URL must be blocked: ${url}`);
  }

  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    if (url.includes("redir-ssrf.example")) {
      return {
        ok: false,
        status: 302,
        headers: { get: (h) => (h.toLowerCase() === "location" ? "http://169.254.169.254/latest/meta-data" : "") },
        text: async () => ""
      };
    }
    if (url.includes("binary-pdf.example")) {
      return {
        ok: true,
        status: 200,
        headers: { get: (h) => (h.toLowerCase() === "content-type" ? "application/pdf" : "") },
        text: async () => "%PDF-1.7 binary junk"
      };
    }
    if (url.includes("html.duckduckgo.com")) {
      return {
        ok: true,
        status: 200,
        text: async () =>
          "<a class='result__a' href='//duckduckgo.com/l/?uddg=https%3A%2F%2Fkemdikbud.go.id%2Fipa'>Modul IPA SMP</a>" +
          "<a class='result__snippet'>Fermentasi yoghurt susu sapi.</a>"
      };
    }
    return { ok: false, status: 404, json: async () => ({}) };
  };

  try {
    const redirRes = await WebResearchService.fetchWebpage("https://redir-ssrf.example/go");
    assert.equal(redirRes.ok, false, "Redirect to cloud metadata IP must be blocked");

    const pdfRes = await WebResearchService.fetchWebpage("https://binary-pdf.example/file.pdf");
    assert.equal(pdfRes.ok, false, "Non-text binary/PDF content-type should be rejected cleanly");

    const ddgRes = await WebResearchService.searchWeb({ query: "modul ipa yoghurt", focus: "web" });
    assert.ok(ddgRes.sources.some((s) => s.uri === "https://kemdikbud.go.id/ipa"), "Must parse single-quoted DDG links");
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("SAMSAK 2: ChatHistoryStore resists prototype-key docKeys, corrupted 'null' storage, and concurrent writes", async () => {
  const origStorage = globalThis.localStorage;
  const storeMap = new Map([["gtype_chat_history_fallback_v1", "null"]]);
  globalThis.localStorage = {
    getItem: (k) => (storeMap.has(k) ? storeMap.get(k) : null),
    setItem: (k, v) => { storeMap.set(k, String(v)); },
    removeItem: (k) => { storeMap.delete(k); }
  };

  try {
    const protoState = await ChatHistoryStore.getState("constructor");
    assert.equal(protoState.activeSessionId, null, "Must ignore Object.prototype.constructor on activeByDoc");

    const toStringState = await ChatHistoryStore.getState("toString");
    assert.equal(toStringState.activeSessionId, null, "Must ignore Object.prototype.toString on activeByDoc");

    await Promise.all([
      ChatHistoryStore.upsertSession({ id: "s-1", docKey: "doc:a", title: "Satu", messages: [{ role: "user", text: "Hi 1" }] }),
      ChatHistoryStore.upsertSession({ id: "s-2", docKey: "doc:b", title: "Dua", messages: [{ role: "user", text: "Hi 2" }] }),
      ChatHistoryStore.upsertSession({ id: "s-3", docKey: "doc:a", title: "Tiga", messages: [{ role: "user", text: "Hi 3" }] })
    ]);
    const finalState = await ChatHistoryStore.getState("doc:a");
    assert.equal(finalState.sessions.length, 3);
    assert.equal(finalState.activeSessionId, "s-3");
  } finally {
    globalThis.localStorage = origStorage;
  }
});

test("SAMSAK 3: AgentToolsRunner handles stringified tool args, duplicate search_web loops, and malformed OpenAI JSON args", async () => {
  const origFetch = globalThis.fetch;
  let geminiCalls = 0;
  let ddgHits = 0;
  const secondToolResponses = [];

  globalThis.fetch = async (url, init) => {
    if (url.includes("generativelanguage.googleapis.com")) {
      geminiCalls += 1;
      const body = JSON.parse(init.body);
      if (geminiCalls === 1) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            candidates: [
              {
                content: {
                  role: "model",
                  parts: [{ functionCall: { name: "search_web", args: '{"query":"yoghurt starter","focus":"web"}' } }]
                }
              }
            ]
          })
        };
      }
      if (geminiCalls === 2) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            candidates: [
              {
                content: {
                  role: "model",
                  parts: [{ functionCall: { name: "search_web", args: { query: "yoghurt starter", focus: "web" } } }]
                }
              }
            ]
          })
        };
      }
      secondToolResponses.push(body.contents);
      return {
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [{ content: { role: "model", parts: [{ text: "Selesai mencari yoghurt starter." }] } }]
        })
      };
    }

    if (url.includes("html.duckduckgo.com")) {
      ddgHits += 1;
      return {
        ok: true,
        status: 200,
        text: async () => '<a class="result__a" href="https://example.org/yoghurt">Yoghurt Study</a>'
      };
    }
    return { ok: false, status: 404, json: async () => ({}) };
  };

  try {
    const res = await AgentToolsRunner.runGeminiToolLoop({
      apiKey: "g-key",
      model: "gemini-3.8-flash",
      contents: [{ role: "user", parts: [{ text: "cari referensi yoghurt" }] }],
      maxSteps: 4
    });
    assert.ok(res.text.includes("Selesai"));
    assert.equal(res.grounding.sources[0]?.uri, "https://example.org/yoghurt", "Stringified JSON args must still run search_web");
    assert.equal(res.grounding.queries.length, 1, "Duplicate identical search_web query should only record 1 executed query");
    assert.equal(ddgHits, 1, "Step 0 stringified args executes once and duplicate step 1 short-circuits");
    assert.ok(
      JSON.stringify(secondToolResponses[0]).includes("sudah dijalankan"),
      "Duplicate tool call should instruct model to use different query or finalize answer"
    );
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("SAMSAK 4: DraftParser, ResponseParser, and FormatProtocol resist lowercase headings, 'Berikutnya' false strip, and prototype presets", () => {
  const mixedChatAndDraft = "Ini adalah ringkasan catatan diskusi kita sebelumnya\n\nBAB I PENDAHULUAN\n\n1.1 Latar Belakang\nParagraf isi penelitian.";
  const parsed = ResponseParser.parseResponseDraft(mixedChatAndDraft);
  assert.ok(parsed.discussionText.includes("Ini adalah ringkasan"), `Lowercase sentence wrongly pulled into draft: ${JSON.stringify(parsed)}`);
  assert.ok(parsed.draftText.startsWith("BAB I PENDAHULUAN"), `Draft must start cleanly at BAB I, got: ${parsed.draftText}`);

  const nextParagraphDraft = "Berikutnya adalah tahapan sterilisasi alat laboratorium.\n\nAlat dicuci bersih sebelum digunakan.";
  const cleaned = DraftParser.cleanMarkdownForDocs(nextParagraphDraft);
  assert.ok(cleaned.startsWith("Berikutnya adalah tahapan"), `Must NOT strip sentence starting with 'Berikutnya', got: ${cleaned}`);

  const protoAction = FormatProtocol.normalizeFormatAction({ type: "applyPreset", preset: "constructor" });
  assert.equal(protoAction.preset, "skripsi", "Prototype key 'constructor' must fall back safely to 'skripsi'");
});

test("SAMSAK 5: AIClient survives HTML 502 gateway errors and malformed history/pageProfile inputs", async () => {
  const origFetch = globalThis.fetch;
  globalThis.fetch = async () => ({
    ok: false,
    status: 502,
    statusText: "Bad Gateway",
    json: async () => {
      throw new SyntaxError("Unexpected token < in JSON");
    }
  });

  try {
    await assert.rejects(
      () =>
        AIClient.generateChat(
          { provider: "gemini", apiKey: "g-key", model: "gemini-3.8-flash" },
          {
            prompt: "Jelaskan fermentasi",
            history: [null, { role: null, text: undefined }, { role: "user", attachments: [{ data: "" }] }],
            pageProfile: { docTitle: undefined, outline: null }
          }
        ),
      /HTTP 502|Bad Gateway|Gemini API Error/i
    );
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("SAMSAK 6: AiDetector and ai_detector_panel handle adversarial empty/noisy strings and escape XSS payloads safely", () => {
  const shortRes = AiDetector.analyzeDraft("   \n\t  !!!  ");
  assert.equal(shortRes.insufficientData, true);

  const noisyHtml = "<img src=x onerror=alert(1)> Dapat disimpulkan bahwa pada era modern ini sangatlah penting untuk diperhatikan secara seksama. " +
    "Lebih lanjut dapat dilihat bahwa selain itu hal ini merupakan langkah krusial dalam era digitalisasi modern. " +
    "Sebagai kesimpulan berdasarkan uraian tersebut menurut Penelitian Fulan (2099) tercatat peningkatan sebesar 99,9%.";
  const detected = AiDetector.analyzeDraft(noisyHtml);
  assert.equal(detected.insufficientData, false);
  assert.ok(["medium", "high"].includes(detected.riskLevel));

  const html = buildDetectorPanelHtml(detected);
  assert.equal(html.includes("<img src=x onerror=alert(1)>"), false, "Raw HTML tag must be escaped in detector panel");
});

test("SAMSAK 7: UiAgentService MAIN-world DOM runner handles unescaped regex queries / invalid CSS selectors and ChatHistoryUtils preserves OpenAI 'assistant' roles", async () => {
  const normAsst = ChatHistoryUtils.normalizeMessageForStorage({ role: "assistant", text: "Saya sudah cek papernya." });
  assert.equal(normAsst.role, "model", "OpenAI assistant role must normalize to model rather than downgrading to user");

  const apiHist = ChatHistoryUtils.buildApiHistory([
    { role: "user", text: "Halo" },
    { role: "assistant", text: "Hai, ada yang bisa dibantu?" }
  ]);
  assert.equal(apiHist.length, 2);
  assert.equal(apiHist[1].role, "model");

  // Exercise real mainWorldDomRunner passed into chrome.scripting.executeScript with toxic inputs
  const origChrome = globalThis.chrome;
  const origDoc = globalThis.document;
  const origWin = globalThis.window;
  const origEvent = globalThis.Event;
  const origKeyEvent = globalThis.KeyboardEvent;
  const fakeInput = {
    value: "",
    focus() {},
    dispatchEvent() {},
    getBoundingClientRect: () => ({ left: 10, top: 10, width: 100, height: 20 }),
    isConnected: true
  };
  globalThis.Event = class FakeEvent { constructor(t, o) { this.type = t; Object.assign(this, o); } };
  globalThis.KeyboardEvent = class FakeKeyEvent { constructor(t, o) { this.type = t; Object.assign(this, o); } };
  globalThis.window = { getComputedStyle: () => ({ display: "block", visibility: "visible", opacity: "1" }) };
  globalThis.document = {
    getElementById: (id) => (id === "docs-omnibox-input" ? fakeInput : null),
    querySelector: (sel) => {
      if (sel.includes(":contains(")) throw new SyntaxError("Invalid CSS selector");
      return null;
    },
    querySelectorAll: () => [],
    dispatchEvent: () => {}
  };
  globalThis.chrome = {
    scripting: {
      executeScript: async ({ func, args }) => [{ result: await func(...args) }]
    }
  };

  try {
    const regexCrashCheck = await UiAgentService.executeMainWorldAction(9, "menu_search", { query: "BAB 1 (Pendahuluan) [test*" });
    assert.equal(regexCrashCheck.success, true, `Regex metacharacters must not crash MAIN world runner: ${JSON.stringify(regexCrashCheck)}`);

    const badCssCheck = await UiAgentService.executeMainWorldAction(9, "click_element", { selector: "button:contains(Simpan)" });
    assert.equal(badCssCheck.success, false, "Invalid CSS selector must return structured { success: false } without throwing");
  } finally {
    globalThis.chrome = origChrome;
    globalThis.document = origDoc;
    globalThis.window = origWin;
    globalThis.Event = origEvent;
    globalThis.KeyboardEvent = origKeyEvent;
  }
});
