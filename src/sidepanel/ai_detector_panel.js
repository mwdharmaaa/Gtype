/**
 * GTyipe - Local AI Detector UI Panel Renderer
 * Formats honest stylometric audit results inside response cards without fake scores.
 */

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function buildDetectorPanelHtml(report) {
  const m = report?.metrics || {};
  const metricsText = m.sentenceCount > 0
    ? `${m.sentenceCount} kalimat | ${m.wordCount} kata | Rata-rata ${m.avgWordsPerSentence} kata/kalimat | Simpangan baku ${m.sentenceStdDev} kata (rentang ${m.minWords}-${m.maxWords})`
    : "Belum ada kalimat isi yang dapat diukur.";

  const findings = Array.isArray(report?.findings) ? report.findings : [];
  const findingsHtml = findings.length > 0
    ? findings.map((f) => `
        <li class="ai-detector-finding sev-${escapeHtml(f.severity || "info")}">
          <span class="ai-finding-msg">${escapeHtml(f.message)}</span>
          ${f.evidence ? `<div class="ai-finding-ev">${escapeHtml(f.evidence)}</div>` : ""}
        </li>`).join("")
    : `<li class="ai-detector-finding sev-clean">Tidak ditemukan frasa klise AI, pengulangan pembuka, atau ritme kalimat yang terlalu seragam pada pemeriksaan lokal ini.</li>`;

  const snippets = Array.isArray(report?.flaggedSnippets) ? report.flaggedSnippets : [];
  const snippetsHtml = snippets.length > 0
    ? `<div class="ai-detector-section">
         <div class="ai-detector-sub">Kalimat yang Terindikasi Pola AI:</div>
         <ul class="ai-detector-snippets">
           ${snippets.map((s) => `
             <li>
               <div class="ai-snippet-quote">"${escapeHtml(s.sentence)}"</div>
               <div class="ai-snippet-tip">Pola: ${escapeHtml(s.phrase)} - ${escapeHtml(s.tip)}</div>
             </li>`).join("")}
         </ul>
       </div>`
    : "";

  const claims = Array.isArray(report?.unverifiedClaims) ? report.unverifiedClaims : [];
  const claimsHtml = claims.length > 0
    ? `<div class="ai-detector-section">
         <div class="ai-detector-sub">Data/Sitasi Perlu Cek Manual:</div>
         <div class="ai-claims-list">${claims.map((c) => `<span class="ai-claim-chip">${escapeHtml(c.value)}</span>`).join("")}</div>
       </div>`
    : "";

  const showFixBtn = report?.riskLevel === "medium" || report?.riskLevel === "high";
  const fixBtnHtml = showFixBtn
    ? `<button type="button" class="action-btn-sec btn-detector-humanize">Tulis Ulang Lebih Manusiawi</button>`
    : "";

  return `
    <div class="ai-detector-header">
      <span class="ai-detector-title">Audit Pola AI (Lokal)</span>
      <span class="ai-risk-badge risk-${escapeHtml(report?.riskLevel || "insufficient")}">${escapeHtml(report?.riskLabel || "Belum Cukup Data")}</span>
    </div>
    <div class="ai-detector-metrics">${escapeHtml(metricsText)}</div>
    <ul class="ai-detector-findings">${findingsHtml}</ul>
    ${snippetsHtml}
    ${claimsHtml}
    <div class="ai-detector-footer">
      <span class="ai-detector-disclaimer">${escapeHtml(report?.honestDisclaimer || "")}</span>
      ${fixBtnHtml}
    </div>
  `;
}

export function renderDetectorReport(containerEl, report, onHumanizeClick = null) {
  if (!containerEl || !report) return;
  containerEl.innerHTML = buildDetectorPanelHtml(report);
  containerEl.style.display = "block";

  const fixBtn = containerEl.querySelector(".btn-detector-humanize");
  if (fixBtn && typeof onHumanizeClick === "function") {
    fixBtn.onclick = onHumanizeClick;
  }
}
