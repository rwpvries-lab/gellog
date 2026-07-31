-- Fixes a signup-breaking bug in 028.
--
-- `NULL::jsonb ? 'username'` evaluates to NULL, not false, and
-- profiles.username_confirmed is NOT NULL — so any sign-up arriving with no
-- user metadata would fail the trigger's insert and break account creation.
-- Verified against all three sign-up shapes (chosen username / OAuth full_name
-- / NULL metadata) in a rolled-back transaction.

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  insert into public.profiles (id, username, display_name, avatar_url, username_confirmed)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'username', split_part(new.email, '@', 1)),
    coalesce(new.raw_user_meta_data->>'display_name', new.raw_user_meta_data->>'full_name'),
    new.raw_user_meta_data->>'avatar_url',
    -- coalesce is load-bearing: see the note above.
    coalesce(new.raw_user_meta_data ? 'username', false)
  );
  return new;
end;
$function$;
