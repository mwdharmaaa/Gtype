(function initAntiSlopRules(root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  root.GTyipeAntiSlop = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function createAntiSlopRules() {
  const AI_SLOP_RULES = [
    { pattern: /\bdi era (?:digital|globalisasi|modern|teknologi|industri 4\.0)(?: saat ini| yang serba cepat)?\b/gi, tip: "Langsung sebutkan konteks empiris atau tempat penelitian" },
    { pattern: /\btidak dapat dipungkiri(?: bahwa)?\b/gi, tip: "Hapus retorika filler, langsung tulis klaim intinya" },
    { pattern: /\bseiring berjalannya waktu\b/gi, tip: "Ganti dengan periode atau dinamika lapangan yang spesifik" },
    { pattern: /\bpenting untuk dicatat(?: bahwa)?\b/gi, tip: "Langsung nyatakan fakta tanpa pembuka meta" },
    { pattern: /\bperlu digarisbawahi(?: bahwa)?\b/gi, tip: "Langsung sampaikan argumen tanpa penekanan klise" },
    { pattern: /\bdalam konteks (?:ini|tersebut)\b/gi, tip: "Sebutkan variabel atau objek kajian secara eksplisit" },
    { pattern: /\bsecara holistik\b/gi, tip: "Jelaskan aspek konkret yang ditinjau alih-alih kata 'holistik'" },
    { pattern: /\bsecara komprehensif\b/gi, tip: "Rinci indikator atau cakupan nyatanya" },
    { pattern: /\bmemainkan peran (?:penting|krusial|vital|sentral)\b/gi, tip: "Pakai kata kerja kausal yang konkret (misal: mempercepat, menurunkan)" },
    { pattern: /\bmenjadi pilar utama\b/gi, tip: "Jelaskan fungsi nyatanya secara langsung" },
    { pattern: /\bdengan demikian,?\s*dapat disimpulkan bahwa\b/gi, tip: "Langsung nyatakan kesimpulan spesifik tanpa frasa template" },
    { pattern: /\btantangan dan peluang\b/gi, tip: "Sebutkan hambatan dan kondisi nyatanya" }
  ];

  const LEADING_OPENER_PATTERNS = [
    /^(?:di era (?:digital|globalisasi|modern|teknologi|industri 4\.0)(?: saat ini| yang serba cepat)?,?\s+)/i,
    /^(?:tidak dapat dipungkiri(?:\s+bahwa)?,?\s+)/i,
    /^(?:seiring berjalannya waktu,?\s+)/i,
    /^(?:penting untuk dicatat(?:\s+bahwa)?,?\s+)/i,
    /^(?:perlu digarisbawahi(?:\s+bahwa)?,?\s+)/i
  ];

  function capitalizeFirst(str) {
    if (!str) return str;
    return str.charAt(0).toUpperCase() + str.slice(1);
  }

  function stripLeadingSlopOpeners(text) {
    if (!text || typeof text !== "string") return "";
    return text.split(/(\r?\n)/).map((part) => {
      if (part === "\n" || part === "\r\n") return part;
      const leadingWsMatch = part.match(/^([ \t]*)/);
      const leadWs = leadingWsMatch ? leadingWsMatch[1] : "";
      let body = part.slice(leadWs.length);
      for (const re of LEADING_OPENER_PATTERNS) {
        if (re.test(body)) {
          const stripped = body.replace(re, "").trimStart();
          if (stripped.length >= 12) {
            body = capitalizeFirst(stripped);
          }
        }
      }
      return leadWs + body;
    }).join("");
  }

  function auditAiSlop(text) {
    if (!text || typeof text !== "string") {
      return { slopIssues: [], slopPenalty: 0, isClean: true };
    }
    const slopIssues = [];
    for (const rule of AI_SLOP_RULES) {
      const matches = text.match(rule.pattern);
      if (matches && matches.length > 0) {
        slopIssues.push({ phrase: matches[0], count: matches.length, tip: rule.tip });
      }
    }

    const lines = text.split(/\r?\n+/).map((l) => l.trim()).filter(Boolean);
    const openerCounts = {};
    for (const l of lines) {
      const m = l.match(/^(selain itu|di sisi lain|oleh karena itu|selanjutnya|lebih lanjut),?\b/i);
      if (m) {
        const key = m[1].toLowerCase();
        openerCounts[key] = (openerCounts[key] || 0) + 1;
      }
    }
    for (const [opener, count] of Object.entries(openerCounts)) {
      if (count >= 3) {
        slopIssues.push({
          phrase: `Transisi berulang "${opener}" (${count}x)`,
          count,
          tip: "Variasikan transisi antar-paragraf agar ritme tulisan tidak monoton"
        });
      }
    }

    const slopPenalty = Math.min(20, slopIssues.reduce((acc, item) => acc + Math.min(4, item.count * 2), 0));
    return { slopIssues, slopPenalty, isClean: slopIssues.length === 0 };
  }

  function analyzeWritingStyle(paragraphs) {
    if (!Array.isArray(paragraphs) || paragraphs.length === 0) {
      return { avgWordsPerSentence: 0, sampleAnchorParagraphs: [], styleSummary: "" };
    }
    const bodyParas = paragraphs.filter((p) => {
      if (!p || typeof p !== "string") return false;
      const t = p.trim();
      if (t.length < 90 || t.length > 900) return false;
      if (/^BAB\s+/i.test(t) || /^\d+\.\d+/.test(t) || /\.{3,}/.test(t)) return false;
      return /[a-z]/.test(t);
    });

    const sentences = bodyParas.join(" ").split(/[.!?]+/).map((s) => s.trim()).filter((s) => s.split(/\s+/).length >= 3);
    const totalWords = sentences.reduce((sum, s) => sum + s.split(/\s+/).length, 0);
    const avgWordsPerSentence = sentences.length > 0 ? Math.round((totalWords / sentences.length) * 10) / 10 : 15;
    const sampleAnchorParagraphs = bodyParas.slice(0, 2).map((p) => p.slice(0, 380));
    const cadence = avgWordsPerSentence <= 13 ? "ringkas dan lugas" : (avgWordsPerSentence <= 20 ? "seimbang dan analitis" : "deskriptif mendalam");

    return {
      avgWordsPerSentence,
      sampleAnchorParagraphs,
      styleSummary: `Rata-rata ${avgWordsPerSentence} kata/kalimat (${cadence})`
    };
  }

  return { AI_SLOP_RULES, auditAiSlop, analyzeWritingStyle, stripLeadingSlopOpeners };
});
