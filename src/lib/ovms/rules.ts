/**
 * Pure business rules and the app's tunable policy constants.
 *
 * "Pure" is deliberate: nothing here touches React, the network or storage, so every rule
 * can be unit-tested in isolation (`rules.test.ts`) and reused by the service layer. If a
 * rule needs data, it is passed in as an argument rather than read from a global.
 */
import { subDays } from "date-fns";
import { compareSync } from "bcryptjs";
import type { Role, StaffUser, Visitor } from "./types";

// The outcome of a sign-in attempt. A discriminated union on `ok`, so callers must handle
// both branches and cannot read `user` after a failure (or an `error` after success).
export type AuthResult = { ok: true; user: StaffUser } | { ok: false; error: string };

/**
 * Checks a username/password pair against a list of accounts.
 *
 * Two deliberate choices: the username is trimmed and compared case-insensitively (people
 * type on phones), while the password is compared exactly; and "no such user" and "wrong
 * password" share one message so the form cannot be used to discover valid usernames.
 *
 * Note: this is the *offline* credential check. Online sign-in goes through Supabase Auth
 * in `officeService.login()`; this function is what makes the two agree on the rules.
 */
export function authenticate(users: StaffUser[], username: string, password: string): AuthResult {
  const user = users.find(
    (candidate) => candidate.username.toLowerCase() === username.trim().toLowerCase(),
  );
  if (!user || !compareSync(password, user.password)) {
    return { ok: false, error: "Invalid username or password. Please try again." };
  }
  if (user.status !== "active") {
    return { ok: false, error: "This account is deactivated. Contact your administrator." };
  }
  return { ok: true, user };
}

// Session policy, all asserted by tests — change them and `rules.test.ts` must change too.
//   IDLE_LIMIT_MS     how long a session survives without activity (15 minutes)
//   IDLE_WARNING_MS   when the "still there?" dialog appears before expiry (1 minute)
//   LOGIN_FAILURE_LIMIT / LOGIN_LOCK_MS   lock the account after N failures for M ms
export const IDLE_LIMIT_MS = 15 * 60 * 1000;
export const IDLE_WARNING_MS = 60 * 1000;
export const LOGIN_FAILURE_LIMIT = 5;
export const LOGIN_LOCK_MS = 60 * 1000;

/**
 * Computes the lockout counter after a failed attempt.
 *
 * `previous` is the stored `{ failures, lockedUntil }`. Once the lock has expired the count
 * restarts at zero, so an old lock cannot permanently shorten a user's allowance. Returns
 * the new counter, with `lockedUntil` set only once the limit is reached.
 */
export function nextLoginFailure(previous: { failures: number; lockedUntil: number }, now: number) {
  const failuresSoFar = isLockExpired(previous, now) ? 0 : previous.failures;
  const failures = failuresSoFar + 1;
  return { failures, lockedUntil: failures >= LOGIN_FAILURE_LIMIT ? now + LOGIN_LOCK_MS : 0 };
}

// An expired lock starts a fresh allowance: otherwise a user who once tripped
// the lockout would carry that count into every future attempt.
function isLockExpired(previous: { lockedUntil: number }, now: number): boolean {
  return previous.lockedUntil !== 0 && previous.lockedUntil <= now;
}

/**
 * Milliseconds left in the idle window, given the last activity timestamp. Zero or less
 * means the session is expired. Used by both the UI timer and the offline cache restore,
 * so a session cannot be "alive" in one place and expired in the other.
 */
export function sessionRemaining(lastActivityAt: string, now: number) {
  return IDLE_LIMIT_MS - (now - new Date(lastActivityAt).getTime());
}

/**
 * The landing page for a role. The return type is a union of the two literal route paths
 * (not `string`), so a typo in `navigate({ to: homeForRole(...) })` fails to compile.
 */
export function homeForRole(role: Role): "/admin" | "/dashboard" {
  return role === "admin" ? "/admin" : "/dashboard";
}

// The admin gate used by the `/admin` layout. UI-level only — the database enforces the
// real boundary with Row Level Security policies (see supabase/manual-setup.sql).
export function canAccessAdmin(role: Role) {
  return role === "admin";
}

// Retention choices for the archiving screen. Each entry carries the string `value` the
// <Select> stores, the human `label`, and the numeric `days` the rule actually uses.
export const RETENTION_PERIODS = [
  { value: "30", label: "Older than 30 days", days: 30 },
  { value: "90", label: "Older than 90 days", days: 90 },
  { value: "180", label: "Older than 6 months", days: 180 },
  { value: "365", label: "Older than 1 year", days: 365 },
] as const;

/**
 * Whether a visitor record may be archived under an N-day retention policy.
 *
 * Only checked-out records qualify — a visitor still inside must never be archived, or the
 * front desk loses the record of someone physically in the building. `now` is injectable so
 * the rule is testable without waiting for real time to pass.
 */
export function isEligibleForArchive(visitor: Visitor, days: number, now = new Date()) {
  const isCheckedOut = visitor.timeOut !== null;
  return !visitor.archived && isCheckedOut && new Date(visitor.timeIn) < subDays(now, days);
}
