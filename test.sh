#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

echo "=========================================================="
echo "[*] Validating Docs Paper Copilot Integrity..."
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
test -f src/shared/response_parser.js || { echo "[x] Missing response_parser.js"; exit 1; }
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
test -f src/content/page_learner.js || { echo "[x] Missing page_learner.js"; exit 1; }
test -f src/content/in_page_agent.css || { echo "[x] Missing in_page_agent.css"; exit 1; }
test -f src/content/in_page_agent.js || { echo "[x] Missing in_page_agent.js"; exit 1; }
test -f src/content/docs_observer.js || { echo "[x] Missing docs_observer.js"; exit 1; }
test -f src/content/docs_bridge.js || { echo "[x] Missing docs_bridge.js"; exit 1; }
test -f src/core/storage_service.js || { echo "[x] Missing storage_service.js"; exit 1; }
test -f src/core/ui_agent_service.js || { echo "[x] Missing ui_agent_service.js"; exit 1; }
test -f src/core/format_prompt_directives.js || { echo "[x] Missing format_prompt_directives.js"; exit 1; }
test -f src/core/anti_slop_directives.js || { echo "[x] Missing anti_slop_directives.js"; exit 1; }
test -f src/core/prompt_templates.js || { echo "[x] Missing prompt_templates.js"; exit 1; }
test -f src/core/ai_client.js || { echo "[x] Missing ai_client.js"; exit 1; }
test -f src/sidepanel/sidepanel.html || { echo "[x] Missing sidepanel.html"; exit 1; }
test -f src/sidepanel/sidepanel.css || { echo "[x] Missing sidepanel.css"; exit 1; }
test -f src/sidepanel/sidepanel.js || { echo "[x] Missing sidepanel.js"; exit 1; }
test -f src/sidepanel/gemini_card.js || { echo "[x] Missing gemini_card.js"; exit 1; }
test -f src/sidepanel/diff_viewer.js || { echo "[x] Missing diff_viewer.js"; exit 1; }
test -f src/sidepanel/action_handlers.js || { echo "[x] Missing action_handlers.js"; exit 1; }

if command -v docker >/dev/null 2>&1; then
  docker run --rm --network none --cpus="1.0" --memory="512m" \
    -v "$(pwd):/workspace:ro" -w /workspace node:22-bookworm \
    node --test tests/editor_bridge.test.js tests/draft_parser.test.js tests/keystroke_engine.test.js tests/toolbar_formatter.test.js tests/cursor_navigator.test.js tests/docs_observer.test.js tests/docs_bridge.test.js tests/response_parser.test.js tests/format_presets.test.js tests/format_protocol_ext.test.js tests/format_protocol.test.js tests/docs_formatter.test.js tests/typography_formatter.test.js tests/page_setup_formatter.test.js tests/page_number_formatter.test.js tests/find_replace_formatter.test.js tests/advanced_layout_formatter.test.js tests/structure_inserter.test.js tests/docs_ui_driver.test.js tests/docs_ui_scanner.test.js tests/auto_typer_chapter_break.test.js tests/auto_typer_table.test.js tests/auto_typer_speed.test.js tests/perf_kix_safety.test.js tests/kix_root_causes.test.js tests/anti_slop_rules.test.js tests/page_learner_antislop.test.js tests/style_auditor.test.js tests/outline_extractor.test.js tests/prompt_templates.test.mjs tests/prompt_directives.test.mjs tests/manifest_integrity.test.mjs tests/apps_script_contract.test.mjs tests/ui_format_integration.test.mjs tests/storage_service.test.mjs tests/diff_viewer.test.mjs tests/ai_client.test.mjs tests/ui_agent_service.test.mjs tests/background_router.test.mjs tests/action_handlers.test.mjs
elif command -v node >/dev/null 2>&1; then
  node --test tests/editor_bridge.test.js tests/draft_parser.test.js tests/keystroke_engine.test.js tests/toolbar_formatter.test.js tests/cursor_navigator.test.js tests/docs_observer.test.js tests/docs_bridge.test.js tests/response_parser.test.js tests/format_presets.test.js tests/format_protocol_ext.test.js tests/format_protocol.test.js tests/docs_formatter.test.js tests/typography_formatter.test.js tests/page_setup_formatter.test.js tests/page_number_formatter.test.js tests/find_replace_formatter.test.js tests/advanced_layout_formatter.test.js tests/structure_inserter.test.js tests/docs_ui_driver.test.js tests/docs_ui_scanner.test.js tests/auto_typer_chapter_break.test.js tests/auto_typer_table.test.js tests/auto_typer_speed.test.js tests/perf_kix_safety.test.js tests/kix_root_causes.test.js tests/anti_slop_rules.test.js tests/page_learner_antislop.test.js tests/style_auditor.test.js tests/outline_extractor.test.js tests/prompt_templates.test.mjs tests/prompt_directives.test.mjs tests/manifest_integrity.test.mjs tests/apps_script_contract.test.mjs tests/ui_format_integration.test.mjs tests/storage_service.test.mjs tests/diff_viewer.test.mjs tests/ai_client.test.mjs tests/ui_agent_service.test.mjs tests/background_router.test.mjs tests/action_handlers.test.mjs
fi

echo "=========================================================="
echo "[OK] All extension integrity and unit checks passed."
echo "=========================================================="
