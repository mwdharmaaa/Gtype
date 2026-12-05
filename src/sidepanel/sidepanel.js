/**
 * mana.ai - Side Panel Controller
 * Handles multi-provider AI discussions, Penulis Pro / Reviewer modes, template pasting, and autonomous typing.
 * Strictly zero emojis and pure monochrome workflow.
 */

import { StorageService } from "../core/storage_service.js";
import { getProviderMeta, getDefaultModelForProvider } from "../core/provider_registry.js";
import { ActionHandlers } from "./action_handlers.js";
import { renderGeminiCard, parseResponseDraft } from "./gemini_card.js";

document.addEventListener("DOMContentLoaded", async () => {
  const promptInput = document.getElementById("prompt-input");
  const sendBtn = document.getElementById("btn-send-prompt");
  const messagesList = document.getElementById("messages-list");
  const welcomeCard = document.getElementById("welcome-card");
  const footerStatus = document.getElementById("footer-status");
  const clearChatBtn = document.getElementById("btn-clear-chat");
  const selectionBar = document.getElementById("selection-bar");
  const selectionPreview = document.getElementById("selection-preview");
  const clearSelectionBtn = document.getElementById("btn-clear-selection");
  const settingsDrawer = document.getElementById("settings-drawer");
  const openSettingsBtn = document.getElementById("btn-open-settings");
  const closeSettingsBtn = document.getElementById("btn-close-settings");
  const saveSettingsBtn = document.getElementById("btn-save-settings");
  const docTitleLabel = document.getElementById("doc-title-label");
  const pageProfileSummary = document.getElementById("page-profile-summary");
  const relearnSidepanelBtn = document.getElementById("btn-relearn-sidepanel");
  const btnModeChat = document.getElementById("btn-mode-chat");
  const btnModeCollaborator = document.getElementById("btn-mode-collaborator");
  const btnModeDiscuss = document.getElementById("btn-mode-discuss");
  const btnModeWrite = document.getElementById("btn-mode-write");
  const btnModeReviewer = document.getElementById("btn-mode-reviewer");
  const templateBtn = document.getElementById("btn-sp-template");
  const templateMenu = document.getElementById("sp-template-menu");
  const docHealthScore = document.getElementById("doc-health-score");
  const btnToggleHealth = document.getElementById("btn-toggle-health-drawer");
  const docHealthDrawer = document.getElementById("doc-health-drawer");
  const btnCloseHealth = document.getElementById("btn-close-health-drawer");
  const healthDrawerBody = document.getElementById("health-drawer-body");
  const btnHealthCalibrate = document.getElementById("btn-health-calibrate");
  const btnHealthFormatSkripsi = document.getElementById("btn-health-format-skripsi");
  const btnHealthFixPuebi = document.getElementById("btn-health-fix-puebi");
  const attachBtn = document.getElementById("btn-attach-file");
  const attachmentInput = document.getElementById("attachment-input");
  const attachmentChipsBar = document.getElementById("attachment-chips-bar");
  const promptDropzone = document.getElementById("prompt-dropzone");

  let currentMode = "discuss"; // "discuss" | "write"
  let conversationHistory = []; // Array of { role: "user" | "model", text: string, attachments?: array }
  let activeSessionId = null;
  let activeDocKey = "doc:global";
  let currentSelectionContext = "";
  let currentPageProfile = null;
  let pendingAttachments = [];

  function renderPendingAttachments() {
    if (!attachmentChipsBar) return;
    attachmentChipsBar.innerHTML = "";
    if (pendingAttachments.length === 0) {
      attachmentChipsBar.style.display = "none";
      return;
    }
    attachmentChipsBar.style.display = "flex";
    const fmtSize = globalThis.GTyipeAttachments?.formatSize || ((b) => `${b} B`);

    pendingAttachments.forEach((att, idx) => {
      const chip = document.createElement("div");
      chip.className = "attachment-chip";
      if (att.kind === "inline" && att.mimeType?.startsWith("image/") && att.data) {
        const img = document.createElement("img");
        img.className = "attachment-chip-thumb";
        img.src = `data:${att.mimeType};base64,${att.data}`;
        img.alt = att.name;
        chip.appendChild(img);
      }
      const nameEl = document.createElement("span");
      nameEl.className = "attachment-chip-name";
      nameEl.textContent = att.name;
      nameEl.title = att.name;
      chip.appendChild(nameEl);

      const sizeEl = document.createElement("span");
      sizeEl.className = "attachment-chip-size";
      sizeEl.textContent = fmtSize(att.sizeBytes || 0);
      chip.appendChild(sizeEl);

      const rmBtn = document.createElement("button");
      rmBtn.type = "button";
      rmBtn.className = "attachment-chip-remove";
      rmBtn.textContent = "x";
      rmBtn.title = "Hapus lampiran";
      rmBtn.onclick = () => {
        pendingAttachments.splice(idx, 1);
        renderPendingAttachments();
      };
      chip.appendChild(rmBtn);
      attachmentChipsBar.appendChild(chip);
    });
  }

  async function addAttachmentFiles(fileList) {
    const utils = globalThis.GTyipeAttachments;
    if (!utils || !fileList || fileList.length === 0) return;
    try {
      const processed = [];
      for (const file of Array.from(fileList)) {
        processed.push(await utils.processFile(file));
      }
      pendingAttachments = utils.validateAttachmentBatch(pendingAttachments, processed);
      renderPendingAttachments();
      footerStatus.textContent = `${pendingAttachments.length} lampiran siap dikirim.`;
    } catch (err) {
      footerStatus.textContent = `Lampiran gagal: ${err.message}`;
    }
  }

  if (attachBtn && attachmentInput) {
    attachBtn.onclick = () => attachmentInput.click();
    attachmentInput.onchange = () => {
      addAttachmentFiles(attachmentInput.files);
      attachmentInput.value = "";
    };
  }
  if (promptInput) {
    promptInput.addEventListener("paste", (e) => {
      const files = Array.from(e.clipboardData?.files || []);
      if (files.length > 0) {
        e.preventDefault();
        addAttachmentFiles(files);
      }
    });
  }
  if (promptDropzone) {
    promptDropzone.addEventListener("dragover", (e) => {
      e.preventDefault();
      promptDropzone.classList.add("drag-over");
    });
    promptDropzone.addEventListener("dragleave", () => {
      promptDropzone.classList.remove("drag-over");
    });
    promptDropzone.addEventListener("drop", (e) => {
      e.preventDefault();
      promptDropzone.classList.remove("drag-over");
      if (e.dataTransfer?.files?.length) {
        addAttachmentFiles(e.dataTransfer.files);
      }
    });
  }

  // Mode Navigation
  function setMode(mode) {
    currentMode = mode;
    btnModeChat?.classList.toggle("active", mode === "chat");
    btnModeCollaborator?.classList.toggle("active", mode === "collaborator");
    btnModeDiscuss?.classList.toggle("active", mode === "discuss");
    btnModeWrite?.classList.toggle("active", mode === "write");
    btnModeReviewer?.classList.toggle("active", mode === "reviewer");
    if (mode === "chat") {
      promptInput.placeholder = "Tanya jawab isi dokumen atau diskusikan argumen (hanya diskusi)...";
      footerStatus.textContent = "Mode Diskusi Murni aktif. mana.ai menjawab pertanyaan sesuai isi dokumen tanpa membuat draf.";
    } else if (mode === "collaborator") {
      promptInput.placeholder = "Ceritakan ide atau topik kamu - kita bahas kerangka & logikanya dulu...";
      footerStatus.textContent = "Mode Penulis Pro aktif: bedah ide, koreksi logika & klarifikasi sebelum mengetik.";
    } else if (mode === "reviewer") {
      promptInput.placeholder = "Minta audit kritis logika, konsistensi antar-bab, atau PUEBI...";
      footerStatus.textContent = "Mode Reviewer aktif: audit tajam & saran perbaikan tanpa menimpa dokumen.";
    } else if (mode === "discuss") {
      promptInput.placeholder = "Ajak diskusi, minta saran penulisan, atau buat draf...";
      footerStatus.textContent = "Mode Tulis & Format aktif. mana.ai mengingat riwayat percakapan.";
    } else {
      promptInput.placeholder = "Instruksikan draf yang ingin diketik ke dokumen...";
      footerStatus.textContent = "Mode Tulis Langsung aktif. Fokus pada pembuatan draf dokumen.";
    }
  }

  if (btnModeChat) btnModeChat.onclick = () => setMode("chat");
  if (btnModeCollaborator) btnModeCollaborator.onclick = () => setMode("collaborator");
  btnModeDiscuss.onclick = () => setMode("discuss");
  btnModeWrite.onclick = () => setMode("write");
  if (btnModeReviewer) btnModeReviewer.onclick = () => setMode("reviewer");

  globalThis.ManaTemplatePickerUI?.attachTemplatePicker?.({
    buttonEl: templateBtn,
    menuEl: templateMenu,
    textareaEl: promptInput,
    onStatus: (msg) => { footerStatus.textContent = msg; }
  });

  // Load Settings (Multi-Provider + Per-Provider API Keys)
  const settings = await StorageService.getSettings();
  const providerSelect = document.getElementById("setting-provider");
  const providerLabelEl = document.getElementById("setting-provider-label");
  const apiKeyInput = document.getElementById("setting-apikey");
  const toggleKeyBtn = document.getElementById("btn-toggle-apikey");
  const testKeyBtn = document.getElementById("btn-test-apikey");
  const keyStatusEl = document.getElementById("setting-key-status");
  const opencodeWrap = document.getElementById("setting-opencode-wrap");
  const opencodeUrlInput = document.getElementById("setting-opencode-url");
  const customWrap = document.getElementById("setting-custom-wrap");
  const customUrlInput = document.getElementById("setting-custom-url");
  const customModelInput = document.getElementById("setting-custom-model");
  const sidepanelModelSelect = document.getElementById("setting-model");

  const cachedApiKeys = { ...(settings.apiKeys || {}) };
  if (settings.apiKey && settings.provider && !cachedApiKeys[settings.provider]) {
    cachedApiKeys[settings.provider] = settings.apiKey;
  }

  function populateSidepanelModels(pid, selectedModel, liveModels = null) {
    if (!sidepanelModelSelect) return;
    const meta = getProviderMeta(pid);
    const list = Array.isArray(liveModels) && liveModels.length > 0 ? liveModels : (meta.models || []);
    sidepanelModelSelect.innerHTML = "";
    const seen = new Set();
    for (const m of list) {
      if (!m?.id || seen.has(m.id)) continue;
      if (pid === "gemini" && /(?:gemini-1\.|gemini-2\.|gemini-3\.0|gemini-3\.5-flash$)/i.test(m.id)) continue;
      const opt = document.createElement("option");
      opt.value = m.id;
      opt.textContent = m.label || m.id;
      sidepanelModelSelect.appendChild(opt);
      seen.add(m.id);
    }
    const fallbackId = selectedModel || getDefaultModelForProvider(pid, customModelInput?.value);
    if (fallbackId && !seen.has(fallbackId)) {
      const opt = document.createElement("option");
      opt.value = fallbackId;
      opt.textContent = fallbackId;
      sidepanelModelSelect.appendChild(opt);
    }
    if (fallbackId) sidepanelModelSelect.value = fallbackId;
  }

  let cachedOpencodeGoUrl = settings.opencodeGoBaseUrl || "https://opencode.ai/zen/go/v1";
  let cachedOpencodeZenUrl = settings.opencodeBaseUrl || "https://opencode.ai/zen/v1";

  function resolveSidepanelKey(pid) {
    if (cachedApiKeys[pid]) return cachedApiKeys[pid];
    if (pid === "opencode-go") return cachedApiKeys.opencode || "";
    if (pid === "opencode") return cachedApiKeys["opencode-go"] || "";
    return "";
  }

  function refreshProviderSettingsUI(pid, selectedModel) {
    const meta = getProviderMeta(pid);
    if (providerLabelEl) providerLabelEl.textContent = meta.label;
    if (apiKeyInput) {
      apiKeyInput.placeholder = meta.keyPlaceholder || "Masukkan API Key...";
      apiKeyInput.value = resolveSidepanelKey(pid);
    }
    const isOpencode = pid === "opencode-go" || pid === "opencode";
    if (opencodeWrap) opencodeWrap.style.display = isOpencode ? "flex" : "none";
    if (opencodeUrlInput) {
      opencodeUrlInput.value = pid === "opencode-go" ? cachedOpencodeGoUrl : cachedOpencodeZenUrl;
      opencodeUrlInput.placeholder = pid === "opencode-go" ? "https://opencode.ai/zen/go/v1" : "https://opencode.ai/zen/v1";
    }
    if (customWrap) customWrap.style.display = pid === "custom" ? "flex" : "none";
    if (keyStatusEl) keyStatusEl.textContent = "";
    populateSidepanelModels(pid, selectedModel);

    if (typeof chrome !== "undefined" && chrome.runtime?.sendMessage) {
      const baseUrl = pid === "custom"
        ? customUrlInput?.value.trim()
        : (isOpencode ? opencodeUrlInput?.value.trim() : "");
      chrome.runtime.sendMessage({
        type: "LIST_PROVIDER_MODELS",
        provider: pid,
        apiKey: resolveSidepanelKey(pid),
        baseUrl
      }, (listRes) => {
        if (chrome.runtime.lastError || !listRes?.success) return;
        if (providerSelect?.value === pid) {
          populateSidepanelModels(pid, sidepanelModelSelect?.value || selectedModel, listRes.models);
        }
      });
    }
  }

  if (providerSelect) providerSelect.value = settings.provider || "gemini";
  if (customUrlInput) customUrlInput.value = settings.customBaseUrl || "";
  if (customModelInput) customModelInput.value = settings.customModel || "";
  refreshProviderSettingsUI(settings.provider || "gemini", settings.model);

  if (opencodeUrlInput) {
    opencodeUrlInput.oninput = () => {
      if (providerSelect?.value === "opencode-go") cachedOpencodeGoUrl = opencodeUrlInput.value;
      else if (providerSelect?.value === "opencode") cachedOpencodeZenUrl = opencodeUrlInput.value;
    };
  }

  if (providerSelect) {
    providerSelect.onchange = () => {
      const pid = providerSelect.value;
      refreshProviderSettingsUI(pid, getDefaultModelForProvider(pid, customModelInput?.value));
    };
  }
  if (apiKeyInput) {
    apiKeyInput.oninput = () => {
      const pid = providerSelect?.value || "gemini";
      cachedApiKeys[pid] = apiKeyInput.value;
    };
  }
  if (toggleKeyBtn && apiKeyInput) {
    toggleKeyBtn.onclick = () => {
      const isHidden = apiKeyInput.type === "password";
      apiKeyInput.type = isHidden ? "text" : "password";
      toggleKeyBtn.textContent = isHidden ? "Sembunyi" : "Lihat";
    };
  }
  if (testKeyBtn) {
    testKeyBtn.onclick = () => {
      const pid = providerSelect?.value || "gemini";
      const baseUrl = pid === "custom"
        ? customUrlInput?.value.trim()
        : (pid === "opencode-go" || pid === "opencode" ? opencodeUrlInput?.value.trim() : "");
      if (keyStatusEl) keyStatusEl.textContent = "Menguji API Key...";
      chrome.runtime.sendMessage({
        type: "TEST_PROVIDER_KEY",
        provider: pid,
        apiKey: apiKeyInput?.value || "",
        baseUrl
      }, (res) => {
        if (chrome.runtime.lastError) {
          if (keyStatusEl) keyStatusEl.textContent = `Gagal: ${chrome.runtime.lastError.message}`;
          return;
        }
        if (keyStatusEl) {
          keyStatusEl.textContent = res?.ok
            ? "Terhubung! API Key valid."
            : `Ditolak: ${res?.error || "API Key tidak valid."}`;
        }
      });
    };
  }
  document.getElementById("setting-speed").value = settings.speed !== undefined ? String(settings.speed) : "0";

  if (typeof chrome !== "undefined" && chrome.storage?.onChanged) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === "local" && (changes.model?.newValue || changes.provider?.newValue)) {
        const nextPid = changes.provider?.newValue || providerSelect?.value || "gemini";
        const nextModel = changes.model?.newValue || sidepanelModelSelect?.value;
        if (providerSelect) providerSelect.value = nextPid;
        populateSidepanelModels(nextPid, nextModel);
      }
    });
  }

  openSettingsBtn.onclick = () => settingsDrawer.style.display = "flex";
  closeSettingsBtn.onclick = () => settingsDrawer.style.display = "none";
  saveSettingsBtn.onclick = async () => {
    const pid = providerSelect?.value || "gemini";
    if (apiKeyInput) cachedApiKeys[pid] = apiKeyInput.value;
    if (pid === "opencode-go") cachedOpencodeGoUrl = opencodeUrlInput?.value.trim() || "https://opencode.ai/zen/go/v1";
    else if (pid === "opencode") cachedOpencodeZenUrl = opencodeUrlInput?.value.trim() || "https://opencode.ai/zen/v1";
    const customModelVal = customModelInput?.value.trim() || "";
    const chosenModel = pid === "custom" && customModelVal
      ? customModelVal
      : (sidepanelModelSelect?.value || getDefaultModelForProvider(pid, customModelVal));
    await StorageService.saveSettings({
      provider: pid,
      apiKeys: { ...cachedApiKeys },
      apiKey: apiKeyInput?.value || "",
      opencodeGoBaseUrl: cachedOpencodeGoUrl,
      opencodeBaseUrl: cachedOpencodeZenUrl,
      customBaseUrl: customUrlInput?.value.trim() || "",
      customModel: customModelVal,
      model: chosenModel,
      speed: document.getElementById("setting-speed").value
    });
    settingsDrawer.style.display = "none";
    footerStatus.textContent = "Pengaturan provider & API Key mana.ai tersimpan.";
  };

  // Dokter Dokumen: Health UI Controller
  function updateHealthUI(health) {
    if (!health) return;
    if (docHealthScore) {
      docHealthScore.textContent = `${health.score}/100 • ${health.scoreCategory.split(" ")[0]}`;
      if (health.score >= 90) {
        docHealthScore.style.color = "#34a853";
      } else if (health.score >= 70) {
        docHealthScore.style.color = "#fbbc04";
      } else {
        docHealthScore.style.color = "#ea4335";
      }
    }

    if (healthDrawerBody) {
      let html = "";
      if (health.typographyIssues && health.typographyIssues.length > 0) {
        for (const iss of health.typographyIssues) {
          html += `<div class="health-audit-item warning"><span class="health-tag format">Format</span> <strong>${iss.title}:</strong> ${iss.desc}</div>`;
        }
      }
      if (health.puebiIssues && health.puebiIssues.length > 0) {
        const words = health.puebiIssues.map(p => `<code>${p.wrong}</code> &rarr; <code>${p.fix}</code>`).join(", ");
        html += `<div class="health-audit-item warning"><span class="health-tag puebi">PUEBI</span> Kata tidak baku: ${words}</div>`;
      }
      if (health.slopIssues && health.slopIssues.length > 0) {
        const phrases = health.slopIssues.map(s => `<code>${s.phrase}</code>`).join(", ");
        html += `<div class="health-audit-item warning"><span class="health-tag format">Anti-Slop</span> Frasa klise AI terdeteksi: ${phrases}</div>`;
      }
      if (health.structureIssues && health.structureIssues.length > 0) {
        for (const iss of health.structureIssues) {
          html += `<div class="health-audit-item danger"><span class="health-tag structure">Struktur</span> <strong>${iss.component}:</strong> ${iss.desc}</div>`;
        }
      }
      if (health.healthyHighlights && health.healthyHighlights.length > 0) {
        for (const h of health.healthyHighlights) {
          html += `<div class="health-audit-item ok"><span class="health-tag ok">Prima</span> ${h}</div>`;
        }
      }
      if (!html) {
        html = '<div class="health-audit-item ok"><span class="health-tag ok">Prima</span> Dokumen terpantau sangat sehat dan sesuai kaidah akademik.</div>';
      }
      healthDrawerBody.innerHTML = html;
    }
  }

  if (btnToggleHealth && docHealthDrawer) {
    btnToggleHealth.onclick = () => {
      docHealthDrawer.style.display = docHealthDrawer.style.display === "none" ? "flex" : "none";
    };
  }
  if (btnCloseHealth && docHealthDrawer) {
    btnCloseHealth.onclick = () => {
      docHealthDrawer.style.display = "none";
    };
  }

  if (btnHealthCalibrate) {
    btnHealthCalibrate.onclick = async () => {
      footerStatus.textContent = "Mengalibrasi tipografi ke 12pt Justify...";
      const ok = await ActionHandlers.calibrateTypography();
      footerStatus.textContent = ok ? "Tipografi berhasil diseragamkan ke 12pt Justify." : "Gagal kalibrasi tipografi.";
      refreshPageProfile(true);
    };
  }

  if (btnHealthFormatSkripsi) {
    btnHealthFormatSkripsi.onclick = async () => {
      footerStatus.textContent = "Menerapkan preset Skripsi (TNR 12pt, 4-4-3-3 cm, 1.5, Justify)...";
      try {
        const res = await ActionHandlers.applyFormatActions([{ type: "applyPreset", preset: "skripsi" }]);
        footerStatus.textContent = res?.success
          ? `Format Skripsi diterapkan (${res.appliedCount} aksi).`
          : (res?.error || "Gagal menerapkan Format Skripsi.");
      } catch (err) {
        footerStatus.textContent = `Error: ${err.message}`;
      }
      refreshPageProfile(true);
    };
  }

  if (btnHealthFixPuebi) {
    btnHealthFixPuebi.onclick = async () => {
      footerStatus.textContent = "Memperbaiki kata tidak baku PUEBI via Find & Replace...";
      try {
        const res = await ActionHandlers.autoFixPuebi();
        if (res?.fixedCount > 0) {
          footerStatus.textContent = `${res.fixedCount} istilah PUEBI diperbaiki otomatis.`;
          refreshPageProfile(true);
          return;
        }
      } catch {}
      if (docHealthDrawer) docHealthDrawer.style.display = "none";
      submitPrompt("Koreksi seluruh salah ketik, tanda baca, dan kata tidak baku sesuai kaidah baku PUEBI/KBBI pada naskah ini menggunakan findAndReplace.");
    };
  }

  // Sync Doc Info, Page Profile & Selection
  async function refreshPageProfile(forceRefresh = false) {
    if (pageProfileSummary) pageProfileSummary.textContent = "Mempelajari format halaman...";
    const profile = await ActionHandlers.fetchPageProfile(forceRefresh);
    if (profile) {
      currentPageProfile = profile;
      if (profile.docHealth) {
        updateHealthUI(profile.docHealth);
      }
      if (pageProfileSummary) {
        pageProfileSummary.textContent = profile.badgeText || `${profile.fontFamily} ${profile.fontSize} - ${profile.genreTag}`;
        pageProfileSummary.title = `Font: ${profile.fontFamily} (${profile.fontSize})\nSpasi: ${profile.lineSpacing}\nMargin: ${profile.margins}\nPerataan: ${profile.alignment}\nGaya: ${profile.writingStyle}`;
      }
    } else {
      if (pageProfileSummary) pageProfileSummary.textContent = "Format dokumen standar terhubung.";
    }
  }

  async function refreshDocState() {
    const info = await ActionHandlers.fetchDocInfo();
    if (info?.title) docTitleLabel.textContent = info.title;
    if (info?.pageProfile) {
      currentPageProfile = info.pageProfile;
      if (currentPageProfile.docHealth) {
        updateHealthUI(currentPageProfile.docHealth);
      }
      if (pageProfileSummary) {
        pageProfileSummary.textContent = currentPageProfile.badgeText;
        pageProfileSummary.title = `Font: ${currentPageProfile.fontFamily} (${currentPageProfile.fontSize})\nSpasi: ${currentPageProfile.lineSpacing}\nMargin: ${currentPageProfile.margins}\nPerataan: ${currentPageProfile.alignment}\nGaya: ${currentPageProfile.writingStyle}`;
      }
    } else {
      refreshPageProfile(false);
    }

    const sel = await ActionHandlers.fetchDocsSelection();
    if (sel && sel.trim().length > 0) {
      currentSelectionContext = sel.trim();
      selectionPreview.textContent = `"${currentSelectionContext.slice(0, 35)}..."`;
      selectionBar.style.display = "flex";
    }
  }
  refreshDocState();

  if (relearnSidepanelBtn) {
    relearnSidepanelBtn.onclick = () => {
      refreshPageProfile(true);
      footerStatus.textContent = "Format halaman berhasil dipelajari ulang.";
    };
  }

  clearSelectionBtn.onclick = () => {
    currentSelectionContext = "";
    selectionBar.style.display = "none";
  };

  function sendHistoryMessage(payload) {
    return new Promise((resolve) => {
      if (typeof chrome === "undefined" || !chrome.runtime?.id || !chrome.runtime?.sendMessage) {
        resolve(null);
        return;
      }
      chrome.runtime.sendMessage(payload, (res) => {
        if (chrome.runtime.lastError) {
          resolve(null);
          return;
        }
        resolve(res || null);
      });
    });
  }

  async function resolveActiveDocKey() {
    const tab = await ActionHandlers.getActiveTab();
    const extracted = globalThis.GTyipeChatHistory?.extractDocKey?.(tab?.url);
    activeDocKey = extracted || "doc:global";
    return activeDocKey;
  }

  async function persistSidepanelHistory() {
    const utils = globalThis.GTyipeChatHistory;
    if (!activeSessionId) {
      activeSessionId = utils?.generateSessionId?.() || `sess_${Date.now()}`;
    }
    const res = await sendHistoryMessage({
      type: "UPSERT_CHAT_SESSION",
      session: {
        id: activeSessionId,
        docKey: activeDocKey,
        docTitle: docTitleLabel?.textContent || "Dokumen Google Docs",
        title: utils?.deriveSessionTitle?.(conversationHistory) || "Percakapan Baru",
        mode: currentMode,
        updatedAt: Date.now(),
        messages: conversationHistory
      }
    });
    if (res?.success && res.activeSessionId) activeSessionId = res.activeSessionId;
  }

  function appendUserBubble(cleanPrompt, sentAttachments = []) {
    const userMsg = document.createElement("div");
    userMsg.className = "user-msg";

    const msgTopRow = document.createElement("div");
    msgTopRow.className = "user-msg-top";

    const textNode = document.createElement("div");
    textNode.className = "user-msg-text";
    textNode.textContent = cleanPrompt;

    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.className = "user-msg-edit-btn";
    editBtn.title = "Edit prompt";
    editBtn.setAttribute("aria-label", "Edit prompt");
    editBtn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="13" height="13"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z"/></svg>`;

    msgTopRow.appendChild(textNode);
    msgTopRow.appendChild(editBtn);
    userMsg.appendChild(msgTopRow);

    if (sentAttachments.length > 0) {
      const attWrap = document.createElement("div");
      attWrap.className = "user-msg-attachments";
      for (const att of sentAttachments) {
        if (att.kind === "inline" && att.mimeType?.startsWith("image/") && att.data) {
          const thumb = document.createElement("img");
          thumb.className = "user-msg-img-thumb";
          thumb.src = `data:${att.mimeType};base64,${att.data}`;
          thumb.alt = att.name;
          attWrap.appendChild(thumb);
        } else {
          const tag = document.createElement("span");
          tag.className = "attachment-chip";
          tag.textContent = att.name;
          attWrap.appendChild(tag);
        }
      }
      userMsg.appendChild(attWrap);
    }

    editBtn.onclick = () => {
      const chatEdit = globalThis.GTyipeChatEdit;
      if (sendBtn.disabled || !chatEdit?.mountInlinePromptEditor) return;
      chatEdit.mountInlinePromptEditor({
        bubbleEl: userMsg,
        topRowEl: msgTopRow,
        initialText: cleanPrompt,
        attachments: sentAttachments,
        classes: {
          editing: "editing",
          editor: "user-msg-editor",
          input: "user-msg-edit-input",
          actions: "user-msg-edit-actions",
          cancel: "user-msg-edit-cancel",
          save: "user-msg-edit-save"
        },
        onInvalid: (msg) => {
          footerStatus.textContent = msg;
        },
        onCommit: (nextPrompt) => {
          const userOrdinal = chatEdit.computeUserBubbleIndex(messagesList.querySelectorAll(".user-msg"), userMsg);
          conversationHistory = chatEdit.sliceHistoryForEdit(conversationHistory, userOrdinal).nextHistory;
          chatEdit.removeNodesFrom(userMsg);
          submitPrompt(nextPrompt, { attachments: sentAttachments, fromEdit: true });
        }
      });
    };

    messagesList.appendChild(userMsg);
    return userMsg;
  }

  async function restoreSidepanelHistory() {
    await resolveActiveDocKey();
    const res = await sendHistoryMessage({ type: "GET_CHAT_STATE", docKey: activeDocKey });
    if (!res?.success || !Array.isArray(res.sessions) || !res.activeSessionId) return;
    const session = res.sessions.find((s) => s.id === res.activeSessionId);
    if (!session || !Array.isArray(session.messages) || session.messages.length === 0) return;

    activeSessionId = session.id;
    conversationHistory = session.messages.map((m) => ({ ...m }));
    welcomeCard.style.display = "none";
    messagesList.innerHTML = "";
    if (session.mode && (session.mode === "chat" || session.mode === "discuss" || session.mode === "write")) {
      setMode(session.mode);
    }

    for (const msg of conversationHistory) {
      if (msg.role === "user") {
        appendUserBubble(msg.text, msg.attachments || []);
      } else {
        const card = renderGeminiCard(msg.text, 0, (status) => {
          footerStatus.textContent = status;
        }, msg.mode || currentMode, (optPrompt) => submitPrompt(optPrompt), {
          sourceContext: msg.text,
          writingFingerprint: currentPageProfile?.writingFingerprint || null,
          grounding: msg.grounding || null
        });
        messagesList.appendChild(card);
      }
    }
    messagesList.lastElementChild?.scrollIntoView({ behavior: "auto" });
    footerStatus.textContent = "Riwayat percakapan dipulihkan.";
  }
  restoreSidepanelHistory();

  // Submit Prompt to Gemini (Multi-turn conversational or direct draft)
  async function submitPrompt(promptText, options = {}) {
    const rawText = String(promptText || "").trim();
    const overrideAttachments = Array.isArray(options?.attachments) ? options.attachments : null;
    const sentAttachments = overrideAttachments ? [...overrideAttachments] : [...pendingAttachments];
    const isFromEdit = options?.fromEdit === true;
    if (rawText.length === 0 && sentAttachments.length === 0) return;
    welcomeCard.style.display = "none";

    const cleanPrompt = rawText.length > 0 ? rawText : "Tolong analisis dan jelaskan isi lampiran berikut.";
    const userMsg = appendUserBubble(cleanPrompt, sentAttachments);
    userMsg.scrollIntoView({ behavior: "smooth" });

    conversationHistory.push({ role: "user", text: cleanPrompt, attachments: sentAttachments, mode: currentMode, createdAt: Date.now() });
    persistSidepanelHistory();

    if (!isFromEdit) {
      promptInput.value = "";
      pendingAttachments = [];
      renderPendingAttachments();
    }
    const activeModeLabel = currentMode === "chat"
      ? "Berdiskusi"
      : (currentMode === "collaborator"
        ? "Penulis Pro"
        : (currentMode === "reviewer"
          ? "Reviewer"
          : (currentMode === "discuss" ? "Mendiskusikan" : "Menulis draf")));
    footerStatus.textContent = `mana.ai sedang memproses (${activeModeLabel})...`;
    sendBtn.disabled = true;

    try {
      if (!currentSelectionContext && /\b(seluruh|keseluruhan|semua\s+bab|humanize|anti-slop|tulis\s+ulang|parafrase|puebi|dokter\s+dokumen|analis\w*|audit|outline|daftar\s+pustaka|referensi|isi(?:nya)?|kenapa|berapa|bagaimana|sesuai)\b/i.test(cleanPrompt)) {
        footerStatus.textContent = "Memindai seluruh halaman dokumen...";
        const fullProfile = await ActionHandlers.fetchPageProfile(true, true);
        if (fullProfile) currentPageProfile = fullProfile;
        footerStatus.textContent = `mana.ai sedang memproses (${activeModeLabel})...`;
      }

      const apiHistory = globalThis.GTyipeChatHistory?.buildApiHistory
        ? globalThis.GTyipeChatHistory.buildApiHistory(conversationHistory.slice(0, -1))
        : conversationHistory.slice(0, -1);

      const responseText = await ActionHandlers.askGemini({
        prompt: cleanPrompt,
        history: apiHistory,
        mode: currentMode,
        selectedContext: currentSelectionContext,
        pageProfile: currentPageProfile,
        attachments: sentAttachments
      });
      const grounding = ActionHandlers._lastGrounding || null;

      conversationHistory.push({ role: "model", text: responseText, mode: currentMode, grounding, createdAt: Date.now() });
      persistSidepanelHistory();

      const rawSpeed = parseInt(document.getElementById("setting-speed").value, 10);
      const speed = isNaN(rawSpeed) ? 0 : rawSpeed;
      const attTextContext = globalThis.GTyipeAttachments?.extractAttachmentSourceContext?.(sentAttachments) || "";
      const sourceContext = [cleanPrompt, currentSelectionContext, currentPageProfile?.fullText, attTextContext]
        .filter(Boolean)
        .join("\n");
      const card = renderGeminiCard(responseText, speed, (status) => {
        footerStatus.textContent = status;
      }, currentMode, (optPrompt) => submitPrompt(optPrompt), {
        sourceContext,
        writingFingerprint: currentPageProfile?.writingFingerprint || null,
        grounding
      });

      messagesList.appendChild(card);
      card.scrollIntoView({ behavior: "smooth" });

      const parsed = parseResponseDraft(responseText);
      const hasImperativeUiIntent = /\b(ubah|ganti|atur|set|terapkan|jadikan|rapikan|format|gasken|kalibrasi|perbaiki|bikin\w*|buat\w*|tambah\w*|sisipkan|pasang|hapus|hilangkan|klik|buka|pindah|next\s*page|nomor\s*halaman|halaman|font|times\s*new\s*roman|arial|margin|spasi|tabel)\b/i.test(cleanPrompt);
      if (parsed.hasFormatActions && parsed.formatPlan && !parsed.hasDraft && hasImperativeUiIntent) {
        footerStatus.textContent = "Menjalankan aksi UI Google Docs otomatis...";
        const res = await ActionHandlers.applyFormatActions(parsed.formatPlan.actions);
        footerStatus.textContent = res?.success
          ? `Aksi Docs selesai (${res.appliedCount} berhasil).`
          : (res?.error || "Sebagian aksi UI Docs gagal diterapkan.");
      } else {
        footerStatus.textContent = currentMode === "discuss"
          ? "Siap melanjutkan diskusi atau pilih 'Ketik Otomatis ke Docs'."
          : "Draf siap. Klik 'Ketik Otomatis ke Docs' untuk mengetik ke halaman.";
      }
    } catch (err) {
      const lastIdx = conversationHistory.length - 1;
      if (lastIdx >= 0 && conversationHistory[lastIdx].role === "user") {
        conversationHistory[lastIdx] = { ...conversationHistory[lastIdx], failed: true, error: err.message };
        persistSidepanelHistory();
      }
      footerStatus.textContent = `Error: ${err.message}`;
    } finally {
      sendBtn.disabled = false;
    }
  }

  // Events
  sendBtn.onclick = () => submitPrompt(promptInput.value);
  promptInput.onkeydown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      submitPrompt(promptInput.value);
    }
  };

  document.querySelectorAll(".suggestion-chip").forEach((chip) => {
    chip.onclick = () => submitPrompt(chip.dataset.prompt);
  });

  clearChatBtn.onclick = () => {
    conversationHistory = [];
    activeSessionId = null;
    pendingAttachments = [];
    renderPendingAttachments();
    messagesList.innerHTML = "";
    sendHistoryMessage({ type: "CLEAR_CHAT_SESSIONS" });
    welcomeCard.style.display = "flex";
    footerStatus.textContent = "Riwayat percakapan dibersihkan.";
  };
});
