"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

delete globalThis.GTyipeDraftParser;
delete require.cache[require.resolve("../src/content/typer/draft_parser.js")];
const parser = require("../src/content/typer/draft_parser.js");

test("DraftParser cleans chat wrappers, markdown markers, and trailing AI questions", () => {
  const raw = [
    "Tentu, berikut ini drafnya:",
    "<<<<DRAF_DOKUMEN>>>>",
    "# PENDAHULUAN PENTING SEKALI INI",
    "",
    "Paragraf dengan **tebal**, *miring*, dan `kode`.",
    "---",
    "<<<<AKHIR_DRAF_DOKUMEN>>>>",
    "Bagaimana menurut Anda?"
  ].join("\n");

  const cleaned = parser.cleanMarkdownForDocs(raw);
  assert.equal(cleaned.includes("DRAF_DOKUMEN"), false);
  assert.equal(cleaned.includes("**"), false);
  assert.equal(cleaned.includes("`"), false);
  assert.equal(cleaned.includes("Bagaimana menurut Anda"), false);
  assert.ok(cleaned.includes("PENDAHULUAN PENTING SEKALI INI"));
  assert.ok(cleaned.includes("Paragraf dengan tebal, miring, dan kode."));
});

test("DraftParser parses heading levels and distinguishes chapter headings from body sentences", () => {
  assert.equal(parser.isChapterHeadingText("BAB I PENDAHULUAN"), true);
  assert.equal(parser.isChapterHeadingText("Bab 2 membahas teori secara rinci."), false);

  const title = parser.parseLineHeading("IMPLEMENTASI PENGELOLAAN KUALITAS AIR KOI MODERN");
  assert.equal(title.isDocTitle, true);
  assert.equal(title.fontSize, 16);
  assert.equal(title.align, "center");

  const chapter = parser.parseLineHeading("BAB 2 TINJAUAN PUSTAKA");
  assert.equal(chapter.level, 1);
  assert.equal(chapter.fontSize, 14);
  assert.equal(chapter.isBold, true);
  assert.equal(chapter.text, "BAB II TINJAUAN PUSTAKA");

  const sub = parser.parseLineHeading("2.1 Manajemen Kolam");
  assert.equal(sub.level, 2);
  assert.equal(sub.fontSize, 12);
  assert.equal(sub.align, "left");

  const body = parser.parseLineHeading("Suhu kolam perlu dijaga stabil setiap hari.");
  assert.equal(body.level, 0);
  assert.equal(body.isBold, false);
  assert.equal(body.align, "justify");
});

test("DraftParser splits paragraphs, merges split BAB + uppercase title, and extracts piped/unpiped tables", () => {
  const input = [
    "BAB II",
    "TINJAUAN PUSTAKA",
    "",
    "Baris satu",
    "Baris dua",
    "",
    "Parameter | Nilai | Keterangan",
    "Suhu | 22 C | Stabil",
    "pH | 7.2 | Netral",
    "",
    "1.1 Latar Belakang .......................... 1"
  ].join("\n");

  const units = parser.splitIntoParagraphs(input);
  assert.equal(units[0], "BAB II TINJAUAN PUSTAKA");
  assert.equal(units[1], "Baris satu Baris dua");
  const table = parser.parseMarkdownTable(units[2]);
  assert.deepEqual(table, {
    rows: 3,
    cols: 3,
    headers: ["Parameter", "Nilai", "Keterangan"],
    data: [["Suhu", "22 C", "Stabil"], ["pH", "7.2", "Netral"]]
  });
  assert.equal(parser.isTableOfContentsLine(units[3]), true);
});

test("DraftParser keeps numbered and bulleted list items as separate blocks even without blank lines", () => {
  const input = [
    "Ruang lingkup penelitian meliputi hal berikut:",
    "1. Fokus kajian pada data kependudukan.",
    "2. Pengamatan dilakukan satu semester.",
    "3. Kurun waktu tiga bulan terakhir.",
    "",
    "- Poin pertama",
    "- Poin kedua"
  ].join("\n");

  const units = parser.splitIntoParagraphs(input);
  assert.deepEqual(units, [
    "Ruang lingkup penelitian meliputi hal berikut:",
    "1. Fokus kajian pada data kependudukan.",
    "2. Pengamatan dilakukan satu semester.",
    "3. Kurun waktu tiga bulan terakhir.",
    "- Poin pertama",
    "- Poin kedua"
  ]);
});

test("DraftParser converts Arabic chapter numbers (BAB 1..BAB 5) to Roman numerals without altering body sentences", () => {
  const input = [
    "BAB 1 PENDAHULUAN",
    "",
    "Pada bab 1 penelitian ini membahas topik awal. Bab 2 membahas teori secara rinci.",
    "",
    "BAB 4 HASIL PENELITIAN",
    "",
    "BAB 5 PENUTUP ............................................................. 45"
  ].join("\n");

  const units = parser.splitIntoParagraphs(input);
  assert.equal(units[0], "BAB I PENDAHULUAN");
  assert.equal(units[1], "Pada bab 1 penelitian ini membahas topik awal. Bab 2 membahas teori secara rinci.");
  assert.equal(units[2], "BAB IV HASIL PENELITIAN");
  assert.equal(units[3], "BAB V PENUTUP ............................................................. 45");
});
