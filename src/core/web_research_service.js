/**
 * GTyipe - Autonomous Academic & Web Research Service
 * Queries DuckDuckGo, Google Books, Crossref, OpenAlex, Wikipedia, and reads public URLs
 * with strict SSRF protection and smart topic extraction from paper/history context.
 */

const SEARCH_INTENT_RE =
  /\b(cari(?:kan|lah|in)?|nyari(?:in)?|browsing|browse|search|referensi|daftar\s+pustaka|dapus|kepustakaan|sumber(?:\s+nyata|\s+terpercaya|\s+relevan|\s+ilmiah)?|jurnal|buku|artikel|penelitian\s+terdahulu|sitasi|doi|tautan|link|url|berita|terbaru|fakta|statistik|kemdikbud|scholar)\b/i;

const FORMAT_ONLY_RE =
  /^\s*(?:rapikan|ubah|ganti|atur|set|terapkan|jadikan)\s+(?:spasi|margin|font|ukuran|rata|nomor\s+halaman)\b/i;

const STOPWORDS_RE =
  /\b(tolong(?:in)?|coba|kamu|kamua|aku|saya|anda|kita|untuk|buat(?:in|kan)?|bikin(?:in)?|kasih|daftar|pustaka(?:nya)?|dapus|kepustakaan|cari(?:kan|lah|in)?|nyari(?:in)?|bantuin|bantu|aja|saja|yang|relevan|sesuai|sama|dengan|isi|tulisan|naskah|dokumen|paper(?:nya)?|laporan|topik|sumber(?:nya)?|referensi(?:nya)?|dari|tentang|mengenai|browsing|browse|search|mohon|dong|ya|sih|nih|itu|ini|sekarang|langsung|lebih|bagus|lengkap|tanpa|judul|bab|pendahuluan|kajian|teori|landasan|pembahasan|kesimpulan|metode|metodologi|penutup|latar|belakang|rumusan|masalah|tujuan|manfaat|hasil|percobaan|praktikum|eksperimen|tabel|gambar|halaman|berdasarkan|dapat|ditarik|dijelaskan|dilakukan|menggunakan|membuat|terjadi|menjadi|merupakan|adalah|sebagai|tersebut|karena|karna|sehingga|namun|tetapi|maupun|bahwa|pada|dalam|kali|dua|tiga|satu|pertama|kedua|ketiga|kurangnya|tidak|bisa|harus|akan|telah|sudah|secara|antara|atas|bawah|bagi|oleh|lain|sangat|hanya|juga|atau|dan|di|ke|serta|terhadap|yaitu|yakni|hal|agar|supaya|bila|jika|saat|ketika|membahas|menjelaskan|penyebab|kegagalan|proses)\b/gi;

const BLOCKED_HOST_RE =
  /^(?:localhost|.*\.localhost|127\.\d+\.\d+\.\d+|0\.0\.0\.0|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(?:1[6-9]|2\d|3[01])\.\d+\.\d+|169\.254\.\d+\.\d+|\[::1?\]|::1?|\[::ffff:[^\]]+\]|::ffff:.*|\[fe80:[^\]]+\]|\[f[cd][0-9a-f]{2}:[^\]]+\]|metadata\.google\.internal|.*\.local|.*\.internal|\d+|0x[0-9a-f]+)$/i;

function isBlockedPublicUrl(parsed) {
  if (!parsed || !/^https?:$/i.test(parsed.protocol)) return true;
  if (parsed.username || parsed.password) return true;
  return BLOCKED_HOST_RE.test(String(parsed.hostname || "").trim());
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 5000) {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    try { controller.abort(); } catch {}
  }, timeoutMs);
  try {
    return await fetch(url, { credentials: "omit", ...options, signal: controller.signal });
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchJsonWithTimeout(url, timeoutMs = 4500) {
  const res = await fetchWithTimeout(url, {}, timeoutMs);
  if (!res || !res.ok) return null;
  try {
    return await res.json();
  } catch {
    return null;
  }
}

function extractCleanTokens(raw) {
  return String(raw || "")
    .replace(/https?:\/\/\S+/gi, " ")
    .replace(/\bBAB\s+[IVXLCDM0-9]+\b/gi, " ")
    .replace(/[^\p{L}\p{N}\s-]/gu, " ")
    .replace(STOPWORDS_RE, " ")
    .replace(/\b\d+\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function rankDomainKeywords(cleanedText, limit = 7) {
  const counts = new Map();
  const display = new Map();
  for (const token of String(cleanedText || "").split(/\s+/)) {
    const low = token.toLowerCase();
    if (low.length < 3) continue;
    // Slight bonus for capitalized/Latin terms or longer domain nouns
    const bonus = (/^[A-Z]/.test(token) ? 0.5 : 0) + (low.length >= 7 ? 0.35 : 0);
    counts.set(low, (counts.get(low) || 0) + 1 + bonus);
    if (!display.has(low)) display.set(low, token);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([low]) => display.get(low));
}

function buildSearchQuery(prompt, pageProfile = null, history = []) {
  const cleanedPrompt = extractCleanTokens(prompt);
  const promptWords = cleanedPrompt.split(/\s+/).filter((w) => w.length >= 3);

  // Short/focused user query: preserve word order directly
  if (cleanedPrompt.length <= 140 && promptWords.length >= 2) {
    return cleanedPrompt;
  }

  // Long pasted chapter/report prompt: extract highest-signal domain keywords across full prompt
  if (cleanedPrompt.length > 140 && promptWords.length >= 3) {
    const ranked = rankDomainKeywords(cleanedPrompt, 7);
    if (ranked.length >= 2) {
      return ranked.join(" ").slice(0, 140).trim();
    }
  }

  const parts = [];
  if (cleanedPrompt) parts.push(cleanedPrompt);

  const rawTitle = String(pageProfile?.docTitle || "")
    .replace(/dokumen\s+(?:tanpa\s+judul|google\s+docs)/i, "")
    .trim();
  const cleanTitle = extractCleanTokens(rawTitle);
  if (cleanTitle) parts.push(cleanTitle);

  if (Array.isArray(pageProfile?.outline) && pageProfile.outline.length > 0) {
    const cleanOutline = extractCleanTokens(
      pageProfile.outline
        .filter((h) => !/^(?:BAB\s+[IVXLCDM]+|DAFTAR\s+(?:ISI|PUSTAKA)|KATA\s+PENGANTAR)$/i.test(String(h).trim()))
        .slice(0, 6)
        .join(" ")
    );
    if (cleanOutline) parts.push(cleanOutline);
  }

  const docBody = extractCleanTokens(String(pageProfile?.fullText || "").slice(0, 3500));
  if (docBody) parts.push(docBody);

  if (parts.join(" ").trim().length < 18 && Array.isArray(history) && history.length > 0) {
    const recentHistory = history
      .slice(-4)
      .map((m) => extractCleanTokens(String(m?.text || m?.content || "").slice(0, 600)))
      .filter(Boolean)
      .join(" ");
    if (recentHistory) parts.push(recentHistory);
  }

  const ranked = rankDomainKeywords(parts.join(" "), 7);
  return ranked.join(" ").slice(0, 140).trim() || "referensi karya ilmiah";
}

function unwrapDuckDuckGoHref(rawHref) {
  const href = String(rawHref || "").trim();
  if (!href) return "";
  if (href.includes("uddg=")) {
    try {
      const u = new URL(href.startsWith("//") ? `https:${href}` : href, "https://html.duckduckgo.com");
      const target = u.searchParams.get("uddg");
      if (target && /^https?:\/\//i.test(target)) return target;
    } catch {}
  }
  return /^https?:\/\//i.test(href) ? href : "";
}

function decodeHtmlEntities(str) {
  return String(str || "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ");
}

async function queryDuckDuckGo(query) {
  const url = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`;
  const res = await fetchWithTimeout(url, {}, 5000);
  if (!res || !res.ok) return [];
  const html = await res.text().catch(() => "");
  if (!html) return [];

  const results = [];
  const linkRe = /<a[^>]*class=["'][^"']*result__a[^"']*["'][^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  const snippetRe = /<a[^>]*class=["'][^"']*result__snippet[^"']*["'][^>]*>([\s\S]*?)<\/a>|<div[^>]*class=["'][^"']*result__snippet[^"']*["'][^>]*>([\s\S]*?)<\/div>/gi;
  const snippets = [];
  let sm;
  while ((sm = snippetRe.exec(html)) !== null) {
    snippets.push(decodeHtmlEntities((sm[1] || sm[2] || "").replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim());
  }

  let m;
  let idx = 0;
  while ((m = linkRe.exec(html)) !== null && results.length < 5) {
    const uri = unwrapDuckDuckGoHref(decodeHtmlEntities(m[1]));
    const title = decodeHtmlEntities(m[2].replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim();
    if (uri && title && !uri.includes("duckduckgo.com")) {
      results.push({ title, authors: "", year: "", venue: snippets[idx] || "Web", uri, provider: "Web" });
    }
    idx += 1;
  }
  return results;
}

async function queryGoogleBooks(query) {
  const url = `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(query)}&maxResults=4`;
  const data = await fetchJsonWithTimeout(url);
  const items = Array.isArray(data?.items) ? data.items : [];
  return items.map((item) => {
    const v = item?.volumeInfo || {};
    const title = String(v.title || "").trim();
    const authors = Array.isArray(v.authors) ? v.authors.slice(0, 3).join(", ") : "";
    const year = String(v.publishedDate || "").slice(0, 4);
    const venue = String(v.publisher || "Buku").trim();
    const uri = String(v.infoLink || v.canonicalVolumeLink || "").trim();
    return title && /^https?:\/\//i.test(uri) ? { title, authors, year, venue, uri, provider: "GoogleBooks" } : null;
  }).filter(Boolean);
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
    const venue = Array.isArray(item["container-title"]) ? item["container-title"][0] : "";
    const uri = item.URL || (item.DOI ? `https://doi.org/${item.DOI}` : "");
    return title && uri ? { title, authors, year, venue, uri, provider: "Crossref" } : null;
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

function dedupeSources(merged, limit = 8) {
  const seen = new Set();
  const sources = [];
  for (const src of merged) {
    if (!src?.uri) continue;
    const key = src.uri.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    sources.push(src);
    if (sources.length >= limit) break;
  }
  return sources;
}

function formatSourcesContext(query, sources) {
  const lines = sources.map((s, idx) => {
    const meta = [s.authors, s.year ? `(${s.year})` : "", s.venue].filter(Boolean).join(" ");
    return `${idx + 1}. ${meta ? `${meta}. ` : ""}${s.title} - ${s.uri}`;
  });
  return sources.length > 0
    ? `[HASIL PENCARIAN REFERENSI TERVERIFIKASI UNTUK "${query}"]:\n${lines.join("\n")}\n[Gunakan hanya sumber nyata yang relevan di atas dan sertakan tautan/DOI persis seperti tertulis.]`
    : "";
}

export const WebResearchService = {
  shouldSearchWeb(prompt) {
    const text = String(prompt || "").trim();
    if (!text || FORMAT_ONLY_RE.test(text)) return false;
    return SEARCH_INTENT_RE.test(text) || /https?:\/\/\S+/i.test(text);
  },

  buildSearchQuery,

  async searchWeb({ query, focus = "web" } = {}) {
    const cleanQ = String(query || "").trim().slice(0, 160);
    if (!cleanQ) return { query: "", sources: [], contextText: "" };

    let batches;
    if (focus === "books") {
      batches = await Promise.all([queryGoogleBooks(cleanQ), queryDuckDuckGo(cleanQ), queryOpenAlex(cleanQ)]);
    } else if (focus === "academic") {
      batches = await Promise.all([queryCrossref(cleanQ), queryOpenAlex(cleanQ), queryGoogleBooks(cleanQ)]);
    } else {
      batches = await Promise.all([queryDuckDuckGo(cleanQ), queryGoogleBooks(cleanQ), queryCrossref(cleanQ), queryOpenAlex(cleanQ), queryWikipedia(cleanQ)]);
    }

    const sources = dedupeSources(batches.flat(), 8);
    return { query: cleanQ, sources, contextText: formatSourcesContext(cleanQ, sources) };
  },

  async searchReferences(prompt, pageProfile = null, history = []) {
    const query = buildSearchQuery(prompt, pageProfile, history);
    return this.searchWeb({ query, focus: "web" });
  },

  async fetchWebpage(rawUrl) {
    let parsed;
    try {
      parsed = new URL(String(rawUrl || "").trim());
    } catch {
      return { ok: false, url: String(rawUrl || ""), error: "Invalid URL" };
    }
    if (isBlockedPublicUrl(parsed)) {
      return { ok: false, url: parsed.href, error: "Blocked non-public URL" };
    }

    let currentUrl = parsed.href;
    let res = null;
    for (let hop = 0; hop <= 2; hop++) {
      res = await fetchWithTimeout(currentUrl, { redirect: "manual" }, 5500);
      if (!res) {
        return { ok: false, url: currentUrl, error: "HTTP 0" };
      }
      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers?.get?.("location") || "";
        if (!loc || hop === 2) {
          return { ok: false, url: currentUrl, error: "Blocked redirect target" };
        }
        let nextParsed;
        try {
          nextParsed = new URL(loc, currentUrl);
        } catch {
          return { ok: false, url: currentUrl, error: "Invalid redirect URL" };
        }
        if (isBlockedPublicUrl(nextParsed)) {
          return { ok: false, url: currentUrl, error: "Blocked non-public redirect URL" };
        }
        currentUrl = nextParsed.href;
        continue;
      }
      break;
    }

    if (!res || !res.ok) {
      return { ok: false, url: currentUrl, error: `HTTP ${res?.status || 0}` };
    }
    const contentType = String(res.headers?.get?.("content-type") || "").toLowerCase();
    if (contentType && !/^(?:text\/|application\/(?:xhtml\+xml|xml|json|javascript|ld\+json))/.test(contentType)) {
      return { ok: false, url: currentUrl, error: `Unsupported content type: ${contentType}` };
    }
    const rawHtml = await res.text().catch(() => "");
    const html = rawHtml.slice(0, 120000);
    const text = decodeHtmlEntities(
      html
        .replace(/<(script|style|noscript|svg)[^>]*>[\s\S]*?<\/\1>/gi, " ")
        .replace(/<[^>]+>/g, " ")
    ).replace(/\s+/g, " ").trim().slice(0, 6000);
    return { ok: true, url: currentUrl, text };
  }
};
