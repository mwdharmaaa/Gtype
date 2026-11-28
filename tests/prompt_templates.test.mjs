import test from "node:test";
import assert from "node:assert/strict";
import { PromptTemplates } from "../src/core/prompt_templates.js";

test("PromptTemplates directives expose live format engineering capability", () => {
  const discussDirective = PromptTemplates.getSystemDirective("discuss", {
    docTitle: "Skripsi Bab 1",
    fontFamily: "Arial",
    fontSize: "11pt"
  });
  assert.ok(discussDirective.includes("<<<FORMAT_AKSI>>>"));
  assert.ok(discussDirective.includes("setMargins"));
  assert.ok(discussDirective.includes("setFontFamily"));
  assert.ok(discussDirective.includes("insertPageNumbers"));
  assert.ok(discussDirective.includes("findAndReplace"));
  assert.ok(discussDirective.includes("setIndentationOptions"));
  assert.ok(discussDirective.includes("insertTable"));
  assert.ok(discussDirective.includes("insertTableOfContents"));
  assert.ok(discussDirective.includes("formatByTarget"));
  assert.ok(discussDirective.includes("applyPreset"));

  const writeDirective = PromptTemplates.getSystemDirective("write", null);
  assert.ok(writeDirective.includes("<<<FORMAT_AKSI>>>"));
});
