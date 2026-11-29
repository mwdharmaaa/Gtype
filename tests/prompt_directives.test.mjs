import test from "node:test";
import assert from "node:assert/strict";
import { ANTI_SLOP_PROSE_DIRECTIVE, buildStyleAnchorSection } from "../src/core/anti_slop_directives.js";
import { FORMAT_ENGINEERING_DIRECTIVE } from "../src/core/format_prompt_directives.js";

test("anti_slop_directives injects fingerprint metrics cleanly and bans AI cliché openers", () => {
  assert.ok(ANTI_SLOP_PROSE_DIRECTIVE.includes("ANTI-AI-SLOP"));
  assert.ok(ANTI_SLOP_PROSE_DIRECTIVE.includes("ANTI-FABRIKASI"));
  assert.equal(buildStyleAnchorSection(null), "");

  const anchored = buildStyleAnchorSection({
    writingFingerprint: {
      styleSummary: "kalimat rata-rata ~16 kata",
      sampleAnchorParagraphs: ["Sampel paragraf pembuka."]
    }
  });
  assert.ok(anchored.includes("kalimat rata-rata ~16 kata"));
  assert.ok(anchored.includes("Sampel paragraf pembuka."));
});

test("format_prompt_directives exposes native format action schemas for tables and page numbers", () => {
  assert.ok(FORMAT_ENGINEERING_DIRECTIVE.includes("FORMAT_AKSI"));
  assert.ok(FORMAT_ENGINEERING_DIRECTIVE.includes("insertPageNumbers"));
  assert.ok(FORMAT_ENGINEERING_DIRECTIVE.includes("insertTable"));
  assert.ok(FORMAT_ENGINEERING_DIRECTIVE.includes("setHeaderFooterText"));
  assert.ok(FORMAT_ENGINEERING_DIRECTIVE.includes("runAutonomousUi"));
});
