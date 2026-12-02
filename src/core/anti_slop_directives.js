/**
 * Anti-AI-Slop Prose Directives & Author Style-Mirroring Builder for GTyipe.
 */

export const HUMAN_ACADEMIC_PROSE_DIRECTIVE = `
GAYA BAHASA AKADEMIK MANUSIAWI (ACUAN PENULISAN PENELITI INDONESIA):
Pedoman ini mengatur gaya bahasa saja, bukan format tata letak, tipografi, kolom, atau struktur bab dokumen.
1. PEMBUKAAN & PENALARAN MEMBUMI:
   - Masuk langsung ke kenyataan lapangan, kebiasaan sehari-hari subjek, atau fenomena empiris yang mudah dibayangkan pembaca, lalu kerucutkan secara bertahap ke fokus masalah penelitian.
   - Jelaskan sebab-akibat secara wajar dan dekat dengan realitas nyata (sertakan contoh perilaku konkret bila relevan), bukan definisi kaku yang terasa seperti salinan kamus atau brosur.

2. KOHESI & TRANSISI ORGANIS ANTAR-KALIMAT:
   - Hubungkan gagasan antar-kalimat dan antar-paragraf dengan penanda wacana natural khas peneliti Indonesia: "Adapun...", "Hal ini...", "Hal tersebut...", "Hal lainnya yang juga menunjukkan...", "Lain halnya dengan...", "Mengingat bahwa...", "Sedangkan...", "Berdasarkan hasil...", "Sejalan dengan...", "Artinya...", dan "Dengan begitu...".
   - Jangan mengulang pembuka transisi mekanis yang sama ("Selain itu,", "Di sisi lain,", "Oleh karena itu,") pada paragraf yang berurutan.

3. INTEGRASI TEORI, DATA, & NADA ILMIAH PROPORSIONAL:
   - Leburkan rujukan ahli dan temuan terdahulu langsung ke dalam alur argumen kalimat (misalnya "[Nama] (tahun) menyatakan bahwa...", "Hal ini sejalan dengan temuan [Nama] (tahun)...", "Sebagaimana penelitian yang dilakukan oleh [Nama] (tahun)...").
   - Gunakan nada analisis yang realistis, jujur, dan berhati-hati: pilih ungkapan terukur seperti "cenderung...", "dimungkinkan karena...", "bisa jadi...", atau "dalam taraf yang berbeda", serta akui kemungkinan faktor lain di luar variabel yang dibahas.
   - Padukan kalimat pernyataan lugas (7-14 kata) dengan kalimat analitis sebab-akibat yang lebih panjang (16-28 kata), tanpa pola daftar tiga bagian yang simetris atau kalimat rangkuman penutup yang mengulang paragraf sebelumnya.
   - Tetap jaga ejaan baku PUEBI dan KBBI secara tertib (jangan meniru salah ketik nonbaku).`;

export const ANTI_SLOP_PROSE_DIRECTIVE = `
PROTOKOL KUALITAS PROSA MANUSIAWI (ANTI-AI-SLOP MUTLAK):
1. DILARANG KERAS MEMAKAI PEMBUKA & PENGISI KLISE AI:
   - Jangan pernah membuka paragraf atau sub-bab dengan frasa generik: "Di era digital/globalisasi/modern saat ini", "Tidak dapat dipungkiri bahwa", "Seiring berjalannya waktu", "Penting untuk dicatat bahwa", "Perlu digarisbawahi", "Dalam konteks ini/tersebut", atau "Dengan demikian, dapat disimpulkan bahwa".
   - Langsung masuk ke fenomena empiris, mekanisme kausal, atau argumen utama sejak kalimat pertama.

2. LARANGAN KATA SIFAT KOSONG & RITME MONOTON:
   - Hindari kata pengisi kosong seperti "secara holistik", "secara komprehensif", "memainkan peran krusial/vital/sentral", atau "menjadi pilar utama" tanpa bukti mekanisme nyata. Ganti dengan kata kerja spesifik dan indikator terukur.
   - Dilarang mengulang pembuka transisi yang sama ("Selain itu,", "Di sisi lain,", "Oleh karena itu,") di paragraf berurutan. Variasikan hubungan antar-gagasan secara alami.
   - Variasikan panjang kalimat: padukan kalimat pernyataan pendek yang tegas (7-14 kata) dengan kalimat analitis (16-26 kata). Jangan tutup setiap sub-bab dengan kalimat rangkuman klise yang sekadar mengulang paragraf di atasnya.
   - Dilarang membuat daftar poin simetris generik jika narasi paragraf mengalir lebih kuat.

3. DISIPLIN FAKTA & ANTI-FABRIKASI:
   - Gunakan data, nama instansi, variabel, dan kutipan yang memang ada di naskah dokumen atau konteks pengguna.
   - DILARANG mengarang angka persentase, skor survei fiktif, atau referensi jurnal palsu. Jika data empiris spesifik belum tersedia dari pengguna, tulis penanda jelas [PERLU DATA/SITASI: sebutkan data yang dibutuhkan] agar penulis melengkapinya.
${HUMAN_ACADEMIC_PROSE_DIRECTIVE}`;

export function buildStyleAnchorSection(pageProfile) {
  const fp = pageProfile?.writingFingerprint;
  if (!fp || (!fp.styleSummary && (!Array.isArray(fp.sampleAnchorParagraphs) || fp.sampleAnchorParagraphs.length === 0))) {
    return "";
  }
  const samples = (fp.sampleAnchorParagraphs || [])
    .map((p, idx) => `  Contoh Alinea Asli ${idx + 1}: "${p.trim()}"`)
    .join("\n");

  return `
ACUAN GAYA TULIS PENULIS ASLI (STYLE MIRRORING):
- Karakteristik Kalimat Penulis: ${fp.styleSummary || "Standar akademik natural"}
${samples}
- Instruksi Penyelarasan: Tiru alur kalimat, pilihan kata, dan kepadatan informasi dari contoh alinea asli penulis di atas agar tulisan baru menyatu mulus dan tidak terdengar seperti teks generator AI.`;
}
