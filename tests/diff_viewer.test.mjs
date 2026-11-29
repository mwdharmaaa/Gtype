import test from "node:test";
import assert from "node:assert/strict";
import { DiffViewer } from "../src/sidepanel/diff_viewer.js";

test("DiffViewer tokenizes punctuation, computes additions/removals, and renders DOM spans safely", () => {
  const tokens = DiffViewer.tokenize("Halo, dunia!");
  assert.deepEqual(tokens, ["Halo", ",", " ", "dunia", "!"]);
  assert.deepEqual(DiffViewer.tokenize(""), []);

  const diff = DiffViewer.computeDiff("Koi merah sangat indah.", "Koi kohaku merah indah!");
  assert.ok(diff.some((d) => d.type === "added" && d.value === "kohaku"));
  assert.ok(diff.some((d) => d.type === "removed" && d.value === "sangat"));
  assert.ok(diff.some((d) => d.type === "same" && d.value === "Koi"));

  const appended = [];
  globalThis.document = {
    createDocumentFragment: () => ({
      children: appended,
      appendChild(el) { this.children.push(el); }
    }),
    createElement: (tag) => ({ tagName: tag, className: "", textContent: "" })
  };

  const container = {
    innerHTML: "dirty",
    textContent: "",
    appendChild(frag) { container._frag = frag; }
  };

  DiffViewer.renderToElement(container, "", "");
  assert.equal(container.textContent, "Tidak ada teks untuk dibandingkan.");

  DiffViewer.renderToElement(container, "Satu dua.", "Satu tiga.");
  assert.equal(container.innerHTML, "");
  assert.ok(appended.some((s) => s.className === "diff-tag diff-added" && s.textContent === "tiga"));
  assert.ok(appended.some((s) => s.className === "diff-tag diff-removed" && s.textContent === "dua"));

  const identical = DiffViewer.computeDiff("Bab 1 pendahuluan", "Bab 1 pendahuluan");
  assert.equal(identical.every((d) => d.type === "same"), true);

  const disjoint = DiffViewer.computeDiff("Alpha", "Omega");
  assert.ok(disjoint.some((d) => d.type === "removed" && d.value === "Alpha"));
  assert.ok(disjoint.some((d) => d.type === "added" && d.value === "Omega"));
});
