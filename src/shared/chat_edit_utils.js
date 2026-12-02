/**
 * GTyipe - Shared Chat Prompt Edit Helpers
 * Pure utilities for slicing multi-turn conversation history, validating edited prompts,
 * and truncating trailing DOM message nodes cleanly across Side Panel and In-Page Overlay.
 */
(function initChatEditUtils(root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  root.GTyipeChatEdit = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function createChatEditUtils() {
  const DEFAULT_ATTACHMENT_FALLBACK_PROMPT = "Tolong analisis dan jelaskan isi lampiran berikut.";

  /**
   * Finds the array index of the N-th user turn in conversation history and slices
   * all entries from that turn onward without mutating the original array.
   * If userTurnOrdinal exceeds committed user entries (e.g. an earlier failed turn),
   * keeps all committed history intact.
   */
  function sliceHistoryForEdit(history, userTurnOrdinal) {
    const safeHistory = Array.isArray(history) ? history : [];
    if (typeof userTurnOrdinal !== "number" || !Number.isInteger(userTurnOrdinal) || userTurnOrdinal < 0) {
      return {
        nextHistory: [...safeHistory],
        entryIndex: -1,
        originalEntry: null
      };
    }

    let seenUsers = 0;
    for (let i = 0; i < safeHistory.length; i++) {
      if (safeHistory[i]?.role === "user") {
        if (seenUsers === userTurnOrdinal) {
          return {
            nextHistory: safeHistory.slice(0, i),
            entryIndex: i,
            originalEntry: safeHistory[i]
          };
        }
        seenUsers++;
      }
    }

    return {
      nextHistory: [...safeHistory],
      entryIndex: safeHistory.length,
      originalEntry: null
    };
  }

  /**
   * Validates edited prompt text while allowing attachment-only turns via fallback wording.
   */
  function canSubmitEditedPrompt(rawText, attachments = []) {
    const trimmed = String(rawText ?? "").trim();
    const hasAttachments = Array.isArray(attachments) && attachments.length > 0;
    if (trimmed.length === 0 && !hasAttachments) {
      return {
        ok: false,
        cleanText: "",
        reason: "Prompt tidak boleh kosong."
      };
    }
    return {
      ok: true,
      cleanText: trimmed.length > 0 ? trimmed : DEFAULT_ATTACHMENT_FALLBACK_PROMPT
    };
  }

  /**
   * Removes startNode and all subsequent siblings from their parent container.
   */
  function removeNodesFrom(startNode) {
    let cursor = startNode;
    let count = 0;
    while (cursor) {
      const next = cursor.nextSibling || null;
      if (typeof cursor.remove === "function") {
        cursor.remove();
        count++;
      } else if (cursor.parentNode && typeof cursor.parentNode.removeChild === "function") {
        cursor.parentNode.removeChild(cursor);
        count++;
      }
      cursor = next;
    }
    return count;
  }

  /**
   * Resolves the 0-based ordinal of targetEl within an iterable/array of rendered user bubbles.
   */
  function computeUserBubbleIndex(userElements, targetEl) {
    if (!userElements || !targetEl) return -1;
    const list = Array.from(userElements);
    return list.indexOf(targetEl);
  }

  return {
    DEFAULT_ATTACHMENT_FALLBACK_PROMPT,
    sliceHistoryForEdit,
    canSubmitEditedPrompt,
    removeNodesFrom,
    computeUserBubbleIndex
  };
});
