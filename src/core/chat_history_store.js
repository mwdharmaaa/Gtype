/**
 * Docs Paper Copilot - Persistent Chat History Store
 * Stores multi-turn sessions in chrome.storage.local (survives refreshes & extension updates)
 * with serialized writes, schema migration, and quota-safe attachment degradation.
 */

import "../shared/chat_history_utils.js";

export const CHAT_STORAGE_KEYS = {
  SESSIONS: "gtype_chat_sessions_v1",
  ACTIVE_BY_DOC: "gtype_active_session_by_doc_v1",
  SCHEMA_VERSION: "gtype_chat_schema_version_v1"
};

const CURRENT_SCHEMA_VERSION = 1;
const LS_FALLBACK_KEY = "gtype_chat_history_fallback_v1";

let mutationQueue = Promise.resolve();

function enqueueMutation(fn) {
  const next = mutationQueue.then(fn, fn);
  mutationQueue = next.catch(() => {});
  return next;
}

function getUtils() {
  return globalThis.GTyipeChatHistory;
}

function hasChromeStorage() {
  return typeof chrome !== "undefined" && Boolean(chrome.storage?.local);
}

async function readRawState() {
  const defaults = {
    [CHAT_STORAGE_KEYS.SESSIONS]: [],
    [CHAT_STORAGE_KEYS.ACTIVE_BY_DOC]: {},
    [CHAT_STORAGE_KEYS.SCHEMA_VERSION]: 0
  };
  if (hasChromeStorage()) {
    return new Promise((resolve) => {
      chrome.storage.local.get(defaults, (items) => {
        if (chrome.runtime?.lastError || !items) {
          resolve(defaults);
          return;
        }
        resolve({
          [CHAT_STORAGE_KEYS.SESSIONS]: Array.isArray(items[CHAT_STORAGE_KEYS.SESSIONS])
            ? items[CHAT_STORAGE_KEYS.SESSIONS]
            : [],
          [CHAT_STORAGE_KEYS.ACTIVE_BY_DOC]:
            items[CHAT_STORAGE_KEYS.ACTIVE_BY_DOC] && typeof items[CHAT_STORAGE_KEYS.ACTIVE_BY_DOC] === "object"
              ? items[CHAT_STORAGE_KEYS.ACTIVE_BY_DOC]
              : {},
          [CHAT_STORAGE_KEYS.SCHEMA_VERSION]: Number(items[CHAT_STORAGE_KEYS.SCHEMA_VERSION]) || 0
        });
      });
    });
  }

  try {
    const raw = globalThis.localStorage?.getItem(LS_FALLBACK_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    return {
      [CHAT_STORAGE_KEYS.SESSIONS]: Array.isArray(parsed.sessions) ? parsed.sessions : [],
      [CHAT_STORAGE_KEYS.ACTIVE_BY_DOC]: parsed.activeByDoc && typeof parsed.activeByDoc === "object" ? parsed.activeByDoc : {},
      [CHAT_STORAGE_KEYS.SCHEMA_VERSION]: Number(parsed.schemaVersion) || 0
    };
  } catch {
    return defaults;
  }
}

function writeChromeObject(payload) {
  return new Promise((resolve) => {
    chrome.storage.local.set(payload, () => {
      const errMsg = chrome.runtime?.lastError?.message || "";
      resolve({ ok: !errMsg, error: errMsg });
    });
  });
}

async function writeRawState(sessions, activeByDoc) {
  const utils = getUtils();
  if (hasChromeStorage()) {
    const payload = {
      [CHAT_STORAGE_KEYS.SESSIONS]: sessions,
      [CHAT_STORAGE_KEYS.ACTIVE_BY_DOC]: activeByDoc,
      [CHAT_STORAGE_KEYS.SCHEMA_VERSION]: CURRENT_SCHEMA_VERSION
    };
    const first = await writeChromeObject(payload);
    if (first.ok) return { ok: true, sessions, activeByDoc };

    if (/quota/i.test(first.error)) {
      const pruned = utils.stripHeavyAttachmentsFromSessions(sessions, 0);
      const second = await writeChromeObject({
        ...payload,
        [CHAT_STORAGE_KEYS.SESSIONS]: pruned
      });
      if (second.ok) return { ok: true, sessions: pruned, activeByDoc };

      const trimmed = pruned.slice(0, Math.max(1, Math.floor(pruned.length / 2)));
      const third = await writeChromeObject({
        ...payload,
        [CHAT_STORAGE_KEYS.SESSIONS]: trimmed
      });
      return { ok: third.ok, sessions: trimmed, activeByDoc, error: third.error };
    }
    return { ok: false, sessions, activeByDoc, error: first.error };
  }

  try {
    globalThis.localStorage?.setItem(
      LS_FALLBACK_KEY,
      JSON.stringify({ sessions, activeByDoc, schemaVersion: CURRENT_SCHEMA_VERSION })
    );
    return { ok: true, sessions, activeByDoc };
  } catch {
    try {
      const pruned = utils.stripHeavyAttachmentsFromSessions(sessions, 0);
      globalThis.localStorage?.setItem(
        LS_FALLBACK_KEY,
        JSON.stringify({ sessions: pruned, activeByDoc, schemaVersion: CURRENT_SCHEMA_VERSION })
      );
      return { ok: true, sessions: pruned, activeByDoc };
    } catch (err) {
      return { ok: false, sessions, activeByDoc, error: err?.message || "Storage write failed" };
    }
  }
}

const FORBIDDEN_DOC_KEYS = new Set(["__proto__", "constructor", "prototype"]);

function isSafeDocKey(docKey) {
  return typeof docKey === "string" && docKey.length > 0 && !FORBIDDEN_DOC_KEYS.has(docKey);
}

function resolveDocActiveSessionId(sessions, activeByDoc, docKey) {
  if (!isSafeDocKey(docKey)) return null;
  const candidateId = activeByDoc && Object.hasOwn(activeByDoc, docKey) ? activeByDoc[docKey] : null;
  if (candidateId && sessions.some((s) => s.id === candidateId)) return candidateId;
  const fallback = sessions.find((s) => s.docKey === docKey);
  return fallback ? fallback.id : null;
}

export const ChatHistoryStore = {
  async getState(docKey = "doc:global") {
    const raw = await readRawState();
    const sessions = raw[CHAT_STORAGE_KEYS.SESSIONS];
    const activeByDoc = raw[CHAT_STORAGE_KEYS.ACTIVE_BY_DOC];
    const activeSessionId = resolveDocActiveSessionId(sessions, activeByDoc, docKey);
    return { sessions, activeByDoc, activeSessionId };
  },

  async upsertSession(sessionInput) {
    return enqueueMutation(async () => {
      const utils = getUtils();
      const raw = await readRawState();
      const nextSessions = utils.upsertSessionInList(raw[CHAT_STORAGE_KEYS.SESSIONS], sessionInput);
      const saved = nextSessions[0];
      const activeByDoc = Object.assign({}, raw[CHAT_STORAGE_KEYS.ACTIVE_BY_DOC]);
      if (isSafeDocKey(saved?.docKey) && saved?.id) activeByDoc[saved.docKey] = saved.id;
      const result = await writeRawState(nextSessions, activeByDoc);
      return {
        ok: result.ok,
        session: result.sessions.find((s) => s.id === saved.id) || saved,
        sessions: result.sessions,
        activeSessionId: saved.id
      };
    });
  },

  async setActiveSession(docKey = "doc:global", sessionId = null) {
    return enqueueMutation(async () => {
      const raw = await readRawState();
      const sessions = raw[CHAT_STORAGE_KEYS.SESSIONS];
      const activeByDoc = { ...raw[CHAT_STORAGE_KEYS.ACTIVE_BY_DOC] };
      if (isSafeDocKey(docKey) && sessionId && sessions.some((s) => s.id === sessionId)) {
        activeByDoc[docKey] = sessionId;
      } else if (isSafeDocKey(docKey)) {
        delete activeByDoc[docKey];
      }
      await writeRawState(sessions, activeByDoc);
      return { ok: true, sessions, activeSessionId: activeByDoc[docKey] || null };
    });
  },

  async deleteSession(sessionId, docKey = "doc:global") {
    return enqueueMutation(async () => {
      const raw = await readRawState();
      const sessions = raw[CHAT_STORAGE_KEYS.SESSIONS].filter((s) => s.id !== sessionId);
      const activeByDoc = { ...raw[CHAT_STORAGE_KEYS.ACTIVE_BY_DOC] };
      for (const [k, v] of Object.entries(activeByDoc)) {
        if (v === sessionId) delete activeByDoc[k];
      }
      await writeRawState(sessions, activeByDoc);
      return {
        ok: true,
        sessions,
        activeSessionId: resolveDocActiveSessionId(sessions, activeByDoc, docKey)
      };
    });
  },

  async clearAll() {
    return enqueueMutation(async () => {
      if (hasChromeStorage()) {
        await new Promise((resolve) => {
          chrome.storage.local.remove([CHAT_STORAGE_KEYS.SESSIONS, CHAT_STORAGE_KEYS.ACTIVE_BY_DOC], resolve);
        });
      } else {
        globalThis.localStorage?.removeItem(LS_FALLBACK_KEY);
      }
      return { ok: true, sessions: [], activeSessionId: null };
    });
  },

  async migrateIfNeeded() {
    return enqueueMutation(async () => {
      const utils = getUtils();
      const raw = await readRawState();
      const normalized = raw[CHAT_STORAGE_KEYS.SESSIONS].map((s) => utils.normalizeSession(s));
      const version = raw[CHAT_STORAGE_KEYS.SCHEMA_VERSION];
      if (version < CURRENT_SCHEMA_VERSION) {
        await writeRawState(normalized, raw[CHAT_STORAGE_KEYS.ACTIVE_BY_DOC]);
      }
      return { ok: true, preservedCount: normalized.length, schemaVersion: CURRENT_SCHEMA_VERSION };
    });
  }
};
