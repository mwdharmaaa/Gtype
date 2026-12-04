---
id: "002"
title: "Fix Kix editor crash and empty canvas typing in Indonesian Google Docs"
type: "fix"
status: "done"
created_at: "2026-12-04"
updated_at: "2026-12-04"
---

# [Fix] Fix Kix editor crash and empty canvas typing in Indonesian Google Docs

## Description
Fix Google Docs Kix crash ("Terjadi error") and non-typing / menu-thrashing behavior on empty Canvas-mode and Indonesian-locale Google Docs.

## Acceptance Criteria
- [x] `ToolbarFormatter` recognizes Indonesian Google Docs heading labels (`Tajuk 1`, `Tajuk 2`, `Tajuk 3`, etc.) in `styleMatchesTarget` and `isParagraphHeadingActive`, preventing menu-thrashing loops
- [x] `CursorNavigator.moveToBottom` clicks the visible body page wrapper (`clickBodyOutsideHeaderFooter`) on empty Canvas-mode documents when no `.kix-paragraphrenderer` / `.kix-lineview` nodes exist, ensuring Kix activates a caret before typing
- [x] `KeystrokeEngine` throttles/recovers cleanly when `execCommand("insertText")` fails consecutively instead of flooding synchronous `focusEditor()` + `InputEvent` mutations into Kix's texteventtarget iframe, and `EditorBridge.focusEditor()` blurs stray toolbar inputs first
- [x] `DocsDomHelpers.setInputValue` guards `document.execCommand("selectAll")` behind `document.activeElement === inputEl`, and `selectAllDocument` avoids corrupting the hidden iframe buffer directly
- [x] Regression tests reproducing each failure pass (`bash test.sh`) with zero regressions

## Context / Notes
- Target files: `src/content/typer/toolbar_formatter.js`, `src/content/typer/cursor_navigator.js`, `src/content/typer/keystroke_engine.js`, `src/content/typer/editor_bridge.js`, `src/content/format/docs_dom_helpers.js`, `tests/kix_crash_prevention.test.js`
- Dependencies: None
