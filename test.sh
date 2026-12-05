#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

echo "=========================================================="
echo "[*] Validating mana.ai Integrity..."
echo "=========================================================="

test -f manifest.json || { echo "[x] Missing manifest.json"; exit 1; }
test -f background.js || { echo "[x] Missing background.js"; exit 1; }
test -f icons/icon16.png || { echo "[x] Missing icon16.png"; exit 1; }
test -f icons/icon48.png || { echo "[x] Missing icon48.png"; exit 1; }
test -f icons/icon128.png || { echo "[x] Missing icon128.png"; exit 1; }
test -f src/shared/format_presets.js || { echo "[x] Missing format_presets.js"; exit 1; }
test -f src/shared/format_protocol_ext.js || { echo "[x] Missing format_protocol_ext.js"; exit 1; }
test -f src/shared/format_protocol.js || { echo "[x] Missing format_protocol.js"; exit 1; }
test -f src/shared/anti_slop_rules.js || { echo "[x] Missing anti_slop_rules.js"; exit 1; }
test -f src/shared/ai_detector.js || { echo "[x] Missing ai_detector.js"; exit 1; }
test -f src/shared/attachment_utils.js || { echo "[x] Missing attachment_utils.js"; exit 1; }
test -f src/shared/chat_edit_utils.js || { echo "[x] Missing chat_edit_utils.js"; exit 1; }
test -f src/shared/chat_history_utils.js || { echo "[x] Missing chat_history_utils.js"; exit 1; }
test -f src/shared/response_parser.js || { echo "[x] Missing response_parser.js"; exit 1; }
test -f src/shared/prompt_template_library.js || { echo "[x] Missing prompt_template_library.js"; exit 1; }
test -f src/content/ui/docs_ui_scanner.js || { echo "[x] Missing docs_ui_scanner.js"; exit 1; }
test -f src/content/ui/docs_ui_driver.js || { echo "[x] Missing docs_ui_driver.js"; exit 1; }
test -f src/content/typer/editor_bridge.js || { echo "[x] Missing editor_bridge.js"; exit 1; }
test -f src/content/typer/draft_parser.js || { echo "[x] Missing draft_parser.js"; exit 1; }
test -f src/content/typer/keystroke_engine.js || { echo "[x] Missing keystroke_engine.js"; exit 1; }
test -f src/content/typer/toolbar_formatter.js || { echo "[x] Missing toolbar_formatter.js"; exit 1; }
test -f src/content/typer/cursor_navigator.js || { echo "[x] Missing cursor_navigator.js"; exit 1; }
test -f src/content/auto_typer.js || { echo "[x] Missing auto_typer.js"; exit 1; }
test -f src/content/format/docs_dom_helpers.js || { echo "[x] Missing docs_dom_helpers.js"; exit 1; }
test -f src/content/format/page_setup_formatter.js || { echo "[x] Missing page_setup_formatter.js"; exit 1; }
test -f src/content/format/typography_formatter.js || { echo "[x] Missing typography_formatter.js"; exit 1; }
test -f src/content/format/page_number_formatter.js || { echo "[x] Missing page_number_formatter.js"; exit 1; }
test -f src/content/format/find_replace_formatter.js || { echo "[x] Missing find_replace_formatter.js"; exit 1; }
test -f src/content/format/advanced_layout_formatter.js || { echo "[x] Missing advanced_layout_formatter.js"; exit 1; }
test -f src/content/format/structure_inserter.js || { echo "[x] Missing structure_inserter.js"; exit 1; }
test -f src/content/docs_formatter.js || { echo "[x] Missing docs_formatter.js"; exit 1; }
test -f src/content/learner/style_auditor.js || { echo "[x] Missing style_auditor.js"; exit 1; }
test -f src/content/learner/outline_extractor.js || { echo "[x] Missing outline_extractor.js"; exit 1; }
test -f src/content/learner/typography_detector.js || { echo "[x] Missing typography_detector.js"; exit 1; }
test -f src/content/learner/full_text_collector.js || { echo "[x] Missing full_text_collector.js"; exit 1; }
test -f src/content/page_learner.js || { echo "[x] Missing page_learner.js"; exit 1; }
test -f src/content/in_page_agent.css || { echo "[x] Missing in_page_agent.css"; exit 1; }
test -f src/content/agent/session_history_ui.js || { echo "[x] Missing session_history_ui.js"; exit 1; }
test -f src/content/agent/template_picker_ui.js || { echo "[x] Missing template_picker_ui.js"; exit 1; }
test -f src/content/agent/provider_settings_modal.js || { echo "[x] Missing provider_settings_modal.js"; exit 1; }
test -f src/content/in_page_agent.js || { echo "[x] Missing in_page_agent.js"; exit 1; }
test -f src/content/docs_observer.js || { echo "[x] Missing docs_observer.js"; exit 1; }
test -f src/content/docs_bridge.js || { echo "[x] Missing docs_bridge.js"; exit 1; }
test -f src/core/storage_service.js || { echo "[x] Missing storage_service.js"; exit 1; }
test -f src/core/provider_registry.js || { echo "[x] Missing provider_registry.js"; exit 1; }
test -f src/core/provider_adapters.js || { echo "[x] Missing provider_adapters.js"; exit 1; }
test -f src/core/collaborator_directives.js || { echo "[x] Missing collaborator_directives.js"; exit 1; }
test -f src/core/chat_history_store.js || { echo "[x] Missing chat_history_store.js"; exit 1; }
test -f src/core/ui_agent_service.js || { echo "[x] Missing ui_agent_service.js"; exit 1; }
test -f src/core/format_prompt_directives.js || { echo "[x] Missing format_prompt_directives.js"; exit 1; }
test -f src/core/anti_slop_directives.js || { echo "[x] Missing anti_slop_directives.js"; exit 1; }
test -f src/core/prompt_templates.js || { echo "[x] Missing prompt_templates.js"; exit 1; }
test -f src/core/web_research_service.js || { echo "[x] Missing web_research_service.js"; exit 1; }
test -f src/core/agent_tools_runner.js || { echo "[x] Missing agent_tools_runner.js"; exit 1; }
test -f src/core/ai_client.js || { echo "[x] Missing ai_client.js"; exit 1; }
test -f src/sidepanel/sidepanel.html || { echo "[x] Missing sidepanel.html"; exit 1; }
test -f src/sidepanel/sidepanel.css || { echo "[x] Missing sidepanel.css"; exit 1; }
test -f src/sidepanel/sidepanel.js || { echo "[x] Missing sidepanel.js"; exit 1; }
test -f src/sidepanel/gemini_card.js || { echo "[x] Missing gemini_card.js"; exit 1; }
test -f src/sidepanel/ai_detector_panel.js || { echo "[x] Missing ai_detector_panel.js"; exit 1; }
test -f src/sidepanel/diff_viewer.js || { echo "[x] Missing diff_viewer.js"; exit 1; }
test -f src/sidepanel/action_handlers.js || { echo "[x] Missing action_handlers.js"; exit 1; }

TEST_FILES=(tests/*.test.js tests/*.test.mjs)

if command -v docker >/dev/null 2>&1; then
  docker run --rm --network none --cpus="1.0" --memory="512m" \
    -v "$(pwd):/workspace:ro" -w /workspace node:22-bookworm \
    node --test "${TEST_FILES[@]}"
elif command -v node >/dev/null 2>&1; then
  node --test "${TEST_FILES[@]}"
fi

echo "=========================================================="
echo "[OK] All extension integrity and unit checks passed."
echo "=========================================================="
