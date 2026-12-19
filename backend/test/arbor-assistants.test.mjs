import test from "node:test";
import assert from "node:assert/strict";
import { getArborAssistant, listArborAssistants } from "../src/arbor-assistants.mjs";

test("ARBOR catalogue exposes six unique planned assistant profiles", () => {
  const assistants = listArborAssistants();
  assert.equal(assistants.length, 6);
  assert.equal(new Set(assistants.map((item) => item.id)).size, 6);
  assert.equal(new Set(assistants.map((item) => item.key)).size, 6);
  assert.ok(assistants.every((item) => item.status === "planned"));
});

test("every assistant declares tasks, sources, and authority boundaries", () => {
  for (const assistant of listArborAssistants()) {
    assert.ok(assistant.permittedTasks.length > 0, assistant.key);
    assert.ok(assistant.knowledgeSources.length > 0, assistant.key);
    assert.ok(assistant.authorityBoundaries.length > 0, assistant.key);
  }
});

test("assistant lookup returns a defensive copy", () => {
  const assistant = getArborAssistant("assets");
  assert.equal(assistant.id, "ARBOR-AST-001");
  assistant.permittedTasks.push("unexpected");
  assert.equal(getArborAssistant("assets").permittedTasks.includes("unexpected"), false);
});

test("unknown assistant keys return null", () => {
  assert.equal(getArborAssistant("not-a-district"), null);
});
