/**
 * mana.ai - Reusable Prompt Template Library
 * Paste-ready prompt presets for co-writing, academic KTI drafting, editorial review, and research.
 */
(function initManaPromptLibrary(root) {
  "use strict";

  const PROMPT_TEMPLATES_LIBRARY = [
    {
      id: "collaborator_pro",
      title: "Kolaborator Penulis Pro",
      badge: "Diskusi Dulu",
      description: "Asisten cerdas & analitis: bedah maksud, koreksi logika, tanya klarifikasi sebelum ngetik draf.",
      prompt: "Bertindaklah sebagai asisten penulis dan kolaborator ahli yang cerdas, analitis, dan adaptif. Pahami maksud tersembunyi di balik instruksi saya, berikan wawasan yang mendalam, dan jangan gunakan bahasa yang kaku atau bertele-tele. Sebelum kamu mulai mengetik draf ke dalam dokumen, mari kita diskusikan kerangka, sudut pandang, dan detailnya terlebih dahulu. Koreksi jika ada ide saya yang kurang tepat secara logis, dan ajukan pertanyaan klarifikasi jika instruksi saya masih ambigu. Gunakan format penulisan yang terstruktur dan profesional.\n\nTopik / ide yang ingin saya tulis: "
    },
    {
      id: "kti_kuantitatif_full",
      title: "Master Prompt KTI Lengkap (Bab I-V)",
      badge: "KTI / Riset",
      description: "Struktur KTI deskriptif kuantitatif lengkap (Cover, Abstrak, Bab I-V, Daftar Pustaka APA 7, Lampiran).",
      prompt: [
        "Susun Karya Tulis Ilmiah (KTI) deskriptif kuantitatif berbahasa Indonesia baku (EYD V) yang konsisten 100% antar-bagian.",
        "",
        "[DATA PENELITIAN]:",
        "- Judul KTI: ...",
        "- Subjek & Jumlah Responden (N): ...",
        "- Sekolah/Instansi & Tahun Ajaran: ...",
        "- Nama Penulis / Kelas / NIS: ...",
        "- Pembimbing I & II / Kepala Sekolah: ...",
        "- Data Hasil Survei Google Form (f dan P%): ...",
        "",
        "[STRUKTUR WAJIB]:",
        "1. Halaman Sampul, Lembar Pengesahan, Kata Pengantar (hal. i), Abstrak IMRAD 1 paragraf + angka % utama (hal. ii), Daftar Isi (hal. iii), Daftar Gambar (hal. iv).",
        "2. BAB I PENDAHULUAN: 1.1 Latar Belakang (piramida terbalik + min. 3 sitasi), 1.2 Rumusan Masalah (3 poin), 1.3 Batasan Masalah (3 poin), 1.4 Tujuan Penelitian (sejajar 1-3), 1.5 Hipotesis, 1.6 Manfaat Teoritis & Praktis (Siswa, Guru, Sekolah).",
        "3. BAB II LANDASAN TEORI: 5 sub-bab deduktif dari konsep umum hingga pemanfaatan pada materi spesifik.",
        "4. BAB III METODOLOGI PENELITIAN: 3.1 Jenis (deskriptif kuantitatif), 3.2 Tempat & Waktu, 3.3 Populasi & Sampel (sampling jenuh/sensus), 3.4 Pengumpulan Data (Google Form), 3.5 Kisi-Kisi Instrumen, 3.6 Teknik Analisis Data (P = (f / N) x 100%).",
        "5. BAB IV HASIL & PEMBAHASAN: 4.1 Deskripsi Hasil (slot diagram + Gambar 4.1-4.10 + narasi angka f & P%), 4.2 Pembahasan sejajar 4.2.1-4.2.3 (Rumusan Masalah 1-3).",
        "6. BAB V PENUTUP: 5.1 Kesimpulan (3 poin menjawab RM + angka % identik Bab IV & Abstrak), 5.2 Saran (Siswa, Guru, Sekolah, Peneliti Selanjutnya).",
        "7. DAFTAR PUSTAKA (APA 7th, sinkron 100% dengan sitasi teks) & LAMPIRAN (kuesioner + tabel tabulasi)."
      ].join("\n")
    },
    {
      id: "reviewer_konsistensi",
      title: "Audit Logika & Konsistensi Bab",
      badge: "Reviewer",
      description: "Cek keselarasan Judul, Rumusan Masalah, Metode, Angka Bab IV, Kesimpulan, dan Daftar Pustaka.",
      prompt: "Audit seluruh isi naskah dokumen aktif sekarang: (1) cek keselarasan antara Judul, Rumusan Masalah, Tujuan, Metodologi, Data/Angka Bab IV, dan Kesimpulan; (2) tunjukkan klaim yang lemah atau lompatan logika; (3) cek apakah semua sitasi di teks sudah ada di Daftar Pustaka dan sebaliknya; (4) daftar perbaikan konkret tanpa langsung menimpa dokumen."
    },
    {
      id: "pustaka_riset",
      title: "Riset Daftar Pustaka Terverifikasi",
      badge: "Riset Web",
      description: "Cari referensi buku & jurnal ilmiah nyata sesuai topik naskah aktif dalam format APA 7th.",
      prompt: "Berdasarkan topik inti di dokumen aktif saya, carikan referensi buku teks dan jurnal ilmiah nyata yang terverifikasi lewat pencarian web, lalu susun dalam format Daftar Pustaka APA Edisi ke-7 secara alfabetis lengkap dengan tautan/DOI valid."
    }
  ];

  function getTemplates() {
    return PROMPT_TEMPLATES_LIBRARY.map((t) => ({ ...t }));
  }

  function getTemplateById(id) {
    return PROMPT_TEMPLATES_LIBRARY.find((t) => t.id === id) || null;
  }

  function pasteTemplateToInput(textareaEl, templateId, onAfterPaste) {
    const tpl = getTemplateById(templateId);
    if (!tpl || !textareaEl) return null;
    const current = String(textareaEl.value || "").trim();
    textareaEl.value = current ? `${current}\n\n${tpl.prompt}` : tpl.prompt;
    textareaEl.focus();
    textareaEl.selectionStart = textareaEl.value.length;
    textareaEl.selectionEnd = textareaEl.value.length;
    if (typeof onAfterPaste === "function") onAfterPaste(tpl);
    return tpl;
  }

  const api = {
    PROMPT_TEMPLATES_LIBRARY,
    getTemplates,
    getTemplateById,
    pasteTemplateToInput
  };

  root.ManaPromptLibrary = api;
  root.GTyipePromptLibrary = api;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
