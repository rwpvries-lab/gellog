-- "ice_cream_logs_select_all" (USING (true)) coexists with "Logs visible to
-- appropriate users" (the correct public/own/friends logic). Postgres ORs
-- RLS policies within the same command, so the permissive true-policy makes
-- private and friends-only logs readable by anyone. Drop only that policy.

DROP POLICY IF EXISTS "ice_cream_logs_select_all" ON public.ice_cream_logs;
