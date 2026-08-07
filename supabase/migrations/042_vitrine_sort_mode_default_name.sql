-- 041 defaulted vitrine_sort_mode to 'created' because that matched how the
-- dashboard listed flavours. But the public salon page never used that order —
-- it hard-coded .order("input_name"), i.e. alphabetical. Shipping 'created' as
-- the default would therefore have silently rearranged the flavour display on
-- every existing salon's public page the moment this deployed, which is a
-- customer-visible change no owner asked for.
--
-- 'name' reproduces exactly what visitors see today. Owners can move to
-- 'created' or 'custom' deliberately from the dashboard.

alter table public.salon_profiles
  alter column vitrine_sort_mode set default 'name';

-- Every existing row still holds the 041 default, since the picker that would
-- let an owner choose has not shipped yet. Safe to move them all across.
update public.salon_profiles
set vitrine_sort_mode = 'name'
where vitrine_sort_mode = 'created';

comment on column public.salon_profiles.vitrine_sort_mode is
  'How the vitrine is ordered for everyone, owner and visitor alike: created | name | custom. Defaults to name, which is the order the public page used before the setting existed.';
