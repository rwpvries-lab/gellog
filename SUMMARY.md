# RLS fixes: log visibility + salon-logos upload

Branch: `fix/rls-log-visibility-and-logo-upload` (off `main`)

## Bug 1 — private/friends-only logs publicly readable

`public.ice_cream_logs` had two SELECT policies active at once:
- `Logs visible to appropriate users` — correct public/own/friends logic
- `ice_cream_logs_select_all` — `USING (true)`, unconditionally permissive

Postgres ORs RLS policies for the same command, so the `true` policy made
every log readable by anyone regardless of `visibility`.

**Fix:** [`supabase/migrations/027_drop_ice_cream_logs_select_all.sql`](supabase/migrations/027_drop_ice_cream_logs_select_all.sql)
drops only `ice_cream_logs_select_all`. No other policy on the table touched.

## Bug 2 — salon-logos uploads silently failing

The `salon-logos` storage bucket (`public = true`) had zero RLS policies on
`storage.objects`. Every INSERT was rejected by the default-deny RLS
behavior, so uploads have failed since launch (0 rows ever stored).

Upload path (from `app/salon/[place_id]/dashboard/DashboardClient.tsx`):
```
${salonProfile.place_id}/${Date.now()}.webp
```
The folder prefix is `salon_profiles.place_id` (text), not `salon_profiles.id`
(uuid) — corrected from the task's illustrative assumption after checking the
actual upload code, per instructions.

**Fix:** [`supabase/migrations/028_salon_logos_storage_policies.sql`](supabase/migrations/028_salon_logos_storage_policies.sql)
- `INSERT` policy, `authenticated` role: allowed only when the first path
  segment matches a `salon_profiles` row where `is_claimed = true` and
  `owner_id = auth.uid()` (mirrors the ownership check used elsewhere, e.g.
  `salon_profiles_update_claim` and the `salon-covers` bucket policies).
- `SELECT` policy, `public`: `bucket_id = 'salon-logos'`, matching the
  existing pattern for `log-photos` / `salon-covers`.

Note: upload uses `upsert: true`. Since paths are timestamp-keyed
(`Date.now()`), same-path collisions are effectively impossible in practice,
so no UPDATE policy was added — out of the requested scope (INSERT + SELECT
only).

## Verification

**Bug 1** — simulated as a non-owner authenticated user
(`request.jwt.claim.sub` set to a profile with no friendship rows) against
three logs:
| log | owner | visibility | visible to test user? |
|---|---|---|---|
| `86f57ec1…` | other user | private | **no** (correct — was previously leaking) |
| `b70af229…` | other user | friends | **no** (correct — not a friend) |
| `35364799…` | other user | public | **yes** (correct) |

Only the public log was returned. Confirmed via direct policy inspection
(`pg_policies`) that `ice_cream_logs_select_all` is gone and
`Logs visible to appropriate users` is the sole remaining SELECT policy.

**Bug 2** — confirmed via `pg_policies` that both new policies exist on
`storage.objects` with the expected `bucket_id = 'salon-logos'` scoping and
the `salon_profiles` ownership join. (No live upload was performed — that
requires an authenticated browser session — but the policy logic was
verified directly against the schema.)

## `get_advisors` (security) — before vs after

**Before:** baseline set of pre-existing warnings (security-definer views,
mutable search_path functions, extensions in public schema, `USING(true)`
INSERT policies on `feedback`/`flavour_suggestions`/`salon_profiles`, public
bucket listing warnings for `log-photos` and `salon-covers`, security-definer
RPC exposure, leaked password protection). None reference `ice_cream_logs`
select policies or `salon-logos`.

**After:** identical set, plus one new WARN:
`public_bucket_allows_listing` for `salon-logos` — expected side effect of
adding the public SELECT policy, and consistent with the pre-existing same
warning already present for `log-photos` and `salon-covers`. No new
ERROR-level findings. No findings related to the fixed bugs remain.

## Scope

- No auth code changed.
- No changes to `main` (this branch is off `main`, not merged/deployed).
- No RLS policies touched other than the two described above.
- Migrations applied via `apply_migration` (Supabase MCP) and committed to
  `supabase/migrations/` as `027_…` and `028_…`.

## Note

This file previously held an unrelated "overnight task summary" (tests +
colour audit) committed on `main` at 620beb2. That content is preserved in
git history; this branch replaces it with the summary for this task per the
explicit instruction to produce a SUMMARY.md here.
