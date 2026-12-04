import test from "node:test";
import assert from "node:assert/strict";
import { ChatHistoryStore, CHAT_STORAGE_KEYS } from "../src/core/chat_history_store.js";

function createMockChromeStorage(initial = {}, options = {}) {
  const db = new Map(Object.entries(initial));
  const lastErrorBox = { current: null };

  return {
    db,
    chromeMock: {
      runtime: {
        get lastError() {
          return lastErrorBox.current;
        }
      },
      storage: {
        local: {
          get(keys, cb) {
            lastErrorBox.current = null;
            const out = {};
            if (Array.isArray(keys)) {
              for (const k of keys) {
                if (db.has(k)) out[k] = structuredClone(db.get(k));
              }
            } else if (keys && typeof keys === "object") {
              for (const [k, defVal] of Object.entries(keys)) {
                out[k] = db.has(k) ? structuredClone(db.get(k)) : structuredClone(defVal);
              }
            }
            cb(out);
          },
          set(obj, cb) {
            lastErrorBox.current = null;
            if (options.maxSerializedBytes) {
              const size = JSON.stringify(obj).length;
              if (size > options.maxSerializedBytes) {
                lastErrorBox.current = { message: "QUOTA_BYTES quota exceeded" };
                if (cb) cb();
                return;
              }
            }
            for (const [k, v] of Object.entries(obj)) {
              db.set(k, structuredClone(v));
            }
            if (cb) cb();
          },
          remove(keys, cb) {
            lastErrorBox.current = null;
            for (const k of Array.isArray(keys) ? keys : [keys]) {
              db.delete(k);
            }
            if (cb) cb();
          }
        }
      }
    }
  };
}

test("ChatHistoryStore persists sessions across reloads and preserves settings on clearAll", async () => {
  const { db, chromeMock } = createMockChromeStorage({
    apiKey: "secret-key",
    model: "gemini-3.8-flash"
  });
  globalThis.chrome = chromeMock;

  const saved = await ChatHistoryStore.upsertSession({
    id: "sess-1",
    docKey: "doc:abc",
    docTitle: "Skripsi Bab 1",
    messages: [
      { role: "user", text: "Buat latar belakang", mode: "discuss" },
      { role: "model", text: "Berikut draf latar belakang.", mode: "discuss" }
    ]
  });
  assert.equal(saved.activeSessionId, "sess-1");
  assert.equal(saved.sessions.length, 1);

  const stateAfterReload = await ChatHistoryStore.getState("doc:abc");
  assert.equal(stateAfterReload.activeSessionId, "sess-1");
  assert.equal(stateAfterReload.sessions[0].messages.length, 2);

  await ChatHistoryStore.deleteSession("sess-1", "doc:abc");
  const afterDel = await ChatHistoryStore.getState("doc:abc");
  assert.equal(afterDel.sessions.length, 0);
  assert.equal(afterDel.activeSessionId, null);

  await ChatHistoryStore.upsertSession({
    id: "sess-2",
    docKey: "doc:abc",
    messages: [{ role: "user", text: "Tes", mode: "chat" }]
  });
  await ChatHistoryStore.clearAll();
  const afterClear = await ChatHistoryStore.getState("doc:abc");
  assert.equal(afterClear.sessions.length, 0);
  assert.equal(db.get("apiKey"), "secret-key");
  assert.equal(db.get("model"), "gemini-3.8-flash");
});

test("ChatHistoryStore migrateIfNeeded preserves existing sessions during extension update", async () => {
  const existingSessions = [
    {
      id: "old-sess",
      docKey: "doc:thesis",
      docTitle: "Thesis",
      createdAt: 100,
      updatedAt: 200,
      messages: [{ role: "user", text: "Simpan aku ya" }]
    }
  ];
  const { db, chromeMock } = createMockChromeStorage({
    [CHAT_STORAGE_KEYS.SESSIONS]: existingSessions,
    [CHAT_STORAGE_KEYS.ACTIVE_BY_DOC]: { "doc:thesis": "old-sess" }
  });
  globalThis.chrome = chromeMock;

  const migrated = await ChatHistoryStore.migrateIfNeeded();
  assert.equal(migrated.preservedCount, 1);
  assert.equal(db.get(CHAT_STORAGE_KEYS.SCHEMA_VERSION), 1);

  const state = await ChatHistoryStore.getState("doc:thesis");
  assert.equal(state.sessions.length, 1);
  assert.equal(state.sessions[0].messages[0].text, "Simpan aku ya");
});

test("ChatHistoryStore degrades heavy inline attachments gracefully when storage quota is exceeded", async () => {
  const { chromeMock } = createMockChromeStorage({}, { maxSerializedBytes: 4000 });
  globalThis.chrome = chromeMock;

  const res = await ChatHistoryStore.upsertSession({
    id: "sess-big",
    docKey: "doc:big",
    messages: [
      {
        role: "user",
        text: "Ini foto eksperimen",
        attachments: [
          {
            kind: "inline",
            name: "lab.png",
            mimeType: "image/png",
            sizeBytes: 9000,
            data: "X".repeat(8000)
          }
        ]
      }
    ]
  });

  assert.equal(res.sessions.length, 1);
  assert.equal(res.sessions[0].messages[0].text, "Ini foto eksperimen");
  assert.equal(res.sessions[0].messages[0].attachments[0].kind, "metadata-only");
  assert.equal(res.sessions[0].messages[0].attachments[0].data, undefined);
});
