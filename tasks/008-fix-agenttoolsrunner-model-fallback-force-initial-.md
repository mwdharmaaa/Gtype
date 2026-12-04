---
id: "008"
title: "Fix AgentToolsRunner model fallback, force initial search_web call, and rank topic keywords"
type: "bug"
status: "done"
created_at: "2026-12-04"
updated_at: "2026-12-04"
---

# [Bug] Fix AgentToolsRunner model fallback, force initial search_web call, and rank topic keywords

## Description
Fix AgentToolsRunner model fallback, force initial search_web call, and rank topic keywords

## Acceptance Criteria
- [x] `WebResearchService.buildSearchQuery` strips structural headings (`BAB I`, `PENDAHULUAN`, `KAJIAN TEORI`, `KESIMPULAN`, etc.) and ranks topical keywords across the entire pasted report/document
- [x] `AgentToolsRunner.runGeminiToolLoop` falls back across `GEMINI_FALLBACK_POOL` and live `v1beta/models` on 404/429/503 and enforces `toolConfig` `ANY` (`search_web`) on step 0
- [x] `PromptTemplates` and `AIClient` instruct Gemini to immediately iterate `search_web`/`fetch_webpage` instead of complaining or telling the user to search manually
- [x] All 151 unit and integrity tests green (`bash test.sh`)

## Context / Notes
- Target files: `src/core/web_research_service.js`, `src/core/agent_tools_runner.js`, `src/core/ai_client.js`, `src/core/prompt_templates.js`, `tests/web_research_service.test.mjs`, `tests/agent_tools_runner.test.mjs` 
- Dependencies: None
