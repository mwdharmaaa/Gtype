/**
 * Anti-AI-Slop Prose Directives & Author Style-Mirroring Builder for GTyipe.
 */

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
   - DILARANG mengarang angka persentase, skor survei fiktif, atau referensi jurnal palsu. Jika data empiris spesifik belum tersedia dari pengguna, tulis penanda jelas [PERLU DATA/SITASI: sebutkan data yang dibutuhkan] agar penulis melengkapinya.`;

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
