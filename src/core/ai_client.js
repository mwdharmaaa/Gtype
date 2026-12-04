/**
 * Docs Paper Copilot - AI Client
 * Robust API execution for Google Gemini and OpenAI-compatible endpoints.
 * Supports multi-turn conversational discussions and direct autonomous drafting.
 */

import { PromptTemplates } from "./prompt_templates.js";
import { WebResearchService } from "./web_research_service.js";
import { AgentToolsRunner } from "./agent_tools_runner.js";
import "../shared/attachment_utils.js";

const DEFAULT_TIMEOUT_MS = 75000; // 75 seconds for long-form academic chapters and discussions

function normalizeGeminiModel(model) {
  const defaultModel = "gemini-3.8-flash";
  if (!model || typeof model !== "string") return defaultModel;
  if (
    model.includes("gemini-3.5") ||
    model.includes("gemini-3.0") ||
    model.includes("gemini-2.5") ||
    model.includes("gemini-2.0") ||
    model.includes("gemini-1.5")
  ) {
    return model.includes("pro") ? "gemini-3.8-pro" : defaultModel;
  }
  return model;
}

function hasUrlInContents(contentsPayload) {
  for (const item of contentsPayload || []) {
    for (const part of item?.parts || []) {
      if (typeof part?.text === "string" && /https?:\/\/\S+/i.test(part.text)) {
        return true;
      }
    }
  }
  return false;
}

function buildGeminiTools(contentsPayload, useWebSearch = true) {
  if (useWebSearch === false) return undefined;
  const tools = [{ google_search: {} }];
  if (hasUrlInContents(contentsPayload)) {
    tools.push({ url_context: {} });
  }
  return tools;
}

function extractGeminiCandidateResult(data) {
  const candidate = data?.candidates?.[0];
  const parts = Array.isArray(candidate?.content?.parts) ? candidate.content.parts : [];
  const primaryParts = parts.filter((p) => !p?.thought && typeof p?.text === "string").map((p) => p.text);
  const fallbackParts = primaryParts.length > 0
    ? primaryParts
    : parts.filter((p) => typeof p?.text === "string").map((p) => p.text);
  const text = fallbackParts.join("").trim();

  const gm = candidate?.groundingMetadata || null;
  const queries = Array.isArray(gm?.webSearchQueries)
    ? gm.webSearchQueries.map((q) => String(q || "").trim()).filter(Boolean)
    : [];
  const rawChunks = Array.isArray(gm?.groundingChunks) ? gm.groundingChunks : [];
  const seen = new Set();
  const sources = [];
  for (const chunk of rawChunks) {
    const uri = String(chunk?.web?.uri || "").trim();
    if (!/^https?:\/\//i.test(uri) || seen.has(uri)) continue;
    seen.add(uri);
    sources.push({
      uri,
      title: String(chunk?.web?.title || uri).trim()
    });
  }
  return {
    text,
    grounding: { queries, sources }
  };
}

export const AIClient = {
  normalizeGeminiModel,

  async listGeminiModels(apiKey) {
    if (!apiKey) return [];
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(url);
      if (!res || !res.ok) return [];
      const data = await res.json().catch(() => ({}));
      const raw = Array.isArray(data.models) ? data.models : [];
      const blockedRe = /(?:embedding|imagen|veo|tts|robotics|aqa|bisect)/i;
      const out = [];
      for (const m of raw) {
        const id = String(m?.name || "").replace(/^models\//i, "").trim();
        const methods = Array.isArray(m?.supportedGenerationMethods) ? m.supportedGenerationMethods : [];
        if (!id || !id.toLowerCase().startsWith("gemini-") || blockedRe.test(id)) continue;
        if (methods.length > 0 && !methods.includes("generateContent")) continue;
        out.push({ id, label: m?.displayName || id });
      }
      return out;
    } catch {
      return [];
    }
  },

  async executeGemini(options) {
    const res = await this.executeGeminiDetailed(options);
    return res.text;
  },

  async executeGeminiDetailed({ apiKey, model, prompt, contents, systemDirective, temperature = 0.45, retryDelayMs = 1200, useWebSearch = true, skipPlainRetryOnToolsRejection = false }) {
    if (!apiKey) {
      throw new Error("API Key belum diisi. Masukkan Gemini API Key di tab Pengaturan.");
    }

    const chosenModel = normalizeGeminiModel(model);

    // High availability fallback pool prioritizing Gemini 3.8+ / 4.x models before older backups
    const fallbackPool = [
      "gemini-3.8-flash",
      "gemini-4-hydrogen",
      "gemini-3.6-flash",
      "gemini-3.8-pro",
      "gemini-4-carbon",
      "gemini-3.5-flash-lite",
      "gemini-3.5-flash"
    ];
    const modelsToTry = [chosenModel, ...fallbackPool.filter(m => m !== chosenModel)];
    const triedSet = new Set();

    // Prepare contents array
    let contentsPayload = [];
    if (contents && Array.isArray(contents) && contents.length > 0) {
      contentsPayload = contents;
    } else {
      contentsPayload = [{ role: "user", parts: [{ text: prompt || "" }] }];
    }

    const failures = [];
    const initialTools = buildGeminiTools(contentsPayload, useWebSearch);

    const runSingleModel = async (currentModel) => {
      triedSet.add(currentModel);
      const maxAttempts = 2;
      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${currentModel}:generateContent?key=${apiKey}`;
        const payload = {
          contents: contentsPayload,
          generationConfig: {
            temperature: parseFloat(temperature) || 0.35,
            topP: 0.95,
            maxOutputTokens: 32768
          }
        };

        if (initialTools) {
          payload.tools = initialTools.map((t) => ({ ...t }));
        }

        if (systemDirective) {
          payload.systemInstruction = {
            parts: [{ text: systemDirective }]
          };
        }

        const controller = new AbortController();
        const timeoutId = setTimeout(() => {
          try {
            controller.abort(new Error("Batas waktu (timeout) terlampaui. Server AI membutuhkan waktu lebih lama untuk memproses permintaan ini."));
          } catch {
            controller.abort();
          }
        }, DEFAULT_TIMEOUT_MS);

        try {
          const response = await fetch(endpoint, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
            signal: controller.signal
          });
          clearTimeout(timeoutId);

          if (!response.ok) {
            const errorData = await response.json().catch(() => ({}));
            const message = errorData.error?.message || `HTTP ${response.status}: ${response.statusText}`;
            const lowerMsg = message.toLowerCase();

            // Retry once without rejected fields (tools / url_context / systemInstruction)
            const isToolsRejection = Boolean(payload.tools) && (
              (response.status === 400 && /(?:tools|google_search|url_context|grounding|search)/i.test(lowerMsg)) ||
              (response.status === 429 && /(?:quota|billing|grounding|search|limit)/i.test(lowerMsg))
            );
            const isSysRejection = response.status === 400 && Boolean(payload.systemInstruction) && lowerMsg.includes("systeminstruction");

            if (isToolsRejection || isSysRejection) {
              let toolsRejected = false;
              if (isToolsRejection) {
                if (response.status === 400 && lowerMsg.includes("url_context") && payload.tools.some((t) => t.url_context)) {
                  payload.tools = [{ google_search: {} }];
                } else if (skipPlainRetryOnToolsRejection && !isSysRejection) {
                  return { ok: true, text: "", grounding: { queries: [], sources: [] }, toolsRejected: true };
                } else {
                  delete payload.tools;
                  toolsRejected = true;
                }
              }
              if (isSysRejection) {
                delete payload.systemInstruction;
              }
              const retryRes = await fetch(endpoint, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload)
              });
              if (retryRes.ok) {
                const retryData = await retryRes.json();
                const extracted = extractGeminiCandidateResult(retryData);
                if (extracted.text) return { ok: true, ...extracted, toolsRejected };
              }
            }

            if (response.status === 401 || response.status === 403) {
              return { ok: false, fatal: true, error: new Error(`Gemini API Key ditolak (${currentModel}): ${message}`) };
            }

            const isQuotaExceeded = response.status === 429 && /(?:quota|billing|exceeded your current quota|free_tier)/i.test(lowerMsg);
            const isHighDemand = response.status === 503 || lowerMsg.includes("high demand") || lowerMsg.includes("spikes in demand") || (response.status === 429 && !isQuotaExceeded);
            if (isHighDemand && attempt < maxAttempts) {
              console.warn(`[GTyipe] ${currentModel} returned ${response.status} high demand. Retrying in ${retryDelayMs}ms...`);
              await new Promise(r => setTimeout(r, retryDelayMs * attempt));
              continue;
            }

            const err = new Error(`Gemini API Error (${currentModel}, HTTP ${response.status}): ${message}`);
            failures.push({ model: currentModel, status: response.status, highDemand: isHighDemand, quotaExceeded: isQuotaExceeded, message: err.message });
            return { ok: false, fatal: false, error: err };
          }

          const data = await response.json();
          const extracted = extractGeminiCandidateResult(data);

          if (!extracted.text) {
            const err = new Error(`Model ${currentModel} tidak menghasilkan respons teks yang valid.`);
            failures.push({ model: currentModel, status: 200, highDemand: false, message: err.message });
            return { ok: false, fatal: false, error: err };
          }

          return { ok: true, ...extracted, toolsRejected: false };
        } catch (err) {
          clearTimeout(timeoutId);
          const wrapped = (err.name === "AbortError" || (err.message && err.message.toLowerCase().includes("abort")))
            ? new Error("Permintaan timeout: Server AI membutuhkan waktu lebih lama untuk merespons permintaan ini. Silakan coba lagi.")
            : err;
          failures.push({ model: currentModel, status: 0, highDemand: false, message: wrapped.message });
          console.warn(`[GTyipe] Request to ${currentModel} failed (attempt ${attempt}):`, wrapped.message);
          if (attempt >= maxAttempts) return { ok: false, fatal: false, error: wrapped };
        }
      }
      return { ok: false, fatal: false, error: null };
    };

    for (const currentModel of modelsToTry) {
      const outcome = await runSingleModel(currentModel);
      if (outcome.ok) return { text: outcome.text, grounding: outcome.grounding, toolsRejected: outcome.toolsRejected };
      if (outcome.fatal) throw outcome.error;
    }

    // Last resort: query live v1beta/models for any active generateContent models not yet tried
    const liveModels = await this.listGeminiModels(apiKey);
    let extraTried = 0;
    for (const live of liveModels) {
      if (triedSet.has(live.id)) continue;
      if (extraTried >= 3) break;
      extraTried++;
      const outcome = await runSingleModel(live.id);
      if (outcome.ok) return { text: outcome.text, grounding: outcome.grounding, toolsRejected: outcome.toolsRejected };
      if (outcome.fatal) throw outcome.error;
    }

    const primaryFail = failures[0];
    const anyHighDemand = failures.some((f) => f.highDemand || f.status === 503);
    if (anyHighDemand) {
      throw new Error(
        `Server Google Gemini (${chosenModel}) & model cadangan sedang padat (503 high demand). ` +
        `Coba pindah ke Gemini 4 Hydrogen / Gemini 3.8 Pro atau klik Kirim Ulang beberapa detik lagi. ` +
        `(${primaryFail?.message || "HTTP 503"})`
      );
    }

    const anyQuota = failures.some((f) => f.quotaExceeded || f.status === 429);
    if (anyQuota) {
      throw new Error(
        `Kuota API Google Gemini (${chosenModel}) habis atau terkena batas rate-limit (HTTP 429). ` +
        `Periksa kuota di Google AI Studio (https://ai.dev/rate-limit), ganti model lain, atau tunggu sebentar lalu kirim ulang. ` +
        `(${primaryFail?.message || "HTTP 429"})`
      );
    }

    throw new Error(primaryFail?.message || "Gagal menghubungi layanan Gemini API.");
  },

  async executeOpenAI({ apiKey, model, prompt, messages, systemDirective, temperature = 0.45 }) {
    if (!apiKey) {
      throw new Error("OpenAI API Key belum diisi. Masukkan API Key di tab Pengaturan.");
    }

    const endpoint = "https://api.openai.com/v1/chat/completions";
    let formattedMessages = [];

    if (systemDirective) {
      formattedMessages.push({ role: "system", content: systemDirective });
    }

    if (messages && Array.isArray(messages) && messages.length > 0) {
      for (const m of messages) {
        formattedMessages.push({
          role: (m.role === "assistant" || m.role === "model") ? "assistant" : "user",
          content: m.content !== undefined ? m.content : (m.text || "")
        });
      }
    } else if (prompt) {
      formattedMessages.push({ role: "user", content: prompt });
    }

    const payload = {
      model: model || "gpt-4o",
      messages: formattedMessages,
      temperature: parseFloat(temperature) || 0.35,
      max_tokens: 8192
    };

    const controller = new AbortController();
    const timeoutId = setTimeout(() => {
      try {
        controller.abort(new Error("Batas waktu (timeout) terlampaui. Server OpenAI membutuhkan waktu lebih lama."));
      } catch {
        controller.abort();
      }
    }, DEFAULT_TIMEOUT_MS);

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`
        },
        body: JSON.stringify(payload),
        signal: controller.signal
      });
      clearTimeout(timeoutId);

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        const message = errorData.error?.message || `HTTP ${response.status}: ${response.statusText}`;
        throw new Error(`OpenAI API Error: ${message}`);
      }

      const data = await response.json();
      const content = data.choices?.[0]?.message?.content;

      if (!content) {
        throw new Error("Model OpenAI tidak mengembalikan konten balasan.");
      }

      return content.trim();
    } catch (err) {
      clearTimeout(timeoutId);
      if (err.name === "AbortError" || (err.message && err.message.toLowerCase().includes("abort"))) {
        throw new Error("Permintaan timeout: Server OpenAI membutuhkan waktu lebih lama untuk memproses permintaan ini.");
      }
      throw err;
    }
  },

  async generate(settings, prompt) {
    let { provider = "gemini", apiKey, model = "gemini-3.8-flash", temperature } = settings;

    if (provider === "gemini") {
      model = normalizeGeminiModel(model);
      return this.executeGemini({ apiKey, model, prompt, temperature });
    }

    return this.executeOpenAI({ apiKey, model, prompt, temperature });
  },

  async generateChat(settings, options) {
    const res = await this.generateChatDetailed(settings, options);
    this._lastGrounding = res.grounding || null;
    return res.text;
  },

  async generateChatDetailed(settings, { prompt, history = [], mode = "discuss", selectedContext = "", pageProfile = null, attachments = [] }) {
    let { provider = "gemini", apiKey, model = "gemini-3.8-flash", temperature } = settings;

    const systemDirective = PromptTemplates.getSystemDirective(mode, pageProfile);
    const attUtils = globalThis.GTyipeAttachments;

    // Current turn text combining prompt and selection context or active document header
    let contextPrefix = "";
    if (selectedContext && selectedContext.trim()) {
      contextPrefix += `[Teks Dokumen yang Ditandai Pengguna]:\n"""\n${selectedContext.trim()}\n"""\n\n`;
    } else if (pageProfile && pageProfile.docTitle) {
      contextPrefix += `[Konteks Tab Google Docs Aktif: "${pageProfile.docTitle}" | Font: ${pageProfile.fontFamily} ${pageProfile.fontSize} | Spasi: ${pageProfile.lineSpacing} | Perataan: ${pageProfile.alignment} | Margin: ${pageProfile.margins}]\n`;
      if (Array.isArray(pageProfile.outline) && pageProfile.outline.length > 0) {
        contextPrefix += `[Struktur Bab Terdeteksi di Dokumen: ${pageProfile.outline.slice(0, 15).join(" | ")}]\n`;
      }
      if (pageProfile.lastHeading) {
        contextPrefix += `[Titik Henti Terakhir Naskah: ${pageProfile.lastHeading}]\n\n`;
      }
    }
    if (mode === "chat") {
      contextPrefix += "[Mode Diskusi Tanya Jawab Murni: Jawab pertanyaan pengguna secara faktual dan akurat berdasarkan ISI DOKUMEN AKTIF serta hasil pencarian web (google_search / search_web / fetch_webpage) bila diperlukan; JANGAN membuat blok <<<DRAF_DOKUMEN>>> atau daftar pustaka palsu.]\n\n";
    }
    if (Array.isArray(attachments) && attachments.length > 0) {
      const names = attachments.map((a) => `${a.name} (${a.mimeType})`).join(", ");
      contextPrefix += `[Lampiran Pengguna: ${attachments.length} file - ${names}. Baca dan analisis isi gambar/dokumen lampiran secara akurat; dilarang mengarang angka atau kutipan yang tidak ada di lampiran maupun dokumen.]\n\n`;
    }
    let currentPromptText = `${contextPrefix}${prompt.trim()}`;

    if (provider === "gemini") {
      model = normalizeGeminiModel(model);

      const buildContents = (turnText) => {
        const out = [];
        if (Array.isArray(history)) {
          for (const item of history) {
            if (!item || typeof item !== "object") continue;
            const role = (item.role === "model" || item.role === "assistant") ? "model" : "user";
            const text = item.text || item.content || "";
            const itemAtts = Array.isArray(item.attachments) ? item.attachments : [];
            if (text || itemAtts.length > 0) {
              const parts = (role === "user" && itemAtts.length > 0 && attUtils?.buildGeminiParts)
                ? attUtils.buildGeminiParts(text, itemAtts)
                : [{ text }];
              if (Array.isArray(parts) && parts.length > 0) {
                out.push({ role, parts });
              }
            }
          }
        }
        const currentParts = (Array.isArray(attachments) && attachments.length > 0 && attUtils?.buildGeminiParts)
          ? attUtils.buildGeminiParts(turnText, attachments)
          : [{ text: turnText }];
        out.push({ role: "user", parts: currentParts });
        return out;
      };

      const tempToUse = temperature !== undefined
        ? temperature
        : (mode === "chat" ? 0.25 : (mode === "discuss" ? 0.55 : 0.45));

      const shouldBrowse = WebResearchService.shouldSearchWeb(prompt);
      const primary = await this.executeGeminiDetailed({
        apiKey,
        model,
        contents: buildContents(currentPromptText),
        systemDirective,
        temperature: tempToUse,
        useWebSearch: true,
        skipPlainRetryOnToolsRejection: shouldBrowse
      });

      const needsAutonomousBrowse =
        shouldBrowse &&
        (primary.toolsRejected || !primary.text || (!primary.grounding?.sources?.length && !primary.grounding?.queries?.length));

      if (needsAutonomousBrowse) {
        try {
          const toolResult = await AgentToolsRunner.runGeminiToolLoop({
            apiKey,
            model,
            contents: buildContents(currentPromptText),
            systemDirective,
            temperature: tempToUse
          });
          if (toolResult.text && (toolResult.grounding?.sources?.length > 0 || toolResult.grounding?.queries?.length > 0)) {
            return toolResult;
          }
        } catch (toolErr) {
          console.warn("[GTyipe] AgentToolsRunner Gemini fallback triggered:", toolErr.message);
        }

        const research = await WebResearchService.searchReferences(prompt, pageProfile, history);
        if (research.sources.length > 0 || !primary.text) {
          const enrichedTurn = research.sources.length > 0
            ? `${currentPromptText}\n\n${research.contextText}`
            : currentPromptText;
          const retry = await this.executeGeminiDetailed({
            apiKey,
            model,
            contents: buildContents(enrichedTurn),
            systemDirective,
            temperature: tempToUse,
            useWebSearch: false
          });
          return {
            text: retry.text,
            grounding: {
              queries: research.query ? [research.query] : [],
              sources: research.sources.map((s) => ({ title: s.title, uri: s.uri }))
            }
          };
        }
      }

      return { text: primary.text, grounding: primary.grounding || { queries: [], sources: [] } };
    }

    // OpenAI provider
    const messages = [];
    if (Array.isArray(history)) {
      for (const item of history) {
        if (!item || typeof item !== "object") continue;
        const role = (item.role === "assistant" || item.role === "model") ? "assistant" : "user";
        const rawText = item.text || item.content || "";
        const itemAtts = Array.isArray(item.attachments) ? item.attachments : [];
        const content = (role === "user" && itemAtts.length > 0 && attUtils?.buildOpenAIContent)
          ? attUtils.buildOpenAIContent(rawText, itemAtts)
          : rawText;
        messages.push({ role, content });
      }
    }
    const currentContent = (Array.isArray(attachments) && attachments.length > 0 && attUtils?.buildOpenAIContent)
      ? attUtils.buildOpenAIContent(currentPromptText, attachments)
      : currentPromptText;
    messages.push({ role: "user", content: currentContent });

    const tempToUse = temperature !== undefined
      ? temperature
      : (mode === "chat" ? 0.25 : (mode === "discuss" ? 0.4 : 0.2));

    let oaiGrounding = { queries: [], sources: [] };
    if (WebResearchService.shouldSearchWeb(prompt)) {
      const research = await WebResearchService.searchReferences(prompt, pageProfile, history);
      if (research.sources.length > 0) {
        const lastMsg = messages[messages.length - 1];
        if (typeof lastMsg.content === "string") {
          lastMsg.content = `${lastMsg.content}\n\n${research.contextText}`;
        } else if (Array.isArray(lastMsg.content)) {
          lastMsg.content = [...lastMsg.content, { type: "text", text: `\n\n${research.contextText}` }];
        }
        oaiGrounding = {
          queries: research.query ? [research.query] : [],
          sources: research.sources.map((s) => ({ title: s.title, uri: s.uri }))
        };
      }

      try {
        const toolResult = await AgentToolsRunner.runOpenAIToolLoop({
          apiKey,
          model,
          messages,
          systemDirective,
          temperature: tempToUse
        });
        if (toolResult.text) {
          const mergedQueries = [...new Set([...oaiGrounding.queries, ...(toolResult.grounding?.queries || [])])];
          const sourceMap = new Map();
          for (const src of [...(toolResult.grounding?.sources || []), ...oaiGrounding.sources]) {
            if (src?.uri && !sourceMap.has(src.uri)) sourceMap.set(src.uri, src);
          }
          return {
            text: toolResult.text,
            grounding: {
              queries: mergedQueries,
              sources: [...sourceMap.values()]
            }
          };
        }
      } catch (toolErr) {
        console.warn("[GTyipe] AgentToolsRunner OpenAI fallback triggered:", toolErr.message);
      }
    }

    const text = await this.executeOpenAI({
      apiKey,
      model,
      messages,
      systemDirective,
      temperature: tempToUse
    });
    return { text, grounding: oaiGrounding };
  }
};
