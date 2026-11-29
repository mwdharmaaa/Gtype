/**
 * GTyipe - Typography & Layout Detector
 * Reads font family, font size, margins, alignment, line spacing, and indentation
 * from active Google Docs toolbars and rendered text spans.
 */

(function initTypographyDetector(root, factory) {
  const api = factory(root);
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  root.GTyipeTypographyDetector = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function createTypographyDetector(root) {
  function detectFontFamily() {
    const fontSelectors = [
      ".docs-font-family-select .goog-toolbar-combo-button-input",
      ".docs-font-family-select",
      "#fontFamily",
      "div[id*='fontFamily']",
      "div[aria-label*='Font:']",
      "div[aria-label*='Font']",
      "[aria-label*='Jenis font']"
    ];

    for (const sel of fontSelectors) {
      try {
        const el = document.querySelector(sel);
        if (el) {
          const fontVal = el.value || el.innerText || el.textContent || el.getAttribute("aria-label");
          if (fontVal && typeof fontVal === "string") {
            const clean = fontVal.replace(/^(Font:?|Jenis font:?)/i, "").trim();
            if (clean && clean.length > 1 && !clean.includes("Combo")) return clean;
          }
        }
      } catch {}
    }

    const textSpans = document.querySelectorAll(
      ".kix-lineview-text-block span, .kix-word-htmlelement, .kix-paragraphrenderer span, .kix-appview-editor span"
    );
    const fontCounts = {};
    let checked = 0;

    for (const span of textSpans) {
      const text = span.textContent?.trim();
      if (text && text.length > 2 && /[a-zA-Z]/.test(text)) {
        try {
          const font = root.getComputedStyle(span).fontFamily;
          if (font) {
            const primaryFont = font.split(",")[0].replace(/['"]/g, "").trim();
            if (primaryFont && !primaryFont.startsWith("docs-")) {
              fontCounts[primaryFont] = (fontCounts[primaryFont] || 0) + 1;
              if (++checked >= 15) break;
            }
          }
        } catch {}
      }
    }

    let dominantFont = "";
    let maxCount = 0;
    for (const [font, count] of Object.entries(fontCounts)) {
      if (count > maxCount) {
        maxCount = count;
        dominantFont = font;
      }
    }
    return dominantFont || "Times New Roman";
  }

  function detectFontSize() {
    const directInput = document.getElementById("fontSizeInputElement");
    if (directInput) {
      const val = parseInt(directInput.value || directInput.getAttribute("value"), 10);
      if (val && !isNaN(val) && val >= 6 && val <= 100) return `${val}pt`;
    }

    const sizeSelectors = [
      "#fontSizeSelect input",
      "div[id*='fontSizeSelect'] input",
      ".docs-font-size-inc-dec-combobox input",
      "[aria-label*='Ukuran font'] input",
      "[aria-label*='Font size'] input"
    ];

    for (const sel of sizeSelectors) {
      try {
        const el = document.querySelector(sel);
        if (el) {
          const val = parseInt(el.value || el.innerText || el.textContent, 10);
          if (val && !isNaN(val) && val >= 6 && val <= 100) return `${val}pt`;
        }
      } catch {}
    }

    const textSpans = document.querySelectorAll(
      ".kix-lineview-text-block span, .kix-word-htmlelement, .kix-paragraphrenderer span"
    );
    const sizeCounts = {};
    let checked = 0;

    for (const span of textSpans) {
      const text = span.textContent?.trim();
      if (text && text.length > 5) {
        try {
          const fs = root.getComputedStyle(span).fontSize;
          if (fs) {
            const px = parseFloat(fs);
            if (px > 0) {
              const pt = Math.round(px * 0.75);
              if (pt >= 8 && pt <= 72) {
                sizeCounts[pt] = (sizeCounts[pt] || 0) + 1;
                if (++checked >= 20) break;
              }
            }
          }
        } catch {}
      }
    }

    let dominantSize = 12;
    let maxCount = 0;
    for (const [ptStr, count] of Object.entries(sizeCounts)) {
      const countNum = parseInt(count, 10);
      if (countNum > maxCount) {
        maxCount = countNum;
        dominantSize = parseInt(ptStr, 10);
      }
    }
    return maxCount > 0 ? `${dominantSize}pt` : "12pt";
  }

  function detectMarginsAndPage() {
    const pageWrapper =
      document.querySelector(".kix-page-content-wrapper") ||
      document.querySelector(".kix-page") ||
      document.querySelector(".kix-page-paginated");

    let leftPx = 96;
    let rightPx = 96;
    let topPx = 96;
    let bottomPx = 96;
    let widthPx = 794;

    if (pageWrapper) {
      try {
        const style = root.getComputedStyle(pageWrapper);
        leftPx = parseFloat(style.paddingLeft) || parseFloat(style.marginLeft) || 96;
        rightPx = parseFloat(style.paddingRight) || parseFloat(style.marginRight) || 96;
        topPx = parseFloat(style.paddingTop) || parseFloat(style.marginTop) || 96;
        bottomPx = parseFloat(style.paddingBottom) || parseFloat(style.marginBottom) || 96;
        widthPx = parseFloat(style.width) || 794;
      } catch {}
    }

    const pxToCm = (px) => (px / 96 * 2.54).toFixed(1);
    const leftCm = parseFloat(pxToCm(leftPx));
    const rightCm = parseFloat(pxToCm(rightPx));
    const topCm = parseFloat(pxToCm(topPx));
    const bottomCm = parseFloat(pxToCm(bottomPx));

    const isSkripsiMargin =
      (Math.abs(leftCm - 4.0) <= 0.6 || Math.abs(leftCm - 3.8) <= 0.5) &&
      (Math.abs(topCm - 4.0) <= 0.6 || Math.abs(topCm - 3.8) <= 0.5) &&
      (Math.abs(rightCm - 3.0) <= 0.5 || Math.abs(rightCm - 2.8) <= 0.5);

    const isNormalMargin = Math.abs(leftCm - 2.5) <= 0.4 && Math.abs(rightCm - 2.5) <= 0.4;

    let marginDescription = `Kiri: ${leftCm} cm, Atas: ${topCm} cm, Kanan: ${rightCm} cm, Bawah: ${bottomCm} cm`;
    if (isSkripsiMargin) {
      marginDescription = "Format Skripsi / Karya Ilmiah (Kiri: 4cm, Atas: 4cm, Kanan: 3cm, Bawah: 3cm)";
    } else if (isNormalMargin) {
      marginDescription = "Standar Normal (1 inci / 2.54 cm)";
    }

    const pageSize = widthPx <= 800 ? "A4 (21 x 29.7 cm)" : "Letter (8.5 x 11 inci)";
    return { margins: marginDescription, pageSize, isSkripsiMargin };
  }

  function detectAlignment() {
    const justifyBtn =
      document.getElementById("alignJustify") ||
      document.querySelector("[aria-label*='Rata kanan-kiri']") ||
      document.querySelector("[aria-label*='Justify']") ||
      document.querySelector("[id*='alignJustify']");

    if (justifyBtn) {
      const isChecked =
        justifyBtn.getAttribute("aria-pressed") === "true" ||
        justifyBtn.getAttribute("aria-checked") === "true" ||
        justifyBtn.classList.contains("goog-toolbar-button-checked") ||
        justifyBtn.classList.contains("docs-material-button-checked");
      if (isChecked) return "Justify (Rata Kanan-Kiri)";
    }

    const leftBtn =
      document.getElementById("alignLeft") ||
      document.querySelector("[aria-label*='Rata kiri']") ||
      document.querySelector("[aria-label*='Align left']") ||
      document.querySelector("[aria-label*='Left align']");

    if (leftBtn) {
      const isChecked =
        leftBtn.getAttribute("aria-pressed") === "true" ||
        leftBtn.getAttribute("aria-checked") === "true" ||
        leftBtn.classList.contains("goog-toolbar-button-checked") ||
        leftBtn.classList.contains("docs-material-button-checked");
      if (isChecked) return "Align Left (Rata Kiri)";
    }

    const paragraphs = document.querySelectorAll(".kix-paragraphrenderer, .kix-lineview");
    let checked = 0;
    for (const p of paragraphs) {
      try {
        const align = root.getComputedStyle(p).textAlign;
        if (align === "justify") return "Justify (Rata Kanan-Kiri)";
        if (align === "left" || align === "start") return "Align Left (Rata Kiri)";
      } catch {}
      if (++checked >= 15) break;
    }

    return "Justify (Rata Kanan-Kiri)";
  }

  function detectLineSpacing() {
    const spacingBtn =
      document.getElementById("lineSpacingMenuButton") ||
      document.querySelector("[aria-label*='Jarak antarbaris']") ||
      document.querySelector("[aria-label*='Line & paragraph spacing']") ||
      document.querySelector("[id*='lineSpacing']");

    if (spacingBtn) {
      const label = spacingBtn.getAttribute("aria-label") || spacingBtn.textContent || "";
      if (label.includes("1,5") || label.includes("1.5")) return "1.5 spasi";
      if (label.includes("Ganda") || label.includes("Double") || label.includes("2")) return "2.0 (Ganda / Double)";
      if (label.includes("1,15") || label.includes("1.15")) return "1.15 spasi";
      if (label.includes("Tunggal") || label.includes("Single") || label.includes("1,0")) return "1.0 (Tunggal)";
    }

    const textSpans = document.querySelectorAll(".kix-lineview-text-block span, .kix-paragraphrenderer");
    let checked = 0;
    for (const span of textSpans) {
      try {
        const style = root.getComputedStyle(span);
        const lh = parseFloat(style.lineHeight);
        const fs = parseFloat(style.fontSize);
        if (lh > 0 && fs > 0) {
          const ratio = lh / fs;
          if (ratio >= 1.7) return "2.0 (Ganda / Double)";
          if (ratio >= 1.35) return "1.5 spasi";
          if (ratio >= 1.1) return "1.15 spasi";
          return "1.0 (Tunggal)";
        }
      } catch {}
      if (++checked >= 15) break;
    }

    return "1.5 spasi";
  }

  function detectIndentStyle(preloadedSample = null) {
    const paragraphs = document.querySelectorAll(".kix-paragraphrenderer, .kix-lineview");
    let checked = 0;
    for (const p of paragraphs) {
      try {
        const style = root.getComputedStyle(p);
        const textIndent = parseFloat(style.textIndent) || 0;
        if (textIndent > 15) return "Alinea Menjorok (First-line indent ~1.25 cm / 5 ketukan)";
      } catch {}
      if (++checked >= 15) break;
    }

    const sample = typeof preloadedSample === "string" ? preloadedSample : "";
    if (/^\s{4,8}\S/m.test(sample) || /^\t\S/m.test(sample)) {
      return "Alinea Menjorok (First-line indent ~1.25 cm / 5 ketukan)";
    }

    return "Blok Paragraf (Pemisah baris kosong)";
  }

  return {
    detectFontFamily,
    detectFontSize,
    detectMarginsAndPage,
    detectAlignment,
    detectLineSpacing,
    detectIndentStyle
  };
});
