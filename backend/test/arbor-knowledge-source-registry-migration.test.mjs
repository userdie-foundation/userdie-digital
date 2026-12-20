import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const sql = await readFile(
  new URL("../migrations/022_arbor_knowledge_source_registry.sql", import.meta.url),
  "utf8",
);

test("ARBOR source registry stores metadata only and restricts source domains and access classes", () => {
  assert.match(sql, /CREATE TABLE arbor_knowledge_sources/);
  assert.match(sql, /'humanity', 'assets', 'research', 'partners', 'education', 'creative'/);
  assert.match(sql, /canonical_url[\s\S]*\^https:\/\//);
  assert.match(sql, /access_class IN \('public', 'licensed', 'role_authorized', 'explicitly_authorized'\)/);
  assert.doesNotMatch(sql, /document_content|source_bytes|raw_content|personal_data_payload/i);
});

test("source approval requires an independent human reviewer and recorded review time", () => {
  assert.match(sql, /reviewed_by uuid REFERENCES app_users\(id\)/);
  assert.match(sql, /CHECK \(reviewed_by IS NULL OR reviewed_by <> submitted_by\)/);
  assert.match(sql, /status IN \('approved', 'rejected'\) AND reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL/);
  assert.match(sql, /status IN \('stale', 'revoked'\)/);
});

test("ARBOR source lifecycle events are append-only, including truncate protection", () => {
  assert.match(sql, /CREATE TABLE arbor_knowledge_source_events/);
  assert.match(sql, /CREATE TRIGGER arbor_knowledge_source_events_no_update_delete\s+BEFORE UPDATE OR DELETE ON arbor_knowledge_source_events/);
  assert.match(sql, /CREATE TRIGGER arbor_knowledge_source_events_no_truncate\s+BEFORE TRUNCATE ON arbor_knowledge_source_events/);
  assert.match(sql, /RAISE EXCEPTION 'arbor_knowledge_source_events is append-only'/);
  assert.match(sql, /COMMIT;\s*$/);
});

test("ARBOR source registry migration uses a single balanced transaction wrapper", () => {
  assert.equal((sql.match(/\$\$/g) ?? []).length, 2);
  assert.equal((sql.match(/^BEGIN;$/gm) ?? []).length, 1);
  assert.equal((sql.match(/^COMMIT;$/gm) ?? []).length, 1);
});
