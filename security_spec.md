# Security Specification (`security_spec.md`)

## 1. Data Invariants
1. **Verified & Registered Identity Required**: Every read or write requires an authenticated Firebase user (`request.auth != null`) verified via Phone OTP (`request.auth.token.phone_number != null`) or verified Google email (`request.auth.token.email_verified == true`). Accessing `/users` or `/reports` additionally requires the user to be an Admin or registered in `/section_access/{accessId}` by phone number or lowercased email.
2. **Zero Self-Assigned Privileges**: A user creating or updating `/users/{userId}` can ONLY set `role == 'member'` and cannot elevate themselves to `admin` or `supervisor`. Supervisor privileges come solely from `/admins/{uid}`, bootstrapped admin email (`eerwsmtm@gmail.com` with `email_verified == true`), or an admin-created `/section_access/{accessId}` record with `isSupervisor == true`.
3. **PII Isolation**: Phone numbers and email addresses are stored exclusively in `/users/{userId}/private/info` (owner or admin read/write only) and `/section_access/{accessId}` (self-get by matching verified `phone_number` or lowercased `email`, or admin read/write only). Public-safe `/users/{userId}` contains zero PII.
4. **Entry Ownership & Immutability**: On `/reports/{reportId}` creation, `ownerId` must equal `request.auth.uid`, `entryType` must be `'report'`, `'file'`, `'mb'`, `'eoat'`, `'letter'`, `'estimate'`, `'nomination'`, `'tender'`, `'court'`, `'rti'`, or `'grievance'`, `status` must start as `'pending'`, and `createdAt == request.time`. On update, `ownerId`, `section`, `entryType`, and `createdAt` are immutable.
5. **Terminal State Locking**: Once an entry reaches `status == 'completed'`, non-supervisor owners cannot modify it; only `isSupervisorAccess()` (Admin / authorized officers such as DEE, DAO, EE, D RWS&S E T1–T3 / A1–A2) can correct a completed entry.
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
12. **Blanket Collection Scraping**: Non-supervisor `u1` executes unconstrained `list` on `/reports` without `where('ownerId', '==', 'u1')` -> `PERMISSION_DENIED`.
