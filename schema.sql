-- ============================================================
--  DUSO EXPRESS – Datenbank für Supabase
--  Alles kopieren, in Supabase unter "SQL Editor" einfügen, "Run".
--  Mehrfach ausführen ist ok, deine Daten bleiben erhalten.
--
--  Sicherheit: Alle Tabellen liegen im privaten Schema "shop".
--  Von außen erreichbar sind nur die duso_...-Funktionen, und die
--  prüfen bei jedem Aufruf, wer da ist und was die Person darf.
-- ============================================================

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
create schema if not exists shop;
revoke all on schema shop from public;

create table if not exists shop.settings (
  id            int primary key default 1 check (id = 1),
  shop_name     text not null default 'Duso Express',
  notice        text not null default '',
  pickup_place  text not null default '',
  delivery_fee  int  not null default 5 check (delivery_fee >= 0),
  is_open       boolean not null default true,
  items_rev     int not null default 1
);
insert into shop.settings (id) values (1) on conflict do nothing;
alter table shop.settings add column if not exists pickup_on boolean not null default true;  -- Abholen in der Firma an oder aus
-- Verzauberungen: k = Name im Spiel, max = höchste Stufe, p = Dias pro Stufe, on = passt auf welche Items, x = schließt sich gegenseitig aus
alter table shop.settings add column if not exists enchants jsonb not null default '[]';
update shop.settings set enchants = '[
  {"k": "protection", "n": "Schutz", "max": 4, "p": 7, "on": "(_(helmet|chestplate|leggings|boots)$)|:enchanted_book$", "x": ["schutz"]},
  {"k": "fire_protection", "n": "Feuerschutz", "max": 4, "p": 5, "on": "(_(helmet|chestplate|leggings|boots)$)|:enchanted_book$", "x": ["schutz"]},
  {"k": "blast_protection", "n": "Explosionsschutz", "max": 4, "p": 5, "on": "(_(helmet|chestplate|leggings|boots)$)|:enchanted_book$", "x": ["schutz"]},
  {"k": "projectile_protection", "n": "Schusssicher", "max": 4, "p": 5, "on": "(_(helmet|chestplate|leggings|boots)$)|:enchanted_book$", "x": ["schutz"]},
  {"k": "thorns", "n": "Dornen", "max": 3, "p": 6, "on": "(_(helmet|chestplate|leggings|boots)$)|:enchanted_book$", "x": []},
  {"k": "respiration", "n": "Atmung", "max": 3, "p": 6, "on": "(_helmet$)|:enchanted_book$", "x": []},
  {"k": "aqua_affinity", "n": "Wasseraffinität", "max": 1, "p": 8, "on": "(_helmet$)|:enchanted_book$", "x": []},
  {"k": "swift_sneak", "n": "Huschen", "max": 3, "p": 10, "on": "(_leggings$)|:enchanted_book$", "x": []},
  {"k": "feather_falling", "n": "Federfall", "max": 4, "p": 6, "on": "(_boots$)|:enchanted_book$", "x": []},
  {"k": "depth_strider", "n": "Wasserläufer", "max": 3, "p": 7, "on": "(_boots$)|:enchanted_book$", "x": ["boden"]},
  {"k": "frost_walker", "n": "Eisläufer", "max": 2, "p": 8, "on": "(_boots$)|:enchanted_book$", "x": ["boden"]},
  {"k": "soul_speed", "n": "Seelenläufer", "max": 3, "p": 8, "on": "(_boots$)|:enchanted_book$", "x": []},
  {"k": "sharpness", "n": "Schärfe", "max": 5, "p": 6, "on": "(_(sword|axe)$)|:enchanted_book$", "x": ["schaden"]},
  {"k": "smite", "n": "Bann", "max": 5, "p": 5, "on": "(_(sword|axe)$|:mace$)|:enchanted_book$", "x": ["schaden"]},
  {"k": "bane_of_arthropods", "n": "Nemesis der Gliederfüßer", "max": 5, "p": 5, "on": "(_(sword|axe)$|:mace$)|:enchanted_book$", "x": ["schaden"]},
  {"k": "looting", "n": "Plünderung", "max": 3, "p": 9, "on": "(_sword$)|:enchanted_book$", "x": []},
  {"k": "fire_aspect", "n": "Verbrennung", "max": 2, "p": 8, "on": "(_sword$|:mace$)|:enchanted_book$", "x": []},
  {"k": "knockback", "n": "Rückstoß", "max": 2, "p": 5, "on": "(_sword$)|:enchanted_book$", "x": []},
  {"k": "sweeping_edge", "n": "Schwungkraft", "max": 3, "p": 6, "on": "(_sword$)|:enchanted_book$", "x": []},
  {"k": "efficiency", "n": "Effizienz", "max": 5, "p": 6, "on": "(_(pickaxe|axe|shovel|hoe)$|:shears$)|:enchanted_book$", "x": []},
  {"k": "fortune", "n": "Glück", "max": 3, "p": 10, "on": "(_(pickaxe|axe|shovel|hoe)$)|:enchanted_book$", "x": ["abbau"]},
  {"k": "silk_touch", "n": "Behutsamkeit", "max": 1, "p": 25, "on": "(_(pickaxe|axe|shovel|hoe)$)|:enchanted_book$", "x": ["abbau"]},
  {"k": "power", "n": "Stärke", "max": 5, "p": 6, "on": "(:bow$)|:enchanted_book$", "x": []},
  {"k": "punch", "n": "Schlag", "max": 2, "p": 6, "on": "(:bow$)|:enchanted_book$", "x": []},
  {"k": "flame", "n": "Flamme", "max": 1, "p": 15, "on": "(:bow$)|:enchanted_book$", "x": []},
  {"k": "infinity", "n": "Unendlichkeit", "max": 1, "p": 30, "on": "(:bow$)|:enchanted_book$", "x": ["bogen"]},
  {"k": "quick_charge", "n": "Schnellladen", "max": 3, "p": 6, "on": "(:crossbow$)|:enchanted_book$", "x": []},
  {"k": "multishot", "n": "Mehrfachschuss", "max": 1, "p": 15, "on": "(:crossbow$)|:enchanted_book$", "x": ["armbrust"]},
  {"k": "piercing", "n": "Durchschuss", "max": 4, "p": 5, "on": "(:crossbow$)|:enchanted_book$", "x": ["armbrust"]},
  {"k": "loyalty", "n": "Treue", "max": 3, "p": 7, "on": "(:trident$)|:enchanted_book$", "x": ["treue"]},
  {"k": "channeling", "n": "Entladung", "max": 1, "p": 25, "on": "(:trident$)|:enchanted_book$", "x": ["blitz"]},
  {"k": "riptide", "n": "Sog", "max": 3, "p": 9, "on": "(:trident$)|:enchanted_book$", "x": ["treue", "blitz"]},
  {"k": "impaling", "n": "Harpune", "max": 5, "p": 6, "on": "(:trident$)|:enchanted_book$", "x": ["schaden"]},
  {"k": "density", "n": "Dichte", "max": 5, "p": 6, "on": "(:mace$)|:enchanted_book$", "x": ["schaden"]},
  {"k": "breach", "n": "Durchbruch", "max": 4, "p": 7, "on": "(:mace$)|:enchanted_book$", "x": ["schaden"]},
  {"k": "wind_burst", "n": "Windstoß", "max": 3, "p": 10, "on": "(:mace$)|:enchanted_book$", "x": []},
  {"k": "luck_of_the_sea", "n": "Glück des Meeres", "max": 3, "p": 6, "on": "(:fishing_rod$)|:enchanted_book$", "x": []},
  {"k": "lure", "n": "Köder", "max": 3, "p": 6, "on": "(:fishing_rod$)|:enchanted_book$", "x": []},
  {"k": "unbreaking", "n": "Haltbarkeit", "max": 3, "p": 8, "on": "(_(helmet|chestplate|leggings|boots|sword|pickaxe|axe|shovel|hoe)$|:(bow|crossbow|trident|mace|shield|elytra|fishing_rod|shears|flint_and_steel|brush)$)|:enchanted_book$", "x": []},
  {"k": "mending", "n": "Reparatur", "max": 1, "p": 30, "on": "(_(helmet|chestplate|leggings|boots|sword|pickaxe|axe|shovel|hoe)$|:(bow|crossbow|trident|mace|shield|elytra|fishing_rod|shears|flint_and_steel|brush)$)|:enchanted_book$", "x": ["bogen"]},
  {"k": "binding_curse", "n": "Fluch der Bindung", "max": 1, "p": 5, "on": "(_(helmet|chestplate|leggings|boots)$|:elytra$)|:enchanted_book$", "x": []},
  {"k": "vanishing_curse", "n": "Fluch des Verschwindens", "max": 1, "p": 5, "on": "(_(helmet|chestplate|leggings|boots|sword|pickaxe|axe|shovel|hoe)$|:(bow|crossbow|trident|mace|shield|elytra|fishing_rod|shears|flint_and_steel|brush)$)|:enchanted_book$", "x": []}
]'
 where id = 1 and enchants = '[]';
-- Harpune geht im Spiel nicht zusammen mit Schärfe, Bann, Nemesis, Dichte und Durchbruch (wichtig bei Büchern). Preise bleiben.
update shop.settings set enchants = (select jsonb_agg(case when e->>'k' = 'impaling' then e || '{"x": ["schaden"]}'
    when e->>'k' in ('smite', 'bane_of_arthropods') then jsonb_set(e, '{on}', to_jsonb(replace(e->>'on', '|:mace$)', '|:(mace|club)$)'))) else e end order by o)
  from jsonb_array_elements(enchants) with ordinality t(e, o)) where id = 1;

-- Unheilvolle Flasche: Stufe 1 bis 5. ps = Aufpreis je Stufe zum Preis des Items
update shop.settings set enchants = enchants || '[{"k": "omen", "n": "Stufe", "max": 5, "p": 0, "ps": [0, 5, 11, 16, 22], "on": "^minecraft:ominous_bottle$", "x": []}]' where id = 1 and not enchants @> '[{"k": "omen"}]';

create table if not exists shop.members (
  id          bigint generated always as identity primary key,
  name        text not null,
  role        text not null default 'kunde' check (role in ('kunde','team','chef')),
  pass        text,
  active      boolean not null default true,
  is_owner    boolean not null default false,
  created_at  timestamptz not null default now(),
  last_seen   timestamptz
);
alter table shop.members add column if not exists can_price boolean not null default false;  -- darf Preise und Items ändern
-- Vergebenes Passwort im Klartext, damit der Owner nachsehen kann, wer welches hat.
-- Bekommt nur der Owner zu sehen. Das Owner-Passwort selbst steht hier nie.
alter table shop.members add column if not exists pass_text text;
create unique index if not exists members_name on shop.members (lower(name));

create table if not exists shop.sessions (
  token_hash  text primary key,
  member_id   bigint not null references shop.members on delete cascade,
  expires_at  timestamptz not null default now() + interval '1 year'
);
alter table shop.sessions alter column expires_at set default now() + interval '1 year';

create table if not exists shop.login_fails (
  name  text not null,
  at    timestamptz not null default now()
);

create table if not exists shop.requests (
  id          bigint generated always as identity primary key,
  name        text not null,
  note        text not null default '',
  created_at  timestamptz not null default now()
);
create unique index if not exists requests_name on shop.requests (lower(name));
-- Konto-Anfrage: eigenes Passwort, Zugang zum Warteraum und (sobald angenommen) die Person dazu
alter table shop.requests add column if not exists pass text;
alter table shop.requests add column if not exists pass_text text;
alter table shop.requests add column if not exists token_hash text;
alter table shop.requests add column if not exists spielt boolean not null default false;
alter table shop.requests add column if not exists member_id bigint references shop.members on delete cascade;
create table if not exists shop.request_msgs (
  id          bigint generated always as identity primary key,
  request_id  bigint not null references shop.requests on delete cascade,
  side        text not null check (side in ('gast','chef')),
  author      text not null,
  body        text not null,
  at          timestamptz not null default clock_timestamp()
);

create table if not exists shop.items (
  id        bigint generated always as identity primary key,
  key       text unique,                      -- z. B. create:cogwheel, leer bei eigenen Items
  name      text not null,
  category  text not null,
  icon      text not null default '',
  amount    int not null default 1 check (amount between 1 and 100000),
  price     int not null default 1 check (price between 0 and 1000000),
  stock     int check (stock >= 0),
  visible   boolean not null default true,
  checked   boolean not null default false,   -- hat der Chef den Preis selbst gesetzt?
  gone      boolean not null default false,
  rev       int not null default 1
);
create index if not exists items_rev on shop.items (rev);
alter table shop.items add column if not exists changed_at timestamptz;  -- wann der Preis zuletzt von Hand geändert wurde

-- Ankauf: buy_price Dias bekommt man für buy_amount Stück. Leer = kaufen wir nicht an.
alter table shop.items add column if not exists buy_price int check (buy_price between 1 and 1000000);
alter table shop.items add column if not exists buy_amount int not null default 1 check (buy_amount between 1 and 100000);

create table if not exists shop.orders (
  id             bigint generated always as identity primary key,
  member_id      bigint references shop.members on delete set null,
  customer       text not null,
  lines          jsonb not null,
  list_price     int not null,
  fee            int not null default 0,
  price          int not null,
  offer          int,
  offer_by       text check (offer_by in ('kunde','shop')),
  delivery       text not null check (delivery in ('abholung','koordinaten')),
  coords         jsonb,
  wish_time      text not null default '',
  eta            text not null default '',
  status         text not null default 'neu'
                 check (status in ('neu','angenommen','unterwegs','geliefert','storniert')),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  customer_seen  timestamptz not null default now(),
  shop_seen      timestamptz not null default 'epoch'
);
create index if not exists orders_member on shop.orders (member_id);
alter table shop.orders add column if not exists tip int not null default 0 check (tip between 0 and 1000000);  -- Trinkgeld, kommt zum Preis dazu
alter table shop.orders add column if not exists tip_items jsonb not null default '[]';  -- Items als Trinkgeld, bringt die Person selbst mit
alter table shop.orders add column if not exists offer_items jsonb not null default '[]';  -- Items im offenen Preisvorschlag
alter table shop.orders add column if not exists pay_items jsonb not null default '[]';  -- Items, mit denen nach einem Ja bezahlt wird
alter table shop.orders add column if not exists locker int check (locker between 1 and 3);  -- Schließfach, in dem die Sachen zum Abholen liegen
alter table shop.orders add column if not exists done_at timestamptz;  -- wann sie angekommen ist (für die Statistik)
update shop.orders set done_at = updated_at where status = 'geliefert' and done_at is null;
-- Rabattcodes: vergibt nur der Owner nach einer fertigen Bestellung. Gilt nur für diese Person und nur einmal.
create table if not exists shop.coupons (
  code        text primary key,
  member_id   bigint not null references shop.members on delete cascade,
  from_order  bigint unique references shop.orders on delete set null,
  pct         int not null check (pct between 1 and 90),
  used_order  bigint references shop.orders on delete set null,
  used_at     timestamptz,
  created_at  timestamptz not null default now()
);
alter table shop.orders add column if not exists discount int not null default 0;
alter table shop.orders add column if not exists coupon text not null default '';
alter table shop.orders add column if not exists rab_pct int not null default 0;   -- direkt vom Owner gegeben, in Prozent
alter table shop.orders add column if not exists rab_dias int not null default 0;  -- und so viele Dias sind das
update shop.orders set rab_dias = discount, discount = 0 where rab_pct > 0 and rab_dias = 0 and coupon = '' and discount > 0;
-- Schritt "Wird gerade vorbereitet"
alter table shop.orders drop constraint if exists orders_status_check;
alter table shop.orders add constraint orders_status_check check (status in ('neu','angenommen','vorbereitung','unterwegs','geliefert','storniert'));
-- Nummer pro Tag (deutsche Zeit), jeden Tag wieder ab 1
alter table shop.orders add column if not exists day_no int;
update shop.orders o set day_no = x.n from (select id, row_number() over (partition by (created_at at time zone 'Europe/Berlin')::date order by id) n from shop.orders) x
  where x.id = o.id and o.day_no is null;
-- 'kauf' = jemand kauft im Shop, 'verkauf' = jemand verkauft Items an den Shop
alter table shop.orders add column if not exists kind text not null default 'kauf' check (kind in ('kauf','verkauf'));
alter table shop.settings drop column if exists max_open;  -- die Grenzen stehen jetzt fest in duso_order
do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = 'shop' and table_name = 'settings' and column_name = 'stats_monat') then
    alter table shop.settings add column if not exists stats_since timestamptz;
    alter table shop.settings add column stats_tag timestamptz;
    alter table shop.settings add column stats_monat timestamptz;
    update shop.settings set stats_tag = stats_since, stats_monat = stats_since where id = 1;   -- was schon zurückgesetzt war, bleibt auf 0
  end if;
end $$;
alter table shop.settings add column if not exists stats_since timestamptz;  -- ab wann die Einnahmen zählen (Knopf "Zurücksetzen")
-- Lieferung zu Koordinaten kostet fest 5 Dias
alter table shop.settings alter column delivery_fee set default 5;
update shop.settings set delivery_fee = 5 where id = 1;

create table if not exists shop.messages (
  id        bigint generated always as identity primary key,
  order_id  bigint not null references shop.orders on delete cascade,
  side      text not null check (side in ('kunde','shop')),
  author    text not null,
  body      text not null,
  is_event  boolean not null default false,
  at        timestamptz not null default clock_timestamp()
);
create index if not exists messages_order on shop.messages (order_id);

-- Alte Fassungen von Funktionen aufräumen (falls die Datenbank schon mal eingerichtet wurde)
drop function if exists public.duso_setup(text, text, text);
drop function if exists public.duso_setup(text, text);
drop function if exists public.duso_member_save(text, bigint, text, text, boolean, text);
drop function if exists public.duso_settings(text, jsonb, text);
drop function if exists public.duso_login(text, text);
drop function if exists public.duso_order(text, jsonb, text, jsonb, text, text, int);
drop function if exists public.duso_order(text, jsonb, text, jsonb, text, text, int, int);
drop function if exists public.duso_request(text, text);
drop function if exists public.duso_unlock(text, bigint);
drop function if exists public.duso_login(text, text, text);
drop function if exists public.duso_request(text, text, text);
drop function if exists public.duso_order(text, jsonb, text, jsonb, text, text, int, int, text);
drop function if exists public.duso_order(text, jsonb, text, jsonb, text, text, int, int, text, jsonb);
alter table shop.settings drop column if exists general_pass;  -- das gemeinsame Shop-Passwort gibt es nicht mehr
drop function if exists public.duso_request_answer(text, bigint, boolean);
drop function if exists public.duso_stats_reset(text);

-- ---------- interne Helfer (von außen nicht aufrufbar) ----------

create or replace function shop.hash_token(t text) returns text
language sql immutable set search_path = shop, extensions, public as $$
  select encode(digest(t, 'sha256'), 'hex')
$$;

create or replace function shop.me(p_token text, p_roles text[] default array['kunde','team','chef'])
returns shop.members language plpgsql set search_path = shop, extensions, public as $$
declare m shop.members;
begin
  select mm.* into m from sessions s join members mm on mm.id = s.member_id
   where s.token_hash = hash_token(coalesce(p_token, '')) and s.expires_at > now() and mm.active;
  if m.id is null then raise exception 'SESSION'; end if;
  if not m.role = any (p_roles) then raise exception 'Das darfst du nicht.'; end if;
  return m;
end $$;

-- Wer das Sortiment ändern darf: der Owner und Team-Leute, denen er es erlaubt hat
create or replace function shop.prices(m shop.members) returns boolean
language sql immutable as $$ select m.role = 'chef' or (m.role = 'team' and m.can_price) $$;

create or replace function shop.me_prices(p_token text) returns shop.members
language plpgsql set search_path = shop, extensions, public as $$
declare m shop.members := me(p_token);
begin
  if not prices(m) then raise exception 'Das darfst du nicht.'; end if;
  return m;
end $$;

create or replace function shop.new_session(p_member bigint) returns text
language plpgsql set search_path = shop, extensions, public as $$
declare t text := encode(gen_random_bytes(32), 'hex');
begin
  delete from sessions where expires_at < now();
  insert into sessions (token_hash, member_id) values (hash_token(t), p_member);
  return t;
end $$;

create or replace function shop.check_name(p_name text) returns text
language plpgsql immutable as $$
declare n text := btrim(coalesce(p_name, ''));
begin
  if n !~ '^[A-Za-z0-9_.-]{2,20}$' then
    raise exception 'Der Username braucht 2 bis 20 Zeichen: Buchstaben, Zahlen, _ - oder Punkt.';
  end if;
  return n;
end $$;

-- p_min: Mindestlänge. bcrypt beachtet nur 72 Bytes, darum die Obergrenze.
create or replace function shop.hash_pass(p_pass text, p_min int) returns text
language plpgsql set search_path = shop, extensions, public as $$
begin
  if length(coalesce(p_pass, '')) < p_min then
    raise exception 'Das Passwort braucht mindestens % Zeichen.', p_min;
  end if;
  if octet_length(p_pass) > 72 then raise exception 'Das Passwort ist zu lang.'; end if;
  return crypt(p_pass, gen_salt('bf', 8));
end $$;

create or replace function shop.say(p_order bigint, p_side text, p_author text, p_body text, p_event boolean)
returns void language sql set search_path = shop, public as $$
  insert into messages (order_id, side, author, body, is_event)
  values (p_order, p_side, p_author, p_body, p_event);
  update orders set updated_at = clock_timestamp(),
    customer_seen = case when p_side = 'kunde' then clock_timestamp() else customer_seen end,
    shop_seen     = case when p_side = 'shop'  then clock_timestamp() else shop_seen end
  where id = p_order;
$$;

-- Ändert sich ein Preis, rechnen sich alle offenen Bestellungen mit diesem Item gleich um und es steht im Chat.
-- Ausgehandelte Preise bleiben. Bei Verzaubertem bleibt der Aufpreis, wie er bestellt wurde.
create or replace function shop.reprice() returns trigger language plpgsql set search_path = shop, public as $$
declare o shop.orders; ls jsonb; t bigint; rab bigint; dir bigint;
begin
  for o in select * from orders x where x.kind = 'kauf' and x.status not in ('geliefert','storniert')
             and x.price = x.list_price - x.discount + x.fee - x.rab_dias and x.pay_items = '[]'
             and exists (select 1 from jsonb_array_elements(x.lines) l join neu b on b.id = (l->>'item_id')::bigint join alt a on a.id = b.id where a.price <> b.price)
           order by x.id for update loop
    select jsonb_agg(case when c.p is null then c.l else c.l || jsonb_build_object('price', c.p, 'sum', c.p * (c.l->>'qty')::bigint) end order by c.n),
           sum(case when c.p is null then (c.l->>'sum')::bigint else c.p * (c.l->>'qty')::bigint end)
      into ls, t from (
        select q.l, q.n, case when a.id is null or a.price = b.price or b.amount <> (q.l->>'amount')::int then null
            when coalesce(q.l->>'ench', '') = '' then b.price::bigint
            else greatest(0, (q.l->>'price')::bigint + b.price - a.price) end p
          from jsonb_array_elements(o.lines) with ordinality q(l, n)
          left join neu b on b.id = (q.l->>'item_id')::bigint left join alt a on a.id = b.id) c;
    if ls = o.lines or t > 100000000 then continue; end if;
    rab := case when o.discount = 0 then 0 else coalesce((select greatest(0, least(t - 1, (t * k.pct + 99) / 100)) from coupons k where k.code = o.coupon), least(o.discount, greatest(0, t - 1))) end;
    dir := greatest(0, least(t - rab - 1, ((t - rab) * o.rab_pct + 99) / 100));
    update orders set lines = ls, list_price = t, discount = rab, rab_dias = dir, price = t - rab - dir + fee where id = o.id;
    if t - rab - dir + o.fee <> o.price then perform say(o.id, 'shop', 'Duso Express', 'Der Preis ist ' || case when t - rab - dir + o.fee > o.price then 'gestiegen' else 'gesunken' end || '.', true); end if;
  end loop;
  return null;
end $$;
update shop.messages set body = 'Der Preis ist ' || case when split_part(body, ' ', 3)::bigint > split_part(body, ' ', 5)::bigint then 'gestiegen' else 'gesunken' end || '.'
 where is_event and body ~ '^Preis geändert: [0-9]+ statt [0-9]+ Dias$';   -- ältere Meldungen ohne den alten Preis
drop trigger if exists reprice on shop.items;
create trigger reprice after update on shop.items referencing old table as alt new table as neu for each statement execute function shop.reprice();

-- Holt und sperrt eine Bestellung, wenn die Person sie sehen darf
create or replace function shop.get_order(p_me shop.members, p_id bigint) returns shop.orders
language plpgsql set search_path = shop, public as $$
declare o shop.orders;
begin
  select * into o from orders where id = p_id for update;
  if o.id is null or (p_me.role = 'kunde' and o.member_id is distinct from p_me.id) then
    raise exception 'Diese Bestellung gibt es nicht.';
  end if;
  return o;
end $$;

create or replace function shop.side(p_me shop.members) returns text
language sql immutable as $$ select case when p_me.role = 'kunde' then 'kunde' else 'shop' end $$;

-- Rechnet gewünschte Verzauberungen aus, z. B. {"mending":1,"unbreaking":3}. Prüft Stufe, Item und Widersprüche.
-- Mod-Items, bei denen der Name nicht verrät, was man darauf verzaubern kann (verglichen mit den Regeln in Minecraft 1.21.1
-- und den Mod-Dateien). Beispiel: Der Sombrero zählt wie ein Helm. {} heißt: lässt sich gar nicht verzaubern.
create or replace function shop.vz(p_key text) returns text[] language sql immutable as $$
  select case
    when p_key in ('aeronautics:aviators_goggles', 'alexscaves:hazmat_mask', 'alexscaves:hood_of_darkness', 'alexsmobs:fedora', 'alexsmobs:frontier_cap', 'alexsmobs:moose_headgear', 'alexsmobs:novelty_hat', 'alexsmobs:sombrero', 'alexsmobs:spiked_turtle_shell') then '{a_helmet}'::text[]
    when p_key in ('alexscaves:cloak_of_darkness', 'alexscaves:primordial_tunic', 'alexsmobs:tarantula_hawk_elytra', 'alexsmobs:unsettling_kimono', 'create:copper_backtank', 'create:netherite_backtank', 'creategoggles:chainmail_backtank', 'creategoggles:diamond_backtank', 'creategoggles:golden_backtank', 'creategoggles:iron_backtank', 'creategoggles:leather_backtank') then '{a_chestplate}'::text[]
    when p_key in ('alexscaves:primordial_pants') then '{a_leggings}'::text[]
    when p_key in ('alexscaves:desolate_dagger', 'alexscaves:limestone_spear', 'create_sa:blazing_cleaver', 'farmersdelight:skillet') then '{a_sword}'::text[]
    when p_key in ('alexscaves:extinction_spear', 'alexscaves:ortholance') then '{a_sword,a:trident}'::text[]
    when p_key in ('farmersdelight:diamond_knife', 'farmersdelight:flint_knife', 'farmersdelight:golden_knife', 'farmersdelight:iron_knife', 'farmersdelight:netherite_knife', 'moredelight:stone_knife', 'moredelight:wooden_knife') then '{a_sword,a_hoe}'::text[]
    when p_key in ('alexscaves:dreadbow', 'create:potato_cannon') then '{a:bow}'::text[]
    when p_key in ('alexscaves:galena_gauntlet') then '{a:elytra}'::text[]
    when p_key in ('alexscaves:primitive_club') then '{a:shield,a:club}'::text[]
    when p_key in ('alexscaves:candy_cane_hook', 'alexscaves:magic_conch', 'alexscaves:raygun', 'alexscaves:resistor_shield', 'alexscaves:sea_staff', 'alexscaves:shot_gum', 'alexscaves:sugar_staff', 'alexscaves:totem_of_possession', 'alexsmobs:blood_sprayer', 'alexsmobs:dimensional_carver', 'alexsmobs:echolocator', 'alexsmobs:endolocator', 'alexsmobs:hemolymph_blaster', 'alexsmobs:pocket_sand', 'alexsmobs:pupfish_locator', 'alexsmobs:shattered_dimensional_carver', 'alexsmobs:shield_of_the_deep', 'alexsmobs:squid_grapple', 'alexsmobs:stink_ray', 'alexsmobs:straddleboard', 'alexsmobs:tendon_whip', 'create:extendo_grip', 'create:red_sand_paper', 'create:sand_paper', 'create:super_glue', 'createaddition:diamond_grit_sandpaper', 'minecraft:carrot_on_a_stick', 'minecraft:warped_fungus_on_a_stick', 'railways:paint_brush', 'simulated:honey_glue', 'simulated:plunger_launcher', 'supplementaries:slingshot', 'supplementaries:wrench') then '{a:shield}'::text[]
    when p_key in ('alexsmobs:straddle_helmet', 'artifacts:rooted_boots', 'create:cardboard_sword', 'createnuclear:default_anti_radiation_boots', 'createnuclear:default_anti_radiation_chestplate', 'createnuclear:default_anti_radiation_helmet', 'createnuclear:default_anti_radiation_leggings') then '{}'::text[]
  end $$;

-- Diamantrüstung: Jede Verzauberung kostet gleich viel, egal welche und welche Stufe
create or replace function shop.vz_fest(p_key text) returns int language sql immutable as $$
  select case when p_key ~ '^minecraft:diamond_(helmet|chestplate|leggings|boots)$' then 10 end $$;

create or replace function shop.enchant(p_key text, p_want jsonb, out cost int, out label text)
language plpgsql stable set search_path = shop, public as $$
declare d jsonb; w record; l int; used text[] := '{}'; g text[]; n int := 0;
begin
  cost := 0; label := '';
  if p_key = 'minecraft:ominous_bottle' and coalesce(p_want, '{}') in ('{}', 'null') then p_want := '{"omen": 1}'; end if;  -- hat immer eine Stufe
  if p_want is null or p_want = 'null' or p_want = '{}' then return; end if;
  if jsonb_typeof(p_want) <> 'object' then raise exception 'Die Verzauberung passt nicht.'; end if;
  for d in select e from settings s, jsonb_array_elements(s.enchants) with ordinality t(e, o) where s.id = 1 and p_want ? (e->>'k') order by o loop
    if p_want->>(d->>'k') !~ '^[1-9]$' then raise exception 'Die Verzauberung passt nicht.'; end if;
    l := (p_want->>(d->>'k'))::int; n := n + 1;
    if l > (d->>'max')::int or not exists (select 1 from unnest(coalesce(vz(p_key), array[coalesce(p_key, '')])) z where z ~ (d->>'on')) then raise exception '"%" geht bei diesem Item nicht.', d->>'n'; end if;
    g := array(select jsonb_array_elements_text(d->'x'));
    if g && used then raise exception '"%" passt nicht zu den anderen Verzauberungen.', d->>'n'; end if;
    used := used || g; cost := cost + coalesce(vz_fest(p_key), (d->'ps'->>(l - 1))::int, l * (d->>'p')::int);
    label := label || case when label = '' then '' else ', ' end || (d->>'n') || case when (d->>'max')::int > 1 then ' ' || (array['I','II','III','IV','V'])[l] else '' end;
  end loop;
  if n <> (select count(*) from jsonb_object_keys(p_want)) then raise exception 'Diese Verzauberung gibt es nicht.'; end if;
end $$;

-- Jede Änderung am Sortiment bekommt eine neue Nummer, so laden alle nur das Geänderte nach
create or replace function shop.bump() returns int
language sql set search_path = shop, public as $$
  update settings set items_rev = items_rev + 1 where id = 1 returning items_rev
$$;

create or replace function shop.restock(p_lines jsonb) returns void
language plpgsql set search_path = shop, public as $$
declare r int := bump();
begin
  update items i set stock = i.stock + l.qty, rev = r
    from (select (x->>'item_id')::bigint id, (x->>'qty')::int qty from jsonb_array_elements(p_lines) x) l
   where i.id = l.id and i.stock is not null;
end $$;

-- ---------- Rein kommen ----------

create or replace function public.duso_info() returns jsonb
language sql security definer set search_path = shop, public as $$
  select jsonb_build_object('shop_name', shop_name,
    'setup', not exists (select 1 from members where role = 'chef')) from settings
$$;

-- Geht genau einmal: Der Owner wird angelegt. Er heißt immer Duso_gamer.
create or replace function public.duso_setup(p_pass text) returns jsonb
language plpgsql security definer set search_path = shop, extensions, public as $$
declare mid bigint;
begin
  perform 1 from settings for update;
  if exists (select 1 from members where role = 'chef') then
    raise exception 'Der Shop ist schon eingerichtet.';
  end if;
  insert into members (name, role, is_owner, pass) values ('Duso_gamer', 'chef', true, hash_pass(p_pass, 8)) returning id into mid;
  return jsonb_build_object('token', new_session(mid));
end $$;

-- Fehler kommen hier als Ergebnis zurück statt als Exception,
-- sonst würde der Fehlversuch-Zähler mit zurückgerollt.
-- Rein kommt man mit Username und eigenem Passwort. Wer nicht auf der Liste steht, kann anfragen.
create or replace function public.duso_login(p_name text, p_pass text) returns jsonb
language plpgsql security definer set search_path = shop, extensions, public as $$
declare n text := lower(btrim(coalesce(p_name, ''))); m shop.members; q shop.requests; t text;
begin
  delete from login_fails where at < now() - interval '10 minutes';
  -- Nur der Owner-Account ist gegen Raten gesperrt. Alle anderen dürfen beliebig oft probieren (Wunsch des Owners).
  if n = 'duso_gamer' and (select count(*) from login_fails where name = n) >= 10 then
    return jsonb_build_object('error', 'Zu viele Versuche. Warte 10 Minuten.');
  end if;
  select * into m from members where lower(name) = n;
  if m.id is null then
    perform check_name(p_name);
    -- Wer schon gefragt hat, kommt mit seinem Passwort zurück in den Warteraum
    select * into q from requests where lower(name) = n and member_id is null;
    if q.id is not null then
      if octet_length(coalesce(p_pass, '')) > 72 or lower(btrim(coalesce(p_pass, ''))) is distinct from lower(q.pass_text) then
        return jsonb_build_object('error', 'Das Passwort stimmt nicht.');
      end if;
      t := encode(gen_random_bytes(32), 'hex');
      update requests set token_hash = hash_token(t) where id = q.id;
      return jsonb_build_object('anfrage', t);
    end if;
    return jsonb_build_object('step', 'anfrage');
  end if;
  if not m.active then return jsonb_build_object('error', 'Du bist gesperrt. Frag Duso_gamer.'); end if;
  if m.pass is null then
    return jsonb_build_object('error', 'Du hast noch kein eigenes Passwort. Frag Duso_gamer.');
  end if;
  -- Groß und klein ist egal, außer beim Owner. Verglichen wird mit dem Passwort, das der Owner unter "Leute" sieht.
  if octet_length(coalesce(p_pass, '')) > 72 or not (crypt(coalesce(p_pass, ''), m.pass) = m.pass
      or (not m.is_owner and m.pass_text is not null and lower(btrim(coalesce(p_pass, ''))) = lower(m.pass_text))) then
    if n = 'duso_gamer' then insert into login_fails (name) values (n); end if;
    return jsonb_build_object('error', 'Das Passwort stimmt nicht.');
  end if;
  delete from login_fails where name = n;
  delete from requests where member_id = m.id;
  return jsonb_build_object('token', new_session(m.id));
end $$;

-- Konto erstellen: Die Anfrage bekommt einen eigenen Schlüssel, damit nur diese Person ihren Warteraum sieht.
create or replace function public.duso_request(p_name text, p_pass text, p_note text, p_spielt boolean) returns text
language plpgsql security definer set search_path = shop, extensions, public as $$
declare n text := check_name(p_name); w text := btrim(coalesce(p_pass, '')); t text := encode(gen_random_bytes(32), 'hex');
begin
  if lower(n) = 'duso_gamer' then raise exception 'Dieser Name gehört dem Owner.'; end if;
  if exists (select 1 from members where lower(name) = lower(n)) then
    raise exception 'Du stehst schon auf der Liste. Log dich einfach ein.';
  end if;
  if exists (select 1 from requests where lower(name) = lower(n)) then
    raise exception 'Für diesen Namen gibt es schon eine Anfrage. Log dich mit deinem Passwort ein.';
  end if;
  if (select count(*) from requests where member_id is null) >= 50 then
    raise exception 'Gerade sind zu viele Anfragen offen. Versuch es später nochmal.';
  end if;
  if lower(w) = 'duso express' then raise exception 'Nimm ein anderes Passwort. Duso Express errät jeder.'; end if;
  insert into requests (name, note, pass, pass_text, spielt, token_hash)
  values (n, left(btrim(coalesce(p_note, '')), 300), hash_pass(w, 4), w, coalesce(p_spielt, false), hash_token(t));
  return t;
end $$;

create or replace function shop.request_chat(p_id bigint) returns jsonb
language sql stable set search_path = shop, public as $$
  select coalesce(jsonb_agg(jsonb_build_object('side', side, 'author', author, 'body', body, 'at', at) order by id), '[]')
    from request_msgs where request_id = p_id
$$;

-- Warteraum: Ist die Anfrage angenommen, kommt hier gleich die Anmeldung zurück.
create or replace function public.duso_request_state(p_req text) returns jsonb
language plpgsql security definer set search_path = shop, extensions, public as $$
declare q shop.requests;
begin
  select * into q from requests where token_hash = hash_token(coalesce(p_req, '')) for update;
  if q.id is null then return '{"weg":true}'; end if;
  if q.member_id is not null then
    delete from requests where id = q.id;
    if not exists (select 1 from members where id = q.member_id and active) then return '{"weg":true}'; end if;
    return jsonb_build_object('token', new_session(q.member_id), 'name', q.name);
  end if;
  return jsonb_build_object('name', q.name, 'note', q.note, 'messages', request_chat(q.id));
end $$;

create or replace function shop.request_say(p_id bigint, p_side text, p_author text, p_body text) returns void
language plpgsql set search_path = shop, public as $$
begin
  if btrim(coalesce(p_body, '')) = '' then raise exception 'Schreib erst was rein.'; end if;
  if (select count(*) from request_msgs where request_id = p_id) >= 100 then raise exception 'Dieser Chat ist voll.'; end if;
  insert into request_msgs (request_id, side, author, body) values (p_id, p_side, p_author, left(btrim(p_body), 500));
end $$;

create or replace function public.duso_request_say(p_req text, p_body text) returns void
language plpgsql security definer set search_path = shop, extensions, public as $$
declare q shop.requests;
begin
  select * into q from requests where token_hash = hash_token(coalesce(p_req, '')) and member_id is null for update;
  if q.id is null then raise exception 'Diese Anfrage gibt es nicht mehr.'; end if;
  perform request_say(q.id, 'gast', q.name, p_body);
end $$;

create or replace function public.duso_request_reply(p_token text, p_id bigint, p_body text) returns void
language plpgsql security definer set search_path = shop, extensions, public as $$
declare m shop.members := me(p_token, array['chef']);
begin
  perform 1 from requests where id = p_id and member_id is null for update;
  if not found then raise exception 'Diese Anfrage gibt es nicht mehr.'; end if;
  perform request_say(p_id, 'chef', m.name, p_body);
end $$;

-- Reinlassen: Aus der Anfrage wird ein Konto, der Chat ist danach weg.
create or replace function public.duso_request_accept(p_token text, p_id bigint) returns void
language plpgsql security definer set search_path = shop, extensions, public as $$
declare q shop.requests; i bigint;
begin
  perform me(p_token, array['chef']);
  select * into q from requests where id = p_id and member_id is null for update;
  if q.id is null or q.pass is null then raise exception 'Diese Anfrage gibt es nicht mehr.'; end if;
  if exists (select 1 from members where lower(name) = lower(q.name)) then raise exception '% steht schon auf der Liste.', q.name; end if;
  insert into members (name, role, active, pass, pass_text) values (q.name, 'kunde', true, q.pass, q.pass_text) returning id into i;
  delete from request_msgs where request_id = q.id;
  update requests set member_id = i, pass = null, pass_text = null, note = '' where id = q.id;
end $$;

create or replace function public.duso_logout(p_token text) returns void
language sql security definer set search_path = shop, extensions, public as $$
  delete from sessions where token_hash = hash_token(coalesce(p_token, ''))
$$;

-- ---------- Lesen ----------

-- Liefert alles, was sich seit p_since geändert hat. Versteckte Items sieht nur, wer das Sortiment ändern darf.
create or replace function public.duso_items(p_token text, p_since int default 0) returns jsonb
language plpgsql security definer set search_path = shop, extensions, public as $$
declare m shop.members := me(p_token);
begin
  return jsonb_build_object(
    'rev', (select items_rev from settings),
    'items', coalesce((select jsonb_agg(
        case when i.gone or (not i.visible and not prices(m)) then jsonb_build_object('id', i.id, 'gone', true)
        else jsonb_strip_nulls(jsonb_build_object('id', i.id, 'name', i.name, 'category', i.category, 'icon', i.icon,
          'amount', i.amount, 'price', i.price, 'stock', i.stock, 'vz', vz(coalesce(i.key, i.icon)), 'vz_fest', vz_fest(coalesce(i.key, i.icon)), 'buy', i.buy_price, 'buy_n', case when i.buy_price is not null then i.buy_amount end,
          'visible', i.visible, 'checked', i.checked, 'changed', case when prices(m) then i.changed_at end)) end order by i.id) from items i
      where i.rev > p_since and (p_since > 0 or (not i.gone and (i.visible or prices(m))))), '[]'));
end $$;

-- Einnahmen aus fertigen Bestellungen seit einem Zeitpunkt. Sieht nur der Owner.
create or replace function shop.stats_ab(p_ab timestamptz, p_reset timestamptz) returns jsonb
language sql stable set search_path = shop, extensions, public as $$
  with g as (select (price + tip)::bigint d, tip, customer, lines from orders
               where status = 'geliefert' and kind = 'kauf' and coalesce(done_at, updated_at) >= greatest(p_ab, p_reset)),
       a as (select price::bigint d from orders
               where status = 'geliefert' and kind = 'verkauf' and coalesce(done_at, updated_at) >= greatest(p_ab, p_reset))
  select jsonb_build_object(
    'wochen', jsonb_build_array(jsonb_build_object('d', coalesce((select sum(d) from g), 0), 'n', (select count(*) from g))),
    'reset', case when p_reset >= p_ab then p_reset end,
    'tip', coalesce((select sum(tip) from g), 0),
    'ankauf', coalesce((select sum(d) from a), 0),
    'items', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'qty', t.q) order by t.q desc, t.name) from (
        select (l->>'item_id')::bigint id, l->>'name' as name, sum((l->>'qty')::bigint * (l->>'amount')::bigint) q
          from g, jsonb_array_elements(g.lines) l group by 1, 2 order by 3 desc, 2 limit 5) t), '[]'),
    'kunden', coalesce((select jsonb_agg(jsonb_build_object('name', t.customer, 'd', t.d) order by t.d desc, t.customer) from (
        select customer, sum(d) d from g group by 1 order by 2 desc, 1 limit 3) t), '[]'))
$$;

-- Woche (ab Montag), dazu Tag und Monat, nach deutscher Zeit. Jedes hat sein eigenes Zurücksetzen.
create or replace function shop.stats() returns jsonb
language sql stable set search_path = shop, extensions, public as $$
  select stats_ab(date_trunc('week', now() at time zone 'Europe/Berlin') at time zone 'Europe/Berlin', stats_since) || jsonb_build_object(
    'tag', stats_ab(date_trunc('day', now() at time zone 'Europe/Berlin') at time zone 'Europe/Berlin', stats_tag),
    'monat', stats_ab(date_trunc('month', now() at time zone 'Europe/Berlin') at time zone 'Europe/Berlin', stats_monat)) from settings where id = 1
$$;

create or replace function public.duso_coupon(p_token text, p_order bigint, p_pct int) returns text
language plpgsql security definer set search_path = shop, extensions, public as $$
declare m shop.members := me(p_token, array['chef']); o shop.orders; b bytea; c text;
begin
  select * into o from orders where id = p_order for update;
  if o.id is null or o.status <> 'geliefert' or o.kind <> 'kauf' then raise exception 'Rabatt gibt es erst, wenn die Bestellung fertig ist.'; end if;
  if o.member_id is null then raise exception 'Diese Person ist nicht mehr auf der Liste.'; end if;
  if p_pct is null or p_pct not between 1 and 90 then raise exception 'Gib 1 bis 90 Prozent ein.'; end if;
  if exists (select 1 from coupons where from_order = o.id) then raise exception 'Für diese Bestellung gibt es schon einen Rabatt.'; end if;
  b := gen_random_bytes(6);
  select 'DUSO-' || string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', get_byte(b, i) % 32 + 1, 1), '') into c from generate_series(0, 5) i;
  insert into coupons (code, member_id, from_order, pct) values (c, o.member_id, o.id, p_pct);
  perform say(o.id, 'shop', m.name, p_pct || ' % Rabatt auf deinen nächsten Einkauf! Code: ' || c || '. Du findest ihn an der Kasse.', true);
  return c;
end $$;

-- Der Owner gibt direkt in einer offenen Bestellung Rabatt, ganz ohne Code. 0 nimmt ihn wieder weg.
-- Er gilt auf das, was die Items gerade kosten, auch nach einem Rabattcode oder beim verhandelten Preis. Die Lieferung bleibt voll.
create or replace function public.duso_rabatt(p_token text, p_order bigint, p_pct int) returns void
language plpgsql security definer set search_path = shop, extensions, public as $$
declare m shop.members := me(p_token, array['chef']); o shop.orders := get_order(m, p_order); alt bigint; rab bigint;
begin
  if o.kind <> 'kauf' or o.status in ('geliefert','storniert') then raise exception 'Diese Bestellung ist schon abgeschlossen.'; end if;
  if p_pct is null or p_pct not between 0 and 90 then raise exception 'Gib 1 bis 90 Prozent ein.'; end if;
  if o.offer is not null then raise exception 'Klärt zuerst den offenen Preisvorschlag.'; end if;
  if p_pct = o.rab_pct then return; end if;
  alt := o.price + o.rab_dias - o.fee;
  rab := greatest(0, least(alt - 1, (alt * p_pct + 99) / 100));
  if p_pct > 0 and rab = 0 then raise exception 'So günstig geht kein Rabatt mehr.'; end if;
  update orders set rab_pct = p_pct, rab_dias = rab, price = alt - rab + o.fee where id = o.id;
  perform say(o.id, 'shop', m.name, case when p_pct > 0 then p_pct || ' % Rabatt auf diese Bestellung!' else 'Rabatt zurückgenommen' end, true);
end $$;
-- Der Kunde hebt den direkten Rabatt lieber auf: Er zahlt jetzt normal und bekommt dafür einen Code.
-- Nur bis die Sachen bereitliegen, danach ist vielleicht schon bezahlt.
create or replace function public.duso_rabatt_spaeter(p_token text, p_order bigint) returns text
language plpgsql security definer set search_path = shop, extensions, public as $$
declare m shop.members := me(p_token); o shop.orders := get_order(m, p_order); b bytea := gen_random_bytes(6); c text;
begin
  if o.member_id is distinct from m.id then raise exception 'Das darfst du nicht.'; end if;
  if o.rab_pct = 0 or o.status not in ('neu','angenommen','vorbereitung') then raise exception 'Der Rabatt lässt sich nicht mehr aufheben.'; end if;
  if o.offer is not null then raise exception 'Klärt zuerst den offenen Preisvorschlag.'; end if;
  if exists (select 1 from coupons where from_order = o.id) then raise exception 'Für diese Bestellung gibt es schon einen Rabatt.'; end if;
  select 'DUSO-' || string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', get_byte(b, i) % 32 + 1, 1), '') into c from generate_series(0, 5) i;
  insert into coupons (code, member_id, from_order, pct) values (c, m.id, o.id, o.rab_pct);
  update orders set price = price + rab_dias, rab_dias = 0, rab_pct = 0 where id = o.id;
  perform say(o.id, side(m), m.name, o.rab_pct || ' % Rabatt für später aufgehoben', true);
  return c;
end $$;
create or replace function public.duso_coupon_delete(p_token text, p_code text) returns void
language plpgsql security definer set search_path = shop, extensions, public as $$
begin
  perform me(p_token, array['chef']);
  delete from coupons where code = p_code and used_at is null;
end $$;

create or replace function public.duso_stats_reset(p_token text, p_was text default 'woche') returns void
language plpgsql security definer set search_path = shop, extensions, public as $$
begin
  perform me(p_token, array['chef']);
  if coalesce(p_was, '') not in ('tag','woche','monat') then raise exception 'Diesen Zeitraum gibt es nicht.'; end if;
  update settings set stats_tag = case when p_was = 'tag' then clock_timestamp() else stats_tag end,
    stats_since = case when p_was = 'woche' then clock_timestamp() else stats_since end,
    stats_monat = case when p_was = 'monat' then clock_timestamp() else stats_monat end where id = 1;
end $$;

-- Alles außer dem Sortiment. p_hash = letzter bekannter Stand; ist nichts neu, kommt nur {"same":true}.
create or replace function public.duso_state(p_token text, p_hash text default '') returns jsonb
language plpgsql security definer set search_path = shop, extensions, public as $$
declare m shop.members := me(p_token); r jsonb; h text;
begin
  if m.last_seen is null or m.last_seen < now() - interval '1 minute' then
    update members set last_seen = now() where id = m.id;
    -- Wer den Shop benutzt, bleibt eingeloggt
    update sessions set expires_at = now() + interval '1 year' where token_hash = hash_token(p_token);
    -- Chats von fertigen Bestellungen verschwinden 3 Tage nach der letzten Nachricht
    delete from messages where order_id in (select id from orders where status in ('geliefert','storniert') and updated_at < now() - interval '3 days');
  end if;
  select jsonb_build_object(
    'me', jsonb_build_object('name', m.name, 'role', m.role, 'prices', prices(m)),
    'settings', to_jsonb(s) - 'id' - 'stats_since' - 'stats_tag' - 'stats_monat' - 'notice',
    'orders', coalesce((select jsonb_agg(
        to_jsonb(o) - 'member_id' - 'customer_seen' - 'shop_seen' || jsonb_build_object(
          -- Platz in der Reihe: ist eine Bestellung fertig oder storniert, rücken die anderen auf
          'day_no', case when o.status not in ('geliefert','storniert') then (select count(*) from orders y where y.status not in ('geliefert','storniert') and y.id <= o.id) end,
          'unread', exists (select 1 from messages x where x.order_id = o.id and x.side <> side(m)
              and x.at > case when m.role = 'kunde' then o.customer_seen else o.shop_seen end),
          'messages', (select coalesce(jsonb_agg(jsonb_build_object('side', x.side, 'author', x.author,
              'body', x.body, 'event', x.is_event, 'at', x.at) order by x.id), '[]') from messages x where x.order_id = o.id)
        ) order by o.id desc)
      from (select * from orders where (m.role <> 'kunde' or member_id = m.id and status <> 'storniert')   -- Stornierte sind bei Kunden sofort weg
        -- Fertige und stornierte sind nach einem Tag bei allen weg. Die Zeile bleibt nur für den Wochenverdienst
        and (status not in ('geliefert','storniert') or coalesce(done_at, updated_at) > now() - interval '1 day')
        order by id desc limit 200) o), '[]')
    ,'gutscheine', coalesce((select jsonb_agg(jsonb_build_object('code', code, 'pct', pct, 'order', from_order) order by created_at)
        from coupons where member_id = m.id and used_at is null), '[]')
  ) into r from settings s;
  if m.role = 'chef' then
    r := r || jsonb_build_object(
      'members', (select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'role', role, 'active', active,
          'owner', is_owner, 'can_price', can_price, 'has_pass', pass is not null, 'pass', case when not is_owner then pass_text end, 'last_seen', date_trunc('hour', last_seen), 'is_me', id = m.id)
          order by not is_owner, role <> 'chef', role <> 'team', lower(name)) from members),
      'requests', coalesce((select jsonb_agg(jsonb_build_object('id', q.id, 'name', q.name, 'note', q.note, 'spielt', q.spielt,
          'at', q.created_at, 'messages', request_chat(q.id)) order by q.id) from requests q where q.member_id is null), '[]'),
      'rabatte', coalesce((select jsonb_agg(jsonb_build_object('code', c.code, 'name', x.name, 'pct', c.pct, 'order', c.from_order,
          'used', c.used_at is not null) order by c.used_at is not null, c.created_at desc) from coupons c join members x on x.id = c.member_id), '[]'),
      'stats', stats());
  end if;
  h := md5(r::text);
  if h = p_hash then return '{"same":true}'; end if;
  return r || jsonb_build_object('hash', h);
end $$;

-- ---------- Bestellen, Chat, Verhandeln ----------

-- p_cart: [{"id":1,"qty":2,"ench":{"mending":1}}, ...]  Preise rechnet immer die Datenbank aus.
create or replace function public.duso_order(p_token text, p_cart jsonb, p_delivery text, p_coords jsonb,
  p_wish text, p_note text, p_offer int, p_tip int default 0, p_code text default '',
  p_tip_items jsonb default '[]', p_offer_items jsonb default '[]') returns bigint
language plpgsql security definer set search_path = shop, extensions, public as $$
declare m shop.members := me(p_token); s shop.settings; c record; i shop.items;
        ls jsonb := '[]'; total bigint := 0; f int := 0; co jsonb; oid bigint; r int; v record; pr bigint; k shop.coupons; rab int := 0; ti jsonb := '[]'; oi jsonb := '[]';
begin
  select * into s from settings;
  if not s.is_open then raise exception 'Der Shop hat gerade zu.'; end if;
  if jsonb_typeof(p_cart) is distinct from 'array' or jsonb_array_length(p_cart) not between 1 and 60 then
    raise exception 'Dein Warenkorb ist leer oder zu voll.';
  end if;
  -- Höchstens 10 offene Bestellungen pro Person und 15 im ganzen Shop. Die Sperre verhindert, dass zwei
  -- Leute gleichzeitig darüber kommen oder dieselbe Tagesnummer kriegen.
  perform pg_advisory_xact_lock(20261228);
  if (select count(*) from orders where kind = 'kauf' and status not in ('geliefert','storniert')) >= 15 then
    raise exception 'Gerade sind schon 15 Bestellungen offen. Versuch es später nochmal.';
  end if;
  if (select count(*) from orders where kind = 'kauf' and member_id = m.id and status not in ('geliefert','storniert')) >= 10 then
    raise exception 'Du hast schon 10 offene Bestellungen. Warte, bis welche fertig sind.';
  end if;
  for c in select (x->>'id')::bigint id, coalesce(nullif(x->'ench', 'null'), '{}') en, sum((x->>'qty')::int) qty, bool_and((x->>'qty')::int > 0) pos
             from jsonb_array_elements(p_cart) x group by 1, 2 order by 1, 2 loop
    if not c.pos or c.qty > 9999 then raise exception 'Die Menge passt nicht.'; end if;
    select * into i from items where id = c.id and visible and not gone for update;
    if i.id is null then raise exception 'Ein Item gibt es nicht mehr. Nimm es aus dem Warenkorb.'; end if;
    if i.stock is not null then
      if i.stock < c.qty then raise exception 'Von "%" sind nur noch % da.', i.name, i.stock; end if;
      r := bump();
      update items set stock = stock - c.qty, rev = r where id = i.id;
    end if;
    select * into v from enchant(coalesce(i.key, i.icon), c.en);
    pr := i.price::bigint + v.cost::bigint * i.amount;
    total := total + pr * c.qty;
    ls := ls || jsonb_build_object('item_id', i.id, 'name', i.name, 'amount', i.amount, 'price', pr,
      'qty', c.qty, 'sum', pr * c.qty, 'ench', v.label);
  end loop;
  if total > 100000000 then raise exception 'Das ist zu viel auf einmal.'; end if;
  if p_delivery is distinct from 'koordinaten' and not s.pickup_on then raise exception 'Abholen geht gerade nicht. Lass es dir zu deinen Koordinaten liefern.'; end if;
  if p_delivery = 'koordinaten' then
    f := s.delivery_fee;
    if coalesce(p_coords->>'x', '') !~ '^-?\d{1,8}$' or coalesce(p_coords->>'z', '') !~ '^-?\d{1,8}$'
       or coalesce(p_coords->>'y', '') !~ '^(-?\d{1,4})?$'
       or coalesce(p_coords->>'dim', '') not in ('Overworld', 'Nether', 'End') then
      raise exception 'Trag deine Koordinaten als Zahlen ein (X und Z müssen sein).';
    end if;
    co := jsonb_build_object('x', p_coords->>'x', 'y', coalesce(p_coords->>'y', ''), 'z', p_coords->>'z', 'dim', p_coords->>'dim');
  end if;
  if p_offer is not null and p_offer not between 0 and 100000000 then raise exception 'Das Angebot passt nicht.'; end if;
  if coalesce(p_tip, 0) not between 0 and 1000000 then raise exception 'Das Trinkgeld passt nicht.'; end if;
  -- Items als Trinkgeld: höchstens 5 verschiedene. Sie kommen von der Person selbst, das Lager ändert sich nicht.
  if jsonb_typeof(coalesce(p_tip_items, '[]')) <> 'array' or jsonb_array_length(coalesce(p_tip_items, '[]')) > 5 then
    raise exception 'Höchstens 5 verschiedene Items als Trinkgeld.';
  end if;
  for c in select (x->>'id')::bigint id, sum((x->>'qty')::int) qty, bool_and(coalesce((x->>'qty')::int, 0) > 0) pos
             from jsonb_array_elements(coalesce(p_tip_items, '[]')) x group by 1 order by 1 loop
    if not c.pos or c.qty > 9999 then raise exception 'Die Menge beim Trinkgeld passt nicht.'; end if;
    select * into i from items where id = c.id and visible and not gone;
    if i.id is null then raise exception 'Ein Item beim Trinkgeld gibt es nicht mehr.'; end if;
    ti := ti || jsonb_build_object('item_id', i.id, 'name', i.name, 'qty', c.qty);
  end loop;
  -- Items als Bezahlung gehören zu einem Preisvorschlag, der Shop muss also erst Ja sagen
  if jsonb_typeof(coalesce(p_offer_items, '[]')) <> 'array' or jsonb_array_length(coalesce(p_offer_items, '[]')) > 5 then
    raise exception 'Höchstens 5 verschiedene Items anbieten.';
  end if;
  if p_offer is null and jsonb_array_length(coalesce(p_offer_items, '[]')) > 0 then raise exception 'Das Angebot passt nicht.'; end if;
  for c in select (x->>'id')::bigint id, sum((x->>'qty')::int) qty, bool_and(coalesce((x->>'qty')::int, 0) > 0) pos
             from jsonb_array_elements(coalesce(p_offer_items, '[]')) x group by 1 order by 1 loop
    if not c.pos or c.qty > 9999 then raise exception 'Das Angebot passt nicht.'; end if;
    select * into i from items where id = c.id and visible and not gone;
    if i.id is null then raise exception 'Ein angebotenes Item gibt es nicht mehr.'; end if;
    oi := oi || jsonb_build_object('item_id', i.id, 'name', i.name, 'qty', c.qty);
  end loop;
  if btrim(coalesce(p_code, '')) <> '' then
    if p_offer is not null then raise exception 'Rabattcode und eigener Preis gehen nicht zusammen.'; end if;
    select * into k from coupons where code = upper(btrim(p_code)) and member_id = m.id for update;
    if k.code is null then raise exception 'Diesen Rabattcode gibt es nicht.'; end if;
    if k.used_at is not null then raise exception 'Dieser Rabattcode ist schon eingelöst.'; end if;
    rab := greatest(0, least(total - 1, (total * k.pct + 99) / 100));  -- aufgerundet, mindestens 1 Dia bleibt
  end if;
  insert into orders (day_no, member_id, customer, lines, list_price, discount, coupon, fee, price, offer, offer_by, delivery, coords, wish_time, tip, tip_items, offer_items)
  values ((select coalesce(max(day_no), 0) + 1 from orders where (created_at at time zone 'Europe/Berlin')::date = (now() at time zone 'Europe/Berlin')::date),
          m.id, m.name, ls, total, rab, coalesce(k.code, ''), f, total - rab + f, p_offer, case when p_offer is not null then 'kunde' end,
          p_delivery, co, left(btrim(coalesce(p_wish, '')), 60), coalesce(p_tip, 0), ti, oi) returning id into oid;
  if k.code is not null then update coupons set used_order = oid, used_at = now() where code = k.code; end if;
  perform say(oid, 'kunde', m.name, 'Bestellung aufgegeben', true);
  if p_offer is not null then perform say(oid, 'kunde', m.name, 'Preisvorschlag: ' || p_offer || ' Dias' || case when oi <> '[]' then ' und Items' else '' end, true); end if;
  if btrim(coalesce(p_note, '')) <> '' then perform say(oid, 'kunde', m.name, left(btrim(p_note), 500), false); end if;
  return oid;
end $$;

-- Jemand verkauft Items an den Shop. Geht nur mit Items, für die ein Ankaufspreis eingestellt ist.
-- p_price Dias für p_amount Stück ist der Preis, den die Person gesehen hat.
create or replace function public.duso_sell(p_token text, p_id bigint, p_qty int, p_price int, p_amount int, p_note text default '') returns bigint
language plpgsql security definer set search_path = shop, extensions, public as $$
declare m shop.members := me(p_token); i shop.items; total bigint; oid bigint;
begin
  if not (select is_open from settings) then raise exception 'Der Shop hat gerade zu.'; end if;
  if p_qty is null or p_qty not between 1 and 9999 then raise exception 'Die Menge passt nicht.'; end if;
  perform pg_advisory_xact_lock(20261228);
  if (select count(*) from orders where kind = 'verkauf' and status not in ('geliefert','storniert')) >= 15 then
    raise exception 'Gerade sind schon 15 Verkäufe offen. Versuch es später nochmal.';
  end if;
  if (select count(*) from orders where kind = 'verkauf' and member_id = m.id and status not in ('geliefert','storniert')) >= 10 then
    raise exception 'Du hast schon 10 offene Verkäufe. Warte, bis welche fertig sind.';
  end if;
  select * into i from items where id = p_id and visible and not gone and buy_price is not null;
  if i.id is null then raise exception 'Das kaufen wir gerade nicht an.'; end if;
  if i.buy_price is distinct from p_price or i.buy_amount is distinct from p_amount then raise exception 'Der Preis hat sich gerade geändert. Schau nochmal.'; end if;
  total := i.buy_price::bigint * p_qty;
  if total > 100000000 then raise exception 'Das ist zu viel auf einmal.'; end if;
  insert into orders (kind, day_no, member_id, customer, lines, list_price, price, delivery)
  values ('verkauf', (select coalesce(max(day_no), 0) + 1 from orders where (created_at at time zone 'Europe/Berlin')::date = (now() at time zone 'Europe/Berlin')::date),
    m.id, m.name, jsonb_build_array(jsonb_build_object('item_id', i.id, 'name', i.name, 'amount', i.buy_amount, 'price', i.buy_price, 'qty', p_qty, 'sum', total, 'ench', '')),
    total, total, 'abholung') returning id into oid;
  perform say(oid, 'kunde', m.name, 'Will verkaufen', true);
  if btrim(coalesce(p_note, '')) <> '' then perform say(oid, 'kunde', m.name, left(btrim(p_note), 500), false); end if;
  return oid;
end $$;

create or replace function public.duso_message(p_token text, p_order bigint, p_body text) returns void
language plpgsql security definer set search_path = shop, extensions, public as $$
declare m shop.members := me(p_token); o shop.orders := get_order(m, p_order);
begin
  if btrim(coalesce(p_body, '')) = '' then raise exception 'Schreib erst was rein.'; end if;
  if (select count(*) from messages where order_id = o.id) >= 500 then raise exception 'Dieser Chat ist voll.'; end if;
  perform say(o.id, side(m), m.name, left(btrim(p_body), 500), false);
end $$;

create or replace function public.duso_seen(p_token text, p_order bigint) returns void
language plpgsql security definer set search_path = shop, extensions, public as $$
declare m shop.members := me(p_token); o shop.orders := get_order(m, p_order);
begin
  if m.role = 'kunde' then update orders set customer_seen = clock_timestamp() where id = o.id;
  else update orders set shop_seen = clock_timestamp() where id = o.id; end if;
end $$;

create or replace function public.duso_offer(p_token text, p_order bigint, p_amount int) returns void
language plpgsql security definer set search_path = shop, extensions, public as $$
declare m shop.members := me(p_token); o shop.orders := get_order(m, p_order);
begin
  if o.status <> 'neu' then raise exception 'Der Preis steht schon fest.'; end if;
  if p_amount is null or p_amount not between 0 and 100000000 then raise exception 'Gib eine Zahl an Dias ein.'; end if;
  -- Angebotene Items bleiben beim eigenen neuen Vorschlag dabei, ein Gegenvorschlag vom Shop ist nur in Dias
  update orders set offer = p_amount, offer_by = side(m), offer_items = case when side(m) = 'kunde' then offer_items else '[]' end where id = o.id;
  perform say(o.id, side(m), m.name, 'Preisvorschlag: ' || p_amount || ' Dias', true);
end $$;

-- p_amount ist der Betrag, den die Person gesehen hat. Wurde er inzwischen geändert, gilt das Ja nicht.
create or replace function public.duso_answer(p_token text, p_order bigint, p_amount int, p_yes boolean) returns void
language plpgsql security definer set search_path = shop, extensions, public as $$
declare m shop.members := me(p_token); o shop.orders := get_order(m, p_order);
begin
  if o.status <> 'neu' or o.offer is null then raise exception 'Hier ist kein Vorschlag mehr offen.'; end if;
  if o.offer_by = side(m) then raise exception 'Auf deinen eigenen Vorschlag muss die andere Seite antworten.'; end if;
  if o.offer is distinct from p_amount then raise exception 'Der Vorschlag wurde gerade geändert. Schau nochmal.'; end if;
  -- Der neue Preis ist fest, ein Rabatt von vorher steckt da schon mit drin
  update orders set price = case when p_yes then offer else price end, rab_pct = case when p_yes then 0 else rab_pct end, rab_dias = case when p_yes then 0 else rab_dias end, pay_items = case when p_yes then offer_items else pay_items end,
    offer = null, offer_by = null, offer_items = '[]' where id = o.id;
  perform say(o.id, side(m), m.name,
    case when p_yes then 'Deal! Neuer Preis: ' || p_amount || ' Dias' || case when o.offer_items <> '[]' then ' und Items' else '' end
      when side(m) = 'shop' then 'Nein, es bleibt bei ' || o.price || ' Dias' else p_amount || ' Dias abgelehnt' end, true);
end $$;

create or replace function public.duso_status(p_token text, p_order bigint, p_status text) returns void
language plpgsql security definer set search_path = shop, extensions, public as $$
declare m shop.members := me(p_token); o shop.orders := get_order(m, p_order);
        v boolean := o.kind = 'verkauf'; r int;
        steps text[] := case when o.kind = 'verkauf' then array['neu','angenommen','geliefert'] else array['neu','angenommen','vorbereitung','unterwegs','geliefert'] end;
begin
  if o.status in ('geliefert','storniert') then raise exception 'Diese Bestellung ist schon abgeschlossen.'; end if;
  if p_status = 'storniert' then
    -- Kunden: Bestellungen bis zur Vorbereitung, Verkäufe bis zur Annahme
    if m.role = 'kunde' and o.status <> 'neu' and (v or o.status <> 'angenommen') then
      raise exception '%', case when v then 'Schon angenommen.' else 'Wird schon vorbereitet.' end || ' Schreib in den Chat, wenn du stornieren willst.';
    end if;
    if not v then perform restock(o.lines); end if;
    update coupons set used_order = null, used_at = null where used_order = o.id;  -- Rabatt gibt es zurück
    delete from coupons where from_order = o.id and used_at is null;  -- aufgehobener Rabatt gehört zu dieser Bestellung
  else
    -- Kunden dürfen nur bestätigen, dass sie ihre Sachen haben
    if m.role = 'kunde' and not (o.status = 'unterwegs' and p_status = 'geliefert') then raise exception 'Das darfst du nicht.'; end if;
    if coalesce(array_position(steps, p_status), 0) <= array_position(steps, o.status) or (v and p_status = 'geliefert' and o.status <> 'angenommen') then
      raise exception 'Dieser Schritt geht hier nicht.';
    end if;
    if o.offer is not null then raise exception 'Klärt zuerst den offenen Preisvorschlag.'; end if;
  end if;
  -- Angekaufte Items kommen ins Lager, wenn es für das Item gezählt wird
  if v and p_status = 'geliefert' then
    r := bump();
    update items i set stock = least(1000000, i.stock + l.n / i.amount), rev = r
      from (select (x->>'item_id')::bigint id, (x->>'qty')::bigint * (x->>'amount')::bigint n from jsonb_array_elements(o.lines) x) l
     where i.id = l.id and i.stock is not null;
  end if;
  update orders set status = p_status, offer = null, offer_by = null, offer_items = '[]', done_at = case when p_status in ('geliefert','storniert') then now() end where id = o.id;
  perform say(o.id, side(m), m.name, case when v then case p_status when 'angenommen' then 'Verkauf angenommen' when 'geliefert' then 'Items bekommen und bezahlt' else 'Verkauf storniert' end else case p_status
    when 'angenommen' then 'Bestellung angenommen'
    when 'vorbereitung' then 'Wird gerade vorbereitet'
    when 'unterwegs' then case o.delivery when 'abholung' then 'Liegt zur Abholung bereit' else 'Wird gerade versendet' end
    when 'geliefert' then case o.delivery when 'abholung' then 'Abgeholt' else 'Ist angekommen' end
    else 'Bestellung storniert' end end, true);
end $$;

-- Zum Abholen bereit: das Team sagt, in welchem Schließfach die Sachen liegen (geht auch danach noch zu ändern)
create or replace function public.duso_locker(p_token text, p_order bigint, p_n int) returns void
language plpgsql security definer set search_path = shop, extensions, public as $$
declare m shop.members := me(p_token, array['team','chef']); o shop.orders := get_order(m, p_order);
begin
  if p_n is null or p_n not between 1 and 3 then raise exception 'Es gibt nur Schließfach 1, 2 und 3.'; end if;
  if o.kind <> 'kauf' or o.delivery <> 'abholung' or o.status not in ('vorbereitung','unterwegs') then raise exception 'Hier geht gerade kein Schließfach.'; end if;
  if o.status = 'vorbereitung' then perform public.duso_status(p_token, o.id, 'unterwegs'); end if;
  if o.locker is not distinct from p_n then return; end if;
  update orders set locker = p_n where id = o.id;
  perform say(o.id, 'shop', m.name, 'Dein Paket liegt in Schließfach ' || p_n || '. Leg deine Bezahlung einfach da rein.', true);
end $$;

create or replace function public.duso_eta(p_token text, p_order bigint, p_eta text) returns void
language plpgsql security definer set search_path = shop, extensions, public as $$
declare m shop.members := me(p_token, array['team','chef']); o shop.orders := get_order(m, p_order);
        e text := left(btrim(coalesce(p_eta, '')), 60);
begin
  if o.status in ('geliefert','storniert') then raise exception 'Diese Bestellung ist schon abgeschlossen.'; end if;
  update orders set eta = e where id = o.id;
  perform say(o.id, 'shop', m.name, case when e = '' then 'Lieferzeit wieder offen' else 'Lieferzeit: ' || e end, true);
end $$;

-- ---------- Sortiment (Owner und Team mit Erlaubnis), danach: nur Owner ----------

create or replace function public.duso_item_save(p_token text, p_item jsonb) returns bigint
language plpgsql security definer set search_path = shop, extensions, public as $$
declare m shop.members := me_prices(p_token); iid bigint := (p_item->>'id')::bigint;
        n text := left(btrim(coalesce(p_item->>'name', '')), 60);
        cat text := left(btrim(coalesce(p_item->>'category', '')), 40);
        ic text := btrim(coalesce(p_item->>'icon', ''));
        a int := (p_item->>'amount')::int; p int := (p_item->>'price')::int; st int := (p_item->>'stock')::int;
        v boolean := coalesce((p_item->>'visible')::boolean, true);
        r int;
begin
  if n = '' or cat = '' then raise exception 'Name und Kategorie müssen ausgefüllt sein.'; end if;
  if a is null or a not between 1 and 100000 then raise exception 'Die Stückzahl passt nicht.'; end if;
  if p is null or p not between 0 and 1000000 then raise exception 'Der Preis passt nicht.'; end if;
  if st < 0 then raise exception 'Der Lagerstand passt nicht.'; end if;
  if ic <> '' and ic !~ '^(https://|data:image/(png|webp|jpeg);base64,|[a-z0-9_.-]+:[a-z0-9_/.-]+$)' then
    raise exception 'Das Bild passt nicht.';
  end if;
  if length(ic) > 90000 then raise exception 'Das Bild ist zu groß.'; end if;
  r := bump();
  if iid is null then
    insert into items (name, category, icon, amount, price, stock, visible, checked, rev)
    values (n, cat, ic, a, p, st, v, true, r) returning id into iid;
  else
    update items set name = n, category = cat, icon = ic, amount = a, price = p, stock = st,
      visible = v, checked = true, changed_at = case when price is distinct from p then now() else changed_at end, rev = r where id = iid and not gone;
    if not found then raise exception 'Das Item gibt es nicht mehr.'; end if;
  end if;
  return iid;
end $$;

-- Mehrere Items auf einmal ändern. p_patch darf enthalten: price, visible, factor (Prozent vom Preis), stock (Lager, null = nicht gezählt), buy (Dias im Ankauf, null = kaufen wir nicht) mit buy_n (für wie viele Stück)
create or replace function public.duso_items_patch(p_token text, p_ids jsonb, p_patch jsonb) returns int
language plpgsql security definer set search_path = shop, extensions, public as $$
declare r int; c int; p int := (p_patch->>'price')::int;
        v boolean := (p_patch->>'visible')::boolean; f int := (p_patch->>'factor')::int;
begin
  perform me_prices(p_token);
  if p not between 0 and 1000000 then raise exception 'Der Preis passt nicht.'; end if;
  if f not between 1 and 10000 then raise exception 'Der Wert passt nicht.'; end if;
  if (p_patch->>'stock')::int not between 0 and 1000000 then raise exception 'Der Lagerstand passt nicht.'; end if;
  if (p_patch->>'buy')::int not between 1 and 1000000 then raise exception 'Der Ankaufspreis passt nicht.'; end if;
  if (p_patch->>'buy_n')::int not between 1 and 100000 then raise exception 'Die Stückzahl passt nicht.'; end if;
  r := bump();
  update items set rev = r, visible = coalesce(v, visible),
    buy_price = case when p_patch ? 'buy' then (p_patch->>'buy')::int else buy_price end,
    buy_amount = coalesce((p_patch->>'buy_n')::int, buy_amount),
    stock = case when p_patch ? 'stock' then (p_patch->>'stock')::int else stock end,
    price = case when p is not null then p
                 when f is not null then least(1000000, greatest(1, round(price::numeric * f / 100)))
                 else price end,
    checked = checked or p is not null,
    changed_at = case when p is not null or f is not null then now() else changed_at end
  where not gone and id in (select x::bigint from jsonb_array_elements_text(p_ids) x);
  get diagnostics c = row_count;
  return c;
end $$;

-- Dias pro Stufe für Verzauberungen ändern: {"mending":25, ...}
create or replace function public.duso_enchants(p_token text, p_prices jsonb) returns void
language plpgsql security definer set search_path = shop, extensions, public as $$
begin
  perform me_prices(p_token);
  if exists (select 1 from jsonb_each_text(p_prices) x where x.value !~ '^\d{1,5}$') then raise exception 'Der Preis passt nicht.'; end if;
  update settings set enchants = (select jsonb_agg(case when p_prices ? (e->>'k') then e || jsonb_build_object('p', (p_prices->>(e->>'k'))::int) else e end order by o)
    from jsonb_array_elements(enchants) with ordinality t(e, o)) where id = 1;
end $$;

-- Katalog einlesen: [[key, name, kategorie, preis, sichtbar], ...]. Was schon da ist oder gelöscht wurde, bleibt wie es ist.
create or replace function public.duso_import(p_token text, p_rows jsonb) returns int
language plpgsql security definer set search_path = shop, extensions, public as $$
declare r int; c int;
begin
  perform me_prices(p_token);
  r := bump();
  insert into items (key, icon, name, category, price, visible, rev)
  select x->>0, coalesce(x->>5, x->>0), left(x->>1, 60), left(x->>2, 40), (x->>3)::int, (x->>4) = '1', r
    from jsonb_array_elements(p_rows) with ordinality t(x, n)
   where x->>0 ~ '^[a-z0-9_.-]+:[a-z0-9_/.-]+$' order by n
  on conflict (key) do nothing;
  get diagnostics c = row_count;
  return c;
end $$;

create or replace function public.duso_item_delete(p_token text, p_id bigint) returns void
language plpgsql security definer set search_path = shop, extensions, public as $$
declare r int;
begin
  perform me_prices(p_token);
  r := bump();
  update items set gone = true, rev = r where id = p_id;
end $$;

-- p_pass: null = nicht ändern, sonst neues Passwort. Jeder braucht ein eigenes.
create or replace function public.duso_member_save(p_token text, p_id bigint, p_name text, p_role text,
  p_active boolean, p_pass text, p_can_price boolean) returns void
language plpgsql security definer set search_path = shop, extensions, public as $$
declare m shop.members := me(p_token, array['chef']); n text := check_name(p_name); old shop.members; h text;
begin
  if exists (select 1 from members where lower(name) = lower(n) and id is distinct from p_id) then
    raise exception '% steht schon auf der Liste.', n;
  end if;
  if p_id is not null then
    select * into old from members where id = p_id for update;
    if old.id is null then raise exception 'Diese Person gibt es nicht mehr.'; end if;
    if old.is_owner and old.id <> m.id then raise exception 'Den Owner kann nur er selbst ändern.'; end if;
    if old.id = m.id and (p_role <> 'chef' or not p_active) then
      raise exception 'Du kannst dich nicht selbst rauswerfen.';
    end if;
  end if;
  if p_role not in ('kunde','team') and not coalesce(old.is_owner, false) then raise exception 'Diese Rolle gibt es nicht.'; end if;
  if p_pass is null then
    if p_id is null or (old.pass is null and p_active) then raise exception 'Gib der Person ein eigenes Passwort.'; end if;
    if p_role = 'team' and old.role <> 'team' and length(coalesce(old.pass_text, '')) < 8 then
      raise exception 'Leute im Team brauchen ein Passwort mit mindestens 8 Zeichen.';
    end if;
    h := old.pass;
  else
    if lower(btrim(p_pass)) = 'duso express' then raise exception 'Nimm ein anderes Passwort. Duso Express errät jeder.'; end if;
    if btrim(p_pass) <> p_pass then raise exception 'Das Passwort darf nicht mit einem Leerzeichen anfangen oder aufhören.'; end if;
    h := hash_pass(p_pass, case when p_role = 'kunde' then 4 else 8 end);
  end if;
  if p_id is null then
    insert into members (name, role, active, pass, pass_text, can_price)
    values (n, p_role, p_active, h, p_pass, p_role = 'team' and coalesce(p_can_price, false));
    delete from requests where lower(name) = lower(n);
  else
    update members set name = n, role = p_role, active = p_active, pass = h,
      pass_text = case when is_owner then null else coalesce(p_pass, pass_text) end,
      can_price = p_role = 'team' and coalesce(p_can_price, false) where id = p_id;
    if p_id <> m.id and (not p_active or p_pass is not null) then
      delete from sessions where member_id = p_id;
      delete from requests where member_id = p_id;
    end if;
  end if;
end $$;

create or replace function public.duso_member_delete(p_token text, p_id bigint) returns void
language plpgsql security definer set search_path = shop, extensions, public as $$
declare m shop.members := me(p_token, array['chef']);
begin
  if p_id = m.id then raise exception 'Du kannst dich nicht selbst rauswerfen.'; end if;
  if exists (select 1 from members where id = p_id and is_owner) then raise exception 'Den Owner kann niemand entfernen.'; end if;
  delete from members where id = p_id;
end $$;

-- Anfrage ablehnen. Annehmen läuft über duso_member_save, weil dabei ein Passwort vergeben wird.
create or replace function public.duso_request_delete(p_token text, p_id bigint) returns void
language plpgsql security definer set search_path = shop, extensions, public as $$
begin
  perform me(p_token, array['chef']);
  delete from requests where id = p_id;
end $$;

create or replace function public.duso_settings(p_token text, p_set jsonb) returns void
language plpgsql security definer set search_path = shop, extensions, public as $$
begin
  perform me(p_token, array['chef']);
  update settings set pickup_place = left(btrim(coalesce(p_set->>'pickup_place', '')), 120),
    is_open = coalesce((p_set->>'is_open')::boolean, true), pickup_on = coalesce((p_set->>'pickup_on')::boolean, pickup_on)
    where id = 1;
end $$;

-- Besucher der Webseite dürfen genau die duso_...-Funktionen aufrufen, sonst nichts.
do $$
declare f record;
begin
  for f in select p.oid::regprocedure sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.proname like 'duso\_%' loop
    execute format('revoke all on function %s from public', f.sig);
    execute format('grant execute on function %s to anon, authenticated', f.sig);
  end loop;
end $$;

notify pgrst, 'reload schema';
