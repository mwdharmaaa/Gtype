/**
 * Docs Paper Copilot - Action Handlers
 * Bridges Side Panel UI with Chrome background worker and active Docs tab.
 */

export const ActionHandlers = {
  async getActiveTab() {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    return tab || null;
  },

  async fetchDocInfo() {
    const tab = await this.getActiveTab();
    if (!tab?.id) return { title: "Google Docs", hasSelection: false };
    try {
      return await chrome.tabs.sendMessage(tab.id, { action: "GET_DOC_INFO" });
    } catch {
      return { title: tab.title?.replace(" - Google Docs", "") || "Google Docs", hasSelection: false };
    }
  },

  async fetchDocsSelection() {
    const tab = await this.getActiveTab();
    if (!tab?.id) return "";
    try {
      const res = await chrome.tabs.sendMessage(tab.id, { action: "GET_SELECTED_TEXT" });
      return res?.text || "";
    } catch {
      return "";
    }
  },

  async fetchPageProfile(forceRefresh = false, collectFull = false) {
    const tab = await this.getActiveTab();
    if (!tab?.id) return null;
    try {
      const res = await chrome.tabs.sendMessage(tab.id, {
        action: "GET_PAGE_PROFILE",
        forceRefresh,
        collectFull
      });
      return res?.pageProfile || null;
    } catch {
      return null;
    }
  },

  async fetchDocHealth() {
    const tab = await this.getActiveTab();
    if (!tab?.id) return null;
    try {
      const res = await chrome.tabs.sendMessage(tab.id, {
        action: "GET_DOC_HEALTH"
      });
      return res?.health || null;
    } catch {
      return null;
    }
  },

  async calibrateTypography() {
    const tab = await this.getActiveTab();
    if (!tab?.id) return false;
    try {
      const res = await chrome.tabs.sendMessage(tab.id, {
        action: "CALIBRATE_TYPOGRAPHY"
      });
      return res?.success || false;
    } catch {
      return false;
    }
  },

  async applyFormatActions(actions, options = {}) {
    if (!Array.isArray(actions) || actions.length === 0) {
      throw new Error("Tidak ada aksi format yang dapat diterapkan.");
    }
    const tab = await this.getActiveTab();
    if (!tab?.id) throw new Error("Tab Google Docs tidak ditemukan.");

    try {
      return await chrome.tabs.sendMessage(tab.id, {
        action: "APPLY_FORMAT_ACTIONS",
        actions,
        targetSection: options.targetSection || null,
        keepSelection: Boolean(options.keepSelection)
      });
    } catch (err) {
      return { success: false, error: err?.message || "Tab Google Docs perlu di-refresh." };
    }
  },

  async autoFixPuebi() {
    const tab = await this.getActiveTab();
    if (!tab?.id) throw new Error("Tab Google Docs tidak ditemukan.");
    try {
      return await chrome.tabs.sendMessage(tab.id, { action: "AUTO_FIX_PUEBI" });
    } catch (err) {
      return { success: false, error: err?.message || "Tab Google Docs perlu di-refresh." };
    }
  },

  async runAutonomousUiGoal(goal, maxSteps = 8) {
    if (!goal) throw new Error("Tujuan autopilot UI tidak boleh kosong.");
    const tab = await this.getActiveTab();
    if (!tab?.id) throw new Error("Tab Google Docs tidak ditemukan.");
    try {
      return await chrome.tabs.sendMessage(tab.id, { action: "RUN_AUTONOMOUS_UI_GOAL", goal, maxSteps });
    } catch (err) {
      return { success: false, error: err?.message || "Tab Google Docs perlu di-refresh." };
    }
  },

  async autoTypeToDocs(text, speedMs = 0, targetSection = null, targetPosition = "end", formatActions = []) {
    if (!text) throw new Error("Tidak ada konten untuk diketik.");
    const tab = await this.getActiveTab();
    if (!tab?.id) throw new Error("Tab Google Docs tidak ditemukan.");

    try {
      return await chrome.tabs.sendMessage(tab.id, {
        action: "AUTO_TYPE_REVISION",
        text,
        speedMs: 0,
        targetSection,
        targetPosition,
        formatActions
      });
    } catch (err) {
      return { success: false, error: err?.message || "Tab Google Docs perlu di-refresh." };
    }
  },

  async moveCursor(query) {
    if (!query) return false;
    const tab = await this.getActiveTab();
    if (!tab?.id) return false;
    try {
      const res = await chrome.tabs.sendMessage(tab.id, {
        action: "MOVE_CURSOR_TO",
        query
      });
      return res?.success || false;
    } catch {
      return false;
    }
  },

  async insertToDocs(text) {
    if (!text) throw new Error("Tidak ada konten untuk dimasukkan.");
    const tab = await this.getActiveTab();
    if (!tab?.id) throw new Error("Tab Google Docs tidak ditemukan.");

    try {
      return await chrome.tabs.sendMessage(tab.id, {
        action: "APPLY_REVISION",
        text
      });
    } catch {
      await navigator.clipboard.writeText(text);
      return { success: true, pasted: false, fallbackCopied: true };
    }
  },

  async askGemini(promptOrOpts, selectedContext = "", pageProfile = null) {
    let payload = {};
    if (typeof promptOrOpts === "object" && promptOrOpts !== null && (promptOrOpts.prompt !== undefined || (promptOrOpts.attachments && promptOrOpts.attachments.length > 0))) {
      payload = {
        prompt: promptOrOpts.prompt || "",
        history: promptOrOpts.history || [],
        mode: promptOrOpts.mode || "discuss",
        selectedContext: promptOrOpts.selectedContext || "",
        pageProfile: promptOrOpts.pageProfile || null,
        attachments: promptOrOpts.attachments || []
      };
    } else {
      payload = {
        prompt: String(promptOrOpts || ""),
        history: [],
        mode: "discuss",
        selectedContext: selectedContext || "",
        pageProfile: pageProfile || null
      };
    }

    this._lastGrounding = null;
    return new Promise((resolve, reject) => {
      chrome.runtime.sendMessage({
        type: "ASK_GEMINI",
        ...payload
      }, (res) => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
        } else if (!res?.success) {
          reject(new Error(res?.error || "Gagal memproses permintaan GTyipe."));
        } else {
          this._lastGrounding = res.grounding || null;
          resolve(res.text);
        }
      });
    });
  },

  async refineText(text, refineType) {
    return new Promise((resolve, reject) => {
      chrome.runtime.sendMessage({
        type: "REFINE_TEXT",
        text,
        refineType
      }, (res) => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
        } else if (!res?.success) {
          reject(new Error(res?.error || "Gagal memproses penyempurnaan teks."));
        } else {
          resolve(res.text);
        }
      });
    });
  }
};
