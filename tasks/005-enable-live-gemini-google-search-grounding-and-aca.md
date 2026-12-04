---
id: "005"
title: "Enable live Gemini Google Search grounding and academic web research"
type: "feature"
status: "done"
created_at: "2026-12-04"
updated_at: "2026-12-04"
---

# [Feature] Enable live Gemini Google Search grounding and academic web research

## Description
Enable native Gemini Google Search grounding (`tools: [{ google_search: {} }]`), URL context support, multi-part response & groundingMetadata extraction, scholarly web research fallback (`WebResearchService` via Crossref/OpenAlex/Wikipedia), prompt directive updates, and verified source chip rendering in both the In-Page Overlay and Side Panel.

## Acceptance Criteria
- [x] `src/core/web_research_service.js` queries Crossref, OpenAlex, and Indonesian/English Wikipedia APIs cleanly with timeout and formats verified scholarly/web references
- [x] `src/core/ai_client.js` enables `tools: [{ google_search: {} }]` (plus `{ url_context: {} }` when URLs are present), retries cleanly without unsupported tools on 400, extracts multi-part non-thought text + `groundingMetadata` (`sources`, `queries`), and falls back to `WebResearchService` for OpenAI or ungrounded reference searches
- [x] `src/core/prompt_templates.js` enables live Google Search grounding instructions across `chat`, `discuss`, and `write` modes
- [x] `background.js` attaches `grounding` metadata to `ASK_GEMINI` / `EXECUTE_AGENT_PROMPT` responses when present, and `manifest.json` includes `api.crossref.org`, `api.openalex.org`, and `wikipedia.org` host permissions
- [x] `in_page_agent.js`, `in_page_agent.css`, `gemini_card.js`, `sidepanel.css`, and `chat_history_utils.js` render and persist verified web source chips cleanly
- [x] All unit tests pass (`bash test.sh`) with zero regressions

## Context / Notes
- Target files: `manifest.json`, `background.js`, `test.sh`, `src/core/web_research_service.js`, `src/core/ai_client.js`, `src/core/prompt_templates.js`, `src/shared/chat_history_utils.js`, `src/content/in_page_agent.js`, `src/content/in_page_agent.css`, `src/sidepanel/gemini_card.js`, `src/sidepanel/sidepanel.js`, `src/sidepanel/sidepanel.css`
- Dependencies: None
