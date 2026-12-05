/**
 * mana.ai - Embedded AI Workspace in Google Docs
 * Wide-screen multi-provider AI assistant with bottom-right "ask mana" dock (Alt+G),
 * Penulis Pro collaborator mode, Reviewer audit mode, Prompt Templates, and autonomous Docs typing.
 * Zero emojis and pure monochrome dark theme.
 */

(function initGeminiWebExtension() {
  if (window.__docsGeminiAgentInitialized) return;
  window.__docsGeminiAgentInitialized = true;

  // ==========================================================================
  // Helper: Escape HTML & Render Markdown
  // ==========================================================================
  function escapeHtml(str) {
    if (!str || typeof str !== "string") return "";
    return str
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function renderMarkdown(text) {
    if (!text || typeof text !== "string") return "";
    let safe = escapeHtml(text);

    // Code blocks: ```code```
    safe = safe.replace(/```([a-z0-9_-]*)\n([\s\S]*?)```/gi, (m, lang, code) => {
      return `<pre><code>${code.trim()}</code></pre>`;
    });

    // Inline code: `code`
    safe = safe.replace(/`([^`]+)`/g, "<code>$1</code>");

    // Headings: ###, ##, #
    safe = safe.replace(/^### (.*$)/gim, "<h3>$1</h3>");
    safe = safe.replace(/^## (.*$)/gim, "<h2>$1</h2>");
    safe = safe.replace(/^# (.*$)/gim, "<h1>$1</h1>");

    // Bold: **text** or __text__
    safe = safe.replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>");
    safe = safe.replace(/__(.*?)__/g, "<strong>$1</strong>");

    // Italic: *text* or _text_
    safe = safe.replace(/\*(.*?)\*/g, "<em>$1</em>");
    safe = safe.replace(/_([^_]+)_/g, "<em>$1</em>");

    // Blockquotes: > text
    safe = safe.replace(/^> (.*$)/gim, "<blockquote>$1</blockquote>");

    // Unordered lists
    safe = safe.replace(/^\s*[\*\-]\s+(.*$)/gim, "<li>$1</li>");
    safe = safe.replace(/(<li>[\s\S]*?<\/li>)/gi, "<ul>$1</ul>");
    safe = safe.replace(/<\/ul>\s*<ul>/g, "");

    // Split paragraphs
    const paras = safe.split(/\n{2,}/);
    return paras.map(p => {
      p = p.trim();
      if (!p) return "";
      if (p.startsWith("<h1>") || p.startsWith("<h2>") || p.startsWith("<h3>") ||
          p.startsWith("<ul>") || p.startsWith("<pre>") || p.startsWith("<blockquote>")) {
        return p;
      }
      return `<p>${p.replace(/\n/g, "<br>")}</p>`;
    }).join("\n");
  }

  // ==========================================================================
  // Helper: Parse AI Response for Discussion vs Clean Draft
  // ==========================================================================
  function parseResponseDraft(rawText, options = {}) {
    if (window.GTyipeResponseParser?.parseResponseDraft) {
      return window.GTyipeResponseParser.parseResponseDraft(rawText, options);
    }
    return {
      discussionText: typeof rawText === "string" ? rawText : "",
      draftText: typeof rawText === "string" ? rawText : "",
      clarification: null,
      formatPlan: null,
      hasDraft: false,
      hasClarification: false,
      hasFormatActions: false
    };
  }

  // ==========================================================================
  // Document Context Extraction
  // ==========================================================================
  function getDocTitle() {
    const titleInput = document.querySelector(".docs-title-input") || document.querySelector("#docs-title-widget input");
    if (titleInput && titleInput.value && titleInput.value.trim()) {
      return titleInput.value.trim();
    }
    const rawTitle = document.title || "";
    const cleaned = rawTitle.replace(/\s*-\s*Google (?:Dokumen|Docs).*$/i, "").trim();
    return cleaned || "Dokumen Google Docs";
  }

  function getSelectedDocText() {
    try {
      const iframe = document.querySelector(".docs-texteventtarget-iframe");
      if (iframe && iframe.contentDocument) {
        const frameSel = iframe.contentDocument.getSelection()?.toString().trim();
        if (frameSel) return frameSel;
      }
    } catch {}
    return window.getSelection()?.toString().trim() || "";
  }

  // ==========================================================================
  // DOM Mount: Bottom-Right Dock & Wide Gemini Web Overlay
  // ==========================================================================
  const root = document.createElement("div");
  root.id = "docs-gemini-agent-root";
  root.innerHTML = `
    <!-- Bottom-Right Floating Dock Navigation (ask mana) -->
    <div id="gemini-dock-nav" class="gemini-dock-nav" title="Buka mana.ai (Alt+G)">
      <svg class="gemini-dock-sparkle" viewBox="0 0 24 24" fill="currentColor">
        <path d="M12 2L14.4 9.6L22 12L14.4 14.4L12 22L9.6 14.4L2 12L9.6 9.6L12 2Z"/>
      </svg>
      <span class="gemini-dock-title">ask mana</span>
      <span id="gemini-dock-status" class="gemini-dock-status-text"></span>
      <button type="button" id="gemini-dock-control-btn" class="gemini-dock-action-btn" style="display: none;" title="Hentikan / Lanjutkan Pengetikan">
        <span id="gemini-dock-control-icon"><svg viewBox="0 0 24 24" fill="currentColor" width="12" height="12"><rect x="6" y="5" width="4" height="14"/><rect x="14" y="5" width="4" height="14"/></svg></span>
        <span id="gemini-dock-control-label">Hentikan</span>
      </button>
      <span class="gemini-dock-shortcut">Alt+G</span>
    </div>

    <!-- Wide Gemini Web Overlay -->
    <div id="gemini-wide-overlay" class="gemini-wide-overlay" style="display: none;">
      <div id="gemini-wide-backdrop" class="gemini-wide-backdrop"></div>
      
      <div id="gemini-wide-window" class="gemini-wide-window mode-wide">
        <!-- Header Bar -->
        <div class="gemini-window-header">
          <div class="gemini-header-left">
            <button type="button" id="gemini-toggle-sidebar" class="gemini-icon-btn" title="Buka/Tutup Sidebar">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18">
                <line x1="3" y1="12" x2="21" y2="12"></line>
                <line x1="3" y1="6" x2="21" y2="6"></line>
                <line x1="3" y1="18" x2="21" y2="18"></line>
              </svg>
            </button>
            <div class="gemini-brand-badge">
              <svg class="gemini-brand-sparkle" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 2L14.4 9.6L22 12L14.4 14.4L12 22L9.6 14.4L2 12L9.6 9.6L12 2Z"/>
              </svg>
              <span class="gemini-brand-title">mana.ai</span>
              <select id="gemini-model-select" class="gemini-model-select" aria-label="Pilih provider dan model AI" title="Pilih Provider & Model AI">
                <optgroup label="Google Gemini" data-provider="gemini">
                  <option value="gemini::gemini-3.8-flash">Gemini 3.8 Flash</option>
                  <option value="gemini::gemini-3.8-pro">Gemini 3.8 Pro</option>
                  <option value="gemini::gemini-4-hydrogen">Gemini 4 Hydrogen</option>
                  <option value="gemini::gemini-4-carbon">Gemini 4 Carbon</option>
                  <option value="gemini::gemini-3.6-flash">Gemini 3.6 Flash</option>
                </optgroup>
                <optgroup label="OpenAI" data-provider="openai">
                  <option value="openai::gpt-4o">GPT-4o</option>
                  <option value="openai::gpt-4.1">GPT-4.1</option>
                  <option value="openai::o3-mini">o3-mini</option>
                </optgroup>
                <optgroup label="Anthropic Claude" data-provider="anthropic">
                  <option value="anthropic::claude-sonnet-4-5">Claude Sonnet 4.5</option>
                  <option value="anthropic::claude-3-7-sonnet-latest">Claude 3.7 Sonnet</option>
                  <option value="anthropic::claude-3-5-haiku-latest">Claude 3.5 Haiku</option>
                </optgroup>
                <optgroup label="OpenRouter" data-provider="openrouter">
                  <option value="openrouter::anthropic/claude-sonnet-4">Claude Sonnet 4 (OR)</option>
                  <option value="openrouter::openai/gpt-4o">GPT-4o (OR)</option>
                  <option value="openrouter::google/gemini-2.5-pro">Gemini 2.5 Pro (OR)</option>
                  <option value="openrouter::deepseek/deepseek-chat-v3-0324">DeepSeek V3 (OR)</option>
                </optgroup>
                <optgroup label="OpenCode Go (Langganan)" data-provider="opencode-go">
                  <option value="opencode-go::glm-5.4">GLM-5.4 (Go)</option>
                  <option value="opencode-go::glm-5.3">GLM-5.3 (Go)</option>
                  <option value="opencode-go::glm-5.3-flash">GLM-5.3-Flash (Go)</option>
                  <option value="opencode-go::kimi-k3.1-pro">Kimi K3.1 Pro (Go)</option>
                  <option value="opencode-go::kimi-k3">Kimi K3 (Go)</option>
                  <option value="opencode-go::deepseek-v4.1-flash">DeepSeek V4.1 Flash (Go)</option>
                  <option value="opencode-go::deepseek-v4-pro">DeepSeek V4 Pro (Go)</option>
                  <option value="opencode-go::minimax-m4">MiniMax M4 (Go)</option>
                  <option value="opencode-go::minimax-m3.1-flash">MiniMax M3.1 Flash (Go)</option>
                  <option value="opencode-go::qwen4-max">Qwen4 Max (Go)</option>
                  <option value="opencode-go::qwen3.8-max">Qwen3.8 Max (Go)</option>
                  <option value="opencode-go::gpt-6-luna">GPT-6 Luna (Go)</option>
                  <option value="opencode-go::claude-haiku-5-5">Claude Haiku 5.5 (Go)</option>
                  <option value="opencode-go::gemini-4-argon">Gemini 4 Argon (Go)</option>
                  <option value="opencode-go::grok-4.7">Grok 4.7 (Go)</option>
                </optgroup>
                <optgroup label="OpenCode Zen (Balance)" data-provider="opencode">
                  <option value="opencode::deepseek-v4-pro">DeepSeek V4 Pro (Zen)</option>
                  <option value="opencode::deepseek-v4.1-flash">DeepSeek V4.1 Flash (Zen)</option>
                  <option value="opencode::gpt-6.1-sol">GPT-6.1 Sol (Zen)</option>
                  <option value="opencode::claude-sonnet-5.5">Claude Sonnet 5.5 (Zen)</option>
                  <option value="opencode::qwen3.6-plus-free">Qwen 3.6 Plus Free (Zen)</option>
                  <option value="opencode::glm-5.3">GLM-5.3 (Zen)</option>
                </optgroup>
                <optgroup label="Custom Endpoint" data-provider="custom" id="mana-custom-optgroup">
                  <option value="custom::custom-model">Custom Model</option>
                </optgroup>
              </select>
              <button type="button" id="mana-open-settings-btn" class="gemini-icon-btn mana-gear-btn" title="Pengaturan Provider & API Key">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="15" height="15">
                  <circle cx="12" cy="12" r="3"></circle>
                  <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"></path>
                </svg>
              </button>
            </div>
          </div>

          <div class="gemini-header-center">
            <span id="gemini-doc-meta-title" class="gemini-doc-meta-title">Dokumen Google Docs</span>
            <span id="gemini-page-format-chip" class="gemini-page-format-chip">Arial 12pt • Justify</span>
            <button type="button" id="gemini-health-badge-btn" class="gemini-health-badge-btn" title="Diagnosa Dokter Dokumen (Klik untuk Konsultasi)">
              <span class="health-pulse-dot"></span>
              <span id="gemini-health-badge-label">Dokter: 100%</span>
            </button>
            <button type="button" id="gemini-window-control-btn" class="gemini-window-control-btn" style="display: none;" title="Hentikan / Lanjutkan Pengetikan">
              <span id="gemini-window-control-icon"><svg viewBox="0 0 24 24" fill="currentColor" width="12" height="12"><rect x="6" y="5" width="4" height="14"/><rect x="14" y="5" width="4" height="14"/></svg></span>
              <span id="gemini-window-control-label">Hentikan</span>
            </button>
          </div>

          <div class="gemini-header-right">
            <button type="button" id="gemini-btn-split" class="gemini-icon-btn" title="Mode Layar Terpisah / Penuh">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16">
                <rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect>
                <line x1="12" y1="3" x2="12" y2="21"></line>
              </svg>
            </button>
            <button type="button" id="gemini-btn-minimize" class="gemini-icon-btn" title="Perkecil ke Dock (Esc)">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16">
                <line x1="5" y1="12" x2="19" y2="12"></line>
              </svg>
            </button>
            <button type="button" id="gemini-btn-close" class="gemini-icon-btn danger" title="Tutup Window">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16">
                <line x1="18" y1="6" x2="6" y2="18"></line>
                <line x1="6" y1="6" x2="18" y2="18"></line>
              </svg>
            </button>
          </div>
        </div>

        <!-- Window Body: Sidebar + Main Canvas -->
        <div class="gemini-window-body">
          <!-- Collapsible Sidebar -->
          <div id="gemini-sidebar" class="gemini-sidebar">
            <button type="button" id="gemini-new-chat" class="gemini-new-chat-btn">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16">
                <line x1="12" y1="5" x2="12" y2="19"></line>
                <line x1="5" y1="12" x2="19" y2="12"></line>
              </svg>
              <span>+ Chat Baru</span>
            </button>

            <div class="gemini-sidebar-section-title">Format Dokumen</div>
            <div class="gemini-page-format-card">
              <div class="gemini-format-row">
                <span class="gemini-format-label">Font</span>
                <span id="gemini-sidebar-font" class="gemini-format-val">Memindai...</span>
              </div>
              <div class="gemini-format-row">
                <span class="gemini-format-label">Spasi</span>
                <span id="gemini-sidebar-spacing" class="gemini-format-val">1.5 spasi</span>
              </div>
              <div class="gemini-format-row">
                <span class="gemini-format-label">Perataan</span>
                <span id="gemini-sidebar-align" class="gemini-format-val">Justify</span>
              </div>
              <div class="gemini-format-row">
                <span class="gemini-format-label">Gaya</span>
                <span id="gemini-sidebar-tone" class="gemini-format-val">Skripsi Formal</span>
              </div>
              <button type="button" id="gemini-relearn-btn" class="gemini-relearn-btn" title="Kalibrasi ulang font ke standar baku 12pt">
                Kalibrasi Baku 12pt
              </button>
            </div>

            <div class="gemini-sidebar-section-title">Dokter Dokumen (Audit Naskah)</div>
            <div class="gemini-page-format-card gemini-health-sidebar-card">
              <div class="gemini-format-row">
                <span class="gemini-format-label">Skor Naskah</span>
                <span id="gemini-sidebar-health-score" class="gemini-format-val health-good">100/100</span>
              </div>
              <div class="gemini-format-row">
                <span class="gemini-format-label">Status</span>
                <span id="gemini-sidebar-health-status" class="gemini-format-val">Sangat Prima</span>
              </div>
              <div id="gemini-sidebar-health-desc" class="gemini-health-mini-desc">Tipografi & PUEBI siap diaudit</div>
              <button type="button" id="gemini-health-run-audit" class="gemini-relearn-btn" title="Jalankan audit naskah komprehensif">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="14" height="14" style="vertical-align: middle; margin-right: 4px;"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"></polyline></svg>Audit Dokter Dokumen
              </button>
            </div>

            <div class="gemini-sidebar-section-title">Riwayat Sesi</div>
            <div id="gemini-history-list" class="gemini-history-list"></div>

            <div class="gemini-sidebar-footer">
              <button type="button" id="gemini-clear-chat" class="gemini-clear-btn">Bersihkan Percakapan</button>
            </div>
          </div>

          <!-- Center Main Chat Area -->
          <div class="gemini-chat-area">
            <div id="gemini-chat-scroll" class="gemini-chat-scroll">
              <!-- Welcome State (Real Gemini Web Layout) -->
              <div id="gemini-welcome-container" class="gemini-welcome-container">
                <div class="gemini-welcome-heading">
                  <div class="gemini-welcome-hello">Halo,</div>
                  <div class="gemini-welcome-subtitle">Ada yang bisa kubantu tulis hari ini?</div>
                </div>
                <div class="gemini-cards-grid">
                  <div class="gemini-prompt-card" data-prompt="Tuliskan Bab 1 Pendahuluan lengkap dengan latar belakang masalah 4 alinea deduktif, identifikasi masalah, rumusan masalah, dan tujuan penelitian berbobot akademik tinggi">
                    <div class="gemini-card-header">Buat Bab 1 Pendahuluan</div>
                    <div class="gemini-card-desc">Susun latar belakang 4 alinea deduktif, rumusan masalah, dan tujuan penelitian formal.</div>
                  </div>
                  <div class="gemini-prompt-card" data-prompt="Review teks yang sedang saya pilih di dokumen, analisis celah argumennya, dan berikan revisi yang lebih tajam dan akademis">
                    <div class="gemini-card-header">Review & Koreksi Tulisan</div>
                    <div class="gemini-card-desc">Kritisi alur logika, periksa kesesuaian PUEBI, dan perbaiki formulasi kalimat.</div>
                  </div>
                  <div class="gemini-prompt-card" data-prompt="Bantu susun outline dan kerangka penelitian yang komprehensif mulai dari Bab 1 hingga Bab 5">
                    <div class="gemini-card-header">Susun Outline Penelitian</div>
                    <div class="gemini-card-desc">Rancang kerangka bab dari Bab 1 sampai Bab 5 secara sistematis.</div>
                  </div>
                  <div class="gemini-prompt-card" data-prompt="Parafrase kalimat/paragraf ini menjadi gaya bahasa akademik formal dengan sudut pandang pasif objektif dan bernas">
                    <div class="gemini-card-header">Parafrase Akademik Formal</div>
                    <div class="gemini-card-desc">Ubah register bahasa agar bernas, ilmiah, dan bebas dari redundansi kata.</div>
                  </div>
                </div>
              </div>

              <!-- Message Stream -->
              <div id="gemini-messages-list" class="gemini-messages-list"></div>
            </div>

            <!-- Bottom Floating Prompt Bar -->
            <div class="gemini-prompt-bar-area">
              <div class="gemini-quick-chips-row">
                <button type="button" class="gemini-chip-btn highlight" data-prompt="Jalankan Dokter Dokumen: analisa kesehatan tipografi, PUEBI, dan kelengkapan struktur naskah ini serta berikan solusi perbaikannya">Dokter Dokumen</button>
                <button type="button" class="gemini-chip-btn highlight" data-prompt="Ubah format dokumen ini menjadi standar skripsi: font Times New Roman 12pt, margin 4-4-3-3 cm, kertas A4, spasi 1.5, rata kanan-kiri">Format Skripsi (4-4-3-3)</button>
                <button type="button" class="gemini-chip-btn highlight" data-prompt="Tambahkan penomoran halaman menggunakan fitur Google Docs di tengah bawah (footer), mulai dari angka 1, dan tampilkan di semua halaman">Nomor Halaman</button>
                <button type="button" class="gemini-chip-btn" data-prompt="Sisipkan Daftar Isi native Google Docs dengan gaya dotted di posisi kursor sekarang">Daftar Isi Native</button>
                <button type="button" class="gemini-chip-btn" data-prompt="Perbaiki semua kata tidak baku PUEBI di seluruh isi dokumen ini menggunakan findAndReplace dan hapus spasi berlebih antar-paragraf">Rapikan PUEBI & Spasi</button>
                <button type="button" class="gemini-chip-btn" data-prompt="Tulis ulang seluruh isi naskah dokumen aktif dari awal sampai akhir (mencakup semua bab dan subbab yang ada, bukan hanya BAB I; atau fokuskan ke teks yang sedang diseleksi jika ada seleksi) agar alami seperti tulisan peneliti manusia Indonesia: hapus semua frasa klise AI, variasikan panjang kalimat, gunakan kata kerja konkret tanpa mengubah fakta inti, serta pastikan judul bab memakai angka Romawi (BAB I, BAB II, dst.)">Humanize / Anti-Slop</button>
                <button type="button" class="gemini-chip-btn" data-prompt="Analisis dokumen ini secara lengkap: judul, jenis font, ukuran, margin, spasi, struktur semua bab, dan ringkasan isi keseluruhan.">Analisa Dokumen</button>
                <button type="button" class="gemini-chip-btn" data-prompt="Lanjutkan pengetikan naskah dokumen ini langsung dari titik henti terakhir. Tulis alinea selanjutnya secara berkesinambungan dan berbobot tanpa mengulang apa yang sudah ada.">Lanjutkan Naskah</button>
                <button type="button" class="gemini-chip-btn" data-prompt="Tuliskan draf pembuka tentang urgensi topik ini">Draf Pembuka</button>
                <button type="button" class="gemini-chip-btn" data-prompt="Koreksi salah ketik, tanda baca, dan tata bahasa PUEBI pada seluruh isi naskah dokumen aktif (semua bab dari awal sampai akhir, atau teks yang sedang diseleksi)">Koreksi PUEBI</button>
                <button type="button" class="gemini-chip-btn" data-prompt="Parafrase seluruh isi naskah dokumen aktif (semua bab dari awal sampai akhir, atau teks yang sedang diseleksi) menggunakan sudut pandang pasif formal dan kohesi alami">Parafrase Formal</button>
                <button type="button" class="gemini-chip-btn" data-prompt="Susun Daftar Isi lengkap dengan perataan dot leaders dan nomor halaman tanpa indentasi tab">Daftar Isi Rapi</button>
                <button type="button" class="gemini-chip-btn" data-prompt="Kritisi argumen pada seluruh isi dokumen aktif (atau bagian yang diseleksi) dan temukan kelemahan logikanya">Kritik Argumen</button>
              </div>

              <div id="gemini-attachment-chips" class="gemini-attachment-chips" style="display: none;"></div>
              <div class="gemini-input-card" id="gemini-input-dropzone">
                <input type="file" id="gemini-attach-input" multiple accept="image/*,.pdf,.docx,.txt,.md,.markdown,.csv,.tsv,.json,.xml,.html,.tex,.bib,.log" style="display: none;">
                <textarea id="gemini-textarea-input" class="gemini-textarea-input" rows="1" placeholder="Tanya apa saja, minta draf bab, atau lampirkan foto/dokumen..."></textarea>
                <div class="gemini-input-bottom-bar">
                  <div class="gemini-input-status-indicator">
                    <span class="gemini-pulse-dot"></span>
                    <span id="gemini-status-text">Siap membantu penulisan dokumen</span>
                  </div>
                  <div class="gemini-input-actions-right">
                    <div class="mana-template-anchor">
                      <button type="button" id="mana-template-btn" class="mana-template-btn" title="Tempel template prompt ke board ketik">Template</button>
                      <div id="mana-template-menu" class="mana-template-menu" style="display: none;"></div>
                    </div>
                    <div class="gemini-mode-toggle" role="tablist" aria-label="Mode Asisten">
                      <button type="button" id="gemini-mode-chat" class="gemini-mode-pill" data-mode="chat" title="Mode tanya jawab dan diskusi isi dokumen tanpa membuat draf otomatis">Diskusi</button>
                      <button type="button" id="mana-mode-collaborator" class="gemini-mode-pill" data-mode="collaborator" title="Kolaborator ahli: bedah ide, koreksi logika, diskusi kerangka sebelum mengetik draf">Penulis Pro</button>
                      <button type="button" id="gemini-mode-draft" class="gemini-mode-pill active" data-mode="discuss" title="Asisten penulisan draf dan rekayasa format Google Docs">Tulis & Format</button>
                      <button type="button" id="mana-mode-reviewer" class="gemini-mode-pill" data-mode="reviewer" title="Audit kritis logika, konsistensi antar-bab, dan PUEBI tanpa menimpa dokumen">Reviewer</button>
                    </div>
                    <button type="button" id="gemini-attach-btn" class="gemini-attach-button" title="Lampirkan foto atau dokumen (PNG, JPG, PDF, DOCX, TXT, CSV)">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16">
                        <path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/>
                      </svg>
                    </button>
                    <button type="button" id="gemini-send-btn" class="gemini-send-button" title="Kirim Prompt (Enter)">
                      <svg viewBox="0 0 24 24" fill="currentColor" width="18" height="18">
                        <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z"/>
                      </svg>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;

  document.body.appendChild(root);

  // ==========================================================================
  // Element References
  // ==========================================================================
  const dockNav = document.getElementById("gemini-dock-nav");
  const dockStatus = document.getElementById("gemini-dock-status");
  const overlay = document.getElementById("gemini-wide-overlay");
  const backdrop = document.getElementById("gemini-wide-backdrop");
  const windowEl = document.getElementById("gemini-wide-window");

  const btnClose = document.getElementById("gemini-btn-close");
  const btnMinimize = document.getElementById("gemini-btn-minimize");
  const btnSplit = document.getElementById("gemini-btn-split");
  const btnToggleSidebar = document.getElementById("gemini-toggle-sidebar");
  const sidebar = document.getElementById("gemini-sidebar");

  const docMetaTitle = document.getElementById("gemini-doc-meta-title");
  const headerFormatChip = document.getElementById("gemini-page-format-chip");
  const healthBadgeBtn = document.getElementById("gemini-health-badge-btn");
  const healthBadgeLabel = document.getElementById("gemini-health-badge-label");
  const sidebarFont = document.getElementById("gemini-sidebar-font");
  const sidebarSpacing = document.getElementById("gemini-sidebar-spacing");
  const sidebarAlign = document.getElementById("gemini-sidebar-align");
  const sidebarTone = document.getElementById("gemini-sidebar-tone");
  const btnRelearn = document.getElementById("gemini-relearn-btn");
  const sidebarHealthScore = document.getElementById("gemini-sidebar-health-score");
  const sidebarHealthStatus = document.getElementById("gemini-sidebar-health-status");
  const sidebarHealthDesc = document.getElementById("gemini-sidebar-health-desc");
  const btnRunAudit = document.getElementById("gemini-health-run-audit");

  const btnNewChat = document.getElementById("gemini-new-chat");
  const btnClearChat = document.getElementById("gemini-clear-chat");
  const historyList = document.getElementById("gemini-history-list");

  const dockControlBtn = document.getElementById("gemini-dock-control-btn");
  const dockControlIcon = document.getElementById("gemini-dock-control-icon");
  const dockControlLabel = document.getElementById("gemini-dock-control-label");

  const windowControlBtn = document.getElementById("gemini-window-control-btn");
  const windowControlIcon = document.getElementById("gemini-window-control-icon");
  const windowControlLabel = document.getElementById("gemini-window-control-label");

  const chatScroll = document.getElementById("gemini-chat-scroll");
  const welcomeContainer = document.getElementById("gemini-welcome-container");
  const messagesList = document.getElementById("gemini-messages-list");

  const textareaInput = document.getElementById("gemini-textarea-input");
  const sendBtn = document.getElementById("gemini-send-btn");
  const attachBtn = document.getElementById("gemini-attach-btn");
  const attachInput = document.getElementById("gemini-attach-input");
  const attachChipsEl = document.getElementById("gemini-attachment-chips");
  const inputDropzone = document.getElementById("gemini-input-dropzone");
  const statusText = document.getElementById("gemini-status-text");
  const btnModeChat = document.getElementById("gemini-mode-chat");
  const btnModeCollaborator = document.getElementById("mana-mode-collaborator");
  const btnModeDraft = document.getElementById("gemini-mode-draft");
  const btnModeReviewer = document.getElementById("mana-mode-reviewer");
  const modelSelect = document.getElementById("gemini-model-select");
  const openSettingsBtn = document.getElementById("mana-open-settings-btn");
  const templateBtn = document.getElementById("mana-template-btn");
  const templateMenu = document.getElementById("mana-template-menu");

  // ==========================================================================
  // State Management
  // ==========================================================================
  let isWindowOpen = false;
  let isSplitMode = false;
  let overlayMode = "discuss"; // "chat" | "collaborator" | "discuss" | "reviewer"
  let activePageProfile = null;
  let chatHistory = []; // [{ role: "user" | "model", text: string, attachments?: array }]
  let pendingAttachments = [];
  let isTypingInProgress = false;

  const VALID_OVERLAY_MODES = new Set(["chat", "collaborator", "discuss", "reviewer"]);

  function setOverlayMode(mode) {
    overlayMode = VALID_OVERLAY_MODES.has(mode) ? mode : "discuss";
    btnModeChat?.classList.toggle("active", overlayMode === "chat");
    btnModeCollaborator?.classList.toggle("active", overlayMode === "collaborator");
    btnModeDraft?.classList.toggle("active", overlayMode === "discuss");
    btnModeReviewer?.classList.toggle("active", overlayMode === "reviewer");
    if (overlayMode === "chat") {
      textareaInput.placeholder = "Diskusikan isi dokumen, tanya argumen, atau cek daftar pustaka (hanya diskusi)...";
      statusText.textContent = "Mode Diskusi aktif: tanya jawab sesuai isi dokumen tanpa membuat draf.";
    } else if (overlayMode === "collaborator") {
      textareaInput.placeholder = "Ceritakan ide, topik, atau instruksi kamu - kita bedah kerangka & sudut pandangnya dulu...";
      statusText.textContent = "Mode Penulis Pro aktif: analisis mendalam, koreksi logika & klarifikasi sebelum mengetik.";
    } else if (overlayMode === "reviewer") {
      textareaInput.placeholder = "Minta audit kritis logika, konsistensi antar-bab, atau PUEBI naskah aktif...";
      statusText.textContent = "Mode Reviewer aktif: audit tajam & saran perbaikan tanpa menimpa dokumen.";
    } else {
      textareaInput.placeholder = "Tanya apa saja, minta draf bab, atau lampirkan foto/dokumen...";
      statusText.textContent = "Mode Tulis & Format aktif. Siap menyusun draf dan memformat Docs.";
    }
  }
  if (btnModeChat) btnModeChat.onclick = () => setOverlayMode("chat");
  if (btnModeCollaborator) btnModeCollaborator.onclick = () => setOverlayMode("collaborator");
  if (btnModeDraft) btnModeDraft.onclick = () => setOverlayMode("discuss");
  if (btnModeReviewer) btnModeReviewer.onclick = () => setOverlayMode("reviewer");

  window.ManaTemplatePickerUI?.attachTemplatePicker?.({
    buttonEl: templateBtn,
    menuEl: templateMenu,
    textareaEl: textareaInput,
    onAfterPaste: () => autoResizeTextarea(),
    onStatus: (msg) => { statusText.textContent = msg; }
  });

  const providerModalCtrl = window.ManaProviderSettingsModal?.createSettingsModal?.({
    hostEl: windowEl,
    onSaved: () => {
      syncActiveModelSelect();
      statusText.textContent = "Pengaturan provider & API Key mana.ai tersimpan.";
    }
  });
  if (openSettingsBtn && providerModalCtrl) {
    openSettingsBtn.onclick = (e) => {
      e.stopPropagation();
      providerModalCtrl.open();
    };
  }

  function renderPendingOverlayAttachments() {
    if (!attachChipsEl) return;
    attachChipsEl.innerHTML = "";
    if (pendingAttachments.length === 0) {
      attachChipsEl.style.display = "none";
      return;
    }
    attachChipsEl.style.display = "flex";
    const fmtSize = window.GTyipeAttachments?.formatSize || ((b) => `${b} B`);
    pendingAttachments.forEach((att, idx) => {
      const chip = document.createElement("div");
      chip.className = "gemini-att-chip";
      if (att.kind === "inline" && att.mimeType?.startsWith("image/") && att.data) {
        const img = document.createElement("img");
        img.className = "gemini-att-thumb";
        img.src = `data:${att.mimeType};base64,${att.data}`;
        img.alt = att.name;
        chip.appendChild(img);
      }
      const lbl = document.createElement("span");
      lbl.className = "gemini-att-name";
      lbl.textContent = `${att.name} (${fmtSize(att.sizeBytes || 0)})`;
      chip.appendChild(lbl);

      const rm = document.createElement("button");
      rm.type = "button";
      rm.className = "gemini-att-remove";
      rm.textContent = "x";
      rm.onclick = () => {
        pendingAttachments.splice(idx, 1);
        renderPendingOverlayAttachments();
      };
      chip.appendChild(rm);
      attachChipsEl.appendChild(chip);
    });
  }

  async function addOverlayAttachmentFiles(fileList) {
    const utils = window.GTyipeAttachments;
    if (!utils || !fileList || fileList.length === 0) return;
    try {
      const processed = [];
      for (const file of Array.from(fileList)) {
        processed.push(await utils.processFile(file));
      }
      pendingAttachments = utils.validateAttachmentBatch(pendingAttachments, processed);
      renderPendingOverlayAttachments();
      statusText.textContent = `${pendingAttachments.length} lampiran siap dikirim ke mana.ai.`;
    } catch (err) {
      statusText.textContent = `Lampiran gagal: ${err.message}`;
    }
  }

  if (attachBtn && attachInput) {
    attachBtn.onclick = () => attachInput.click();
    attachInput.onchange = () => {
      addOverlayAttachmentFiles(attachInput.files);
      attachInput.value = "";
    };
  }
  if (textareaInput) {
    textareaInput.addEventListener("paste", (e) => {
      const files = Array.from(e.clipboardData?.files || []);
      if (files.length > 0) {
        e.preventDefault();
        addOverlayAttachmentFiles(files);
      }
    });
  }
  if (inputDropzone) {
    inputDropzone.addEventListener("dragover", (e) => {
      e.preventDefault();
      inputDropzone.classList.add("drag-over");
    });
    inputDropzone.addEventListener("dragleave", () => {
      inputDropzone.classList.remove("drag-over");
    });
    inputDropzone.addEventListener("drop", (e) => {
      e.preventDefault();
      inputDropzone.classList.remove("drag-over");
      if (e.dataTransfer?.files?.length) {
        addOverlayAttachmentFiles(e.dataTransfer.files);
      }
    });
  }

  // ==========================================================================
  // Auto-resize Textarea
  // ==========================================================================
  function autoResizeTextarea() {
    textareaInput.style.height = "auto";
    const nextH = Math.min(textareaInput.scrollHeight, 180);
    textareaInput.style.height = `${nextH}px`;
  }
  textareaInput.addEventListener("input", autoResizeTextarea);

  // ==========================================================================
  // Window Toggle & Modes
  // ==========================================================================
  function setWindowVisible(visible) {
    isWindowOpen = visible;
    if (visible) {
      overlay.style.display = "flex";
      updateHeaderDocInfo();
      updateLearnedPageProfile(false);
      sessionCtrl?.refreshSessions?.();
      setTimeout(() => {
        textareaInput.focus();
        autoResizeTextarea();
      }, 60);
    } else {
      overlay.style.display = "none";
    }
  }

  function toggleWindow() {
    setWindowVisible(!isWindowOpen);
  }

  dockNav.onclick = () => toggleWindow();
  backdrop.onclick = () => setWindowVisible(false);
  btnClose.onclick = () => setWindowVisible(false);
  btnMinimize.onclick = () => setWindowVisible(false);

  // Split View Mode (50% left Gemini, 50% right Google Docs)
  btnSplit.onclick = () => {
    isSplitMode = !isSplitMode;
    if (isSplitMode) {
      windowEl.classList.remove("mode-wide");
      windowEl.classList.add("mode-split");
      btnSplit.title = "Mode Layar Penuh (Wide View)";
    } else {
      windowEl.classList.remove("mode-split");
      windowEl.classList.add("mode-wide");
      btnSplit.title = "Mode Layar Terpisah (Split View)";
    }
  };

  // Toggle Sidebar
  btnToggleSidebar.onclick = () => {
    sidebar.classList.toggle("collapsed");
  };

  // ==========================================================================
  // Unified Navigation: Pause / Resume Typing Controller
  // ==========================================================================
  const PAUSE_ICON_SVG = '<svg viewBox="0 0 24 24" fill="currentColor" width="12" height="12"><rect x="6" y="5" width="4" height="14"/><rect x="14" y="5" width="4" height="14"/></svg>';
  const PLAY_ICON_SVG = '<svg viewBox="0 0 24 24" fill="currentColor" width="12" height="12"><polygon points="6,4 20,12 6,20"/></svg>';

  function syncControlButton(btn, iconEl, labelEl, isPaused) {
    if (!btn) return;
    btn.classList.toggle("paused", Boolean(isPaused));
    if (iconEl) iconEl.innerHTML = isPaused ? PLAY_ICON_SVG : PAUSE_ICON_SVG;
    if (labelEl) labelEl.textContent = isPaused ? "Lanjutkan" : "Hentikan";
    btn.title = isPaused ? "Lanjutkan pengetikan draf ke Google Docs" : "Hentikan sementara pengetikan draf";
  }

  function updatePauseResumeUI(isPaused) {
    syncControlButton(dockControlBtn, dockControlIcon, dockControlLabel, isPaused);
    syncControlButton(windowControlBtn, windowControlIcon, windowControlLabel, isPaused);
  }

  function handleTogglePauseResume(e) {
    if (e) {
      e.stopPropagation();
      e.preventDefault();
    }
    if (window.AutoTyper && typeof window.AutoTyper.togglePauseResume === "function") {
      window.AutoTyper.togglePauseResume();
    }
  }

  if (dockControlBtn) dockControlBtn.onclick = handleTogglePauseResume;
  if (windowControlBtn) windowControlBtn.onclick = handleTogglePauseResume;

  // Global Shortcuts: Alt+G to toggle, Escape to close
  window.addEventListener("keydown", (e) => {
    if (e.altKey && (e.key === "g" || e.key === "G" || e.key === "k" || e.key === "K")) {
      e.preventDefault();
      toggleWindow();
      return;
    }
    if (e.key === "Escape" && isWindowOpen) {
      e.preventDefault();
      setWindowVisible(false);
    }
  });

  // ==========================================================================
  // Update Profile & Document Header
  // ==========================================================================
  function updateHeaderDocInfo() {
    if (docMetaTitle) {
      docMetaTitle.textContent = getDocTitle();
      docMetaTitle.title = docMetaTitle.textContent;
    }
  }

  function updateLearnedPageProfile(forceRefresh = false) {
    if (window.PageLearner) {
      activePageProfile = forceRefresh ? window.PageLearner.learnPage() : window.PageLearner.getProfile();
      if (activePageProfile) {
        const fontDesc = `${activePageProfile.fontFamily} ${activePageProfile.fontSize}`;
        if (headerFormatChip) {
          headerFormatChip.textContent = `${fontDesc} • ${activePageProfile.alignment.includes("Justify") ? "Justify" : "Rata Kiri"}`;
        }
        if (sidebarFont) sidebarFont.textContent = fontDesc;
        if (sidebarSpacing) sidebarSpacing.textContent = `Spasi ${activePageProfile.lineSpacing.split(" ")[0]}`;
        if (sidebarAlign) sidebarAlign.textContent = activePageProfile.alignment.includes("Justify") ? "Justify" : "Rata Kiri";
        if (sidebarTone) sidebarTone.textContent = activePageProfile.genreTag || "Skripsi Formal";

        // Update Dokter Dokumen indicators
        if (activePageProfile.docHealth) {
          const h = activePageProfile.docHealth;
          if (healthBadgeLabel) {
            healthBadgeLabel.textContent = `Dokter: ${h.score}%`;
          }
          if (sidebarHealthScore) {
            sidebarHealthScore.textContent = `${h.score}/100`;
            if (h.score >= 90) {
              sidebarHealthScore.style.color = "#34a853";
            } else if (h.score >= 70) {
              sidebarHealthScore.style.color = "#fbbc04";
            } else {
              sidebarHealthScore.style.color = "#ea4335";
            }
          }
          if (sidebarHealthStatus) {
            sidebarHealthStatus.textContent = h.scoreCategory.split(" ")[0];
          }
          if (sidebarHealthDesc) {
            const slopCount = Array.isArray(h.slopIssues) ? h.slopIssues.length : 0;
            sidebarHealthDesc.textContent = `${h.totalIssues} isu terdeteksi (${h.typographyIssues.length} format, ${h.puebiIssues.length} PUEBI, ${slopCount} klise AI)`;
          }
        }
      }
    }
  }

  if (healthBadgeBtn) {
    healthBadgeBtn.onclick = () => {
      submitPrompt("Jalankan Dokter Dokumen: analisa kesehatan tipografi, PUEBI, dan kelengkapan struktur naskah ini serta berikan solusi perbaikannya");
    };
  }

  if (btnRunAudit) {
    btnRunAudit.onclick = () => {
      submitPrompt("Jalankan Dokter Dokumen: analisa kesehatan tipografi, PUEBI, dan kelengkapan struktur naskah ini serta berikan solusi perbaikannya");
    };
  }

  btnRelearn.onclick = async (e) => {
    e.preventDefault();
    statusText.textContent = "Mengalibrasi tipografi Google Docs ke standar 12pt...";
    if (window.AutoTyper && typeof window.AutoTyper.calibrateTo12 === "function") {
      await window.AutoTyper.calibrateTo12();
    }
    updateLearnedPageProfile(true);
    statusText.textContent = "Format dokumen diselaraskan ke standar baku (12 pt).";
  };

  // ==========================================================================
  // Autonomous Typing to Google Docs Engine
  // Sesuai TYPING_PROTOCOL.md: 14pt Center Bab, 12pt Justify Body + 1x Tab, No SpellWiz
  // ==========================================================================
  async function startTypingToDocs(textToType, targetPosition = "end", formatPlan = null) {
    if (!textToType || !textToType.trim()) {
      statusText.textContent = "Tidak ada draf yang dapat dimasukkan.";
      return;
    }

    const cleanContent = (window.AutoTyper && typeof window.AutoTyper.cleanMarkdownForDocs === "function")
      ? window.AutoTyper.cleanMarkdownForDocs(textToType)
      : textToType;

    // Minimize wide overlay or switch to split mode so user sees Docs being typed
    if (!isSplitMode) {
      setWindowVisible(false);
    }

    isTypingInProgress = true;
    dockNav.classList.add("typing");
    dockStatus.textContent = "Menyiapkan posisi & kursor...";
    statusText.textContent = "Memposisikan kursor ke tempat kelanjutan naskah & mengetik...";
    await new Promise((r) => setTimeout(r, 50));

    const formatBuckets = (formatPlan?.actions?.length && window.GTyipeFormatProtocol?.partitionDraftFormatActions)
      ? window.GTyipeFormatProtocol.partitionDraftFormatActions(formatPlan.actions)
      : { preDraft: [], postDraft: [] };

    if (formatBuckets.preDraft.length > 0 && window.DocsFormatter?.applyActions) {
      dockStatus.textContent = "Menyiapkan font & tata letak awal...";
      await window.DocsFormatter.applyActions(formatBuckets.preDraft, { keepSelection: false }).catch(() => {});
      await window.GTyipeDocsUiDriver?.closeMenus?.().catch?.(() => {});
    }

    if (dockControlBtn) {
      dockControlBtn.style.display = "inline-flex";
      updatePauseResumeUI(false);
    }
    if (windowControlBtn) {
      windowControlBtn.style.display = "inline-flex";
      updatePauseResumeUI(false);
    }

    if (window.AutoTyper) {
      queueMicrotask(() => {
        window.AutoTyper.typeDraft(cleanContent, {
          targetPosition: targetPosition || "end",
          isContinuation: true,
          onProgress: (p) => {
            const pctMsg = `Mengetik (${p.percent}%)...`;
            dockStatus.textContent = pctMsg;
            statusText.textContent = `Memasukkan draf ke dokumen (${p.percent}%)...`;
            updatePauseResumeUI(false);
          },
          onPause: (p) => {
            const pctMsg = `Dijeda (${p.percent}%)`;
            dockStatus.textContent = pctMsg;
            statusText.textContent = `Pengetikan dijeda (${p.percent}%). Klik 'Lanjutkan' untuk meneruskan.`;
            updatePauseResumeUI(true);
          },
          onResume: (p) => {
            const pctMsg = `Mengetik (${p.percent}%)...`;
            dockStatus.textContent = pctMsg;
            statusText.textContent = `Melanjutkan pengetikan ke dokumen (${p.percent}%)...`;
            updatePauseResumeUI(false);
          },
          onComplete: async () => {
            let postErr = null;
            if (formatBuckets.postDraft.length > 0 && window.DocsFormatter?.applyActions) {
              dockStatus.textContent = "Menerapkan nomor halaman & format akhir...";
              statusText.textContent = "Menerapkan font & nomor halaman ke Google Docs...";
              const postRes = await window.DocsFormatter.applyActions(formatBuckets.postDraft, { keepSelection: false }).catch((err) => ({ success: false, error: err?.message }));
              if (postRes && !postRes.success) {
                postErr = postRes.results?.find((r) => !r.success)?.error || postRes.error || "Sebagian format akhir gagal diterapkan.";
              }
            }
            isTypingInProgress = false;
            dockNav.classList.remove("typing");
            if (dockControlBtn) dockControlBtn.style.display = "none";
            if (windowControlBtn) windowControlBtn.style.display = "none";
            dockStatus.textContent = postErr ? "Selesai (format sebagian)" : "Selesai (100%)";
            statusText.textContent = postErr ? `Draf selesai, catatan format: ${postErr}` : "Draf & format berhasil diterapkan ke Google Docs.";
            updateLearnedPageProfile(true);
            setTimeout(() => {
              dockStatus.textContent = "";
            }, 5000);
          },
          onError: (err) => {
            isTypingInProgress = false;
            dockNav.classList.remove("typing");
            if (dockControlBtn) dockControlBtn.style.display = "none";
            if (windowControlBtn) windowControlBtn.style.display = "none";
            dockStatus.textContent = "Error pengetikan";
            statusText.textContent = `Error: ${err}`;
          },
          onCancel: () => {
            isTypingInProgress = false;
            dockNav.classList.remove("typing");
            if (dockControlBtn) dockControlBtn.style.display = "none";
            if (windowControlBtn) windowControlBtn.style.display = "none";
            dockStatus.textContent = "Pengetikan dibatalkan";
            statusText.textContent = "Pengetikan dihentikan.";
          }
        });
      });
    } else {
      isTypingInProgress = false;
      dockNav.classList.remove("typing");
      if (dockControlBtn) dockControlBtn.style.display = "none";
      if (windowControlBtn) windowControlBtn.style.display = "none";
      statusText.textContent = "Error: AutoTyper engine tidak tersedia.";
    }
  }

  async function startApplyingFormat(formatPlan) {
    if (!formatPlan || !Array.isArray(formatPlan.actions) || formatPlan.actions.length === 0) {
      statusText.textContent = "Tidak ada aksi format yang dapat diterapkan.";
      return { success: false };
    }
    if (!window.DocsFormatter || typeof window.DocsFormatter.applyActions !== "function") {
      statusText.textContent = "Error: DocsFormatter engine tidak tersedia.";
      return { success: false };
    }

    if (!isSplitMode) {
      setWindowVisible(false);
    }

    dockNav.classList.add("typing");
    dockStatus.textContent = "Merekayasa format dokumen...";
    statusText.textContent = "Menerapkan perubahan font, margin, dan tata letak ke Google Docs...";

    await new Promise((r) => setTimeout(r, 80));
    const res = await window.DocsFormatter.applyActions(formatPlan.actions, {
      onProgress: (p) => {
        if (p?.label) {
          dockStatus.textContent = p.label;
          statusText.textContent = p.label;
        }
      }
    });

    dockNav.classList.remove("typing");
    updateLearnedPageProfile(true);

    if (res.success) {
      dockStatus.textContent = `Format diterapkan (${res.appliedCount} aksi)`;
      statusText.textContent = `Rekayasa format selesai (${res.appliedCount} aksi diterapkan).`;
      window.DocsBridge?.showNotification?.(`Format dokumen diperbarui (${res.appliedCount} aksi).`);
    } else {
      dockStatus.textContent = "Format selesai sebagian";
      statusText.textContent = res.error || "Sebagian aksi format gagal diterapkan.";
      window.DocsBridge?.showNotification?.(statusText.textContent);
    }

    setTimeout(() => { dockStatus.textContent = ""; }, 5000);
    return res;
  }

  // ==========================================================================
  // Render Assistant Message with Gemini Web Aesthetics & Super Action Button
  // ==========================================================================
  function appendMessage(role, text, attachments = [], msgOptions = {}) {
    if (welcomeContainer) welcomeContainer.style.display = "none";
    const renderMode = msgOptions?.mode || overlayMode;

    const row = document.createElement("div");
    row.className = `gemini-msg-row ${role}`;

    if (role === "user") {
      const savedAttachments = Array.isArray(attachments) ? [...attachments] : [];
      const bubble = document.createElement("div");
      bubble.className = "gemini-msg-bubble user";

      const msgTopRow = document.createElement("div");
      msgTopRow.className = "gemini-user-msg-top";

      const txtEl = document.createElement("div");
      txtEl.className = "gemini-user-msg-text";
      txtEl.textContent = text;

      const editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.className = "gemini-msg-edit-btn";
      editBtn.title = "Edit prompt";
      editBtn.setAttribute("aria-label", "Edit prompt");
      editBtn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="13" height="13"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z"/></svg>`;

      msgTopRow.appendChild(txtEl);
      msgTopRow.appendChild(editBtn);
      bubble.appendChild(msgTopRow);

      if (savedAttachments.length > 0) {
        const attWrap = document.createElement("div");
        attWrap.className = "gemini-msg-attachments";
        for (const att of savedAttachments) {
          if (att.kind === "inline" && att.mimeType?.startsWith("image/") && att.data) {
            const img = document.createElement("img");
            img.className = "gemini-msg-att-img";
            img.src = `data:${att.mimeType};base64,${att.data}`;
            img.alt = att.name;
            attWrap.appendChild(img);
          } else {
            const chip = document.createElement("span");
            chip.className = "gemini-att-chip";
            chip.textContent = att.name;
            attWrap.appendChild(chip);
          }
        }
        bubble.appendChild(attWrap);
      }

      editBtn.onclick = () => {
        const chatEdit = window.GTyipeChatEdit;
        if (sendBtn.disabled || !chatEdit?.mountInlinePromptEditor) return;
        chatEdit.mountInlinePromptEditor({
          bubbleEl: bubble,
          topRowEl: msgTopRow,
          initialText: text,
          attachments: savedAttachments,
          classes: {
            editing: "editing",
            editor: "gemini-user-msg-editor",
            input: "gemini-user-msg-edit-input",
            actions: "gemini-user-msg-edit-actions",
            cancel: "gemini-user-msg-edit-cancel",
            save: "gemini-user-msg-edit-save"
          },
          onInvalid: (msg) => {
            statusText.textContent = msg;
          },
          onCommit: (nextPrompt) => {
            const userOrdinal = chatEdit.computeUserBubbleIndex(
              messagesList.querySelectorAll(".gemini-msg-row.user"),
              row
            );
            chatHistory = chatEdit.sliceHistoryForEdit(chatHistory, userOrdinal).nextHistory;
            chatEdit.removeNodesFrom(row);
            submitPrompt(nextPrompt, { attachments: savedAttachments, fromEdit: true });
          }
        });
      };

      row.appendChild(bubble);
    } else {
      // Gemini Avatar
      const avatar = document.createElement("div");
      avatar.className = "gemini-assistant-avatar";
      avatar.innerHTML = `
        <svg viewBox="0 0 24 24" fill="currentColor" width="16" height="16">
          <path d="M12 2L14.4 9.6L22 12L14.4 14.4L12 22L9.6 14.4L2 12L9.6 9.6L12 2Z"/>
        </svg>
      `;
      row.appendChild(avatar);

      // Gemini Bubble
      const bubble = document.createElement("div");
      bubble.className = "gemini-msg-bubble assistant";

      const { discussionText, draftText, clarification, formatPlan, hasDraft, hasClarification, hasFormatActions } =
        parseResponseDraft(text, { allowHeuristicDraft: renderMode !== "chat" });

      if (hasFormatActions && formatPlan) {
        const describe = window.GTyipeFormatProtocol?.describeFormatAction || ((a) => a.type);
        const fmtCard = document.createElement("div");
        fmtCard.className = "gemini-format-plan-card";
        fmtCard.innerHTML = `
          <div class="gemini-format-plan-header">
            <span>Rekayasa Format Google Docs</span>
            <span class="gemini-format-count">${formatPlan.actions.length} aksi</span>
          </div>
          ${formatPlan.summary ? `<div class="gemini-format-plan-summary">${escapeHtml(formatPlan.summary)}</div>` : ""}
          <ul class="gemini-format-plan-list">
            ${formatPlan.actions.map((a) => `<li>${escapeHtml(describe(a))}</li>`).join("")}
          </ul>
          <div class="gemini-format-plan-actions">
            <button type="button" class="gemini-action-btn-type gemini-apply-format-btn">Terapkan Format ke Docs</button>
          </div>
        `;
        const applyBtn = fmtCard.querySelector(".gemini-apply-format-btn");
        applyBtn.onclick = () => startApplyingFormat(formatPlan);
        bubble.appendChild(fmtCard);
      }

      // Render Interactive Consultation Card (Co-Author Clarification Options)
      if (hasClarification && clarification) {
        const clarCard = document.createElement("div");
        clarCard.className = "gemini-clarification-card";
        clarCard.innerHTML = `
          <div class="gemini-clarification-header">
            <svg viewBox="0 0 24 24" fill="currentColor" width="13" height="13">
              <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 17h-2v-2h2v2zm2.07-7.75l-.9.92C13.45 12.9 13 13.5 13 15h-2v-.5c0-1.1.45-2.1 1.17-2.83l1.24-1.26c.37-.36.59-.86.59-1.41 0-1.1-.9-2-2-2s-2 .9-2 2H7c0-2.76 2.24-5 5-5s5 2.24 5 5c0 1.04-.42 1.99-1.07 2.67z"/>
            </svg>
            <span>Konsultasi Arah Penulisan (Co-Author)</span>
          </div>
          <div class="gemini-clarification-question">${escapeHtml(clarification.question)}</div>
          <div class="gemini-clarification-options"></div>
        `;
        const optsContainer = clarCard.querySelector(".gemini-clarification-options");
        clarification.options.forEach((opt) => {
          const optBtn = document.createElement("button");
          optBtn.type = "button";
          optBtn.className = "gemini-clarification-opt-btn";
          optBtn.innerHTML = `<strong>${escapeHtml(opt.label)}:</strong> ${escapeHtml(opt.text)}`;
          optBtn.onclick = () => {
            optBtn.classList.add("selected");
            submitPrompt(`Gunakan ${opt.label}: ${opt.text}. Kembangkan naskah dokumen ini lebih mendalam sesuai fokus tersebut.`);
          };
          optsContainer.appendChild(optBtn);
        });
        bubble.appendChild(clarCard);
      }

      // Markdown body
      if (discussionText) {
        const mdEl = document.createElement("div");
        mdEl.className = "gemini-markdown-body";
        mdEl.innerHTML = renderMarkdown(discussionText);
        bubble.appendChild(mdEl);
      }

      // Ready Draft Container
      if (hasDraft && draftText) {
        const draftBox = document.createElement("div");
        draftBox.className = "gemini-draft-box";
        draftBox.innerHTML = `
          <div class="gemini-draft-tag-badge">
            <svg viewBox="0 0 24 24" fill="currentColor" width="13" height="13">
              <path d="M14 2H6c-1.1 0-1.99.9-1.99 2L4 20c0 1.1.89 2 1.99 2H18c1.1 0 2-.9 2-2V8l-6-6zm2 16H8v-2h8v2zm0-4H8v-2h8v2zm-3-5V3.5L18.5 9H13z"/>
            </svg>
            DRAF DOKUMEN SIAP KETIK
          </div>
          <div class="gemini-draft-text-preview">${escapeHtml(draftText)}</div>
        `;
        bubble.appendChild(draftBox);
      }

      const targetDraftContent = hasDraft ? draftText : (discussionText || text);

      const sources = Array.isArray(msgOptions?.grounding?.sources)
        ? msgOptions.grounding.sources.filter((s) => s && /^https?:\/\//i.test(s.uri || ""))
        : [];
      if (sources.length > 0) {
        const srcBox = document.createElement("div");
        srcBox.className = "gemini-sources-box";
        const srcTitle = document.createElement("div");
        srcTitle.className = "gemini-sources-title";
        srcTitle.textContent = `Sumber Web Terverifikasi (${sources.length})`;
        srcBox.appendChild(srcTitle);

        const srcList = document.createElement("div");
        srcList.className = "gemini-sources-list";
        for (const s of sources.slice(0, 8)) {
          const link = document.createElement("a");
          link.className = "gemini-source-link";
          link.href = s.uri;
          link.target = "_blank";
          link.rel = "noopener noreferrer";
          link.textContent = s.title || s.uri;
          link.title = s.uri;
          srcList.appendChild(link);
        }
        srcBox.appendChild(srcList);
        bubble.appendChild(srcBox);
      }

      // Super Action Toolbar (only show typing/insert actions in draft/write mode or when an actual draft exists)
      const actionsEl = document.createElement("div");
      actionsEl.className = "gemini-actions-toolbar";

      if (hasDraft || renderMode === "discuss" || renderMode === "write") {
        const btnType = document.createElement("button");
        btnType.type = "button";
        btnType.className = "gemini-action-btn-type";
        btnType.innerHTML = `
          <svg viewBox="0 0 24 24" fill="currentColor" width="14" height="14">
            <path d="M7 2v11h3v9l7-12h-4l4-8z"/>
          </svg>
          <span>Ketik Otomatis ke Docs</span>
        `;
        btnType.onclick = () => {
          startTypingToDocs(targetDraftContent, "end", formatPlan);
        };
        actionsEl.appendChild(btnType);
      }

      // 2. SUB: Salin Teks
      const btnCopy = document.createElement("button");
      btnCopy.type = "button";
      btnCopy.className = "gemini-action-btn-sub";
      btnCopy.innerHTML = `
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="12" height="12">
          <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
          <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
        </svg>
        <span>Salin</span>
      `;
      btnCopy.onclick = async () => {
        try {
          await navigator.clipboard.writeText(targetDraftContent);
          btnCopy.querySelector("span").textContent = "Tersalin!";
          setTimeout(() => { btnCopy.querySelector("span").textContent = "Salin"; }, 2000);
        } catch {
          statusText.textContent = "Gagal menyalin teks.";
        }
      };

      // 3. SUB: Insert Langsung (Sesuai posisi kelanjutan)
      const btnInsert = document.createElement("button");
      btnInsert.type = "button";
      btnInsert.className = "gemini-action-btn-sub";
      btnInsert.innerHTML = `
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="12" height="12">
          <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"></path>
          <polyline points="17 21 17 13 7 13 7 21"></polyline>
          <polyline points="7 3 7 8 15 8"></polyline>
        </svg>
        <span>Insert</span>
      `;
      btnInsert.onclick = async () => {
        if (window.CursorNavigator) {
          await window.CursorNavigator.ensureContinuationPosition();
          if (window.CursorNavigator.isHeaderFooterActive?.()) {
            statusText.textContent = "DIBLOKIR (Aturan Mutlak): Kursor masih berada di slot Header/Footer (nomor halaman). Klik tengah dokumen.";
            return;
          }
        }
        if (window.DocsBridge && window.DocsBridge.injectText) {
          const ok = await window.DocsBridge.injectText(targetDraftContent);
          statusText.textContent = ok
            ? "Draf berhasil dimasukkan ke posisi kelanjutan naskah."
            : "DIBLOKIR (Aturan Mutlak): Dilarang menulis isi di slot Header/Footer.";
        } else {
          navigator.clipboard.writeText(targetDraftContent);
          statusText.textContent = "Draf disalin ke clipboard.";
        }
      };

      actionsEl.appendChild(btnCopy);
      if (hasDraft || renderMode === "discuss" || renderMode === "write") {
        actionsEl.appendChild(btnInsert);
      }
      bubble.appendChild(actionsEl);

      row.appendChild(bubble);
    }

    messagesList.appendChild(row);
    if (!msgOptions?.skipScroll) {
      chatScroll.scrollTo({ top: chatScroll.scrollHeight, behavior: "smooth" });
    }
  }

  // ==========================================================================
  // Sidebar Session History (Persistent via chrome.storage.local)
  // ==========================================================================
  function hydrateSession(session) {
    messagesList.innerHTML = "";
    pendingAttachments = [];
    renderPendingOverlayAttachments();
    if (!session || !Array.isArray(session.messages) || session.messages.length === 0) {
      chatHistory = [];
      if (welcomeContainer) welcomeContainer.style.display = "flex";
      return;
    }
    chatHistory = session.messages.map((m) => ({ ...m }));
    if (VALID_OVERLAY_MODES.has(session.mode)) {
      setOverlayMode(session.mode);
    }
    for (const msg of chatHistory) {
      appendMessage(msg.role === "model" ? "assistant" : "user", msg.text, msg.attachments || [], {
        mode: msg.mode || overlayMode,
        grounding: msg.grounding || null,
        skipScroll: true
      });
    }
    chatScroll.scrollTop = chatScroll.scrollHeight;
  }

  const sessionCtrl = window.GTyipeSessionHistoryUI?.createController?.({
    historyList,
    getDocMeta: () => ({
      docKey: window.GTyipeChatHistory?.extractDocKey?.(window.location.href) || "doc:global",
      docTitle: getDocTitle()
    }),
    onHydrate: (session) => {
      if (chatHistory.length === 0 && session?.messages?.length) {
        hydrateSession(session);
        statusText.textContent = "Riwayat obrolan dipulihkan.";
      }
    },
    onSelectSession: (session) => {
      hydrateSession(session);
      statusText.textContent = "Sesi riwayat dibuka.";
    },
    onSessionDeleted: (_deletedId, wasActive, nextActive) => {
      if (wasActive) {
        hydrateSession(nextActive);
        statusText.textContent = nextActive ? "Beralih ke sesi tersimpan." : "Sesi dihapus.";
      }
    }
  });

  // ==========================================================================
  // Prompt Execution: Send to Gemini Backend
  // ==========================================================================
  async function submitPrompt(customText = null, options = {}) {
    const rawText = (customText !== null ? customText : textareaInput.value).trim();
    const overrideAttachments = Array.isArray(options?.attachments) ? options.attachments : null;
    const sentAttachments = overrideAttachments
      ? [...overrideAttachments]
      : (customText !== null ? [] : [...pendingAttachments]);
    const isFromEdit = options?.fromEdit === true;
    if (!rawText && sentAttachments.length === 0) return;

    const activeMode = options?.forceMode || overlayMode;
    const text = rawText || "Tolong analisis dan jelaskan isi lampiran berikut.";
    appendMessage("user", text, sentAttachments);
    chatHistory.push({ role: "user", text, attachments: sentAttachments, mode: activeMode, createdAt: Date.now() });
    sessionCtrl?.persistMessages(chatHistory, activeMode);

    if (!isFromEdit) {
      textareaInput.value = "";
      if (customText === null) {
        pendingAttachments = [];
        renderPendingOverlayAttachments();
      }
      autoResizeTextarea();
    }
    sendBtn.disabled = true;
    statusText.textContent = "mana.ai sedang menganalisis dokumen & menyusun jawaban...";

    const collector = window.GTyipeFullTextCollector;
    const selected = getSelectedDocText();
    const hasUnrendered = Boolean(collector?.hasUnrenderedCanvasPages?.(document));
    const shouldSweep = Boolean(
      collector?.shouldScanDocumentForChat
        ? collector.shouldScanDocumentForChat(text, selected, hasUnrendered)
        : collector?.isWholeDocumentPrompt?.(text, selected)
    );
    let profile = window.PageLearner ? window.PageLearner.getProfile() : activePageProfile;
    if (shouldSweep && window.PageLearner?.learnPageAsync) {
      statusText.textContent = "Memindai seluruh halaman & bab dokumen...";
      profile = await window.PageLearner.learnPageAsync({
        onStep: (step, total) => {
          statusText.textContent = `Memindai seluruh halaman dokumen (${step}/${total})...`;
        }
      });
      statusText.textContent = activeMode === "chat"
        ? "mana.ai sedang membaca seluruh dokumen & menjawab pertanyaanmu..."
        : "mana.ai sedang menganalisis seluruh dokumen & menyusun jawaban...";
    }
    activePageProfile = profile;
    updateLearnedPageProfile(false);

    // Deteksi cerdas jika pengguna meminta melanjutkan pengetikan naskah
    // Penting: JANGAN menimpa prompt jika pengguna menyebut target spesifik (misal: "lanjut bab 2 dan 3")!
    const lower = text.toLowerCase().trim();
    const isGenericContinuation =
      text.includes("Lanjutkan Naskah") ||
      /^(?:lanjut|lanjutkan|sambung|teruskan)(?:\s+(?:naskah|dokumen|penulisan))?[.!]?$/i.test(lower);
    const isContinuation = isGenericContinuation || lower.includes("lanjut") || lower.includes("sambung") || lower.includes("berikutnya") || lower.includes("teruskan");
    let promptToSend = text;
    if (isGenericContinuation && profile?.lastParagraphText) {
      promptToSend = `Lanjutkan pengetikan naskah dokumen ini langsung dari titik henti terakhir. Alinea terakhir saat ini: "${profile.lastParagraphText.slice(-250)}". Sambungkan dengan alinea berikutnya secara berkesinambungan dan berbobot tanpa mengulang apa yang sudah ada.`;
    }

    try {
      if (typeof chrome === "undefined" || !chrome.runtime || !chrome.runtime.id) {
        statusText.textContent = "Ekstensi telah dimuat ulang. Harap refresh tab Google Docs.";
        sendBtn.disabled = false;
        return;
      }

      const apiHistory = window.GTyipeChatHistory?.buildApiHistory
        ? window.GTyipeChatHistory.buildApiHistory(chatHistory.slice(0, -1))
        : chatHistory.slice(0, -1);

      chrome.runtime.sendMessage({
        type: "ASK_GEMINI",
        prompt: promptToSend,
        history: apiHistory,
        mode: activeMode,
        model: modelSelect?.value || "gemini-3.8-flash",
        selectedContext: selected,
        pageProfile: profile,
        isContinuation,
        attachments: sentAttachments
      }, (res) => {
        sendBtn.disabled = false;
        if (chrome.runtime.lastError || !res?.success) {
          const rawErr = chrome.runtime.lastError?.message || res?.error || "Gagal memproses";
          const lastIdx = chatHistory.length - 1;
          if (lastIdx >= 0 && chatHistory[lastIdx].role === "user") {
            chatHistory[lastIdx] = { ...chatHistory[lastIdx], failed: true, error: rawErr };
            sessionCtrl?.persistMessages(chatHistory, activeMode);
          }
          statusText.textContent = `Error: ${rawErr}`;
          return;
        }

        const reply = res.text;
        const grounding = res.grounding || null;
        chatHistory.push({ role: "model", text: reply, mode: activeMode, grounding, createdAt: Date.now() });
        appendMessage("assistant", reply, [], { mode: activeMode, grounding });
        sessionCtrl?.persistMessages(chatHistory, activeMode);

        if (activeMode === "chat") {
          const srcCount = grounding?.sources?.length || 0;
          statusText.textContent = srcCount > 0
            ? `Mode Diskusi: jawaban siap beserta ${srcCount} sumber web terverifikasi.`
            : "Mode Diskusi: jawaban siap. Lanjutkan tanya jawab atau pindah ke 'Tulis & Format'.";
          return;
        }
        if (activeMode === "collaborator" || activeMode === "reviewer") {
          const parsedMeta = parseResponseDraft(reply, { allowHeuristicDraft: false });
          if (!parsedMeta.hasDraft) {
            statusText.textContent = activeMode === "collaborator"
              ? "Mode Penulis Pro: silakan jawab klarifikasi atau setujui kerangka untuk mulai menulis draf."
              : "Mode Reviewer: audit selesai. Beri instruksi revisi bila ingin diterapkan ke dokumen.";
            return;
          }
        }

        const parsed = parseResponseDraft(reply, { allowHeuristicDraft: true });
        const hasImperativeFormatIntent = /\b(ubah|ganti|atur|set|terapkan|jadikan|rapikan|format|gasken|kalibrasi|perbaiki|bikin\w*|buat\w*|tambah\w*|sisipkan|pasang|hapus|hilangkan|klik|buka|pindah|next\s*page|nomor\s*halaman|halaman|font|times\s*new\s*roman|arial|margin|spasi|tabel)\b/i.test(text);
        if (parsed.hasFormatActions && parsed.formatPlan && !parsed.hasDraft && hasImperativeFormatIntent) {
          statusText.textContent = "Menerapkan rekayasa format secara otomatis ke Google Docs...";
          startApplyingFormat(parsed.formatPlan);
        } else if (parsed.hasFormatActions && parsed.formatPlan && parsed.hasDraft) {
          statusText.textContent = "Draf & aksi format siap. Klik 'Ketik Otomatis ke Docs' untuk mengetik sekaligus menerapkan format.";
        } else {
          statusText.textContent = "Tanggapan siap. Klik 'Ketik Otomatis ke Docs' atau 'Terapkan Format ke Docs'.";
        }
      });
    } catch (err) {
      sendBtn.disabled = false;
      statusText.textContent = `Error: ${err.message || err}`;
    }
  }

  sendBtn.onclick = () => submitPrompt();
  textareaInput.onkeydown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      submitPrompt();
    }
  };

  // Suggestion Cards on Welcome Screen
  document.querySelectorAll(".gemini-prompt-card").forEach((card) => {
    card.onclick = () => {
      const p = card.dataset.prompt;
      if (p) submitPrompt(p);
    };
  });

  // Quick Chips Row
  document.querySelectorAll(".gemini-chip-btn").forEach((chip) => {
    chip.onclick = () => {
      const p = chip.dataset.prompt;
      if (!p) return;
      const isAnalysisChip = /\b(analis|kritik|kritisi)\b/i.test(chip.textContent || "");
      submitPrompt(p, isAnalysisChip ? {} : { forceMode: "discuss" });
    };
  });

  // New Chat Button
  btnNewChat.onclick = () => {
    chatHistory = [];
    pendingAttachments = [];
    renderPendingOverlayAttachments();
    messagesList.innerHTML = "";
    if (welcomeContainer) welcomeContainer.style.display = "flex";
    sessionCtrl?.startNewChat();
    statusText.textContent = "Sesi baru dimulai. Siap menerima prompt.";
    textareaInput.value = "";
    textareaInput.focus();
    autoResizeTextarea();
  };

  // Clear Chat Button
  btnClearChat.onclick = () => {
    chatHistory = [];
    pendingAttachments = [];
    renderPendingOverlayAttachments();
    messagesList.innerHTML = "";
    sessionCtrl?.clearAllSessions();
    if (welcomeContainer) welcomeContainer.style.display = "flex";
    statusText.textContent = "Seluruh riwayat chat telah dibersihkan.";
  };

  function appendLiveModelsToSelect(selectEl, providerId, models, selectedValue) {
    if (!selectEl || !Array.isArray(models) || models.length === 0) return;
    const pid = providerId || "gemini";
    const group = selectEl.querySelector(`optgroup[data-provider="${pid}"]`) || selectEl;
    const existing = new Set(Array.from(selectEl.options).map((o) => o.value));
    for (const m of models) {
      if (!m?.id) continue;
      if (pid === "gemini" && /(?:gemini-1\.|gemini-2\.|gemini-3\.0|gemini-3\.5-flash$)/i.test(m.id)) continue;
      const val = `${pid}::${m.id}`;
      if (existing.has(val)) continue;
      const opt = document.createElement("option");
      opt.value = val;
      opt.textContent = m.label || m.id;
      group.appendChild(opt);
      existing.add(val);
    }
    if (selectedValue && existing.has(selectedValue)) {
      selectEl.value = selectedValue;
    }
  }

  function syncActiveModelSelect() {
    if (!modelSelect || typeof chrome === "undefined" || !chrome.runtime?.id || !chrome.runtime?.sendMessage) return;
    try {
      chrome.runtime.sendMessage({ type: "GET_SETTINGS" }, (res) => {
        if (chrome.runtime.lastError || !res?.success) return;
        const settings = res.settings || {};
        const activeProvider = settings.provider || "gemini";
        const activeModel = settings.model || "gemini-3.8-flash";
        const customGroup = document.getElementById("mana-custom-optgroup");
        if (customGroup && settings.customModel) {
          const customOpt = customGroup.querySelector("option");
          if (customOpt) {
            customOpt.value = `custom::${settings.customModel}`;
            customOpt.textContent = `${settings.customModel} (Custom)`;
          }
        }
        const composite = `${activeProvider}::${activeModel}`;
        if (!Array.from(modelSelect.options).some((o) => o.value === composite)) {
          appendLiveModelsToSelect(modelSelect, activeProvider, [{ id: activeModel, label: activeModel }], composite);
        } else {
          modelSelect.value = composite;
        }
        if (!chrome.runtime?.id) return;
        try {
          chrome.runtime.sendMessage({ type: "LIST_PROVIDER_MODELS", provider: activeProvider }, (listRes) => {
            if (chrome.runtime.lastError || !listRes?.success) return;
            appendLiveModelsToSelect(modelSelect, activeProvider, listRes.models, composite);
          });
          if (activeProvider !== "opencode-go") {
            chrome.runtime.sendMessage({ type: "LIST_PROVIDER_MODELS", provider: "opencode-go" }, (goRes) => {
              if (chrome.runtime.lastError || !goRes?.success) return;
              appendLiveModelsToSelect(modelSelect, "opencode-go", goRes.models, composite);
            });
          }
        } catch {}
      });
    } catch {}
  }

  if (modelSelect) {
    modelSelect.onchange = () => {
      const rawVal = modelSelect.value;
      const sep = rawVal.indexOf("::");
      const nextProvider = sep > 0 ? rawVal.slice(0, sep) : "gemini";
      const nextModel = sep > 0 ? rawVal.slice(sep + 2) : rawVal;
      const label = modelSelect.options[modelSelect.selectedIndex]?.text || nextModel;
      statusText.textContent = `Model aktif diubah ke ${label}.`;
      if (typeof chrome !== "undefined" && chrome.runtime?.id && chrome.runtime?.sendMessage) {
        try {
          chrome.runtime.sendMessage({
            type: "SAVE_SETTINGS",
            settings: { provider: nextProvider, model: nextModel }
          }, () => {
            void chrome.runtime.lastError;
          });
        } catch {}
      }
    };
  }

  if (typeof chrome !== "undefined" && chrome.runtime?.id && chrome.storage?.onChanged) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (!chrome?.runtime?.id) return;
      if (area === "local" && (changes.model?.newValue || changes.provider?.newValue) && modelSelect) {
        syncActiveModelSelect();
      }
      if (area === "local" && (changes.gtype_chat_sessions_v1?.newValue || changes.mana_chat_sessions_v1?.newValue)) {
        sessionCtrl?.syncFromStorage(
          changes.mana_chat_sessions_v1?.newValue || changes.gtype_chat_sessions_v1?.newValue,
          changes.mana_active_session_by_doc_v1?.newValue || changes.gtype_active_session_by_doc_v1?.newValue
        );
      }
    });
  }

  // Initial Profiling & Session History Load (start fresh chat on refresh, keep history list)
  sessionCtrl?.loadState({ autoHydrate: false });
  setTimeout(() => {
    syncActiveModelSelect();
    updateHeaderDocInfo();
    updateLearnedPageProfile(false);
  }, 1000);
})();
