# Ask Gemini for Google Docs (with Auto-Type)

AI assistant modeled after the official Google Workspace **Ask Gemini** & **Help me write** in Google Docs, enhanced with **real-time autonomous typing** into the document. Built with Chrome Manifest V3.

## Key Features

- **Ask Gemini Conversational Side Panel**: Ask questions about your active document, draft new sections, summarize findings, or polish prose.
- **Autonomous Typing (Protokol: Langsung Selesai Satu Draf)**: Adopts the *Instant Whole Draft* protocol where document drafts are injected into Google Docs in a single pass with automatic page breaks (`Ctrl+Enter`) before every new chapter (`BAB`) so chapters never merge onto the previous chapter's page (see [TYPING_PROTOCOL.md](TYPING_PROTOCOL.md)).
- **Live AI Format & Autonomous UI Engineering (`DocsFormatter` + `DocsUiDriver`)**: Beyond writing text, GTyipe AI outputs structured `<<<FORMAT_AKSI>>>` action plans and autonomously clicks/drives live Google Docs UI menus, submenus (e.g., `Sisipkan -> Batas halaman`), omnibox Menu Search (`Alt+/`), and MAIN-world scripting (`world: "MAIN"`) via its Extester-style UI driver (`menuSearch`, `clickMenuPath`, `clickUi`, `runAutonomousUi`), supporting typography, margins, page/section breaks, Find & Replace, native tables/TOC, header/footer text, native page numbering, and academic presets (`skripsi`, `apa_7`, `laporan_formal`, `makalah`).
- **In-Page "Help Me Write" Pill (`Alt+G`)**: A floating Gemini sparkle pill on Google Docs that pops up an inline prompt bar to generate drafts at your cursor.
- **Doc Context Awareness**: Automatically reads the document title and current user selection to tailor answers.
- **Instant Refine Actions**: Refine any generated response with single-click actions: *Persingkat*, *Perluas*, *Natural / Anti-Slop*, *Format Judul*, *Daftar Isi*, *Daftar Pustaka*, *PUEBI*, and *Dokter Dokumen*.
- **Anti-AI-Slop Prose & Style Mirroring**: Enforces human sentence rhythm, bans Indonesian/English LLM cliché openers and empty filler buzzwords, mirrors the author's existing sentence cadence (`writingFingerprint`), audits cliché phrases in Dokter Dokumen, and strips filler openers before typing.
- **Direct Insertion & Clipboard Sync**: Choose between *Ketik Otomatis* (live streaming), *Insert Langsung* (instant overwrite), or *Salin*.

## Project Structure

```text
docs-paper-copilot/
├── manifest.json              # Chrome Manifest V3 configuration
├── background.js              # Background service worker (ES module)
├── icons/                     # Extension icons (16px, 48px, 128px)
├── docs/
│   └── architecture.md        # System layers and content pipeline reference
├── src/
│   ├── shared/
│   │   ├── anti_slop_rules.js      # AI cliché audit, style fingerprinting, and opener filter
│   │   ├── format_presets.js       # Academic presets, aliases, and margin parsers
│   │   ├── format_protocol_ext.js  # Extended format action normalizers and labels
│   │   ├── format_protocol.js      # <<<FORMAT_AKSI>>> parser and action normalizer
│   │   └── response_parser.js      # Shared draft/clarification/format response parser
│   ├── content/
│   │   ├── ui/
│   │   │   ├── docs_ui_scanner.js         # Google Docs UI control and menu scanner
│   │   │   └── docs_ui_driver.js          # Click/hover/omnibox and autonomous UI loop
│   │   ├── typer/
│   │   │   ├── editor_bridge.js           # Kix iframe/target locator and selection recovery
│   │   │   ├── draft_parser.js            # Markdown cleaner, headings, TOC, and tables
│   │   │   ├── keystroke_engine.js        # Keystroke descriptor map and input dispatch
│   │   │   ├── toolbar_formatter.js       # Bold, font size, alignment, and page break UI
│   │   │   └── cursor_navigator.js        # Header/footer safe exit and section navigation
│   │   ├── format/
│   │   │   ├── docs_dom_helpers.js         # Google Docs DOM/menu/dialog helpers
│   │   │   ├── page_setup_formatter.js     # Page Setup margins, paper size, orientation
│   │   │   ├── typography_formatter.js     # Font family, size, spacing, align, styles
│   │   │   ├── page_number_formatter.js    # Native page numbering and page/section breaks
│   │   │   ├── find_replace_formatter.js   # Find & replace, PUEBI auto-fix, targeted format
│   │   │   ├── advanced_layout_formatter.js# Indentation options, lists, spacing, colors
│   │   │   └── structure_inserter.js       # HTML/native tables, native TOC, header/footer text
│   │   ├── learner/
│   │   │   ├── style_auditor.js           # Typography, PUEBI, slop, and structure scorer
│   │   │   ├── outline_extractor.js       # Outline builder and tone/genre classifier
│   │   │   └── typography_detector.js     # Active font, size, margin, and spacing reader
│   │   ├── docs_formatter.js # Format action orchestrator (window.DocsFormatter)
│   │   ├── auto_typer.js     # Draft typing loop coordinator
│   │   ├── page_learner.js   # Document profile and context coordinator
│   │   ├── docs_observer.js  # Document metadata, selection reader, and spell suppressor
│   │   ├── docs_bridge.js    # Text/format action bridge and toast notifications
│   │   ├── in_page_agent.js  # In-page Gemini overlay and format execution
│   │   └── in_page_agent.css # Google Workspace Material dark styling
│   ├── core/
│   │   ├── ai_client.js               # Google Gemini & OpenAI API integration
│   │   ├── ui_agent_service.js        # MAIN-world scripting runner and UI step planner
│   │   ├── anti_slop_directives.js    # Anti-AI-slop rules and author style-mirroring
│   │   ├── format_prompt_directives.js# AI directives for live format engineering
│   │   ├── prompt_templates.js        # Gemini system directives and refine prompts
│   │   └── storage_service.js         # Persistent local storage for keys & settings
│   └── sidepanel/
│       ├── sidepanel.html     # Ask Gemini side panel interface
│       ├── sidepanel.css      # Material dark theme stylesheet
│       ├── sidepanel.js       # Conversation flow & event controller
│       ├── gemini_card.js     # Response card component with action toolbar
│       ├── action_handlers.js # Coordination between Docs, worker, and AI
│       └── diff_viewer.js     # Text comparison visualizer
├── tests/                     # Isolated Docker Node unit & integrity test suites
├── apps-script/
│   ├── Code.js                # DocumentApp companion controller
│   ├── Sidebar.html           # Native Docs Add-on sidebar UI
│   └── appsscript.json        # Apps Script OAuth manifest
├── runapp.sh                  # Single-enter dev runner (bash)
├── runapp.ps1                 # Single-enter dev runner (PowerShell)
├── test.sh                    # Automated Docker integrity & test runner (bash)
└── test.ps1                   # Automated integrity check (PowerShell)
```

For architecture internals and module dependency order, see [docs/architecture.md](docs/architecture.md).

## Quick Start (Chrome Extension)

1. Navigate to your local clone of `docs-paper-copilot`.
2. Launch Chrome with the extension preloaded:
   - On Windows PowerShell:
     ```powershell
     .\runapp.ps1
     ```
   - On Linux/macOS:
     ```bash
     bash runapp.sh
     ```
3. Run the verification test suite inside Docker:
   ```bash
   ./test.sh
   ```
4. Open any Google Docs document, open the side panel or press `Alt+G`, configure your Gemini API Key in Settings, and start prompting.
