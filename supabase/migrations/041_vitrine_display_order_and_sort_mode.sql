-- Numbered 041 to leave 034-040 free for feat/salon-dashboard-redesign, whose
-- 027-033 collide with the RLS and username migrations already on main and get
-- renumbered when that branch merges.
--
-- The vitrine had no ordering column at all — tubs came back in whatever order
-- PostgREST returned them. Owners now choose how the case is arranged, and that
-- choice IS what customers see; there is no second private ordering.

alter table public.vitrine_flavours
  add column if not exists display_position integer;

-- Freeze each board in the order it already appears rather than reshuffling
-- anyone's shop window the moment this ships. created_at is the de facto order
-- today; id breaks ties so the result is deterministic.
with ordered as (
  select id,
         row_number() over (
           partition by salon_place_id
           order by created_at nulls last, id
         ) as pos
  from public.vitrine_flavours
)
update public.vitrine_flavours v
set display_position = ordered.pos
from ordered
where ordered.id = v.id
  and v.display_position is null;

-- 'created' matches the behaviour above, so existing salons see no change.
-- 'custom' is the only mode where display_position is authoritative.
alter table public.salon_profiles
  add column if not exists vitrine_sort_mode text not null default 'created';

alter table public.salon_profiles
  drop constraint if exists salon_profiles_vitrine_sort_mode_check;

alter table public.salon_profiles
  add constraint salon_profiles_vitrine_sort_mode_check
  check (vitrine_sort_mode in ('created', 'name', 'custom'));

comment on column public.vitrine_flavours.display_position is
  'Manual order within a salon vitrine. Authoritative only when salon_profiles.vitrine_sort_mode = ''custom''.';
comment on column public.salon_profiles.vitrine_sort_mode is
  'How the vitrine is ordered for everyone, owner and visitor alike: created | name | custom.';

-- The public salon page reads flavours through this view, so the ordering
-- columns have to surface here too or it would need a second round trip.
-- Recreated verbatim apart from the two added columns.
create or replace view public.vitrine_flavours_resolved as
 SELECT vf.id AS vitrine_flavour_id,
    vf.salon_place_id,
    vf.name AS input_name,
    vf.colour AS legacy_colour,
    vf.is_visible,
    vf.display_started_at,
    vf.total_display_seconds,
    rf.flavour_id,
    f.slug AS flavour_slug,
    rf.canonical_name_en,
    rf.canonical_name_nl,
    rf.canonical_name_it,
    COALESCE(vf.base_token, rf.base_token) AS base_token,
    COALESCE(vf.drizzle_token, rf.drizzle_token) AS drizzle_token,
    COALESCE(vf.crumble_token, rf.crumble_token) AS crumble_token,
    f.category,
    vf.is_exclusive,
    vf.is_brand_new,
    vf.is_vegan,
    vf.is_signature,
    vf.signature_position,
    vf.display_position,
    vf.created_at
   FROM vitrine_flavours vf
     CROSS JOIN LATERAL resolve_flavour_tokens(vf.name) rf(flavour_id, base_token, drizzle_token, crumble_token, canonical_name_en, canonical_name_nl, canonical_name_it, source)
     LEFT JOIN flavours f ON f.id = rf.flavour_id;
