"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const zlib = require("node:zlib");

function buildMinimalZip(entries) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const { name, data, compress = true } of entries) {
    const nameBuf = Buffer.from(name, "utf8");
    const rawBuf = Buffer.from(data, "utf8");
    const payload = compress ? zlib.deflateRawSync(rawBuf) : rawBuf;
    const method = compress ? 8 : 0;

    const lfh = Buffer.alloc(30 + nameBuf.length);
    lfh.writeUInt32LE(0x04034b50, 0);
    lfh.writeUInt16LE(20, 4);
    lfh.writeUInt16LE(0, 6);
    lfh.writeUInt16LE(method, 8);
    lfh.writeUInt32LE(payload.length, 18);
    lfh.writeUInt32LE(rawBuf.length, 22);
    lfh.writeUInt16LE(nameBuf.length, 26);
    nameBuf.copy(lfh, 30);

    const cdh = Buffer.alloc(46 + nameBuf.length);
    cdh.writeUInt32LE(0x02014b50, 0);
    cdh.writeUInt16LE(20, 4);
    cdh.writeUInt16LE(20, 6);
    cdh.writeUInt16LE(method, 10);
    cdh.writeUInt32LE(payload.length, 20);
    cdh.writeUInt32LE(rawBuf.length, 24);
    cdh.writeUInt16LE(nameBuf.length, 28);
    cdh.writeUInt32LE(offset, 42);
    nameBuf.copy(cdh, 46);

    localParts.push(lfh, payload);
    centralParts.push(cdh);
    offset += lfh.length + payload.length;
  }

  const centralDir = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);

  return Buffer.concat([...localParts, centralDir, eocd]);
}

function mockFile(name, type, buf) {
  return {
    name,
    type,
    size: buf.byteLength,
    async arrayBuffer() {
      return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
    },
    async text() {
      return buf.toString("utf8");
    }
  };
}

test("AttachmentUtils processes images, PDFs, plain text, and DOCX files cleanly", async () => {
  const utils = require("../src/shared/attachment_utils.js");

  const imgFile = mockFile("grafik.png", "image/png", Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const imgAtt = await utils.processFile(imgFile);
  assert.equal(imgAtt.kind, "inline");
  assert.equal(imgAtt.mimeType, "image/png");
  assert.ok(imgAtt.data.length > 5);

  const pdfFile = mockFile("jurnal.pdf", "application/pdf", Buffer.from("%PDF-1.4\n%test"));
  const pdfAtt = await utils.processFile(pdfFile);
  assert.equal(pdfAtt.kind, "inline");
  assert.equal(pdfAtt.mimeType, "application/pdf");

  const txtFile = mockFile("catatan.md", "", Buffer.from("# Catatan\nHasil survei 74.6% responden."));
  const txtAtt = await utils.processFile(txtFile);
  assert.equal(txtAtt.kind, "text");
  assert.ok(txtAtt.textContent.includes("74.6%"));

  const docxXml = '<?xml version="1.0"?><w:document><w:body><w:p><w:r><w:t>Paragraf satu.</w:t></w:r></w:p><w:p><w:r><w:t>Data &amp; angka 12%.</w:t></w:r></w:p></w:body></w:document>';
  const docxZip = buildMinimalZip([{ name: "word/document.xml", data: docxXml, compress: true }]);
  const docxFile = mockFile("naskah.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", docxZip);
  const docxAtt = await utils.processFile(docxFile);
  assert.equal(docxAtt.kind, "text");
  assert.ok(docxAtt.textContent.includes("Paragraf satu."));
  assert.ok(docxAtt.textContent.includes("Data & angka 12%."));

  const parts = utils.buildGeminiParts("Analisis lampiran ini.", [txtAtt, imgAtt, pdfAtt]);
  assert.equal(parts.length, 3);
  assert.ok(parts[0].text.includes("Analisis lampiran ini."));
  assert.ok(parts[0].text.includes("catatan.md"));
  assert.equal(parts[1].inlineData.mimeType, "image/png");
  assert.equal(parts[2].inlineData.mimeType, "application/pdf");

  const oaiContent = utils.buildOpenAIContent("Jelaskan gambar ini.", [txtAtt, imgAtt, pdfAtt]);
  assert.equal(oaiContent[0].type, "text");
  assert.ok(oaiContent[0].text.includes("catatan.md"));
  assert.equal(oaiContent[1].type, "image_url");
  assert.ok(oaiContent[1].image_url.url.startsWith("data:image/png;base64,"));

  const srcCtx = utils.extractAttachmentSourceContext([txtAtt, docxAtt, imgAtt]);
  assert.ok(srcCtx.includes("74.6%"));
  assert.ok(srcCtx.includes("Data & angka 12%."));
});

test("AttachmentUtils rejects unsupported extensions and oversized binary attachments", async () => {
  const utils = require("../src/shared/attachment_utils.js");

  await assert.rejects(
    () => utils.processFile(mockFile("virus.exe", "application/x-msdownload", Buffer.from("MZ"))),
    /Format file/
  );

  const bigFake = {
    name: "besar.pdf",
    type: "application/pdf",
    size: 15 * 1024 * 1024,
    async arrayBuffer() { return new ArrayBuffer(0); }
  };
  await assert.rejects(() => utils.processFile(bigFake), /melebihi batas/i);
});
