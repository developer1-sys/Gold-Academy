# Security Summary

**Reviewed Files**: 22  
**Issues Resolved**: 5  

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Immutable Identity Fields on Update | `firestore.rules` | 1006, 1035, 1063 | Update rules on `curriculum_courses`, `supervision_reports`, and `academic_terms` validated schema types but did not restrict which fields could be modified during updates, allowing authorized callers to overwrite immutable record codes/programs. | Medium | Fixed | Added `incoming().diff(existing()).affectedKeys().hasOnly([...])` update-key allowlists on all three collections and locked `sectionId`/`courseCode`/`groupCode`/`sessionCode` on `attendance_sessions`. |
| Segregation of Duties (SoD) Bypass in Finance & Scheduling | `src/context/PortalContext.tsx` | 4466, 4551, 4577, 5892 | `upsertFeePolicyItem`, `toggleFeePolicyActive`, `imposeFeeAssessment`, and `upsertScheduleSection` included `PortalRole.Admin` in client-side `allowedRoles`, conflicting with the matrix restriction prohibiting Admin from executing financial assessments or academic scheduling. | Medium | Fixed | Restricted financial policy/assessment actions to `PortalRole.Finance` and schedule updates to `[PortalRole.Department, PortalRole.Coordinator, PortalRole.School]`. |
| Snapshot Export Role Gate Enforcement | `src/screens/SystemLifecycleGovernance.tsx`, `src/context/PortalContext.tsx` | 655, 8770 | `handleExportEncryptedSnapshot` relied on UI session state alone (`isAdminSession`) without verifying the live governance RBAC matrix gate or enforcing `checkPermission` inside `recordSnapshotExport`. | Medium | Fixed | Added `rbacMatrix[PortalRole.Admin]?.rbac_audit_admin === true` check in the screen handler and enforced `checkPermission([PortalRole.Admin], 'rbac_audit_admin', ...)` inside `recordSnapshotExport`. |
| Prototype-Polluting Key Injection on Stored JSON | `src/context/PortalContext.tsx` | 715, 2466, 2734, 3265 | Stored JSON strings (`noteVal` rule thresholds, `matrixJson`, and `entriesJson`) were parsed directly with `JSON.parse` without stripping special object-prototype keys (`__proto__`, `constructor`, `prototype`) or guarding own-property lookups. | Medium | Fixed | Introduced `safeParsePlainObject` creating a null-prototype target object, filtering unsafe keys, and enforcing `Object.prototype.hasOwnProperty.call(...)` during RBAC matrix merges. |
| Demo Preview Isolation Guard | `src/context/PortalContext.tsx`, `src/screens/UnifiedLogin.tsx` | 1667, 3366 | Switching across portals in demo preview mode while signed in with a verified non-matching Firebase account risked triggering cloud writes against role-restricted Firestore collections. | Low | Fixed | Added explicit `isDemoSession` tracking and `canPersistToCloud` / `!isDemoSession` guards on all Firestore mutations so demo previews execute cleanly in memory without weakening Firestore rules. |

### Advisory Follow-Ups (Architectural & Dependency Findings)
| Area | File | Line | Observation | Status | Recommendation |
|---|---|---|---|---|---|
| Admin Bypass in Server Rules | `firestore.rules` | 88–95, 502–1186 | `isAdmin()` has broad `create`/`update`/`delete` access across operational collections (`/invoices`, `/student_grades`, `/alumni_certificates`), relying on client SoD checks for governance separation. | Needs Follow-Up | Migrate operational overrides to verified Cloud Functions / Custom Claims or dual-approval admin markers before multi-admin production rollout. |
| Transitive Node Dependency Advisory | `package.json` (`bun.lock`) | — | Read-only lockfile audit reports 2 advisories in `@grpc/grpc-js@1.9.16` (bundled by the `firebase` SDK for optional Node/server environments; unused by the browser WebChannel bundle). | Needs Follow-Up | Track upstream `firebase` SDK releases upgrading `@grpc/grpc-js` when running SSR or server-side Node runtimes. |
| Cross-User Workspace Collaboration | `firestore.rules` | 503–1164 | Collection `allow list` rules strictly enforce O(1) owner isolation (`resource.data.ownerId == request.auth.uid || isBootstrapAdmin()`), isolating non-admin user queries per UID. | Needs Follow-Up | Implement Firebase Custom Auth Claims (`role`, `departmentCode`) if non-admin accounts need cross-UID collection queries in production. |
| Strict Content Security Policy Header | `index.html` | 1–20 | Static Vite HTML does not declare an HTTP `Content-Security-Policy` header at the template level (relies on host/CDN response headers). | Needs Follow-Up | Configure an edge/server `Content-Security-Policy` header allowing Google Fonts and Firebase Auth/Firestore origins in deployment. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Verified Authentication & Role Elevation | `firestore.rules`, `src/context/PortalContext.tsx` | All Firestore reads/writes require `request.auth != null && request.auth.token.email_verified == true`. New users initialize strictly as `student` (`active: true`) and cannot self-modify `portalRole` or `active`. |
| Official GPA Tamper Resistance | `src/utils/gpaCalculator.ts`, `src/context/PortalContext.tsx` | Cumulative GPA is derived read-only from the latest official/sealed course attempts via `calculateOfficialGpa()`; no manual GPA override endpoint or input exists. |
| Financial Invoice & Payment Separation | `firestore.rules` | Students can only transition unpaid invoices to `'pending_transfer'`; marking `'paid'` or clearing `tuitionPaid` requires verified `finance` officer (`hasRole('finance')`) or admin authorization. |
| Immutable Audit & Activity Logs | `firestore.rules` | Both `/audit_logs/{logId}` and `/academic_activity_logs/{logId}` enforce `allow update, delete: if false`. |
| XSS & Formula Injection Defense | `src/`, `src/utils/csv.ts`, `src/utils/webNfc.ts` | React escapes all rendered text (zero `dangerouslySetInnerHTML`, `innerHTML`, or `eval`), CSV exports neutralize leading `=`, `+`, `-`, `@`, `\t`, `\r` formula characters, and Web NFC tags sanitize/bound decoded fields without auto-navigation. |
| Client Backup Encryption | `src/utils/encryptedSnapshot.ts` | Snapshots use PBKDF2 SHA-256 (210,000 iterations), random 16-byte salt, random 12-byte IV, AES-256-GCM encryption, and a SHA-256 integrity checksum. |

---

## PoC Verification

### 1. Immutable Identifier Modification Prevention on Curriculum & Term Updates

#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Field Allowlist on Document Update |
| Impact | Medium |
| Affected File | `firestore.rules:1006-1085` |
| Test Scenario | Authenticated staff updater submits an update on `/curriculum_courses/{id}` containing `{ code: "HACK-999", program: "phd", updatedAt: request.time }`. |

#### How It Was Fixed
Added `incoming().diff(existing()).affectedKeys().hasOnly([...])` allowlists to `/curriculum_courses/{courseId}`, `/supervision_reports/{reportId}`, and `/academic_terms/{termId}` so identity fields (`program`, `code`, `reportCode`, `termId`) cannot be changed after creation.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Update request arrives at `/curriculum_courses/{courseId}` rule (`firestore.rules:1017`). | Enters `allow update` rule |
| 2 | `incoming().diff(existing()).affectedKeys().hasOnly(['name', 'credits', 'courseType', 'prereq', 'instructor', 'status', 'updatedAt'])` checks mutated keys (`firestore.rules:1025`). | Detects forbidden keys `code` and `program` |
| 3 | Firestore rules engine rejects the write. | **Handled Safely (`PERMISSION_DENIED`)** |

#### Conclusion
**Fix Verified** — Authorized updaters can no longer mutate immutable academic record identifiers after document creation.

---

### 2. Segregation of Duties Enforcement on Financial Tariffs and Course Schedules

#### Summary
| Field | Value |
|---|---|
| Issue Type | Over-Permissive Role Inclusion in Client SoD Guards |
| Impact | Medium |
| Affected File | `src/context/PortalContext.tsx:4466, 4551, 4577, 5892` |
| Test Scenario | User in `PortalRole.Admin` session invokes `imposeFeeAssessment` or `upsertScheduleSection`. |

#### How It Was Fixed
Removed `PortalRole.Admin` from the `allowedRoles` argument passed to `checkPermission` in `upsertFeePolicyItem`, `toggleFeePolicyActive`, `imposeFeeAssessment` (now strictly `[PortalRole.Finance]`), and `upsertScheduleSection` (now `[PortalRole.Department, PortalRole.Coordinator, PortalRole.School]`).

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `imposeFeeAssessment` runs `checkPermission([PortalRole.Finance], 'finance_assess_collect', ...)` (`src/context/PortalContext.tsx:4578`). | Enters RBAC guard |
| 2 | `allowedRoles.includes(PortalRole.Admin)` evaluates to `false` inside `checkPermission` (`src/context/PortalContext.tsx:1697`). | Triggers SoD denial toast & returns `false` |
| 3 | Finance ledger and student invoices remain unmodified. | **Handled Safely** |

#### Conclusion
**Fix Verified** — Admin accounts can no longer execute financial fee impositions or schedule mutations in violation of Segregation of Duties.

---

### 3. Prototype-Polluting Key Stripping on Parsed JSON Governance & Attendance Payloads

#### Summary
| Field | Value |
|---|---|
| Issue Type | Unsafe Object Key Merging on JSON Parse |
| Impact | Medium |
| Affected File | `src/context/PortalContext.tsx:715, 2466, 2734, 3265` |
| Test Scenario | Stored `matrixJson` payload containing a `"__proto__"` or `"constructor"` key arrives in the `rbac_config` or `attendance_sessions` snapshot listener. |

#### How It Was Fixed
Replaced raw `JSON.parse` object casts with `safeParsePlainObject`, which allocates a null-prototype map (`Object.create(null)`), drops `__proto__`, `constructor`, and `prototype` entries, and pairs with `Object.prototype.hasOwnProperty.call` checks.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Snapshot listener passes `data.matrixJson` to `safeParsePlainObject` (`src/context/PortalContext.tsx:2734`). | Enters sanitizer |
| 2 | Loop at `src/context/PortalContext.tsx:720` skips `k === '__proto__' \|\| k === 'constructor' \|\| k === 'prototype'` and copies values onto `Object.create(null)`. | Dangerous keys stripped |
| 3 | Downstream `hasOwnProperty` lookup only reads valid `PortalRole` and `RbacGateId` booleans. | **Handled Safely** |

#### Conclusion
**Fix Verified** — Crafted JSON payloads containing prototype-polluting keys cannot tamper with runtime object prototypes.
