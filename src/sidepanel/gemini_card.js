/**
 * mana.ai - AI Response Card Component
 * Strictly zero emojis and pure monochrome styling.
 * Parses and separates discussion commentary from clean document drafts.
 */

import { ActionHandlers } from "./action_handlers.js";
import { renderDetectorReport } from "./ai_detector_panel.js";
import "../shared/response_parser.js";

function escapeHtml(str) {
  return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function parseResponseDraft(rawText, options = {}) {
  const parser = globalThis.GTyipeResponseParser;
  if (parser && typeof parser.parseResponseDraft === "function") {
    return parser.parseResponseDraft(rawText, options);
  }
  return {
    discussionText: typeof rawText === "string" ? rawText : "",
    draftText: typeof rawText === "string" ? rawText : "",
    clarification: null,
    formatPlan: null,
    hasDraft: false,
    hasClarification: false,
    hasFormatActions: false
  };
}

export function renderGeminiCard(rawText, speed, onStatus, mode = "discuss", onOptionClick = null, contextData = {}) {
  const card = document.createElement("div");
  card.className = "gemini-card";

  const { discussionText, draftText, clarification, formatPlan, hasDraft, hasClarification, hasFormatActions } =
    parseResponseDraft(rawText, { allowHeuristicDraft: mode !== "chat" });
  const modeBadgeText = hasFormatActions && !hasDraft
    ? "Rekayasa Format"
    : (hasDraft
      ? "Draf Dokumen Siap"
      : (mode === "chat"
        ? "Diskusi Murni"
        : (mode === "collaborator"
          ? "Penulis Pro"
          : (mode === "reviewer" ? "Reviewer" : (mode === "discuss" ? "Diskusi" : "Draf Dokumen")))));

  let formatPlanHtml = "";
  if (hasFormatActions && formatPlan) {
    const describe = globalThis.GTyipeFormatProtocol?.describeFormatAction || ((a) => a.type);
    const itemsHtml = formatPlan.actions.map((a) => `<li class="gemini-format-plan-item">${escapeHtml(describe(a))}</li>`).join("");
    formatPlanHtml = `
      <div class="gemini-format-plan-card">
        <div class="gemini-format-plan-header">
          <span>Rencana Rekayasa Format</span>
          <span class="gemini-format-count">${formatPlan.actions.length} aksi</span>
        </div>
        ${formatPlan.summary ? `<div class="gemini-format-plan-summary">${escapeHtml(formatPlan.summary)}</div>` : ""}
        <ul class="gemini-format-plan-list">${itemsHtml}</ul>
        <button type="button" class="action-btn-type btn-apply-format">Terapkan Format ke Docs</button>
      </div>
    `;
  }

  let clarificationHtml = "";
  if (hasClarification && clarification) {
    clarificationHtml = `
      <div class="gemini-clarification-card">
        <div class="gemini-clarification-header">
          <svg viewBox="0 0 24 24" fill="currentColor" width="13" height="13">
            <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 17h-2v-2h2v2zm2.07-7.75l-.9.92C13.45 12.9 13 13.5 13 15h-2v-.5c0-1.1.45-2.1 1.17-2.83l1.24-1.26c.37-.36.59-.86.59-1.41 0-1.1-.9-2-2-2s-2 .9-2 2H7c0-2.76 2.24-5 5-5s5 2.24 5 5c0 1.04-.42 1.99-1.07 2.67z"/>
          </svg>
          <span>Konsultasi Arah Penulisan (Pilih atau Langsung Ketik Draf)</span>
        </div>
        <div class="gemini-clarification-question">${escapeHtml(clarification.question)}</div>
        <div class="gemini-clarification-options">
          ${clarification.options.map((opt, idx) => `
            <button type="button" class="gemini-clarification-opt-btn" data-opt-idx="${idx}">
              <strong>${escapeHtml(opt.label)}:</strong> ${escapeHtml(opt.text)}
            </button>
          `).join("")}
        </div>
      </div>
    `;
  }

  let draftBoxHtml = "";
  if (hasDraft) {
    draftBoxHtml = `
      <div class="gemini-draft-box">
        <div class="gemini-draft-header">
          <span class="gemini-draft-title">DRAF DOKUMEN SIAP KETIK</span>
          <span class="gemini-draft-sub">Hanya bagian ini yang diketik ke Docs</span>
        </div>
        <div class="gemini-draft-body">${escapeHtml(draftText)}</div>
      </div>
    `;
  }

  let sourcesHtml = "";
  const verifiedSources = Array.isArray(contextData?.grounding?.sources)
    ? contextData.grounding.sources.filter((s) => s && /^https?:\/\//i.test(s.uri || ""))
    : [];
  if (verifiedSources.length > 0) {
    const items = verifiedSources.slice(0, 8).map((s) =>
      `<a class="gemini-source-link" href="${escapeHtml(s.uri)}" target="_blank" rel="noopener noreferrer" title="${escapeHtml(s.uri)}">${escapeHtml(s.title || s.uri)}</a>`
    ).join("");
    sourcesHtml = `
      <div class="gemini-sources-box">
        <div class="gemini-sources-title">Sumber Web Terverifikasi (${verifiedSources.length})</div>
        <div class="gemini-sources-list">${items}</div>
      </div>
    `;
  }

  card.innerHTML = `
    <div class="gemini-card-header">
      <div class="card-header-left">
        <svg viewBox="0 0 24 24" fill="currentColor" width="14" height="14">
          <path d="M12 2L14.4 9.6L22 12L14.4 14.4L12 22L9.6 14.4L2 12L9.6 9.6L12 2Z"/>
        </svg>
        <span class="card-header-title">GTyipe</span>
      </div>
      <span class="card-mode-badge">${modeBadgeText}</span>
    </div>

    ${clarificationHtml}
    ${formatPlanHtml}
    ${discussionText ? `<div class="gemini-card-body">${escapeHtml(discussionText)}</div>` : ""}
    ${draftBoxHtml}
    ${sourcesHtml}
    <div class="ai-detector-panel" style="display: none;"></div>

    <div class="card-action-bar">
      <button type="button" class="action-btn-type btn-auto-type">Ketik Otomatis ke Docs</button>
      <button type="button" class="action-btn-sec btn-instant-insert">Insert Langsung</button>
      <button type="button" class="action-btn-sec btn-check-ai">Cek Pola AI</button>
      <button type="button" class="action-btn-sec btn-copy">Salin</button>
    </div>
    <div class="refine-chips-row">
      <button type="button" class="refine-chip" data-refine="shorten">Persingkat</button>
      <button type="button" class="refine-chip" data-refine="elaborate">Perluas</button>
      <button type="button" class="refine-chip" data-refine="headings">Format Judul</button>
      <button type="button" class="refine-chip" data-refine="daftar_isi">Daftar Isi</button>
      <button type="button" class="refine-chip" data-refine="daftar_pustaka">Daftar Pustaka</button>
      <button type="button" class="refine-chip" data-refine="humanize">Natural / Anti-Slop</button>
      <button type="button" class="refine-chip" data-refine="puebi">PUEBI</button>
      <button type="button" class="refine-chip" data-refine="dokter_dokumen">Dokter Dokumen</button>
    </div>
  `;

  // Content to be typed/inserted into Google Docs (clean draft prioritized, updated on refine)
  let currentTargetContent = hasDraft ? draftText : (discussionText || rawText);
  const detectorPanelEl = card.querySelector(".ai-detector-panel");

  const runRefine = async (refineType) => {
    onStatus(`Menyempurnakan (${refineType})...`);
    try {
      const refined = await ActionHandlers.refineText(currentTargetContent, refineType);
      currentTargetContent = refined;
      if (hasDraft) {
        const draftBodyEl = card.querySelector(".gemini-draft-body");
        if (draftBodyEl) draftBodyEl.textContent = refined;
      } else {
        const bodyEl = card.querySelector(".gemini-card-body");
        if (bodyEl) bodyEl.textContent = refined;
      }
      if (detectorPanelEl && detectorPanelEl.style.display !== "none") {
        runLocalAiAudit(false);
      }
      onStatus("Teks berhasil disempurnakan. Siap diketik ke Docs.");
    } catch (err) {
      onStatus(`Error refine: ${err.message}`);
    }
  };

  const runLocalAiAudit = (announce = true) => {
    const detector = globalThis.GTyipeAiDetector;
    if (!detector || typeof detector.analyzeDraft !== "function" || !detectorPanelEl) {
      if (announce) onStatus("Modul detektor AI lokal belum termuat.");
      return null;
    }
    const report = detector.analyzeDraft(currentTargetContent, contextData || {});
    renderDetectorReport(detectorPanelEl, report, () => runRefine("humanize"));
    if (announce) {
      onStatus(`Audit Pola AI: ${report.riskLabel} (${report.metrics.sentenceCount} kalimat, simpangan baku ${report.metrics.sentenceStdDev} kata).`);
    }
    return report;
  };

  if (hasClarification && clarification && typeof onOptionClick === "function") {
    card.querySelectorAll(".gemini-clarification-opt-btn").forEach((btn) => {
      btn.onclick = () => {
        const idx = parseInt(btn.dataset.optIdx, 10);
        const opt = clarification.options[idx];
        if (opt) {
          btn.classList.add("selected");
          onOptionClick(`Gunakan ${opt.label}: ${opt.text}. Kembangkan naskah dokumen ini lebih mendalam sesuai fokus tersebut.`);
        }
      };
    });
  }

  const applyFormatBtn = card.querySelector(".btn-apply-format");
  if (applyFormatBtn && formatPlan) {
    applyFormatBtn.onclick = async () => {
      applyFormatBtn.disabled = true;
      onStatus("Menerapkan rekayasa format ke Google Docs...");
      try {
        const res = await ActionHandlers.applyFormatActions(formatPlan.actions);
        onStatus(res?.success ? `Format diterapkan (${res.appliedCount} aksi berhasil).` : (res?.error || "Sebagian format gagal diterapkan."));
      } catch (err) {
        onStatus(`Error format: ${err.message}`);
      } finally {
        applyFormatBtn.disabled = false;
      }
    };
  }

  card.querySelector(".btn-auto-type").onclick = async () => {
    onStatus("GTyipe sedang memasukkan draf ke dokumen Docs...");
    try {
      await ActionHandlers.autoTypeToDocs(currentTargetContent, 0, null, "end", formatPlan?.actions || []);
      onStatus("Selesai memasukkan satu draf ke dokumen Docs.");
    } catch (err) {
      onStatus(`Error: ${err.message}`);
    }
  };

  card.querySelector(".btn-instant-insert").onclick = async () => {
    try {
      await ActionHandlers.insertToDocs(currentTargetContent);
      onStatus("Konten dimasukkan ke dokumen.");
    } catch (err) {
      onStatus(`Error: ${err.message}`);
    }
  };

  card.querySelector(".btn-check-ai").onclick = () => {
    if (detectorPanelEl && detectorPanelEl.style.display !== "none") {
      detectorPanelEl.style.display = "none";
      return;
    }
    runLocalAiAudit(true);
  };

  card.querySelector(".btn-copy").onclick = async () => {
    try {
      await navigator.clipboard.writeText(currentTargetContent);
      onStatus("Draf disalin ke clipboard.");
    } catch (err) {
      onStatus(`Error: ${err.message}`);
    }
  };

  card.querySelectorAll(".refine-chip").forEach((chip) => {
    chip.onclick = () => runRefine(chip.dataset.refine);
  });

  return card;
}
