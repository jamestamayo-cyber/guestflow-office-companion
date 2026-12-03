import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { canProvisionStaff, staffAccountSchema, type StaffAccountInput, type StaffAccountResult } from "./staff-account";

// Load the privileged client only after a fresh, RLS-scoped administrator check.
export async function provisionStaffAccount(
  caller: SupabaseClient<Database>,
  userId: string,
  input: StaffAccountInput,
  loadAdmin: () => Promise<SupabaseClient<Database>>,
): Promise<StaffAccountResult> {
  const { data: actor, error: actorError } = await caller
    .from("profiles").select("name, role, status").eq("id", userId).maybeSingle();
  if (actorError || !canProvisionStaff(actor)) {
    return { ok: false, error: "Only active administrators can add staff accounts." };
  }
  const parsed = staffAccountSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Please enter valid account details and a strong password." };
  }
  if (!actor) return { ok: false, error: "Your staff profile could not be verified." };
  const data = parsed.data;
  const { data: existing, error: lookupError } = await caller
    .from("profiles").select("id").eq("username", data.username).maybeSingle();
  if (lookupError) return { ok: false, error: "Could not check username availability. Please retry." };
  if (existing) return { ok: false, error: "That username is already taken." };

  const admin = await loadAdmin();
  const email = `${data.username}@guestflow.local`;
  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email,
    password: data.password,
    email_confirm: true,
    user_metadata: { name: data.name, username: data.username },
  });
  if (createError || !created.user) {
    const duplicate = createError?.code === "email_exists" || createError?.code === "user_already_exists";
    return { ok: false, error: duplicate ? "That username is already taken." : "Could not create the staff account. Please retry." };
  }
  const id = created.user.id;
  try {
    // The Auth trigger creates the profile. Upsert also supports older installations
    // without that trigger; assigning roles here never trusts user-editable metadata.
    const { error: profileError } = await admin.from("profiles").upsert({
      id, email, name: data.name, username: data.username,
      role: data.role === "admin" ? "admin" : "user", status: "active",
    }, { onConflict: "id" });
    if (profileError) throw new Error("Profile creation failed");
    const { error: logError } = await admin.from("activity_logs").insert({
      id: `LOG-${crypto.randomUUID()}`,
      timestamp: new Date().toISOString(),
      user_id: userId,
      user_name: actor.name,
      action: "Added staff",
      record_id: id,
      details: `${data.name}, @${data.username}, ${data.role}`,
    });
    if (logError) throw new Error("Audit creation failed");
    return { ok: true };
  } catch {
    // Compensate for a partial Auth/profile/audit failure, rather than leave a
    // working but unlogged account. Deleting Auth cascades to its profile.
    const { error: cleanupError } = await admin.auth.admin.deleteUser(id);
    if (cleanupError) {
      console.error("Staff provisioning cleanup failed for account", id);
      return { ok: false, error: "Account setup was incomplete. Ask an administrator to review the account before retrying." };
    }
    return { ok: false, error: "Account setup could not be completed. No account was kept; please retry." };
  }
}