/**
 * GTyipe - Shared Chat History Utilities
 * Pure helpers for session keys, titles, storage normalization, and quota-safe pruning.
 */
(function initChatHistoryUtils(root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  root.GTyipeChatHistory = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function createChatHistoryUtils() {
  const DEFAULT_MAX_SESSIONS = 50;
  const DEFAULT_MAX_TITLE_LEN = 44;
  const DEFAULT_MAX_INLINE_CHARS = 512 * 1024;

  function extractDocKey(url) {
    const raw = String(url || "");
    const match = raw.match(/\/document\/(?:u\/\d+\/)?d\/([a-zA-Z0-9_-]+)/);
    return match?.[1] ? `doc:${match[1]}` : "doc:global";
  }

  function deriveSessionTitle(messages, fallback = "Percakapan Baru") {
    const list = Array.isArray(messages) ? messages : [];
    const firstUser = list.find((m) => m && m.role === "user" && String(m.text || "").trim().length > 0);
    if (!firstUser) return fallback;
    const normalized = String(firstUser.text).replace(/\s+/g, " ").trim();
    if (!normalized) return fallback;
    return normalized.length > DEFAULT_MAX_TITLE_LEN
      ? `${normalized.slice(0, DEFAULT_MAX_TITLE_LEN)}...`
      : normalized;
  }

  function sanitizeAttachmentForStorage(att, maxInlineChars = DEFAULT_MAX_INLINE_CHARS) {
    if (!att || typeof att !== "object") return null;
    const clean = {
      kind: att.kind || "text",
      name: String(att.name || "lampiran"),
      mimeType: att.mimeType ? String(att.mimeType) : "application/octet-stream",
      sizeBytes: Number(att.sizeBytes) || 0
    };
    if (typeof att.textContent === "string" && att.textContent.length > 0) {
      clean.textContent = att.textContent;
    }
    if (att.kind === "inline" && typeof att.data === "string" && att.data.length > 0) {
      if (att.data.length <= maxInlineChars) {
        clean.data = att.data;
      } else {
        clean.kind = "metadata-only";
      }
    }
    return clean;
  }

  function normalizeMessageForStorage(msg, maxInlineChars = DEFAULT_MAX_INLINE_CHARS) {
    if (!msg || typeof msg !== "object") return null;
    const role = (msg.role === "model" || msg.role === "assistant") ? "model" : "user";
    const attachments = Array.isArray(msg.attachments)
      ? msg.attachments.map((a) => sanitizeAttachmentForStorage(a, maxInlineChars)).filter(Boolean)
      : [];
    const out = {
      role,
      text: String(msg.text ?? ""),
      mode: msg.mode === "chat" || msg.mode === "write" ? msg.mode : "discuss",
      createdAt: Number(msg.createdAt) || Date.now()
    };
    if (attachments.length > 0) out.attachments = attachments;
    if (msg.grounding && typeof msg.grounding === "object") {
      const sources = Array.isArray(msg.grounding.sources)
        ? msg.grounding.sources.filter((s) => s?.uri).map((s) => ({ title: String(s.title || s.uri), uri: String(s.uri) }))
        : [];
      const queries = Array.isArray(msg.grounding.queries) ? msg.grounding.queries.map(String).filter(Boolean) : [];
      if (sources.length > 0 || queries.length > 0) {
        out.grounding = { queries, sources };
      }
    }
    if (msg.failed) out.failed = true;
    if (msg.error) out.error = String(msg.error);
    return out;
  }

  function buildApiHistory(messages) {
    if (!Array.isArray(messages)) return [];
    const out = [];
    for (const msg of messages) {
      if (!msg || msg.failed) continue;
      const role = (msg.role === "model" || msg.role === "assistant") ? "model" : (msg.role === "user" ? "user" : null);
      if (!role) continue;
      const entry = { role, text: String(msg.text ?? "") };
      if (Array.isArray(msg.attachments) && msg.attachments.length > 0) {
        const usable = msg.attachments.filter((a) => a && a.kind !== "metadata-only");
        if (usable.length > 0) entry.attachments = usable;
      }
      out.push(entry);
    }
    return out;
  }

  function stripHeavyAttachmentsFromSessions(sessions, maxInlineChars = 0) {
    if (!Array.isArray(sessions)) return [];
    return sessions.map((session) => ({
      ...session,
      messages: Array.isArray(session.messages)
        ? session.messages.map((m) => normalizeMessageForStorage(m, maxInlineChars)).filter(Boolean)
        : []
    }));
  }

  function normalizeSession(session) {
    const messages = Array.isArray(session?.messages)
      ? session.messages.map((m) => normalizeMessageForStorage(m)).filter(Boolean)
      : [];
    const now = Date.now();
    return {
      id: String(session?.id || generateSessionId()),
      docKey: String(session?.docKey || "doc:global"),
      docTitle: String(session?.docTitle || "Dokumen Google Docs"),
      title: String(session?.title || deriveSessionTitle(messages)),
      mode: session?.mode === "chat" || session?.mode === "write" ? session.mode : "discuss",
      createdAt: Number(session?.createdAt) || now,
      updatedAt: Number(session?.updatedAt) || now,
      messages
    };
  }

  function upsertSessionInList(sessions, session, maxSessions = DEFAULT_MAX_SESSIONS) {
    const list = Array.isArray(sessions) ? sessions.map(normalizeSession) : [];
    const normalized = normalizeSession(session);
    const idx = list.findIndex((s) => s.id === normalized.id);
    if (idx >= 0) {
      normalized.createdAt = list[idx].createdAt || normalized.createdAt;
      list[idx] = normalized;
    } else {
      list.unshift(normalized);
    }
    list.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    return list.slice(0, maxSessions);
  }

  function generateSessionId() {
    return `sess_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  }

  return {
    extractDocKey,
    deriveSessionTitle,
    sanitizeAttachmentForStorage,
    normalizeMessageForStorage,
    buildApiHistory,
    stripHeavyAttachmentsFromSessions,
    normalizeSession,
    upsertSessionInList,
    generateSessionId
  };
});
