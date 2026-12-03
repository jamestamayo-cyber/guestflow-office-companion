import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { StaffAccountInput } from "./staff-account";
import { provisionStaffAccount, resetStaffAccountPassword } from "./staff-account.server";

export const createStaffAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: StaffAccountInput) => input)
  .handler(async ({ data, context }) => {
    try {
      return await provisionStaffAccount(context.supabase, context.userId, data, async () => {
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        return supabaseAdmin;
      });
    } catch {
      return {
        ok: false as const,
        error: "Staff accounts could not be created right now. Please retry.",
      };
    }
  });

export const resetStaffAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { targetUserId: string }) => input)
  .handler(async ({ data, context }) => {
    try {
      return await resetStaffAccountPassword(
        context.supabase,
        context.userId,
        data.targetUserId,
        async () => {
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          return supabaseAdmin;
        },
      );
    } catch {
      return {
        ok: false as const,
        error: "Staff passwords could not be reset right now. Please retry.",
      };
    }
  });
