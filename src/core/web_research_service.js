/**
 * GTyipe - Academic & Web Research Service
 * Queries Crossref, OpenAlex, and Wikipedia APIs to ground bibliography and factual claims
 * when native Gemini search grounding is unavailable or OpenAI is active.
 */

const SEARCH_INTENT_RE =
  /\b(cari(?:kan|lah)?|browsing|browse|search|referensi|daftar\s+pustaka|kepustakaan|sumber(?:\s+nyata|\s+terpercaya|\s+relevan|\s+ilmiah)?|jurnal|buku|artikel|penelitian\s+terdahulu|sitasi|doi|tautan|link|url|berita|terbaru|fakta|statistik|kemdikbud|scholar)\b/i;

const FORMAT_ONLY_RE =
  /^\s*(?:rapikan|ubah|ganti|atur|set|terapkan|jadikan)\s+(?:spasi|margin|font|ukuran|rata|nomor\s+halaman)\b/i;

const STOPWORDS_RE =
  /\b(tolong|coba|kamu|aku|saya|anda|untuk|daftar|pustakanya|pustaka|carikan|cari|aja|saja|yang|relevan|sama|dengan|isi|tulisan|kamua|buat|sumber|referensi|dari|tentang|mengenai|browsing|search|mohon|dong|ya|itu|ini)\b/gi;

async function fetchJsonWithTimeout(url, timeoutMs = 4500) {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    try { controller.abort(); } catch {}
  }, timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function buildSearchQuery(prompt, pageProfile = null) {
  const cleaned = String(prompt || "")
    .replace(/https?:\/\/\S+/gi, " ")
    .replace(/[^\p{L}\p{N}\s-]/gu, " ")
    .replace(STOPWORDS_RE, " ")
    .replace(/\s+/g, " ")
    .trim();

  const title = String(pageProfile?.docTitle || "")
    .replace(/dokumen\s+(?:tanpa\s+judul|google\s+docs)/i, "")
    .trim();

  const combined = cleaned.length >= 12 ? cleaned : `${cleaned} ${title}`.trim();
  return (combined || title || "bioteknologi fermentasi").slice(0, 140).trim();
}

async function queryCrossref(query) {
  const url = `https://api.crossref.org/works?query=${encodeURIComponent(query)}&rows=4&select=title,author,published,container-title,DOI,URL`;
  const data = await fetchJsonWithTimeout(url);
  const items = Array.isArray(data?.message?.items) ? data.message.items : [];
  return items.map((item) => {
    const title = Array.isArray(item.title) ? item.title[0] : (item.title || "");
    const authors = Array.isArray(item.author)
      ? item.author.slice(0, 3).map((a) => `${a.family || ""}${a.given ? `, ${a.given[0]}.` : ""}`).filter(Boolean).join(", ")
      : "";
    const year = item.published?.["date-parts"]?.[0]?.[0] || "";
    const journal = Array.isArray(item["container-title"]) ? item["container-title"][0] : "";
    const uri = item.URL || (item.DOI ? `https://doi.org/${item.DOI}` : "");
    return title && uri ? { title, authors, year, venue: journal, uri, provider: "Crossref" } : null;
  }).filter(Boolean);
}

async function queryOpenAlex(query) {
  const url = `https://api.openalex.org/works?search=${encodeURIComponent(query)}&per-page=4`;
  const data = await fetchJsonWithTimeout(url);
  const items = Array.isArray(data?.results) ? data.results : [];
  return items.map((item) => {
    const title = item.title || "";
    const authors = Array.isArray(item.authorships)
      ? item.authorships.slice(0, 3).map((a) => a.author?.display_name).filter(Boolean).join(", ")
      : "";
    const year = item.publication_year || "";
    const venue = item.primary_location?.source?.display_name || "";
    const uri = item.doi || item.id || "";
    return title && uri ? { title, authors, year, venue, uri, provider: "OpenAlex" } : null;
  }).filter(Boolean);
}

async function queryWikipedia(query) {
  const url = `https://id.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&srlimit=3&format=json&origin=*`;
  const data = await fetchJsonWithTimeout(url);
  const items = Array.isArray(data?.query?.search) ? data.query.search : [];
  return items.map((item) => {
    const title = item.title || "";
    const uri = title ? `https://id.wikipedia.org/wiki/${encodeURIComponent(title.replace(/\s+/g, "_"))}` : "";
    return title && uri ? { title: `${title} - Wikipedia`, authors: "Wikipedia", year: "", venue: "Ensiklopedia", uri, provider: "Wikipedia" } : null;
  }).filter(Boolean);
}

export const WebResearchService = {
  shouldSearchWeb(prompt) {
    const text = String(prompt || "").trim();
    if (!text || FORMAT_ONLY_RE.test(text)) return false;
    return SEARCH_INTENT_RE.test(text);
  },

  buildSearchQuery,

  async searchReferences(prompt, pageProfile = null) {
    const query = buildSearchQuery(prompt, pageProfile);
    const [crossref, openAlex, wiki] = await Promise.all([
      queryCrossref(query),
      queryOpenAlex(query),
      queryWikipedia(query)
    ]);

    const merged = [...crossref, ...openAlex, ...wiki];
    const seen = new Set();
    const sources = [];
    for (const src of merged) {
      const key = (src.uri || src.title).toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      sources.push(src);
      if (sources.length >= 8) break;
    }

    const lines = sources.map((s, idx) => {
      const meta = [s.authors, s.year ? `(${s.year})` : "", s.venue].filter(Boolean).join(" ");
      return `${idx + 1}. ${meta ? `${meta}. ` : ""}${s.title} - ${s.uri}`;
    });

    const contextText = sources.length > 0
      ? `[HASIL PENCARIAN REFERENSI TERVERIFIKASI UNTUK "${query}"]:\n${lines.join("\n")}\n[Gunakan hanya sumber nyata di atas dan sertakan tautan/DOI persis seperti tertulis.]`
      : "";

    return { query, sources, contextText };
  }
};
