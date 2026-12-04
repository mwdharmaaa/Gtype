---
id: "006"
title: "Handle HTTP 429 grounding quota fallback to WebResearchService and separate 429 vs 503 errors"
type: "fix"
status: "done"
created_at: "2026-12-04"
updated_at: "2026-12-04"
---

# [Fix] Handle HTTP 429 grounding quota fallback to WebResearchService and separate 429 vs 503 errors

## Description
Handle HTTP 429 grounding quota fallback to WebResearchService and separate 429 vs 503 errors

## Acceptance Criteria
- [x] `AIClient.executeGeminiDetailed` detects HTTP 429 quota/billing rejections on `tools: [{ google_search: {} }]` and retries immediately without `tools` so `WebResearchService` (Crossref/OpenAlex/Wikipedia) handles references seamlessly
- [x] `AIClient.executeGeminiDetailed` separates HTTP 429 quota exceeded from HTTP 503 high demand, skipping redundant backoff waits on exhausted models and throwing accurate quota diagnostics
- [x] All 146 unit tests pass (`bash test.sh`) with zero regressions

## Context / Notes
- Target files: 
- Dependencies: None
