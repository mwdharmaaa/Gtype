import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const APPS_SCRIPT_DIR = path.resolve(import.meta.dirname, "..", "apps-script");

test("apps-script manifest, Code.js companion handlers, and Sidebar.html satisfy V8 contract", () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(APPS_SCRIPT_DIR, "appsscript.json"), "utf8"));
  assert.equal(manifest.runtimeVersion, "V8");
  assert.ok(Array.isArray(manifest.oauthScopes));
  assert.ok(manifest.oauthScopes.includes("https://www.googleapis.com/auth/documents.currentonly"));

  const codeJs = fs.readFileSync(path.join(APPS_SCRIPT_DIR, "Code.js"), "utf8");
  for (const fn of ["onOpen", "showSidebar", "getActiveSelectionText", "replaceActiveSelection", "callGemini"]) {
    assert.ok(codeJs.includes(`function ${fn}(`), `Missing Apps Script function: ${fn}`);
  }

  const sidebarHtml = fs.readFileSync(path.join(APPS_SCRIPT_DIR, "Sidebar.html"), "utf8");
  assert.ok(sidebarHtml.includes("<script") || sidebarHtml.includes("google.script.run"));
});
