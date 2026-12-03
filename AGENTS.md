<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules

- All browser data access and mutations go through async `src/services/ovms.ts`; `OvmsProvider` exposes reactive snapshots only, so persistence and audit rules stay consistent without a backend.
- Browser persistence migrates older records without deleting user data, hashes passwords with bcrypt, and serializes mutations to avoid lost updates.
- Table sorting/pagination and export serialization use shared pure helpers so every screen and downloaded report use the same real records.
- Pure business rules (sign-in check, role routing, admin access, validation, retention eligibility) live in `src/lib/ovms/*.ts` and are covered by `src/lib/ovms/rules.test.ts`; keep UI-free logic there so it stays testable.
- Signed-in pages sit under the `_authenticated` layout (app shell + idle auto-logout); admin-only pages sit under `_authenticated.admin`, which renders Access Denied for non-admins.
- Visitor host selection uses the shared searchable Popover/Command picker rather than native datalist, so mobile browsers can reliably open suggestions while preserving custom names.
- Staff provisioning goes through the service and an authenticated server function; verify the existing active-admin profile through RLS before loading the privileged client, and roll back Auth creation on profile/audit failures to avoid incomplete accounts.
- Server-function calls attach the current Supabase bearer session using function middleware, so server authorization never trusts browser role snapshots.
