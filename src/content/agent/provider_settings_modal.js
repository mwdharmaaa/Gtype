/**
 * mana.ai - Inline Multi-Provider Settings Modal
 * Allows managing per-provider API keys (Gemini, OpenAI, Claude, OpenRouter, OpenCode Zen, Custom) directly inside the wide overlay.
 */
(function initManaProviderSettingsModal(root) {
  "use strict";

  const PROVIDER_OPTIONS = [
    { id: "gemini", label: "Google Gemini", placeholder: "AIza...", hint: "API Key dari Google AI Studio (aistudio.google.com)" },
    { id: "openai", label: "OpenAI", placeholder: "sk-...", hint: "API Key dari platform.openai.com" },
    { id: "anthropic", label: "Anthropic Claude", placeholder: "sk-ant-...", hint: "API Key dari console.anthropic.com" },
    { id: "openrouter", label: "OpenRouter", placeholder: "sk-or-...", hint: "Satu API Key untuk akses multi-model di openrouter.ai" },
    { id: "opencode", label: "OpenCode Zen", placeholder: "OpenCode API Key...", hint: "Default: https://opencode.ai/zen/v1 (atau https://opencode.ai/zen/go/v1)" },
    { id: "custom", label: "Custom OpenAI-Compatible", placeholder: "API Key endpoint kustom...", hint: "Groq, DeepSeek, Mistral, LM Studio, atau proxy OpenAI-compatible lain" }
  ];

  function createSettingsModal({ hostEl, onSaved }) {
    if (!hostEl) return null;

    const modal = document.createElement("div");
    modal.id = "mana-settings-modal";
    modal.className = "mana-settings-modal";
    modal.style.display = "none";
    modal.innerHTML = `
      <div class="mana-settings-backdrop"></div>
      <div class="mana-settings-dialog" role="dialog" aria-modal="true" aria-label="Pengaturan Provider & API Key mana.ai">
        <div class="mana-settings-head">
          <span>Pengaturan Provider & API Key (mana.ai)</span>
          <button type="button" id="mana-modal-close" class="gemini-icon-btn" title="Tutup">&times;</button>
        </div>
        <div class="mana-settings-body">
          <div class="mana-field">
            <label for="mana-modal-provider">Provider AI Aktif</label>
            <select id="mana-modal-provider" class="mana-select">
              ${PROVIDER_OPTIONS.map((p) => `<option value="${p.id}">${p.label}</option>`).join("")}
            </select>
          </div>
          <div class="mana-field">
            <label for="mana-modal-apikey">API Key (<span id="mana-modal-provider-lbl">Google Gemini</span>)</label>
            <div class="mana-key-row">
              <input type="password" id="mana-modal-apikey" class="mana-input" placeholder="AIza...">
              <button type="button" id="mana-modal-toggle-key" class="mana-sec-btn" title="Tampilkan/Sembunyikan API Key">Lihat</button>
              <button type="button" id="mana-modal-test-key" class="mana-sec-btn" title="Tes koneksi API Key sekarang">Tes</button>
            </div>
            <div id="mana-modal-hint" class="mana-field-hint"></div>
          </div>
          <div id="mana-modal-opencode-wrap" class="mana-field" style="display: none;">
            <label for="mana-modal-opencode-url">OpenCode Base URL</label>
            <input type="text" id="mana-modal-opencode-url" class="mana-input" placeholder="https://opencode.ai/zen/v1">
          </div>
          <div id="mana-modal-custom-wrap" style="display: none;">
            <div class="mana-field">
              <label for="mana-modal-custom-url">Custom Base URL (OpenAI-Compatible)</label>
              <input type="text" id="mana-modal-custom-url" class="mana-input" placeholder="https://api.deepseek.com/v1">
            </div>
            <div class="mana-field">
              <label for="mana-modal-custom-model">Custom Model ID</label>
              <input type="text" id="mana-modal-custom-model" class="mana-input" placeholder="deepseek-chat">
            </div>
          </div>
          <div id="mana-modal-status" class="mana-modal-status"></div>
        </div>
        <div class="mana-settings-foot">
          <button type="button" id="mana-modal-cancel" class="mana-sec-btn">Batal</button>
          <button type="button" id="mana-modal-save" class="mana-primary-btn">Simpan Pengaturan</button>
        </div>
      </div>
    `;
    hostEl.appendChild(modal);

    const providerSel = modal.querySelector("#mana-modal-provider");
    const providerLbl = modal.querySelector("#mana-modal-provider-lbl");
    const keyInput = modal.querySelector("#mana-modal-apikey");
    const toggleBtn = modal.querySelector("#mana-modal-toggle-key");
    const testBtn = modal.querySelector("#mana-modal-test-key");
    const hintEl = modal.querySelector("#mana-modal-hint");
    const opencodeWrap = modal.querySelector("#mana-modal-opencode-wrap");
    const opencodeUrlInput = modal.querySelector("#mana-modal-opencode-url");
    const customWrap = modal.querySelector("#mana-modal-custom-wrap");
    const customUrlInput = modal.querySelector("#mana-modal-custom-url");
    const customModelInput = modal.querySelector("#mana-modal-custom-model");
    const statusEl = modal.querySelector("#mana-modal-status");
    const closeBtn = modal.querySelector("#mana-modal-close");
    const cancelBtn = modal.querySelector("#mana-modal-cancel");
    const saveBtn = modal.querySelector("#mana-modal-save");
    const backdrop = modal.querySelector(".mana-settings-backdrop");

    let cachedApiKeys = {};

    function renderProviderFields() {
      const pid = providerSel.value || "gemini";
      const meta = PROVIDER_OPTIONS.find((p) => p.id === pid) || PROVIDER_OPTIONS[0];
      providerLbl.textContent = meta.label;
      keyInput.placeholder = meta.placeholder;
      keyInput.value = cachedApiKeys[pid] || "";
      hintEl.textContent = meta.hint;
      opencodeWrap.style.display = pid === "opencode" ? "block" : "none";
      customWrap.style.display = pid === "custom" ? "block" : "none";
      statusEl.textContent = "";
    }

    providerSel.onchange = () => {
      renderProviderFields();
    };
    keyInput.oninput = () => {
      cachedApiKeys[providerSel.value] = keyInput.value;
    };

    toggleBtn.onclick = () => {
      const isHidden = keyInput.type === "password";
      keyInput.type = isHidden ? "text" : "password";
      toggleBtn.textContent = isHidden ? "Sembunyi" : "Lihat";
    };

    testBtn.onclick = () => {
      const pid = providerSel.value;
      const baseUrl = pid === "custom"
        ? customUrlInput.value.trim()
        : (pid === "opencode" ? opencodeUrlInput.value.trim() : "");
      statusEl.textContent = "Menguji koneksi API Key...";
      chrome.runtime.sendMessage({
        type: "TEST_PROVIDER_KEY",
        provider: pid,
        apiKey: keyInput.value,
        baseUrl
      }, (res) => {
        if (chrome.runtime.lastError) {
          statusEl.textContent = `Gagal tes: ${chrome.runtime.lastError.message}`;
          return;
        }
        statusEl.textContent = res?.ok
          ? `Terhubung! API Key ${providerLbl.textContent} valid.`
          : `Ditolak: ${res?.error || "API Key tidak valid."}`;
      });
    };

    const close = () => { modal.style.display = "none"; };
    closeBtn.onclick = close;
    cancelBtn.onclick = close;
    backdrop.onclick = close;

    saveBtn.onclick = () => {
      const pid = providerSel.value;
      cachedApiKeys[pid] = keyInput.value;
      const patch = {
        provider: pid,
        apiKeys: { ...cachedApiKeys },
        apiKey: keyInput.value,
        opencodeBaseUrl: opencodeUrlInput.value.trim() || "https://opencode.ai/zen/v1",
        customBaseUrl: customUrlInput.value.trim(),
        customModel: customModelInput.value.trim()
      };
      if (pid === "custom" && patch.customModel) {
        patch.model = patch.customModel;
      }
      chrome.runtime.sendMessage({ type: "SAVE_SETTINGS", settings: patch }, (res) => {
        if (chrome.runtime.lastError || !res?.success) {
          statusEl.textContent = res?.error || "Gagal menyimpan pengaturan.";
          return;
        }
        close();
        if (typeof onSaved === "function") onSaved(res.settings);
      });
    };

    return {
      open: () => {
        modal.style.display = "flex";
        statusEl.textContent = "";
        keyInput.type = "password";
        toggleBtn.textContent = "Lihat";
        chrome.runtime.sendMessage({ type: "GET_SETTINGS" }, (res) => {
          if (chrome.runtime.lastError || !res?.success) return;
          const s = res.settings || {};
          cachedApiKeys = { ...(s.apiKeys || {}) };
          if (s.apiKey && s.provider && !cachedApiKeys[s.provider]) {
            cachedApiKeys[s.provider] = s.apiKey;
          }
          providerSel.value = s.provider || "gemini";
          opencodeUrlInput.value = s.opencodeBaseUrl || "https://opencode.ai/zen/v1";
          customUrlInput.value = s.customBaseUrl || "";
          customModelInput.value = s.customModel || "";
          renderProviderFields();
        });
      },
      close
    };
  }

  root.ManaProviderSettingsModal = { createSettingsModal };
})(typeof globalThis !== "undefined" ? globalThis : this);
