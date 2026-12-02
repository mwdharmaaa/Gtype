/**
 * GTyipe - Local Forensic AI Style Detector
 * Computes real stylometric metrics, cliché evidence, sentence burstiness,
 * and source consistency checks without fabricated percentage scores.
 */
(function initAiDetector(root, factory) {
  const api = factory(root);
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  root.GTyipeAiDetector = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function createAiDetector(root) {
  const HONEST_DISCLAIMER =
    "Audit lokal membaca variasi kalimat, pola frasa AI, dan kecocokan data sumber (bukan skor resmi Turnitin/GPTZero).";

  const EXTRA_AI_PATTERNS = [
    { pattern: /\bdi tengah pesatnya\b/gi, tip: "Langsung sebutkan kondisi lapangan yang terjadi" },
    { pattern: /\bmenjadi tonggak\b/gi, tip: "Ganti metafora klise dengan dampak yang terukur" },
    { pattern: /\bdalam lanskap\b/gi, tip: "Sebutkan bidang atau lokasi kajian secara langsung" },
    { pattern: /\bsecara menyeluruh dan terpadu\b/gi, tip: "Rinci langkah atau indikator nyatanya" },
    { pattern: /\bmerupakan aspek yang tidak terpisahkan\b/gi, tip: "Jelaskan hubungan kausalnya secara langsung" },
    { pattern: /\bsangatlah penting untuk\b/gi, tip: "Hapus penekanan klise, tulis alasan empirisnya" },
    { pattern: /\bmemberikan kontribusi (?:yang )?signifikan dalam berbagai aspek\b/gi, tip: "Sebutkan aspek spesifik yang terpengaruh" },
    { pattern: /\bsecara keseluruhan,?\s*dapat dikatakan\b/gi, tip: "Langsung tuliskan kesimpulan spesifiknya" }
  ];

  const OPENER_RE = /^(selain itu|di sisi lain|oleh karena itu|selanjutnya|lebih lanjut|dengan demikian),?\b/i;

  function getAntiSlop() {
    return root.GTyipeAntiSlop || (typeof require === "function" ? require("./anti_slop_rules.js") : null);
  }

  function extractBodyParagraphs(text) {
    return String(text || "")
      .split(/\r?\n+/)
      .map((line) => line.replace(/^\t+/, "").trim())
      .filter((line) => {
        if (!line || line.length < 15) return false;
        if (/^BAB\s+(?:[IVXLCDM]+|\d+)\b/i.test(line)) return false;
        if (/^\d+\.\d+(?:\.\d+)?\s+/.test(line)) return false;
        if (/^\|.*\|$/.test(line) || /\.{4,}/.test(line)) return false;
        return /[a-zA-Z]/.test(line);
      });
  }

  function splitSentences(paragraphs) {
    const protectedText = paragraphs
      .join(" ")
      .replace(/(\d)\.(\d)/g, "$1<DOT>$2")
      .replace(/\b(dkk|hlm|no|vol|dr|prof)\./gi, "$1<DOT>");

    return protectedText
      .split(/[.!?]+/)
      .map((s) => s.replace(/<DOT>/g, ".").trim())
      .filter((s) => s.split(/\s+/).filter(Boolean).length >= 3);
  }

  function computeSentenceMetrics(sentences) {
    if (sentences.length === 0) {
      return { sentenceCount: 0, wordCount: 0, avgWordsPerSentence: 0, minWords: 0, maxWords: 0, sentenceStdDev: 0 };
    }
    const lengths = sentences.map((s) => s.split(/\s+/).filter(Boolean).length);
    const wordCount = lengths.reduce((sum, n) => sum + n, 0);
    const avg = wordCount / lengths.length;
    const variance = lengths.reduce((sum, n) => sum + Math.pow(n - avg, 2), 0) / lengths.length;
    return {
      sentenceCount: lengths.length,
      wordCount,
      avgWordsPerSentence: Math.round(avg * 10) / 10,
      minWords: Math.min(...lengths),
      maxWords: Math.max(...lengths),
      sentenceStdDev: Math.round(Math.sqrt(variance) * 10) / 10
    };
  }

  function collectClicheFindings(sentences, findings, flaggedSnippets) {
    const antiSlop = getAntiSlop();
    const rules = [...(antiSlop?.AI_SLOP_RULES || []), ...EXTRA_AI_PATTERNS];
    let totalHits = 0;

    for (const sentence of sentences) {
      for (const rule of rules) {
        const re = new RegExp(rule.pattern.source, rule.pattern.flags);
        const m = sentence.match(re);
        if (m && m.length > 0) {
          totalHits += m.length;
          if (flaggedSnippets.length < 6) {
            flaggedSnippets.push({
              category: "cliche",
              phrase: m[0],
              tip: rule.tip,
              sentence: sentence.length > 180 ? `${sentence.slice(0, 177)}...` : sentence
            });
          }
          break;
        }
      }
    }

    if (totalHits > 0) {
      findings.push({
        severity: totalHits >= 2 ? "high" : "medium",
        category: "cliche",
        message: `Ditemukan ${totalHits} kalimat dengan frasa klise khas AI.`,
        evidence: flaggedSnippets.slice(0, 3).map((s) => s.phrase).join(", ")
      });
    }
  }

  function collectStructureFindings(paragraphs, sentences, metrics, findings, flaggedSnippets) {
    if (metrics.sentenceCount >= 4 && metrics.sentenceStdDev < 3.5) {
      findings.push({
        severity: metrics.sentenceStdDev < 2.5 ? "high" : "medium",
        category: "burstiness",
        message: `Panjang kalimat terlalu seragam (rata-rata ${metrics.avgWordsPerSentence} kata, simpangan baku ${metrics.sentenceStdDev} kata).`,
        evidence: `Rentang ${metrics.minWords}-${metrics.maxWords} kata/kalimat`
      });
    }

    const openerCounts = {};
    for (const unit of [...paragraphs, ...sentences]) {
      const m = unit.trim().match(OPENER_RE);
      if (m) {
        const key = m[1].toLowerCase();
        openerCounts[key] = (openerCounts[key] || 0) + 1;
      }
    }
    for (const [opener, count] of Object.entries(openerCounts)) {
      if (count >= 2) {
        findings.push({
          severity: count >= 3 ? "high" : "medium",
          category: "opener_repetition",
          message: `Transisi pembuka "${opener}" diulang ${count} kali.`,
          evidence: "Variasikan dengan penghubung organis seperti Adapun, Hal ini, atau Sejalan dengan."
        });
      }
    }

    if (paragraphs.length >= 3) {
      const paraLens = paragraphs.map((p) => p.split(/\s+/).filter(Boolean).length);
      const avgPara = paraLens.reduce((a, b) => a + b, 0) / paraLens.length;
      if (avgPara >= 25 && Math.max(...paraLens) - Math.min(...paraLens) <= 8) {
        findings.push({
          severity: "medium",
          category: "paragraph_uniformity",
          message: "Panjang antar-paragraf terlalu seragam sehingga ritme baca terasa mekanis.",
          evidence: `${Math.min(...paraLens)}-${Math.max(...paraLens)} kata per paragraf`
        });
      }
    }
  }

  function collectSourceClaims(text, sourceContext, findings) {
    const claims = [];
    const seen = new Set();
    const addClaim = (type, value, matchedInSource) => {
      const key = `${type}:${value.toLowerCase()}`;
      if (seen.has(key)) return;
      seen.add(key);
      claims.push({ type, value, matchedInSource });
    };

    const srcLower = String(sourceContext || "").toLowerCase();
    const hasSource = srcLower.trim().length >= 15;

    const citeRe = /\b([A-Z][a-zA-Z'-]+(?:\s+(?:&|dan|dkk\.?)\s+[A-Z][a-zA-Z'-]+)*)\s*\(\s*((?:19|20)\d{2})\s*\)/g;
    const parenCiteRe = /\(\s*([A-Z][a-zA-Z'-]+(?:\s*(?:&|dan|dkk\.?)\s*[A-Z][a-zA-Z'-]+)*),?\s+((?:19|20)\d{2})\s*\)/g;
    for (const re of [citeRe, parenCiteRe]) {
      let m;
      while ((m = re.exec(text)) !== null) {
        const author = m[1].trim();
        const year = m[2];
        const firstSurname = author.split(/[\s,]+/)[0].toLowerCase();
        const matched = hasSource && srcLower.includes(firstSurname) && srcLower.includes(year);
        addClaim("citation", `${author} (${year})`, matched);
      }
    }

    const pctRe = /\b\d+(?:[.,]\d+)?\s*%/g;
    let pm;
    while ((pm = pctRe.exec(text)) !== null) {
      const raw = pm[0].replace(/\s+/g, "");
      const alt = raw.includes(".") ? raw.replace(".", ",") : raw.replace(",", ".");
      const matched = hasSource && (srcLower.includes(raw.toLowerCase()) || srcLower.includes(alt.toLowerCase()));
      addClaim("percentage", raw, matched);
    }

    const placeholderRe = /\[PERLU DATA\/SITASI:[^\]]+\]/gi;
    let ph;
    while ((ph = placeholderRe.exec(text)) !== null) {
      addClaim("placeholder", ph[0], false);
    }

    const unverifiedClaims = claims.filter((c) => !c.matchedInSource);
    let sourceVerificationStatus = "no_claims_detected";
    if (claims.length > 0) {
      if (!hasSource) {
        sourceVerificationStatus = "unverified_no_source";
        findings.push({
          severity: "info",
          category: "source_audit",
          message: `${claims.length} sitasi/angka ditemukan, tetapi konteks sumber kosong untuk verifikasi otomatis.`,
          evidence: claims.slice(0, 3).map((c) => c.value).join(", ")
        });
      } else if (unverifiedClaims.length > 0) {
        sourceVerificationStatus = "unverified_claims_found";
        findings.push({
          severity: "medium",
          category: "source_audit",
          message: `${unverifiedClaims.length} sitasi/angka tidak ditemukan di konteks dokumen atau prompt.`,
          evidence: unverifiedClaims.slice(0, 3).map((c) => c.value).join(", ")
        });
      } else {
        sourceVerificationStatus = "verified_against_source";
      }
    }

    return { unverifiedClaims, sourceVerificationStatus };
  }

  function analyzeDraft(text, options = {}) {
    const paragraphs = extractBodyParagraphs(text);
    const sentences = splitSentences(paragraphs);
    const metrics = computeSentenceMetrics(sentences);

    if (metrics.sentenceCount < 3 || metrics.wordCount < 30) {
      return {
        insufficientData: true,
        riskLevel: "insufficient",
        riskLabel: "Belum Cukup Data",
        metrics,
        findings: [{
          severity: "info",
          category: "sample_size",
          message: `Teks hanya ${metrics.sentenceCount} kalimat (${metrics.wordCount} kata). Minimal 3 kalimat dan 30 kata untuk audit pola yang jujur.`,
          evidence: ""
        }],
        flaggedSnippets: [],
        unverifiedClaims: [],
        sourceVerificationStatus: "insufficient_data",
        honestDisclaimer: HONEST_DISCLAIMER
      };
    }

    const findings = [];
    const flaggedSnippets = [];

    collectClicheFindings(sentences, findings, flaggedSnippets);
    collectStructureFindings(paragraphs, sentences, metrics, findings, flaggedSnippets);
    const { unverifiedClaims, sourceVerificationStatus } = collectSourceClaims(
      paragraphs.join("\n"),
      options.sourceContext || "",
      findings
    );

    const docAvg = Number(options.writingFingerprint?.avgWordsPerSentence || 0);
    if (docAvg > 0) {
      const delta = Math.round(Math.abs(metrics.avgWordsPerSentence - docAvg) * 10) / 10;
      if (delta >= 6) {
        findings.push({
          severity: "medium",
          category: "cadence_drift",
          message: `Ritme kalimat bergeser ${delta} kata dari gaya naskah asli (${docAvg} kata/kalimat).`,
          evidence: `Draf ${metrics.avgWordsPerSentence} vs naskah ${docAvg} kata/kalimat`
        });
      }
    }

    const highCount = findings.filter((f) => f.severity === "high").length;
    const medCount = findings.filter((f) => f.severity === "medium").length;
    let riskLevel = "low";
    let riskLabel = "Risiko Pola AI Rendah";
    if (highCount >= 2 || (highCount >= 1 && medCount >= 2) || medCount >= 4) {
      riskLevel = "high";
      riskLabel = "Risiko Pola AI Tinggi";
    } else if (highCount >= 1 || medCount >= 1) {
      riskLevel = "medium";
      riskLabel = "Risiko Pola AI Sedang";
    }

    return {
      insufficientData: false,
      riskLevel,
      riskLabel,
      metrics,
      findings,
      flaggedSnippets,
      unverifiedClaims,
      sourceVerificationStatus,
      honestDisclaimer: HONEST_DISCLAIMER
    };
  }

  return { HONEST_DISCLAIMER, EXTRA_AI_PATTERNS, analyzeDraft };
});
