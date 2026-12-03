import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const sql = readFileSync(resolve(process.cwd(), "supabase/manual-setup.sql"), "utf8")
  .replace(/--[^\n]*/g, "")
  .replace(/\s+/g, " ");

function policy(name: string) {
  const statement = sql.split(";").find((part) =>
    part.includes(`create policy "${name}" on public.visitors`),
  );
  expect(statement, `Missing visitor policy ${name}`).toBeDefined();
  return statement ?? "";
}

describe("shared visitor permissions in database setup", () => {
  it("lets authenticated receptionists read visitors registered by admins or other staff", () => {
    expect(policy("visitors_read_all_staff")).toMatch(
      /for select to authenticated using \(true\)$/,
    );
    expect(sql).not.toContain('create policy "visitors_read_owner_or_admin"');
  });

  it("lets authenticated receptionists check out visitors registered by admins or other staff", () => {
    expect(policy("visitors_update_staff_or_admin")).toMatch(
      /for update to authenticated using \(true\) with check \(true\)$/,
    );
    expect(sql).not.toContain('create policy "visitors_update_owner_or_admin"');
  });

  it("removes both legacy and current policies before recreating them on reruns", () => {
    for (const name of [
      "visitors_read_owner_or_admin",
      "visitors_read_all_staff",
      "visitors_update_owner_or_admin",
      "visitors_update_staff_or_admin",
    ]) {
      const drop = `drop policy if exists "${name}" on public.visitors;`;
      expect(sql).toContain(drop);
      expect(sql.indexOf(drop)).toBeLessThan(
        sql.indexOf(`create policy "${name.includes("read") ? "visitors_read_all_staff" : "visitors_update_staff_or_admin"}"`),
      );
    }
  });
});