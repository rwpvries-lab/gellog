-- OAuth sign-ups never get to pick a username: `handle_new_user` fires on
-- auth.users insert and derives one from the email local part, while
-- `display_name` is filled from the provider's `full_name` — i.e. the user's
-- real name, auto-published to a public feed.
--
-- `username_confirmed` marks the accounts that actively chose their handle, so
-- the app can route everyone else through a one-time selection step.

alter table public.profiles
  add column if not exists username_confirmed boolean not null default false;

-- Email sign-ups pass `username` in the sign-up metadata, so those users did
-- choose their own handle and must not be prompted again.
update public.profiles p
set username_confirmed = true
from auth.users u
where u.id = p.id
  and u.raw_user_meta_data ? 'username';

-- New rows keep the column's `false` default, so the trigger needs no change:
-- every future sign-up is unconfirmed until the user completes the step.
comment on column public.profiles.username_confirmed is
  'True once the user has explicitly chosen their username (email sign-up, or the post-OAuth selection step).';
