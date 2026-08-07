-- Without security_invoker the view runs as its owner (postgres), which
-- bypasses RLS on log_flavours entirely -- so the policy added in 032 was
-- reachable around: anon selecting log_flavours_resolved still got every
-- flavour row, private logs included. Verified before this change: the base
-- table returned 0 non-public rows to anon while the view returned 2.
--
-- Scoped to this view only. The other two security-definer views flagged by
-- get_advisors (vitrine_flavours_resolved, owner_salon_status) expose salon
-- board data and ownership status, not private user logs, and are left alone.
--
-- The view's CROSS JOIN LATERAL resolve_flavour_tokens() is SECURITY DEFINER
-- and keeps working; the LEFT JOIN to flavours is covered by that table's
-- "Public read" policy, so resolution output is unchanged for every caller.

ALTER VIEW public.log_flavours_resolved SET (security_invoker = on);
