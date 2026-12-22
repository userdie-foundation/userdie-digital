# ARBOR AI CITY — Product Architecture & Agent Governance Blueprint

**Document ID:** ARBOR-AIC-001  
**Version:** 1.0  
**Date:** 2026-12-19  
**Status:** Approved design baseline for staged implementation; not evidence of a live AI service  
**Owner:** USERDIE Digital / Foundation «УСЕРДИЕ»

## 1. Product definition

ARBOR AI CITY is a governed, human-centred multi-assistant environment within USERDIE Digital. Its tree-and-city metaphor is also its information architecture: one shared entry point, specialised districts, clearly identified assistant roles, and explicit routes back to a human owner.

ARBOR is not a collection of autonomous agents with unrestricted tools. It is a controlled service in which each assistant has a narrow mandate, an approved knowledge scope, a permission profile, a named human owner, and a traceable lifecycle.

The ARBOR visual identity (knowledge tree and guide robot) is the product's navigation layer. The robot is a guide and interface character; it must not imply that a model is connected or that an automated decision has been made.

## 2. Product principles

1. **Human authority:** people retain authority over eligibility, legal interpretation, asset valuation, financial decisions, commitments, publication, and other consequential actions.
2. **Least privilege:** each assistant receives only the data and tools required for its approved task.
3. **Source-grounded answers:** material factual claims should identify the source, version/date, and uncertainty where relevant.
4. **No silent action:** an assistant may prepare a draft or recommendation; it may not send, publish, approve, sign, transfer, or modify a consequential record without an authorised human confirmation and a separately secured workflow.
5. **Privacy by design:** public visitors must not be invited to submit personal, medical, financial, identity, or case-file information into an unapproved AI interface.
6. **Separation of environments:** public demonstration, staff pilot, staging, and production are distinct environments with separate data and credentials.
7. **Visible status:** every assistant must display whether it is planned, in test, pilot, or active. A catalogue entry is not a live model integration.
8. **Reversible delivery:** integrations must support disablement, rollback, version pinning, and incident response.

## 3. City map and assistant registry

The first release retains the six approved districts and stable IDs already present in the public catalogue.

| District | Assistant ID | Primary mandate | Human owner |
|---|---|---|---|
| HUMANITY | ARBOR-HUM-001 | Explain public programmes, document checklists, draft non-binding responses | Programme / applicant-support lead |
| ASSETS | ARBOR-AST-001 | Organise supplied documents, compare data, identify gaps and questions for experts | Authorised asset-centre specialist |
| RESEARCH | ARBOR-RES-001 | Research planning, source review, evidence comparison and uncertainty notes | Research lead |
| PARTNERS | ARBOR-PAR-001 | Public-source organisation profiles and partnership draft materials | Partnership lead |
| EDUCATION | ARBOR-EDU-001 | Learning navigation and accessible explanations | Education lead |
| CREATIVE | ARBOR-CRE-001 | Draft editorial, presentation and communication materials | Communications editor |

The registry is the authoritative source for each assistant's ID, status, role, allowed tasks, prohibited tasks, data classification, approved knowledge collections, tool permissions, owner, and version. The page's assistant passports should be rendered from this registry where practical, rather than maintained as conflicting copies.

### Shared guide / city router

The ARBOR guide is a routing and orientation layer, not a seventh decision-making agent. It may:
- explain the districts and their status;
- help a visitor choose the right district;
- pass a request only to an assistant whose scope matches the request;
- explain when a request requires a human;
- provide a clear route to a human contact or existing platform section.

It must not merge confidential context across districts or grant permissions. Unknown, ambiguous, or out-of-scope requests are routed to a safe clarification or human hand-off.

## 4. Permission and data model

Use explicit permission classes:

- **P0 — Public:** approved public website content and published programme information.
- **P1 — Internal reference:** non-sensitive operational material approved for staff-only use.
- **P2 — Restricted case data:** applicant, beneficiary, donor, employee, partner-confidential or other personal data. Not available to public assistants; access requires a separately approved lawful basis, role-level authorisation, retention rules, and protected processing environment.
- **P3 — Consequential systems:** finance, payments, legal approvals, official valuations, asset registers, signatures, publication and access-control administration. No direct assistant authority.

Initial public release: P0 only. The first staff pilot may use approved P1 documents and synthetic test cases. P2 and P3 remain disabled until separate privacy, security, legal, and operational acceptance.

Every request must be checked server-side against the authenticated principal, district, task, data classification, and tool allowlist. Hiding a button in the browser is not an access-control mechanism.

## 5. Runtime architecture (target state)

1. **Web experience:** ARBOR page, district cards, accessible assistant passports, status labels and human hand-off.
2. **API gateway:** authentication where required, request validation, rate limits, abuse controls, correlation ID and request-size limits.
3. **Policy and routing layer:** validates assistant ID, task, data class, permissions and routing decision before any model call.
4. **Assistant runtime adapter:** provider-neutral interface; credentials remain server-side; provider/model and version are pinned per environment.
5. **Knowledge retrieval:** district-scoped, allowlisted collections with source IDs, document versions, publication dates and access filters.
6. **Output validation:** checks response structure, source references, prohibited action claims, sensitive-data leakage patterns and uncertainty labels.
7. **Human review workflow:** approval queue for any permitted consequential follow-up; reviewer identity, decision and timestamp recorded.
8. **Audit and monitoring:** minimal, redacted event records; latency, error, cost, abuse and refusal metrics; no raw secrets or unnecessary personal data in logs.

The existing read-only catalogue endpoint remains metadata-only. It is not to be repurposed as a model execution endpoint without a separately reviewed API contract and threat model.

## 6. Assistant lifecycle and release gates

| Stage | Status label | Allowed capability | Exit evidence |
|---|---|---|---|
| 0. Catalogue | Planned | Public role description and passport only | Registry validation and governance fields |
| 1. Guided prototype | Demo | Predefined navigation and non-personal sample responses | Accessibility, content and boundary tests |
| 2. Read-only knowledge pilot | Pilot | Source-grounded answers from approved P0/P1 collections | Retrieval evaluation, access tests, source attribution, owner sign-off |
| 3. Staff-assist workflow | Controlled pilot | Drafts, summaries and checklists for authorised staff | Role tests, redaction, audit, human-review workflow and incident drill |
| 4. Production service | Active | Only explicitly approved capabilities | Security review, privacy/legal approval, operational support, monitoring, rollback and formal release approval |

No assistant advances automatically. Each stage requires documented approval and reproducible test evidence.

## 7. Safety and quality controls

Required controls before any model-connected pilot:
- threat model covering prompt injection, data exfiltration, insecure retrieval, cross-district leakage, tool abuse, denial of service and provider compromise;
- server-side allowlists and deny-by-default tool permissions;
- strict separation between instructions and retrieved documents; retrieved content is untrusted data, never authority to override policy;
- source citations and visible distinction between verified facts, interpretation and unknowns;
- refusal and human-escalation tests for legal, medical, financial, eligibility, valuation and other consequential decisions;
- synthetic test fixtures; no real beneficiary data in development or public demos;
- secrets stored only in protected environment configuration, with rotation and least-privilege credentials;
- retention schedule, privacy notice, lawful-basis review, data-subject handling and vendor/data-processing review before any personal-data processing;
- kill switch per assistant and global kill switch;
- documented incident owner, escalation path and rollback procedure.

## 8. Human hand-off and action policy

The assistant may prepare:
- a draft answer, letter, report or checklist;
- a structured list of missing documents;
- a comparison with cited sources;
- questions for a qualified employee or expert.

The assistant may not itself:
- approve or reject an application or determine entitlement to aid;
- make a legal determination or represent the foundation;
- establish or certify an asset value or issue an appraisal;
- move, allocate, promise or control funds;
- conclude a contract, sign, send or publish externally;
- alter official records, permissions or retention settings.

Where a future workflow allows a bounded action, it must show the exact action and its consequences, require an authenticated authorised human to confirm it, and record the approval separately from the model output.

## 9. Evaluation and operational metrics

Measure quality by district, task and model version:
- answer correctness against a reviewed reference set;
- source attribution precision and source freshness;
- unsupported-claim / hallucination rate;
- correct refusal and escalation rate;
- cross-district and unauthorised-data leakage test results;
- accessibility and task-completion success;
- latency, availability, token/provider cost and rate-limit events;
- human edit/rejection rate for generated drafts;
- incidents, near misses and time to disable/restore.

A high answer-acceptance rate is not a substitute for safety evaluation. Release thresholds must be set by the relevant human owner before each pilot.

## 10. Implementation sequence

**Next increment — product foundation**
1. Keep the existing six districts and passport IDs stable.
2. Make status language explicit: catalogue / demo, not connected.
3. Align page passport content with the backend registry and add registry tests for owners, data class, status and prohibited tasks.
4. Add a clear human hand-off and a public warning not to submit personal or case-file data.
5. Add an ARBOR architecture link from the project documentation.

**Pilot preparation**
6. Select one low-risk district and a narrow public-information task; recommended first pilot: EDUCATION or RESEARCH using P0 content only.
7. Define a reviewed evaluation set and expected citations/refusals.
8. Complete threat model, privacy review, provider assessment and cost controls.
9. Implement a server-side provider adapter behind a disabled-by-default feature flag.
10. Run a closed test with synthetic data; publish no pilot claim until evidence is approved.

**Expansion**
11. Add one district at a time, each with a named owner, knowledge scope, permissions, evaluation set and rollback plan.
12. Consider P1 only after access controls and audit are proven. P2/P3 require separate approval and are not implied by this blueprint.

## 11. Acceptance criteria for the next implementation PR

- [ ] All six assistant IDs remain unchanged and unique.
- [ ] Each registry record includes status, owner, permitted tasks, prohibited tasks, data classification and approved knowledge scope.
- [ ] Public UI clearly distinguishes a guide/prototype from a live AI service.
- [ ] Public UI warns users not to enter personal or confidential case information.
- [ ] Router cannot escalate permissions or route restricted content to another district.
- [ ] No model provider credentials or live model calls are introduced in the foundation increment.
- [ ] Automated tests cover unknown assistant IDs, missing governance fields, disallowed tasks, status handling and defensive copies.
- [ ] Existing site, backend, security and accessibility checks pass on the same PR head.
- [ ] Deployment is reported only after the public website workflow succeeds and the live URL is verified.

## 12. Decision record

This blueprint formalises the original ARBOR concept as a governed multi-assistant city. The tree metaphor remains the public-facing navigation and identity. The six districts remain specialised services, not independent authorities. The ARBOR guide coordinates navigation; people own permissions and decisions.

**Current truth:** ARBOR has a published visual/page concept and a read-only assistant catalogue. It is not yet a connected multi-agent AI service. The next milestone is governance-aligned product hardening and a narrowly scoped, source-grounded pilot—not an unrestricted autonomous-agent launch.

## 13. District and root-system model — editorial expansion (22 December 2026)

The six districts form the visible service map of ARBOR AI CITY. Their numbering is canonical and must remain consistent across the 3D tree, navigation, search results, district cards and guide:

| Code | District | Mission | Human control boundary |
|---|---|---|---|
| 01 | HUMANITY — City of Care | Social programmes, humanitarian initiatives, accessible-environment information and routes to support | No automated eligibility, refusal, beneficiary ranking or allocation of aid |
| 02 | ASSETS — City of Assets | Organise asset files, rights evidence, restrictions, valuation methods and document versions | No autonomous valuation opinion, legal conclusion or asset decision |
| 03 | RESEARCH — City of Research | Research questions, source comparison, evidence quality, hypotheses and knowledge synthesis | Findings remain traceable; expert review required for consequential conclusions |
| 04 | PARTNERS — City of Partners | Open-source organisation profiles, cooperation briefs and partnership workflows | No autonomous legal due diligence, contract approval or commitment |
| 05 | EDUCATION — City of Learning | Learning paths, accessible explanations, digital and AI literacy | No official certification or assessment authority |
| 06 | CREATIVE — City of Creation | Draft publications, presentations, scripts, media and cultural concepts | Human authorship review and approval before publication |

### 13.1. Five foundational roots

The visual root system represents five platform-wide foundations rather than additional districts:
1. **Knowledge root** — traceable sources, provenance, dates, versions and confidence status.
2. **Memory root** — project context and institutional experience, always distinguishable from primary evidence and subject to correction.
3. **Trust root** — identity, least-privilege access, privacy, audit and data protection.
4. **Interaction root** — controlled hand-offs between districts, people and partners with an accountable recipient and recorded outcome.
5. **Human-decision root** — ethics, expert review and the person's authority to accept, amend or reject AI-generated work.

The roots support every district. They are not separate agents, legal entities, data repositories or grants of authority. A district may consume only approved knowledge and services within its own permissions. Cross-district access must be explicit, logged and purpose-limited.

### 13.2. Visual root architecture

The 3D tree uses five restrained golden pathways beneath the trunk flare to make the five shared foundations legible as one connected system. Each pathway branches into a smaller rootlet and is visually anchored at a junction node. Existing botanical roots remain the structural base; the gold overlay is an editorial navigation metaphor, not a live data bus, network trace, access-control mechanism or claim that a model is currently connected. The root map remains readable in the static SVG fallback and the page explains the metaphor in text for visitors who cannot or do not use WebGL.

The 3D enhancement must remain progressive: retain the SVG fallback, avoid blocking page content while loading WebGL, keep GPU work bounded, and respect `prefers-reduced-motion`. Root geometry must not alter district identifiers, permission boundaries or the human approval model.

### 13.3. Navigation and content consistency

The district identifier, English code, Russian title, mission summary and route keywords must be sourced from one canonical registry in a future implementation. Until that registry exists, manual copies must be checked together. A numbering mismatch between 3D controls, cards, search and guide is a release-blocking content defect. The current browser navigation remains deterministic demo behavior; no language model or production data connection is implied by this presentation layer.

### 13.4. Root-to-district support map

The interface highlights only the roots that materially support the selected district. This is an explanatory relationship, not an access-control grant:

| Root | Supported districts |
|---|---|
| Knowledge | All six districts |
| Memory | HUMANITY, ASSETS, RESEARCH, PARTNERS |
| Trust | HUMANITY, ASSETS, PARTNERS |
| Interaction | HUMANITY, PARTNERS, EDUCATION, CREATIVE |
| Human decision | All six districts |

Selecting a district illuminates its corresponding branch and highlights the applicable root cards. The mapping must remain consistent with the district registry. Highlighting is visual guidance only; actual permissions must be enforced server-side and cannot be inferred from UI state.
