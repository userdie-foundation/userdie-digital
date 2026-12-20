-- ARBOR Knowledge Core v2: metadata-only source registry and immutable review history.
-- Source documents and personal records are deliberately not stored by this migration.
BEGIN;

CREATE TABLE arbor_knowledge_sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  domain_key text NOT NULL
    CHECK (domain_key IN ('humanity', 'assets', 'research', 'partners', 'education', 'creative')),
  title text NOT NULL CHECK (length(trim(title)) BETWEEN 3 AND 240),
  publisher text NOT NULL CHECK (length(trim(publisher)) BETWEEN 2 AND 200),
  canonical_url text NOT NULL
    CHECK (length(trim(canonical_url)) BETWEEN 9 AND 2048)
    CHECK (canonical_url ~* '^https://'),
  source_type text NOT NULL
    CHECK (source_type IN ('official_publication', 'scientific_publication', 'public_registry', 'approved_internal_reference', 'licensed_resource', 'other_verified')),
  published_at date,
  checked_at timestamptz NOT NULL DEFAULT now(),
  license_or_basis text NOT NULL CHECK (length(trim(license_or_basis)) BETWEEN 3 AND 500),
  access_class text NOT NULL
    CHECK (access_class IN ('public', 'licensed', 'role_authorized', 'explicitly_authorized')),
  status text NOT NULL DEFAULT 'pending_review'
    CHECK (status IN ('pending_review', 'approved', 'rejected', 'stale', 'revoked')),
  submitted_by uuid NOT NULL REFERENCES app_users(id) ON DELETE RESTRICT,
  reviewed_by uuid REFERENCES app_users(id) ON DELETE RESTRICT,
  reviewed_at timestamptz,
  review_due_at timestamptz,
  content_sha256 char(64)
    CHECK (content_sha256 IS NULL OR content_sha256 ~ '^[0-9a-f]{64}$'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (reviewed_by IS NULL OR reviewed_by <> submitted_by),
  CHECK (
    (status = 'pending_review' AND reviewed_by IS NULL AND reviewed_at IS NULL)
    OR
    (status IN ('approved', 'rejected') AND reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL)
    OR
    status IN ('stale', 'revoked')
  ),
  CHECK (review_due_at IS NULL OR reviewed_at IS NOT NULL)
);

CREATE UNIQUE INDEX arbor_knowledge_sources_domain_url_idx
  ON arbor_knowledge_sources(domain_key, canonical_url);
CREATE INDEX arbor_knowledge_sources_review_queue_idx
  ON arbor_knowledge_sources(status, created_at ASC);
CREATE INDEX arbor_knowledge_sources_domain_status_idx
  ON arbor_knowledge_sources(domain_key, status, updated_at DESC);

CREATE TABLE arbor_knowledge_source_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  source_id uuid NOT NULL REFERENCES arbor_knowledge_sources(id) ON DELETE RESTRICT,
  actor_id uuid REFERENCES app_users(id) ON DELETE RESTRICT,
  event_type text NOT NULL
    CHECK (event_type IN ('registered', 'metadata_updated', 'submitted_for_review', 'approved', 'rejected', 'marked_stale', 'revoked')),
  previous_status text
    CHECK (previous_status IS NULL OR previous_status IN ('pending_review', 'approved', 'rejected', 'stale', 'revoked')),
  new_status text
    CHECK (new_status IS NULL OR new_status IN ('pending_review', 'approved', 'rejected', 'stale', 'revoked')),
  details jsonb NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(details) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX arbor_knowledge_source_events_timeline_idx
  ON arbor_knowledge_source_events(source_id, created_at ASC, id ASC);

CREATE FUNCTION prevent_arbor_knowledge_source_event_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'arbor_knowledge_source_events is append-only';
END;
$$;

CREATE TRIGGER arbor_knowledge_source_events_no_update_delete
BEFORE UPDATE OR DELETE ON arbor_knowledge_source_events
FOR EACH ROW EXECUTE FUNCTION prevent_arbor_knowledge_source_event_mutation();

CREATE TRIGGER arbor_knowledge_source_events_no_truncate
BEFORE TRUNCATE ON arbor_knowledge_source_events
FOR EACH STATEMENT EXECUTE FUNCTION prevent_arbor_knowledge_source_event_mutation();

COMMENT ON TABLE arbor_knowledge_sources IS
  'ARBOR metadata-only source registry. Source content and personal records are not stored here; approval requires a reviewer distinct from the submitter.';
COMMENT ON TABLE arbor_knowledge_source_events IS
  'Append-only ARBOR source review and lifecycle history. Restrict DDL and table ownership separately.';

COMMIT;
