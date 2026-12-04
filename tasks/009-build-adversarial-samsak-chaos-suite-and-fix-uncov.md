---
id: "009"
title: "Build adversarial samsak chaos suite and fix uncovered GTyipe bugs"
type: "feature"
status: "done"
created_at: "2026-12-04"
updated_at: "2026-12-04"
---

# [Feature] Build adversarial samsak chaos suite and fix uncovered GTyipe bugs

## Description
Build adversarial samsak chaos suite and fix uncovered GTyipe bugs

## Acceptance Criteria
- [x] Adversarial samsak suite built in `tests/samsak_adversarial.test.mjs` covering 7 attack vectors (SSRF/redirects/binary, prototype pollution & corrupted storage, stringified/duplicate agent tool loops, lowercase heading false-positives, corrupt history/HTML 502 errors, XSS/noisy text AI detector checks, regex metacharacter & CSS selector crashes in UiAgentService)
- [x] Real uncovered bugs fixed across `web_research_service.js`, `agent_tools_runner.js`, `chat_history_store.js`, `chat_history_utils.js`, `response_parser.js`, `draft_parser.js`, `format_protocol.js`, `ai_client.js`, and `ui_agent_service.js`
- [x] Full test suite passes (`bash test.sh`: 158/158 green)

## Context / Notes
- Target files: `tests/samsak_adversarial.test.mjs`, `src/core/web_research_service.js`, `src/core/agent_tools_runner.js`, `src/core/chat_history_store.js`, `src/shared/chat_history_utils.js`, `src/shared/response_parser.js`, `src/content/typer/draft_parser.js`, `src/shared/format_protocol.js`, `src/core/ai_client.js`, `src/core/ui_agent_service.js`
