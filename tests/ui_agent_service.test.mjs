import test from "node:test";
import assert from "node:assert/strict";
import { UiAgentService } from "../src/core/ui_agent_service.js";
import { AIClient } from "../src/core/ai_client.js";

test("UiAgentService parses fenced/broken JSON plans and unwraps chrome.scripting MAIN-world execution", async () => {
  const fenced = UiAgentService.parseUiPlanResponse('```json\n{"done":false,"rationale":"click insert","action":{"type":"click_element","selector":"#docs-insert-menu"}}\n```');
  assert.equal(fenced.done, false);
  assert.equal(fenced.action.selector, "#docs-insert-menu");

  const recovered = UiAgentService.parseUiPlanResponse('Here is plan: {"done":true,"rationale":"finished"} thanks');
  assert.equal(recovered.done, true);
  assert.equal(recovered.rationale, "finished");

  const invalid = UiAgentService.parseUiPlanResponse("not json");
  assert.equal(invalid.done, true);

  delete globalThis.chrome;
  const unavail = await UiAgentService.executeMainWorldAction(1, "menu_search", { query: "Break" });
  assert.equal(unavail.success, false);

  globalThis.chrome = {
    scripting: {
      executeScript: async ({ target, world, args }) => [{ result: { success: true, tabId: target.tabId, world, args } }]
    }
  };
  const ok = await UiAgentService.executeMainWorldAction(7, "menu_search", { query: "Nomor halaman" });
  assert.equal(ok.success, true);
  assert.equal(ok.world, "MAIN");
  assert.equal(ok.tabId, 7);

  const origGen = AIClient.generate;
  AIClient.generate = async () => '{"done":false,"rationale":"step 1","action":{"type":"menu_search","query":"Table"}}';
  try {
    const plan = await UiAgentService.planNextUiStep({ apiKey: "k" }, { goal: "Insert table", step: 1, uiState: { elements: [] } });
    assert.equal(plan.done, false);
    assert.equal(plan.action.type, "menu_search");
  } finally {
    AIClient.generate = origGen;
  }
});
