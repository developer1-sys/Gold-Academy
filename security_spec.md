# Firestore Security Specification — Libyan Academy Regulation 501 Portal

## Data Invariants
1. **Default Deny**: All unmatched paths in Firestore are explicitly denied (`allow read, write: if false`).
2. **Identity & Immutability**: Every user-scoped document stores `ownerId == request.auth.uid`, validated on create, and `ownerId` + `createdAt` remain immutable on update.
3. **Temporal Integrity**: `createdAt` must equal `request.time` on creation, and `updatedAt` must equal `request.time` on updates.
4. **PII Isolation**: Emails and national IDs live exclusively in `/users/{userId}/private/{docId}` readable only by the owner or verified bootstrap/admin governance accounts.
5. **Immutable Audit Trail**: `/audit_logs/{logId}` prohibits all client updates and deletes (`allow update, delete: if false`), and records `actorUid` + `actorRole` alongside `actor`.
6. **Verified Auth Only**: All writes require `request.auth != null && request.auth.token.email_verified == true`.
7. **Strict Keys & Size Bounds**: Every create validates `hasAll` + `hasOnly` allowed keys; every update validates `affectedKeys().hasOnly(...)`; every string and list has explicit `.size()` bounds.
8. **Separation of Duties & Role Immutability**:
   - Non-admin users initialize `/users/{uid}` strictly with `portalRole == 'student'` and `active == true`, and cannot self-modify `portalRole` or `active`.
   - Students cannot mark `/invoices/{id}.status == 'paid'` or `/enrollments/{id}.tuitionPaid == true` or `/enrollments/{id}.renewalStatus == 'renewed'` (when `tuitionPaid == false`) directly; students may only submit a transfer reference transitioning an unpaid invoice to `'pending_transfer'`, while only verified `finance` officers (`portalRole == 'finance'`) can mark invoices `'paid'`.
   - Grades (`/student_grades`) may only be created/updated by verified `professor` or `admin` roles; alumni certificates (`/alumni_certificates`) and academic terms (`/academic_terms`) are restricted to `registrar` / `admin`.
   - Academic actions (`/academic_actions`) allow students to create only `'pending'` or `'submitted'` requests (without `decisionNote`/`reviewedBy`), allow `department` to update review state up to `'under_review'`, and restrict `'approved'`/`'rejected'` finalization to `study_exams` or `admin`.
   - Electronic requests (`/electronic_requests`) allow students to create `'pending'` requests only; transitioning to `'ready'`/`'approved'` requires `registrar`, `department`, `finance`, or `admin`.
   - Academic decisions (`/academic_decisions`), faculty records (`/faculty_records`), curriculum courses (`/curriculum_courses`), and supervision reports (`/supervision_reports`) prohibit student writes, enforce staff roles (`isStaffRole()` / role gates including `faculty_affairs`), and enforce `affectedKeys().hasOnly(...)` immutability on update.
   - `/smart_cards/{cardId}` restricts card creation to `registrar`, `department`, `faculty_affairs` (faculty cards only), or `admin`, restricts holders to rotating their own QR token/version while `status == 'active'`, and allows `registrar`, `study_exams`, `department`, `finance`, `faculty_affairs` (faculty cards only), or `admin` to update card status.
   - `/attendance_sessions/{sessionId}` restricts read/create/update to verified `professor`, `department`, or `admin` roles, validates count consistency (`presentCount + absentCount + excusedCount == totalStudents`), bounds `entriesJson` to `<= 16000` chars, and keeps course/group identifiers (`sectionId`, `courseCode`, `groupCode`, `sessionCode`) immutable on update.
   - All `get` and `list` rules require `isVerified()`, and query `allow list` rules remain strictly O(1) without calling `get()` or `exists()`.

## Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Shadow Field Injection on Profile Create**: `{ ownerId: uid, displayName: "Ali", portalRole: "student", universityCode: "LA-1", isAdmin: true, createdAt: serverTimestamp, updatedAt: serverTimestamp }` -> Denied by `keys().hasOnly(...)`.
2. **Owner Spoofing on Request Create**: `{ ownerId: "other-uid", requestCode: "REQ-1", title: "Test", department: "Reg", status: "pending", statusLabel: "Pending", createdAt: serverTimestamp, updatedAt: serverTimestamp }` -> Denied by `ownerId == request.auth.uid`.
3. **Unverified Email Access/Write**: Signed-in user with `email_verified: false` attempting `electronic_requests` read or create -> Denied by `isVerified()`.
4. **Oversized Document ID Poisoning**: Document ID > 128 chars or containing spaces/slashes (`../hack`) -> Denied by `isValidId()`.
5. **Oversized String DoS**: `title` > 200 characters in `electronic_requests` -> Denied by `.size() <= 200`.
6. **Client Timestamp Forgery**: `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time` -> Denied by `incoming().createdAt == request.time`.
7. **Student Self-Payment / Terminal Bypass on Invoice**: Student attempting to mutate `/invoices/{id}` directly to `status == 'paid'` or mutate an already `paid` invoice -> Denied by `hasRole('finance')` requirement for `'paid'` and `existing().status != 'paid'`.
8. **Audit Log Tampering**: Owner or Admin attempting `update` or `delete` on `/audit_logs/{logId}` -> Denied by `allow update, delete: if false`.
9. **PII Scraping Across Users**: User A calling `get` on `/users/userB/private/profile` -> Denied by `isOwner(userId) || isAdmin()`.
10. **Blanket List Query Scraping**: Client listing `/electronic_requests` without `where('ownerId', '==', uid)` -> Denied by `resource.data.ownerId == request.auth.uid || isBootstrapAdmin()`.
11. **Student Grade / Certificate / Approval Forgery**: Authenticated student writing `/student_grades/{id}`, `/alumni_certificates/{id}`, `/academic_decisions/{id}`, or updating `/academic_actions/{id}` / `/electronic_requests/{id}` to `status: 'approved'` -> Denied by staff role gates (`hasRole('professor')`, `hasRole('registrar')`, `hasRole('study_exams')`, `isStaffRole()`).
12. **Smart Card Status Forgery / Unprivileged RBAC Write**: Student attempting to create `/smart_cards/{id}` or reactivate their own `suspended` card or non-admin attempting to write `/rbac_config/default_matrix` -> Denied by role check on create/status and `isAdmin()` on `rbac_config`.

