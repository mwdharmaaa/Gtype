import test from "node:test";
import assert from "node:assert/strict";
import "../src/shared/format_presets.js";
import "../src/shared/format_protocol.js";
import "../src/shared/anti_slop_rules.js";
import "../src/shared/ai_detector.js";
import { parseResponseDraft, renderGeminiCard } from "../src/sidepanel/gemini_card.js";

test("gemini_card parseResponseDraft separates formatPlan, discussionText, and draftText", () => {
  const sample = [
    "Format dokumen siap diubah ke Times New Roman 12pt dengan margin 4-4-3-3 cm.",
    "<<<FORMAT_AKSI>>>",
    '{"summary":"Format Skripsi","actions":[{"type":"setFontFamily","fontFamily":"Times New Roman"},{"type":"setMargins","margins":"4-4-3-3"}]}',
    "<<<AKHIR_FORMAT_AKSI>>>",
    "<<<DRAF_DOKUMEN>>>",
    "BAB 1 PENDAHULUAN\n\n1.1 Latar Belakang",
    "<<<AKHIR_DRAF_DOKUMEN>>>"
  ].join("\n");

  const res = parseResponseDraft(sample);
  assert.equal(res.hasFormatActions, true);
  assert.equal(res.formatPlan.summary, "Format Skripsi");
  assert.equal(res.formatPlan.actions.length, 2);
  assert.equal(res.hasDraft, true);
  assert.ok(res.draftText.includes("BAB 1 PENDAHULUAN"));
  assert.ok(!res.discussionText.includes("FORMAT_AKSI"));
  assert.ok(res.discussionText.includes("Times New Roman 12pt"));
});

test("gemini_card runs local AI detector on draft, updates targetContent on refine, and re-audits honestly", async () => {
  const makeEl = (tag = "div") => {
    const el = {
      tagName: tag,
      className: "",
      _html: "",
      textContent: "",
      style: { display: "none" },
      dataset: {},
      onclick: null,
      children: [],
      set innerHTML(val) {
        this._html = String(val);
        if (val.includes("btn-check-ai")) {
          el._map = {
            ".ai-detector-panel": makeEl("div"),
            ".btn-auto-type": makeEl("button"),
            ".btn-instant-insert": makeEl("button"),
            ".btn-check-ai": makeEl("button"),
            ".btn-copy": makeEl("button"),
            ".gemini-draft-body": makeEl("div"),
            ".gemini-card-body": makeEl("div")
          };
          el._refineHumanize = makeEl("button");
          el._refineHumanize.dataset = { refine: "humanize" };
        }
      },
      get innerHTML() { return this._html; },
      querySelector(sel) {
        if (this._map && this._map[sel]) return this._map[sel];
        if (sel === ".btn-detector-humanize" && this._html.includes("btn-detector-humanize")) {
          if (!this._fixBtn) this._fixBtn = makeEl("button");
          return this._fixBtn;
        }
        return null;
      },
      querySelectorAll(sel) {
        return sel === ".refine-chip" && this._refineHumanize ? [this._refineHumanize] : [];
      }
    };
    return el;
  };

  globalThis.document = { createElement: (tag) => makeEl(tag) };

  let typedText = "";
  const refinedDraft = [
    "Siswa kelas XII A2 mencatat transaksi jasa setiap pekan.",
    "Adapun kesulitan utama muncul saat peserta didik mencoba mengelompokkan akun riil dan akun nominal dari bukti transaksi yang memiliki keterangan berbeda-beda di buku kerja ekonomi.",
    "Hal ini membuat guru memberi latihan bertahap di kelas. Pendampingan khusus tetap diberikan bagi kelompok yang masih tertinggal pada akhir sesi."
  ].join("\n\n");

  globalThis.chrome = {
    tabs: {
      query: async () => [{ id: 10 }],
      sendMessage: async (_tabId, payload) => {
        if (payload.action === "AUTO_TYPE_REVISION") typedText = payload.text;
        return { success: true };
      }
    },
    runtime: {
      lastError: null,
      sendMessage: (_msg, cb) => cb({ success: true, text: refinedDraft })
    }
  };

  const aiDraft = [
    "<<<DRAF_DOKUMEN>>>",
    "Di era digital saat ini, siswa belajar akuntansi secara cepat di sekolah menengah atas.",
    "Tidak dapat dipungkiri bahwa teknologi memainkan peran krusial dalam kegiatan belajar di kelas ekonomi.",
    "Selain itu, perangkat lunak membantu siswa memahami pencatatan transaksi perusahaan jasa secara menyeluruh.",
    "Selain itu, pendampingan guru sangat penting untuk memastikan ketepatan penyusunan neraca lajur siswa.",
    "<<<AKHIR_DRAF_DOKUMEN>>>"
  ].join("\n");

  const statuses = [];
  const card = renderGeminiCard(aiDraft, 0, (s) => statuses.push(s), "discuss", null, { sourceContext: "" });

  const checkBtn = card.querySelector(".btn-check-ai");
  const panel = card.querySelector(".ai-detector-panel");
  assert.equal(panel.style.display, "none");

  checkBtn.onclick();
  assert.equal(panel.style.display, "block");
  assert.ok(panel.innerHTML.includes("Risiko Pola AI Tinggi"));
  assert.ok(panel.innerHTML.includes("Di era digital"));

  // Trigger humanize refine and verify both targetContent and live detector panel update honestly
  await card.querySelectorAll(".refine-chip")[0].onclick();
  assert.ok(panel.innerHTML.includes("Risiko Pola AI Rendah"));
  assert.equal(card.querySelector(".gemini-draft-body").textContent, refinedDraft);

  await card.querySelector(".btn-auto-type").onclick();
  assert.equal(typedText, refinedDraft);
});
