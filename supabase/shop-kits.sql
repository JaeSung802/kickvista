-- ═══════════════════════════════════════════════════════════════════
-- KickVista: 13 more kits for the character (plain colours and stripes; no
--            club names, crests or sponsors)
--
-- Apply AFTER shop-cosmetics.sql. Before or after the app deploy: the shop
-- lists only kits that both the app and this table know. Adds rows only; safe
-- to re-run, and a price changed by an operator is never overwritten. Sales
-- stay as they are.
-- ═══════════════════════════════════════════════════════════════════

insert into kv_private.shop_items (id, kind, value, price) values
  ('kit_red', 'kit', 'red', 200),
  ('kit_royal', 'kit', 'royal', 200),
  ('kit_purple', 'kit', 'purple', 200),
  ('kit_white_navy', 'kit', 'white-navy', 200),
  ('kit_yellow_blue', 'kit', 'yellow-blue', 200),
  ('kit_claret_sky', 'kit', 'claret-sky', 300),
  ('kit_red_black', 'kit', 'red-black', 300),
  ('kit_blue_black', 'kit', 'blue-black', 300),
  ('kit_red_white_stripes', 'kit', 'red-white-stripes', 300),
  ('kit_blue_white', 'kit', 'blue-white', 300),
  ('kit_green_white_stripes', 'kit', 'green-white-stripes', 300),
  ('kit_orange_black', 'kit', 'orange-black', 300),
  ('kit_pink_black', 'kit', 'pink-black', 300)
on conflict (id) do nothing;

-- Check: must be true.
select count(*) = 28 as kits_ok from kv_private.shop_items where kind = 'kit' and active;

-- ─── Rollback ────────────────────────────────────────────────────
-- Hides them from the shop; members who bought one keep it:
--   update kv_private.shop_items set active = false where id in ('kit_red', ...);
