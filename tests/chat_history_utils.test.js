import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const utils = require("../src/shared/chat_history_utils.js");

test("extractDocKey derives stable document ID from Google Docs URLs", () => {
  assert.equal(
    utils.extractDocKey("https://docs.google.com/document/d/1AbCdEfGhIjK_123/edit?tab=t.0#heading=h.1"),
    "doc:1AbCdEfGhIjK_123"
  );
  assert.equal(
    utils.extractDocKey("https://docs.google.com/document/u/1/d/xyz-999/view"),
    "doc:xyz-999"
  );
  assert.equal(utils.extractDocKey(""), "doc:global");
  assert.equal(utils.extractDocKey("https://example.com/other"), "doc:global");
});

test("deriveSessionTitle uses first user message and truncates cleanly", () => {
  const title = utils.deriveSessionTitle([
    { role: "user", text: "   Tolong buatkan Bab 1 Pendahuluan tentang fermentasi yoghurt secara lengkap   " },
    { role: "model", text: "Baik, berikut drafnya." }
  ]);
  assert.ok(title.startsWith("Tolong buatkan Bab 1"));
  assert.ok(title.length <= 48);
  assert.equal(utils.deriveSessionTitle([], "Sesi Kosong"), "Sesi Kosong");
});

test("buildApiHistory excludes failed turns and keeps valid role/text/attachments", () => {
  const messages = [
    { role: "user", text: "Halo", mode: "chat" },
    { role: "model", text: "Halo juga", mode: "chat" },
    { role: "user", text: "Gagal kirim", error: "API Key belum diisi", failed: true },
    { role: "user", text: "Pertanyaan lanjut", attachments: [{ kind: "text", name: "a.txt", textContent: "isi" }] }
  ];
  const apiHistory = utils.buildApiHistory(messages);
  assert.equal(apiHistory.length, 3);
  assert.deepEqual(
    apiHistory.map((m) => m.text),
    ["Halo", "Halo juga", "Pertanyaan lanjut"]
  );
  assert.equal(apiHistory[0].mode, undefined);
});

test("stripHeavyAttachmentsFromSessions preserves text and metadata when shrinking storage", () => {
  const sessions = [
    {
      id: "s1",
      docKey: "doc:1",
      updatedAt: 1000,
      messages: [
        {
          role: "user",
          text: "Cek gambar ini",
          attachments: [
            { kind: "inline", name: "photo.jpg", mimeType: "image/jpeg", sizeBytes: 500000, data: "A".repeat(20000) }
          ]
        }
      ]
    }
  ];
  const stripped = utils.stripHeavyAttachmentsFromSessions(sessions, 1024);
  const att = stripped[0].messages[0].attachments[0];
  assert.equal(att.name, "photo.jpg");
  assert.equal(att.kind, "metadata-only");
  assert.equal(att.data, undefined);
  assert.equal(stripped[0].messages[0].text, "Cek gambar ini");
});

test("upsertSessionInList keeps most recently updated first and enforces maxSessions", () => {
  let list = [];
  for (let i = 1; i <= 5; i++) {
    list = utils.upsertSessionInList(
      list,
      { id: `s${i}`, docKey: "doc:1", updatedAt: i * 100, messages: [{ role: "user", text: `P${i}` }] },
      3
    );
  }
  assert.deepEqual(
    list.map((s) => s.id),
    ["s5", "s4", "s3"]
  );
});
