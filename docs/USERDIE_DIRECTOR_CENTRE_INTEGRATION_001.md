# USERDIE Digital — Unified Director Workspace and Centre Integration

**Document ID:** USERDIE-DIRECTOR-CENTRE-INTEGRATION-001  
**Version:** 1.0  
**Date:** 2026-12-30  
**Status:** Architecture and delivery specification; implementation is gated by the acceptance criteria below.

## 1. Purpose

Create one coherent Director Workspace that brings the Asset Valuation Center and Analytics Center together as coordinated operational modules. The user should experience one management environment, one navigation model, and a consistent evidence/readiness language.

This is an integration of workflows and presentation, not a merger of data ownership, permissions, or evidentiary responsibilities. The two centres remain distinct bounded domains under the USERDIE Digital platform.

## 2. Existing verified baseline

The following boundaries must be preserved:

- The public Asset Valuation Center register is currently a browser-local prototype using local storage.
- The protected analytical-document API exists separately and is not yet integrated with the asset-register route.
- The proposed assets schema is design material, not an applied production database migration.
- The Analytics Center currently contains demonstration/sample data and explicit readiness disclosures.
- No prototype metric or locally stored asset record may be represented as a verified production record.
- CSV exports must continue to neutralize spreadsheet-formula-like text while preserving legitimate numeric values.

The audit and requirements recorded in `docs/ASSET_VALUATION_CENTER_AUDIT_2026-12-29.md` remain authoritative until superseded by a verified implementation audit.

## 3. Unified information architecture

### 3.1 Director Workspace — single entry point

Provide a director-level overview with the following sections:

1. **Executive overview** — operational status, approved KPI snapshots, outstanding decisions, and data-quality warnings.
2. **Asset Valuation Center** — asset register, evidence completeness, ownership/title review, valuation workflow, encumbrances, review history, and audit trail.
3. **Analytics Center** — programme and period reporting, intake and completion measures, SLA reporting, outcome indicators, methodology, and source readiness.
4. **Tasks and decisions** — accountable owner, due date, status, decision record, and links to the originating centre.
5. **Calendar and reporting periods** — reporting cut-offs, valuation dates, evidence review dates, and approval milestones.

The Director Workspace is the orchestration and navigation layer. It must not become a duplicate source of truth for assets or analytical records.

### 3.2 Centre ownership

| Domain | System of record (target) | Director Workspace role |
|---|---|---|
| Asset identity and attributes | Protected asset master, after approved migration | Read summary; open authorized asset detail |
| Asset evidence and title documents | Private evidence storage with access controls | Show completeness and authorized links only |
| Valuation and review decisions | Asset valuation workflow and immutable audit events | Show status, blockers, approvals and due dates |
| Programme and operational metrics | Approved analytics data sources and versioned KPI definitions | Show approved snapshots and methodology |
| Cross-centre tasks | Authorized task/decision service | Coordinate work without copying confidential payloads |

Until these target services pass their release gates, current local prototypes remain explicitly labelled as demonstrations.

## 4. Shared interaction and visual standards

- Use one consistent USERDIE green/gold visual language, typography, page shell, breadcrumbs, and responsive navigation.
- Provide a clear route back to the Director Workspace from both centres.
- Use consistent status vocabulary: **Demo**, **Source pending**, **Evidence incomplete**, **Ready for review**, **Approved**, and **Blocked**.
- Every displayed metric must expose its period, source status, definition/version, and last verified timestamp where applicable.
- Every asset summary must expose its verification state and evidence-completeness state; a valuation amount alone is never proof of ownership or independent valuation.
- Preserve keyboard operation, visible focus, semantic headings, accessible tables/cards, reduced-motion support, and mobile touch targets.
- Avoid duplicate charts or contradictory totals across the overview and centre pages. A shared view must reference the owning module's calculation and provenance.

## 5. Data and security integration contract

1. The browser must not be treated as a trusted authorization boundary.
2. Asset and evidence reads/writes must be authorized server-side for every request and object.
3. Confidential documents must not be stored in public website assets, browser local storage, or public CSV exports.
4. Asset identifiers must be stable and must not rely on display names or free-text references for relational integrity.
5. Evidence metadata must include a stable asset reference, document type, source, date, uploader/actor, verification status, and audit linkage; sensitive content remains in private storage.
6. Analytics may consume only approved, access-authorized, appropriately minimized records or governed aggregates.
7. KPI definitions, baselines, targets, reporting calendars, and snapshots must be versioned. Comparisons are blocked when periods or definitions are not comparable.
8. Cross-centre links must enforce the destination object's authorization; knowing an ID or URL must not grant access.
9. Audit events must record actor, action, object, timestamp, outcome, and correlation/reference ID without copying sensitive document contents into logs.
10. CSV formula-injection protection and export disclosure must be retained for every new export surface.

## 6. Delivery sequence

### Phase A — unified navigation and director overview

- Establish a director workspace entry route and common navigation.
- Link the existing Asset Valuation and Analytics modules without changing their storage semantics.
- Display truthful prototype/source-readiness labels.
- Add a compact cross-centre task and blocker summary only where its source is verified.
- Keep the overview read-only until server-side permissions and authoritative sources are available.

**Acceptance:** all links work; navigation is keyboard/mobile accessible; no demo values are presented as real; no new data store or sensitive data path is introduced.

### Phase B — protected asset foundation

- Approve the persistent asset data model and migration plan.
- Implement server-side object-level authorization and role tests.
- Establish private evidence storage, metadata, audit events, backup/restore, and retention controls.
- Integrate the asset register only after staging and security acceptance.

**Acceptance:** migration is reviewed and reversible; authorization tests cover cross-user and cross-role access; evidence cannot be retrieved by unauthorized users; backup restoration is demonstrated; audit events are verified.

### Phase C — governed analytics

- Define and approve KPI contracts and data lineage.
- Connect only approved sources and validate completeness, freshness, and period comparability.
- Add reproducible, versioned snapshots and methodology disclosures.
- Reconcile executive summaries against the owning analytics calculations.

**Acceptance:** each production metric has an owner, definition, source, period, validation rule, and reproducible calculation; missing inputs produce an explicit unavailable state rather than a fabricated value.

### Phase D — cross-centre workflow

- Link asset review decisions, evidence blockers, reporting tasks, and director approvals.
- Apply authorization at every read and write boundary.
- Add end-to-end tests for state transitions, audit traceability, and failure recovery.

**Acceptance:** one authorized workflow can be traced from task to asset/evidence decision and, where appropriate, to a governed aggregate without exposing restricted records.

## 7. Explicit non-goals and safeguards

This specification does not authorize:

- direct changes to the protected `main` branch;
- production database migrations or schema changes;
- use of real beneficiary, financial, asset-title, or confidential evidence in browser prototypes;
- connecting local storage directly to protected APIs without an approved security design;
- inventing or backfilling KPI values;
- changing DNS, MX, mail routing, or external service configuration;
- merging USERDIE Digital with ARBOR AI CITY, HUMAN FRONTIER, or other independent projects.

## 8. Release and verification gates

Every implementation change must be delivered through a separate pull request and pass the repository's required quality, backend, and security checks. Public website changes additionally require a successful **Deploy public website** workflow and a separate visual/device review. Passing CI alone does not establish production readiness.

Before enabling real data, obtain explicit acceptance for data model, access-control tests, private evidence storage, audit, backup/restore, data protection, and operational ownership.

## 9. Immediate next implementation tasks

1. Inspect the current director/dashboard entry points and route conventions.
2. Implement the unified Director Workspace shell and cross-links as a presentation-only change.
3. Keep Asset Valuation and Analytics as separate modules with explicit source/readiness badges.
4. Add automated checks for route links, accessibility hooks, and disclosure of demo/local-only data.
5. Submit a PR; do not merge until all required checks pass and the rendered pages are reviewed.
