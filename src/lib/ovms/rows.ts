/**
 * The database boundary: the exact snake_case shapes Postgres returns, plus the
 * one-way mappers that turn them into the app's camelCase types.
 *
 * Kept apart from `services/ovms.ts` so a schema change has one obvious home, and so
 * the mappers stay pure and easy to reason about without the offline machinery
 * around them.
 */
import type { ActivityLog, LogAction, StaffUser, Visitor } from "./types";

// Row types — the exact snake_case shapes returned by Postgres.

export type ProfileRow = {
  id: string;
  email: string;
  username: string;
  name: string;
  role: "user" | "admin";
  status: "active" | "inactive";
  created_at: string;
  last_login_at: string | null;
};
export type VisitorRow = {
  id: string;
  full_name: string;
  contact: string;
  purpose: string;
  host: string;
  time_in: string;
  time_out: string | null;
  archived: boolean;
  archived_at: string | null;
  registered_by: string | null;
};
export type ActivityRow = {
  id: string;
  timestamp: string;
  user_id: string | null;
  user_name: string;
  action: string;
  record_id: string | null;
  details: string | null;
  reason: string | null;
  changes: unknown;
};

// Runtime allow-list of audit actions. Rows arriving from the database are checked
// against it in `mapActivityRow()`, so an unexpected action string fails loudly instead of
// silently widening the app's `LogAction` union at runtime.
export const AUDIT_ACTIONS = new Set<LogAction>([
  "Login",
  "Logout",
  "Session expired",
  "Registered visitor",
  "Checked-out visitor",
  "Edited visitor",
  "Archived record",
  "Restored record",
  "Added staff",
  "Edited staff",
  "Deactivated staff",
  "Activated staff",
  "Reset password",
  "Exported report",
]);

/**
 * Maps a `profiles` row to a `StaffUser`. `password` is always empty — the browser never
 * receives password material from the database (only the local bcrypt hash for offline
 * sign-in, handled separately).
 */
export function mapProfileRow(row: ProfileRow): StaffUser {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    username: row.username,
    password: "",
    role: row.role === "admin" ? "admin" : "receptionist",
    status: row.status,
    createdAt: row.created_at,
    ...(row.last_login_at ? { lastLoginAt: row.last_login_at } : {}),
  };
}

// Maps a `visitors` row to the app's camelCase `Visitor`, defaulting `registeredBy`.
export function mapVisitorRow(row: VisitorRow): Visitor {
  return {
    id: row.id,
    fullName: row.full_name,
    contact: row.contact,
    purpose: row.purpose,
    host: row.host,
    timeIn: row.time_in,
    timeOut: row.time_out,
    archived: row.archived,
    ...(row.archived_at ? { archivedAt: row.archived_at } : {}),
    registeredBy: row.registered_by ?? "system",
  };
}

/**
 * Defensively parses an audit row's `changes` jsonb into the app's typed diff array.
 * Unknown shapes are dropped rather than trusted, so a hand-edited database cannot crash
 * the log screen.
 */
function mapChanges(value: unknown): ActivityLog["changes"] {
  if (!Array.isArray(value)) return undefined;
  return value.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const change = item as Record<string, unknown>;
    if (typeof change["field"] !== "string") return [];
    return [
      {
        field: change["field"],
        oldValue: String(change["oldValue"] ?? ""),
        newValue: String(change["newValue"] ?? ""),
      },
    ];
  });
}

/**
 * Maps an `activity_logs` row, rejecting any action that is not in the `LogAction`
 * allow-list — the guard that keeps the union honest at runtime.
 */
export function mapActivityRow(row: ActivityRow): ActivityLog {
  if (!AUDIT_ACTIONS.has(row.action as LogAction)) {
    throw new Error(`Activity log ${row.id} has an unsupported action: ${row.action}`);
  }
  const changes = mapChanges(row.changes);
  return {
    id: row.id,
    timestamp: row.timestamp,
    userId: row.user_id ?? "system",
    userName: row.user_name,
    action: row.action as LogAction,
    ...(row.record_id ? { recordId: row.record_id } : {}),
    ...(row.details ? { details: row.details } : {}),
    ...(row.reason ? { reason: row.reason } : {}),
    ...(changes ? { changes } : {}),
  };
}
