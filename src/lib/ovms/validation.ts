/**
 * Form validation for the visitor form, plus the username/password rules used when
 * creating staff accounts.
 *
 * Every function is pure and returns either a boolean or a field→message map. The map
 * approach (`validateVisitor`) is what lets the form show an error under the right input
 * and validate as the user types. The same rules are reused by the register screen, the
 * edit dialog and the staff form, so a phone number is judged identically everywhere.
 */
import { toLocalPhone } from "./format";

/**
 * Is this a plausible Philippine mobile number? Accepts 09XXXXXXXXX and +63/63 forms, and
 * tolerates the spaces and dashes people type when reading a number off a form. Stripping
 * punctuation first keeps the pattern (and the error message) simple.
 */
export function isValidPhone(value: string) {
  const compact = value.replace(/[\s-]/g, "");
  if (!/^(\+?63|0)9\d{9}$/.test(compact)) return false;
  // The pattern also accepts +63…/63…, so the local form must still end up as
  // a complete 11-digit 09XXXXXXXXX number.
  return toLocalPhone(compact).length === 11;
}

export interface VisitorInput {
  fullName: string;
  contact: string;
  purpose: string;
  purposeOther: string;
  host: string;
}

export type VisitorErrors = Partial<Record<keyof VisitorInput, string>>;

/**
 * Checks the whole visitor form and returns one message per invalid field; `{}` means valid.
 *
 * Design notes: it never throws and never mutates `input` (the caller holds the same object
 * in React state), it reports *all* problems at once rather than stopping at the first, and
 * the `if / else if` chains keep exactly one message per field — the most relevant one.
 */
export function validateVisitor(input: VisitorInput): VisitorErrors {
  const errors: VisitorErrors = {};
  const name = input.fullName.trim();
  if (!name) errors.fullName = "Full name is required.";
  else if (name.length < 3) errors.fullName = "Enter the visitor's full name.";
  else if (!/^[\p{L} .'-]+$/u.test(name))
    errors.fullName = "Use letters, spaces, periods or hyphens only.";

  if (!input.contact.trim()) errors.contact = "Contact number is required.";
  else if (!isValidPhone(input.contact))
    errors.contact = "Use a valid mobile number, e.g. 0917 123 4567 or +63 917 123 4567.";

  if (!input.purpose) errors.purpose = "Select the purpose of visit.";
  else if (input.purpose === "Other" && !input.purposeOther.trim())
    errors.purposeOther = "Please specify the purpose.";

  if (!input.host.trim()) errors.host = "Person or department to visit is required.";
  return errors;
}

// The password policy as data: each rule pairs a stable `id`, the `label` shown to the
// user, and the `test` that enforces it. Because the UI renders this same array, the
// checklist on screen can never drift from what is actually enforced.
export const PASSWORD_RULES = [
  {
    id: "length",
    label: "At least 8 characters",
    test: (password: string) => password.length >= 8,
  },
  {
    id: "upper",
    label: "One uppercase letter",
    test: (password: string) => /[A-Z]/.test(password),
  },
  {
    id: "lower",
    label: "One lowercase letter",
    test: (password: string) => /[a-z]/.test(password),
  },
  { id: "number", label: "One number", test: (password: string) => /\d/.test(password) },
  {
    id: "symbol",
    label: "One symbol (e.g. ! @ # $)",
    test: (password: string) => /[^A-Za-z0-9]/.test(password),
  },
] as const;

// Aggregate gate: true only when every PASSWORD_RULES test passes. `every` short-circuits,
// so adding a rule automatically tightens this too — there is no second list to update.
export function isStrongPassword(password: string) {
  return PASSWORD_RULES.every((rule) => rule.test(password));
}

/**
 * Username format: 3–20 characters, starting with a lowercase letter, then lowercase
 * letters, digits, dots or underscores. Callers must lowercase the input first — usernames
 * are always stored lowercase, so allowing mixed case would invite near-duplicate accounts.
 */
export function isValidUsername(username: string) {
  return /^[a-z][a-z0-9._]{2,19}$/.test(username);
}
