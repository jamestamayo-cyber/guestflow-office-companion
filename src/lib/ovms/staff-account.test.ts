import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { provisionStaffAccount, resetStaffAccountPassword } from "./staff-account.server";
import type { StaffAccountInput } from "./staff-account";
import { isStrongPassword } from "./validation";

const input: StaffAccountInput = {
  name: "Carla Domingo",
  username: "cdomingo",
  role: "receptionist",
  password: "Staff@2026",
};

let actor: { name: string; role: string; status: string } | null;
let target: { name: string } | null;
let duplicate: boolean;
let profileError: { message: string } | null;
let logError: { message: string } | null;
let writtenProfile: unknown;
let writtenLog: unknown;
const createUser = vi.fn();
const deleteUser = vi.fn();
const updateUserById = vi.fn();
const caller = {
  from: () => ({
    select: () => ({
      eq: (column: string, value: string) => ({
        maybeSingle: async () => ({
          data:
            column === "id"
              ? value === "target-id"
                ? target
                : actor
              : duplicate
                ? { id: "existing" }
                : null,
          error: null,
        }),
      }),
    }),
  }),
} as unknown as SupabaseClient<Database>;
const admin = {
  auth: { admin: { createUser, deleteUser, updateUserById } },
  from: (table: string) => ({
    upsert: async (profile: unknown) => {
      writtenProfile = profile;
      return { error: profileError };
    },
    insert: async (log: unknown) => {
      if (table !== "activity_logs") throw new Error("Unexpected table");
      writtenLog = log;
      return { error: logError };
    },
  }),
} as unknown as SupabaseClient<Database>;
const loadAdmin = vi.fn(async () => admin);

beforeEach(() => {
  vi.clearAllMocks();
  actor = { name: "Ramon Villanueva", role: "admin", status: "active" };
  target = { name: "Carla Domingo" };
  duplicate = false;
  profileError = null;
  logError = null;
  writtenProfile = undefined;
  writtenLog = undefined;
  createUser.mockResolvedValue({ data: { user: { id: "new-staff" } }, error: null });
  deleteUser.mockResolvedValue({ error: null });
  updateUserById.mockResolvedValue({ error: null });
});

describe("staff account provisioning", () => {
  it("creates confirmed receptionist credentials and the matching active profile", async () => {
    expect(await provisionStaffAccount(caller, "admin-id", input, loadAdmin)).toEqual({ ok: true });
    expect(createUser).toHaveBeenCalledWith({
      email: "cdomingo@guestflow.local",
      password: "Staff@2026",
      email_confirm: true,
      user_metadata: { name: "Carla Domingo", username: "cdomingo" },
    });
    expect(writtenProfile).toMatchObject({
      id: "new-staff",
      role: "user",
      status: "active",
      username: "cdomingo",
    });
  });
  it("records the administrator and account ID without the password", async () => {
    await provisionStaffAccount(caller, "admin-id", input, loadAdmin);
    expect(writtenLog).toMatchObject({
      action: "Added staff",
      user_id: "admin-id",
      user_name: "Ramon Villanueva",
      record_id: "new-staff",
    });
    expect(JSON.stringify(writtenLog)).not.toContain("Staff@2026");
    expect(JSON.stringify(writtenProfile)).not.toContain("Staff@2026");
  });
  it("assigns the requested administrator role outside user-editable metadata", async () => {
    await provisionStaffAccount(caller, "admin-id", { ...input, role: "admin" }, loadAdmin);
    expect(writtenProfile).toMatchObject({ role: "admin" });
    expect(createUser.mock.calls[0]?.[0].user_metadata).not.toHaveProperty("role");
  });
  it("rejects receptionists before loading the privileged client", async () => {
    actor = { name: "Maria Santos", role: "user", status: "active" };
    expect((await provisionStaffAccount(caller, "staff-id", input, loadAdmin)).ok).toBe(false);
    expect(loadAdmin).not.toHaveBeenCalled();
  });
  it("rejects inactive administrators before loading the privileged client", async () => {
    actor = { name: "Ramon Villanueva", role: "admin", status: "inactive" };
    expect((await provisionStaffAccount(caller, "admin-id", input, loadAdmin)).ok).toBe(false);
    expect(loadAdmin).not.toHaveBeenCalled();
  });
  it("rejects accounts with no staff profile", async () => {
    actor = null;
    expect((await provisionStaffAccount(caller, "unknown-id", input, loadAdmin)).ok).toBe(false);
    expect(loadAdmin).not.toHaveBeenCalled();
  });
  it("validates passwords on the server before account creation", async () => {
    expect(
      (await provisionStaffAccount(caller, "admin-id", { ...input, password: "weak" }, loadAdmin))
        .ok,
    ).toBe(false);
    expect(createUser).not.toHaveBeenCalled();
  });
  it("normalizes names and usernames to match username sign-in", async () => {
    await provisionStaffAccount(
      caller,
      "admin-id",
      { ...input, name: " Carla Domingo ", username: " CDomingo " },
      loadAdmin,
    );
    expect(writtenProfile).toMatchObject({
      name: "Carla Domingo",
      username: "cdomingo",
      email: "cdomingo@guestflow.local",
    });
  });
  it("does not create duplicate usernames", async () => {
    duplicate = true;
    expect(await provisionStaffAccount(caller, "admin-id", input, loadAdmin)).toEqual({
      ok: false,
      error: "That username is already taken.",
    });
    expect(createUser).not.toHaveBeenCalled();
  });
  it("handles an Auth duplicate race without changing another account", async () => {
    createUser.mockResolvedValue({ data: { user: null }, error: { code: "email_exists" } });
    expect(await provisionStaffAccount(caller, "admin-id", input, loadAdmin)).toEqual({
      ok: false,
      error: "That username is already taken.",
    });
    expect(writtenProfile).toBeUndefined();
    expect(deleteUser).not.toHaveBeenCalled();
  });
  it("removes the new Auth account if profile setup fails", async () => {
    profileError = { message: "Unavailable" };
    expect((await provisionStaffAccount(caller, "admin-id", input, loadAdmin)).ok).toBe(false);
    expect(deleteUser).toHaveBeenCalledWith("new-staff");
    expect(writtenLog).toBeUndefined();
  });
  it("removes the new Auth account if its audit entry cannot be saved", async () => {
    logError = { message: "Unavailable" };
    expect((await provisionStaffAccount(caller, "admin-id", input, loadAdmin)).ok).toBe(false);
    expect(deleteUser).toHaveBeenCalledWith("new-staff");
  });
});

describe("staff account password reset", () => {
  it("allows only active administrators to reset a password", async () => {
    actor = { name: "Maria Santos", role: "user", status: "active" };
    expect(
      await resetStaffAccountPassword(caller, "staff-id", "target-id", loadAdmin),
    ).toMatchObject({ ok: false });
    expect(loadAdmin).not.toHaveBeenCalled();

    actor = { name: "Ramon Villanueva", role: "admin", status: "inactive" };
    expect(
      await resetStaffAccountPassword(caller, "admin-id", "target-id", loadAdmin),
    ).toMatchObject({ ok: false });
    expect(loadAdmin).not.toHaveBeenCalled();
  });

  it("updates the target Auth password with a strong generated password", async () => {
    const result = await resetStaffAccountPassword(caller, "admin-id", "target-id", loadAdmin);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(isStrongPassword(result.password)).toBe(true);
    expect(updateUserById).toHaveBeenCalledWith("target-id", { password: result.password });
  });

  it("writes an audit entry without exposing the temporary password", async () => {
    const result = await resetStaffAccountPassword(caller, "admin-id", "target-id", loadAdmin);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(writtenLog).toMatchObject({
      user_id: "admin-id",
      user_name: "Ramon Villanueva",
      action: "Reset password",
      record_id: "target-id",
      details: "Carla Domingo — temporary password issued",
    });
    expect(JSON.stringify(writtenLog)).not.toContain(result.password);
  });
});
