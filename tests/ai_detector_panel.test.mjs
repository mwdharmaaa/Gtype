import test from "node:test";
import assert from "node:assert/strict";
import { buildDetectorPanelHtml, renderDetectorReport } from "../src/sidepanel/ai_detector_panel.js";

test("buildDetectorPanelHtml renders honest metrics, findings, snippets, unverified claims, and escapes HTML", () => {
  const html = buildDetectorPanelHtml({
    insufficientData: false,
    riskLevel: "high",
    riskLabel: "Risiko Pola AI Tinggi",
    metrics: {
      sentenceCount: 5,
      wordCount: 92,
      avgWordsPerSentence: 18.4,
      minWords: 16,
      maxWords: 20,
      sentenceStdDev: 1.5
    },
    findings: [
      {
        severity: "high",
        category: "cliche",
        message: "Ditemukan 2 kalimat dengan frasa klise khas AI.",
        evidence: "Di era digital"
      }
    ],
    flaggedSnippets: [
      {
        category: "cliche",
        phrase: "Di era digital",
        tip: "Langsung sebutkan konteks empiris",
        sentence: "Di era digital <script>alert(1)</script> sangat cepat."
      }
    ],
    unverifiedClaims: [
      { type: "citation", value: "Anonim (2024)", matchedInSource: false }
    ],
    honestDisclaimer: "Audit lokal membaca variasi kalimat, pola frasa AI, dan kecocokan data sumber (bukan skor resmi Turnitin/GPTZero)."
  });

  assert.ok(html.includes("Risiko Pola AI Tinggi"));
  assert.ok(html.includes("5 kalimat"));
  assert.ok(html.includes("92 kata"));
  assert.ok(html.includes("Simpangan baku 1.5"));
  assert.ok(html.includes("Anonim (2024)"));
  assert.ok(html.includes("bukan skor resmi Turnitin/GPTZero"));
  assert.ok(html.includes("Tulis Ulang Lebih Manusiawi"));
  assert.equal(html.includes("<script>"), false);
  assert.ok(html.includes("&lt;script&gt;"));
});

test("renderDetectorReport wires quick-fix callback for medium/high risk and omits fix button on low risk", () => {
  let triggered = 0;
  const fakeBtn = { onclick: null };
  const container = {
    innerHTML: "",
    style: { display: "none" },
    querySelector: (sel) => (sel === ".btn-detector-humanize" ? fakeBtn : null)
  };

  renderDetectorReport(container, {
    insufficientData: false,
    riskLevel: "medium",
    riskLabel: "Risiko Pola AI Sedang",
    metrics: { sentenceCount: 4, wordCount: 60, avgWordsPerSentence: 15, minWords: 10, maxWords: 21, sentenceStdDev: 4.1 },
    findings: [{ severity: "medium", category: "source_audit", message: "1 sitasi belum diverifikasi.", evidence: "Budi (2022)" }],
    flaggedSnippets: [],
    unverifiedClaims: [{ type: "citation", value: "Budi (2022)", matchedInSource: false }],
    honestDisclaimer: "Audit lokal (bukan skor resmi Turnitin/GPTZero)."
  }, () => { triggered++; });

  assert.equal(container.style.display, "block");
  assert.equal(typeof fakeBtn.onclick, "function");
  fakeBtn.onclick();
  assert.equal(triggered, 1);

  const lowHtml = buildDetectorPanelHtml({
    insufficientData: false,
    riskLevel: "low",
    riskLabel: "Risiko Pola AI Rendah",
    metrics: { sentenceCount: 4, wordCount: 65, avgWordsPerSentence: 16.3, minWords: 8, maxWords: 25, sentenceStdDev: 6.2 },
    findings: [],
    flaggedSnippets: [],
    unverifiedClaims: [],
    honestDisclaimer: "Audit lokal (bukan skor resmi Turnitin/GPTZero)."
  });
  assert.equal(lowHtml.includes("Tulis Ulang Lebih Manusiawi"), false);
});
