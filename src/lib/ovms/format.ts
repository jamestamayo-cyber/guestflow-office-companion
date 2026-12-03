/**
 * Presentation helpers: the single place that decides how a phone number, date, duration,
 * status badge or avatar initials is rendered.
 *
 * Centralising these is what keeps the dashboard, the tables and the CSV/PDF exports
 * consistent — they all format through the same functions. Everything here is pure, so it
 * is safe to call during render and trivial to unit-test.
 *
 * Phone handling has two halves: `toLocalPhone` normalises to the canonical 09XXXXXXXXX
 * form (used before saving), and `formatPhone` / `maskContact` present it — the latter
 * hiding most digits for privacy.
 */
import { differenceInMinutes, format } from "date-fns";
import type { Visitor, VisitorStatus } from "./types";

// Strips every non-digit character. Doing this first lets every phone helper below ignore
// the spaces, dashes and plus signs people actually type.
export function digitsOnly(value: string) {
  return value.replace(/\D/g, "");
}

/** Converts +63 / 63 prefixes to the local 09XXXXXXXXX form. */

/**
 * Normalises +63…/63… numbers to the local 09XXXXXXXXX form, which is the form the app
 * stores and compares. The length test on the branch prevents mangling an 11-digit local
 * number that merely happens to start with 63.
 */
export function toLocalPhone(value: string) {
  const d = digitsOnly(value);
  if (d.startsWith("63") && d.length === 12) return `0${d.slice(2)}`;
  return d;
}

/**
 * Groups a number as 0917 123 4567 for tables and detail views. If the value does not
 * normalise to exactly 11 digits it is returned unchanged — showing the raw data beats
 * showing a broken grouping.
 */
export function formatPhone(value: string) {
  const d = toLocalPhone(value);
  if (d.length !== 11) return value;
  return `${d.slice(0, 4)} ${d.slice(4, 7)} ${d.slice(7)}`;
}

/** Shows only the network prefix and the last 3 digits, e.g. "0917 •••• 567". */

/**
 * Masks a number as "0917 •••• 567": enough to recognise a visitor, not enough to call
 * them. Numbers too short to mask sensibly return bullets only, so nothing leaks.
 */
export function maskContact(value: string) {
  const d = toLocalPhone(value);
  if (d.length < 7) return "••••••";
  return `${d.slice(0, 4)} •••• ${d.slice(-3)}`;
}

/**
 * Derives the badge label from stored fields rather than storing it. `Archived` wins over
 * `Checked out` because that is the state an administrator needs to see. One stored truth
 * (`timeOut`, `archived`), one derived label — they cannot disagree.
 */
export function visitorStatus(v: Visitor): VisitorStatus {
  if (v.archived) return "Archived";
  return v.timeOut ? "Checked out" : "Inside";
}

// Date/time renderings used across the app. These read the device's timezone (the data is
// stored as UTC ISO strings), which is the right choice for a single-office logbook — see
// the notes in docs/PROJECT.md.
export const fmtTime = (iso: string) => format(new Date(iso), "h:mm a");
export const fmtDate = (iso: string) => format(new Date(iso), "MMM d, yyyy");
export const fmtDateTime = (iso: string) => format(new Date(iso), "MMM d, yyyy · h:mm a");
export const fmtStamp = (iso: string) => format(new Date(iso), "yyyy-MM-dd HH:mm:ss");

/**
 * Human duration of a visit: "45m" under an hour, "2h 15m" above. Pass `toIso = null` for
 * a visitor still inside and the gap is measured to `now` instead. Negative values are
 * clamped to 0m — a time-out before its time-in would otherwise render as nonsense.
 */
export function fmtDuration(fromIso: string, toIso: string | null, now = new Date()) {
  const mins = differenceInMinutes(toIso ? new Date(toIso) : now, new Date(fromIso));
  if (mins < 60) return `${Math.max(mins, 0)}m`;
  return `${Math.floor(mins / 60)}h ${mins % 60}m`;
}

// Up to two uppercase initials for an avatar circle ("Maria Santos" → "MS"). Splitting on
// whitespace, dropping empties and slicing to two words keeps multi-word names tidy.
export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
}

/**
 * A precise "time inside" counter (h m s) for visitors still in the building. Unlike
 * `fmtDuration` this includes seconds, because the register screen shows a live clock that
 * ticks every second.
 */
export function fmtTimeInside(timeIn: string, now = new Date()) {
  const seconds = Math.max(0, Math.floor((now.getTime() - new Date(timeIn).getTime()) / 1000));
  return `${Math.floor(seconds / 3600)}h ${String(Math.floor(seconds / 60) % 60).padStart(2, "0")}m ${String(seconds % 60).padStart(2, "0")}s`;
}
