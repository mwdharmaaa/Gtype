/**
 * GTyipe - In-Page Overlay Session History UI Controller
 * Manages sidebar session list rendering, hydration, switching, deletion, and persistence.
 */
(function initSessionHistoryUI(root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  root.GTyipeSessionHistoryUI = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function createSessionHistoryUI() {
  function sendRuntimeMessage(payload) {
    return new Promise((resolve) => {
      if (typeof chrome === "undefined" || !chrome.runtime?.id || !chrome.runtime?.sendMessage) {
        resolve(null);
        return;
      }
      try {
        chrome.runtime.sendMessage(payload, (res) => {
          if (chrome.runtime.lastError) {
            resolve(null);
            return;
          }
          resolve(res || null);
        });
      } catch {
        resolve(null);
      }
    });
  }

  function readDirectStorageState(docKey) {
    return new Promise((resolve) => {
      if (typeof chrome === "undefined" || !chrome.storage?.local?.get) {
        resolve(null);
        return;
      }
      try {
        chrome.storage.local.get(
          { gtype_chat_sessions_v1: [], gtype_active_session_by_doc_v1: {} },
          (items) => {
            if (!items || !Array.isArray(items.gtype_chat_sessions_v1)) {
              resolve(null);
              return;
            }
            const byDoc = items.gtype_active_session_by_doc_v1 || {};
            resolve({
              success: true,
              sessions: items.gtype_chat_sessions_v1,
              activeSessionId: byDoc[docKey] || null
            });
          }
        );
      } catch {
        resolve(null);
      }
    });
  }

  function createController({ historyList, getDocMeta, onHydrate, onSelectSession, onSessionDeleted } = {}) {
    let sessions = [];
    let activeSessionId = null;

    function getMeta() {
      if (typeof getDocMeta === "function") return getDocMeta();
      const docKey = globalThis.GTyipeChatHistory?.extractDocKey?.(globalThis.location?.href) || "doc:global";
      return { docKey, docTitle: "Dokumen Google Docs" };
    }

    function render() {
      if (!historyList) return;
      historyList.innerHTML = "";
      if (sessions.length === 0) {
        const empty = document.createElement("div");
        empty.className = "gemini-history-empty";
        empty.textContent = "Belum ada riwayat sesi";
        historyList.appendChild(empty);
        return;
      }

      for (const session of sessions) {
        const item = document.createElement("div");
        item.className = session.id === activeSessionId ? "gemini-history-item active" : "gemini-history-item";
        item.title = `${session.title || "Percakapan"} (${session.docTitle || "Google Docs"})`;

        const titleSpan = document.createElement("span");
        titleSpan.className = "gemini-history-item-title";
        titleSpan.textContent = session.title || "Percakapan";

        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "gemini-history-delete-btn";
        delBtn.title = "Hapus sesi ini";
        delBtn.setAttribute("aria-label", "Hapus sesi ini");
        delBtn.textContent = "x";
        delBtn.onclick = async (e) => {
          e?.stopPropagation?.();
          e?.preventDefault?.();
          await deleteSession(session.id);
        };

        item.onclick = async () => {
          await selectSession(session.id);
        };

        item.appendChild(titleSpan);
        item.appendChild(delBtn);
        historyList.appendChild(item);
      }
    }

    async function fetchState(docKey) {
      const res = await sendRuntimeMessage({ type: "GET_CHAT_STATE", docKey });
      if (res?.success) return res;
      return readDirectStorageState(docKey);
    }

    async function loadState(options = {}) {
      const autoHydrate = options?.autoHydrate !== false;
      const { docKey } = getMeta();
      const res = await fetchState(docKey);
      if (!res?.success) {
        render();
        return null;
      }
      sessions = Array.isArray(res.sessions) ? res.sessions : [];
      activeSessionId = autoHydrate ? (res.activeSessionId || null) : null;
      render();
      const active = activeSessionId ? (sessions.find((s) => s.id === activeSessionId) || null) : null;
      if (autoHydrate && active && typeof onHydrate === "function") {
        onHydrate(active, sessions);
      }
      return { sessions, activeSessionId, activeSession: active };
    }

    async function refreshSessions() {
      const { docKey } = getMeta();
      const res = await fetchState(docKey);
      if (!res?.success) return sessions;
      sessions = Array.isArray(res.sessions) ? res.sessions : [];
      if (activeSessionId && !sessions.some((s) => s.id === activeSessionId)) {
        activeSessionId = null;
      }
      render();
      return sessions;
    }

    async function selectSession(sessionId) {
      const target = sessions.find((s) => s.id === sessionId);
      if (!target) return null;
      activeSessionId = target.id;
      render();
      const { docKey } = getMeta();
      await sendRuntimeMessage({ type: "SET_ACTIVE_CHAT_SESSION", docKey, sessionId: target.id });
      if (typeof onSelectSession === "function") onSelectSession(target);
      return target;
    }

    async function persistMessages(messages, mode = "discuss") {
      const utils = globalThis.GTyipeChatHistory;
      const { docKey, docTitle } = getMeta();
      if (!activeSessionId) {
        activeSessionId = utils?.generateSessionId?.() || `sess_${Date.now()}`;
      }
      const existing = sessions.find((s) => s.id === activeSessionId);
      const sessionPayload = {
        id: activeSessionId,
        docKey,
        docTitle,
        title: utils?.deriveSessionTitle?.(messages) || "Percakapan Baru",
        mode,
        createdAt: existing?.createdAt || Date.now(),
        updatedAt: Date.now(),
        messages: Array.isArray(messages) ? messages : []
      };
      const res = await sendRuntimeMessage({ type: "UPSERT_CHAT_SESSION", session: sessionPayload });
      if (res?.success) {
        sessions = Array.isArray(res.sessions) ? res.sessions : sessions;
        activeSessionId = res.activeSessionId || activeSessionId;
        render();
      }
      return activeSessionId;
    }

    async function startNewChat() {
      activeSessionId = null;
      render();
      const { docKey } = getMeta();
      await sendRuntimeMessage({ type: "SET_ACTIVE_CHAT_SESSION", docKey, sessionId: null });
    }

    async function deleteSession(sessionId) {
      const { docKey } = getMeta();
      const wasActive = activeSessionId === sessionId;
      const res = await sendRuntimeMessage({ type: "DELETE_CHAT_SESSION", sessionId, docKey });
      if (res?.success) {
        sessions = Array.isArray(res.sessions) ? res.sessions : [];
        activeSessionId = res.activeSessionId || null;
        render();
        if (typeof onSessionDeleted === "function") {
          onSessionDeleted(sessionId, wasActive, sessions.find((s) => s.id === activeSessionId) || null);
        }
      }
    }

    async function clearAllSessions() {
      const res = await sendRuntimeMessage({ type: "CLEAR_CHAT_SESSIONS" });
      if (res?.success) {
        sessions = [];
        activeSessionId = null;
        render();
      }
    }

    function syncFromStorage(nextSessions) {
      if (!Array.isArray(nextSessions)) return;
      sessions = nextSessions;
      if (activeSessionId && !sessions.some((s) => s.id === activeSessionId)) {
        activeSessionId = null;
      }
      render();
    }

    return {
      loadState,
      refreshSessions,
      selectSession,
      persistMessages,
      startNewChat,
      deleteSession,
      clearAllSessions,
      syncFromStorage,
      getActiveSessionId: () => activeSessionId,
      getSessions: () => sessions
    };
  }

  return { createController };
});
