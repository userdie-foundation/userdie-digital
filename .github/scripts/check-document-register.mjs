import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const html = fs.readFileSync("website/prototype/workspace.html", "utf8");

assert.match(html, /id="document-meta-fields"/, "document-specific metadata form must exist");
for (const id of [
  "document-type", "document-number", "document-date", "document-issuer",
  "document-signatory", "document-original-status", "document-signature-check",
  "document-version", "document-evidence-status", "document-access-level",
  "document-validity", "document-file-state", "document-public-use",
  "document-appendices", "document-register-search", "document-register-status",
  "document-register-contour", "document-register-summary"
]) {
  assert.ok(html.includes('id="' + id + '"'), "document register control must exist: " + id);
}
assert.match(html, /const documentMeta=type==="document"\?\{[\s\S]*?registrationNumber:[\s\S]*?evidenceStatus:/,
  "document metadata must be collected only for document objects");
assert.match(html, /hasDuplicateDocumentRegistrationNumber\(documentMeta\.registrationNumber,uniqueEntries\)/,
  "document creation must call the registration-number uniqueness guard");
const helperMatch = html.match(/function hasDuplicateDocumentRegistrationNumber\(registrationNumber,entries\)\{[\s\S]*?\}/);
assert.ok(helperMatch, "registration-number uniqueness helper must exist");
const hasDuplicateDocumentRegistrationNumber = vm.runInNewContext("(" + helperMatch[0] + ")");
const existingDocument = [{ id: "DEMO-001", type: "document", documentMeta: { registrationNumber: "REG-2026-01" } }];
assert.equal(hasDuplicateDocumentRegistrationNumber(" reg-2026-01 ", existingDocument), true,
  "registration-number comparison must trim whitespace and ignore case");
assert.equal(hasDuplicateDocumentRegistrationNumber("REG-2026-02", existingDocument), false,
  "a different registration number must be accepted");
assert.equal(hasDuplicateDocumentRegistrationNumber("   ", existingDocument), false,
  "an empty optional registration number must not be treated as a duplicate");
assert.equal(hasDuplicateDocumentRegistrationNumber("REG-2026-01", existingDocument.filter(item => item.id !== "DEMO-001")), false,
  "an edited document must be excluded from its own duplicate-number check");
assert.match(html, /function renderDocumentRegister\(\)[\s\S]*?document-register-search[\s\S]*?document-register-status[\s\S]*?document-register-contour/,
  "document register must filter by search, evidence status and organizational contour");
assert.match(html, /function syncDocumentFields\(\)[\s\S]*?field\.disabled=!active/,
  "document metadata fields must be disabled when the selected object is not a document");
assert.match(html, /function saveObjects\(\)\{[^}]*localStorage\.setItem\("userdie-demo-objects-v1"/,
  "document metadata must use the existing browser-local demo storage");
assert.match(html, /Файлы не загружаются и не хранятся/,
  "document register must disclose that file upload and storage are not implemented");
assert.match(html, /не подтверждает подлинность документа, подпись или юридическую силу/,
  "document register must not imply legal verification or authenticity");
assert.match(html, /Публичное использование допускается только после документальной проверки и отдельного разрешения/,
  "public use must remain gated by documentary review and separate approval");
assert.match(html, /\.document-register-filters[\s\S]*?@media\(max-width:760px\)/,
  "document register filters must have a narrow-screen layout");
assert.ok(html.indexOf("@media(max-width:420px){.document-record-grid{grid-template-columns:1fr}}") < html.indexOf(".document-register-filters{"),
  "document register filter base styles must not be nested inside the 420px media query");

assert.ok(html.includes("function beginDocumentEdit(id)") && html.includes("setDocumentFormMode(true)"),
  "document cards must support editing existing metadata through the shared object form");
assert.ok(html.includes("revisionHistory.unshift({at:new Date().toISOString(),version:previous.documentMeta.version"),
  "editing must preserve the previous document revision");
assert.ok(html.includes("function cancelDocumentEdit()") && html.includes("editingDocumentId=null"),
  "document editing must be cancellable without saving");
assert.ok(html.includes("document-revision-history") && html.includes("автор, полномочия и серверная неизменяемость не подтверждаются"),
  "revision history must disclose local demo-only limitations");

assert.ok(html.includes("const mergedDocumentMeta={...(item.documentMeta||{}),...documentMeta}"),
  "editing must preserve legacy metadata fields not present in the current form");
assert.ok(html.includes("priorMeta.documentDate") && html.includes("const changed=commonChanged||metaChanged||relationChanged"),
  "editing must preserve legacy date placeholders and include relation changes in revision detection");
const relationHelperMatch = html.match(/function buildUpdatedObjectRelations[\s\S]*?(?=\nfunction hasDuplicateDocumentRegistrationNumber)/);
assert.ok(relationHelperMatch, "document edit relation helper must exist");
const buildUpdatedObjectRelations = vm.runInNewContext("(" + relationHelperMatch[0] + ")");
const existingRelations = [{ id: "DEMO-002", kind: "supports" }, { id: "DEMO-003", kind: "reviews" }];
const changedRelations = buildUpdatedObjectRelations(existingRelations, "DEMO-001", "DEMO-004", "depends_on", ["DEMO-001", "DEMO-002", "DEMO-003", "DEMO-004"]);
assert.deepEqual(JSON.parse(JSON.stringify(changedRelations)), [{ id: "DEMO-004", kind: "depends_on" }, { id: "DEMO-003", kind: "reviews" }],
  "editing the primary relation must preserve other relations");
assert.deepEqual(JSON.parse(JSON.stringify(buildUpdatedObjectRelations(existingRelations, "DEMO-001", "", "related_to", ["DEMO-001", "DEMO-002", "DEMO-003"]))), [{ id: "DEMO-003", kind: "reviews" }],
  "clearing the primary relation must preserve additional relations");
assert.equal(buildUpdatedObjectRelations(existingRelations, "DEMO-001", "DEMO-001", "related_to", ["DEMO-001"]), null,
  "an object cannot be related to itself");
assert.equal(buildUpdatedObjectRelations(existingRelations, "DEMO-001", "DEMO-999", "related_to", ["DEMO-001", "DEMO-002"]), null,
  "a missing target must be rejected");
assert.equal(buildUpdatedObjectRelations(existingRelations, "DEMO-001", "DEMO-004", "unknown", ["DEMO-004"]), null,
  "an unsupported relation kind must be rejected");
assert.ok(html.includes("relations:nextRelations,links:nextRelations.length"), "document edits must persist updated relations and the legacy relation field");
assert.ok(html.includes("Object.assign(item,next);item.revisedAt=new Date().toISOString()"),
  "document edits must update the record and preserve revision metadata");
assert.ok(html.includes("Object.assign(item,next);item.revisedAt=new Date().toISOString()"),
  "document edits must update the record and persist its revised relation collection");
assert.ok(html.includes("relations:previous.relations"), "revision history must retain the previous relation snapshot");

console.log("Document register checks passed: create/edit, duplicate guard, revision history, filters, local-only storage, legal disclaimers and responsive layout.");
