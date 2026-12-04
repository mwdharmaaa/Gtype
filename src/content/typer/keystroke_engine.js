/**
 * GTyipe - Keystroke Engine
 * Dispatches Kix-compatible keydown/keypress/execCommand/beforeinput/input/keyup sequences.
 */

(function initKeystrokeEngine(root, factory) {
  const api = factory(root);
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  root.GTyipeKeystrokeEngine = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function createKeystrokeEngine(root) {
  const getBridge = () =>
    root.GTyipeEditorBridge ||
    (typeof require === "function" ? require("./editor_bridge.js") : null);

  function resolveKeyDescriptor(ch) {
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
    return { code: "", keyCode: 229, shiftKey: false, charCode };
  }

  function resolveTargets(target, iframe) {
    let tgt = target;
    let ifr = iframe;
    const bridge = getBridge();
    if (!tgt || !tgt.isConnected) {
      bridge?.focusEditor();
      tgt = bridge?.getEditorTarget() || null;
      ifr = bridge?.getEditorIframe() || null;
    }
    return { tgt, ifr };
  }

  function insertNewline(target = null, iframe = null) {
    const { tgt, ifr } = resolveTargets(target, iframe);
    if (!tgt) return false;

    try {
      tgt.dispatchEvent(new KeyboardEvent("keydown", {
        key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true, cancelable: true, composed: true
      }));
      tgt.dispatchEvent(new KeyboardEvent("keypress", {
        key: "Enter", code: "Enter", charCode: 13, keyCode: 13, which: 13, bubbles: true, cancelable: true, composed: true
      }));

      let nativeParagraph = false;
      if (ifr && ifr.contentDocument) {
        try {
          nativeParagraph = Boolean(ifr.contentDocument.execCommand("insertParagraph", false));
        } catch {}
      }

      if (!nativeParagraph) {
        tgt.dispatchEvent(new InputEvent("beforeinput", {
          inputType: "insertParagraph", bubbles: true, cancelable: true, composed: true
        }));
        tgt.dispatchEvent(new InputEvent("input", {
          inputType: "insertParagraph", bubbles: true, cancelable: false, composed: true
        }));
      }

      tgt.dispatchEvent(new KeyboardEvent("keyup", {
        key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true, cancelable: true, composed: true
      }));

      return true;
    } catch (e) {
      console.warn("[KeystrokeEngine] insert newline failed:", e);
      return false;
    }
  }

  function insertTab(target = null, iframe = null) {
    const { tgt, ifr } = resolveTargets(target, iframe);
    if (!tgt) return false;

    try {
      tgt.dispatchEvent(new KeyboardEvent("keydown", {
        key: "Tab", code: "Tab", keyCode: 9, which: 9, bubbles: true, cancelable: true, composed: true
      }));

      let nativeTab = false;
      if (ifr && ifr.contentDocument) {
        try {
          nativeTab = Boolean(ifr.contentDocument.execCommand("insertText", false, "\t"));
        } catch {}
      }

      if (!nativeTab) {
        tgt.dispatchEvent(new InputEvent("beforeinput", {
          inputType: "insertText", data: "\t", bubbles: true, cancelable: true, composed: true
        }));
        tgt.dispatchEvent(new InputEvent("input", {
          inputType: "insertText", data: "\t", bubbles: true, cancelable: false, composed: true
        }));
      }

      tgt.dispatchEvent(new KeyboardEvent("keyup", {
        key: "Tab", code: "Tab", keyCode: 9, which: 9, bubbles: true, cancelable: true, composed: true
      }));

      return true;
    } catch (err) {
      console.warn("[KeystrokeEngine] insertTab failed:", err);
      return false;
    }
  }

  function insertCharFast(ch, tgt, ifrDoc) {
    if (!tgt) return false;
    try {
      const kd = resolveKeyDescriptor(ch);
      const bridge = getBridge();
      let activeTgt = tgt;
      let activeIfrDoc = ifrDoc;
      let refreshed = false;

      activeTgt.dispatchEvent(new KeyboardEvent("keydown", {
        key: ch, code: kd.code, keyCode: kd.keyCode, which: kd.keyCode, shiftKey: kd.shiftKey,
        bubbles: true, cancelable: true, composed: true
      }));
      activeTgt.dispatchEvent(new KeyboardEvent("keypress", {
        key: ch, code: kd.code, charCode: kd.charCode, keyCode: kd.charCode, which: kd.charCode, shiftKey: kd.shiftKey,
        bubbles: true, cancelable: true, composed: true
      }));

      let nativeInserted = false;
      if (activeIfrDoc) {
        try { nativeInserted = Boolean(activeIfrDoc.execCommand("insertText", false, ch)); } catch {}
        if (!nativeInserted) {
          bridge?.focusEditor();
          activeTgt = bridge?.getEditorTarget() || activeTgt;
          activeIfrDoc = bridge?.getEditorIframe()?.contentDocument || activeIfrDoc;
          refreshed = true;
          try { nativeInserted = Boolean(activeIfrDoc?.execCommand("insertText", false, ch)); } catch {}
        }
      }
      if (!nativeInserted) {
        activeTgt.dispatchEvent(new InputEvent("beforeinput", {
          inputType: "insertText", data: ch, bubbles: true, cancelable: true, composed: true
        }));
        activeTgt.dispatchEvent(new InputEvent("input", {
          inputType: "insertText", data: ch, bubbles: true, cancelable: false, composed: true
        }));
      }
      activeTgt.dispatchEvent(new KeyboardEvent("keyup", {
        key: ch, code: kd.code, keyCode: kd.keyCode, which: kd.keyCode, shiftKey: kd.shiftKey,
        bubbles: true, cancelable: true, composed: true
      }));
      if (refreshed || !nativeInserted) {
        return { ok: true, refreshed, fallbackUsed: !nativeInserted, tgt: activeTgt, ifrDoc: activeIfrDoc };
      }
      return true;
    } catch (err) {
      console.warn("[KeystrokeEngine] insertCharFast failed:", err);
      return false;
    }
  }

  function insertChar(ch, target = null, iframe = null) {
    if (ch === "\n" || ch === "\r") {
      return insertNewline(target, iframe);
    }
    if (ch === "\t") {
      return insertTab(target, iframe);
    }
    const bridge = getBridge();
    const tgt = target || bridge?.getEditorTarget();
    const ifr = iframe || bridge?.getEditorIframe();
    const ifrDoc = ifr && ifr.contentDocument ? ifr.contentDocument : null;
    return Boolean(insertCharFast(ch, tgt, ifrDoc));
  }

  async function typeText(text, target = null, iframe = null, opts = {}) {
    if (!text || typeof text !== "string") return true;

    const bridge = getBridge();
    let { tgt, ifr } = resolveTargets(target, iframe);
    const chars = Array.from(text);
    let ifrDoc = ifr && ifr.contentDocument ? ifr.contentDocument : null;
    const shouldAbort = typeof opts.shouldAbort === "function" ? opts.shouldAbort : null;

    let consecutiveFallbacks = 0;

    for (let c = 0; c < chars.length; c++) {
      if (shouldAbort && shouldAbort()) break;
      const ch = chars[c];
      if (ch === "\n" || ch === "\r" || ch === "\t") {
        insertChar(ch, tgt, ifr);
        consecutiveFallbacks = 0;
      } else {
        const res = insertCharFast(ch, tgt, ifrDoc);
        if (res && res.refreshed) {
          tgt = res.tgt || tgt;
          ifr = bridge?.getEditorIframe() || ifr;
          ifrDoc = res.ifrDoc || ifrDoc;
        }
        if (res && res.fallbackUsed) {
          consecutiveFallbacks += 1;
          if (consecutiveFallbacks % 12 === 0 && c + 1 < chars.length) {
            await new Promise((r) => setTimeout(r, 2));
          }
        } else {
          consecutiveFallbacks = 0;
        }
      }
      if (c > 0 && c % 120 === 0 && c + 1 < chars.length) {
        await new Promise((r) => setTimeout(r, 0));
        if (!tgt || !tgt.isConnected || ifrDoc?.getSelection?.()?.rangeCount === 0) {
          bridge?.focusEditor();
          tgt = bridge?.getEditorTarget();
          ifr = bridge?.getEditorIframe();
          ifrDoc = ifr && ifr.contentDocument ? ifr.contentDocument : null;
        }
      }
    }
    return true;
  }

  return {
    resolveKeyDescriptor,
    insertNewline,
    insertTab,
    insertCharFast,
    insertChar,
    typeText
  };
});
