# mana.ai System Architecture

mana.ai is a Chrome Manifest V3 extension designed for multi-provider AI co-writing, autonomous academic drafting, structured formatting, and live Google Docs Canvas UI orchestration.

## Layer Overview

- **Background Worker (`background.js`)**: ES module service worker handling side panel initialization, tab resolution, Gemini/OpenAI request dispatch (`src/core/ai_client.js`), settings persistence (`src/core/storage_service.js`), and MAIN-world script injection (`src/core/ui_agent_service.js`).
- **Shared Contracts (`src/shared/`)**:
  - `format_presets.js`: Academic presets (`skripsi`, `apa_7`, `laporan_formal`, `makalah`), font/alignment aliases, and margin shorthand parsers.
  - `format_protocol.js` & `format_protocol_ext.js`: Parsers and normalizers for `<<<FORMAT_AKSI>>>` payloads, including `preDraft` and `postDraft` action partitioning.
  - `anti_slop_rules.js`: AI cliché pattern auditor, sentence rhythm fingerprinting, and filler opener sanitizer.
  - `response_parser.js`: Single source of truth for `parseResponseDraft`, separating `<<<FORMAT_AKSI>>>`, `<<<KLARIFIKASI>>>`, `<<<DRAF_DOKUMEN>>>`, and conversational commentary for both the side panel and in-page overlay.
- **Side Panel UI (`src/sidepanel/`)**: Hosts `sidepanel.html`, `sidepanel.js`, `gemini_card.js`, `action_handlers.js`, and `diff_viewer.js`.

## Content Script Pipeline

Scripts in `manifest.json` load in strict dependency order at `document_idle`:

1. **UI Scanning & Driving (`src/content/ui/`)**: `docs_ui_scanner.js` and `docs_ui_driver.js` locate Closure/GM3 Wiz menus, submenus, and dialogs via visibility checks and coordinate events (`PointerEvent`, `MouseEvent`, keyboard shortcuts, and `Alt+/` menu search).
2. **Modular AutoTyper (`src/content/typer/` + `src/content/auto_typer.js`)**:
   - `editor_bridge.js`: Resolves `iframe.docs-texteventtarget-iframe`, editable targets, and empty Kix Selection range recovery.
   - `draft_parser.js`: Strips Markdown wrappers, separates heading levels (16pt title, 14pt chapter, 12pt subheadings, 12pt justified body), identifies TOC entries, and extracts piped/unpiped Markdown tables.
   - `keystroke_engine.js`: Maps characters/punctuation to US-ANSI key descriptors, dispatches Kix key sequences with `execCommand("insertText")` and `beforeinput`/`input` fallbacks, and yields every 120 characters.
   - `toolbar_formatter.js`: Stateful controls for bold, `#fontSizeInputElement` font size changes, alignment shortcuts, heading shortcuts, spell-popup suppression, and single-toggle `Insert -> Break -> Page break`.
   - `cursor_navigator.js`: Excludes header/footer DOM containers (`.kix-page-header`, `.kix-page-footer`, `.appsKixClientUiWizHeaderFooterSurfaceDescription`), exits active header/footer bars safely via iframe-scoped `Escape` plus body clicks strictly outside header/footer bounds, and navigates document sections.
3. **Formatting Modules (`src/content/format/` + `src/content/docs_formatter.js`)**: Coordinates `page_setup_formatter.js`, `typography_formatter.js`, `page_number_formatter.js` (supporting nested GM3 Wiz menus and dialogs), `find_replace_formatter.js`, `advanced_layout_formatter.js`, and `structure_inserter.js` (single-paste HTML tables with throttled native grid fallback).
4. **Page Intelligence (`src/content/learner/` + `src/content/page_learner.js`)**:
   - `style_auditor.js`: Checks typography consistency, PUEBI spelling rules, AI slop penalties, and chapter structural completeness.
   - `outline_extractor.js`: Builds outline/lastHeading continuation hints and classifies document genre.
   - `typography_detector.js`: Reads toolbar controls and bounded `getComputedStyle` samples.
   - `docs_observer.js` & `docs_bridge.js`: Suppress spellcheck bubbles via `document_start` CSS and route extension runtime messages.

## Verification Strategy

All unit and integrity suites live in `tests/` and execute inside an isolated `node:22-bookworm` container (`--network none`) via `./test.sh`.
