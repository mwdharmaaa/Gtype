"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const presets = require("../src/shared/format_presets.js");
const ext = require("../src/shared/format_protocol_ext.js");

const helpers = {
  clampNumber: presets.clampNumber,
  resolveAlignAlias: presets.resolveAlignAlias,
  normalizeScope: (s) => (s === "selection" ? "selection" : "document"),
  normalizeCore: (a) => (a && a.type ? a : null)
};

test("format_protocol_ext validates hex colors, clamps tables, and describes extended actions", () => {
  assert.equal(ext.sanitizeHexColor(" #FF00AA "), "#ff00aa");
  assert.equal(ext.sanitizeHexColor("transparent"), "none");
  assert.equal(ext.sanitizeHexColor("rgb(1,2,3)"), undefined);

  const tbl = ext.normalizeExtendedAction({
    type: "insertTable",
    cols: 20,
    rows: 30,
    headers: ["A", "B"],
    data: [["1", "2"]]
  }, helpers);
  assert.equal(tbl.cols, 12);
  assert.equal(tbl.rows, 20);
  assert.equal(ext.describeExtendedAction(tbl), "Sisipkan Tabel: 20 baris x 12 kolom");

  const targeted = ext.normalizeExtendedAction({
    type: "formatByTarget",
    query: "BAB 2",
    matchType: "section",
    actions: [{ type: "setBold", isBold: true }]
  }, helpers);
  assert.equal(targeted.matchType, "section");
  assert.equal(targeted.actions[0].scope, "selection");

  const ui = ext.normalizeExtendedAction({ type: "runAutonomousUi", goal: "Enable line numbers", maxSteps: 99 }, helpers);
  assert.equal(ui.maxSteps, 15);
  assert.equal(ext.normalizeExtendedAction({ type: "unknown" }, helpers), null);
});
