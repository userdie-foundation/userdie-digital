import { isAuthorized, isValidPrincipal } from "./security/authorization.mjs";
import {
  hashSessionToken,
  readSessionCookie,
  serializeClearedSessionCookie,
  serializeSessionCookie,
} from "./security/session.mjs";
import { rotateSession } from "./security/session-lifecycle.mjs";
import { validateValuationInput } from "./valuation/valuation-provider.mjs";
import { handleAnalyticalDocumentRequest, isAnalyticalDocumentMethodAllowed, isAnalyticalDocumentRoute } from "./analytical-documents.mjs";
import { handlePrivacyConsentRequest, isPrivacyConsentMethodAllowed, isPrivacyConsentRoute } from "./privacy-consents.mjs";

const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "no-referrer",
  "Cache-Control": "no-store",
  "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
};

function sendJson(res, status, body, method = "GET") {
  res.writeHead(status, {
    ...SECURITY_HEADERS,
    "Content-Type": "application/json; charset=utf-8",
  });
  res.end(method === "HEAD" ? undefined : JSON.stringify(body));
}

async function readJsonBody(req, maxBytes = 16384) {
  const contentType = req.headers?.["content-type"] ?? "";
  if (!/^application\/json(?:\s*;|$)/i.test(contentType)) {
    return { error: "unsupported_media_type" };
  }
  let body = "";
  let size = 0;
  try {
    for await (const chunk of req) {
      const part = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      size += part.length;
      if (size > maxBytes) return { error: "payload_too_large" };
      body += part.toString("utf8");
    }
  } catch {
    return { error: "invalid_request_body" };
  }
  try {
    const value = JSON.parse(body);
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      return { error: "invalid_request_body" };
    }
    return { value };
  } catch {
    return { error: "invalid_request_body" };
  }
}

function createProgramRepository(pool) {
  return {
    async listVisible(principal, limit) {
      const grants = principal.grants ?? [];
      const canReadAll = grants.some((grant) =>
        grant?.scopeType === "global" &&
        ["administrator", "auditor", "case_worker"].includes(grant.roleCode)
      );
      const canReadOpen = grants.some((grant) =>
        grant?.scopeType === "global" &&
        ["applicant", "partner"].includes(grant.roleCode)
      );
      const programIds = [...new Set(grants
        .filter((grant) => grant?.roleCode === "program_manager" &&
          grant.scopeType === "program" && typeof grant.scopeId === "string")
        .map((grant) => grant.scopeId))];
      const result = await pool.query(
        `SELECT id, code, name, description, status, organizational_contour,
                objective, target_groups, geography, starts_at, ends_at
         FROM programs
         WHERE ($1::boolean
           OR id::text = ANY($2::text[])
           OR ($3::boolean AND status = 'open'))
         ORDER BY CASE status WHEN 'open' THEN 0 WHEN 'paused' THEN 1
           WHEN 'draft' THEN 2 ELSE 3 END, name ASC
         LIMIT $4`,
        [canReadAll, programIds, canReadOpen, limit],
      );
      return (result.rows ?? []).map((row) => ({
        id: row.id,
        code: row.code,
        name: row.name,
        description: row.description,
        status: row.status,
        organizationalContour: row.organizational_contour,
        objective: row.objective,
        targetGroups: row.target_groups,
        geography: row.geography,
        startsAt: row.starts_at,
        endsAt: row.ends_at,
      }));
    },
    async getById(id) {
      const result = await pool.query(
        "SELECT id, code, name, description, status, organizational_contour, objective, target_groups, geography, starts_at, ends_at FROM programs WHERE id = $1 LIMIT 1",
        [id],
      );
      const row = result.rows?.[0];
      if (!row) return null;
      const milestonesResult = await pool.query(
        "SELECT id, code, title, description, status, due_at, completed_at FROM program_milestones WHERE program_id = $1 ORDER BY due_at NULLS LAST, created_at ASC",
        [id],
      );
      return {
        id: row.id,
        code: row.code,
        name: row.name,
        description: row.description,
        status: row.status,
        organizationalContour: row.organizational_contour,
        objective: row.objective,
        targetGroups: row.target_groups,
        geography: row.geography,
        startsAt: row.starts_at,
        endsAt: row.ends_at,
        milestones: (milestonesResult.rows ?? []).map((milestone) => ({
          id: milestone.id,
          code: milestone.code,
          title: milestone.title,
          description: milestone.description,
          status: milestone.status,
          dueAt: milestone.due_at,
          completedAt: milestone.completed_at,
        })),
      };
    },
  };
}

function createApplicationRepository(pool) {
  return {
    async getById(id) {
      const result = await pool.query(
        "SELECT id, applicant_id, assigned_to, program_id, status, subject FROM applications WHERE id = $1 LIMIT 1",
        [id],
      );
      const row = result.rows?.[0];
      if (!row) return null;
      return {
        id: row.id,
        applicantId: row.applicant_id,
        assignedTo: row.assigned_to,
        programId: row.program_id,
        status: row.status,
        subject: row.subject,
        // Partner sharing is intentionally unavailable until its persistence
        // model and governance rules are reviewed and migrated.
        sharedWithPrincipalIds: [],
      };
    },
  };
}

function createApplicationWorkflowRepository(pool) {
  return {
    async getByApplicationId(applicationId) {
      const tasksResult = await pool.query(
        "SELECT id, title, status, priority, assigned_to, due_at, escalation_level, escalated_at, completed_at FROM application_tasks WHERE application_id = $1 ORDER BY due_at NULLS LAST, created_at ASC",
        [applicationId],
      );
      const eventsResult = await pool.query(
        "SELECT id, task_id, event_type, actor_id, summary, metadata, created_at FROM application_workflow_events WHERE application_id = $1 ORDER BY created_at DESC LIMIT 100",
        [applicationId],
      );
      return {
        tasks: (tasksResult.rows ?? []).map((row) => ({
          id: row.id, title: row.title, status: row.status, priority: row.priority,
          assignedTo: row.assigned_to, dueAt: row.due_at,
          escalationLevel: row.escalation_level, escalatedAt: row.escalated_at,
          completedAt: row.completed_at,
        })),
        events: (eventsResult.rows ?? []).map((row) => ({
          id: row.id, taskId: row.task_id, type: row.event_type,
          actorId: row.actor_id, summary: row.summary,
          status: row.metadata?.status ?? null,
          priority: row.metadata?.priority ?? null,
          escalationLevel: row.metadata?.escalation_level ?? null,
          createdAt: row.created_at,
        })),
      };
    },
  };
}

/**
 * resolvePrincipal must verify a server-side session and load account status
 * and grants from trusted storage. Never trust role/user/scope claims supplied
 * by request headers, query parameters, or request bodies.
 *
 * The production entry point injects the database-backed session resolver.
 * Protected routes remain unavailable (401) until a valid session has been
 * issued through a separately reviewed authentication process.
 */

function createApprovalRepository(pool) {
  return {
    async getInbox(principal, limit) {
      const hasGlobalReviewerGrant = principal.grants.some((grant) =>
        grant?.roleCode === "independent_approver" && grant.scopeType === "global"
      );
      const programIds = [...new Set(principal.grants
        .filter((grant) => grant?.roleCode === "independent_approver" &&
          grant.scopeType === "program" && typeof grant.scopeId === "string")
        .map((grant) => grant.scopeId))];

      const result = await pool.query(
        `SELECT
           id, object_type, object_id, program_id, title, summary,
           submitted_by, reviewer_id, status, materials_version, submitted_at
         FROM approval_requests
         WHERE reviewer_id = $1::uuid
           AND submitted_by <> $1::uuid
           AND status IN ('pending', 'in_review')
           AND ($2::boolean OR program_id::text = ANY($3::text[]))
         ORDER BY submitted_at ASC, id ASC
         LIMIT $4`,
        [principal.id, hasGlobalReviewerGrant, programIds, limit],
      );
      return (result.rows ?? []).map((row) => ({
        id: row.id,
        objectType: row.object_type,
        objectId: row.object_id,
        programId: row.program_id,
        title: row.title,
        summary: row.summary,
        submittedBy: row.submitted_by,
        reviewerId: row.reviewer_id,
        status: row.status,
        materialsVersion: row.materials_version,
        submittedAt: row.submitted_at,
      }));
    },
    async getById(principal, approvalId) {
      const hasGlobalReviewerGrant = principal.grants.some((grant) =>
        grant?.roleCode === "independent_approver" && grant.scopeType === "global"
      );
      const programIds = [...new Set(principal.grants
        .filter((grant) => grant?.roleCode === "independent_approver" &&
          grant.scopeType === "program" && typeof grant.scopeId === "string")
        .map((grant) => grant.scopeId))];

      const result = await pool.query(
        `SELECT
           id, object_type, object_id, program_id, title, summary,
           submitted_by, reviewer_id, status, materials_version, submitted_at, decided_at
         FROM approval_requests
         WHERE id = $1::uuid
           AND reviewer_id = $2::uuid
           AND submitted_by <> $2::uuid
           AND ($3::boolean OR program_id::text = ANY($4::text[]))
         LIMIT 1`,
        [approvalId, principal.id, hasGlobalReviewerGrant, programIds],
      );
      const row = result.rows?.[0];
      if (!row) return null;

      const eventsResult = await pool.query(
        `SELECT id, actor_id, event_type, rationale, materials_version, created_at
         FROM approval_events
         WHERE approval_id = $1::uuid
         ORDER BY created_at ASC, id ASC`,
        [row.id],
      );
      return {
        id: row.id,
        objectType: row.object_type,
        objectId: row.object_id,
        programId: row.program_id,
        title: row.title,
        summary: row.summary,
        submittedBy: row.submitted_by,
        reviewerId: row.reviewer_id,
        status: row.status,
        materialsVersion: row.materials_version,
        submittedAt: row.submitted_at,
        decidedAt: row.decided_at,
        events: (eventsResult.rows ?? []).map((event) => ({
          id: event.id,
          actorId: event.actor_id,
          type: event.event_type,
          rationale: event.rationale,
          materialsVersion: event.materials_version,
          createdAt: event.created_at,
        })),
      };
    },
  };
}

export function createWorkspaceRepository(pool) {
  return {
    async getTasks(principal, filters) {
      const canReadAssignedTasks = principal.grants.some((grant) =>
        grant?.roleCode === "case_worker" && grant.scopeType === "global"
      );
      const programIds = [...new Set(principal.grants
        .filter((grant) => grant?.roleCode === "program_manager" &&
          grant.scopeType === "program" && typeof grant.scopeId === "string")
        .map((grant) => grant.scopeId))];

      const result = await pool.query(
        `SELECT
           t.id, t.application_id, t.program_id, t.title, t.status,
           t.priority, t.due_at, t.escalation_level, t.escalated_at,
           t.completed_at, t.created_at
         FROM application_tasks t
         JOIN applications a ON a.id = t.application_id
         WHERE (($2::boolean AND t.assigned_to = $1::uuid)
           OR a.program_id::text = ANY($3::text[]))
           AND ($4::text IS NULL OR t.status = $4)
           AND (
             $5::boolean IS NULL
             OR ($5::boolean = true
               AND t.due_at < now()
               AND t.status IN ('open', 'in_progress', 'blocked'))
             OR ($5::boolean = false
               AND (t.due_at IS NULL OR t.due_at >= now()
                 OR t.status NOT IN ('open', 'in_progress', 'blocked')))
           )
         ORDER BY
           CASE t.priority WHEN 'critical' THEN 0 WHEN 'high' THEN 1
             WHEN 'normal' THEN 2 ELSE 3 END,
           t.due_at ASC NULLS LAST,
           t.created_at ASC
         LIMIT $6`,
        [principal.id, canReadAssignedTasks, programIds,
          filters.status, filters.overdue, filters.limit],
      );
      const now = Date.now();
      return (result.rows ?? []).map((row) => ({
        id: row.id,
        applicationId: row.application_id,
        programId: row.program_id,
        title: row.title,
        status: row.status,
        priority: row.priority,
        dueAt: row.due_at,
        overdue: Boolean(row.due_at && new Date(row.due_at).getTime() < now &&
          ["open", "in_progress", "blocked"].includes(row.status)),
        escalationLevel: row.escalation_level,
        escalatedAt: row.escalated_at,
        completedAt: row.completed_at,
        createdAt: row.created_at,
      }));
    },
    async getTaskForUpdate(id) {
      const result = await pool.query(
        `SELECT t.id, t.application_id, t.program_id, t.assigned_to, t.status
         FROM application_tasks t
         WHERE t.id = $1::uuid
         LIMIT 1`,
        [id],
      );
      const row = result.rows?.[0];
      return row ? {
        id: row.id, applicationId: row.application_id,
        programId: row.program_id, assignedTo: row.assigned_to, status: row.status,
      } : null;
    },
    async updateTaskStatus({ id, status, expectedStatus, actorId, principal }) {
      if (typeof pool.connect !== "function") {
        throw new TypeError("A transactional database pool is required");
      }
      const grants = Array.isArray(principal?.grants) ? principal.grants : [];
      const canReadAssignedTask = grants.some((grant) =>
        grant?.roleCode === "case_worker" && grant.scopeType === "global"
      );
      const programIds = [...new Set(grants
        .filter((grant) => grant?.roleCode === "program_manager" &&
          grant.scopeType === "program" && typeof grant.scopeId === "string")
        .map((grant) => grant.scopeId))];
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        await client.query("SELECT set_config('app.actor_id', $1, true)", [actorId]);
        const result = await client.query(
          `UPDATE application_tasks AS t
           SET status = $2,
               completed_at = CASE WHEN $2 = 'completed' THEN now() ELSE NULL END
           WHERE t.id = $1::uuid
             AND t.status = $3
             AND (
               ($4::boolean AND t.assigned_to = $5::uuid)
               OR t.program_id::text = ANY($6::text[])
             )
           RETURNING t.id, t.application_id, t.program_id, t.title, t.status, t.priority,
                     t.assigned_to, t.due_at, t.escalation_level, t.escalated_at,
                     t.completed_at, t.created_at`,
          [id, status, expectedStatus, canReadAssignedTask, actorId, programIds],
        );
        const row = result.rows?.[0];
        if (!row) {
          await client.query("ROLLBACK");
          return null;
        }
        await client.query("COMMIT");
        return {
          id: row.id, applicationId: row.application_id, programId: row.program_id,
          title: row.title, status: row.status, priority: row.priority,
          assignedTo: row.assigned_to, dueAt: row.due_at,
          escalationLevel: row.escalation_level, escalatedAt: row.escalated_at,
          completedAt: row.completed_at, createdAt: row.created_at,
        };
      } catch (error) {
        try { await client.query("ROLLBACK"); } catch {}
        throw error;
      } finally {
        client.release();
      }
    },
    async getSummary(principal) {
      const canReadAssignedCases = principal.grants.some((grant) =>
        grant?.roleCode === "case_worker" && grant.scopeType === "global"
      );
      const programIds = [...new Set(principal.grants
        .filter((grant) => grant?.roleCode === "program_manager" &&
          grant.scopeType === "program" && typeof grant.scopeId === "string")
        .map((grant) => grant.scopeId))];

      const result = await pool.query(
        `WITH visible_applications AS (
           SELECT id, status, due_at, program_id
           FROM applications
           WHERE ($2::boolean AND assigned_to = $1::uuid)
              OR program_id::text = ANY($3::text[])
         ),
         visible_tasks AS (
           SELECT t.id, t.status, t.due_at
           FROM application_tasks t
           JOIN visible_applications a ON a.id = t.application_id
         )
         SELECT
           (SELECT count(*)::integer FROM visible_applications) AS cases_total,
           (SELECT count(*)::integer FROM visible_applications
             WHERE status NOT IN ('approved', 'rejected', 'withdrawn', 'completed')) AS cases_active,
           (SELECT count(*)::integer FROM visible_applications
             WHERE due_at < now()
               AND status NOT IN ('approved', 'rejected', 'withdrawn', 'completed')) AS cases_overdue,
           (SELECT count(*)::integer FROM visible_tasks
             WHERE status IN ('open', 'in_progress', 'blocked')) AS tasks_active,
           (SELECT count(*)::integer FROM visible_tasks
             WHERE due_at < now()
               AND status IN ('open', 'in_progress', 'blocked')) AS tasks_overdue`,
        [principal.id, canReadAssignedCases, programIds],
      );
      const row = result.rows?.[0] ?? {};
      const count = (value) => Number.isSafeInteger(Number(value)) && Number(value) >= 0
        ? Number(value) : 0;
      return {
        casesTotal: count(row.cases_total),
        casesActive: count(row.cases_active),
        casesOverdue: count(row.cases_overdue),
        tasksActive: count(row.tasks_active),
        tasksOverdue: count(row.tasks_overdue),
      };
    },
    async getAnalytics(principal) {
      const grants = Array.isArray(principal?.grants) ? principal.grants : [];
      const canReadAll = grants.some((grant) =>
        grant && grant.scopeType === "global" &&
        ["administrator", "auditor"].includes(grant.roleCode)
      );
      const programIds = [...new Set(grants
        .filter((grant) => grant?.roleCode === "program_manager" &&
          grant.scopeType === "program" && typeof grant.scopeId === "string")
        .map((grant) => grant.scopeId))];

      const result = await pool.query(
        `WITH visible_applications AS (
           SELECT a.id, a.status, a.created_at, a.due_at, a.program_id,
                  p.name AS program_name
           FROM applications a
           JOIN programs p ON p.id = a.program_id
           WHERE ($1::boolean OR a.program_id::text = ANY($2::text[]))
         ),
         visible_tasks AS (
           SELECT t.status, t.due_at
           FROM application_tasks t
           JOIN visible_applications a ON a.id = t.application_id
         ),
         summary AS (
           SELECT
             count(*)::integer AS cases_total,
             count(*) FILTER (
               WHERE status NOT IN ('approved', 'rejected', 'withdrawn', 'completed')
             )::integer AS cases_active,
             count(*) FILTER (
               WHERE due_at < now()
                 AND status NOT IN ('approved', 'rejected', 'withdrawn', 'completed')
             )::integer AS cases_overdue
           FROM visible_applications
         ),
         status_counts AS (
           SELECT COALESCE(
             jsonb_agg(jsonb_build_object('status', status, 'count', total) ORDER BY status),
             '[]'::jsonb
           ) AS items
           FROM (
             SELECT status, count(*)::integer AS total
             FROM visible_applications
             GROUP BY status
           ) grouped
         ),
         monthly_counts AS (
           SELECT COALESCE(
             jsonb_agg(jsonb_build_object('month', month, 'count', total) ORDER BY month),
             '[]'::jsonb
           ) AS items
           FROM (
             SELECT to_char(date_trunc('month', created_at), 'YYYY-MM') AS month,
                    count(*)::integer AS total
             FROM visible_applications
             WHERE created_at >= date_trunc('month', now()) - interval '5 months'
             GROUP BY date_trunc('month', created_at)
           ) grouped
         ),
         program_counts AS (
           SELECT COALESCE(
             jsonb_agg(jsonb_build_object(
               'programId', program_id, 'programName', program_name, 'count', total
             ) ORDER BY total DESC, program_name),
             '[]'::jsonb
           ) AS items
           FROM (
             SELECT program_id, program_name, count(*)::integer AS total
             FROM visible_applications
             GROUP BY program_id, program_name
             ORDER BY total DESC, program_name
             LIMIT 10
           ) grouped
         ),
         task_summary AS (
           SELECT
             count(*) FILTER (
               WHERE status IN ('open', 'in_progress', 'blocked')
             )::integer AS tasks_active,
             count(*) FILTER (
               WHERE due_at < now()
                 AND status IN ('open', 'in_progress', 'blocked')
             )::integer AS tasks_overdue
           FROM visible_tasks
         )
         SELECT summary.*, task_summary.*,
                status_counts.items AS statuses,
                monthly_counts.items AS monthly_intake,
                program_counts.items AS programs,
                now() AS generated_at
         FROM summary
         CROSS JOIN task_summary
         CROSS JOIN status_counts
         CROSS JOIN monthly_counts
         CROSS JOIN program_counts`,
        [canReadAll, programIds],
      );
      const row = result.rows?.[0] ?? {};
      const count = (value) => Number.isSafeInteger(Number(value)) && Number(value) >= 0
        ? Number(value) : 0;
      const safeRows = (value, fields) => Array.isArray(value)
        ? value.filter((item) => item && typeof item === "object").map((item) => {
          const output = {};
          for (const field of fields) {
            if (field === "count") output.count = count(item.count);
            else if (typeof item[field] === "string") output[field] = item[field];
          }
          return output;
        })
        : [];
      return {
        casesTotal: count(row.cases_total),
        casesActive: count(row.cases_active),
        casesOverdue: count(row.cases_overdue),
        tasksActive: count(row.tasks_active),
        tasksOverdue: count(row.tasks_overdue),
        statuses: safeRows(row.statuses, ["status", "count"]),
        monthlyIntake: safeRows(row.monthly_intake, ["month", "count"]),
        programs: safeRows(row.programs, ["programId", "programName", "count"]),
        generatedAt: row.generated_at ?? null,
      };
    },
  };
}


export function createPartnershipRepository(pool) {
  const mapPartnership = (row) => ({
    id: row.id,
    organizationId: row.organization_id,
    organizationName: row.organization_name,
    relationshipType: row.relationship_type,
    status: row.status,
    summary: row.summary,
    startedOn: row.started_on,
    endedOn: row.ended_on,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    assignedTo: row.assigned_to,
  });
  const selectPartnerships = `
    SELECT partnerships.id, partnerships.organization_id, organizations.name AS organization_name,
           partnerships.relationship_type, partnerships.status, partnerships.summary,
           partnerships.started_on, partnerships.ended_on, partnerships.created_at,
           partnerships.updated_at, partner_profiles.assigned_to
    FROM partnerships
    JOIN organizations ON organizations.id = partnerships.organization_id
    LEFT JOIN partner_profiles ON partner_profiles.organization_id = organizations.id
  `;
  return {
    async listVisible(principal, limit) {
      const grants = principal.grants ?? [];
      const privileged = grants.some((grant) =>
        grant?.scopeType === "global" &&
        ["administrator", "auditor"].includes(grant.roleCode)
      );
      const assignedReviewer = grants.some((grant) =>
        grant?.scopeType === "global" && grant.roleCode === "case_worker"
      );
      const organizationIds = [...new Set(grants
        .filter((grant) => grant?.roleCode === "partner" &&
          grant.scopeType === "organization" && typeof grant.scopeId === "string")
        .map((grant) => grant.scopeId))];
      const result = await pool.query(
        `${selectPartnerships}
         WHERE ($1::boolean
           OR ($2::boolean AND partner_profiles.assigned_to = $3)
           OR partnerships.organization_id::text = ANY($4::text[]))
         ORDER BY partnerships.updated_at DESC, partnerships.id
         LIMIT $5`,
        [privileged, assignedReviewer, principal.id, organizationIds, limit],
      );
      return (result.rows ?? []).map(mapPartnership);
    },
    async getById(id) {
      const result = await pool.query(
        `${selectPartnerships}
         WHERE partnerships.id = $1
         LIMIT 1`,
        [id],
      );
      return result.rows?.[0] ? mapPartnership(result.rows[0]) : null;
    },
    async listEvidenceByPartnership(partnershipId) {
      const result = await pool.query(
        `SELECT id, partnership_id, evidence_type, title, document_date,
                issuer, verification_status, verified_at, access_level,
                publication_status, created_at, updated_at
         FROM partnership_evidence
         WHERE partnership_id = $1
         ORDER BY created_at DESC, id`,
        [partnershipId],
      );
      return (result.rows ?? []).map((row) => ({
        id: row.id,
        partnershipId: row.partnership_id,
        evidenceType: row.evidence_type,
        title: row.title,
        documentDate: row.document_date,
        issuer: row.issuer,
        verificationStatus: row.verification_status,
        verifiedAt: row.verified_at,
        accessLevel: row.access_level,
        publicationStatus: row.publication_status,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      }));
    },
  };
}

export function createServer({ pool, allowedOrigin, resolvePrincipal, authenticationService, recoveryService, recoveryRateLimiter, valuationProvider, pdfStorageDirectory, pdfFontRegularPath, pdfFontBoldPath, applicationRepository, programRepository, applicationWorkflowRepository, workspaceRepository, approvalRepository, partnershipRepository, analyticsDisclosurePolicy, privacyConsentLedgerEnabled = false } = {}) {
  if (!pool || typeof pool.query !== "function") {
    throw new TypeError("A database pool with query() is required");
  }
  const applications = applicationRepository ?? createApplicationRepository(pool);
  const applicationWorkflows = applicationWorkflowRepository ?? createApplicationWorkflowRepository(pool);
  const programs = programRepository ?? createProgramRepository(pool);
  const workspace = workspaceRepository ?? createWorkspaceRepository(pool);
  const approvals = approvalRepository ?? createApprovalRepository(pool);
  const partnerships = partnershipRepository ?? createPartnershipRepository(pool);

  return async function handleRequest(req, res) {
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
      res.setHeader(name, value);
    }

    if (allowedOrigin && req.headers.origin === allowedOrigin) {
      res.setHeader("Access-Control-Allow-Origin", allowedOrigin);
      res.setHeader("Access-Control-Allow-Credentials", "true");
      res.setHeader("Vary", "Origin");
    }

    const url = new URL(req.url ?? "/", "http://localhost");

    // Enforce same-origin CSRF protection centrally for every state-changing
    // method, including routes added in the future. Safe reads and CORS
    // preflight are handled separately; missing, null, or foreign Origin fails closed.
    if (!["GET", "HEAD", "OPTIONS"].includes(req.method) &&
        (!allowedOrigin || req.headers.origin !== allowedOrigin)) {
      return sendJson(res, 403, { error: "origin_not_allowed" }, req.method);
    }

    // Cross-origin recovery pages (for example, GitHub Pages + a separately
    // hosted API) need a narrowly scoped preflight for JSON POST requests.
    if (req.method === "OPTIONS") {
      if (!allowedOrigin || req.headers.origin !== allowedOrigin) {
        return sendJson(res, 403, { error: "origin_not_allowed" }, req.method);
      }
      const isRecoveryPreflight = ["/api/v1/auth/recovery/request", "/api/v1/auth/recovery/complete"].includes(url.pathname);
      const isLoginPreflight = ["/api/v1/auth/login", "/api/v1/auth/logout"].includes(url.pathname);
      const isAnalyticalDocumentPreflight = isAnalyticalDocumentRoute(url.pathname) &&
        isAnalyticalDocumentMethodAllowed("POST", url.pathname);
      const isPrivacyConsentPreflight = isPrivacyConsentRoute(url.pathname) &&
        isPrivacyConsentMethodAllowed("POST", url.pathname);
      if (!isRecoveryPreflight && !isLoginPreflight && !isAnalyticalDocumentPreflight && !isPrivacyConsentPreflight) {
        return sendJson(res, 403, { error: "preflight_not_allowed" }, req.method);
      }
      const requestedMethod = req.headers["access-control-request-method"];
      const requestedHeaders = String(req.headers["access-control-request-headers"] ?? "")
        .split(",").map((header) => header.trim().toLowerCase()).filter(Boolean);
      if (requestedMethod !== "POST" || requestedHeaders.some((header) => header !== "content-type")) {
        return sendJson(res, 403, { error: "preflight_not_allowed" }, req.method);
      }
      res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type");
      res.setHeader("Access-Control-Max-Age", "600");
      res.setHeader("Vary", "Origin, Access-Control-Request-Method, Access-Control-Request-Headers");
      res.writeHead(204);
      return res.end();
    }

    if (url.pathname === "/api/v1/auth/recovery/request") {
      if (req.method !== "POST") {
        res.setHeader("Allow", "POST");
        return sendJson(res, 405, { error: "method_not_allowed" }, req.method);
      }
      if (!allowedOrigin || req.headers.origin !== allowedOrigin) {
        return sendJson(res, 403, { error: "origin_not_allowed" }, req.method);
      }
      if (!recoveryService || typeof recoveryService.request !== "function" ||
          !recoveryRateLimiter || typeof recoveryRateLimiter.isBlocked !== "function" ||
          typeof recoveryRateLimiter.recordAttempt !== "function") {
        return sendJson(res, 503, { error: "recovery_unavailable" }, req.method);
      }

      const parsed = await readJsonBody(req);
      if (parsed.error) {
        const status = parsed.error === "payload_too_large" ? 413
          : parsed.error === "unsupported_media_type" ? 415 : 400;
        return sendJson(res, status, { error: parsed.error }, req.method);
      }
      const { email } = parsed.value;
      if (Object.keys(parsed.value).some((key) => key !== "email") || typeof email !== "string") {
        return sendJson(res, 400, { error: "invalid_request_body" }, req.method);
      }

      // Use the socket peer address only. Forwarded headers are untrusted unless
      // a separately configured trusted-proxy boundary is implemented.
      const clientAddress = req.socket?.remoteAddress;
      try {
        const blocked = await recoveryRateLimiter.isBlocked({ email, clientAddress });
        if (!blocked) {
          const attempt = await recoveryRateLimiter.recordAttempt({ email, clientAddress });
          if (!attempt?.blocked) {
            try {
              await recoveryService.request({ email });
            } catch {
              // Never expose whether an account exists through mail-provider or
              // account-specific persistence failures. Emit only a fixed message.
              process.stderr.write("Account recovery request could not be completed.\n");
            }
          }
        }
      } catch {
        return sendJson(res, 503, { error: "recovery_unavailable" }, req.method);
      }
      // Identical status and body for existing, unknown, malformed, and throttled
      // account identifiers prevent account enumeration.
      return sendJson(res, 202, { accepted: true }, req.method);
    }

    if (url.pathname === "/api/v1/auth/recovery/complete") {
      if (req.method !== "POST") {
        res.setHeader("Allow", "POST");
        return sendJson(res, 405, { error: "method_not_allowed" }, req.method);
      }
      if (!allowedOrigin || req.headers.origin !== allowedOrigin) {
        return sendJson(res, 403, { error: "origin_not_allowed" }, req.method);
      }
      if (!recoveryService || typeof recoveryService.consume !== "function") {
        return sendJson(res, 503, { error: "recovery_unavailable" }, req.method);
      }

      const parsed = await readJsonBody(req);
      if (parsed.error) {
        const status = parsed.error === "payload_too_large" ? 413
          : parsed.error === "unsupported_media_type" ? 415 : 400;
        return sendJson(res, status, { error: parsed.error }, req.method);
      }
      const { token, newPassword } = parsed.value;
      if (Object.keys(parsed.value).some((key) => !["token", "newPassword"].includes(key)) ||
          typeof token !== "string" || typeof newPassword !== "string") {
        return sendJson(res, 400, { error: "invalid_request_body" }, req.method);
      }

      try {
        const result = await recoveryService.consume({ token, newPassword });
        return result?.reset
          ? sendJson(res, 200, { reset: true }, req.method)
          : sendJson(res, 400, { error: "invalid_or_expired_token" }, req.method);
      } catch {
        return sendJson(res, 503, { error: "recovery_unavailable" }, req.method);
      }
    }

    if (url.pathname === "/api/v1/auth/login") {
      if (req.method !== "POST") {
        res.setHeader("Allow", "POST");
        return sendJson(res, 405, { error: "method_not_allowed" }, req.method);
      }
      if (!allowedOrigin || req.headers.origin !== allowedOrigin) {
        return sendJson(res, 403, { error: "origin_not_allowed" }, req.method);
      }
      if (!authenticationService || typeof authenticationService.authenticate !== "function") {
        return sendJson(res, 503, { error: "authentication_unavailable" }, req.method);
      }

      const parsed = await readJsonBody(req);
      if (parsed.error) {
        const status = parsed.error === "payload_too_large" ? 413
          : parsed.error === "unsupported_media_type" ? 415 : 400;
        return sendJson(res, status, { error: parsed.error }, req.method);
      }
      const { email, password } = parsed.value;
      if (Object.keys(parsed.value).some((key) => !["email", "password"].includes(key)) ||
          typeof email !== "string" || typeof password !== "string") {
        return sendJson(res, 400, { error: "invalid_request_body" }, req.method);
      }

      let result;
      try {
        result = await authenticationService.authenticate({
          email,
          password,
          clientAddress: req.socket?.remoteAddress,
        });
      } catch {
        return sendJson(res, 503, { error: "authentication_unavailable" }, req.method);
      }
      if (!result?.ok) {
        if (result?.reason === "temporarily_blocked") {
          return sendJson(res, 429, { error: "temporarily_blocked" }, req.method);
        }
        return sendJson(res, 401, { error: "invalid_credentials" }, req.method);
      }

      res.writeHead(200, {
        ...SECURITY_HEADERS,
        "Content-Type": "application/json; charset=utf-8",
        "Set-Cookie": serializeSessionCookie(result.token, { maxAgeSeconds: 28800 }),
      });
      return res.end(JSON.stringify({ authenticated: true, expiresAt: result.expiresAt }));
    }

    if (url.pathname === "/api/v1/auth/rotate") {
      if (req.method !== "POST") {
        res.setHeader("Allow", "POST");
        return sendJson(res, 405, { error: "method_not_allowed" }, req.method);
      }
      if (!allowedOrigin || req.headers.origin !== allowedOrigin) {
        return sendJson(res, 403, { error: "origin_not_allowed" }, req.method);
      }
      const token = readSessionCookie(req.headers.cookie);
      if (!token) {
        return sendJson(res, 401, { error: "authentication_required" }, req.method);
      }

      let rotated;
      try {
        rotated = await rotateSession({ pool, token, maxAgeSeconds: 28800 });
      } catch {
        return sendJson(res, 503, { error: "session_service_unavailable" }, req.method);
      }
      if (!rotated) {
        res.writeHead(401, {
          ...SECURITY_HEADERS,
          "Set-Cookie": serializeClearedSessionCookie(),
          "Content-Type": "application/json; charset=utf-8",
        });
        return res.end(JSON.stringify({ error: "authentication_required" }));
      }
      res.writeHead(200, {
        ...SECURITY_HEADERS,
        "Content-Type": "application/json; charset=utf-8",
        "Set-Cookie": serializeSessionCookie(rotated.token, { maxAgeSeconds: 28800 }),
      });
      return res.end(JSON.stringify({ authenticated: true, expiresAt: rotated.expiresAt }));
    }

    // Logout requires an exact same-origin POST and revokes the server-side session
    // before clearing the browser cookie. No request body is accepted.
    if (url.pathname === "/api/v1/auth/logout") {
      if (req.method !== "POST") {
        res.setHeader("Allow", "POST");
        return sendJson(res, 405, { error: "method_not_allowed" }, req.method);
      }
      if (!allowedOrigin || req.headers.origin !== allowedOrigin) {
        return sendJson(res, 403, { error: "origin_not_allowed" }, req.method);
      }

      const token = readSessionCookie(req.headers.cookie);
      if (token) {
        let client;
        let transactionOpen = false;
        try {
          if (typeof pool.connect !== "function") {
            throw new TypeError("A database pool with connect() is required for audited logout");
          }
          client = await pool.connect();
          await client.query("BEGIN");
          transactionOpen = true;
          const revoked = await client.query(
            `UPDATE auth_sessions
             SET revoked_at = now(), revoke_reason = 'user_logout'
             WHERE token_hash = $1 AND revoked_at IS NULL AND expires_at > now()
             RETURNING id, user_id`,
            [hashSessionToken(token)],
          );
          const session = revoked.rows?.[0];
          if (session) {
            await client.query(
              `INSERT INTO audit_events (actor_id, action, entity_type, entity_id, metadata)
               VALUES ($1, 'auth.session_revoked', 'auth_session', $2, $3::jsonb)`,
              [session.user_id, String(session.id), JSON.stringify({ reason: "user_logout" })],
            );
          }
          await client.query("COMMIT");
          transactionOpen = false;
        } catch {
          if (transactionOpen && client) {
            try {
              await client.query("ROLLBACK");
            } catch {
              // Preserve the generic service error; release the connection below.
            }
          }
          return sendJson(res, 503, { error: "session_service_unavailable" }, req.method);
        } finally {
          client?.release();
        }
      }

      res.writeHead(204, {
        ...SECURITY_HEADERS,
        "Set-Cookie": serializeClearedSessionCookie(),
      });
      return res.end();
    }

    // PATCH is enabled only for the explicitly implemented task-status route.
    // All other non-read methods remain blocked by this central allowlist.
    const isWorkspaceTaskStatusPatch = req.method === "PATCH" &&
      /^\/api\/v1\/workspace\/tasks\/[^/]+\/status$/.test(url.pathname);
    const isValuationAnalyzePost = req.method === "POST" && url.pathname === "/api/v1/valuation/analyze";
    const isAnalyticalDocumentOperation = isAnalyticalDocumentRoute(url.pathname) &&
      isAnalyticalDocumentMethodAllowed(req.method, url.pathname);
    const isPrivacyConsentOperation = isPrivacyConsentRoute(url.pathname) &&
      isPrivacyConsentMethodAllowed(req.method, url.pathname);
    if (req.method !== "GET" && req.method !== "HEAD" && !isWorkspaceTaskStatusPatch &&
        !isValuationAnalyzePost && !isAnalyticalDocumentOperation && !isPrivacyConsentOperation) {
      return sendJson(res, 405, { error: "method_not_allowed" }, req.method);
    }

    if (isAnalyticalDocumentRoute(url.pathname)) {
      const handled = await handleAnalyticalDocumentRequest({
        req, res, url, pool, principalResolver: resolvePrincipal,
        pdfStorageDirectory, pdfFontRegularPath, pdfFontBoldPath,
      });
      if (handled) return;
    }

    if (isPrivacyConsentRoute(url.pathname)) {
      return handlePrivacyConsentRequest({
        req, res, url, pool, principalResolver: resolvePrincipal,
        enabled: privacyConsentLedgerEnabled,
      });
    }

    if (url.pathname === "/api/v1/health/live") {
      return sendJson(res, 200, { status: "ok" }, req.method);
    }

    if (url.pathname === "/api/v1/health/ready") {
      try {
        await pool.query("SELECT 1");
        return sendJson(res, 200, { status: "ready" }, req.method);
      } catch {
        return sendJson(res, 503, { status: "unavailable" }, req.method);
      }
    }

    if (url.pathname === "/api/v1/programs") {
      if (typeof resolvePrincipal !== "function") {
        return sendJson(res, 401, { error: "authentication_required" }, req.method);
      }
      let principal;
      try { principal = await resolvePrincipal(req); } catch {
        return sendJson(res, 401, { error: "authentication_required" }, req.method);
      }
      if (!isValidPrincipal(principal)) {
        return sendJson(res, 401, { error: "authentication_required" }, req.method);
      }
      const limitValue = url.searchParams.get("limit");
      const limit = limitValue === null ? 25 : Number(limitValue);
      if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
        return sendJson(res, 400, { error: "invalid_limit" }, req.method);
      }
      try {
        const visiblePrograms = await programs.listVisible(principal, limit);
        const allowedPrograms = visiblePrograms.filter((program) =>
          isAuthorized({
            principal,
            permission: "programs:read",
            resource: { programId: program.id, status: program.status },
          })
        );
        return sendJson(res, 200, {
          programs: allowedPrograms,
          count: allowedPrograms.length,
        }, req.method);
      } catch {
        return sendJson(res, 503, { error: "programs_unavailable" }, req.method);
      }
    }

    const programMatch = url.pathname.match(/^\/api\/v1\/programs\/([^/]+)$/);
    if (programMatch) {
      if (typeof resolvePrincipal !== "function") {
        return sendJson(res, 401, { error: "authentication_required" }, req.method);
      }

      let principal;
      try {
        principal = await resolvePrincipal(req);
      } catch {
        return sendJson(res, 401, { error: "authentication_required" }, req.method);
      }
      if (!isValidPrincipal(principal)) {
        return sendJson(res, 401, { error: "authentication_required" }, req.method);
      }

      let programId;
      try {
        programId = decodeURIComponent(programMatch[1]);
      } catch {
        return sendJson(res, 400, { error: "invalid_program_id" }, req.method);
      }

      let program;
      try {
        program = await programs.getById(programId);
      } catch {
        return sendJson(res, 503, { error: "programs_unavailable" }, req.method);
      }

      if (!program || !isAuthorized({
        principal,
        permission: "programs:read",
        resource: { programId: program.id, status: program.status },
      })) {
        return sendJson(res, 404, { error: "not_found" }, req.method);
      }

      return sendJson(res, 200, {
        program: {
          id: program.id,
          code: program.code,
          name: program.name,
          description: program.description,
          status: program.status,
          organizationalContour: program.organizationalContour,
          objective: program.objective,
          targetGroups: program.targetGroups,
          geography: program.geography,
          startsAt: program.startsAt,
          endsAt: program.endsAt,
          milestones: program.milestones,
        },
      }, req.method);
    }

    const workflowMatch = url.pathname.match(/^\/api\/v1\/applications\/([^/]+)\/workflow$/);
    if (workflowMatch) {
      if (typeof resolvePrincipal !== "function") {
        return sendJson(res, 401, { error: "authentication_required" }, req.method);
      }
      let principal;
      try { principal = await resolvePrincipal(req); } catch {
        return sendJson(res, 401, { error: "authentication_required" }, req.method);
      }
      if (!isValidPrincipal(principal)) {
        return sendJson(res, 401, { error: "authentication_required" }, req.method);
      }
      let applicationId;
      try { applicationId = decodeURIComponent(workflowMatch[1]); } catch {
        return sendJson(res, 400, { error: "invalid_application_id" }, req.method);
      }
      let application;
      try { application = await applications.getById(applicationId); } catch {
        return sendJson(res, 503, { error: "applications_unavailable" }, req.method);
      }
      if (!application || !isAuthorized({
        principal, permission: "applications:workflow:read", resource: application,
      })) {
        return sendJson(res, 404, { error: "not_found" }, req.method);
      }
      let workflow;
      try { workflow = await applicationWorkflows.getByApplicationId(application.id); } catch {
        return sendJson(res, 503, { error: "application_workflow_unavailable" }, req.method);
      }
      const now = Date.now();
      return sendJson(res, 200, {
        applicationId: application.id,
        tasks: workflow.tasks.map((task) => ({
          id: task.id, title: task.title, status: task.status, priority: task.priority,
          assignedTo: task.assignedTo, dueAt: task.dueAt,
          overdue: Boolean(task.dueAt && new Date(task.dueAt).getTime() < now &&
            !["completed", "cancelled"].includes(task.status)),
          escalationLevel: task.escalationLevel, escalatedAt: task.escalatedAt,
          completedAt: task.completedAt,
        })),
        events: workflow.events.map((event) => ({
          id: event.id, taskId: event.taskId, type: event.type,
          actorId: event.actorId, summary: event.summary, status: event.status,
          priority: event.priority, escalationLevel: event.escalationLevel,
          createdAt: event.createdAt,
        })),
      }, req.method);
    }


    if (url.pathname === "/api/v1/partnerships") {
      if (typeof resolvePrincipal !== "function") {
        return sendJson(res, 401, { error: "authentication_required" }, req.method);
      }
      let principal;
      try { principal = await resolvePrincipal(req); } catch {
        return sendJson(res, 401, { error: "authentication_required" }, req.method);
      }
      if (!isValidPrincipal(principal)) {
        return sendJson(res, 401, { error: "authentication_required" }, req.method);
      }
      const limitValue = url.searchParams.get("limit");
      const limit = limitValue === null ? 25 : Number(limitValue);
      if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
        return sendJson(res, 400, { error: "invalid_limit" }, req.method);
      }
      try {
        const visible = await partnerships.listVisible(principal, limit);
        const allowed = visible.filter((partnership) => isAuthorized({
          principal,
          permission: "partnerships:read",
          resource: partnership,
        }));
        const safePartnerships = allowed.map(({ assignedTo, ...partnership }) => partnership);
        return sendJson(res, 200, {
          partnerships: safePartnerships,
          count: safePartnerships.length,
        }, req.method);
      } catch {
        return sendJson(res, 503, { error: "partnerships_unavailable" }, req.method);
      }
    }

    const partnershipEvidenceMatch = url.pathname.match(/^\/api\/v1\/partnerships\/([^/]+)\/evidence$/);
    if (partnershipEvidenceMatch) {
      if (typeof resolvePrincipal !== "function") {
        return sendJson(res, 401, { error: "authentication_required" }, req.method);
      }
      let principal;
      try { principal = await resolvePrincipal(req); } catch {
        return sendJson(res, 401, { error: "authentication_required" }, req.method);
      }
      if (!isValidPrincipal(principal)) {
        return sendJson(res, 401, { error: "authentication_required" }, req.method);
      }
      let partnershipId;
      try { partnershipId = decodeURIComponent(partnershipEvidenceMatch[1]); } catch {
        return sendJson(res, 400, { error: "invalid_partnership_id" }, req.method);
      }
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(partnershipId)) {
        return sendJson(res, 400, { error: "invalid_partnership_id" }, req.method);
      }
      try {
        const partnership = await partnerships.getById(partnershipId);
        if (!partnership || !isAuthorized({
          principal,
          permission: "partnerships:evidence:read",
          resource: partnership,
        })) {
          return sendJson(res, 404, { error: "not_found" }, req.method);
        }
        const evidence = await partnerships.listEvidenceByPartnership(partnershipId);
        return sendJson(res, 200, { evidence, count: evidence.length }, req.method);
      } catch {
        return sendJson(res, 503, { error: "partnership_evidence_unavailable" }, req.method);
      }
    }

    const partnershipMatch = url.pathname.match(/^\/api\/v1\/partnerships\/([^/]+)$/);
    if (partnershipMatch) {
      if (typeof resolvePrincipal !== "function") {
        return sendJson(res, 401, { error: "authentication_required" }, req.method);
      }
      let principal;
      try { principal = await resolvePrincipal(req); } catch {
        return sendJson(res, 401, { error: "authentication_required" }, req.method);
      }
      if (!isValidPrincipal(principal)) {
        return sendJson(res, 401, { error: "authentication_required" }, req.method);
      }
      let partnershipId;
      try { partnershipId = decodeURIComponent(partnershipMatch[1]); } catch {
        return sendJson(res, 400, { error: "invalid_partnership_id" }, req.method);
      }
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(partnershipId)) {
        return sendJson(res, 400, { error: "invalid_partnership_id" }, req.method);
      }
      let partnership;
      try { partnership = await partnerships.getById(partnershipId); } catch {
        return sendJson(res, 503, { error: "partnerships_unavailable" }, req.method);
      }
      if (!partnership || !isAuthorized({
        principal,
        permission: "partnerships:read",
        resource: partnership,
      })) {
        return sendJson(res, 404, { error: "not_found" }, req.method);
      }
      const { assignedTo, ...publicFields } = partnership;
      return sendJson(res, 200, { partnership: publicFields }, req.method);
    }

    if (url.pathname === "/api/v1/approvals/inbox") {
      if (typeof resolvePrincipal !== "function") {
        return sendJson(res, 401, { error: "authentication_required" }, req.method);
      }
      let principal;
      try { principal = await resolvePrincipal(req); } catch {
        return sendJson(res, 401, { error: "authentication_required" }, req.method);
      }
      if (!isValidPrincipal(principal)) {
        return sendJson(res, 401, { error: "authentication_required" }, req.method);
      }
      if (!isAuthorized({ principal, permission: "approvals:inbox:read" })) {
        return sendJson(res, 403, { error: "approval_inbox_access_denied" }, req.method);
      }
      const limitValue = url.searchParams.get("limit");
      const limit = limitValue === null ? 25 : Number(limitValue);
      if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
        return sendJson(res, 400, { error: "invalid_limit" }, req.method);
      }
      try {
        const approvalsInbox = await approvals.getInbox(principal, limit);
        return sendJson(res, 200, { approvals: approvalsInbox, count: approvalsInbox.length }, req.method);
      } catch {
        return sendJson(res, 503, { error: "approvals_unavailable" }, req.method);
      }
    }

    const approvalMatch = url.pathname.match(/^\/api\/v1\/approvals\/([^/]+)$/);
    if (approvalMatch) {
      if (typeof resolvePrincipal !== "function") {
        return sendJson(res, 401, { error: "authentication_required" }, req.method);
      }
      let principal;
      try { principal = await resolvePrincipal(req); } catch {
        return sendJson(res, 401, { error: "authentication_required" }, req.method);
      }
      if (!isValidPrincipal(principal)) {
        return sendJson(res, 401, { error: "authentication_required" }, req.method);
      }
      if (!isAuthorized({ principal, permission: "approvals:inbox:read" })) {
        return sendJson(res, 403, { error: "approval_detail_access_denied" }, req.method);
      }
      let approvalId;
      try { approvalId = decodeURIComponent(approvalMatch[1]); } catch {
        return sendJson(res, 400, { error: "invalid_approval_id" }, req.method);
      }
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(approvalId)) {
        return sendJson(res, 400, { error: "invalid_approval_id" }, req.method);
      }
      let approval;
      try { approval = await approvals.getById(principal, approvalId); } catch {
        return sendJson(res, 503, { error: "approval_unavailable" }, req.method);
      }
      if (!approval || !isAuthorized({
        principal,
        permission: "approvals:detail:read",
        resource: approval,
      })) {
        return sendJson(res, 404, { error: "not_found" }, req.method);
      }
      return sendJson(res, 200, { approval }, req.method);
    }

    if (url.pathname === "/api/v1/valuation/analyze") {
      if (req.method !== "POST") {
        res.setHeader("Allow", "POST");
        return sendJson(res, 405, { error: "method_not_allowed" }, req.method);
      }
      if (typeof resolvePrincipal !== "function") {
        return sendJson(res, 401, { error: "authentication_required" }, req.method);
      }
      let principal;
      try { principal = await resolvePrincipal(req); } catch {
        return sendJson(res, 401, { error: "authentication_required" }, req.method);
      }
      if (!isValidPrincipal(principal)) {
        return sendJson(res, 401, { error: "authentication_required" }, req.method);
      }
      if (!isAuthorized({ principal, permission: "valuation:analyze" })) {
        return sendJson(res, 403, { error: "valuation_access_denied" }, req.method);
      }
      if (!valuationProvider || typeof valuationProvider.analyze !== "function") {
        return sendJson(res, 503, { error: "valuation_ai_unavailable" }, req.method);
      }
      const parsed = await readJsonBody(req, 12288);
      if (parsed.error) {
        const status = parsed.error === "payload_too_large" ? 413
          : parsed.error === "unsupported_media_type" ? 415 : 400;
        return sendJson(res, status, { error: parsed.error }, req.method);
      }
      const asset = validateValuationInput(parsed.value);
      if (!asset) return sendJson(res, 400, { error: "invalid_valuation_input" }, req.method);
      let analysis;
      try {
        analysis = await valuationProvider.analyze(asset);
      } catch {
        return sendJson(res, 503, { error: "valuation_analysis_unavailable" }, req.method);
      }
      try {
        await pool.query(
          `INSERT INTO audit_events (actor_id, action, entity_type, entity_id, metadata)
           VALUES ($1, 'valuation.ai_preliminary_analysis', 'asset', $2, $3::jsonb)`,
          [principal.id, asset.assetId, JSON.stringify({
            assetClass: asset.assetClass,
            reviewStatus: "preliminary_ai_analysis",
            approvalRequired: true,
          })],
        );
      } catch {
        return sendJson(res, 503, { error: "valuation_audit_unavailable" }, req.method);
      }
      return sendJson(res, 200, { analysis }, req.method);
    }

    // Status writes are scoped to the assigned worker or exact program grant.
    // The repository uses a transaction and compare-and-set; migration 005 records
    // the actor and lifecycle event through the append-only workflow trigger.
    const taskStatusMatch = url.pathname.match(/^\/api\/v1\/workspace\/tasks\/([^/]+)\/status$/);
    if (taskStatusMatch) {
      if (req.method !== "PATCH") {
        res.setHeader("Allow", "PATCH");
        return sendJson(res, 405, { error: "method_not_allowed" }, req.method);
      }
      if (typeof resolvePrincipal !== "function") {
        return sendJson(res, 401, { error: "authentication_required" }, req.method);
      }
      let principal;
      try { principal = await resolvePrincipal(req); } catch {
        return sendJson(res, 401, { error: "authentication_required" }, req.method);
      }
      if (!isValidPrincipal(principal)) {
        return sendJson(res, 401, { error: "authentication_required" }, req.method);
      }
      let taskId;
      try { taskId = decodeURIComponent(taskStatusMatch[1]); } catch {
        return sendJson(res, 400, { error: "invalid_task_id" }, req.method);
      }
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(taskId)) {
        return sendJson(res, 400, { error: "invalid_task_id" }, req.method);
      }
      const parsed = await readJsonBody(req, 4096);
      if (parsed.error) {
        const status = parsed.error === "payload_too_large" ? 413
          : parsed.error === "unsupported_media_type" ? 415 : 400;
        return sendJson(res, status, { error: parsed.error }, req.method);
      }
      if (Object.keys(parsed.value).length !== 1 ||
          !["open", "in_progress", "blocked", "completed", "cancelled"].includes(parsed.value.status)) {
        return sendJson(res, 400, { error: "invalid_task_status" }, req.method);
      }
      let task;
      try { task = await workspace.getTaskForUpdate(taskId); } catch {
        return sendJson(res, 503, { error: "workspace_unavailable" }, req.method);
      }
      if (!task || !isAuthorized({
        principal, permission: "applications:transition",
        resource: { assignedTo: task.assignedTo, programId: task.programId },
      })) {
        return sendJson(res, 404, { error: "not_found" }, req.method);
      }
      const transitions = {
        open: new Set(["in_progress", "blocked", "cancelled"]),
        in_progress: new Set(["open", "blocked", "completed", "cancelled"]),
        blocked: new Set(["open", "in_progress", "cancelled"]),
        completed: new Set(),
        cancelled: new Set(),
      };
      if (!transitions[task.status]?.has(parsed.value.status)) {
        return sendJson(res, 409, { error: "task_status_transition_not_allowed" }, req.method);
      }
      try {
        const updated = await workspace.updateTaskStatus({
          id: taskId, status: parsed.value.status, expectedStatus: task.status, actorId: principal.id, principal,
        });
        if (!updated) return sendJson(res, 404, { error: "not_found" }, req.method);
        return sendJson(res, 200, { task: updated }, req.method);
      } catch {
        return sendJson(res, 503, { error: "workspace_unavailable" }, req.method);
      }
    }

    if (url.pathname === "/api/v1/workspace/tasks") {
      if (typeof resolvePrincipal !== "function") {
        return sendJson(res, 401, { error: "authentication_required" }, req.method);
      }
      let principal;
      try { principal = await resolvePrincipal(req); } catch {
        return sendJson(res, 401, { error: "authentication_required" }, req.method);
      }
      if (!isValidPrincipal(principal)) {
        return sendJson(res, 401, { error: "authentication_required" }, req.method);
      }
      if (!isAuthorized({ principal, permission: "workspace:tasks:read" })) {
        return sendJson(res, 403, { error: "workspace_access_denied" }, req.method);
      }

      const status = url.searchParams.get("status");
      const allowedStatuses = new Set(["open", "in_progress", "blocked", "completed", "cancelled"]);
      if (status !== null && !allowedStatuses.has(status)) {
        return sendJson(res, 400, { error: "invalid_status_filter" }, req.method);
      }
      const overdueValue = url.searchParams.get("overdue");
      if (overdueValue !== null && overdueValue !== "true" && overdueValue !== "false") {
        return sendJson(res, 400, { error: "invalid_overdue_filter" }, req.method);
      }
      const limitValue = url.searchParams.get("limit");
      const limit = limitValue === null ? 25 : Number(limitValue);
      if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
        return sendJson(res, 400, { error: "invalid_limit" }, req.method);
      }

      try {
        const tasks = await workspace.getTasks(principal, {
          status,
          overdue: overdueValue === null ? null : overdueValue === "true",
          limit,
        });
        return sendJson(res, 200, { tasks, count: tasks.length }, req.method);
      } catch {
        return sendJson(res, 503, { error: "workspace_unavailable" }, req.method);
      }
    }

    if (url.pathname === "/api/v1/workspace/summary") {
      if (typeof resolvePrincipal !== "function") {
        return sendJson(res, 401, { error: "authentication_required" }, req.method);
      }
      let principal;
      try { principal = await resolvePrincipal(req); } catch {
        return sendJson(res, 401, { error: "authentication_required" }, req.method);
      }
      if (!isValidPrincipal(principal)) {
        return sendJson(res, 401, { error: "authentication_required" }, req.method);
      }
      if (!isAuthorized({ principal, permission: "workspace:summary:read" })) {
        return sendJson(res, 403, { error: "workspace_access_denied" }, req.method);
      }
      try {
        const summary = await workspace.getSummary(principal);
        return sendJson(res, 200, { summary }, req.method);
      } catch {
        return sendJson(res, 503, { error: "workspace_unavailable" }, req.method);
      }
    }

    if (url.pathname === "/api/v1/workspace/analytics") {
      if (typeof resolvePrincipal !== "function") {
        return sendJson(res, 401, { error: "authentication_required" }, req.method);
      }
      let principal;
      try { principal = await resolvePrincipal(req); } catch {
        return sendJson(res, 401, { error: "authentication_required" }, req.method);
      }
      if (!isValidPrincipal(principal)) {
        return sendJson(res, 401, { error: "authentication_required" }, req.method);
      }
      if (!isAuthorized({ principal, permission: "analytics:read" })) {
        return sendJson(res, 403, { error: "analytics_access_denied" }, req.method);
      }
      // Fail closed until governance approves and deploys a disclosure adapter
      // that applies minimum-cell and complementary suppression to every output.
      const policyReady = analyticsDisclosurePolicy?.approved === true &&
        typeof analyticsDisclosurePolicy.version === "string" &&
        analyticsDisclosurePolicy.version.trim().length > 0 &&
        typeof analyticsDisclosurePolicy.calculationVersion === "string" &&
        analyticsDisclosurePolicy.calculationVersion.trim().length > 0 &&
        typeof analyticsDisclosurePolicy.kpiDefinitionVersion === "string" &&
        analyticsDisclosurePolicy.kpiDefinitionVersion.trim().length > 0 &&
        typeof analyticsDisclosurePolicy.apply === "function";
      if (!policyReady) {
        return sendJson(res, 503, { error: "analytics_disclosure_policy_unavailable" }, req.method);
      }
      try {
        const rawAnalytics = await workspace.getAnalytics(principal);
        const analytics = await analyticsDisclosurePolicy.apply(rawAnalytics);
        if (!analytics || typeof analytics !== "object" || Array.isArray(analytics)) {
          throw new TypeError("Analytics disclosure policy returned an invalid result");
        }
        return sendJson(res, 200, {
          analytics,
          metadata: {
            asOf: rawAnalytics.generatedAt ?? null,
            source: "PostgreSQL applications and application_tasks",
            freshness: "query_time",
            calculationVersion: analyticsDisclosurePolicy.calculationVersion,
            kpiDefinitionVersion: analyticsDisclosurePolicy.kpiDefinitionVersion,
            disclosurePolicyVersion: analyticsDisclosurePolicy.version,
          },
        }, req.method);
      } catch {
        return sendJson(res, 503, { error: "analytics_unavailable" }, req.method);
      }
    }

    const applicationMatch = url.pathname.match(/^\/api\/v1\/applications\/([^/]+)$/);
    if (applicationMatch) {
      if (typeof resolvePrincipal !== "function") {
        return sendJson(res, 401, { error: "authentication_required" }, req.method);
      }

      let principal;
      try {
        principal = await resolvePrincipal(req);
      } catch {
        return sendJson(res, 401, { error: "authentication_required" }, req.method);
      }
      if (!isValidPrincipal(principal)) {
        return sendJson(res, 401, { error: "authentication_required" }, req.method);
      }

      let application;
      try {
        application = await applications.getById(decodeURIComponent(applicationMatch[1]));
      } catch {
        return sendJson(res, 503, { error: "applications_unavailable" }, req.method);
      }

      // Identical response for missing and unauthorized records reduces ID probing.
      if (!application || !isAuthorized({
        principal,
        permission: "applications:read",
        resource: application,
      })) {
        return sendJson(res, 404, { error: "not_found" }, req.method);
      }

      return sendJson(res, 200, {
        application: {
          id: application.id,
          programId: application.programId,
          status: application.status,
          subject: application.subject,
        },
      }, req.method);
    }

    if (url.pathname === "/api/v1/applications") {
      return sendJson(res, 503, { error: "applications_module_unavailable" }, req.method);
    }

    return sendJson(res, 404, { error: "not_found" }, req.method);
  };
}
