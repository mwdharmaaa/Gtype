/**
 * mana.ai - Prompt Template Picker UI
 * Popover menu that pastes reusable prompt templates directly into the active input board.
 */
(function initManaTemplatePickerUI(root) {
  "use strict";

  function attachTemplatePicker({ buttonEl, menuEl, textareaEl, onAfterPaste, onStatus }) {
    if (!buttonEl || !menuEl || !textareaEl) return null;

    const library = root.ManaPromptLibrary || root.GTyipePromptLibrary;
    const templates = library?.getTemplates?.() || [];

    function renderMenu() {
      menuEl.innerHTML = "";
      const head = document.createElement("div");
      head.className = "mana-template-menu-head";
      head.textContent = "Template Prompt (Klik untuk Tempel ke Board)";
      menuEl.appendChild(head);

      for (const tpl of templates) {
        const item = document.createElement("button");
        item.type = "button";
        item.className = "mana-template-item";
        item.dataset.templateId = tpl.id;

        const top = document.createElement("div");
        top.className = "mana-template-item-top";

        const title = document.createElement("span");
        title.className = "mana-template-title";
        title.textContent = tpl.title;

        const badge = document.createElement("span");
        badge.className = "mana-template-badge";
        badge.textContent = tpl.badge || "Preset";

        top.appendChild(title);
        top.appendChild(badge);

        const desc = document.createElement("div");
        desc.className = "mana-template-desc";
        desc.textContent = tpl.description;

        item.appendChild(top);
        item.appendChild(desc);

        item.onclick = (e) => {
          e.stopPropagation();
          const applied = library?.pasteTemplateToInput?.(textareaEl, tpl.id, onAfterPaste);
          menuEl.style.display = "none";
          if (applied && typeof onStatus === "function") {
            onStatus(`Template "${applied.title}" ditempel ke board ketik.`);
          }
        };
        menuEl.appendChild(item);
      }
    }

    renderMenu();

    buttonEl.onclick = (e) => {
      e.stopPropagation();
      const isOpen = menuEl.style.display === "block";
      menuEl.style.display = isOpen ? "none" : "block";
    };

    document.addEventListener("click", (e) => {
      if (menuEl.style.display !== "block") return;
      if (!menuEl.contains(e.target) && e.target !== buttonEl && !buttonEl.contains(e.target)) {
        menuEl.style.display = "none";
      }
    });

    return {
      close: () => { menuEl.style.display = "none"; },
      refresh: renderMenu
    };
  }

  const api = { attachTemplatePicker };
  root.ManaTemplatePickerUI = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
