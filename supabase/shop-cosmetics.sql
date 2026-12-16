-- ═══════════════════════════════════════════════════════════════════
-- KickVista: more point shop items (frames, titles, nickname colours, profile
--            cards), the character and its clothes, and ranks from collected points
--
-- Apply AFTER shop-rpc.sql, profiles-points-guard.sql and
-- points-leaderboard-rpc.sql (v2), and BEFORE the app version that reads the
-- new profiles columns is deployed (community, header and my page ask for
-- them). The app already running is not affected, except that its ranking also
-- counts points already spent. Additive; safe to re-run.
--
-- Changes:
--   - profiles.name_style, profiles.profile_card (NULL = none)
--   - profiles.avatar: what the member's character wears, e.g.
--     {"hair":"curly","kit":"retro"}; a missing part = the app's free default
--   - profiles.points_spent: points the shop took (filled from shop_purchases).
--     total_points stays the balance; balance + spent = points collected,
--     which ranks and kv_points_leaderboard() now use
--   - kv_private.shop_items: new kinds and items; existing rows (e.g. a price
--     changed by an operator) are never overwritten. Price 0 = free for
--     everyone: applied without a purchase, also while sales are paused
--   - kv_shop_purchase / kv_shop_equip / kv_shop_catalog: same signatures and
--     rules, now also for the new kinds; remove_card / remove_name /
--     remove_badge / remove_prop next to remove_border
--   - profiles_guard_points(): the new columns are protected like the border
--     and title, so they cannot be set without buying
-- Sales stay as they are (shop-sales-enable.sql / shop-sales-disable.sql).
-- The looks behind the values are in lib/cosmetics.ts.
-- ═══════════════════════════════════════════════════════════════════

begin;

do $$
begin
  if coalesce(obj_description(to_regclass('kv_private.shop_items'), 'pg_class'), '') not like 'kickvista:shop_items%'
     or to_regprocedure('public.kv_shop_catalog()') is null then
    raise exception 'apply shop-rpc.sql first';
  end if;
  if coalesce(obj_description(to_regprocedure('public.profiles_guard_points()'), 'pg_proc'), '') <> 'kickvista:profiles-points-guard'
     or not exists (select 1 from pg_trigger where tgrelid = 'public.profiles'::regclass and tgname = 'profiles_guard_points' and tgenabled = 'O') then
    raise exception 'apply profiles-points-guard.sql first';
  end if;
  if coalesce(obj_description(to_regprocedure('public.kv_points_leaderboard()'), 'pg_proc'), '') not like 'kickvista:points-leaderboard%'
     or to_regclass('kv_ranking.ranking_exclusions') is null then
    raise exception 'apply points-leaderboard-rpc.sql (v2) first';
  end if;
end
$$;

alter table public.profiles add column if not exists name_style   text;
alter table public.profiles add column if not exists profile_card text;
alter table public.profiles add column if not exists avatar       jsonb;
alter table public.profiles add column if not exists points_spent integer not null default 0;

-- no purchase may slip in between the sum and the new purchase function
lock table kv_private.shop_purchases in share row exclusive mode;
update public.profiles p
   set points_spent = s.spent
  from (select user_id, sum(price)::integer as spent from kv_private.shop_purchases group by user_id) s
 where s.user_id = p.id and p.points_spent is distinct from s.spent;

alter table kv_private.shop_items drop constraint if exists shop_items_kind_check;
alter table kv_private.shop_items
  add constraint shop_items_kind_check check (kind in ('border', 'badge', 'name', 'card', 'skin', 'face', 'hair', 'haircolor', 'kit', 'boots', 'prop'));
alter table kv_private.shop_items drop constraint if exists shop_items_price_check;
alter table kv_private.shop_items add constraint shop_items_price_check check (price >= 0);

insert into kv_private.shop_items (id, kind, value, price) values
  ('kit_green', 'kit', 'green', 0),
  ('kit_navy', 'kit', 'navy', 0),
  ('kit_orange', 'kit', 'orange', 0),
  ('kit_sky', 'kit', 'sky', 0),
  ('kit_red_white', 'kit', 'red-white', 200),
  ('kit_white', 'kit', 'white', 200),
  ('kit_blue_red', 'kit', 'blue-red', 300),
  ('kit_black_white', 'kit', 'black-white', 300),
  ('kit_green_white', 'kit', 'green-white', 300),
  ('kit_yellow_black', 'kit', 'yellow-black', 300),
  ('kit_sash', 'kit', 'sash', 400),
  ('kit_half', 'kit', 'half', 400),
  ('kit_keeper', 'kit', 'keeper', 500),
  ('kit_retro', 'kit', 'retro', 700),
  ('kit_gold', 'kit', 'gold', 3000),
  ('hair_short', 'hair', 'short', 0),
  ('hair_side', 'hair', 'side', 0),
  ('hair_bob', 'hair', 'bob', 0),
  ('hair_buzz', 'hair', 'buzz', 0),
  ('hair_long', 'hair', 'long', 200),
  ('hair_ponytail', 'hair', 'ponytail', 200),
  ('hair_bun', 'hair', 'bun', 300),
  ('hair_curly', 'hair', 'curly', 300),
  ('hair_spiky', 'hair', 'spiky', 400),
  ('hair_afro', 'hair', 'afro', 500),
  ('hair_mohawk', 'hair', 'mohawk', 600),
  ('haircolor_black', 'haircolor', 'black', 0),
  ('haircolor_brown', 'haircolor', 'brown', 0),
  ('haircolor_ginger', 'haircolor', 'ginger', 200),
  ('haircolor_blonde', 'haircolor', 'blonde', 300),
  ('haircolor_platinum', 'haircolor', 'platinum', 400),
  ('haircolor_blue', 'haircolor', 'blue', 500),
  ('haircolor_pink', 'haircolor', 'pink', 500),
  ('boots_black', 'boots', 'black', 0),
  ('boots_white', 'boots', 'white', 150),
  ('boots_red', 'boots', 'red', 200),
  ('boots_neon', 'boots', 'neon', 400),
  ('boots_pink', 'boots', 'pink', 400),
  ('boots_gold', 'boots', 'gold', 1500),
  ('prop_headband', 'prop', 'headband', 200),
  ('prop_scarf', 'prop', 'scarf', 300),
  ('prop_glasses', 'prop', 'glasses', 400),
  ('prop_beanie', 'prop', 'beanie', 400),
  ('prop_ball', 'prop', 'ball', 500),
  ('prop_headphones', 'prop', 'headphones', 600),
  ('prop_armband', 'prop', 'armband', 800),
  ('prop_crown', 'prop', 'crown', 5000),
  ('prop_trophy', 'prop', 'trophy', 6000),
  ('face_smile', 'face', 'smile', 0),
  ('face_calm', 'face', 'calm', 0),
  ('face_grin', 'face', 'grin', 0),
  ('face_freckles', 'face', 'freckles', 0),
  ('face_wink', 'face', 'wink', 200),
  ('face_focused', 'face', 'focused', 300),
  ('face_beard', 'face', 'beard', 300),
  ('face_paint', 'face', 'paint', 500),
  ('skin_1', 'skin', '1', 0),
  ('skin_2', 'skin', '2', 0),
  ('skin_3', 'skin', '3', 0),
  ('skin_4', 'skin', '4', 0),
  ('skin_5', 'skin', '5', 0),
  ('pitch_frame', 'border', 'frame:pitch', 100),
  ('red_white_frame', 'border', 'frame:red-white', 150),
  ('blue_white_frame', 'border', 'frame:blue-white', 150),
  ('red_blue_frame', 'border', 'frame:red-blue', 150),
  ('black_white_frame', 'border', 'frame:black-white', 150),
  ('yellow_black_frame', 'border', 'frame:yellow-black', 150),
  ('neon_frame', 'border', 'frame:neon', 700),
  ('flame_frame', 'border', 'frame:flame', 1800),
  ('aurora_frame', 'border', 'frame:aurora', 2500),
  ('hologram_frame', 'border', 'frame:hologram', 3500),
  ('trophy_frame', 'border', 'frame:trophy', 6000),
  ('pitch_card', 'card', 'card:pitch', 300),
  ('night_card', 'card', 'card:night', 600),
  ('tactics_card', 'card', 'card:tactics', 600),
  ('stripes_card', 'card', 'card:stripes', 800),
  ('sunset_card', 'card', 'card:sunset', 1000),
  ('galaxy_card', 'card', 'card:galaxy', 1800),
  ('final_card', 'card', 'card:final', 4000),
  ('emerald_name', 'name', 'name:emerald', 200),
  ('sunset_name', 'name', 'name:sunset', 500),
  ('ocean_name', 'name', 'name:ocean', 500),
  ('grape_name', 'name', 'name:grape', 500),
  ('gold_name', 'name', 'name:gold', 1500),
  ('hologram_name', 'name', 'name:hologram', 2500),
  ('ultras_badge', 'badge', 'Ultras', 100),
  ('twelfth_man_badge', 'badge', 'TwelfthMan', 200),
  ('super_sub_badge', 'badge', 'SuperSub', 300),
  ('playmaker_badge', 'badge', 'Playmaker', 500),
  ('poacher_badge', 'badge', 'Poacher', 500),
  ('wall_badge', 'badge', 'Wall', 500),
  ('keeper_badge', 'badge', 'Keeper', 500),
  ('tactician_badge', 'badge', 'Tactician', 800),
  ('captain_badge', 'badge', 'Captain', 1500),
  ('goat_badge', 'badge', 'GOAT', 8000)
on conflict (id) do nothing;

-- execute rights and comments of the functions below are kept by CREATE OR REPLACE
create or replace function public.kv_shop_purchase(p_item text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid      uuid := auth.uid();
  v_enabled  boolean;
  v_item     kv_private.shop_items%rowtype;
  v_balance  integer;
  v_purchase uuid;
  v_total    integer;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;

  -- sales switch (same locking scheme as the attendance payout switch)
  select enabled into v_enabled from kv_private.flags where name = 'shop_purchase' for share;
  if v_enabled is not true then
    return jsonb_build_object('status', 'paused');
  end if;

  select * into v_item from kv_private.shop_items where id = p_item and active;
  if not found then
    return jsonb_build_object('status', 'invalid_item');
  end if;

  -- serialises every balance change of this user (check-in, shop)
  select total_points into v_balance from public.profiles where id = v_uid for update;
  if not found then
    raise exception 'profile not found' using errcode = 'P0002';
  end if;

  -- free items are nobody's purchase: the app applies them with kv_shop_equip()
  if v_item.price = 0 or exists (select 1 from kv_private.shop_purchases where user_id = v_uid and item_id = v_item.id) then
    return jsonb_build_object('status', 'already_owned', 'total_points', v_balance,
                              'item', jsonb_build_object('type', v_item.kind, 'value', v_item.value));
  end if;

  if v_balance < v_item.price then
    return jsonb_build_object('status', 'insufficient_points', 'total_points', v_balance, 'price', v_item.price);
  end if;

  insert into kv_private.shop_purchases (user_id, item_id, price)
  values (v_uid, v_item.id, v_item.price)
  returning id into v_purchase;

  insert into kv_private.point_ledger (user_id, kind, amount, purchase_id)
  values (v_uid, 'shop_purchase', -v_item.price, v_purchase);

  update public.profiles
     set total_points        = total_points - v_item.price,
         points_spent        = points_spent + v_item.price,
         avatar_border_color = case when v_item.kind = 'border' then v_item.value else avatar_border_color end,
         title_badge         = case when v_item.kind = 'badge'  then v_item.value else title_badge end,
         name_style          = case when v_item.kind = 'name'   then v_item.value else name_style end,
         profile_card        = case when v_item.kind = 'card'   then v_item.value else profile_card end,
         avatar              = case when v_item.kind in ('skin', 'face', 'hair', 'haircolor', 'kit', 'boots', 'prop')
                                    then coalesce(avatar, '{}'::jsonb) || jsonb_build_object(v_item.kind, v_item.value) else avatar end
   where id = v_uid
  returning total_points into v_total;

  return jsonb_build_object('status', 'purchased', 'price', v_item.price, 'total_points', v_total,
                            'item', jsonb_build_object('type', v_item.kind, 'value', v_item.value));
end;
$$;

create or replace function public.kv_shop_equip(p_item text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid   uuid := auth.uid();
  v_item  kv_private.shop_items%rowtype;
  v_total integer;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;

  -- taking something off is free and needs no ownership
  if p_item in ('remove_border', 'remove_card', 'remove_name', 'remove_badge', 'remove_prop') then
    update public.profiles
       set avatar_border_color = case when p_item = 'remove_border' then null     else avatar_border_color end,
           profile_card        = case when p_item = 'remove_card'   then null     else profile_card end,
           name_style          = case when p_item = 'remove_name'   then null     else name_style end,
           title_badge         = case when p_item = 'remove_badge'  then 'Rookie' else title_badge end,
           avatar              = case when p_item = 'remove_prop'   then avatar - 'prop' else avatar end
     where id = v_uid
    returning total_points into v_total;
    if not found then
      raise exception 'profile not found' using errcode = 'P0002';
    end if;
    return jsonb_build_object('status', 'equipped', 'total_points', v_total,
                              'item', jsonb_build_object('type', replace(p_item, 'remove_', ''), 'value', null));
  end if;

  select * into v_item from kv_private.shop_items where id = p_item;
  if not found then
    return jsonb_build_object('status', 'invalid_item');
  end if;

  perform 1 from public.profiles where id = v_uid for update;
  if not found then
    raise exception 'profile not found' using errcode = 'P0002';
  end if;

  if v_item.price > 0 and not exists (select 1 from kv_private.shop_purchases where user_id = v_uid and item_id = v_item.id) then
    return jsonb_build_object('status', 'not_owned');
  end if;

  update public.profiles
     set avatar_border_color = case when v_item.kind = 'border' then v_item.value else avatar_border_color end,
         title_badge         = case when v_item.kind = 'badge'  then v_item.value else title_badge end,
         name_style          = case when v_item.kind = 'name'   then v_item.value else name_style end,
         profile_card        = case when v_item.kind = 'card'   then v_item.value else profile_card end,
         avatar              = case when v_item.kind in ('skin', 'face', 'hair', 'haircolor', 'kit', 'boots', 'prop')
                                    then coalesce(avatar, '{}'::jsonb) || jsonb_build_object(v_item.kind, v_item.value) else avatar end
   where id = v_uid
  returning total_points into v_total;

  return jsonb_build_object('status', 'equipped', 'total_points', v_total,
                            'item', jsonb_build_object('type', v_item.kind, 'value', v_item.value));
end;
$$;

create or replace function public.kv_shop_catalog()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := auth.uid();
  v_profile record;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  select total_points, avatar_border_color, title_badge, name_style, profile_card, avatar into v_profile from public.profiles where id = v_uid;
  if not found then
    raise exception 'profile not found' using errcode = 'P0002';
  end if;
  return jsonb_build_object(
    'items', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'type', i.kind, 'value', i.value, 'price', i.price) order by i.price, i.id)
                       from kv_private.shop_items i where i.active), '[]'::jsonb),
    'owned', coalesce((select jsonb_agg(sp.item_id order by sp.item_id) from kv_private.shop_purchases sp where sp.user_id = v_uid), '[]'::jsonb),
    'sales_enabled', coalesce((select f.enabled from kv_private.flags f where f.name = 'shop_purchase'), false),
    'total_points', v_profile.total_points,
    'equipped', jsonb_build_object('border', v_profile.avatar_border_color, 'badge', v_profile.title_badge,
                                   'name', v_profile.name_style, 'card', v_profile.profile_card) || coalesce(v_profile.avatar, '{}'::jsonb));
end;
$$;

create or replace function public.profiles_guard_points()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user not in ('anon', 'authenticated') then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if coalesce(new.total_points, 0) <> 0 or coalesce(new.current_streak, 0) <> 0
       or coalesce(new.title_badge, 'Rookie') <> 'Rookie' or new.avatar_border_color is not null
       or new.name_style is not null or new.profile_card is not null
       or new.avatar is not null or coalesce(new.points_spent, 0) <> 0 then
      raise exception 'profiles: points and badges cannot be set by the user'
        using errcode = '42501';
    end if;
    return new;
  end if;
  if new.total_points is distinct from old.total_points
     or new.current_streak is distinct from old.current_streak
     or new.title_badge is distinct from old.title_badge
     or new.avatar_border_color is distinct from old.avatar_border_color
     or new.name_style is distinct from old.name_style
     or new.profile_card is distinct from old.profile_card
     or new.avatar is distinct from old.avatar
     or new.points_spent is distinct from old.points_spent then
    raise exception 'profiles: points and badges change only through KickVista RPCs'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

-- Same as points-leaderboard-rpc.sql (v2) except for what it ranks: points
-- collected (balance + spent), so using the shop no longer costs a place.
-- `total_points` in the result is that number. Rights are kept by REPLACE.
create or replace function public.kv_points_leaderboard()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid    uuid := auth.uid();
  v_today  date := (pg_catalog.now() at time zone 'UTC')::date;
  v_rows   jsonb;
  v_hidden integer;
  v_me     jsonb;
begin
  with eligible as (
    select p.id, p.nickname, p.total_points + p.points_spent as collected,
           rank() over (order by p.total_points + p.points_spent desc) as rnk
      from public.profiles p
     where p.nickname is not null and pg_catalog.btrim(p.nickname) <> '' and p.total_points + p.points_spent > 0
       and p.is_banned is not true
       and not exists (select 1 from kv_ranking.ranking_exclusions x where x.user_id = p.id)
  ), top as (
    select e.*, row_number() over (order by e.rnk, e.nickname collate "C", e.id) as pos
      from eligible e
     where e.rnk <= 10
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'rank', t.rnk,
           'nickname', t.nickname,
           'total_points', t.collected,
           'streak', coalesce((select case when c.checkin_date >= v_today - 1 then c.streak_day else 0 end
                                 from kv_private.checkins c
                                where c.user_id = t.id
                                order by c.checkin_date desc limit 1), 0),
           'is_me', coalesce(t.id = v_uid, false))
           order by t.pos) filter (where t.pos <= 30), '[]'::jsonb),
         count(*) filter (where t.pos > 30)
    into v_rows, v_hidden
    from top t;

  if v_uid is not null then
    select jsonb_build_object(
             'ranked', x.reason is null,
             'reason', x.reason,
             'rank', case when x.reason is null
                          then 1 + (select count(*) from public.profiles o
                                     where o.nickname is not null and pg_catalog.btrim(o.nickname) <> ''
                                       and o.total_points + o.points_spent > 0 and o.is_banned is not true
                                       and not exists (select 1 from kv_ranking.ranking_exclusions e where e.user_id = o.id)
                                       and o.total_points + o.points_spent > x.collected)
                     end,
             'nickname', x.nickname,
             'total_points', x.collected,
             'streak', coalesce((select case when c.checkin_date >= v_today - 1 then c.streak_day else 0 end
                                   from kv_private.checkins c
                                  where c.user_id = x.id
                                  order by c.checkin_date desc limit 1), 0))
      into v_me
      from (select p.id, p.nickname, p.total_points + p.points_spent as collected,
                   case when p.is_banned is true
                          or exists (select 1 from kv_ranking.ranking_exclusions e where e.user_id = p.id) then 'not_eligible'
                        when p.nickname is null or pg_catalog.btrim(p.nickname) = '' then 'no_nickname'
                        when p.total_points + p.points_spent <= 0 then 'no_points'
                   end as reason
              from public.profiles p
             where p.id = v_uid) x;
    if v_me is not null then
      v_me := v_me || jsonb_build_object('in_list',
                exists (select 1 from jsonb_array_elements(v_rows) r where (r ->> 'is_me')::boolean));
    end if;
  end if;

  return jsonb_build_object('date', v_today, 'rows', v_rows, 'tied_hidden', v_hidden, 'me', v_me);
end;
$$;
comment on function public.kv_points_leaderboard() is
  'kickvista:points-leaderboard — top 10 by collected points (balance + spent) with trusted streaks; minimal fields';

commit;

-- Check: every column must be true.
select
  (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'profiles'
     and column_name in ('name_style', 'profile_card', 'avatar', 'points_spent')) = 4 as columns_ok,
  (select count(*) from kv_private.shop_items where active) >= 100 as items_ok,
  has_function_privilege('authenticated', 'public.kv_shop_purchase(text)', 'EXECUTE')
    and not has_function_privilege('anon', 'public.kv_shop_purchase(text)', 'EXECUTE') as rights_ok,
  pg_get_functiondef('public.profiles_guard_points()'::regprocedure) like '%new.points_spent is distinct from%' as guard_ok,
  pg_get_functiondef('public.kv_points_leaderboard()'::regprocedure) like '%points_spent%'
    and not has_function_privilege('anon', 'public.kv_points_leaderboard()', 'EXECUTE') as ranking_ok;
