# Enterprise field-to-engineering development

This draft adds an authenticated portal workflow and an advisory radial single-line designer. Do not deploy before CI and integration review. No professional approval or ETAP-native format is asserted.

## Workflow
- Existing active Tier 4 owner and managed seats are the tenant boundary. Exact owner-assigned role labels Foreman, Engineer, Electrical Engineer, Project Manager, Office Worker and Electrical Technologist grant manager actions; other managed seats can only see their own tasks. Manager access is operational, not a licence or engineering sign-off.
- Managers assign tasks, choose a project label and equipment tag, and select transformer, motor, feeder, protection, panel, installation, commissioning, drawing or general survey templates.
- Assignees save or submit structured data; different managers return or accept it. Revision checks reject stale changes. Audit snapshots preserve task history. Accepted data is not engineering approval.
- Project exchange exports accepted records in neutral JSON with original task IDs and revisions; no proprietary ETAP DataX import is claimed. A version-specific adapter must be tested with a real sample ETAP export and licensed installation before production.
- The gated designer is separate from the field-data exchange today. Its radial calculation assumptions exclude finite-source transformer contributions, unbalanced phase currents, code sizing, and motor fault contribution. It is not suitable for protection design.

## Outstanding release gates
1. Real PostgreSQL and H2 integration tests, tenant isolation under membership changes and concurrent updates, CSRF/session review, frontend browser test and mobile testing.
2. Add a portal navigation link after passing tests; native Android/iOS/desktop deep links and encrypted offline queue with conflict resolution.
3. Project membership beyond enterprise-wide managers; explicit permissions independent from role labels, reviewer assignment, supervisor qualifications, crew assignment, notification delivery, schedule/calendar, RFIs, materials and time tracking.
4. Private evidence storage (photos, drawings), file malware scanning and per-tenant authorization; source-backed nameplate extraction with human confirmation, equipment QR records and apprentice competency tracking.
5. Common terminal/bus graph with persistent equipment IDs, verified phase connectivity, record merge/conflict review, immutable engineering study versions; map accepted surveys into candidate nodes only after office verification.
6. ETAP DataX mapping profile, units, field loss report and round-trip sample tests; secure Windows bridge for REST API with customer-managed credentials, authorization and study result provenance; no direct internet exposure of engineering network.
7. Authorized CEC/OESC data, calculation regression fixtures, finite source complex impedance, load flow, motor starting, TCC, ground fault, harmonics and validated external study workflow. Arc-flash results require independent professional review.

## Next increment
Task comments/RFIs/responses, revision-checked reassignment and cancellation, a derived equipment register that flags duplicate accepted surveys, and immutable JPEG/PNG photo evidence (five per task, 2 MB each, SHA-256 and authorization-scoped download). Evidence is stored as bounded base64 in the database for this pilot; image signature checks are not malware scanning. No inline rendering, no public URLs. Before release add server request limits, organization quotas, storage encryption/retention and malware scanning; document deletion policy. No automatic asset merge or native ETAP conversion is performed.

## Controlled beta: project manager access
Project-wide operational access now requires an explicit grant by the active Tier 4 owner and an eligible role label. Owners retain tenant-wide access; assignees retain access to their own tasks. Grant/revoke events are recorded; prior managers must be explicitly granted access to their projects. Exact case-sensitive project names are the current key, so renaming and immutable project IDs remain future migration work. Derived asset IDs are stable for the same owner/project/tag, not physical asset identity across renames or transfers. Engineering approval remains outside this permission system.

## Offline draft pilot
A loaded field task can export its current form values to a portable AES-256-GCM encrypted file using a user passphrase, PBKDF2-SHA256 (600,000 iterations), random salt and IV. Restore checks the same task, username and revision, and asks before replacing unsaved form values. Server save/submit still uses optimistic revision checks. No credentials, photos, localStorage or service-worker caches are used. This is NOT full offline synchronization, and does not allow opening a fresh app offline. Requires secure browser context, real-device crypto tests and passphrase usability review. Project access grants are removed on managed-seat removal.

## Equipment labels and schedule view
Authorized asset lookup and PNG QR generation using ZXing; the payload contains only EWB-ASSET:<UUID>, never an authenticated URL or equipment data. Browser QR scanning uses BarcodeDetector where available; manual entry or an external scanner is the fallback. Lookup returns only visible accepted survey records, not an unrestricted asset history. Due-date planner groups visible assignments by review, overdue, today, upcoming and unscheduled. No shift scheduling, calendar notifications or native camera compatibility is claimed. Asset identifiers remain derived, not immutable physical IDs.

## Assignment planning and activity
Revision-checked due-date and priority changes require a project manager and an audit reason. The current task's review note is preserved. A bounded activity view lists the latest 100 visible task events and message types, not private message bodies or full snapshots. This is in-app activity, not push, email or background notifications. No labour shift/time estimates are inferred from due dates.

## Cross-platform access and structured capture
Android dashboard/profile and iOS Business Team navigation link to the authenticated field workspace for managed members and owners; Windows opens the same workspace using the default browser (separate sign-in may be necessary). These are shared web-workspace entry points, not native field screens. Local copied-nameplate text matching suggests a limited set of explicitly labeled values; workers individually confirm them, no image OCR, external AI calls or auto-submit. New material request, competency record and maintenance task templates share the existing supervisor review workflow. They are not purchasing authorization, official trade sign-off, or a recurring maintenance scheduler.

## Beta security controls
Field mutation APIs now use Spring Security CSRF protection (the rest of the existing API exclusions are unchanged); the same-origin web client requests a token before each mutation. Photo upload/download is disabled by default with app.enterprise.field.evidence-enabled=false until storage, image safety and malware controls are assessed; the underlying service and tests remain present. Only accepted equipment survey types enter the engineering exchange; employee competency, materials and other operational records are excluded. This is a deliberate release gate, not a claim of completed attachment scanning.

## Engineering exchange readiness
Authorized project managers can inspect accepted equipment data before manually mapping it to an engineering model. The report flags duplicate tags, self references, missing referenced equipment and directed cycles, and exports candidate connectivity references and diagnostic JSON. Even a report without blockers remains MANUAL_REVIEW_REQUIRED. No native ETAP conversion, electrical feasibility certification or source/terminal inference is performed. A separate diagnostic file never substitutes for the actual project exchange.

## Multi-assignment offline pack and project reporting
A worker selects up to 25 currently editable assigned tasks, downloads a passphrase-encrypted AES-GCM pack and a network-free standalone HTML editor. Edit offline, explicitly save a new encrypted file, then sign in and review/choose per-task save or submit operations. Current account, task type, revision, state and assignee are checked before sync; the server independently checks every mutation. No unattended replay, offline login, native storage or photo queue. A lost server response is marked unconfirmed, not success. Test local-file support on target devices. Managers can download project-scoped operational reports without survey bodies; these are internal, not engineering-approved reports.

## Restricted beta gate
The system designer page and its saved design revisions are open to active Tier 4 owners and their manager roles without the beta list (2026-12-25). It stays an unverified advisory preview. All other field endpoints require an exact active organization-owner username in `APP_ENTERPRISE_FIELD_BETA_OWNERS` (comma-separated, empty default denies all). Do not enable for a production organization until the release checklist is satisfied. The existing portal and calculators are not gated. Native shortcuts may appear for eligible members even when beta access is not enabled; server denies access. This is a restricted rollout control, not a deployment.

## Shared advisory design revisions
Project managers can save immutable named revisions of single-line model inputs with a change note, author, time and SHA-256 digest. Server validates basic radial topology, bounds size, excludes client-calculated results and forces an unverified status. Revision checks reject stale updates, including concurrent insert races. Loading a revision recalculates client-side using the existing advisory engine. This is not sealed drawing management, professional approval, code verification or a validated ETAP project.

## Engineering handoff worksheet
A neutral, unit-labelled handoff package excludes duplicate asset tags and evidence-reference fields. JSON and manual-mapping CSV preserve equipment tag, asset/task ID, revision, raw survey values and explicit units; target field/unit cells are blank for the engineer to map against licensed software documentation. The report includes readiness diagnostics and never claims native ETAP compatibility. The designer can load accepted records directly from an authorized named project and manually stage feeder, panel and protection candidates in addition to motors and transformers. Feeder metres convert to feet; impedance is not inferred. No automatic connection, protection approval or native vendor import is performed.

## Operational registers
Accepted competency, material request, maintenance, commissioning, installation and drawing records now have a dedicated register view with original reviewer, task revision and review timestamp. Workers see their own accepted records; project managers see authorized projects. Material order/receipt and maintenance follow-up records use a separate append-only status history, optimistic revisions and required external references. No purchasing, official apprenticeship sign-off, maintenance scheduling or energization authorization is performed. Internal JSON exports are separate from engineering handoffs.

## Optional local nameplate photo recognition
Tesseract English text recognition runs on the Workbench server only, disabled by default (`APP_ENTERPRISE_FIELD_OCR_ENABLED=false`). The active assignee must have an editable equipment survey; CSRF and beta gates apply. A single concurrent job, 2 MB input, bounded dimensions, re-encoded PNG, 15-second subprocess timeout and bounded output reduce exposure. Images are transiently processed in a temporary directory, not stored as evidence; text remains unverified and requires manual confirmation. This is not an isolated malware scanner or a guarantee of recognition accuracy; review resource limits, temporary file handling and actual equipment images before enabling. Container runtime adds Tesseract; synthetic OCR test included in dedicated CI.

## Private request limits
Enterprise field JSON mutations are limited to 512 KB, or 2.9 MB for base64 photo/OCR requests. Both declared-length and streaming request bodies are bounded before JSON parsing; compressed/non-JSON input is rejected. Private field routes send no-store and nosniff headers. The filter runs after the security chain and is scoped to the enterprise field workspace. This is an application-level limit, not a replacement for reverse-proxy rate limiting, storage quotas or independent security testing.

## Advisory calculation records
The designer can export a timestamped calculation snapshot with model inputs, engine identifier, results, warnings and revision provenance, and print a record including the diagram and calculation trace. A saved-revision claim is shown only while the current model inputs exactly match those loaded from or returned by the server. Changed inputs are marked unsaved. Duplicate accepted equipment tags are excluded from survey staging, both live and imported. These are browser-generated advisory records, not signed or independently validated inspection documents.

## Storage limits and retention
Owner decision, 2026-12-25: company records are kept for six months. Field records and saved designs are kept while the company is an active Tier 4 account and removed by a daily job six months after it is first found closed, disabled or below Tier 4 (`APP_ENTERPRISE_RECORDS_RETENTION_MONTHS`, default 6). Becoming active again resets the clock. Only the live database is affected; backup copies follow the hosting provider. The owner sees the deletion date on the Home page and in the Android, iPhone and Windows apps; there is no warning email.

Stored records are limited to 50 MB a company and 400 MB for all companies together (`APP_ENTERPRISE_RECORDS_COMPANY_MB`, `APP_ENTERPRISE_RECORDS_TOTAL_MB`). A full company gets HTTP 507 and keeps everything already saved. Owners can delete a saved design with all its revisions. Deleting single field jobs is not available yet. Timesheets and the credential vault have their own rules.

## Full sign-in test
`scripts/test-field-operations-sign-in.cjs` runs in CI on the packaged server and PostgreSQL. An owner, foreman and worker take a job from start to finish through the real pages; a second company, a one-person company and a person with no company try what they should and should not reach. It also covers removal, blocking and leaving Tier 4 while still signed in. It closes the browser, tenant isolation and session parts of release gate 1. It does not cover load, a security review by a second person, or real phones.

An owner with no active members may review their own work. The review note then starts with "Self-reviewed, no second person". With anyone else in the company, a second person is still required.

## Joining a business team
Since 2026-12-26 `POST /api/enterprise/members` invites a person instead of adding them. They join, and their plan changes, only when they accept on their Home page. An invitation lasts 14 days; a changed offer replaces the old one. After a decline the same business has to wait 30 days. A business can have 50 waiting invitations. Why a person cannot join (another team, their own paid plan, their own Tier 4) is told to them, not to the owner. No email is sent. People already on a team stay on it. A person can leave from Profile & Settings (`/portal.html#team`, linked from Android and iPhone): their earlier plan returns, project access ends, submitted work stays, and the owner sees the departure for 30 days. Web, Android and iPhone show a waiting invitation; Windows shows it in the Workbench portal. The retired JavaFX app still says a person was added, but the server only invites them.

## Which pages the apps offer
`GET /api/enterprise/access` answers for the signed-in person: whether Field Operations and the system designer will open, and the date a lapsed company loses its records. Web, Android, iPhone and Windows show those entries only when it says yes. The pages still check access themselves.
