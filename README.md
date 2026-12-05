# mana.ai - Multi-Provider AI Collaborator & Auto-Type for Google Docs

Chrome Manifest V3 extension (`"name": "mana.ai"`, `"version": "2.0.0"`, `default_title: "mana.ai for Google Docs"`) paired with a Google Apps Script companion (`apps-script/`), combining multi-provider AI routing (Google Gemini, OpenAI, Anthropic Claude, OpenRouter, OpenCode Zen, and Custom OpenAI-Compatible), five specialized modes (`chat`, `collaborator`, `discuss`, `write`, `reviewer`), reusable Prompt Templates, autonomous Kix editor typing/formatting, multimodal `.docx`/PDF/image attachment ingestion, and local stylometric AI detection.

## Key Features

- **Five Assistant Modes (`src/sidepanel/sidepanel.html` & `src/content/in_page_agent.js`)**: `chat` (Diskusi), `collaborator` (Penulis Pro - discusses outline, angle, and logic critique before drafting), `discuss` (Tulis & Format), `write` (Tulis Langsung), and `reviewer` (Reviewer - critical logic & cross-chapter audit), backed by multi-turn `conversationHistory` and inline prompt editing (`src/shared/chat_edit_utils.js`).
- **In-Page "ask mana" Dock & Wide Overlay (`Alt+G`)**: Bottom-right `"ask mana"` dock inside Google Docs (`src/content/in_page_agent.js`) with inline provider/API key settings modal (`provider_settings_modal.js`) and one-click Prompt Template picker (`template_picker_ui.js`, `src/shared/prompt_template_library.js`).
- **Autonomous Typing (`TYPING_PROTOCOL.md`)**: Injects whole drafts in a single pass with automatic `Ctrl+Enter` page breaks before every new chapter (`BAB`), plus *Ketik Otomatis*, *Insert Langsung*, and clipboard sync.
- **Live AI Format & Autonomous UI Engineering (`DocsFormatter` + `DocsUiDriver`)**: Emits structured `<<<FORMAT_AKSI>>>` plans and drives Google Docs menus, omnibox Menu Search (`Alt+/`), and MAIN-world scripting (`world: "MAIN"`) for margins, typography, page/section breaks, Find & Replace, native tables/TOC, header/footer text, native Roman/Arabic page numbering, and academic presets (`skripsi`, `apa_7`, `laporan_formal`, `makalah`).
- **Multimodal Attachments & Client-Side `.docx` Extraction (`src/shared/attachment_utils.js`)**: Drag-and-drop, clipboard paste, and file picker uploads (up to 5 files, 12 MB/file, 16 MB inline cap) supporting PNG/JPG/WebP/GIF images, PDFs, text/code files, and native browser `.docx` extraction.
- **Local Forensic AI Detector ("Cek Pola AI" in `src/shared/ai_detector.js`)**: Runs locally with zero API calls to measure sentence count, word count, sentence-length standard deviation (burstiness), LLM cliché matches, opener repetition, and unverified numeric/citation claims.
- **Anti-AI-Slop Prose & Style Mirroring (`src/core/anti_slop_directives.js`, `src/shared/anti_slop_rules.js`)**: Mirrors the document's `writingFingerprint` and enforces PUEBI/punctuation checks (`Dokter Dokumen`, `Persingkat`, `Perluas`, `Format Judul`, `Daftar Isi`, `Daftar Pustaka`, `PUEBI`).

## Technology Stack and Functional Breakdown

### 1. Core Languages and Standards
- **JavaScript ES Modules (`background.js`, `src/core/*.js`, `src/sidepanel/{sidepanel,action_handlers,ai_detector_panel,diff_viewer,gemini_card}.js`, `tests/*.test.mjs`)**: Modular service worker, API clients, and side-panel controllers.
- **Classic UMD/IIFE JavaScript (`src/shared/*.js`, `src/content/**/*.js`)**: Shared modules attach `globalThis.GTyipe*` plus CommonJS `module.exports` for Node testing; 32 ordered content scripts expose `window.*` APIs in the Google Docs tab. Zero bundler or `package.json`.
- **Google Apps Script V8 (`apps-script/Code.js`, `Sidebar.html`, `appsscript.json`)**: Native Google Docs Add-on fallback using `DocumentApp`, `HtmlService`, `PropertiesService.getUserProperties()`, and `UrlFetchApp.fetch` to Gemini (`gemini-3.5-flash-lite` / `gemini-3.8-pro`) under scopes `documents.currentonly`, `script.container.ui`, and `script.external_request`.
- **HTML5, CSS3, Bash, and PowerShell**: Material dark UI (`#121212`/`#1c1c1c`, system fonts, inline SVGs) and single-enter automation scripts.

### 2. Chrome Manifest V3 Platform and APIs (`manifest.json`)
- **Permissions**: `sidePanel`, `activeTab`, `storage`, `scripting`, `clipboardRead`, `clipboardWrite`.
- **Host Permissions**: `https://docs.google.com/document/*`, `https://generativelanguage.googleapis.com/*`, `https://api.openai.com/*`.
- **Background & Content Setup**: ES Module worker (`background.js`), side panel (`src/sidepanel/sidepanel.html`), 1 CSS (`in_page_agent.css` at `document_start`) + 32 ordered content scripts (`document_idle`) on `https://docs.google.com/document/*`.
- **Chrome APIs Used**:
  - `chrome.sidePanel.setPanelBehavior` / `chrome.sidePanel.open` & `chrome.action.onClicked`: Opens the side panel on toolbar click.
  - `chrome.scripting.executeScript({ world: "MAIN" })` (`src/core/ui_agent_service.js`): Executes `mainWorldDomRunner` inside the Google Docs page JS context to drive `#docs-omnibox-toolbar` (`Alt+/`) and click Closure/GM3 Wiz controls.
  - `chrome.tabs.query` / `chrome.tabs.sendMessage` & `chrome.runtime` (`onInstalled`, `onMessage`, `sendMessage`): Routes `GET_DOC_INFO`, `GET_SELECTED_TEXT`, `GET_PAGE_PROFILE`, `GET_DOC_HEALTH`, `CALIBRATE_TYPOGRAPHY`, `APPLY_FORMAT_ACTIONS`, `AUTO_FIX_PUEBI`, `RUN_AUTONOMOUS_UI_GOAL`, `AUTO_TYPE_REVISION`, `MOVE_CURSOR_TO`, `APPLY_REVISION`, `LIST_GEMINI_MODELS`, `EXECUTE_AGENT_PROMPT`, `ASK_GEMINI`, and `REFINE_TEXT`.
  - `chrome.storage.local` & `chrome.storage.onChanged` (`src/core/storage_service.js`): Stores `provider`, per-provider `apiKeys`, `customBaseUrl`, `customModel`, `opencodeBaseUrl`, `model`, `academicStyle`, `temperature`, `autoCopyOnGenerate`, and `speed` (with `localStorage` fallback `mana_ai_settings` and legacy `docs_copilot_settings` migration).

### 3. Google Docs Kix Automation and Client Binary Web APIs
- **Kix Editor Input Pipeline (`src/content/typer/*`, `format/*`, `ui/*`)**: Targets `iframe.docs-texteventtarget-iframe` and dispatches synthetic `KeyboardEvent`, `PointerEvent`, `MouseEvent`, `InputEvent` (`beforeinput`/`input`), `ClipboardEvent("paste")` with `DataTransfer`, `document.execCommand("insertText")`, `navigator.clipboard.writeText`, state-guarded `#fontSizeInputElement` updates, and `MutationObserver` spellcheck popup suppression (`docsSpellWizCheckupSurface`).
- **Native `.docx` Decompression (`src/shared/attachment_utils.js`)**: Parses ZIP End-of-Central-Directory / Central Directory headers using `DataView` and `Uint8Array`, decompresses `word/document.xml` in-browser via `DecompressionStream("deflate-raw")`, `Blob.stream()`, and `Response.text()`, and decodes UTF-8 XML text via `TextDecoder` without external ZIP libraries.

### 4. AI Providers and Custom Response Protocols
- **Google Gemini REST API v1beta (`src/core/ai_client.js`)**: Queries `GET /v1beta/models` for live model discovery and calls `POST /v1beta/models/<model>:generateContent` (`AbortController` 75s timeout, `maxOutputTokens: 32768`, `inlineData` multimodal payloads, `encodeURIComponent` key sanitization, and fast `400` invalid-key rejection).
- **Multi-Provider Support (`src/core/provider_registry.js`, `src/core/provider_adapters.js`)**: Full UI & backend support with separate stored API keys for OpenAI (`api.openai.com/v1`), Anthropic Claude (`api.anthropic.com/v1/messages`), OpenRouter (`openrouter.ai/api/v1`), OpenCode Zen (`opencode.ai/zen/v1`), and Custom OpenAI-Compatible endpoints.
- **Structured Delimiters (`src/shared/response_parser.js`, `format_protocol.js`)**: Parses `<<<FORMAT_AKSI>>>`, `<<<KLARIFIKASI>>>`, `<<<DRAF_DOKUMEN>>>`, `[JUDUL_DOKUMEN]`, and `[JUDUL_1..3]`.

### 5. Testing and Containerized Verification
- **Node.js 22 Built-in Test Runner (`node:test`, `node:assert/strict`)**: 49 test files (`40` `.test.js` + `9` `.test.mjs`) verifying parsers, AI client routing, `.docx` decompression, AI detector heuristics, Kix typers/formatters, manifest integrity (zero emojis/em dashes), and Apps Script contracts.
- **Isolated Docker Test Runner (`test.sh`)**: Runs `node --test tests/*.test.js tests/*.test.mjs` inside `node:22-bookworm` (`--network none --cpus="1.0" --memory="512m"`, falling back to host `node`).

## Project Structure

```text
mana.ai/
├── manifest.json                   # MV3 config ("mana.ai" v2.0.0)
├── background.js                   # ES Module service worker router
├── README.md
├── TYPING_PROTOCOL.md              # Instant Whole Draft & BAB page-break spec
├── TEST_PUSH_VERIFICATION.md
├── docs/architecture.md
├── icons/                          # icon16.png, icon48.png, icon128.png
├── apps-script/
│   ├── Code.js                     # Google Apps Script DocumentApp controller
│   ├── Sidebar.html                # Native Docs Add-on sidebar UI
│   └── appsscript.json             # OAuth scopes & V8 runtime manifest
├── src/
│   ├── shared/                     # 8 shared modules (ai_detector, attachment_utils, chat_edit_utils, anti_slop_rules, format_presets, format_protocol, format_protocol_ext, response_parser)
│   ├── content/
│   │   ├── ui/                     # docs_ui_scanner.js, docs_ui_driver.js
│   │   ├── typer/                  # editor_bridge, draft_parser, keystroke_engine, toolbar_formatter, cursor_navigator
│   │   ├── format/                 # docs_dom_helpers, page_setup, typography, page_number, find_replace, advanced_layout, structure_inserter
│   │   ├── learner/                # full_text_collector, style_auditor, outline_extractor, typography_detector
│   │   └── *.js / *.css            # docs_formatter, auto_typer, page_learner, docs_observer, docs_bridge, in_page_agent
│   ├── core/                       # ai_client, ui_agent_service, anti_slop_directives, format_prompt_directives, prompt_templates, storage_service
│   └── sidepanel/                  # sidepanel.{html,css,js}, action_handlers, ai_detector_panel, diff_viewer, gemini_card
├── tests/                          # 49 Node.js unit & integrity suites (40 .test.js + 9 .test.mjs)
├── runapp.sh / runapp.ps1
└── test.sh   / test.ps1
```

## Quick Start & Testing

```bash
# Launch isolated Chrome profile with GTyipe loaded on Google Docs
./runapp.sh        # Linux / macOS (or .\runapp.ps1 on Windows)

# Run full 49-file Node test suite in isolated Docker container
./test.sh          # Linux / macOS
.\test.ps1         # Windows file & manifest integrity check
```
