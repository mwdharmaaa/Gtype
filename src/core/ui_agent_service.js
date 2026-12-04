import { AIClient } from "./ai_client.js";

function mainWorldDomRunner(action, target = {}) {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const fireMouse = (el, type, cx, cy) => {
    if (!el) return;
    const opts = { bubbles: true, cancelable: true, composed: true, view: window, clientX: cx, clientY: cy };
    if (typeof PointerEvent !== "undefined" && type.startsWith("pointer")) {
      el.dispatchEvent(new PointerEvent(type, opts));
    } else {
      el.dispatchEvent(new MouseEvent(type, opts));
    }
  };
  const clickCenter = (el, singleToggle = false) => {
    if (!el) return false;
    const r = el.getBoundingClientRect ? el.getBoundingClientRect() : { left: 10, top: 10, width: 20, height: 20 };
    const cx = r.left + Math.max(1, r.width / 2);
    const cy = r.top + Math.max(1, r.height / 2);
    el.focus?.();
    fireMouse(el, "pointerdown", cx, cy);
    fireMouse(el, "mousedown", cx, cy);
    fireMouse(el, "pointerup", cx, cy);
    fireMouse(el, "mouseup", cx, cy);
    fireMouse(el, "click", cx, cy);
    if (!singleToggle && typeof el.click === "function") el.click();
    return true;
  };
  const isVisible = (el) => {
    if (!el || el.isConnected === false) return false;
    const st = window.getComputedStyle(el);
    if (st && (st.display === "none" || st.visibility === "hidden" || st.opacity === "0")) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 || r.height > 0;
  };
  const findMenu = (re, opts = {}) => {
    const nodes = document.querySelectorAll(".goog-menuitem, [role='menuitem'], .ac-row, [role='option']");
    for (const el of nodes) {
      if (!isVisible(el)) continue;
      if (opts.excludeItem === el) continue;
      if (opts.requireLeaf && el.getAttribute("aria-haspopup") === "true") continue;
      if (opts.excludeContainer && el.closest("[role='menu'], .goog-menu") === opts.excludeContainer) continue;
      const txt = [el.innerText, el.textContent, el.getAttribute("aria-label")].filter(Boolean).some((s) => re.test(s.trim()));
      if (txt) return el;
    }
    return null;
  };

  return (async () => {
    if (action === "menu_search" || action === "insert_page_break") {
      const omniBtn = document.getElementById("docs-omnibox-toolbar") ||
        document.querySelector("[data-tooltip*='Telusuri menu' i], [aria-label*='Telusuri menu' i], [aria-label*='Search the menus' i]");
      if (omniBtn && isVisible(omniBtn)) clickCenter(omniBtn);
      else document.dispatchEvent(new KeyboardEvent("keydown", { key: "/", code: "Slash", keyCode: 191, which: 191, altKey: true, bubbles: true }));
      await wait(120);
      const input = document.getElementById("docs-omnibox-input") ||
        document.querySelector("input[aria-label*='Telusuri menu' i], input[aria-label*='Search the menus' i]");
      const query = target.query || (document.getElementById("docs-insert-menu")?.textContent?.match(/sisipkan/i) ? "Batas halaman" : "Page break");
      if (input && isVisible(input)) {
        input.focus();
        input.value = query;
        input.dispatchEvent(new Event("input", { bubbles: true }));
        await wait(160);
        const escapedQuery = String(query).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const match = findMenu(new RegExp(escapedQuery, "i"));
        if (match) clickCenter(match);
        else input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true }));
        return { success: true, method: "main_omnibox", query };
      }
    }
    if (action === "click_element" && target.selector) {
      try {
        const el = document.querySelector(target.selector);
        if (el && isVisible(el)) return { success: clickCenter(el), method: "main_click" };
      } catch (err) {
        return { success: false, error: `Invalid CSS selector: ${err?.message || target.selector}` };
      }
    }
    return { success: false, error: `MAIN world action did not resolve: ${action}` };
  })();
}

export const UiAgentService = {
  async executeMainWorldAction(tabId, action, target = {}) {
    if (!tabId || typeof chrome === "undefined" || !chrome.scripting?.executeScript) {
      return { success: false, error: "chrome.scripting unavailable" };
    }
    try {
      const results = await chrome.scripting.executeScript({
        target: { tabId },
        world: "MAIN",
        func: mainWorldDomRunner,
        args: [action, target]
      });
      return results?.[0]?.result || { success: false, error: "Empty MAIN world result" };
    } catch (err) {
      return { success: false, error: err?.message || String(err) };
    }
  },

  parseUiPlanResponse(raw) {
    const cleaned = String(raw || "").replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
    if (!cleaned) return { done: true, rationale: "Empty response" };
    try {
      const parsed = JSON.parse(cleaned);
      return parsed && typeof parsed === "object" ? parsed : { done: true, rationale: "Invalid response" };
    } catch {
      const objMatch = cleaned.match(/\{[\s\S]*\}/);
      if (objMatch) {
        try {
          const recovered = JSON.parse(objMatch[0]);
          if (recovered && typeof recovered === "object") return recovered;
        } catch {}
      }
      return { done: true, rationale: "Invalid JSON response" };
    }
  },

  async planNextUiStep(settings, { goal, step, uiState, history = [] }) {
    const prompt = [
      "Kamu adalah autonomous Google Docs UI controller seperti Extester.",
      `TUJUAN USER: ${goal}`,
      `LANGKAH KE: ${step}`,
      `RIWAYAT LANGKAH: ${JSON.stringify(history.slice(-4))}`,
      `ELEMEN UI TERLIHAT SEKARANG: ${JSON.stringify((uiState?.elements || []).slice(0, 45))}`,
      "Balas HANYA JSON valid:",
      '{ "done": false, "rationale": "alasan singkat", "action": { "type": "click_element|hover_element|fill_input|press_key|menu_search|click_menu_path|wait_ms", "selector": "...", "value": "...", "key": "...", "query": "...", "path": ["..."] } }',
      'Gunakan "done": true jika tujuan sudah tercapai.'
    ].join("\n");

    const raw = await AIClient.generate(settings, prompt);
    return this.parseUiPlanResponse(raw);
  }
};
