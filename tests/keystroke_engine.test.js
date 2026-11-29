"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

test("KeystrokeEngine resolves keyDescriptors for letters, digits, punctuation, and non-ASCII fallback", () => {
  delete globalThis.GTyipeKeystrokeEngine;
  delete require.cache[require.resolve("../src/content/typer/keystroke_engine.js")];
  const engine = require("../src/content/typer/keystroke_engine.js");

  assert.deepEqual(engine.resolveKeyDescriptor("A"), { code: "KeyA", keyCode: 65, shiftKey: true, charCode: 65 });
  assert.deepEqual(engine.resolveKeyDescriptor("z"), { code: "KeyZ", keyCode: 90, shiftKey: false, charCode: 122 });
  assert.deepEqual(engine.resolveKeyDescriptor("5"), { code: "Digit5", keyCode: 53, shiftKey: false, charCode: 53 });
  assert.deepEqual(engine.resolveKeyDescriptor("."), { code: "Period", keyCode: 190, shiftKey: false, charCode: 46 });
  assert.deepEqual(engine.resolveKeyDescriptor("?"), { code: "Slash", keyCode: 191, shiftKey: true, charCode: 63 });
  assert.deepEqual(engine.resolveKeyDescriptor("\u2014"), { code: "", keyCode: 229, shiftKey: false, charCode: 8212 });
});

test("KeystrokeEngine dispatches beforeinput/input fallback when execCommand returns false and respects abort callback", async () => {
  const dispatched = [];
  const target = {
    isConnected: true,
    focus() {},
    dispatchEvent(e) {
      dispatched.push({ type: e.type, key: e.key, data: e.data, inputType: e.inputType });
      return true;
    }
  };
  const ifrDoc = {
    body: target,
    execCommand: () => false,
    getSelection: () => ({ rangeCount: 1 }),
    querySelector: () => target
  };
  const iframe = { contentDocument: ifrDoc, contentWindow: { focus() {} } };

  globalThis.window = globalThis;
  globalThis.Event = class { constructor(t, o = {}) { this.type = t; Object.assign(this, o); } };
  globalThis.KeyboardEvent = class extends globalThis.Event {};
  globalThis.InputEvent = class extends globalThis.Event {};
  globalThis.document = { body: target, querySelector: (s) => (s.includes("texteventtarget") ? iframe : target) };

  delete globalThis.GTyipeKeystrokeEngine;
  delete require.cache[require.resolve("../src/content/typer/keystroke_engine.js")];
  const engine = require("../src/content/typer/keystroke_engine.js");

  engine.insertChar("a", target, iframe);
  assert.equal(dispatched.some((d) => d.type === "beforeinput" && d.data === "a"), true);
  assert.equal(dispatched.some((d) => d.type === "input" && d.data === "a"), true);

  let count = 0;
  await engine.typeText("abcdef", target, iframe, {
    shouldAbort: () => {
      count += 1;
      return count > 2;
    }
  });
  const typedA = dispatched.filter((d) => d.type === "keypress").map((d) => d.key);
  assert.equal(typedA.includes("f"), false, "Should halt immediately once shouldAbort triggers");
});
