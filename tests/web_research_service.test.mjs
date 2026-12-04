import test from "node:test";
import assert from "node:assert/strict";
import { WebResearchService } from "../src/core/web_research_service.js";

test("WebResearchService detects reference/browsing queries and aggregates Crossref, OpenAlex, and Wikipedia sources", async () => {
  assert.equal(WebResearchService.shouldSearchWeb("untuk daftar pustakanya, kamu cari aja sumber yang relevan"), true);
  assert.equal(WebResearchService.shouldSearchWeb("browsing jurnal tentang fermentasi yoghurt"), true);
  assert.equal(WebResearchService.shouldSearchWeb("rapikan spasi menjadi 1.5"), false);

  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    if (url.includes("api.crossref.org")) {
      return {
        ok: true,
        json: async () => ({
          message: {
            items: [
              {
                title: ["Fermentasi Susu Sapi Menjadi Yoghurt dengan Starter Komersial"],
                author: [{ family: "Santoso", given: "Budi" }],
                published: { "date-parts": [[2021]] },
                "container-title": ["Jurnal Pangan Indonesia"],
                DOI: "10.1234/jpi.2021.12",
                URL: "https://doi.org/10.1234/jpi.2021.12"
              }
            ]
          }
        })
      };
    }
    if (url.includes("api.openalex.org")) {
      return {
        ok: true,
        json: async () => ({
          results: [
            {
              title: "Lactic Acid Bacteria Viability in Yoghurt Fermentation",
              publication_year: 2022,
              doi: "https://doi.org/10.5678/lab.2022.05",
              authorships: [{ author: { display_name: "Ani Wijaya" } }],
              primary_location: { source: { display_name: "Bioteknologi Pangan" } }
            }
          ]
        })
      };
    }
    if (url.includes("wikipedia.org")) {
      return {
        ok: false,
        status: 503,
        json: async () => ({})
      };
    }
    throw new Error(`Unexpected URL: ${url}`);
  };

  try {
    const res = await WebResearchService.searchReferences("daftar pustaka fermentasi yoghurt starter bakteri", {
      docTitle: "Pembuatan Yoghurt Susu Sapi"
    });
    assert.ok(res.sources.length >= 2);
    assert.equal(res.sources[0].uri, "https://doi.org/10.1234/jpi.2021.12");
    assert.ok(res.contextText.includes("Santoso"));
    assert.ok(res.contextText.includes("Ani Wijaya"));
    assert.ok(res.contextText.includes("2021"));
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("WebResearchService strips Indonesian slang like 'cariin' and falls back to paper/history topic, plus SSRF-safe fetchWebpage", async () => {
  const q1 = WebResearchService.buildSearchQuery(
    "coba cariin daftar pustaka yang relevan",
    {
      docTitle: "Dokumen tanpa judul",
      outline: ["BAB I PENDAHULUAN", "BAB II TINJAUAN PUSTAKA"],
      fullText: "Fermentasi susu sapi menjadi yoghurt dengan bakteri asam laktat Lactobacillus bulgaricus."
    },
    [{ role: "user", text: "buat laporan praktikum pembuatan yogurt anak smp" }]
  );
  assert.equal(/\bcariin\b/i.test(q1), false, `Must never search conversational word 'cariin', got: ${q1}`);
  assert.ok(/yoghurt|yogurt|fermentasi|lactobacillus/i.test(q1), `Expected topic keywords from doc/history, got: ${q1}`);

  // SSRF guard rejects localhost/private IPs
  const blockedLocal = await WebResearchService.fetchWebpage("http://127.0.0.1:8080/secret");
  assert.equal(blockedLocal.ok, false);
  const blockedLan = await WebResearchService.fetchWebpage("http://192.168.1.5/admin");
  assert.equal(blockedLan.ok, false);

  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    if (url.includes("html.duckduckgo.com")) {
      return {
        ok: true,
        text: async () => '<a class="result__a" href="https://kemdikbud.go.id/biotek">Bioteknologi Pangan Yoghurt</a><a class="result__snippet">Fermentasi susu oleh Lactobacillus bulgaricus.</a>'
      };
    }
    if (url.includes("googleapis.com/books")) {
      return {
        ok: true,
        json: async () => ({
          items: [
            {
              volumeInfo: {
                title: "Ilmu Pengetahuan Alam SMP/MTs Kelas IX",
                authors: ["Siti Zubaidah"],
                publishedDate: "2018",
                publisher: "Kemendikbud",
                infoLink: "https://books.google.com/books?id=ipa9"
              }
            }
          ]
        })
      };
    }
    if (url.includes("kemdikbud.go.id")) {
      return {
        ok: true,
        text: async () => "<html><head><title>Bioteknologi Pangan</title><script>evil()</script></head><body><h1>Yoghurt</h1><p>Bakteri asam laktat mengubah laktosa menjadi asam laktat.</p></body></html>"
      };
    }
    return { ok: false, status: 404, json: async () => ({}) };
  };

  try {
    const webRes = await WebResearchService.searchWeb({ query: "bioteknologi pangan yoghurt", focus: "web" });
    assert.ok(webRes.sources.some((s) => s.uri === "https://kemdikbud.go.id/biotek"));
    assert.ok(webRes.sources.some((s) => s.uri === "https://books.google.com/books?id=ipa9"));

    const pageRes = await WebResearchService.fetchWebpage("https://kemdikbud.go.id/biotek");
    assert.equal(pageRes.ok, true);
    assert.ok(pageRes.text.includes("Bakteri asam laktat"));
    assert.equal(pageRes.text.includes("evil()"), false);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test("WebResearchService ranks domain keywords across full pasted reports instead of taking leading BAB headings", () => {
  const pastedReport = [
    "BAB I PENDAHULUAN DAN KAJIAN TEORI",
    "1.1 Latar Belakang Masalah",
    "Praktikum biologi kali ini membahas proses pengolahan bahan pangan tradisional di sekolah.",
    "1.2 Rumusan Masalah dan Tujuan Penulisan Laporan",
    "Menjelaskan penyebab kegagalan proses pembuatan produk olahan susu sapi di tingkat SMP.",
    "3.3 Kesimpulan",
    "Berdasarkan dua kali percobaan yang telah dilakukan, dapat ditarik kesimpulan berikut:",
    "Penggunaan starter yoghurt kemasan warung membuat proses pembuatan yoghurt pada percobaan pertama maupun kedua mengalami kegagalan karena susu menjadi basi dan berbau busuk.",
    "Kegagalan tersebut disebabkan oleh kurangnya bakteri hidup di dalam starter yoghurt, sehingga bakteri asam laktat Lactobacillus bulgaricus dan Streptococcus thermophilus tidak mampu membentuk yoghurt.",
    "cariin daftar pustaka yang sesuai sama ini"
  ].join("\n");

  const query = WebResearchService.buildSearchQuery(pastedReport, { docTitle: "Dokumen tanpa judul" });
  assert.equal(/\b(bab|pendahuluan|kajian|latar|belakang|rumusan|masalah|kesimpulan|cariin)\b/i.test(query), false, `Query leaked structural heading boilerplate: ${query}`);
  assert.ok(/yoghurt/i.test(query), `Expected 'yoghurt' in ranked query, got: ${query}`);
  assert.ok(/bakteri|lactobacillus|laktat|starter|fermentasi/i.test(query), `Expected domain biology terms in ranked query, got: ${query}`);
});
