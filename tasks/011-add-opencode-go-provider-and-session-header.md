---
id: "011"
title: "Add OpenCode Go provider, live Go model catalog, and mandatory x-opencode-session header"
type: "feature"
status: "done"
created_at: "2026-12-05"
updated_at: "2026-12-05"
---

# [Feature] Add OpenCode Go Provider & Mandatory Session Header

## Description
Add dedicated `opencode-go` provider (`https://opencode.ai/zen/go/v1`) with OpenCode Go subscription models (`glm-5.4`, `kimi-k3.1-pro`, `deepseek-v4.1-flash`, `minimax-m4`, `qwen4-max`, `gpt-6-luna`, `claude-haiku-5-5`, `gemini-4-argon`, etc.), attach the mandatory `x-opencode-session` header required by OpenCode Go, filter non-chat models (`embeddings`, `systemone`) during live `/models` discovery, and reuse `apiKeys.opencode` if `apiKeys["opencode-go"]` is empty.

## Acceptance Criteria
- [x] `opencode-go` added to `provider_registry.js` and `storage_service.js` with key fallback from `opencode`
- [x] `provider_adapters.js`, `ai_client.js`, and `agent_tools_runner.js` send stable `x-opencode-session` header and filter non-chat Go models
- [x] Wide overlay (`in_page_agent.js`, `provider_settings_modal.js`) and sidepanel (`sidepanel.html`, `sidepanel.js`) expose OpenCode Go provider & models
- [x] Unit tests verify `opencode-go` routing, `x-opencode-session` header, model filtering, and full `bash test.sh` passes
