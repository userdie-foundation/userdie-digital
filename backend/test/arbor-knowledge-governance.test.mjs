import test from "node:test";
import assert from "node:assert/strict";
import { listArborKnowledgeDomains, getArborKnowledgeDomain } from "../src/arbor-knowledge-governance.mjs";

test("ARBOR knowledge governance defines six unique policy-only domains", () => {
  const domains = listArborKnowledgeDomains();
  assert.equal(domains.length, 6);
  assert.equal(new Set(domains.map((item) => item.id)).size, 6);
  assert.equal(new Set(domains.map((item) => item.key)).size, 6);
  assert.ok(domains.every((item) => item.status === "policy_blueprint"));
  assert.ok(domains.every((item) => item.connectedSourceCount === 0));
});

test("every domain requires provenance, access, licensing, and human review metadata", () => {
  for (const domain of listArborKnowledgeDomains()) {
    for (const field of ["title","publisher","canonicalUrl","sourceType","publishedAt","checkedAt","licenseOrBasis","accessClass","reviewedBy","reviewDueAt"]) assert.ok(domain.requiredMetadata.includes(field), domain.key + ":" + field);
    assert.equal(domain.controls.requireHumanApproval, true);
    assert.equal(domain.controls.excludeStaleSources, true);
    assert.equal(domain.controls.allowPersonalDataByDefault, false);
    assert.equal(domain.controls.allowAutomatedPublication, false);
  }
});

test("knowledge domain lookup returns a defensive copy", () => {
  const domain = getArborKnowledgeDomain("assets");
  assert.equal(domain.id, "ARBOR-KB-AST-001");
  domain.permittedSourceClasses.push("unapproved");
  assert.equal(getArborKnowledgeDomain("assets").permittedSourceClasses.includes("unapproved"), false);
});

test("unknown knowledge domains return null", () => {
  assert.equal(getArborKnowledgeDomain("unknown"), null);
});
