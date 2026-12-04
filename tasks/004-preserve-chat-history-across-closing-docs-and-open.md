---
id: "004"
title: "Preserve chat history across closing Docs and opening new blank paper"
type: "fix"
status: "done"
created_at: "2026-12-04"
updated_at: "2026-12-04"
---

# [Fix] Preserve chat history across closing Docs and opening new blank paper

## Description
Preserve chat history across closing Docs and opening new blank paper

## Acceptance Criteria
- [x] `SessionHistoryUI` falls back directly to `chrome.storage.local` (`readDirectStorageState`) if background service worker cold-start fails on a new blank Google Docs tab
- [x] Opening the overlay (`setWindowVisible(true)` in `in_page_agent.js`) refreshes the sidebar session list via `refreshSessions()` without clobbering an active or blank chat
- [x] All 144 unit tests in `bash test.sh` pass with zero regressions

## Context / Notes
- Target files: 
- Dependencies: None
