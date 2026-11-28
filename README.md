# Ask Gemini for Google Docs (with Auto-Type)

AI assistant modeled after the official Google Workspace **Ask Gemini** & **Help me write** in Google Docs, enhanced with **real-time autonomous typing** into the document. Built with Chrome Manifest V3.

## Key Features

- **Ask Gemini Conversational Side Panel**: Ask questions about your active document, draft new sections, summarize findings, or polish prose.
- **Autonomous Typing (Protokol: Langsung Selesai Satu Draf)**: Adopts the *Instant Whole Draft* protocol where document drafts are injected into Google Docs in a single pass with automatic page breaks (`Ctrl+Enter`) before every new chapter (`BAB`) so chapters never merge onto the previous chapter's page (see [TYPING_PROTOCOL.md](TYPING_PROTOCOL.md)).
- **Live AI Format Engineering (`DocsFormatter`)**: Beyond writing text, GTyipe AI outputs structured `<<<FORMAT_AKSI>>>` action plans to directly modify Google Docs font family, font size, page margins (cm/inches auto-detection), paper size (`A4`, `Letter`, `Legal`, `F4`), orientation (`portrait`, `landscape`), line spacing (`1.0`, `1.15`, `1.5`, `2.0`), paragraph spacing (`removeBefore`/`removeAfter`/`spaceBeforePt`/`spaceAfterPt`), paragraph alignment, bold/italic/underline/strikethrough, text/highlight colors, headings, indentation options (`firstLineCm`, `hangingCm`), bulleted/numbered lists, clear formatting, Find & Replace (`findAndReplace` + one-click PUEBI auto-fix), targeted section/heading formatting (`formatByTarget`), native tables (`insertTable`), native Table of Contents (`insertTableOfContents`), custom header/footer text (`setHeaderFooterText`), native page numbering (`insertPageNumbers`, `removePageNumbers`), page/section breaks (`insertBreak`), and academic presets (`skripsi`, `apa_7`, `laporan_formal`, `makalah`).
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
├── src/
│   ├── shared/
│   │   ├── anti_slop_rules.js      # AI cliché audit, style fingerprinting, and opener filter
│   │   ├── format_presets.js       # Academic presets, aliases, and margin parsers
│   │   ├── format_protocol_ext.js  # Extended format action normalizers and labels
│   │   └── format_protocol.js      # <<<FORMAT_AKSI>>> parser and action normalizer
│   ├── content/
│   │   ├── format/
│   │   │   ├── docs_dom_helpers.js         # Google Docs DOM/menu/shortcut helpers
│   │   │   ├── page_setup_formatter.js     # Page Setup margins, paper size, orientation
│   │   │   ├── typography_formatter.js     # Font family, size, spacing, align, styles
│   │   │   ├── page_number_formatter.js    # Native page numbering and page/section breaks
│   │   │   ├── find_replace_formatter.js   # Find & replace, PUEBI auto-fix, targeted format
│   │   │   ├── advanced_layout_formatter.js# Indentation options, lists, spacing, colors
│   │   │   └── structure_inserter.js       # Native tables, native TOC, header/footer text
│   │   ├── docs_formatter.js       # Format action orchestrator (window.DocsFormatter)
│   │   ├── auto_typer.js           # Instant draft injection and typography engine
│   │   ├── docs_observer.js        # Document metadata & selection reader
│   │   ├── docs_bridge.js          # Text/format action bridge and toast notifications
│   │   ├── in_page_agent.js        # In-page Gemini overlay and format execution
│   │   └── in_page_agent.css       # Google Workspace Material dark styling
│   ├── core/
│   │   ├── ai_client.js               # Google Gemini & OpenAI API integration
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
├── apps-script/
│   ├── Code.js                # DocumentApp companion controller
│   ├── Sidebar.html           # Native Docs Add-on sidebar UI
│   └── appsscript.json        # Apps Script OAuth manifest
├── runapp.sh                  # Single-enter dev runner (bash)
├── runapp.ps1                 # Single-enter dev runner (PowerShell)
├── test.sh                    # Automated integrity check (bash)
└── test.ps1                   # Automated integrity check (PowerShell)
```

## Quick Start (Chrome Extension)

1. Navigate to the repository:
   ```powershell
   cd C:\Users\someo\space\project\tools\ext\docs-paper-copilot
   ```
2. Launch Chrome with the extension preloaded:
   - On Windows PowerShell:
     ```powershell
     .\runapp.ps1
     ```
   - On Linux/macOS:
     ```bash
     bash runapp.sh
     ```
3. Open any Google Docs document.
4. Open the side panel or press `Alt+G` in Google Docs, enter your Gemini API Key in **Pengaturan**, and start prompting.
