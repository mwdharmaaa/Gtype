/**
 * GTyipe - Editor Bridge
 * Locates and focuses the active Google Docs Kix input iframe and editable target.
 */

(function initEditorBridge(root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  root.GTyipeEditorBridge = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function createEditorBridge() {
  function getEditorIframe() {
    return (
      document.querySelector("iframe.docs-texteventtarget-iframe") ||
      document.querySelector(".docs-texteventtarget-iframe") ||
      document.querySelector("iframe[class*='texteventtarget']")
    );
  }

  function getEditorTarget() {
    const iframe = getEditorIframe();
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
        console.warn("[EditorBridge] Accessing iframe document restricted:", e);
      }
    }

    return (
      document.querySelector(".kix-appview-editor [contenteditable='true']") ||
      document.querySelector(".kix-appview-editor [role='textbox']") ||
      document.querySelector("[contenteditable='true']") ||
      document.querySelector(".kix-appview-editor") ||
      document.body
    );
  }

  function focusEditor() {
    try {
      const iframe = getEditorIframe();
      const active = document.activeElement;
      if (active && active !== iframe && active !== document.body && typeof active.blur === "function") {
        active.blur();
      }
      if (iframe && iframe.contentWindow && typeof iframe.contentWindow.focus === "function") {
        iframe.contentWindow.focus();
      }
      const target = getEditorTarget();
      if (target && typeof target.focus === "function") {
        target.focus();
      }
      const ifrDoc = iframe?.contentDocument || iframe?.contentWindow?.document;
      const sel = ifrDoc?.getSelection?.();
      const anchorInside = Boolean(
        sel && sel.rangeCount > 0 && target &&
        (!sel.anchorNode || sel.anchorNode === target || target.contains?.(sel.anchorNode))
      );
      if (sel && !anchorInside && target && ifrDoc?.createRange) {
        const range = ifrDoc.createRange();
        range.selectNodeContents(target);
        range.collapse(false);
        sel.removeAllRanges();
        sel.addRange(range);
      }
    } catch (err) {
      console.warn("[EditorBridge] focusEditor fallback:", err);
    }
  }

  return { getEditorIframe, getEditorTarget, focusEditor };
});
