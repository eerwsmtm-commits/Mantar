# Security Specification (`security_spec.md`)

## 1. Data Invariants
1. **Verified & Registered Phone or Gmail Identity Required**: Every read or write requires an authenticated Firebase user (`request.auth != null`) verified via Phone OTP (`request.auth.token.phone_number != null`) or verified `@gmail.com` Google account (`request.auth.token.email_verified == true` and matching `^[a-z0-9._%+\-]+@gmail\.com$`). Accessing `/users` or `/reports` additionally requires the user to be an Admin or registered in `/section_access/{accessId}` by phone number or lowercased `@gmail.com` address, and non-admin `/users/{userId}` profiles are bound to their registered `section`.
2. **Zero Self-Assigned Privileges**: A user creating or updating `/users/{userId}` can ONLY set `role == 'member'` and cannot elevate themselves to `admin` or `supervisor`. Supervisor privileges come solely from `/admins/{uid}`, bootstrapped admin email (`eerwsmtm@gmail.com` with `email_verified == true`), or an admin-created `/section_access/{accessId}` record with `isSupervisor == true`.
3. **PII Isolation**: Phone numbers and email addresses are stored exclusively in `/users/{userId}/private/info` (owner or admin read/write only) and `/section_access/{accessId}` (self-get by matching verified `phone_number` or lowercased `email`, or admin read/write only). Public-safe `/users/{userId}` contains zero PII.
4. **Concerned-Section & Sub-Division Isolation on `/reports/{reportId}`**: Every read (`get`, `list`), create, update, and delete on `/reports/{reportId}` is strictly bound to the authenticated user's concerned section(s) from `/section_access/{accessId}`:
   - **Standard Section / Desk Logins (`isSupervisor == false` or single-desk sections)**: Can ONLY list, read, create, update (non-completed items), and delete (own-created items) strictly within their single assigned `section`. Even if a user originally created an entry, once moved to another section they can no longer access it.
   - **Sub-Division DEE Supervisors (`DEE Machilipatnam`, `DEE Avanigadda`, `DEE Gudiwada`, `DEE Gannavaram`, `DEE Penamaluru` with `isSupervisor == true`)**: Can ONLY list, read, create, update, reassign, and delete within their own DEE desk and their concerned AEE sections.
   - **Division Supervisors / Admins (`EE`, `DAO`, `Special DEE`, `DEE QA&QC`, `D RWS&S E T1..T3 / A1..A2` with `isSupervisor == true`, or `/admins/{uid}` / `eerwsmtm@gmail.com`)**: Division-wide oversight across all sections.
   On create, `ownerId == request.auth.uid`, `entryType` is validated, `status` must start as `'pending'`, and `createdAt == request.time`. On update, `ownerId`, `entryType`, and `createdAt` are immutable.
5. **Terminal State Locking**: Once an entry reaches `status == 'completed'`, non-supervisor section members cannot modify it; only an authorized division supervisor or the concerned sub-division DEE supervisor can correct a completed entry.
6. **Strict Schema & Bounds**: Every document write validates `keys().hasAll(...)` and `keys().hasOnly(...)`, path ID regexes (`isValidId` / `isValidAccessId`), enum allowlists for `entryType`, `section`, `workType`, and `status`, and explicit string `.size()` limits (including `fileNumber <= 60` and optional `YYYY-MM-DD` strings `<= 10` for `workRecordedDate`, `workCheckMeasuredDate`, and `qaQcDate`).

## 2. The "Dirty Dozen" Attack Payloads
1. **Unauthenticated Read/Write**: Read `/reports` or create `/reports/r1` with `auth == null` -> `PERMISSION_DENIED`.
2. **Self-Privilege Escalation on Profile Create**: Create `/users/u1` with `{ uid: 'u1', role: 'admin', section: 'EE', ... }` -> `PERMISSION_DENIED`.
3. **Shadow Ghost Field Injection on Create**: Create `/reports/r1` including `{ ..., isApproved: true }` -> `PERMISSION_DENIED`.
4. **Shadow Update on Status Change**: Update `/reports/r1` modifying `['status', 'ownerId']` -> `PERMISSION_DENIED`.
5. **Identity Spoofing on Report Create**: Authenticated as `u1`, create `/reports/r1` with `ownerId: 'u2'` -> `PERMISSION_DENIED`.
6. **Terminal State Bypass**: Authenticated as non-supervisor `u1`, update `/reports/r1` (currently `status == 'completed'`) back to `pending` -> `PERMISSION_DENIED`.
7. **Status Shortcutting on Create**: Create `/reports/r1` with `status: 'completed'` -> `PERMISSION_DENIED`.
8. **Resource Poisoning / Oversized String**: Create `/reports/r1` with `details` > 1000 chars or document ID > 128 chars or invalid chars -> `PERMISSION_DENIED`.
9. **Client Timestamp Forgery**: Create `/reports/r1` with `createdAt` != `request.time` -> `PERMISSION_DENIED`.
10. **PII Cross-User Read**: Authenticated as `u1`, read `/users/u2/private/info` -> `PERMISSION_DENIED`.
11. **Unauthorized Section Access Write**: Authenticated as non-admin `u1`, create `/section_access/+919876543210` with `isSupervisor: true` -> `PERMISSION_DENIED`.
12. **Cross-Section Read/Write/Reassignment Scraping**: `AEE Pedana` queries `/reports` for `AEE Gudiwada` or creates a report for `DAO`, or `DEE Machilipatnam` reads/reassigns `AEE Gudiwada` reports -> `PERMISSION_DENIED`.
