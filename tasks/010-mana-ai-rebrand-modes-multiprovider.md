---
id: "010"
title: "Rebrand to mana.ai, add collaborator/reviewer modes & prompt templates, and multi-provider API keys"
type: "feature"
status: "in-progress"
created_at: "2026-12-05"
updated_at: "2026-12-05"
---

# [Feature] Rebrand to mana.ai, Add All Modes & Prompt Templates, and Multi-Provider API Support

## Description
Upgrade GTyipe / Docs Paper Copilot to **mana.ai** with `"ask mana"` bottom-right dock (`Alt+G`), add `collaborator` (Penulis Pro) and `reviewer` modes plus reusable Prompt Templates, and add multi-provider AI routing with per-provider API key persistence (Gemini, OpenAI, Anthropic Claude, OpenRouter, OpenCode Zen, and Custom OpenAI-Compatible) plus API key sanitization and fast invalid-key failure handling.

## Acceptance Criteria
- [ ] Provider registry and per-provider multi-key storage (`gemini`, `openai`, `anthropic`, `openrouter`, `opencode`, `custom`) with backward-compatible migration and API key sanitization
- [ ] Multi-provider AI execution adapters (Gemini with fast 400 invalid-key handling and `encodeURIComponent`, OpenAI-compatible for OpenAI/OpenRouter/OpenCode Zen/Custom, Anthropic Messages API) + live model discovery & key connection testing
- [ ] Add `collaborator` (Penulis Pro with co-author discussion-before-draft directive) and `reviewer` modes across prompt templates, sidepanel, and wide overlay
- [ ] Add reusable Prompt Template library and quick-paste UI menu in wide overlay and sidepanel
- [ ] Rebrand all user-facing and documentation references to `mana.ai` and bottom-right dock text to `ask mana` (keeping `Alt+G`)
- [ ] All existing and new unit/integrity tests pass via `bash test.sh`
