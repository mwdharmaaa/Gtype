---
id: "001"
title: "Persist chat history across refreshes and extension updates"
type: "feature"
status: "in-progress"
created_at: "2026-12-04"
updated_at: "2026-12-04"
---

# [Feature] Persist chat history across refreshes and extension updates

## Description
Persist multi-turn chat sessions and message history across Google Docs page refreshes, browser restarts, and extension updates/reloads using `chrome.storage.local` (with `unlimitedStorage` and quota-safe attachment degradation), shared across both the In-Page Overlay and Side Panel.

## Acceptance Criteria
- [ ] Pure chat session utilities (`src/shared/chat_history_utils.js`) handle `docKey` extraction, session title derivation, API-safe history projection, and quota-safe attachment stripping
- [ ] `ChatHistoryStore` (`src/core/chat_history_store.js`) persists sessions and per-document active session IDs in `chrome.storage.local` with serialized writes, migration-safe `onInstalled` preservation, and fallback when quota is exceeded
- [ ] `background.js` exposes `GET_CHAT_STATE`, `UPSERT_CHAT_SESSION`, `SET_ACTIVE_CHAT_SESSION`, `DELETE_CHAT_SESSION`, and `CLEAR_CHAT_SESSIONS` routes and preserves history on extension update
- [ ] In-Page Overlay (`src/content/agent/session_history_ui.js` + `in_page_agent.js`) restores active session messages and sidebar "Riwayat Sesi" on load, supports switching/creating/deleting sessions, and persists every turn/edit immediately
- [ ] Side Panel (`src/sidepanel/sidepanel.js`) restores and persists active document chat history across panel close/reopen, page refresh, and extension updates
- [ ] `manifest.json` includes `unlimitedStorage` and registers new scripts in proper load order; `test.sh` integrity checks updated
- [ ] All existing and new unit tests pass (`bash test.sh`) with zero mock theater

## Context / Notes
- Target files: `manifest.json`, `background.js`, `test.sh`, `src/shared/chat_history_utils.js`, `src/core/chat_history_store.js`, `src/content/agent/session_history_ui.js`, `src/content/in_page_agent.js`, `src/content/in_page_agent.css`, `src/sidepanel/sidepanel.html`, `src/sidepanel/sidepanel.js`
- Dependencies: None
