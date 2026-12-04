---
id: "003"
title: "Fresh new chat on refresh while preserving history and eliminating omnibox/Kix errors"
type: "fix"
status: "done"
created_at: "2026-12-04"
updated_at: "2026-12-04"
---

# [Fix] Fresh new chat on refresh while preserving history and eliminating omnibox/Kix errors

## Description
Fresh new chat on refresh while preserving history and eliminating omnibox/Kix errors

## Acceptance Criteria
- [x] `SessionHistoryUI.loadState({ autoHydrate: false })` opens a fresh chat on page refresh while rendering all saved sessions in **Riwayat Sesi**
- [x] `CursorNavigator.moveToBottom` clicks the empty Canvas body even when `document.activeElement` is already the editor iframe, `EditorBridge.focusEditor` resets selections outside `contenteditable`, and `DocsUiScanner`/`DocsUiDriver` properly parse `:has-text(...)` omnibox rows without pressing blind `Enter`
- [x] `bash test.sh` passes all 143 tests with zero regressions

## Context / Notes
- Target files: 
- Dependencies: None
