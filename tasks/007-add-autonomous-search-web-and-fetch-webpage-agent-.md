---
id: "007"
title: "Add autonomous search_web and fetch_webpage agent tool loop and fix topic extraction"
type: "feature"
status: "done"
created_at: "2026-12-04"
updated_at: "2026-12-04"
---

# [Feature] Add autonomous search_web and fetch_webpage agent tool loop and fix topic extraction

## Description
Upgrade GTyipe from naive prompt-word search to a true autonomous browsing agent:
1. Fix `WebResearchService.buildSearchQuery` to strip Indonesian colloquial fillers (`cariin`, `dapus`, `relevan`, `papernya`, etc.) and derive the actual topic from `pageProfile` (`docTitle`, `outline`, `fullText`) and `history` when the prompt is referential.
2. Expand `WebResearchService` with DuckDuckGo web search, Google Books API, Crossref, OpenAlex, Wikipedia, and SSRF-safe `fetchWebpage`.
3. Add `src/core/agent_tools_runner.js` implementing multi-turn Gemini `functionDeclarations` (`search_web`, `fetch_webpage`) and OpenAI tool calling so the LLM formulates its own search queries from paper context, reads pages, and refines searches autonomously when `google_search` grounding is unavailable or rate-limited.

## Acceptance Criteria
- [x] `WebResearchService.buildSearchQuery("coba cariin daftar pustaka yang relevan", pageProfile, history)` never outputs `"cariin"` and extracts the actual document/chat topic (e.g., yoghurt fermentation)
- [x] `WebResearchService` supports `searchWeb` (DuckDuckGo + Google Books + Crossref + OpenAlex + Wikipedia) and SSRF-guarded `fetchWebpage` (rejecting private/local hosts)
- [x] `AgentToolsRunner` executes multi-turn Gemini `functionCall` -> `functionResponse` tool loops (`search_web` & `fetch_webpage`) and OpenAI `tool_calls` loops, returning final text + accumulated `grounding.sources` & `grounding.queries`
- [x] `AIClient.generateChatDetailed` uses `AgentToolsRunner` when `google_search` is rejected (400/429) or when OpenAI is selected
- [x] `PromptTemplates` instructs Gemini to use `search_web`/`fetch_webpage` with concrete paper topics instead of raw conversational words
- [x] `manifest.json` and `test.sh` updated; all unit tests pass (`bash test.sh`)

## Context / Notes
- Target files: `src/core/web_research_service.js`, `src/core/agent_tools_runner.js`, `src/core/ai_client.js`, `src/core/prompt_templates.js`, `manifest.json`, `test.sh`
- Dependencies: None
