import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");

test("manifest.json, sidepanel.html, and content_scripts maintain valid paths and dependency load order", () => {
  const manifestPath = path.join(ROOT, "manifest.json");
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));

  assert.equal(manifest.manifest_version, 3);
  assert.ok(fs.existsSync(path.join(ROOT, manifest.background.service_worker)));
  assert.ok(fs.existsSync(path.join(ROOT, manifest.side_panel.default_path)));

  for (const iconPath of Object.values(manifest.icons || {})) {
    assert.ok(fs.existsSync(path.join(ROOT, iconPath)), `Missing icon: ${iconPath}`);
  }

  const jsFiles = manifest.content_scripts.flatMap((cs) => cs.js || []);
  const cssFiles = manifest.content_scripts.flatMap((cs) => cs.css || []);
  for (const rel of [...jsFiles, ...cssFiles]) {
    assert.ok(fs.existsSync(path.join(ROOT, rel)), `Missing content asset: ${rel}`);
  }

  // Dependency order assertions
  const idx = (file) => jsFiles.indexOf(file);
  assert.ok(idx("src/shared/format_protocol.js") > idx("src/shared/format_presets.js"));
  assert.ok(idx("src/shared/format_protocol.js") > idx("src/shared/format_protocol_ext.js"));
  assert.ok(idx("src/shared/ai_detector.js") > idx("src/shared/anti_slop_rules.js"));
  assert.ok(idx("src/shared/attachment_utils.js") < idx("src/content/in_page_agent.js"));
  assert.ok(idx("src/shared/chat_edit_utils.js") < idx("src/content/in_page_agent.js"));
  assert.ok(idx("src/shared/chat_history_utils.js") < idx("src/content/agent/session_history_ui.js"));
  assert.ok(idx("src/content/agent/session_history_ui.js") < idx("src/content/in_page_agent.js"));
  assert.ok(idx("src/content/typer/editor_bridge.js") < idx("src/content/auto_typer.js"));
  assert.ok(idx("src/content/typer/draft_parser.js") < idx("src/content/auto_typer.js"));
  assert.ok(idx("src/content/typer/keystroke_engine.js") < idx("src/content/auto_typer.js"));
  assert.ok(idx("src/content/typer/toolbar_formatter.js") < idx("src/content/auto_typer.js"));
  assert.ok(idx("src/content/typer/cursor_navigator.js") < idx("src/content/auto_typer.js"));
  assert.ok(idx("src/content/learner/style_auditor.js") < idx("src/content/page_learner.js"));
  assert.ok(idx("src/content/learner/outline_extractor.js") < idx("src/content/page_learner.js"));
  assert.ok(idx("src/content/learner/typography_detector.js") < idx("src/content/page_learner.js"));
  assert.ok(idx("src/content/learner/full_text_collector.js") < idx("src/content/page_learner.js"));
  assert.ok(idx("src/shared/response_parser.js") < idx("src/content/in_page_agent.js"));
  assert.ok(idx("src/shared/prompt_template_library.js") < idx("src/content/agent/template_picker_ui.js"));
  assert.ok(idx("src/content/agent/template_picker_ui.js") < idx("src/content/in_page_agent.js"));
  assert.ok(idx("src/content/agent/provider_settings_modal.js") < idx("src/content/in_page_agent.js"));

  assert.equal(manifest.name, "mana.ai");
  const inPageJs = fs.readFileSync(path.join(ROOT, "src/content/in_page_agent.js"), "utf8");
  assert.ok(inPageJs.includes("ask mana"));
  assert.ok(inPageJs.includes("Alt+G"));
  assert.ok(inPageJs.includes('data-mode="collaborator"'));
  assert.ok(inPageJs.includes('data-mode="reviewer"'));
  assert.ok(inPageJs.includes('data-provider="opencode-go"'));

  const sidepanelDir = path.dirname(path.join(ROOT, manifest.side_panel.default_path));
  const sidepanelHtml = fs.readFileSync(path.join(ROOT, manifest.side_panel.default_path), "utf8");
  const scriptMatches = [...sidepanelHtml.matchAll(/<script[^>]+src="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(scriptMatches.length >= 5);
  for (const src of scriptMatches) {
    assert.ok(fs.existsSync(path.resolve(sidepanelDir, src)), `Missing sidepanel script: ${src}`);
  }
});

test("Extension codebase contains zero emojis and zero em dashes", () => {
  const walk = (dir) => {
    const out = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) out.push(...walk(full));
      else if (/\.(js|mjs|css|html|json)$/.test(entry.name)) out.push(full);
    }
    return out;
  };

  const files = [
    path.join(ROOT, "manifest.json"),
    path.join(ROOT, "background.js"),
    ...walk(path.join(ROOT, "src"))
  ];
  const EMOJI_RE = /\p{Extended_Pictographic}/u;
  for (const f of files) {
    const content = fs.readFileSync(f, "utf8");
    assert.equal(EMOJI_RE.test(content), false, `Emoji found in ${path.relative(ROOT, f)}`);
    assert.equal(content.includes("\u2014"), false, `Em dash found in ${path.relative(ROOT, f)}`);
  }
});
