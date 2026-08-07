-- Without this, every new email sign-up would land with
-- `username_confirmed = false` (the column default) and get prompted for a
-- handle it already chose during sign-up. The trigger is the only place that
-- knows which path the account came in through.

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
    -- Email sign-up supplies `username` explicitly, so that user has chosen
    -- their handle. OAuth sign-ups have not, and get the one-time step.
    new.raw_user_meta_data ? 'username'
  );
  return new;
end;
$function$;
