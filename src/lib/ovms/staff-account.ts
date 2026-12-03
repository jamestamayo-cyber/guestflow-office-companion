import { z } from "zod";
import { isStrongPassword, isValidUsername } from "./validation";

export const staffAccountSchema = z.object({
  name: z.string().trim().min(1).max(100),
  username: z.string().trim().toLowerCase().refine(isValidUsername),
  role: z.enum(["receptionist", "admin"]),
  password: z.string().max(128).refine(isStrongPassword),
});

export type StaffAccountInput = z.input<typeof staffAccountSchema>;
export type StaffAccountResult = { ok: true } | { ok: false; error: string };

export function canProvisionStaff(profile: { role: string; status: string } | null) {
  return profile?.role === "admin" && profile.status === "active";
}