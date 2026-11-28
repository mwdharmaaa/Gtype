/**
 * Docs Paper Copilot - Auto Typer Engine
 * Protokol Resmi: LANGSUNG SELESAI SATU DRAF (Instant Whole Draft)
 * 
 * STANDAR TIPOGRAFI & UKURAN FONT RESMI:
 * 1. Judul Utama: 16 pt, BOLD.
 * 2. Judul Bab / Bagian Utama (BAB 1 / BAB I, DAFTAR ISI, DAFTAR PUSTAKA, dsb.): 14 pt, BOLD.
 * 3. Sub-judul (1.1, 1.2, dsb.): 12 pt, BOLD.
 * 4. Sub-sub-judul (1.1.1, dsb.): 12 pt, BOLD.
 * 5. Seluruh Teks Isi Dokumen / Paragraf Normal: 12 pt, NORMAL (tidak bold), RATA KANAN-KIRI (Justify).
 * 
 * ATURAN INDENTASI ALINEA:
 * - Paragraf baru wajib diawali dengan 1x Tab (7 non-breaking spaces = ~1.27 cm).
 * - Daftar Isi DILARANG KERAS diberi indentasi Tab alinea.
 * 
 * Strictly zero emojis and pure monochrome workflow.
 */

(function initAutoTyper() {
  const AutoTyper = {
    isTyping: false,
    isPaused: false,
    pauseRequested: false,
    abortRequested: false,
    hasTypedAnyContentInSession: false,
    currentDraftContext: null,
    currentFontSize: null,
    currentBold: null,
    currentAlign: null,

    getEditorIframe() {
      return (
        document.querySelector("iframe.docs-texteventtarget-iframe") ||
        document.querySelector(".docs-texteventtarget-iframe") ||
        document.querySelector("iframe[class*='texteventtarget']")
      );
    },

    getEditorTarget() {
      const iframe = this.getEditorIframe();
      if (iframe) {
        try {
          const doc = iframe.contentDocument || iframe.contentWindow?.document;
          if (doc) {
            const editable =
              doc.querySelector("[contenteditable='true']") ||
              doc.querySelector("[role='textbox']") ||
              (doc.activeElement && doc.activeElement !== doc.body ? doc.activeElement : null) ||
              doc.body;
            if (editable) return editable;
          }
        } catch (e) {
          console.warn("[AutoTyper] Accessing iframe document restricted:", e);
        }
      }

      return (
        document.querySelector(".kix-appview-editor [contenteditable='true']") ||
        document.querySelector(".kix-appview-editor [role='textbox']") ||
        document.querySelector("[contenteditable='true']") ||
        document.querySelector(".kix-appview-editor") ||
        document.body
      );
    },

    focusEditor() {
      try {
        const iframe = this.getEditorIframe();
        if (iframe && iframe.contentWindow && typeof iframe.contentWindow.focus === "function") {
          iframe.contentWindow.focus();
        }
        const target = this.getEditorTarget();
        if (target && typeof target.focus === "function") {
          target.focus();
        }
        const ifrDoc = iframe?.contentDocument || iframe?.contentWindow?.document;
        const sel = ifrDoc?.getSelection?.();
        if (sel && sel.rangeCount === 0 && target && ifrDoc?.createRange) {
          const range = ifrDoc.createRange();
          range.selectNodeContents(target);
          range.collapse(false);
          sel.removeAllRanges();
          sel.addRange(range);
        }
      } catch (err) {
        console.warn("[AutoTyper] focusEditor fallback:", err);
      }
    },

    cleanMarkdownForDocs(text) {
      if (!text || typeof text !== "string") return "";

      let s = text;

      // 0. Ekstrak bagian draf jika ada tag pembungkus
      const draftMatch = s.match(/<{2,4}\s*DRAF[_\s]*DOKUMEN\s*>{2,4}([\s\S]*?)<{2,4}\s*AKHIR[_\s]*DRAF[_\s]*DOKUMEN\s*>{2,4}/i);
      if (draftMatch) {
        s = draftMatch[1];
      } else {
        const openMatch = s.match(/<{2,4}\s*DRAF[_\s]*DOKUMEN\s*>{2,4}/i);
        if (openMatch) {
          s = s.substring(openMatch.index + openMatch[0].length);
        }
        const closeMatch = s.match(/<{2,4}\s*AKHIR[_\s]*DRAF[_\s]*DOKUMEN\s*>{2,4}/i);
        if (closeMatch) {
          s = s.substring(0, closeMatch.index);
        }
      }

      // Hapus sisa-sisa tag jika masih ada
      s = s.replace(/<{2,4}\s*(?:DRAF|AKHIR)[_\s]*DOKUMEN\s*>{2,4}/gi, "");

      // 1. Bersihkan kalimat obrolan/sapaan pengantar AI di awal naskah jika ada
      // Contoh: "Sebagai GTyipe di Google Docs...", "Tentu, ini drafnya:", dsb.
      const academicStart = s.match(/(?:^|\n\n)(BAB\s+(?:[IVXLCDM]+|\d+)|DAFTAR\s+ISI|[A-Z0-9\s,:()\-]{15,}\n|\d+\.\d+\s+[A-Z])/i);
      if (academicStart && academicStart.index !== undefined && academicStart.index > 0) {
        const splitIdx = academicStart.index === 0 ? 0 : academicStart.index + (academicStart[0].startsWith("\n\n") ? 2 : 0);
        s = s.substring(splitIdx);
      } else {
        s = s.replace(/^(?:Sebagai GTyipe|Halo|Hai|Tentu|Baik|Berikut).*?\n\n/is, "");
      }

      // Buang pertanyaan penutup obrolan di akhir (misal: "Bagaimana menurut Anda...")
      s = s.replace(/\n+(?:Bagaimana menurut Anda|Apakah Anda|Silakan beritahu|Jika Anda ingin).*$/is, "");

      // 2. Bersihkan tag mesin jika ada: [JUDUL_DOKUMEN], [JUDUL_1], [JUDUL_2], dsb.
      s = s.replace(/\[(?:JUDUL_\d|H\d|JUDUL_DOKUMEN|TITLE|JUDUL_UTAMA|SUBJUDUL)\]\s*/gi, "");

      // 3. Bersihkan penanda header Markdown (#, ##, ###, dst.)
      s = s.replace(/^[ \t]*#+\s+(.*)$/gm, "$1");

      // 4. Hapus markdown code block markers
      s = s.replace(/^```[a-zA-Z]*\r?\n/gm, "");
      s = s.replace(/\r?\n```$/gm, "");
      s = s.replace(/```/g, "");

      // 5. Hapus garis horizontal (---, ***, ___)
      s = s.replace(/^[ \t]*[-*_]{3,}[ \t]*$/gm, "");

      // 6. Bersihkan asterisk penanda tebal/miring dari teks Docs murni
      s = s.replace(/\*{3}([^*]+)\*{3}/g, "$1");
      s = s.replace(/\*{2}([^*]+)\*{2}/g, "$1");
      s = s.replace(/\*([^*\r\n]+)\*/g, "$1");
      s = s.replace(/\*/g, "");

      // 7. Hapus backtick
      s = s.replace(/`/g, "");

      // 8. Bersihkan pembuka klise AI jika ada
      if (window.GTyipeAntiSlop?.stripLeadingSlopOpeners) {
        s = window.GTyipeAntiSlop.stripLeadingSlopOpeners(s);
      }

      // 9. Normalisasi jarak baris berlebih
      s = s.replace(/(\r?\n){3,}/g, "\n\n");

      return s.trim();
    },

    /**
     * Memeriksa status tebal (Bold) aktual dari toolbar Google Docs.
     */
    isBoldActive() {
      try {
        const boldBtn = document.getElementById("boldButton") ||
                        document.querySelector("#boldButton, [aria-label*='Tebal'], [aria-label*='Bold']");
        if (boldBtn) {
          const ariaPressed = boldBtn.getAttribute("aria-pressed");
          const ariaChecked = boldBtn.getAttribute("aria-checked");
          if (ariaPressed !== null) return ariaPressed === "true";
          if (ariaChecked !== null) return ariaChecked === "true";
          return boldBtn.classList.contains("goog-toolbar-button-checked") ||
                 boldBtn.classList.contains("docs-material-button-checked");
        }
      } catch {}
      return false;
    },

    /**
     * Mengatur status tebal huruf (Bold / Unbold).
     * Mencegah pembatalan ganda (anti-double-toggle):
     * Memeriksa status nyata toolbar Docs terlebih dahulu,
     * hanya mengeksekusi tepat satu aksi (klik tombol toolbar atau Ctrl+B fallback),
     * dan tidak pernah memicu keduanya sekaligus yang menyebabkan bold batal (on lalu off).
     */
    async setBold(shouldBeBold, target = null, iframe = null) {
      try {
        const targetBool = Boolean(shouldBeBold);
        if (this.currentBold === targetBool) {
          return targetBool;
        }
        const boldBtn = document.getElementById("boldButton") ||
                        document.querySelector("#boldButton, [aria-label*='Tebal (Ctrl+B)'], [aria-label*='Bold (Ctrl+B)'], [aria-label*='Tebal'], [aria-label*='Bold']");

        const current = this.isBoldActive();
        if (current === targetBool) {
          this.currentBold = targetBool;
          return targetBool;
        }

        // Jalankan HANYA SATU metode toggle untuk mencegah pembatalan ganda (anti-double-toggle)!
        let toggled = false;
        if (boldBtn) {
          // Klik tombol toolbar Bold menggunakan urutan pointer/mouse yang bersih
          const opts = { bubbles: true, cancelable: true, view: window };
          boldBtn.dispatchEvent(new MouseEvent("mousedown", opts));
          boldBtn.dispatchEvent(new MouseEvent("mouseup", opts));
          boldBtn.dispatchEvent(new MouseEvent("click", opts));

          // Verifikasi apakah state toolbar sudah berubah sesuai target
          if (this.isBoldActive() === targetBool) {
            toggled = true;
          }
        }

        // Fallback: HANYA jika tombol toolbar tidak merespons, dispatch Ctrl+B satu kali
        if (!toggled) {
          const tgt = target || this.getEditorTarget();
          if (tgt) {
            tgt.dispatchEvent(new KeyboardEvent("keydown", {
              key: "b",
              code: "KeyB",
              keyCode: 66,
              which: 66,
              ctrlKey: true,
              bubbles: true,
              cancelable: true,
              composed: true
            }));
            tgt.dispatchEvent(new KeyboardEvent("keyup", {
              key: "b",
              code: "KeyB",
              keyCode: 66,
              which: 66,
              ctrlKey: true,
              bubbles: true,
              cancelable: true,
              composed: true
            }));
          }
        }

        this.currentBold = targetBool;
        this.focusEditor();
        return targetBool;
      } catch (err) {
        console.warn("[AutoTyper] setBold error:", err);
      }
    },

    /**
     * Helper untuk mengklik elemen kontrol Docs dengan rangkaian pointer/mouse event lengkap.
     * Menjamin Google Closure Component mendeteksi interaksi tombol secara andal.
     */
    clickElement(el) {
      if (!el) return false;
      try {
        const rect = el.getBoundingClientRect();
        const clientX = rect.left + Math.max(1, rect.width / 2);
        const clientY = rect.top + Math.max(1, rect.height / 2);
        const opts = {
          bubbles: true,
          cancelable: true,
          view: window,
          clientX,
          clientY
        };
        el.dispatchEvent(new PointerEvent("pointerdown", opts));
        el.dispatchEvent(new MouseEvent("mousedown", opts));
        el.dispatchEvent(new PointerEvent("pointerup", opts));
        el.dispatchEvent(new MouseEvent("mouseup", opts));
        el.dispatchEvent(new MouseEvent("click", opts));
        if (typeof el.click === "function") {
          el.click();
        }
        return true;
      } catch {
        try {
          if (typeof el.click === "function") {
            el.click();
            return true;
          }
        } catch {}
      }
      return false;
    },

    /**
     * Membaca ukuran font aktif secara nyata dari toolbar Google Docs.
     * MENGGUNAKAN SELECTOR KHUSUS FONT SIZE (DILARANG query generic combo button agar tidak salah baca zoom 100%!).
     */
    getActualFontSize() {
      try {
        // 1. Selector ID langsung elemen input font size (standar Google Docs)
        const directInput = document.getElementById("fontSizeInputElement");
        if (directInput) {
          const val = parseInt(directInput.value || directInput.getAttribute("value"), 10);
          if (val && !isNaN(val) && val >= 6 && val <= 100) return val;
        }

        // 2. Input yang scoped di dalam container font size Docs
        const scopedInput = document.querySelector(
          "#fontSizeSelect input, .docs-font-size-inc-dec-combobox input, [id*='fontSize'] input"
        );
        if (scopedInput) {
          const val = parseInt(scopedInput.value || scopedInput.getAttribute("value"), 10);
          if (val && !isNaN(val) && val >= 6 && val <= 100) return val;
        }

        // 3. Baca teks container combo button font size
        const fontContainer = document.getElementById("fontSizeSelect") ||
                              document.querySelector(".docs-font-size-inc-dec-combobox");
        if (fontContainer) {
          const txt = fontContainer.textContent || fontContainer.innerText || "";
          const m = txt.match(/\b(\d{1,2})\b/);
          if (m) {
            const val = parseInt(m[1], 10);
            if (val >= 6 && val <= 100) return val;
          }
        }

        // 4. Fallback ke state internal jika sudah ada
        if (this.currentFontSize && !isNaN(this.currentFontSize)) {
          return this.currentFontSize;
        }
      } catch (err) {
        console.warn("[AutoTyper] getActualFontSize warning:", err);
      }
      return 12;
    },

    /**
     * Input langsung angka font size ke input toolbar Google Docs (#fontSizeInputElement).
     */
    setDirectFontSizeInput(targetPt) {
      try {
        const input = document.getElementById("fontSizeInputElement") ||
                      document.querySelector("#fontSizeSelect input, .docs-font-size-inc-dec-combobox input");
        if (!input) return false;
        const st = window.getComputedStyle ? window.getComputedStyle(input) : input.style;
        if (st && (st.display === "none" || st.visibility === "hidden")) return false;

        input.focus();
        if (typeof input.select === "function") {
          input.select();
        }

        // Hanya jalankan execCommand jika input benar-benar memegang activeElement (cegah memilih judul dokumen!)
        if (document.activeElement === input) {
          try {
            document.execCommand("selectAll", false, null);
            document.execCommand("insertText", false, String(targetPt));
          } catch {}
        }

        input.value = String(targetPt);
        input.dispatchEvent(new Event("input", { bubbles: true }));
        input.dispatchEvent(new Event("change", { bubbles: true }));

        const enterOpts = {
          key: "Enter",
          code: "Enter",
          keyCode: 13,
          which: 13,
          bubbles: true,
          cancelable: true
        };
        input.dispatchEvent(new KeyboardEvent("keydown", enterOpts));
        input.dispatchEvent(new KeyboardEvent("keypress", enterOpts));
        input.dispatchEvent(new KeyboardEvent("keyup", enterOpts));

        return true;
      } catch (err) {
        console.warn("[AutoTyper] setDirectFontSizeInput warning:", err);
        return false;
      }
    },

    /**
     * Kirimkan pintasan keyboard universal Google Docs untuk menaikkan/menurunkan ukuran font 1 pt.
     * Inc: Ctrl+Shift+. (Period / >)
     * Dec: Ctrl+Shift+, (Comma / <)
     */
    sendFontStepShortcut(direction = "inc", target = null, iframe = null) {
      const tgt = target || this.getEditorTarget();
      const ifr = iframe || this.getEditorIframe();
      const isInc = direction === "inc";

      const keyChar = isInc ? ">" : "<";
      const codeStr = isInc ? "Period" : "Comma";
      const keyCodeNum = isInc ? 190 : 188;

      const primaryTarget = tgt || ifr?.contentDocument?.body || ifr?.contentDocument;
      if (!primaryTarget) return;
      try {
        primaryTarget.dispatchEvent(new KeyboardEvent("keydown", {
          key: keyChar,
          code: codeStr,
          keyCode: keyCodeNum,
          which: keyCodeNum,
          ctrlKey: true,
          shiftKey: true,
          bubbles: true,
          cancelable: true,
          composed: true
        }));
        primaryTarget.dispatchEvent(new KeyboardEvent("keyup", {
          key: keyChar,
          code: codeStr,
          keyCode: keyCodeNum,
          which: keyCodeNum,
          ctrlKey: true,
          shiftKey: true,
          bubbles: true,
          cancelable: true,
          composed: true
        }));
      } catch {}
    },

    /**
     * Mengatur Ukuran Font Google Docs secara presisi ke targetPt (16, 14, atau 12).
     * Mencegah runaway drift: jika sudah di ukuran target, langsung no-op.
     */
    async changeFontSize(targetPt, target = null, iframe = null) {
      const tgtPt = parseInt(targetPt, 10) || 12;

      // 0. State Guard: jika state internal sudah di target, JANGAN SENTUH APAPUN!
      if (this.currentFontSize === tgtPt) {
        return tgtPt;
      }

      // 1. Cek toolbar nyata
      const actualNow = this.getActualFontSize();
      if (actualNow === tgtPt) {
        this.currentFontSize = tgtPt;
        return tgtPt;
      }

      const cur = (this.currentFontSize && !isNaN(this.currentFontSize)) ? this.currentFontSize : actualNow;
      const diff = tgtPt - cur;

      // 2. Jalankan Direct Input ke input box Docs lalu beri jeda singkat agar Google Docs commit Enter
      const directSent = this.setDirectFontSizeInput(tgtPt);
      if (directSent) {
        await new Promise((r) => setTimeout(r, 12));
      }

      const afterDirect = this.getActualFontSize();
      if (afterDirect === tgtPt) {
        this.currentFontSize = tgtPt;
        this.focusEditor();
        return tgtPt;
      }

      // 3. Fallback: Gunakan tombol Increment (+) atau Decrement (-) serta keyboard shortcut
      if (diff !== 0) {
        const isInc = diff > 0;
        const btnId = isInc ? "fontSizeIncrement" : "fontSizeDecrement";
        const btn = document.getElementById(btnId) ||
                    document.querySelector(isInc
                      ? "[aria-label*='Besarkan ukuran font'], [aria-label*='Increase font size'], .docs-font-size-inc-button"
                      : "[aria-label*='Kecilkan ukuran font'], [aria-label*='Decrease font size'], .docs-font-size-dec-button");

        const steps = Math.abs(diff);
        for (let s = 0; s < steps; s++) {
          let clicked = false;
          if (btn) {
            clicked = this.clickElement(btn);
          }
          if (!clicked) {
            this.sendFontStepShortcut(isInc ? "inc" : "dec", target, iframe);
          }
        }
      }

      this.currentFontSize = tgtPt;
      this.focusEditor();
      return tgtPt;
    },

    /**
     * Kalibrasi dokumen ke standar resmi skripsi: 12 pt.
     * Sangat berguna untuk memulihkan dokumen yang sebelumnya terketik 19 pt / ukuran salah.
     */
    async calibrateTo12(target = null, iframe = null) {
      const actual = this.getActualFontSize();
      this.currentFontSize = actual;
      await this.changeFontSize(12, target, iframe);
      this.currentFontSize = 12;
      await this.setBold(false, target, iframe);
      this.applyAlignment("justify", target, iframe);
      return 12;
    },

    stepFontSize(direction = "inc", target = null, iframe = null) {
      const isInc = direction === "inc";
      const btnId = isInc ? "fontSizeIncrement" : "fontSizeDecrement";
      const btn = document.getElementById(btnId) ||
                  document.querySelector(isInc
                    ? "[aria-label*='Besarkan ukuran font'], [aria-label*='Increase font size']"
                    : "[aria-label*='Kecilkan ukuran font'], [aria-label*='Decrease font size']");
      if (btn && this.clickElement(btn)) {
        if (this.currentFontSize) {
          this.currentFontSize += (isInc ? 1 : -1);
        }
        return;
      }
      this.sendFontStepShortcut(direction, target, iframe);
      if (this.currentFontSize) {
        this.currentFontSize += (isInc ? 1 : -1);
      }
    },

    /**
     * Alias backward-compatible setFontSize
     */
    setFontSize(sizePt, target = null, iframe = null) {
      return this.changeFontSize(sizePt, target, iframe);
    },

    /**
     * Terapkan Perataan Paragraf Google Docs:
     * - Center: Ctrl+Shift+E (Judul Utama & Judul Bab)
     * - Left: Ctrl+Shift+L (Sub-bab & Entri Daftar Isi)
     * - Justify: Ctrl+Shift+J (Paragraf Isi Rata Kanan-Kiri)
     */
    applyAlignment(align = "justify", target = null, iframe = null) {
      if (this.currentAlign === align) {
        return true;
      }

      const tgt = target || this.getEditorTarget();
      const ifr = iframe || this.getEditorIframe();

      const config = {
        center: {
          key: "E", code: "KeyE", keyCode: 69,
          cmd: "justifyCenter",
          btnSelectors: ["#alignCenter", "[aria-label*='Rata tengah']", "[aria-label*='Center align']", ".docs-icon-align-center"]
        },
        left: {
          key: "L", code: "KeyL", keyCode: 76,
          cmd: "justifyLeft",
          btnSelectors: ["#alignLeft", "[aria-label*='Rata kiri']", "[aria-label*='Left align']", ".docs-icon-align-left"]
        },
        justify: {
          key: "J", code: "KeyJ", keyCode: 74,
          cmd: "justifyFull",
          btnSelectors: ["#alignJustify", "[aria-label*='Rata kanan kiri']", "[aria-label*='Justify']", ".docs-icon-align-justify"]
        }
      }[align] || {
        key: "J", code: "KeyJ", keyCode: 74,
        cmd: "justifyFull",
        btnSelectors: ["#alignJustify", "[aria-label*='Rata kanan kiri']", "[aria-label*='Justify']", ".docs-icon-align-justify"]
      };

      // 1. Coba klik tombol toolbar perataan jika ada
      let clickedToolbarBtn = false;
      try {
        let btn = null;
        for (const sel of config.btnSelectors) {
          btn = document.querySelector(sel);
          if (btn) break;
        }
        if (btn) {
          const isChecked =
            btn.getAttribute("aria-pressed") === "true" ||
            btn.getAttribute("aria-checked") === "true" ||
            btn.classList.contains("goog-toolbar-button-checked") ||
            btn.classList.contains("docs-material-button-checked");
          if (!isChecked) {
            this.clickElement(btn);
            clickedToolbarBtn = true;
          }
        }
      } catch {}

      // 2. Dispatch shortcut Google Docs ke target editor
      if (tgt) {
        try {
          tgt.dispatchEvent(new KeyboardEvent("keydown", {
            key: config.key,
            code: config.code,
            keyCode: config.keyCode,
            which: config.keyCode,
            ctrlKey: true,
            shiftKey: true,
            bubbles: true,
            cancelable: true,
            composed: true
          }));
          tgt.dispatchEvent(new KeyboardEvent("keyup", {
            key: config.key,
            code: config.code,
            keyCode: config.keyCode,
            which: config.keyCode,
            ctrlKey: true,
            shiftKey: true,
            bubbles: true,
            cancelable: true,
            composed: true
          }));
        } catch {}
      }

      if (clickedToolbarBtn) {
        this.focusEditor();
      }
      this.currentAlign = align;
      return true;
    },

    applyJustifyAlignment(target = null, iframe = null) {
      return this.applyAlignment("justify", target, iframe);
    },

    /**
     * Memastikan teks kembali ke standar normal (12 pt, unbold, Justified).
     */
    ensureNormalFont(target = null, iframe = null) {
      this.setBold(false, target, iframe);
      this.applyAlignment("justify", target, iframe);
    },

    /**
     * Menghilangkan popup spellcheck Google Docs jika sempat muncul.
     */
    dismissSpellPopup() {
      try {
        const popups = document.querySelectorAll('.docsSpellWizCheckupSurface, [class*="docsSpellWiz"], [class*="SpellWiz"], .docs-spell-bubble');
        for (const p of popups) {
          const container = p.closest(".docs-bubble, .docs-callout-bubble") || p;
          container.style.display = "none";
          container.style.visibility = "hidden";
          container.style.pointerEvents = "none";
        }
      } catch {}
    },

    /**
     * Terapkan Format Judul Google Docs (Heading 1..6 / Normal Text)
     */
    applyHeading(level = 0, target = null, iframe = null) {
      const tgt = target || this.getEditorTarget();
      if (!tgt) return false;

      const lvl = Math.max(0, Math.min(6, parseInt(level, 10) || 0));
      const keyStr = String(lvl);
      const charCode = 48 + lvl;
      const codeStr = lvl === 0 ? "Digit0" : `Digit${lvl}`;

      try {
        tgt.dispatchEvent(new KeyboardEvent("keydown", {
          key: keyStr,
          code: codeStr,
          keyCode: charCode,
          which: charCode,
          ctrlKey: true,
          altKey: true,
          bubbles: true,
          cancelable: true,
          composed: true
        }));

        tgt.dispatchEvent(new KeyboardEvent("keyup", {
          key: keyStr,
          code: codeStr,
          keyCode: charCode,
          which: charCode,
          ctrlKey: true,
          altKey: true,
          bubbles: true,
          cancelable: true,
          composed: true
        }));

        return true;
      } catch (err) {
        console.warn("[AutoTyper] applyHeading failed:", err);
        return false;
      }
    },

    insertNewline(target = null, iframe = null) {
      let tgt = target;
      let ifr = iframe;
      if (!tgt || !tgt.isConnected) {
        this.focusEditor();
        tgt = this.getEditorTarget();
        ifr = this.getEditorIframe();
      }
      if (!tgt) return false;

      try {
        tgt.dispatchEvent(new KeyboardEvent("keydown", {
          key: "Enter",
          code: "Enter",
          keyCode: 13,
          which: 13,
          bubbles: true,
          cancelable: true,
          composed: true
        }));

        tgt.dispatchEvent(new KeyboardEvent("keypress", {
          key: "Enter",
          code: "Enter",
          charCode: 13,
          keyCode: 13,
          which: 13,
          bubbles: true,
          cancelable: true,
          composed: true
        }));

        let nativeParagraph = false;
        if (ifr && ifr.contentDocument) {
          try {
            nativeParagraph = Boolean(ifr.contentDocument.execCommand("insertParagraph", false));
          } catch {}
        }

        if (!nativeParagraph) {
          tgt.dispatchEvent(new InputEvent("beforeinput", {
            inputType: "insertParagraph",
            bubbles: true,
            cancelable: true,
            composed: true
          }));
          tgt.dispatchEvent(new InputEvent("input", {
            inputType: "insertParagraph",
            bubbles: true,
            cancelable: false,
            composed: true
          }));
        }

        tgt.dispatchEvent(new KeyboardEvent("keyup", {
          key: "Enter",
          code: "Enter",
          keyCode: 13,
          which: 13,
          bubbles: true,
          cancelable: true,
          composed: true
        }));

        return true;
      } catch (e) {
        console.warn("[AutoTyper] insert newline failed:", e);
        return false;
      }
    },

    typeEnter(target = null, iframe = null) {
      return this.insertNewline(target, iframe);
    },

    /**
     * Sisipkan Page Break Google Docs (Ctrl+Enter) agar Bab baru dimulai di halaman baru.
     */
    triggerSingleMenuClick(el) {
      if (!el) return false;
      if (window.GTyipeDocsUiDriver && typeof window.GTyipeDocsUiDriver.clickElement === "function") {
        return window.GTyipeDocsUiDriver.clickElement(el, { singleToggle: true });
      }
      try {
        const rect = el.getBoundingClientRect ? el.getBoundingClientRect() : { left: 0, top: 0, width: 10, height: 10 };
        const opts = {
          bubbles: true,
          cancelable: true,
          view: window,
          clientX: rect.left + Math.max(1, rect.width / 2),
          clientY: rect.top + Math.max(1, rect.height / 2)
        };
        if (typeof PointerEvent !== "undefined") el.dispatchEvent(new PointerEvent("pointerdown", opts));
        el.dispatchEvent(new MouseEvent("mousedown", opts));
        if (typeof PointerEvent !== "undefined") el.dispatchEvent(new PointerEvent("pointerup", opts));
        el.dispatchEvent(new MouseEvent("mouseup", opts));
        el.dispatchEvent(new MouseEvent("click", opts));
        return true;
      } catch {
        return false;
      }
    },

    async insertPageBreak(target = null, iframe = null) {
      let driverAttempted = false;
      // 1. Primary: Gunakan Extester-style Docs UI Driver (menu-path hover/focus/ArrowRight -> omnibox search -> MAIN world)
      if (window.GTyipeDocsUiDriver && typeof window.GTyipeDocsUiDriver.insertPageBreak === "function") {
        driverAttempted = true;
        try {
          const driverRes = await window.GTyipeDocsUiDriver.insertPageBreak();
          if (driverRes && driverRes.success) {
            await new Promise((r) => setTimeout(r, 60));
            this.focusEditor();
            return true;
          }
        } catch {}
      }

      // 1b. Legacy DOM fallback (hanya jika DocsUiDriver belum tersedia agar tidak mengklik menu dua kali)
      // Wajib single-click agar Closure ToolbarMenuButton tidak ter-toggle buka lalu langsung tertutup lagi.
      const insertMenu = !driverAttempted && (document.getElementById("docs-insert-menu") ||
                         document.querySelector("#docs-insert-menu, [aria-label='Insert'], [aria-label='Sisipkan']"));
      if (insertMenu) {
        try {
          this.triggerSingleMenuClick(insertMenu);
          const isMenuItemVisible = (item) => {
            try {
              const st = window.getComputedStyle ? window.getComputedStyle(item) : item.style;
              if (st && (st.display === "none" || st.visibility === "hidden")) return false;
              const r = item.getBoundingClientRect ? item.getBoundingClientRect() : null;
              return !r || r.width > 0 || r.height > 0;
            } catch {
              return true;
            }
          };
          const findMenuItem = (re, filterOpts = {}) => {
            const items = document.querySelectorAll(".goog-menuitem, [role='menuitem'], [role='option']");
            for (const item of items) {
              if (!isMenuItemVisible(item)) continue;
              if (filterOpts.excludeItem && item === filterOpts.excludeItem) continue;
              if (filterOpts.requireLeaf && item.getAttribute?.("aria-haspopup") === "true") continue;
              if (filterOpts.excludeContainer && item.closest?.("[role='menu'], .goog-menu") === filterOpts.excludeContainer) continue;
              const txt = (item.textContent || item.innerText || item.getAttribute("aria-label") || "").trim();
              if (re.test(txt)) return item;
            }
            return null;
          };
          const waitMenu = async (re, maxMs = 600, filterOpts = {}) => {
            const start = Date.now();
            while (Date.now() - start <= maxMs) {
              const m = findMenuItem(re, filterOpts);
              if (m) return m;
              await new Promise((r) => setTimeout(r, 20));
            }
            return null;
          };

          const breakMenu = await waitMenu(/^(?:break|pemisah|batas(?:\s+halaman)?|jeda)\b|\b(?:break|pemisah|batas\s+halaman)\b/i, 600);
          if (breakMenu) {
            const parentMenuContainer = breakMenu.closest?.("[role='menu'], .goog-menu") || null;
            try {
              const rect = breakMenu.getBoundingClientRect ? breakMenu.getBoundingClientRect() : { left: 10, top: 10, width: 40, height: 20 };
              const mOpts = { bubbles: true, cancelable: true, view: window, clientX: rect.left + 10, clientY: rect.top + 8 };
              breakMenu.dispatchEvent(new MouseEvent("mouseenter", mOpts));
              breakMenu.dispatchEvent(new MouseEvent("mouseover", mOpts));
              breakMenu.dispatchEvent(new MouseEvent("mousemove", mOpts));
              const rightOpts = { key: "ArrowRight", code: "ArrowRight", keyCode: 39, which: 39, bubbles: true, cancelable: true };
              breakMenu.dispatchEvent(new KeyboardEvent("keydown", rightOpts));
              breakMenu.dispatchEvent(new KeyboardEvent("keyup", rightOpts));
            } catch {}

            const leafFilter = { excludeItem: breakMenu, requireLeaf: true, excludeContainer: parentMenuContainer };
            let pageBreakItem = await waitMenu(/page\s*break|pemisah\s*halaman|batas\s*halaman|halaman\s*baru/i, 350, leafFilter);
            if (!pageBreakItem) {
              this.triggerSingleMenuClick(breakMenu);
              pageBreakItem = await waitMenu(/page\s*break|pemisah\s*halaman|batas\s*halaman|halaman\s*baru/i, 400, leafFilter);
            }
            if (pageBreakItem) {
              this.triggerSingleMenuClick(pageBreakItem);
              await new Promise((r) => setTimeout(r, 60));
              this.focusEditor();
              return true;
            }
          }
          // Tutup menu Sisipkan jika item tidak ditemukan agar tidak memblokir toolbar Docs
          try {
            const escOpts = { key: "Escape", code: "Escape", keyCode: 27, which: 27, bubbles: true, cancelable: true };
            insertMenu.dispatchEvent(new KeyboardEvent("keydown", escOpts));
            document.dispatchEvent(new KeyboardEvent("keydown", escOpts));
          } catch {}
          await new Promise((r) => setTimeout(r, 20));
        } catch {}
      }

      // 2. Fallback: Dispatch single Ctrl+Enter jika menu native tidak tersedia
      let tgt = target;
      let ifr = iframe;
      if (!tgt || !tgt.isConnected) {
        this.focusEditor();
        tgt = this.getEditorTarget();
        ifr = this.getEditorIframe();
      }
      const dispatchTarget = tgt || ifr?.contentDocument?.body || ifr?.contentDocument;
      if (!dispatchTarget) return false;

      const opts = {
        key: "Enter",
        code: "Enter",
        keyCode: 13,
        which: 13,
        ctrlKey: true,
        bubbles: true,
        cancelable: true,
        composed: true
      };
      try {
        dispatchTarget.dispatchEvent(new KeyboardEvent("keydown", opts));
        dispatchTarget.dispatchEvent(new KeyboardEvent("keyup", opts));
        return true;
      } catch {
        return false;
      }
    },

    /**
     * Memasukkan Indentasi 1x Tab Resmi Skripsi (~1.27 cm / 0.5 inci).
     * Mengeksekusi penekanan tombol Tab asli Docs dan input \t tanpa spasi berlebih.
     */
    insertTab(target = null, iframe = null) {
      let tgt = target;
      let ifr = iframe;
      if (!tgt || !tgt.isConnected) {
        this.focusEditor();
        tgt = this.getEditorTarget();
        ifr = this.getEditorIframe();
      }
      if (!tgt) return false;

      try {
        tgt.dispatchEvent(new KeyboardEvent("keydown", {
          key: "Tab",
          code: "Tab",
          keyCode: 9,
          which: 9,
          bubbles: true,
          cancelable: true,
          composed: true
        }));

        let nativeTab = false;
        if (ifr && ifr.contentDocument) {
          try {
            nativeTab = Boolean(ifr.contentDocument.execCommand("insertText", false, "\t"));
          } catch {}
        }

        if (!nativeTab) {
          tgt.dispatchEvent(new InputEvent("beforeinput", {
            inputType: "insertText",
            data: "\t",
            bubbles: true,
            cancelable: true,
            composed: true
          }));
          tgt.dispatchEvent(new InputEvent("input", {
            inputType: "insertText",
            data: "\t",
            bubbles: true,
            cancelable: false,
            composed: true
          }));
        }

        tgt.dispatchEvent(new KeyboardEvent("keyup", {
          key: "Tab",
          code: "Tab",
          keyCode: 9,
          which: 9,
          bubbles: true,
          cancelable: true,
          composed: true
        }));

        return true;
      } catch (err) {
        console.warn("[AutoTyper] insertTab failed:", err);
        return false;
      }
    },

    /**
     * Mengetikkan teks secara instan ke Google Docs (Langsung Jadi).
     * Memancarkan seluruh sequence keyboard asli Docs (keydown, keypress, beforeinput, input, keyup)
     * secara synchronous murni tanpa per-character setTimeout sehingga seluruh alinea
     * muncul secara instan dalam 1 render frame.
     */
    resolveKeyDescriptor(ch) {
      const charCode = ch.charCodeAt(0);
      if (charCode >= 65 && charCode <= 90) {
        return { code: "Key" + ch, keyCode: charCode, shiftKey: true, charCode };
      }
      if (charCode >= 97 && charCode <= 122) {
        return { code: "Key" + ch.toUpperCase(), keyCode: charCode - 32, shiftKey: false, charCode };
      }
      if (charCode >= 48 && charCode <= 57) {
        return { code: "Digit" + ch, keyCode: charCode, shiftKey: false, charCode };
      }
      if (charCode === 32 || charCode === 160) {
        return { code: "Space", keyCode: 32, shiftKey: false, charCode: 32 };
      }
      const punctuationMap = {
        ".": { code: "Period", keyCode: 190, shiftKey: false },
        ">": { code: "Period", keyCode: 190, shiftKey: true },
        ",": { code: "Comma", keyCode: 188, shiftKey: false },
        "<": { code: "Comma", keyCode: 188, shiftKey: true },
        "-": { code: "Minus", keyCode: 189, shiftKey: false },
        "_": { code: "Minus", keyCode: 189, shiftKey: true },
        "=": { code: "Equal", keyCode: 187, shiftKey: false },
        "+": { code: "Equal", keyCode: 187, shiftKey: true },
        "/": { code: "Slash", keyCode: 191, shiftKey: false },
        "?": { code: "Slash", keyCode: 191, shiftKey: true },
        ";": { code: "Semicolon", keyCode: 186, shiftKey: false },
        ":": { code: "Semicolon", keyCode: 186, shiftKey: true },
        "'": { code: "Quote", keyCode: 222, shiftKey: false },
        '"': { code: "Quote", keyCode: 222, shiftKey: true },
        "[": { code: "BracketLeft", keyCode: 219, shiftKey: false },
        "{": { code: "BracketLeft", keyCode: 219, shiftKey: true },
        "]": { code: "BracketRight", keyCode: 221, shiftKey: false },
        "}": { code: "BracketRight", keyCode: 221, shiftKey: true },
        "\\": { code: "Backslash", keyCode: 220, shiftKey: false },
        "|": { code: "Backslash", keyCode: 220, shiftKey: true },
        "`": { code: "Backquote", keyCode: 192, shiftKey: false },
        "~": { code: "Backquote", keyCode: 192, shiftKey: true },
        "!": { code: "Digit1", keyCode: 49, shiftKey: true },
        "@": { code: "Digit2", keyCode: 50, shiftKey: true },
        "#": { code: "Digit3", keyCode: 51, shiftKey: true },
        "$": { code: "Digit4", keyCode: 52, shiftKey: true },
        "%": { code: "Digit5", keyCode: 53, shiftKey: true },
        "^": { code: "Digit6", keyCode: 54, shiftKey: true },
        "&": { code: "Digit7", keyCode: 55, shiftKey: true },
        "*": { code: "Digit8", keyCode: 56, shiftKey: true },
        "(": { code: "Digit9", keyCode: 57, shiftKey: true },
        ")": { code: "Digit0", keyCode: 48, shiftKey: true }
      };
      const mapped = punctuationMap[ch];
      if (mapped) {
        return { ...mapped, charCode };
      }
      // Fallback aman untuk karakter non-ASCII: keyCode 229 (Process/IME), hindari 33..46
      return { code: "", keyCode: 229, shiftKey: false, charCode };
    },

    async typeText(text, target = null, iframe = null) {
      if (!text || typeof text !== "string") return true;

      let tgt = target;
      let ifr = iframe;
      if (!tgt || !tgt.isConnected) {
        this.focusEditor();
        tgt = this.getEditorTarget();
        ifr = this.getEditorIframe();
      }

      const chars = Array.from(text);
      let ifrDoc = ifr && ifr.contentDocument ? ifr.contentDocument : null;
      for (let c = 0; c < chars.length; c++) {
        if (this.abortRequested) break;
        const ch = chars[c];
        if (ch === "\n" || ch === "\r" || ch === "\t") {
          this.insertChar(ch, tgt, ifr);
        } else {
          const res = this.insertCharFast(ch, tgt, ifrDoc);
          if (res && res.refreshed) {
            tgt = res.tgt || tgt;
            ifr = this.getEditorIframe() || ifr;
            ifrDoc = res.ifrDoc || ifrDoc;
          }
        }
        // Beri napas event loop tiap 120 karakter dan pulihkan selection iframe jika di-flush Kix
        if (c > 0 && c % 120 === 0 && c + 1 < chars.length) {
          await new Promise((r) => setTimeout(r, 0));
          if (!tgt || !tgt.isConnected || ifrDoc?.getSelection?.()?.rangeCount === 0) {
            this.focusEditor();
            tgt = this.getEditorTarget();
            ifr = this.getEditorIframe();
            ifrDoc = ifr && ifr.contentDocument ? ifr.contentDocument : null;
          }
        }
      }
      return true;
    },

    insertCharFast(ch, tgt, ifrDoc) {
      if (!tgt) return false;
      try {
        const kd = this.resolveKeyDescriptor(ch);
        let activeTgt = tgt;
        let activeIfrDoc = ifrDoc;
        let refreshed = false;

        activeTgt.dispatchEvent(new KeyboardEvent("keydown", { key: ch, code: kd.code, keyCode: kd.keyCode, which: kd.keyCode, shiftKey: kd.shiftKey, bubbles: true, cancelable: true, composed: true }));
        activeTgt.dispatchEvent(new KeyboardEvent("keypress", { key: ch, code: kd.code, charCode: kd.charCode, keyCode: kd.charCode, which: kd.charCode, shiftKey: kd.shiftKey, bubbles: true, cancelable: true, composed: true }));

        let nativeInserted = false;
        if (activeIfrDoc) {
          try { nativeInserted = Boolean(activeIfrDoc.execCommand("insertText", false, ch)); } catch {}
          if (!nativeInserted) {
            this.focusEditor();
            activeTgt = this.getEditorTarget() || activeTgt;
            activeIfrDoc = this.getEditorIframe()?.contentDocument || activeIfrDoc;
            refreshed = true;
            try { nativeInserted = Boolean(activeIfrDoc?.execCommand("insertText", false, ch)); } catch {}
          }
        }
        if (!nativeInserted) {
          activeTgt.dispatchEvent(new InputEvent("beforeinput", { inputType: "insertText", data: ch, bubbles: true, cancelable: true, composed: true }));
          activeTgt.dispatchEvent(new InputEvent("input", { inputType: "insertText", data: ch, bubbles: true, cancelable: false, composed: true }));
        }
        activeTgt.dispatchEvent(new KeyboardEvent("keyup", { key: ch, code: kd.code, keyCode: kd.keyCode, which: kd.keyCode, shiftKey: kd.shiftKey, bubbles: true, cancelable: true, composed: true }));
        return refreshed ? { ok: true, refreshed: true, tgt: activeTgt, ifrDoc: activeIfrDoc } : true;
      } catch (err) {
        console.warn("[AutoTyper] insertCharFast failed:", err);
        return false;
      }
    },

    insertChar(ch, target = null, iframe = null) {
      if (ch === "\n" || ch === "\r") {
        return this.insertNewline(target, iframe);
      }
      if (ch === "\t") {
        return this.insertTab(target, iframe);
      }
      const tgt = target || this.getEditorTarget();
      const ifr = iframe || this.getEditorIframe();
      const ifrDoc = ifr && ifr.contentDocument ? ifr.contentDocument : null;
      return Boolean(this.insertCharFast(ch, tgt, ifrDoc));
    },

    isChapterHeadingText(text) {
      if (!text || typeof text !== "string") return false;
      const t = text.trim();
      if (t.length === 0 || t.length > 90) return false;
      if (!/^BAB\s+(?:[IVXLCDM]+|\d+)(?:\s*[:\-]?\s*.*)?$/i.test(t)) return false;
      if (/\.\s*$/.test(t) && !/^BAB\s+(?:[IVXLCDM]+|\d+)\.$/i.test(t)) return false;
      if (/\b(?:ini|itu|adalah|merupakan|membahas|menjelaskan|berisi|menguraikan|memaparkan|bertujuan|akan|dapat|yang|dalam|pada|untuk|dengan|dari|oleh)\b/.test(t)) {
        return false;
      }
      return true;
    },

    /**
     * Memeriksa apakah suatu baris merupakan judul akademik (Bab, Sub-bab, atau Judul Utama).
     */
    isHeadingLine(line) {
      if (!line || typeof line !== "string") return false;
      const trimmed = line.trim();
      if (trimmed.length === 0) return false;

      // Tag eksplisit jika ada
      if (/^\[(?:JUDUL_\d|H\d|JUDUL_DOKUMEN|TITLE|JUDUL_UTAMA|SUBJUDUL)\]/i.test(trimmed)) {
        return true;
      }

      // Bab: BAB 1, BAB 2, BAB I, BAB II (hanya judul bab, bukan kalimat paragraf)
      if (this.isChapterHeadingText(trimmed)) {
        return true;
      }

      // Bagian Utama Dokumen: DAFTAR ISI, DAFTAR PUSTAKA, dsb.
      if (/^(?:DAFTAR\s+ISI|DAFTAR\s+PUSTAKA|KATA\s+PENGANTAR|ABSTRAK|RINGKASAN|DAFTAR\s+TABEL|DAFTAR\s+GAMBAR|LAMPIRAN)$/i.test(trimmed)) {
        return true;
      }

      // Sub-bab desimal: 1.1 Latar Belakang, 2.1 bla bla
      if (/^\d+\.\d+\.?\s+[A-Z]/.test(trimmed)) {
        return true;
      }

      // Sub-sub-bab desimal: 1.1.1 Identifikasi Masalah
      if (/^\d+\.\d+\.\d+\.?\s+[A-Z]/.test(trimmed)) {
        return true;
      }

      // Poin sub-bab abjad tunggal: a. Faktor Internal, b. Faktor Eksternal
      if (/^[a-z]\.\s+[A-Z]/.test(trimmed)) {
        return true;
      }

      // Judul Dokumen Utama: Baris huruf kapital semua tanpa titik di akhir, panjang >= 15 karakter
      if (/^[A-Z0-9\s,:()\-'"\/]{15,}$/.test(trimmed) && !/[a-z]/.test(trimmed) && !/\.\s*$/.test(trimmed)) {
        return true;
      }

      return false;
    },

    /**
     * Memecah draf menjadi unit-unit penulisan mandiri.
     * Setiap Judul (Dokumen, Bab, Sub-bab) dan setiap Alinea Paragraf
     * diisolasi menjadi entitas tersendiri, menjamin indentasi 1x Tab
     * dan format tipografi selalu 100% konsisten.
     */
    isPipeTableRow(line) {
      if (!line || typeof line !== "string" || !line.includes("|")) return false;
      const t = line.trim();
      if (/^\|.*\|$/.test(t)) return true;
      if (t.length > 260) return false;
      const cells = t.split("|").map((c) => c.trim());
      return cells.length >= 2 && cells.filter(Boolean).length >= 2;
    },

    parseMarkdownTable(block) {
      if (!block || typeof block !== "string" || !block.includes("|")) return null;
      const lines = block.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      if (lines.length < 2 || !lines.every((l) => this.isPipeTableRow(l))) return null;
      const splitCells = (rowLine) => rowLine.replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());
      const isSep = (cells) => cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c));
      const firstCells = splitCells(lines[0]);
      const secondCells = splitCells(lines[1]);
      const hasHeaderSep = isSep(secondCells);
      const rawHeaders = firstCells;
      const dataLines = hasHeaderSep ? lines.slice(2) : lines.slice(1);
      const rawData = dataLines.map(splitCells).filter((r) => r.length > 0 && !isSep(r));
      const cols = Math.min(12, Math.max(rawHeaders?.length || 0, ...rawData.map((r) => r.length), 1));
      const headers = rawHeaders ? rawHeaders.slice(0, cols) : undefined;
      const maxDataRows = headers ? 19 : 20;
      const data = rawData.slice(0, maxDataRows).map((r) => r.slice(0, cols));
      const rows = Math.min(20, (headers ? 1 : 0) + data.length);
      if (rows < 1 || cols < 1) return null;
      return { rows, cols, headers, data };
    },

    splitIntoParagraphs(text) {
      if (!text || typeof text !== "string") return [];
      const lines = text.split(/\r?\n/);
      const paragraphs = [];
      let currentBody = [];
      let currentTable = [];

      const flushBody = () => {
        if (currentBody.length > 0) {
          const bodyStr = currentBody.join(" ").trim();
          if (bodyStr.length > 0) paragraphs.push(bodyStr);
          currentBody = [];
        }
      };
      const flushTable = () => {
        if (currentTable.length > 0) {
          paragraphs.push(currentTable.join("\n"));
          currentTable = [];
        }
      };

      for (let i = 0; i < lines.length; i++) {
        let line = lines[i].trim();
        if (!line) {
          flushTable();
          flushBody();
          continue;
        }
        const isOuterPiped = /^\|.*\|$/.test(line);
        const nextLine = i + 1 < lines.length ? lines[i + 1].trim() : "";
        if (isOuterPiped || (this.isPipeTableRow(line) && (currentTable.length > 0 || this.isPipeTableRow(nextLine)))) {
          flushBody();
          currentTable.push(line);
          continue;
        }
        flushTable();

        // Gabungkan baris "BAB I" / "BAB II" yang terpisah dari judul bab kapital pada baris berikutnya
        if (/^BAB\s+(?:[IVXLCDM]+|\d+)\.?$/i.test(line)) {
          let nextIdx = i + 1;
          while (nextIdx < lines.length && !lines[nextIdx].trim()) {
            nextIdx++;
          }
          if (nextIdx < lines.length) {
            const candidate = lines[nextIdx].trim();
            if (
              candidate.length > 0 &&
              candidate.length <= 70 &&
              /^[A-Z0-9\s,:()\-&\/]+$/.test(candidate) &&
              !/[a-z]/.test(candidate) &&
              !/^BAB\s+/i.test(candidate)
            ) {
              line = `${line} ${candidate}`;
              i = nextIdx;
            }
          }
        }

        const isHeading = this.isHeadingLine(line);
        const isToc = this.isTableOfContentsLine(line);

        if (isHeading || isToc) {
          flushBody();
          paragraphs.push(line);
        } else {
          currentBody.push(line);
        }
      }
        flushTable();
        flushBody();
        return paragraphs;
    },

    /**
     * Deteksi apakah baris merupakan bagian dari Daftar Isi (Table of Contents).
     * Baris Daftar Isi DILARANG diberi indentasi Tab alinea!
     */
    isTableOfContentsLine(rawLine) {
      if (!rawLine || typeof rawLine !== "string") return false;
      if (rawLine.includes("\n") || rawLine.includes("|")) return false;
      const trimmed = rawLine.trim();

      // Mengandung titik-titik pemimpin (dot leaders, e.g. "...", ".......")
      if (/\.{2,}/.test(trimmed)) return true;

      // Diakhiri nomor halaman setelah titik/spasi (e.g. "... 1", "... ii", "... 25")
      if (/(?:\.|\s)+\s*(?:[ivxlcdm]+|\d+)\s*$/i.test(trimmed)) return true;

      // Header Daftar Isi itu sendiri
      if (/^\[?(?:JUDUL_1|H1)?\]?\s*DAFTAR\s+ISI/i.test(trimmed)) return true;

      return false;
    },

    /**
     * Menganalisis tingkat judul, ukuran font, perataan, dan status tebal (bold).
     * Standar Resmi:
     * - Judul Utama Dokumen: 16 pt, BOLD, Center
     * - Judul Bab / Bagian Utama (BAB 1, DAFTAR ISI): 14 pt, BOLD, Center
     * - Sub-judul (1.1, 1.2): 12 pt, BOLD, Left
     * - Sub-sub-judul (1.1.1): 12 pt, BOLD, Left
     * - Seluruh Teks Isi Paragraf: 12 pt, NORMAL (unbold), Justify
     */
    parseLineHeading(rawLine) {
      if (!rawLine || typeof rawLine !== "string") {
        return { level: 0, text: "", isHeading: false, fontSize: 12, isBold: false, align: "justify" };
      }

      let text = rawLine.trim();

      // Deteksi tag eksplisit
      const isExplicitDocTitle = /^\[(?:JUDUL_DOKUMEN|TITLE|JUDUL_UTAMA)\]/i.test(text);
      const isExplicitBab = /^\[(?:JUDUL_1|H1)\]/i.test(text);
      const isExplicitSub = /^\[(?:JUDUL_2|H2|SUBJUDUL)\]/i.test(text);
      const isExplicitSubSub = /^\[(?:JUDUL_3|H3|JUDUL_4|H4)\]/i.test(text);

      text = text.replace(/^\[(?:JUDUL_\d|H\d|JUDUL_DOKUMEN|TITLE|JUDUL_UTAMA|SUBJUDUL)\]\s*/i, "").trim();

      // 1. Judul Utama Dokumen: 16 pt, BOLD, Center
      if (
        isExplicitDocTitle ||
        (/^BAB\s+/i.test(text) === false &&
         /^[A-Z0-9\s,:()\-'"\/]{15,}$/.test(text) &&
         !/[a-z]/.test(text) &&
         !/\.\s*$/.test(text))
      ) {
        return { level: 1, isDocTitle: true, isHeading: true, fontSize: 16, isBold: true, align: "center", text };
      }

      // 2. Judul Bab / Bagian Utama (BAB 1, DAFTAR ISI, DAFTAR PUSTAKA): 14 pt, BOLD, Center
      if (
        isExplicitBab ||
        this.isChapterHeadingText(text) ||
        /^(?:DAFTAR\s+ISI|DAFTAR\s+PUSTAKA|KATA\s+PENGANTAR|ABSTRAK|RINGKASAN|DAFTAR\s+TABEL|DAFTAR\s+GAMBAR|LAMPIRAN)$/i.test(text)
      ) {
        return { level: 1, isDocTitle: false, isHeading: true, fontSize: 14, isBold: true, align: "center", text };
      }

      // 3. Sub-judul desimal (1.1 Latar Belakang): 12 pt, BOLD, Left
      if (isExplicitSub || /^\d+\.\d+\.?\s+[A-Z]/.test(text)) {
        return { level: 2, isHeading: true, fontSize: 12, isBold: true, align: "left", text };
      }

      // 4. Sub-sub-judul (1.1.1): 12 pt, BOLD, Left
      if (isExplicitSubSub || /^\d+\.\d+\.\d+\.?\s+[A-Z]/.test(text) || /^[a-z]\.\s+[A-Z]/.test(text)) {
        return { level: 3, isHeading: true, fontSize: 12, isBold: true, align: "left", text };
      }

      // 5. Paragraf biasa / isi dokumen (12 pt, NORMAL / UNBOLD, Justify)
      return { level: 0, text, isHeading: false, fontSize: 12, isBold: false, align: "justify" };
    },

    isHeaderOrFooterNode(el) {
      if (!el || typeof el.closest !== "function") return false;
      try {
        return Boolean(
          el.closest(
            ".kix-page-header, .kix-page-footer, .kix-header-footer, .docs-headerfooter-bar, .kix-header-footer-bar, .appsKixClientUiWizHeaderFooterSurfaceDescription, [class*='HeaderFooterSurface'], [class*='headerFooterSurface']"
          )
        );
      } catch {
        return false;
      }
    },

    queryBodyTextNodes(selector) {
      return Array.from(document.querySelectorAll(selector)).filter((el) => !this.isHeaderOrFooterNode(el));
    },

    hasExistingDocumentContent() {
      if (this.hasTypedAnyContentInSession) return true;
      const domNodes = this.queryBodyTextNodes(".kix-lineview-text-block, .kix-paragraphrenderer");
      for (const n of domNodes) {
        if ((n.textContent || "").replace(/\u00A0|\u200B/g, "").trim().length > 0) {
          return true;
        }
      }
      // Google Docs Canvas mode renders lines inside SVG/canvas aria-label elements
      const canvasLabels = this.queryBodyTextNodes(".kix-canvas-tile-content [aria-label], .kix-page-content-wrapper [aria-label]");
      for (const el of canvasLabels) {
        const lbl = (el.getAttribute?.("aria-label") || "").replace(/\u00A0|\u200B/g, "").trim();
        if (lbl.length > 2) return true;
      }
      if (document.querySelectorAll(".kix-page, .kix-page-paginated").length > 1) return true;
      return false;
    },

    isCursorOnEmptyTrailingPage() {
      const pages = Array.from(document.querySelectorAll(".kix-page, .kix-page-paginated"));
      if (pages.length === 0) return false;
      // Google Docs Canvas mode leaves .kix-page textContent empty on all pages;
      // only trust empty-trailing check if at least one page exposes DOM text.
      const hasAnyPageDomText = pages.some((p) => (p.textContent || "").replace(/\u00A0|\u200B/g, "").trim().length > 0);
      if (!hasAnyPageDomText) return false;
      const lastPage = pages[pages.length - 1];
      const txt = (lastPage.textContent || "").replace(/\u00A0|\u200B/g, "").trim();
      return txt.length === 0;
    },

    shouldInsertChapterPageBreak(ctx, index, hInfo, block, isTocLine) {
      if (ctx.lastInsertedWasPageBreak) return false;
      const isTocHeader = Boolean(/^DAFTAR\s+ISI/i.test(block));
      if (isTocLine && !isTocHeader) return false;
      const isChapterHeading = Boolean(
        isTocHeader || (hInfo && hInfo.isHeading && hInfo.level === 1 && !hInfo.isDocTitle)
      );
      if (!isChapterHeading) return false;
      if (index === 0) {
        return Boolean(ctx.hasExistingDocContent && !ctx.cursorOnEmptyTrailingPage);
      }
      return Boolean(!ctx.prevWasDocTitle && ctx.hasContentSinceBreak);
    },

    /**
     * PROTOKOL UTAMA: Langsung Selesai Satu Draf (Instant Whole Draft)
     * Mengintegrasikan:
     * - Ukuran font: Judul Utama (16 pt bold, Center), Bab (14 pt bold, Center), Sub-judul (12 pt bold, Left), Isi (12 pt normal, Justify)
     * - Indentasi 1x Tab (~1.27 cm) di setiap awal paragraf baru
     * - Format Rata Kanan-Kiri (Justify)
     * - Daftar Isi bebas tab
     * - Bebas popup spellcheck
     * - Resilient terhadap batas halaman (anti-cutoff)
     */
    async typeDraft(rawText, options = {}) {
      if (!rawText || rawText.length === 0) {
        if (options.onComplete) options.onComplete();
        return true;
      }

      this.isTyping = true;
      this.isPaused = false;
      this.pauseRequested = false;
      this.abortRequested = false;

      try {
        if (document.activeElement && typeof document.activeElement.blur === "function") {
          document.activeElement.blur();
        }

        this.focusEditor();
        if (CursorNavigator && typeof CursorNavigator.exitHeaderFooterIfActive === "function") {
          await CursorNavigator.exitHeaderFooterIfActive();
        }

        let target = this.getEditorTarget();
        let iframe = this.getEditorIframe();
        if (!target) {
          this.isTyping = false;
          if (options.onError) options.onError("Target editor Google Docs tidak ditemukan.");
          return false;
        }

        const cleanText = this.cleanMarkdownForDocs(rawText);
        const paragraphs = this.splitIntoParagraphs(cleanText);
        const total = paragraphs.length;

        if (total === 0) {
          this.isTyping = false;
          if (options.onComplete) options.onComplete();
          return true;
        }

        const hasExistingDocContent = this.hasExistingDocumentContent();
        const cursorOnEmptyTrailingPage = this.isCursorOnEmptyTrailingPage();

        // SMART POSITIONING PROTOCOL:
        if (options.targetSection && CursorNavigator) {
          await CursorNavigator.moveToSection(options.targetSection);
        } else if (options.targetPosition === "end" || options.isContinuation || options.targetPosition !== "cursor") {
          if (CursorNavigator) {
            await CursorNavigator.ensureContinuationPosition();
          }
        }

        target = this.getEditorTarget();
        iframe = this.getEditorIframe();

        // Standarisasi awal naskah: Kalibrasi ke 12pt, unbold, dan Rata Kanan-Kiri (Justify)
        await this.calibrateTo12(target, iframe);

        // Inisialisasi konteks pengetikan draf untuk mendukung jeda & lanjutkan (pause/resume)
        this.currentDraftContext = {
          paragraphs,
          currentIndex: 0,
          inTocBlock: false,
          hasExistingDocContent,
          cursorOnEmptyTrailingPage,
          lastInsertedWasPageBreak: false,
          hasContentSinceBreak: false,
          prevWasDocTitle: false,
          options
        };

        return await this.runDraftLoop(this.currentDraftContext);
      } catch (err) {
        this.isTyping = false;
        this.isPaused = false;
        this.currentDraftContext = null;
        if (options.onError) options.onError(err?.message || String(err));
        return false;
      }
    },

    /**
     * Loop pengetikan alinea yang dapat dijeda (pause) dan dilanjutkan (resume) secara mulus.
     */
    async runDraftLoop(ctx) {
      if (!ctx || !Array.isArray(ctx.paragraphs)) return false;

      const paragraphs = ctx.paragraphs;
      const total = paragraphs.length;
      const options = ctx.options || {};
      const { onProgress, onComplete, onPause, onCancel, onError } = options;

      let target = this.getEditorTarget();
      let iframe = this.getEditorIframe();
      this.dismissSpellPopup();

      for (let i = ctx.currentIndex; i < total; i++) {
        // 1. Cek pembatalan total
        if (this.abortRequested) {
          this.isTyping = false;
          this.isPaused = false;
          this.abortRequested = false;
          this.currentDraftContext = null;
          if (onCancel) onCancel();
          return false;
        }

        // 2. Cek permintaan jeda pengetikan (Pause)
        if (this.pauseRequested) {
          this.isPaused = true;
          this.pauseRequested = false;
          ctx.currentIndex = i; // simpan alinea yang belum diketik
          const percent = Math.round((i / total) * 100);
          if (onPause) {
            onPause({
              current: i,
              total,
              percent,
              paragraphIndex: i,
              totalParagraphs: total
            });
          }
          return false;
        }

        // Re-focus hanya jika target terdetach atau selection iframe kosong agar tidak mereset caret Kix berulang kali
        const hasEmptyIfrSel = iframe?.contentDocument?.getSelection?.()?.rangeCount === 0;
        if (!target || !target.isConnected || hasEmptyIfrSel) {
          this.focusEditor();
          target = this.getEditorTarget();
          iframe = this.getEditorIframe();
        }

        const block = paragraphs[i].trim();
        if (!block) {
          ctx.currentIndex = i + 1;
          continue;
        }

        // Deteksi status blok Daftar Isi
        if (/^DAFTAR\s+ISI/i.test(block)) {
          ctx.inTocBlock = true;
        } else if (ctx.inTocBlock && /^BAB\s+(?:[IVXLCDM]+|\d+)/i.test(block)) {
          ctx.inTocBlock = false;
        }

        const tableSpec = this.parseMarkdownTable(block);
        const hInfo = this.parseLineHeading(block);
        const isTocLine = !tableSpec && (ctx.inTocBlock || this.isTableOfContentsLine(block));

        if (this.shouldInsertChapterPageBreak(ctx, i, hInfo, block, isTocLine)) {
          await this.insertPageBreak(target, iframe);
          ctx.lastInsertedWasPageBreak = true;
          ctx.hasContentSinceBreak = false;
          this.focusEditor();
          target = this.getEditorTarget();
          iframe = this.getEditorIframe();
        }

        if (tableSpec && window.GTyipeStructureInserter?.insertTable) {
          await this.changeFontSize(12, target, iframe);
          await this.setBold(false, target, iframe);
          this.applyAlignment("left", target, iframe);
          await window.GTyipeStructureInserter.insertTable(tableSpec);
          this.insertNewline(target, iframe);
          await this.changeFontSize(12, target, iframe);
          this.applyAlignment("justify", target, iframe);
        } else if (hInfo.isHeading && !isTocLine) {
          // ========================================================
          // EKSEKUSI FORMAT JUDUL (HEADINGS):
          // - Judul Dokumen Utama: 16 pt, BOLD, Center + 1 BARIS KOSONG PEMISAH
          // - Judul Bab (BAB 1 / KATA PENGANTAR): 14 pt, BOLD, Center + 1 BARIS KOSONG PEMISAH
          // - Sub-judul (1.1): 12 pt, BOLD, Left + 1 BARIS KOSONG PEMISAH
          // - Sub-sub-judul (1.1.1): 12 pt, BOLD, Left + 1 BARIS KOSONG PEMISAH
          // ATURAN MUTLAK: DILARANG MENYATU DENGAN TEKS DI SEKITARNYA!
          // ========================================================
          await this.changeFontSize(hInfo.fontSize, target, iframe);
          await this.setBold(true, target, iframe);
          this.applyAlignment(hInfo.align || "center", target, iframe);

          // Ketik teks judul ke Google Docs
          await this.typeText(hInfo.text, target, iframe);

          // Selesaikan baris judul (Enter 1)
          this.insertNewline(target, iframe);

          // WAJIB: Masukkan 1 baris kosong pemisah (Enter 2)
          // Menjamin Judul Utama, Judul Bab, dan Sub-bab TIDAK PERNAH MENYATU dengan teks di bawahnya!
          this.insertNewline(target, iframe);

          // Kembalikan ke standar teks isi (12 pt, unbold, Justified)
          await this.changeFontSize(12, target, iframe);
          await this.setBold(false, target, iframe);
          this.applyAlignment("justify", target, iframe);
        } else if (isTocLine) {
          // ========================================================
          // EKSEKUSI BARIS DAFTAR ISI (TABLE OF CONTENTS)
          // Header Daftar Isi: 14 pt BOLD, Center
          // Baris entri daftar isi: 12 pt NORMAL, Left, BEBAS TAB!
          // ========================================================
          const isTocHeader = /^DAFTAR\s+ISI/i.test(block);
          if (isTocHeader) {
            await this.changeFontSize(14, target, iframe);
            await this.setBold(true, target, iframe);
            this.applyAlignment("center", target, iframe);
          } else {
            await this.changeFontSize(12, target, iframe);
            await this.setBold(false, target, iframe);
            this.applyAlignment("left", target, iframe);
          }

          const cleanTocText = block.replace(/^\[(?:JUDUL_\d|H\d)\]\s*/i, "").trim();
          await this.typeText(cleanTocText, target, iframe);

          this.insertNewline(target, iframe);
          if (isTocHeader) {
            this.insertNewline(target, iframe);
          }

          // Kembalikan ke standar teks isi jika selesai baris TOC
          await this.changeFontSize(12, target, iframe);
          await this.setBold(false, target, iframe);
          this.applyAlignment("justify", target, iframe);
        } else {
          // ========================================================
          // EKSEKUSI PARAGRAF BIASA / ISI DOKUMEN:
          // - Ukuran font: 12 pt
          // - Format font: NORMAL (unbold)
          // - Format alinea: RATA KANAN-KIRI (Justify)
          // - Indentasi: WAJIB 1x TAB (~1.27 cm) di awal kalimat pertama
          // ========================================================
          await this.changeFontSize(12, target, iframe);
          await this.setBold(false, target, iframe);
          this.applyAlignment("justify", target, iframe);

          const isList = /^[-*•]\s+/.test(block) || /^\d+\.\s+/.test(block);
          let textToType = block;

          if (textToType.startsWith("\t")) {
            textToType = textToType.replace(/^\t+/, "");
          }

          // WAJIB 1x Tab pada awal paragraf baru jika bukan daftar poin
          if (!isList && textToType.length > 0) {
            this.insertTab(target, iframe);
          }

          // Ketik teks alinea menggunakan sequence event keyboard asli Docs
          await this.typeText(textToType, target, iframe);

          this.insertNewline(target, iframe);

          // Jika blok berikutnya adalah Sub-bab baru:
          // Tambahkan 1 baris kosong pemisah agar sub-bab TIDAK PERNAH MENYATU dengan teks paragraf sebelumnya!
          // Untuk Bab level 1 baru, pemisahan halaman ditangani via Page Break sebelum bab baru dimulai.
          if (i + 1 < total) {
            const nextBlock = paragraphs[i + 1].trim();
            const nextHInfo = this.parseLineHeading(nextBlock);
            const isNextChapter = nextHInfo.isHeading && nextHInfo.level === 1 && !nextHInfo.isDocTitle;
            if (nextHInfo.isHeading && !this.isTableOfContentsLine(nextBlock) && !isNextChapter) {
              this.insertNewline(target, iframe);
            }
          }
        }

        ctx.lastInsertedWasPageBreak = false;
        ctx.hasContentSinceBreak = true;
        this.hasTypedAnyContentInSession = true;
        ctx.prevWasDocTitle = Boolean(hInfo.isHeading && hInfo.isDocTitle);
        ctx.currentIndex = i + 1;
        const percent = Math.round(((i + 1) / total) * 100);
        if (onProgress) {
          onProgress({
            current: i + 1,
            total,
            percent,
            paragraphIndex: i + 1,
            totalParagraphs: total
          });
        }

        // Yield event loop singkat antar alinea agar Kix reconciler & Google Drive save flush bersih
        if (i + 1 < total) {
          await new Promise((res) => setTimeout(res, 2));
        }
      }

      this.isTyping = false;
      this.isPaused = false;
      this.pauseRequested = false;
      this.currentDraftContext = null;
      if (onComplete) onComplete();
      return true;
    },

    /**
     * Hentikan sementara (Pause) pengetikan draf.
     */
    pause() {
      if (this.isTyping && !this.isPaused) {
        this.pauseRequested = true;
        return true;
      }
      return false;
    },

    /**
     * Lanjutkan kembali (Resume) pengetikan draf dari posisi terakhir.
     */
    resume() {
      if (this.isTyping && this.isPaused && this.currentDraftContext) {
        this.isPaused = false;
        this.pauseRequested = false;
        const ctx = this.currentDraftContext;
        if (ctx.options && typeof ctx.options.onResume === "function") {
          const total = ctx.paragraphs.length;
          const pct = total > 0 ? Math.round((ctx.currentIndex / total) * 100) : 0;
          ctx.options.onResume({ percent: pct });
        }
        this.focusEditor();
        return this.runDraftLoop(ctx);
      }
      return false;
    },

    /**
     * Navigasi Satu Tombol: Bergantian Hentikan / Lanjutkan Pengetikan.
     */
    togglePauseResume() {
      if (!this.isTyping) return false;
      if (this.isPaused) {
        return this.resume();
      } else {
        return this.pause();
      }
    },

    async typeParagraphs(rawText, options = {}) {
      return this.typeDraft(rawText, options);
    },

    instantInsert(rawText, options = {}) {
      return this.typeDraft(rawText, options);
    },

    async typeStream(text, options = {}) {
      return this.typeDraft(text, options);
    },

    stop() {
      if (this.isTyping) {
        this.abortRequested = true;
        this.isTyping = false;
        this.isPaused = false;
        this.pauseRequested = false;
        if (this.currentDraftContext && this.currentDraftContext.options?.onCancel) {
          this.currentDraftContext.options.onCancel();
        }
        this.currentDraftContext = null;
      }
    }
  };

  /**
   * ==========================================================================
   * SMART CURSOR NAVIGATOR ENGINE (Gerak-gerakin Kursor & Pencari Bagian Tepat)
   * Memungkinkan GTyipe menavigasikan kursor ke atas, ke bawah, ke bab/judul
   * spesifik, atau mencari cuplikan teks di dokumen untuk perbaikan draf.
   * ==========================================================================
   */
  const CursorNavigator = {
    getEditorTarget() {
      return AutoTyper.getEditorTarget();
    },

    getEditorIframe() {
      return AutoTyper.getEditorIframe();
    },

    /**
     * Gerakkan kursor ke paling atas dokumen (Ctrl + Home).
     */
    moveToTop() {
      const tgt = this.getEditorTarget();
      const ifr = this.getEditorIframe();
      AutoTyper.focusEditor();

      const eventTargets = [
        tgt,
        ifr?.contentDocument?.body,
        ifr?.contentDocument,
        ifr?.contentWindow,
        document.activeElement
      ].filter(Boolean);

      for (const t of eventTargets) {
        try {
          t.dispatchEvent(new KeyboardEvent("keydown", {
            key: "Home",
            code: "Home",
            keyCode: 36,
            which: 36,
            ctrlKey: true,
            bubbles: true,
            cancelable: true,
            composed: true
          }));
          t.dispatchEvent(new KeyboardEvent("keyup", {
            key: "Home",
            code: "Home",
            keyCode: 36,
            which: 36,
            ctrlKey: true,
            bubbles: true,
            cancelable: true,
            composed: true
          }));
        } catch {}
      }

      return true;
    },

    isElementVisible(el) {
      if (!el) return false;
      try {
        const st = window.getComputedStyle ? window.getComputedStyle(el) : el.style;
        if (st && (st.display === "none" || st.visibility === "hidden" || st.opacity === "0")) {
          return false;
        }
        if (typeof el.getBoundingClientRect === "function") {
          const rect = el.getBoundingClientRect();
          if (rect && rect.width <= 0 && rect.height <= 0) return false;
        }
      } catch {}
      return true;
    },

    findVisibleHeaderFooterBar() {
      const sel =
        ".docs-headerfooter-bar, .kix-header-footer-bar, .kix-page-header-active, .kix-page-footer-active, .kix-header-footer-editor, .appsKixClientUiWizHeaderFooterSurfaceDescription, [class*='HeaderFooterSurface'], [class*='headerFooterSurface']";
      const list = Array.from(document.querySelectorAll(sel) || []);
      const firstMatch = document.querySelector(sel);
      if (firstMatch && !list.includes(firstMatch)) list.push(firstMatch);
      for (const el of list) {
        if (this.isElementVisible(el)) return el;
      }
      return null;
    },

    clickBodyOutsideHeaderFooter(activeBarEl, extraYOffset = 0) {
      const bodyNodes = AutoTyper.queryBodyTextNodes(".kix-paragraphrenderer, .kix-lineview");
      const pageSel = ".kix-page-content-wrapper, .kix-page, .kix-page-paginated";
      const pageCandidates = Array.from(document.querySelectorAll(pageSel) || []);
      const firstPage = document.querySelector(pageSel);
      if (firstPage && !pageCandidates.includes(firstPage)) pageCandidates.push(firstPage);
      const visiblePages = pageCandidates.filter((el) => !AutoTyper.isHeaderOrFooterNode(el) && this.isElementVisible(el));
      const containerTarget = bodyNodes[0]
        || visiblePages[0]
        || document.querySelector(".kix-paginateddocumentplugin, .kix-appview-editor");
      if (!containerTarget || AutoTyper.isHeaderOrFooterNode(containerTarget)) return false;

      try {
        const rect = containerTarget.getBoundingClientRect?.();
        let clientX = rect && rect.width > 0 ? rect.left + rect.width * 0.5 : 0;
        if (typeof window.innerWidth === "number" && window.innerWidth > 0 && rect && rect.width > 0) {
          const visLeft = Math.max(rect.left + 20, 0);
          const visRight = Math.min(rect.right - 20, window.innerWidth - 20);
          if (visRight > visLeft) {
            clientX = Math.max(visLeft, Math.min(clientX, visRight));
          }
        }

        let clientY = rect && rect.height > 0 ? rect.top + rect.height * 0.5 : 0;
        if (bodyNodes.length === 0 && rect && rect.height > 0) {
          const barRect = activeBarEl?.getBoundingClientRect?.();
          if (barRect && barRect.height > 0) {
            const isFooter = /footer|kaki/i.test(activeBarEl?.textContent || "")
              || barRect.top > rect.top + rect.height * 0.5;
            if (isFooter) {
              const upperBound = Math.max(rect.top + 40, barRect.top - 80 - extraYOffset);
              clientY = Math.max(rect.top + 140, Math.min(upperBound, rect.top + rect.height * 0.45));
            } else {
              const minSafeY = barRect.bottom + 60 + extraYOffset;
              const desiredY = Math.max(minSafeY, rect.top + rect.height * 0.45);
              const maxPageY = rect.bottom - 40 > minSafeY ? rect.bottom - 140 : rect.bottom - 20;
              clientY = Math.max(minSafeY, Math.min(desiredY, Math.max(minSafeY, maxPageY)));
              if (typeof window.innerHeight === "number" && window.innerHeight > barRect.bottom + 40) {
                clientY = Math.min(clientY, Math.max(barRect.bottom + 40, window.innerHeight - 60));
              }
            }
          } else if (rect.height > 320) {
            clientY = rect.top + Math.min(Math.max(150 + extraYOffset, rect.height * 0.35), rect.height - 140);
          }
        }

        let clickTarget = containerTarget;
        if (typeof document.elementFromPoint === "function" && rect && rect.width > 0 && rect.height > 0) {
          try {
            const hit = document.elementFromPoint(clientX, clientY);
            if (
              hit &&
              !AutoTyper.isHeaderOrFooterNode(hit) &&
              !hit.closest?.("#gemini-agent-root, #gtyipe-root")
            ) {
              clickTarget = hit;
            }
          } catch {}
        }

        const opts = { bubbles: true, cancelable: true, view: window, clientX, clientY };
        if (typeof PointerEvent === "function") {
          clickTarget.dispatchEvent(new PointerEvent("pointerdown", opts));
        }
        clickTarget.dispatchEvent(new MouseEvent("mousedown", opts));
        if (typeof PointerEvent === "function") {
          clickTarget.dispatchEvent(new PointerEvent("pointerup", opts));
        }
        clickTarget.dispatchEvent(new MouseEvent("mouseup", opts));
        clickTarget.dispatchEvent(new MouseEvent("click", opts));
        return true;
      } catch {
        return false;
      }
    },

    dispatchIframeEscape() {
      const ifr = this.getEditorIframe();
      const tgt = this.getEditorTarget();
      // Target [contenteditable='true'] inside iframe (falling back to iframe body), never parent window/document.
      const escapeTarget = ifr?.contentDocument
        ? (tgt && tgt !== document.body ? tgt : ifr.contentDocument.body)
        : (tgt && tgt !== document.body ? tgt : null);
      if (!escapeTarget || typeof escapeTarget.dispatchEvent !== "function") return false;
      try {
        for (const type of ["keydown", "keyup"]) {
          escapeTarget.dispatchEvent(new KeyboardEvent(type, {
            key: "Escape",
            code: "Escape",
            keyCode: 27,
            which: 27,
            bubbles: true,
            cancelable: true
          }));
        }
        return true;
      } catch {
        return false;
      }
    },

    /**
     * Keluar dari mode editing Header/Footer agar pengetikan tidak masuk ke area nomor halaman.
     * Mendeteksi Wiz Canvas bar maupun Classic Header/Footer bar dan klik aman di area body.
     */
    async exitHeaderFooterIfActive() {
      const activeBar = this.findVisibleHeaderFooterBar();
      const headerFooterActive = Boolean(
        activeBar ||
        AutoTyper.isHeaderOrFooterNode(document.activeElement) ||
        AutoTyper.isHeaderOrFooterNode(document.querySelector(".kix-cursor"))
      );
      if (!headerFooterActive) return false;

      this.dispatchIframeEscape();
      this.clickBodyOutsideHeaderFooter(activeBar, 0);
      await new Promise((r) => setTimeout(r, 60));

      const stillOpenBar = this.findVisibleHeaderFooterBar();
      if (stillOpenBar) {
        this.dispatchIframeEscape();
        this.clickBodyOutsideHeaderFooter(stillOpenBar, 40);
        await new Promise((r) => setTimeout(r, 60));
      }

      AutoTyper.focusEditor();
      return true;
    },

    /**
     * Gerakkan kursor ke paling bawah dokumen (Ctrl + End & klik garis naskah terakhir).
     */
    async moveToBottom() {
      await this.exitHeaderFooterIfActive();
      const tgt = this.getEditorTarget();
      const ifr = this.getEditorIframe();
      AutoTyper.focusEditor();

      // 1. Coba klik ujung kanan baris/paragraf terakhir di DOM Docs (khusus body dokumen)
      // Catatan: pada Canvas mode tanpa .kix-paragraphrenderer/.kix-lineview, jangan klik tepi atas .kix-page-content-wrapper (zona Header).
      try {
        const textNodes = AutoTyper.queryBodyTextNodes(
          ".kix-paragraphrenderer, .kix-lineview, .kix-lineview-text-block"
        );
        if (textNodes.length > 0) {
          const lastEl = textNodes[textNodes.length - 1];
          lastEl.scrollIntoView?.({ behavior: "instant", block: "end" });
          const rect = lastEl.getBoundingClientRect?.();
          if (rect && rect.width > 0) {
            const clientX = rect.right - 2;
            const clientY = rect.top + (rect.height / 2);
            const mouseOpts = { bubbles: true, cancelable: true, view: window, clientX, clientY };
            lastEl.dispatchEvent(new MouseEvent("mousedown", mouseOpts));
            lastEl.dispatchEvent(new MouseEvent("mouseup", mouseOpts));
            lastEl.dispatchEvent(new MouseEvent("click", mouseOpts));
          }
        }
      } catch {}

      AutoTyper.focusEditor();

      const primaryEndTarget = tgt || ifr?.contentDocument?.body || ifr?.contentDocument;
      if (primaryEndTarget) {
        try {
          primaryEndTarget.dispatchEvent(new KeyboardEvent("keydown", {
            key: "End",
            code: "End",
            keyCode: 35,
            which: 35,
            ctrlKey: true,
            bubbles: true,
            cancelable: true,
            composed: true
          }));
          primaryEndTarget.dispatchEvent(new KeyboardEvent("keyup", {
            key: "End",
            code: "End",
            keyCode: 35,
            which: 35,
            ctrlKey: true,
            bubbles: true,
            cancelable: true,
            composed: true
          }));
        } catch {}
      }

      return true;
    },

    /**
     * PROTOKOL PENEMPATAN KELANJUTAN NASKAH RESMI:
     * Menjamin kursor diposisikan di akhir naskah dokumen pada baris baru yang bersih,
     * BUKAN di posisi acak tempat pointer mouse pengguna diklik.
     */
    async ensureContinuationPosition() {
      AutoTyper.focusEditor();
      await this.moveToBottom();
      await new Promise((r) => setTimeout(r, 10));

      const tgt = this.getEditorTarget();
      const ifr = this.getEditorIframe();

      // Jika dokumen sudah memiliki isi teks, masukkan baris baru (Enter) agar tidak menempel ke kalimat sebelumnya
      const hasBodyDomText = AutoTyper.queryBodyTextNodes(".kix-lineview-text-block").some(
        (n) => (n.textContent || "").replace(/\u00A0|\u200B/g, "").trim().length > 0
      );
      const hasText = Boolean(
        (window.PageLearner && window.PageLearner.getProfile()?.fullText?.trim()) ||
        hasBodyDomText
      );

      if (hasText) {
        AutoTyper.insertNewline(tgt, ifr);
        await new Promise((r) => setTimeout(r, 5));
      }

      AutoTyper.focusEditor();
      return true;
    },

    /**
     * Cari bagian/judul/bab atau cuplikan teks di dokumen dan tempatkan kursor di sana.
     * Mendukung pencarian outline Google Docs dan pencarian teks kanvas kix.
     */
    async moveToSection(sectionQuery) {
      if (!sectionQuery || typeof sectionQuery !== "string") return false;
      const q = sectionQuery.toLowerCase().trim();

      // Kasus khusus arah dokumen
      if (q.includes("paling atas") || q.includes("bagian atas") || q.includes("awal dokumen")) {
        return this.moveToTop();
      }
      if (q.includes("paling bawah") || q.includes("bagian bawah") || q.includes("akhir dokumen") || q.includes("lanjut") || q.includes("kelanjutan")) {
        return this.ensureContinuationPosition();
      }

      // 1. Coba klik Google Docs Document Outline jika query berupa Judul/Bab
      const outlineItems = document.querySelectorAll(
        ".docs-navigation-tab-button, .navigation-item, .docs-navigation-item, [role='treeitem']"
      );
      for (const item of outlineItems) {
        const txt = item.textContent?.toLowerCase() || "";
        if (txt.includes(q)) {
          item.click();
          await new Promise((r) => setTimeout(r, 80));
          AutoTyper.focusEditor();
          return true;
        }
      }

      await this.exitHeaderFooterIfActive();

      // 2. Cari di elemen paragraf dan baris yang dirender di kanvas editor Google Docs (khusus body dokumen)
      const paragraphs = AutoTyper.queryBodyTextNodes(
        ".kix-paragraphrenderer, .kix-lineview, .kix-lineview-text-block, .kix-word-htmlelement"
      );

      for (const p of paragraphs) {
        const txt = p.textContent?.toLowerCase() || "";
        if (txt.includes(q)) {
          p.scrollIntoView({ behavior: "smooth", block: "center" });
          await new Promise((r) => setTimeout(r, 100));

          const rect = p.getBoundingClientRect();
          const clientX = rect.left + Math.min(30, rect.width / 2);
          const clientY = rect.top + Math.min(12, rect.height / 2);

          const opts = { bubbles: true, cancelable: true, view: window, clientX, clientY };
          p.dispatchEvent(new MouseEvent("mousedown", opts));
          p.dispatchEvent(new MouseEvent("mouseup", opts));
          p.dispatchEvent(new MouseEvent("click", opts));

          AutoTyper.focusEditor();
          return true;
        }
      }

      // 3. Fallback: Dispatch shortcut find Google Docs (Ctrl+F)
      const tgt = this.getEditorTarget();
      if (tgt) {
        tgt.dispatchEvent(new KeyboardEvent("keydown", {
          key: "f",
          code: "KeyF",
          keyCode: 70,
          which: 70,
          ctrlKey: true,
          bubbles: true,
          cancelable: true,
          composed: true
        }));
      }

      return false;
    }
  };

  AutoTyper.cursor = CursorNavigator;
  window.AutoTyper = AutoTyper;
  window.CursorNavigator = CursorNavigator;
})();
