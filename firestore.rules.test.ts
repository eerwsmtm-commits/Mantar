/**
 * Security Rules Specification Verification Matrix for Office Work Tracker
 * Covers all 12 Dirty Dozen attack payloads against DRAFT_firestore.rules / firestore.rules
 */

export interface RuleTestCase {
  name: string;
  collection: string;
  operation: "get" | "list" | "create" | "update" | "delete";
  auth: { uid: string; phone_number?: string; email?: string; email_verified?: boolean } | null;
  payload?: Record<string, unknown>;
  expected: "PERMISSION_DENIED" | "ALLOW";
}

export const DIRTY_DOZEN_CASES: RuleTestCase[] = [
  {
    name: "1. Unauthenticated read on reports",
    collection: "reports",
    operation: "list",
    auth: null,
    expected: "PERMISSION_DENIED",
  },
  {
    name: "2. Self-privilege escalation on user profile create",
    collection: "users/u1",
    operation: "create",
    auth: { uid: "u1", phone_number: "+919876543210" },
    payload: { uid: "u1", section: "EE", role: "admin" },
    expected: "PERMISSION_DENIED",
  },
  {
    name: "3. Shadow ghost field injection on report create",
    collection: "reports/r1",
    operation: "create",
    auth: { uid: "u1", phone_number: "+919876543210" },
    payload: {
      ownerId: "u1",
      entryType: "report",
      section: "DB Section Table 1",
      department: "Accounts",
      workType: "inspection",
      details: "Audit completed",
      status: "pending",
      dateKey: "2026-12-12",
      isApproved: true,
    },
    expected: "PERMISSION_DENIED",
  },
  {
    name: "4. Shadow update trying to mutate ownerId",
    collection: "reports/r1",
    operation: "update",
    auth: { uid: "u1", phone_number: "+919876543210" },
    payload: { ownerId: "u2", status: "in_progress" },
    expected: "PERMISSION_DENIED",
  },
  {
    name: "5. Identity spoofing on report create",
    collection: "reports/r1",
    operation: "create",
    auth: { uid: "u1", phone_number: "+919876543210" },
    payload: { ownerId: "u2", section: "DB Section Table 1", status: "pending" },
    expected: "PERMISSION_DENIED",
  },
  {
    name: "6. Terminal state bypass by non-supervisor",
    collection: "reports/r_completed",
    operation: "update",
    auth: { uid: "u1", phone_number: "+919876543210" },
    payload: { status: "pending" },
    expected: "PERMISSION_DENIED",
  },
  {
    name: "7. Status shortcutting on report create",
    collection: "reports/r1",
    operation: "create",
    auth: { uid: "u1", phone_number: "+919876543210" },
    payload: { ownerId: "u1", section: "DB Section Table 1", status: "completed" },
    expected: "PERMISSION_DENIED",
  },
  {
    name: "8. Resource poisoning with oversized details (>1000 chars)",
    collection: "reports/r1",
    operation: "create",
    auth: { uid: "u1", phone_number: "+919876543210" },
    payload: { ownerId: "u1", details: "a".repeat(1500), status: "pending" },
    expected: "PERMISSION_DENIED",
  },
  {
    name: "9. Client timestamp forgery",
    collection: "reports/r1",
    operation: "create",
    auth: { uid: "u1", phone_number: "+919876543210" },
    payload: { ownerId: "u1", createdAt: "2020-01-01T00:00:00Z", status: "pending" },
    expected: "PERMISSION_DENIED",
  },
  {
    name: "10. PII cross-user read on private info",
    collection: "users/u2/private/info",
    operation: "get",
    auth: { uid: "u1", phone_number: "+919876543210" },
    expected: "PERMISSION_DENIED",
  },
  {
    name: "11. Unauthorized write to section_access",
    collection: "section_access/+919876543210",
    operation: "create",
    auth: { uid: "u1", phone_number: "+919876543210" },
    payload: { phoneNumber: "+919876543210", section: "EE", isSupervisor: true },
    expected: "PERMISSION_DENIED",
  },
  {
    name: "12. Unconstrained list scraping by non-supervisor",
    collection: "reports",
    operation: "list",
    auth: { uid: "u1", phone_number: "+919876543210" },
    expected: "PERMISSION_DENIED",
  },
];
