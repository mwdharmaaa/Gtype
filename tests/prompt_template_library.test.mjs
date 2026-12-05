import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const library = require("../src/shared/prompt_template_library.js");

test("ManaPromptLibrary exposes collaborator & KTI templates and pastes cleanly into textarea", () => {
  const templates = library.getTemplates();
  assert.ok(templates.some((t) => t.id === "collaborator_pro"));
  assert.ok(templates.some((t) => t.id === "kti_kuantitatif_full"));
  assert.ok(templates.some((t) => t.id === "reviewer_konsistensi"));
  assert.ok(templates.some((t) => t.id === "pustaka_riset"));

  const fakeTextarea = {
    value: "",
    focused: false,
    selectionStart: 0,
    selectionEnd: 0,
    focus() { this.focused = true; }
  };

  let callbackCalled = false;
  const applied = library.pasteTemplateToInput(fakeTextarea, "collaborator_pro", () => {
    callbackCalled = true;
  });
  assert.equal(applied.id, "collaborator_pro");
  assert.equal(fakeTextarea.focused, true);
  assert.equal(callbackCalled, true);
  assert.ok(fakeTextarea.value.includes("asisten penulis dan kolaborator ahli yang cerdas, analitis, dan adaptif"));
});
