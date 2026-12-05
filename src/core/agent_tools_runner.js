/**
 * GTyipe - Autonomous Agent Tool Loop Runner
 * Executes multi-turn Gemini function calling and OpenAI tool_calls for live web search
 * and webpage reading so the AI formulates and refines queries like native Gemini Web.
 */

import { WebResearchService } from "./web_research_service.js";

export const AGENT_FUNCTION_DECLARATIONS = [
  {
    name: "search_web",
    description: "Cari informasi terkini, buku pelajaran/Kemdikbud, jurnal ilmiah, artikel, dan sumber referensi nyata di web. Gunakan kata kunci topik spesifik dari dokumen/percakapan (bukan kata perintah seperti 'cariin').",
    parameters: {
      type: "OBJECT",
      properties: {
        query: {
          type: "STRING",
          description: "Kata kunci pencarian topik spesifik (misal: 'fermentasi yoghurt bakteri asam laktat Lactobacillus bulgaricus' atau 'buku IPA SMP kelas 9 bioteknologi Kemdikbud')."
        },
        focus: {
          type: "STRING",
          description: "Pilih 'web' untuk pencarian umum/artikel, 'books' untuk buku/modul pelajaran, atau 'academic' untuk jurnal/DOI."
        }
      },
      required: ["query"]
    }
  },
  {
    name: "fetch_webpage",
    description: "Buka dan baca teks isi halaman web publik dari URL hasil pencarian untuk memverifikasi penulis, tahun, penerbit, atau isi materi secara akurat.",
    parameters: {
      type: "OBJECT",
      properties: {
        url: {
          type: "STRING",
          description: "URL halaman web publik (http/https) yang ingin dibaca."
        }
      },
      required: ["url"]
    }
  }
];

export const OPENAI_AGENT_TOOLS = AGENT_FUNCTION_DECLARATIONS.map((fn) => ({
  type: "function",
  function: {
    name: fn.name,
    description: fn.description,
    parameters: {
      type: "object",
      properties: Object.fromEntries(
        Object.entries(fn.parameters.properties).map(([k, v]) => [k, { ...v, type: v.type.toLowerCase() }])
      ),
      required: fn.parameters.required
    }
  }
}));

function normalizeToolArgs(rawArgs) {
  if (rawArgs && typeof rawArgs === "object") return rawArgs;
  if (typeof rawArgs === "string") {
    try {
      const parsed = JSON.parse(rawArgs);
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch {
      return {};
    }
  }
  return {};
}

async function runToolCall(name, rawArgs = {}, tracker = { queries: [], sources: [], seenUris: new Set(), seenCallKeys: new Set() }) {
  const args = normalizeToolArgs(rawArgs);
  if (!tracker.seenCallKeys) tracker.seenCallKeys = new Set();

  if (name === "search_web") {
    const query = String(args.query || "").trim();
    const focus = String(args.focus || "web").trim();
    const callKey = `search::${query.toLowerCase()}::${focus.toLowerCase()}`;
    if (query && tracker.seenCallKeys.has(callKey)) {
      return {
        query,
        results: tracker.sources.map((s) => ({ title: s.title, url: s.uri })),
        note: "Kueri ini sudah dijalankan sebelumnya. Gunakan kata kunci berbeda atau langsung susun jawaban akhir dari hasil yang sudah ada."
      };
    }
    if (query) {
      tracker.seenCallKeys.add(callKey);
      tracker.queries.push(query);
    }
    const res = await WebResearchService.searchWeb({ query, focus });
    for (const s of res.sources || []) {
      const key = (s.uri || "").toLowerCase();
      if (key && !tracker.seenUris.has(key)) {
        tracker.seenUris.add(key);
        tracker.sources.push({ title: s.title, uri: s.uri });
      }
    }
    return res.sources?.length > 0
      ? { query: res.query, results: res.sources.map((s) => ({ title: s.title, authors: s.authors, year: s.year, venue: s.venue, url: s.uri })) }
      : { query: res.query, results: [], note: "Tidak ada hasil untuk query ini. Coba kata kunci topik lain yang lebih sederhana." };
  }

  if (name === "fetch_webpage") {
    const url = String(args.url || "").trim();
    const callKey = `fetch::${url.toLowerCase()}`;
    if (url && tracker.seenCallKeys.has(callKey)) {
      return { ok: true, url, note: "Halaman ini sudah dibaca sebelumnya." };
    }
    if (url) tracker.seenCallKeys.add(callKey);
    const page = await WebResearchService.fetchWebpage(url);
    if (page.ok && url && !tracker.seenUris.has(url.toLowerCase())) {
      tracker.seenUris.add(url.toLowerCase());
      tracker.sources.push({ title: url, uri: url });
    }
    return page.ok
      ? { ok: true, url: page.url, excerpt: page.text }
      : { ok: false, url: page.url, error: page.error || "Gagal membuka halaman" };
  }

  return { error: `Unknown tool: ${name}` };
}

function extractPartsText(parts = []) {
  const nonThought = parts.filter((p) => !p?.thought && typeof p?.text === "string").map((p) => p.text);
  const picked = nonThought.length > 0 ? nonThought : parts.filter((p) => typeof p?.text === "string").map((p) => p.text);
  return picked.join("").trim();
}

const GEMINI_FALLBACK_POOL = [
  "gemini-3.8-flash",
  "gemini-4-hydrogen",
  "gemini-3.6-flash",
  "gemini-3.8-pro",
  "gemini-4-carbon",
  "gemini-3.5-flash-lite",
  "gemini-3.5-flash",
  "gemini-2.5-flash"
];

async function discoverLiveGeminiModels(apiKey) {
  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`);
    if (!res.ok) return [];
    const data = await res.json().catch(() => ({}));
    const blockedRe = /(?:embedding|imagen|veo|tts|audio|live|aqa)/i;
    const out = [];
    for (const m of data.models || []) {
      const id = String(m?.name || "").replace(/^models\//, "");
      const methods = Array.isArray(m?.supportedGenerationMethods) ? m.supportedGenerationMethods : [];
      if (!id || !id.toLowerCase().startsWith("gemini-") || blockedRe.test(id)) continue;
      if (methods.length > 0 && !methods.includes("generateContent")) continue;
      out.push(id);
    }
    return out;
  } catch {
    return [];
  }
}

import { sanitizeApiKey } from "./provider_registry.js";

async function postGeminiStep(apiKey, modelName, payload) {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${encodeURIComponent(sanitizeApiKey(apiKey))}`;
  const reqPayload = { ...payload };
  let res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(reqPayload)
  });

  if (!res.ok && res.status === 400 && (reqPayload.systemInstruction || reqPayload.toolConfig)) {
    const errData = await res.json().catch(() => ({}));
    const lower = String(errData.error?.message || "").toLowerCase();
    let stripped = false;
    if (reqPayload.systemInstruction && lower.includes("systeminstruction")) {
      delete reqPayload.systemInstruction;
      stripped = true;
    }
    if (reqPayload.toolConfig && (lower.includes("toolconfig") || lower.includes("tool_config") || lower.includes("function_calling_config"))) {
      delete reqPayload.toolConfig;
      stripped = true;
    }
    if (stripped) {
      res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(reqPayload)
      });
    } else {
      return { ok: false, status: res.status, message: errData.error?.message || res.statusText };
    }
  }

  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    return { ok: false, status: res.status, message: errData.error?.message || res.statusText };
  }
  return { ok: true, data: await res.json() };
}

export const AgentToolsRunner = {
  async runGeminiToolLoop({ apiKey, model = "gemini-3.8-flash", contents = [], systemDirective = "", temperature = 0.35, maxSteps = 4 }) {
    const loopContents = Array.isArray(contents) ? contents.map((c) => ({ ...c })) : [];
    const tracker = { queries: [], sources: [], seenUris: new Set() };
    const staticModels = [model, ...GEMINI_FALLBACK_POOL.filter((m) => m !== model)];
    let activeModel = null;

    for (let step = 0; step <= maxSteps; step++) {
      const payload = {
        contents: loopContents,
        generationConfig: { temperature: parseFloat(temperature) || 0.35, topP: 0.95, maxOutputTokens: 32768 }
      };
      if (step < maxSteps) {
        payload.tools = [{ functionDeclarations: AGENT_FUNCTION_DECLARATIONS }];
      }
      if (step === 0) {
        payload.toolConfig = {
          functionCallingConfig: { mode: "ANY", allowedFunctionNames: ["search_web"] }
        };
      }
      if (systemDirective) {
        payload.systemInstruction = { parts: [{ text: systemDirective }] };
      }

      let outcome = null;
      if (activeModel) {
        outcome = await postGeminiStep(apiKey, activeModel, payload);
      } else {
        const tried = new Set();
        for (const candidate of staticModels) {
          tried.add(candidate);
          const attempt = await postGeminiStep(apiKey, candidate, payload);
          if (attempt.ok) {
            activeModel = candidate;
            outcome = attempt;
            break;
          }
          outcome = { ...attempt, failedModel: candidate };
          if (attempt.status === 401 || attempt.status === 403) break;
        }
        if (!outcome?.ok && outcome?.status !== 401 && outcome?.status !== 403) {
          const liveModels = await discoverLiveGeminiModels(apiKey);
          for (const live of liveModels) {
            if (tried.has(live)) continue;
            tried.add(live);
            const attempt = await postGeminiStep(apiKey, live, payload);
            if (attempt.ok) {
              activeModel = live;
              outcome = attempt;
              break;
            }
            outcome = { ...attempt, failedModel: live };
          }
        }
      }

      if (!outcome?.ok) {
        const failedName = activeModel || outcome?.failedModel || model;
        throw new Error(`Gemini API Error (${failedName}, HTTP ${outcome?.status || 500}): ${outcome?.message || "Tool loop failed"}`);
      }

      const data = outcome.data;
      const candidateContent = data?.candidates?.[0]?.content;
      const parts = Array.isArray(candidateContent?.parts) ? candidateContent.parts : [];
      const fnCalls = parts.filter((p) => p?.functionCall?.name).map((p) => p.functionCall);

      if (fnCalls.length > 0 && step < maxSteps) {
        loopContents.push({ role: "model", parts });
        const responseParts = [];
        for (const call of fnCalls) {
          const result = await runToolCall(call.name, call.args || {}, tracker);
          responseParts.push({ functionResponse: { name: call.name, response: { result } } });
        }
        loopContents.push({ role: "user", parts: responseParts });
        continue;
      }

      const text = extractPartsText(parts);
      return { text, grounding: { queries: tracker.queries, sources: tracker.sources } };
    }

    return { text: "", grounding: { queries: tracker.queries, sources: tracker.sources } };
  },

  async runOpenAIToolLoop({ apiKey, model = "gpt-4o", baseUrl = "https://api.openai.com/v1", extraHeaders = {}, messages = [], systemDirective = "", temperature = 0.35, maxSteps = 4 }) {
    const cleanBase = String(baseUrl || "https://api.openai.com/v1").trim().replace(/\/+$/, "");
    const endpoint = /\/chat\/completions$/i.test(cleanBase) ? cleanBase : `${cleanBase}/chat/completions`;
    const loopMessages = [];
    if (systemDirective) loopMessages.push({ role: "system", content: systemDirective });
    for (const m of messages) loopMessages.push(m);
    const tracker = { queries: [], sources: [], seenUris: new Set() };

    for (let step = 0; step <= maxSteps; step++) {
      const payload = {
        model,
        messages: loopMessages,
        temperature: parseFloat(temperature) || 0.35
      };
      if (step < maxSteps) payload.tools = OPENAI_AGENT_TOOLS;

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${sanitizeApiKey(apiKey)}`, ...extraHeaders },
        body: JSON.stringify(payload)
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(`OpenAI API Error: ${errData.error?.message || res.statusText}`);
      }

      const data = await res.json();
      const msg = data?.choices?.[0]?.message;
      const toolCalls = Array.isArray(msg?.tool_calls) ? msg.tool_calls : [];

      if (toolCalls.length > 0 && step < maxSteps) {
        loopMessages.push(msg);
        for (const tc of toolCalls) {
          let parsedArgs = {};
          try { parsedArgs = JSON.parse(tc.function?.arguments || "{}"); } catch {}
          const result = await runToolCall(tc.function?.name, parsedArgs, tracker);
          loopMessages.push({ role: "tool", tool_call_id: tc.id, content: JSON.stringify(result) });
        }
        continue;
      }

      return { text: String(msg?.content || "").trim(), grounding: { queries: tracker.queries, sources: tracker.sources } };
    }

    return { text: "", grounding: { queries: tracker.queries, sources: tracker.sources } };
  }
};
