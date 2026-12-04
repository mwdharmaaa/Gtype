import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
require("../src/shared/chat_history_utils.js");

function createFakeElement(tag = "div") {
  const listeners = {};
  const classSet = new Set();
  const el = {
    tagName: tag.toUpperCase(),
    children: [],
    parentNode: null,
    style: {},
    dataset: {},
    attributes: {},
    _className: "",
    _textContent: "",
    _innerHTML: "",
    title: "",
    type: "",
    get className() {
      return [...classSet].join(" ");
    },
    set className(val) {
      classSet.clear();
      String(val || "").split(/\s+/).filter(Boolean).forEach((c) => classSet.add(c));
    },
    classList: {
      add: (...cls) => cls.forEach((c) => classSet.add(c)),
      remove: (...cls) => cls.forEach((c) => classSet.delete(c)),
      toggle: (c, force) => {
        if (force === undefined) {
          if (classSet.has(c)) classSet.delete(c);
          else classSet.add(c);
        } else if (force) classSet.add(c);
        else classSet.delete(c);
      },
      contains: (c) => classSet.has(c)
    },
    get textContent() {
      return this._textContent;
    },
    set textContent(v) {
      this._textContent = String(v ?? "");
    },
    get innerHTML() {
      return this._innerHTML;
    },
    set innerHTML(v) {
      this._innerHTML = String(v ?? "");
      if (v === "") this.children = [];
    },
    setAttribute(k, v) {
      this.attributes[k] = String(v);
    },
    appendChild(child) {
      child.parentNode = this;
      this.children.push(child);
      return child;
    },
    addEventListener(evt, fn) {
      listeners[evt] = fn;
    },
    set onclick(fn) {
      listeners.click = fn;
    },
    get onclick() {
      return listeners.click || null;
    },
    click() {
      if (listeners.click) listeners.click({ stopPropagation() {}, preventDefault() {} });
    }
  };
  return el;
}

test("SessionHistoryUI loads saved sessions, renders sidebar items, switches sessions, and deletes single session", async () => {
  const uiMod = require("../src/content/agent/session_history_ui.js");
  const historyList = createFakeElement("div");

  let storeSessions = [
    {
      id: "s1",
      docKey: "doc:abc",
      docTitle: "Laporan",
      title: "Buat Bab 1",
      updatedAt: 200,
      messages: [
        { role: "user", text: "Buat Bab 1", mode: "discuss" },
        { role: "model", text: "Ini draf Bab 1", mode: "discuss" }
      ]
    },
    {
      id: "s2",
      docKey: "doc:abc",
      docTitle: "Laporan",
      title: "Cek PUEBI",
      updatedAt: 100,
      messages: [{ role: "user", text: "Cek PUEBI", mode: "chat" }]
    }
  ];
  let activeId = "s1";

  globalThis.document = {
    createElement: (t) => createFakeElement(t)
  };
  globalThis.chrome = {
    runtime: {
      id: "ext-id",
      lastError: null,
      sendMessage(msg, cb) {
        if (msg.type === "GET_CHAT_STATE") {
          cb({ success: true, sessions: storeSessions, activeSessionId: activeId });
          return;
        }
        if (msg.type === "SET_ACTIVE_CHAT_SESSION") {
          activeId = msg.sessionId;
          cb({ success: true, sessions: storeSessions, activeSessionId: activeId });
          return;
        }
        if (msg.type === "UPSERT_CHAT_SESSION") {
          storeSessions = [msg.session, ...storeSessions.filter((s) => s.id !== msg.session.id)];
          activeId = msg.session.id;
          cb({ success: true, session: msg.session, sessions: storeSessions, activeSessionId: activeId });
          return;
        }
        if (msg.type === "DELETE_CHAT_SESSION") {
          storeSessions = storeSessions.filter((s) => s.id !== msg.sessionId);
          if (activeId === msg.sessionId) activeId = storeSessions[0]?.id || null;
          cb({ success: true, sessions: storeSessions, activeSessionId: activeId });
        }
      }
    }
  };

  let hydrated = null;
  let selected = null;
  const ctrl = uiMod.createController({
    historyList,
    getDocMeta: () => ({ docKey: "doc:abc", docTitle: "Laporan" }),
    onHydrate: (session) => { hydrated = session; },
    onSelectSession: (session) => { selected = session; }
  });

  await ctrl.loadState();
  assert.equal(hydrated.id, "s1");
  assert.equal(historyList.children.length, 2);
  assert.equal(historyList.children[0].classList.contains("active"), true);

  // Switch to second session
  historyList.children[1].click();
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(selected.id, "s2");
  assert.equal(activeId, "s2");

  // Delete second session via delete button
  const delBtn = historyList.children[1].children[1];
  delBtn.click();
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(storeSessions.length, 1);
  assert.equal(historyList.children.length, 1);

  // Page refresh mode: autoHydrate: false keeps main canvas on new chat while preserving saved sessions in list
  hydrated = null;
  await ctrl.loadState({ autoHydrate: false });
  assert.equal(hydrated, null, "Must NOT auto-hydrate old chat when autoHydrate is false (start fresh on refresh)");
  assert.equal(ctrl.getActiveSessionId(), null, "Active session ID should start null on fresh refresh");
  assert.equal(historyList.children.length, 1, "Saved sessions must still appear in sidebar list");
  assert.equal(historyList.children[0].classList.contains("active"), false);

  // Returning to old chat by clicking it still selects and opens it
  historyList.children[0].click();
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(selected.id, "s1");
  assert.equal(ctrl.getActiveSessionId(), "s1");
});

test("SessionHistoryUI preserves sessions from closed docs on a new blank paper even if service worker cold-start fails", async () => {
  const uiMod = require("../src/content/agent/session_history_ui.js");
  const historyList = createFakeElement("div");

  const persistedSessions = [
    {
      id: "old-doc-sess",
      docKey: "doc:closed-paper-1",
      docTitle: "Laporan Lama",
      title: "Buat Bab 1 Yoghurt",
      updatedAt: 500,
      messages: [
        { role: "user", text: "Buat Bab 1 Yoghurt", mode: "discuss" },
        { role: "model", text: "Berikut draf Bab 1.", mode: "discuss" }
      ]
    }
  ];

  globalThis.document = {
    createElement: (t) => createFakeElement(t)
  };
  globalThis.chrome = {
    runtime: {
      id: "ext-id",
      get lastError() {
        return { message: "Could not establish connection. Receiving end does not exist." };
      },
      sendMessage(_msg, cb) {
        cb(undefined);
      }
    },
    storage: {
      local: {
        get(_keys, cb) {
          cb({ gtype_chat_sessions_v1: persistedSessions });
        }
      }
    }
  };

  let hydrated = null;
  let selected = null;
  const ctrl = uiMod.createController({
    historyList,
    getDocMeta: () => ({ docKey: "doc:brand-new-blank-paper", docTitle: "Dokumen tanpa judul" }),
    onHydrate: (s) => { hydrated = s; },
    onSelectSession: (s) => { selected = s; }
  });

  await ctrl.loadState({ autoHydrate: false });
  assert.equal(hydrated, null, "New blank paper opens on fresh chat");
  assert.equal(historyList.children.length, 1, "Old sessions from closed Google Docs must remain in sidebar");
  assert.equal(historyList.children[0].children[0].textContent, "Buat Bab 1 Yoghurt");

  // Also test refreshSessions preserves activeSessionId while syncing sidebar
  persistedSessions.unshift({
    id: "other-tab-sess",
    docKey: "doc:other",
    docTitle: "Lain",
    title: "Sesi Lain",
    updatedAt: 900,
    messages: [{ role: "user", text: "Sesi Lain" }]
  });
  await ctrl.refreshSessions();
  assert.equal(historyList.children.length, 2);

  historyList.children[1].click();
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(selected.id, "old-doc-sess");
});
