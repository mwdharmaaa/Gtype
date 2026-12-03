/**
 * Docs Paper Copilot - Content Script Bridge
 * Handles text insertion and clipboard synchronization with Docs editor.
 * Strictly zero emojis and pure monochrome styling.
 */

(function initDocsBridge() {
  function getDocsEditorTarget() {
    if (window.AutoTyper && typeof window.AutoTyper.getEditorTarget === "function") {
      return window.AutoTyper.getEditorTarget();
    }
    const iframe = document.querySelector(".docs-texteventtarget-iframe");
    if (iframe && iframe.contentDocument) {
      return (
        iframe.contentDocument.querySelector("[contenteditable=true]") ||
        iframe.contentDocument.querySelector("[role=textbox]") ||
        iframe.contentDocument.body
      );
    }
    return document.activeElement || document.body;
  }

  function simulatePaste(text) {
    if (window.AutoTyper && typeof window.AutoTyper.instantInsert === "function") {
      const inserted = window.AutoTyper.instantInsert(text);
      if (inserted) return true;
    }

    const target = getDocsEditorTarget();
    if (!target) return false;

    try {
      const dt = new DataTransfer();
      dt.setData("text/plain", text);
      const pasteEvent = new ClipboardEvent("paste", {
        clipboardData: dt,
        bubbles: true,
        cancelable: true
      });
      target.dispatchEvent(pasteEvent);
      return true;
    } catch (err) {
      console.warn("Direct paste dispatch fallback:", err);
      return false;
    }
  }

  function showDocsNotification(message) {
    const existing = document.getElementById("docs-paper-copilot-toast");
    if (existing) existing.remove();

    const toast = document.createElement("div");
    toast.id = "docs-paper-copilot-toast";
    toast.textContent = message;
    toast.style.position = "fixed";
    toast.style.bottom = "24px";
    toast.style.right = "24px";
    toast.style.zIndex = "999999";
    toast.style.backgroundColor = "#181818";
    toast.style.color = "#f0f0f0";
    toast.style.border = "1px solid #383838";
    toast.style.borderRadius = "8px";
    toast.style.padding = "10px 16px";
    toast.style.fontSize = "12px";
    toast.style.fontFamily = "system-ui, -apple-system, sans-serif";
    toast.style.boxShadow = "0 8px 24px rgba(0, 0, 0, 0.6)";
    toast.style.transition = "opacity 0.2s ease";

    document.body.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = "0";
      setTimeout(() => toast.remove(), 250);
    }, 2800);
  }

  window.DocsBridge = {
    async injectText(text) {
      if (window.CursorNavigator?.exitHeaderFooterIfActive) {
        await window.CursorNavigator.exitHeaderFooterIfActive();
      }
      if (window.CursorNavigator?.isHeaderFooterActive?.()) {
        showDocsNotification("DIBLOKIR (Aturan Mutlak): Kursor berada di slot Header/Footer. Klik tengah halaman dokumen.");
        return false;
      }

      const cleanText = (window.AutoTyper && typeof window.AutoTyper.cleanMarkdownForDocs === "function")
        ? window.AutoTyper.cleanMarkdownForDocs(text)
        : text;

      navigator.clipboard.writeText(cleanText).then(() => {
        let injected = false;
        if (window.AutoTyper && typeof window.AutoTyper.instantInsert === "function") {
          injected = window.AutoTyper.instantInsert(cleanText);
        } else {
          injected = simulatePaste(cleanText);
        }

        if (injected) {
          showDocsNotification("Revisi berhasil dimasukkan ke dokumen.");
        } else {
          showDocsNotification("Teks telah disalin ke clipboard. Tekan Ctrl+V di Docs.");
        }
      }).catch(() => {
        showDocsNotification("Teks gagal dimasukkan.");
      });
      return true;
    },
    showNotification: showDocsNotification
  };

  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (!request || !request.action) return false;

    if (request.action === "APPLY_REVISION") {
      const { text } = request;
      if (!text) {
        sendResponse({ success: false, error: "Empty text payload" });
        return false;
      }

      (async () => {
        if (window.CursorNavigator) {
          await window.CursorNavigator.ensureContinuationPosition();
          if (window.CursorNavigator.isHeaderFooterActive?.()) {
            const msg = "DIBLOKIR (Aturan Mutlak): Kursor masih berada di slot Header/Footer (nomor halaman). Klik tengah dokumen lalu coba lagi.";
            showDocsNotification(msg);
            sendResponse({ success: false, error: msg });
            return;
          }
        }
        const ok = await window.DocsBridge.injectText(text);
        sendResponse({ success: Boolean(ok) });
      })();
      return true;
    }

    if (request.action === "AUTO_TYPE_REVISION") {
      const { text, targetSection, targetPosition = "end", formatActions = [] } = request;
      if (!text) {
        sendResponse({ success: false, error: "Empty text payload" });
        return false;
      }

      async function executeAutoType() {
        const formatBuckets = (Array.isArray(formatActions) && formatActions.length > 0 && window.GTyipeFormatProtocol?.partitionDraftFormatActions)
          ? window.GTyipeFormatProtocol.partitionDraftFormatActions(formatActions)
          : { preDraft: [], postDraft: [] };

        if (formatBuckets.preDraft.length > 0 && window.DocsFormatter?.applyActions) {
          await window.DocsFormatter.applyActions(formatBuckets.preDraft, { keepSelection: false }).catch(() => {});
        }

        if (targetSection && window.CursorNavigator) {
          await window.CursorNavigator.moveToSection(targetSection);
        } else if (window.CursorNavigator) {
          await window.CursorNavigator.ensureContinuationPosition();
        }
        if (window.CursorNavigator?.isHeaderFooterActive?.()) {
          const msg = "DIBLOKIR (Aturan Mutlak): Kursor masih berada di area Header/Footer (slot nomor halaman). GTyipe dilarang menulis isi naskah di slot halaman.";
          showDocsNotification(msg);
          return { success: false, error: msg };
        }

        if (window.AutoTyper) {
          return new Promise((resolve) => {
            window.AutoTyper.typeDraft(text, {
              targetPosition: targetPosition || "end",
              targetSection,
              isContinuation: true,
              onComplete: async () => {
                if (formatBuckets.postDraft.length > 0 && window.DocsFormatter?.applyActions) {
                  await window.DocsFormatter.applyActions(formatBuckets.postDraft, { keepSelection: false }).catch(() => {});
                }
                showDocsNotification("Selesai memasukkan satu draf ke dokumen.");
                resolve({ success: true, completed: true });
              },
              onError: (err) => {
                showDocsNotification(err || "Gagal memasukkan draf ke dokumen.");
                resolve({ success: false, error: err });
              },
              onCancel: () => {
                showDocsNotification("Penulisan draf dihentikan.");
                resolve({ success: false, cancelled: true });
              }
            });
          });
        } else {
          const cleanText = (window.AutoTyper && typeof window.AutoTyper.cleanMarkdownForDocs === "function")
            ? window.AutoTyper.cleanMarkdownForDocs(text)
            : text;
          const injected = simulatePaste(cleanText);
          return { success: true, fallback: "paste", pasted: injected };
        }
      }

      executeAutoType()
        .then((res) => sendResponse(res))
        .catch((err) => sendResponse({ success: false, error: err?.message || String(err) }));
      return true;
    }

    if (request.action === "MOVE_CURSOR_TO") {
      const { query } = request;
      if (window.CursorNavigator) {
        window.CursorNavigator.moveToSection(query)
          .then((moved) => {
            sendResponse({ success: true, moved });
          })
          .catch((err) => {
            sendResponse({ success: false, error: err?.message || String(err) });
          });
        return true;
      }
      sendResponse({ success: false, error: "CursorNavigator tidak tersedia." });
      return false;
    }

    if (request.action === "CALIBRATE_TYPOGRAPHY") {
      if (window.AutoTyper && typeof window.AutoTyper.calibrateTo12 === "function") {
        window.AutoTyper.calibrateTo12().then((size) => {
          showDocsNotification("Tipografi berhasil dikalibrasi ke 12pt Justify.");
          sendResponse({ success: true, size });
        }).catch((err) => {
          sendResponse({ success: false, error: String(err) });
        });
        return true;
      }
      sendResponse({ success: false, error: "AutoTyper tidak tersedia." });
      return false;
    }

    if (request.action === "APPLY_FORMAT_ACTIONS") {
      if (!window.DocsFormatter || typeof window.DocsFormatter.applyActions !== "function") {
        sendResponse({ success: false, error: "DocsFormatter tidak tersedia." });
        return false;
      }
      window.DocsFormatter.applyActions(request.actions || [], {
        targetSection: request.targetSection || null,
        keepSelection: Boolean(request.keepSelection)
      }).then((result) => {
        if (result.success) {
          showDocsNotification(`Format diterapkan (${result.appliedCount} aksi berhasil).`);
        } else {
          showDocsNotification(result.error || "Sebagian atau seluruh aksi format gagal diterapkan.");
        }
        sendResponse(result);
      }).catch((err) => {
        sendResponse({ success: false, error: String(err) });
      });
      return true;
    }

    if (request.action === "GET_FORMAT_CAPABILITIES") {
      sendResponse({
        success: Boolean(window.DocsFormatter),
        capabilities: window.DocsFormatter?.getCapabilities?.() || null
      });
      return false;
    }

    if (request.action === "AUTO_FIX_PUEBI") {
      if (!window.GTyipeFindReplaceFormatter?.autoFixPuebi) {
        sendResponse({ success: false, error: "FindReplaceFormatter tidak tersedia." });
        return false;
      }
      window.GTyipeFindReplaceFormatter.autoFixPuebi().then((res) => {
        if (res.fixedCount > 0) {
          showDocsNotification(`${res.fixedCount} istilah PUEBI diperbaiki otomatis.`);
        } else {
          showDocsNotification("Tidak ada kata tidak baku PUEBI yang perlu diganti.");
        }
        sendResponse(res);
      }).catch((err) => {
        sendResponse({ success: false, error: String(err) });
      });
      return true;
    }

    if (request.action === "RUN_AUTONOMOUS_UI_GOAL") {
      if (!window.GTyipeDocsUiDriver?.runAutonomousUiGoal) {
        sendResponse({ success: false, error: "DocsUiDriver tidak tersedia." });
        return false;
      }
      window.GTyipeDocsUiDriver.runAutonomousUiGoal(request.goal || "", {
        maxSteps: request.maxSteps || 8,
        onStep: (ev) => showDocsNotification(`UI Step ${ev.step}: ${ev.rationale || "Mengklik fitur Docs..."}`)
      }).then((res) => {
        showDocsNotification(res.success ? `Selesai (${res.stepsExecuted} klik UI Docs).` : "Autopilot UI gagal.");
        sendResponse(res);
      }).catch((err) => {
        sendResponse({ success: false, error: String(err) });
      });
      return true;
    }

    return false;
  });
})();
