-- `log_flavours_select_all` (USING (true)) was the table's ONLY select policy,
-- so every flavour row -- name, stars, tags and the texture/originality/
-- intensity/presentation scores -- was readable by anyone, including anon,
-- regardless of the parent log's visibility. This is the other half of the
-- leak closed for ice_cream_logs in 027; that table had a correct policy
-- sitting alongside the permissive one, this one did not, so the fix has to
-- replace rather than just drop.

DROP POLICY IF EXISTS "log_flavours_select_all" ON public.log_flavours;

-- Mirrors "Logs visible to appropriate users" on public.ice_cream_logs.
-- Kept explicit rather than leaning on the parent table's own RLS filtering
-- the EXISTS subquery, so this policy is auditable on its own terms. If the
-- visibility rule on ice_cream_logs changes, change it here too.
CREATE POLICY "Log flavours visible to appropriate users"
ON public.log_flavours FOR SELECT
TO public
USING (
  EXISTS (
    SELECT 1
    FROM public.ice_cream_logs l
    WHERE l.id = log_flavours.log_id
      AND (
        l.visibility = 'public'
        OR l.user_id = auth.uid()
        OR (
          l.visibility = 'friends'
          AND EXISTS (
            SELECT 1
            FROM public.friendships f
            WHERE f.follower_id = auth.uid()
              AND f.following_id = l.user_id
          )
        )
      )
  )
);
