/**
 * GTyipe - Multimodal Attachment Processor
 * Handles images (PNG/JPG/WEBP/GIF), PDFs, plain-text/code documents,
 * and DOCX text extraction via native DecompressionStream without external deps.
 */
(function initAttachmentUtils(root, factory) {
  const api = factory(root);
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  root.GTyipeAttachments = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function createAttachmentUtils(root) {
  const MAX_FILES_PER_MESSAGE = 5;
  const MAX_SINGLE_FILE_BYTES = 12 * 1024 * 1024;
  const MAX_TOTAL_INLINE_BYTES = 16 * 1024 * 1024;
  const MAX_TEXT_CHARS = 120000;

  const IMAGE_MIME_BY_EXT = {
    png: "image/png",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    webp: "image/webp",
    gif: "image/gif"
  };

  const TEXT_EXTS = new Set([
    "txt", "md", "markdown", "csv", "tsv", "json", "xml",
    "html", "htm", "tex", "bib", "log", "yaml", "yml",
    "js", "ts", "py", "sql", "r"
  ]);

  function getExt(name = "") {
    const m = String(name).toLowerCase().match(/\.([a-z0-9]+)$/);
    return m ? m[1] : "";
  }

  function formatSize(bytes = 0) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  function arrayBufferToBase64(buffer) {
    const bytes = new Uint8Array(buffer);
    const chunks = [];
    const step = 0x8000;
    for (let i = 0; i < bytes.length; i += step) {
      chunks.push(String.fromCharCode(...bytes.subarray(i, i + step)));
    }
    const binary = chunks.join("");
    if (typeof root.btoa === "function") return root.btoa(binary);
    if (typeof Buffer !== "undefined") return Buffer.from(bytes).toString("base64");
    throw new Error("Base64 encoder tidak tersedia.");
  }

  function decodeXmlEntities(str) {
    return str
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'")
      .replace(/&#(\d+);/g, (_m, n) => String.fromCodePoint(Number(n)))
      .replace(/&#x([0-9a-fA-F]+);/g, (_m, h) => String.fromCodePoint(parseInt(h, 16)));
  }

  async function decompressRawDeflate(bytes) {
    if (typeof DecompressionStream !== "function") {
      throw new Error("Browser tidak mendukung DecompressionStream untuk ekstrak .docx.");
    }
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    return new Response(stream).text();
  }

  async function extractDocxText(arrayBuffer) {
    const bytes = new Uint8Array(arrayBuffer);
    const view = new DataView(arrayBuffer);
    let eocdOffset = -1;
    const minSearch = Math.max(0, bytes.length - 65557);
    for (let i = bytes.length - 22; i >= minSearch; i--) {
      if (view.getUint32(i, true) === 0x06054b50) {
        eocdOffset = i;
        break;
      }
    }
    if (eocdOffset < 0) throw new Error("File .docx bukan arsip ZIP yang valid.");

    const entryCount = view.getUint16(eocdOffset + 10, true);
    let cdOffset = view.getUint32(eocdOffset + 16, true);
    const decoder = new TextDecoder("utf-8");

    for (let idx = 0; idx < entryCount && cdOffset + 46 <= bytes.length; idx++) {
      if (view.getUint32(cdOffset, true) !== 0x02014b50) break;
      const method = view.getUint16(cdOffset + 10, true);
      const compSize = view.getUint32(cdOffset + 20, true);
      const nameLen = view.getUint16(cdOffset + 28, true);
      const extraLen = view.getUint16(cdOffset + 30, true);
      const commentLen = view.getUint16(cdOffset + 32, true);
      const localOffset = view.getUint32(cdOffset + 42, true);
      const fileName = decoder.decode(bytes.subarray(cdOffset + 46, cdOffset + 46 + nameLen));
      cdOffset += 46 + nameLen + extraLen + commentLen;

      if (fileName !== "word/document.xml") continue;
      if (localOffset + 30 > bytes.length || view.getUint32(localOffset, true) !== 0x04034b50) {
        throw new Error("Header word/document.xml pada .docx rusak.");
      }
      const lfhNameLen = view.getUint16(localOffset + 26, true);
      const lfhExtraLen = view.getUint16(localOffset + 28, true);
      const dataStart = localOffset + 30 + lfhNameLen + lfhExtraLen;
      const payload = bytes.subarray(dataStart, dataStart + compSize);

      let xml = "";
      if (method === 0) xml = decoder.decode(payload);
      else if (method === 8) xml = await decompressRawDeflate(payload);
      else throw new Error("Metode kompresi .docx tidak didukung; simpan sebagai PDF atau TXT.");

      const plain = decodeXmlEntities(
        xml
          .replace(/<w:tab[^>]*\/>/gi, "\t")
          .replace(/<w:br[^>]*\/>/gi, "\n")
          .replace(/<\/w:p>/gi, "\n")
          .replace(/<\/w:tr>/gi, "\n")
          .replace(/<[^>]+>/g, "")
      )
        .replace(/\n{3,}/g, "\n\n")
        .trim();

      if (!plain) throw new Error("Dokumen .docx tidak memiliki teks yang dapat dibaca.");
      return plain.length > MAX_TEXT_CHARS
        ? `${plain.slice(0, MAX_TEXT_CHARS)}\n[...teks dipotong karena terlalu panjang]`
        : plain;
    }

    throw new Error("File .docx tidak berisi word/document.xml.");
  }

  async function processFile(file) {
    if (!file || typeof file.name !== "string") {
      throw new Error("Objek file lampiran tidak valid.");
    }
    const sizeBytes = Number(file.size || 0);
    if (sizeBytes > MAX_SINGLE_FILE_BYTES) {
      throw new Error(`Ukuran file "${file.name}" (${formatSize(sizeBytes)}) melebihi batas 12 MB.`);
    }

    const ext = getExt(file.name);
    const rawMime = String(file.type || "").toLowerCase();
    const imgMime = IMAGE_MIME_BY_EXT[ext] || (rawMime.startsWith("image/") ? rawMime : "");

    if (imgMime && /^image\/(png|jpeg|jpg|webp|gif)$/i.test(imgMime)) {
      const mimeType = imgMime === "image/jpg" ? "image/jpeg" : imgMime;
      const buf = await file.arrayBuffer();
      const data = arrayBufferToBase64(buf);
      return { kind: "inline", name: file.name, mimeType, data, sizeBytes: buf.byteLength };
    }

    if (ext === "pdf" || rawMime === "application/pdf") {
      const buf = await file.arrayBuffer();
      const data = arrayBufferToBase64(buf);
      return { kind: "inline", name: file.name, mimeType: "application/pdf", data, sizeBytes: buf.byteLength };
    }

    if (ext === "docx" || rawMime.includes("wordprocessingml.document")) {
      const buf = await file.arrayBuffer();
      const textContent = await extractDocxText(buf);
      return { kind: "text", name: file.name, mimeType: "text/plain", textContent, sizeBytes: buf.byteLength };
    }

    if (TEXT_EXTS.has(ext) || rawMime.startsWith("text/")) {
      const rawText = typeof file.text === "function"
        ? await file.text()
        : new TextDecoder("utf-8").decode(await file.arrayBuffer());
      const trimmed = String(rawText || "").trim();
      const textContent = trimmed.length > MAX_TEXT_CHARS
        ? `${trimmed.slice(0, MAX_TEXT_CHARS)}\n[...teks dipotong karena terlalu panjang]`
        : trimmed;
      return { kind: "text", name: file.name, mimeType: rawMime || "text/plain", textContent, sizeBytes };
    }

    throw new Error(`Format file "${file.name}" belum didukung. Gunakan foto (PNG/JPG/WEBP/GIF) atau dokumen (PDF/DOCX/TXT/MD/CSV/JSON).`);
  }

  function validateAttachmentBatch(existing = [], incoming = []) {
    const combined = [...existing, ...incoming];
    if (combined.length > MAX_FILES_PER_MESSAGE) {
      throw new Error(`Maksimal ${MAX_FILES_PER_MESSAGE} lampiran per pesan.`);
    }
    const inlineTotal = combined
      .filter((a) => a?.kind === "inline")
      .reduce((sum, a) => sum + Number(a.sizeBytes || 0), 0);
    if (inlineTotal > MAX_TOTAL_INLINE_BYTES) {
      throw new Error("Total ukuran lampiran foto/PDF melebihi batas 16 MB per pesan.");
    }
    return combined;
  }

  function buildGeminiParts(text, attachments = []) {
    const list = Array.isArray(attachments) ? attachments : [];
    const textBlocks = [];
    const inlineParts = [];

    for (const att of list) {
      if (!att) continue;
      if (att.kind === "text" && att.textContent) {
        textBlocks.push(`[Lampiran Dokumen: ${att.name}]\n"""\n${att.textContent}\n"""`);
      } else if (att.kind === "inline" && att.data && att.mimeType) {
        inlineParts.push({ inlineData: { mimeType: att.mimeType, data: att.data } });
      }
    }

    const combinedText = [text || "", ...textBlocks].filter(Boolean).join("\n\n");
    return [{ text: combinedText }, ...inlineParts];
  }

  function buildOpenAIContent(text, attachments = []) {
    const list = Array.isArray(attachments) ? attachments : [];
    const textBlocks = [];
    const imageBlocks = [];
    const skippedPdfs = [];

    for (const att of list) {
      if (!att) continue;
      if (att.kind === "text" && att.textContent) {
        textBlocks.push(`[Lampiran Dokumen: ${att.name}]\n"""\n${att.textContent}\n"""`);
      } else if (att.kind === "inline" && att.mimeType?.startsWith("image/") && att.data) {
        imageBlocks.push({ type: "image_url", image_url: { url: `data:${att.mimeType};base64,${att.data}` } });
      } else if (att.kind === "inline" && att.mimeType === "application/pdf") {
        skippedPdfs.push(att.name);
      }
    }

    if (skippedPdfs.length > 0) {
      textBlocks.push(`[Catatan: File PDF (${skippedPdfs.join(", ")}) memerlukan provider Gemini untuk pembacaan visual langsung.]`);
    }

    const combinedText = [text || "", ...textBlocks].filter(Boolean).join("\n\n");
    if (imageBlocks.length === 0) return combinedText;
    return [{ type: "text", text: combinedText }, ...imageBlocks];
  }

  function extractAttachmentSourceContext(attachments = []) {
    if (!Array.isArray(attachments)) return "";
    return attachments
      .filter((a) => a?.kind === "text" && a.textContent)
      .map((a) => a.textContent)
      .join("\n\n");
  }

  return {
    MAX_FILES_PER_MESSAGE,
    MAX_SINGLE_FILE_BYTES,
    MAX_TOTAL_INLINE_BYTES,
    formatSize,
    processFile,
    extractDocxText,
    validateAttachmentBatch,
    buildGeminiParts,
    buildOpenAIContent,
    extractAttachmentSourceContext
  };
});
