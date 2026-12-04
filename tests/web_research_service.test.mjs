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
