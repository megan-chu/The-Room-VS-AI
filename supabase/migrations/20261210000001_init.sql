-- The Room vs The AI: initial schema
-- Lobby -> battle -> victory loop, shared projector minions, per-player unlocks,
-- atomic boss damage, audit trail. Idempotent: safe to run more than once.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table if not exists public.game_state (
  id              int primary key default 1 check (id = 1),
  status          text not null default 'waiting' check (status in ('waiting', 'active', 'victory')),
  hp              int  not null default 5000,
  max_hp          int  not null default 5000,
  boss_form       text not null default 'kraken' check (boss_form in ('kraken', 'megalodon', 'kong', 'hydra')),
  boss_title      text not null default 'THE DEEP-SEA KRAKEN',
  immune_element  text not null default 'none' check (immune_element in ('none', 'fire', 'ice', 'lightning')),
  weak_element    text not null default 'lightning' check (weak_element in ('none', 'fire', 'ice', 'lightning')),
  target_zone     text not null default 'none' check (target_zone in ('none', 'left', 'center', 'right')),
  last_taunt      text not null default 'Marina Bay belongs to the abyss! Show me what you have!',
  starts_at       timestamptz,
  last_adapted_at timestamptz,
  updated_at      timestamptz not null default now()
);

insert into public.game_state (id) values (1) on conflict (id) do nothing;

create table if not exists public.players (
  id           uuid primary key references auth.users (id) on delete cascade,
  zone         text not null check (zone in ('left', 'center', 'right')),
  unlocked     text[] not null default array['water'],
  minion_kills int  not null default 0,
  ult_charge   int  not null default 0 check (ult_charge between 0 and 100),
  tools        text[] not null default '{}',
  double_until timestamptz,
  rapid_until  timestamptz,
  shield_until timestamptz,
  joined_at    timestamptz not null default now(),
  last_seen    timestamptz not null default now()
);

create table if not exists public.minions (
  id         uuid primary key default gen_random_uuid(),
  kind       text not null check (kind in ('slime', 'bat', 'crab')),
  hp         int  not null,
  max_hp     int  not null,
  drop_tool  text not null check (drop_tool in ('double', 'shield', 'rapid')),
  lane       real not null default 0.5,          -- horizontal position 0..1 on the stage
  alive      boolean not null default true,
  hitters    uuid[] not null default '{}',
  killed_by  uuid,
  spawned_at timestamptz not null default now(),
  killed_at  timestamptz
);

create index if not exists minions_alive_idx on public.minions (spawned_at) where alive;

create table if not exists public.attacks (
  id         uuid primary key default gen_random_uuid(),
  element    text not null check (element in ('water', 'fire', 'ice', 'lightning')),
  zone       text not null check (zone in ('left', 'center', 'right')),
  target     text not null default 'boss' check (target in ('boss', 'minion', 'ultimate')),
  damage     int  not null,
  player_id  uuid,
  created_at timestamptz not null default now()
);

create index if not exists attacks_created_at_idx on public.attacks (created_at desc);
create index if not exists attacks_player_recent_idx on public.attacks (player_id, created_at desc);

-- Audit trail: every AI decision
create table if not exists public.boss_adaptations (
  id            uuid primary key default gen_random_uuid(),
  created_at    timestamptz not null default now(),
  window_stats  jsonb not null,
  model         text not null,
  raw_output    jsonb,
  applied       jsonb not null,
  taunt         text not null,
  llm_ms        int,
  tts_ms        int,
  tts_ok        boolean not null default false,
  fallback_used boolean not null default false
);

-- Audit trail: host / game actions
create table if not exists public.game_events (
  id         uuid primary key default gen_random_uuid(),
  type       text not null check (type in ('lobby_open', 'battle_start', 'hp_preset', 'simulate_on',
                                            'simulate_off', 'victory', 'adapt_skipped', 'ultimate')),
  details    jsonb not null default '{}',
  actor      uuid,
  created_at timestamptz not null default now()
);

-- Host allowlist (insert your host email via the SQL editor; see README)
create table if not exists public.game_hosts (
  email text primary key
);

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

create or replace function public.is_host()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((auth.jwt() ->> 'is_anonymous')::boolean, true) = false
     and exists (select 1 from public.game_hosts h where lower(h.email) = lower(auth.jwt() ->> 'email'));
$$;

create or replace function public.require_host()
returns void
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_host() then
    raise exception 'host only' using errcode = '42501';
  end if;
end;
$$;

-- Rate limit: max 15 actions per player per second (abuse guard; the client throttles to 12/s).
create or replace function public.over_rate_limit(p_player uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select count(*) >= 15
  from public.attacks
  where player_id = p_player and created_at > now() - interval '1 second';
$$;

-- Unlock order for elements, earned through minion kill credit.
create or replace function public.unlocks_for_kills(p_kills int)
returns text[]
language sql
immutable
as $$
  select array['water']
      || case when p_kills >= 2 then array['fire'] else '{}'::text[] end
      || case when p_kills >= 4 then array['ice'] else '{}'::text[] end
      || case when p_kills >= 6 then array['lightning'] else '{}'::text[] end;
$$;

-- ---------------------------------------------------------------------------
-- Player RPCs
-- ---------------------------------------------------------------------------

create or replace function public.join_game(p_zone text)
returns public.players
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.players;
begin
  if v_uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  if p_zone not in ('left', 'center', 'right') then raise exception 'bad zone'; end if;

  insert into public.players (id, zone)
  values (v_uid, p_zone)
  on conflict (id) do update set zone = excluded.zone, last_seen = now()
  returning * into v_row;

  return v_row;
end;
$$;

create or replace function public.register_attack(p_element text, p_zone text default null)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid     uuid := auth.uid();
  v_player  public.players;
  v_state   public.game_state;
  v_damage  int;
  v_new_hp  int;
  v_status  text;
begin
  if v_uid is null then raise exception 'not signed in' using errcode = '28000'; end if;

  select * into v_player from public.players where id = v_uid;
  if not found then raise exception 'join first'; end if;

  select * into v_state from public.game_state where id = 1;
  if v_state.status <> 'active' then
    return json_build_object('damage', 0, 'new_hp', v_state.hp, 'status', v_state.status, 'reason', 'not_active');
  end if;

  if not (p_element = any (v_player.unlocked)) then
    return json_build_object('damage', 0, 'new_hp', v_state.hp, 'status', v_state.status, 'reason', 'locked');
  end if;

  if public.over_rate_limit(v_uid) then
    return json_build_object('damage', 0, 'new_hp', v_state.hp, 'status', v_state.status, 'reason', 'rate_limited');
  end if;

  v_damage := case
    when p_element = 'water' then 5
    when p_element = v_state.immune_element then 0
    when p_element = v_state.weak_element then 25
    else 10
  end;

  if v_player.double_until is not null and v_player.double_until > now() then
    v_damage := v_damage * 2;
  end if;

  -- Boss is attacking your wing: half damage unless shielded.
  if v_state.target_zone = v_player.zone
     and (v_player.shield_until is null or v_player.shield_until <= now()) then
    v_damage := ceil(v_damage / 2.0)::int;
  end if;

  update public.game_state
     set hp = greatest(0, hp - v_damage),
         status = case when hp - v_damage <= 0 then 'victory' else status end,
         updated_at = now()
   where id = 1 and status = 'active'
  returning hp, status into v_new_hp, v_status;

  if not found then
    select hp, status into v_new_hp, v_status from public.game_state where id = 1;
    return json_build_object('damage', 0, 'new_hp', v_new_hp, 'status', v_status, 'reason', 'not_active');
  end if;

  insert into public.attacks (element, zone, target, damage, player_id)
  values (p_element, v_player.zone, 'boss', v_damage, v_uid);

  if v_status = 'victory' then
    insert into public.game_events (type, details, actor)
    values ('victory', json_build_object('final_blow', v_uid, 'zone', v_player.zone)::jsonb, v_uid);
  end if;

  return json_build_object('damage', v_damage, 'new_hp', v_new_hp, 'status', v_status);
end;
$$;

create or replace function public.hit_minion(p_element text)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid     uuid := auth.uid();
  v_player  public.players;
  v_status  text;
  v_minion  public.minions;
  v_damage  int;
  v_killed  boolean := false;
  v_drop    text := null;
begin
  if v_uid is null then raise exception 'not signed in' using errcode = '28000'; end if;

  select * into v_player from public.players where id = v_uid;
  if not found then raise exception 'join first'; end if;

  select status into v_status from public.game_state where id = 1;
  if v_status <> 'active' then
    return json_build_object('hit', false, 'reason', 'not_active');
  end if;

  if not (p_element = any (v_player.unlocked)) then
    return json_build_object('hit', false, 'reason', 'locked');
  end if;

  if public.over_rate_limit(v_uid) then
    return json_build_object('hit', false, 'reason', 'rate_limited');
  end if;

  -- Auto-target the oldest living minion; skip ones locked by concurrent hits, else wait.
  select * into v_minion from public.minions
   where alive order by spawned_at limit 1 for update skip locked;
  if not found then
    select * into v_minion from public.minions
     where alive order by spawned_at limit 1 for update;
  end if;
  if not found then
    return json_build_object('hit', false, 'reason', 'no_minions');
  end if;

  v_damage := case when p_element = 'water' then 5 else 10 end;
  if v_player.double_until is not null and v_player.double_until > now() then
    v_damage := v_damage * 2;
  end if;

  update public.minions
     set hp = greatest(0, hp - v_damage),
         hitters = case when v_uid = any (hitters) then hitters else array_append(hitters, v_uid) end,
         alive = (hp - v_damage) > 0,
         killed_by = case when (hp - v_damage) <= 0 then v_uid else killed_by end,
         killed_at = case when (hp - v_damage) <= 0 then now() else killed_at end
   where id = v_minion.id
  returning * into v_minion;

  insert into public.attacks (element, zone, target, damage, player_id)
  values (p_element, v_player.zone, 'minion', v_damage, v_uid);

  if not v_minion.alive then
    v_killed := true;
    v_drop := v_minion.drop_tool;

    -- Every hitter gets kill credit, unlock progress and ultimate charge.
    update public.players
       set minion_kills = minion_kills + 1,
           unlocked = public.unlocks_for_kills(minion_kills + 1),
           ult_charge = least(100, ult_charge + 25)
     where id = any (v_minion.hitters);

    -- The final blow also earns the minion's tool drop.
    update public.players
       set tools = array_append(tools, v_drop)
     where id = v_uid;
  end if;

  select * into v_player from public.players where id = v_uid;

  return json_build_object(
    'hit', true,
    'damage', v_damage,
    'minion_id', v_minion.id,
    'minion_hp', v_minion.hp,
    'killed', v_killed,
    'drop', v_drop,
    'player', row_to_json(v_player)
  );
end;
$$;

create or replace function public.use_tool(p_tool text)
returns public.players
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.players;
  v_idx int;
begin
  if v_uid is null then raise exception 'not signed in' using errcode = '28000'; end if;

  select * into v_row from public.players where id = v_uid for update;
  if not found then raise exception 'join first'; end if;

  v_idx := array_position(v_row.tools, p_tool);
  if v_idx is null then
    return v_row;
  end if;

  update public.players
     set tools = v_row.tools[:v_idx - 1] || v_row.tools[v_idx + 1:],
         double_until = case when p_tool = 'double' then now() + interval '10 seconds' else double_until end,
         rapid_until  = case when p_tool = 'rapid'  then now() + interval '10 seconds' else rapid_until end,
         shield_until = case when p_tool = 'shield' then now() + interval '15 seconds' else shield_until end
   where id = v_uid
  returning * into v_row;

  return v_row;
end;
$$;

create or replace function public.fire_ultimate()
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid    uuid := auth.uid();
  v_player public.players;
  v_state  public.game_state;
  v_damage int;
  v_new_hp int;
  v_status text;
begin
  if v_uid is null then raise exception 'not signed in' using errcode = '28000'; end if;

  select * into v_player from public.players where id = v_uid for update;
  if not found then raise exception 'join first'; end if;
  if v_player.ult_charge < 100 then
    return json_build_object('damage', 0, 'reason', 'not_charged');
  end if;

  select * into v_state from public.game_state where id = 1;
  if v_state.status <> 'active' then
    return json_build_object('damage', 0, 'reason', 'not_active');
  end if;

  v_damage := greatest(300, v_state.max_hp / 100);

  update public.game_state
     set hp = greatest(0, hp - v_damage),
         status = case when hp - v_damage <= 0 then 'victory' else status end,
         updated_at = now()
   where id = 1 and status = 'active'
  returning hp, status into v_new_hp, v_status;

  update public.players set ult_charge = 0 where id = v_uid;

  insert into public.attacks (element, zone, target, damage, player_id)
  values ('lightning', v_player.zone, 'ultimate', v_damage, v_uid);

  insert into public.game_events (type, details, actor)
  values ('ultimate', json_build_object('damage', v_damage, 'zone', v_player.zone)::jsonb, v_uid);

  if v_status = 'victory' then
    insert into public.game_events (type, details, actor)
    values ('victory', json_build_object('final_blow', v_uid, 'zone', v_player.zone, 'ultimate', true)::jsonb, v_uid);
  end if;

  return json_build_object('damage', v_damage, 'new_hp', v_new_hp, 'status', v_status);
end;
$$;

-- ---------------------------------------------------------------------------
-- Host RPCs (stage)
-- ---------------------------------------------------------------------------

-- Open a fresh lobby: clears the battle, keeps players joined but resets their progress.
create or replace function public.open_lobby(p_max_hp int default 5000, p_countdown_seconds int default 120)
returns public.game_state
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.game_state;
begin
  perform public.require_host();

  truncate public.attacks;
  delete from public.minions where true;

  update public.players
     set unlocked = array['water'], minion_kills = 0, ult_charge = 0, tools = '{}',
         double_until = null, rapid_until = null, shield_until = null
   where true;

  update public.game_state
     set status = 'waiting',
         hp = greatest(100, p_max_hp),
         max_hp = greatest(100, p_max_hp),
         boss_form = 'kraken',
         boss_title = 'THE DEEP-SEA KRAKEN',
         immune_element = 'none',
         weak_element = 'lightning',
         target_zone = 'none',
         last_taunt = 'Marina Bay belongs to the abyss!',
         -- 0 or null = manual start only (no timer)
         starts_at = case when coalesce(p_countdown_seconds, 0) > 0
                          then now() + make_interval(secs => p_countdown_seconds) end,
         last_adapted_at = null,
         updated_at = now()
   where id = 1
  returning * into v_row;

  insert into public.game_events (type, details, actor)
  values ('lobby_open', json_build_object('max_hp', p_max_hp, 'countdown', p_countdown_seconds)::jsonb, auth.uid());

  return v_row;
end;
$$;

-- Kept for compatibility with the original spec: opens a lobby that starts immediately.
create or replace function public.reset_game(p_max_hp int default 5000)
returns public.game_state
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.open_lobby(p_max_hp, 0);
  return public.start_battle();
end;
$$;

create or replace function public.start_battle()
returns public.game_state
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.game_state;
begin
  perform public.require_host();

  update public.game_state
     set status = 'active', starts_at = now(), last_adapted_at = now(), updated_at = now()
   where id = 1 and status = 'waiting'
  returning * into v_row;

  if found then
    insert into public.game_events (type, details, actor)
    values ('battle_start', json_build_object('players', (select count(*) from public.players))::jsonb, auth.uid());
  else
    select * into v_row from public.game_state where id = 1;
  end if;

  return v_row;
end;
$$;

-- Keep up to p_max_alive minions on the stage. Called by the stage every couple of seconds.
create or replace function public.spawn_minions(p_max_alive int default 5)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_alive   int;
  v_players int;
  v_spawned int := 0;
  v_kind    text;
  v_hp      int;
begin
  perform public.require_host();

  if (select status from public.game_state where id = 1) <> 'active' then
    return 0;
  end if;

  select count(*) into v_alive from public.minions where alive;
  select greatest(1, count(*)) into v_players from public.players
   where last_seen > now() - interval '5 minutes';

  while v_alive + v_spawned < p_max_alive loop
    v_kind := (array['slime', 'bat', 'crab'])[1 + floor(random() * 3)::int];
    -- Scale minion HP with the room so they last a few seconds.
    v_hp := least(2000, 30 + v_players * 8);
    insert into public.minions (kind, hp, max_hp, drop_tool, lane)
    values (v_kind, v_hp, v_hp,
            (array['double', 'shield', 'rapid'])[1 + floor(random() * 3)::int],
            0.15 + random() * 0.7);
    v_spawned := v_spawned + 1;
  end loop;

  return v_spawned;
end;
$$;

-- Stress test: server-side simulated attacks from fake players (bypasses unlocks).
create or replace function public.simulate_attacks(p_count int default 30)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_state  public.game_state;
  v_el     text;
  v_zone   text;
  v_dmg    int;
  v_total  int := 0;
  i        int;
begin
  perform public.require_host();

  select * into v_state from public.game_state where id = 1 for update;
  if v_state.status <> 'active' then
    return json_build_object('damage', 0, 'status', v_state.status);
  end if;

  for i in 1 .. least(greatest(p_count, 0), 200) loop
    v_el := (array['water', 'fire', 'ice', 'lightning'])[1 + floor(random() * 4)::int];
    v_zone := (array['left', 'center', 'right'])[1 + floor(random() * 3)::int];
    v_dmg := case
      when v_el = 'water' then 5
      when v_el = v_state.immune_element then 0
      when v_el = v_state.weak_element then 25
      else 10
    end;
    v_total := v_total + v_dmg;
    insert into public.attacks (element, zone, target, damage, player_id)
    values (v_el, v_zone, 'boss', v_dmg, null);
  end loop;

  update public.game_state
     set hp = greatest(0, hp - v_total),
         status = case when hp - v_total <= 0 then 'victory' else status end,
         updated_at = now()
   where id = 1
  returning * into v_state;

  if v_state.status = 'victory' then
    insert into public.game_events (type, details, actor)
    values ('victory', json_build_object('simulated', true)::jsonb, auth.uid());
  end if;

  return json_build_object('damage', v_total, 'new_hp', v_state.hp, 'status', v_state.status);
end;
$$;

create or replace function public.log_event(p_type text, p_details jsonb default '{}')
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.require_host();
  if p_type not in ('hp_preset', 'simulate_on', 'simulate_off', 'adapt_skipped') then
    raise exception 'event type not allowed';
  end if;
  insert into public.game_events (type, details, actor) values (p_type, p_details, auth.uid());
end;
$$;

-- ---------------------------------------------------------------------------
-- Permissions: read-only tables, all writes go through the RPCs above.
-- ---------------------------------------------------------------------------

alter table public.game_state       enable row level security;
alter table public.players          enable row level security;
alter table public.minions          enable row level security;
alter table public.attacks          enable row level security;
alter table public.boss_adaptations enable row level security;
alter table public.game_events      enable row level security;
alter table public.game_hosts       enable row level security;

drop policy if exists game_state_read on public.game_state;
create policy game_state_read on public.game_state for select to anon, authenticated using (true);

drop policy if exists players_read on public.players;
create policy players_read on public.players for select to anon, authenticated using (true);

drop policy if exists minions_read on public.minions;
create policy minions_read on public.minions for select to anon, authenticated using (true);

drop policy if exists attacks_read on public.attacks;
create policy attacks_read on public.attacks for select to anon, authenticated using (true);

drop policy if exists boss_adaptations_read on public.boss_adaptations;
create policy boss_adaptations_read on public.boss_adaptations for select to anon, authenticated using (true);

drop policy if exists game_events_read on public.game_events;
create policy game_events_read on public.game_events for select to anon, authenticated using (true);
-- Read access for the browser (newer projects do not grant table privileges by default).
grant usage on schema public to anon, authenticated;
grant select on public.game_state, public.players, public.minions, public.attacks,
                public.boss_adaptations, public.game_events to anon, authenticated;
revoke all on public.game_hosts from anon, authenticated;

-- game_hosts: no policies, so it is private to the service role and security-definer functions.

revoke all on function public.is_host()                         from public, anon;
revoke all on function public.require_host()                    from public, anon, authenticated;
revoke all on function public.over_rate_limit(uuid)             from public, anon, authenticated;
revoke all on function public.join_game(text)                   from public, anon;
revoke all on function public.register_attack(text, text)       from public, anon;
revoke all on function public.hit_minion(text)                  from public, anon;
revoke all on function public.use_tool(text)                    from public, anon;
revoke all on function public.fire_ultimate()                   from public, anon;
revoke all on function public.open_lobby(int, int)              from public, anon;
revoke all on function public.reset_game(int)                   from public, anon;
revoke all on function public.start_battle()                    from public, anon;
revoke all on function public.spawn_minions(int)                from public, anon;
revoke all on function public.simulate_attacks(int)             from public, anon;
revoke all on function public.log_event(text, jsonb)            from public, anon;

-- Anonymous players carry the "authenticated" role, so this covers phones and the host.
grant execute on function public.is_host()                      to authenticated;
grant execute on function public.join_game(text)                to authenticated;
grant execute on function public.register_attack(text, text)    to authenticated;
grant execute on function public.hit_minion(text)               to authenticated;
grant execute on function public.use_tool(text)                 to authenticated;
grant execute on function public.fire_ultimate()                to authenticated;
grant execute on function public.open_lobby(int, int)           to authenticated;
grant execute on function public.reset_game(int)                to authenticated;
grant execute on function public.start_battle()                 to authenticated;
grant execute on function public.spawn_minions(int)             to authenticated;
grant execute on function public.simulate_attacks(int)          to authenticated;
grant execute on function public.log_event(text, jsonb)         to authenticated;

-- ---------------------------------------------------------------------------
-- Realtime
-- ---------------------------------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array['game_state', 'attacks', 'minions', 'players'] loop
    if not exists (
      select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end;
$$;
