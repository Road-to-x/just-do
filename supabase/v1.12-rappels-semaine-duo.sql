-- ==========================================================================
-- Just do v1.12 : rappels au choix, classement de la semaine, evenement duo
-- A lancer en UN SEUL BLOC dans le SQL Editor de Supabase, APRES rappels.sql,
-- rappels-v2.sql et les fichiers du classement. Peut etre relance sans risque.
-- Ensuite : redeployer la fonction push-rappels. La tache planifiee (cron) ne
-- change pas. L'ancienne fonction et les anciennes versions de l'app
-- continuent de marcher en attendant (push_due n'est pas touchee).
-- ==========================================================================


-- ==========================================================================
-- 1. RAPPELS AU CHOIX
--    want    : ce que la personne garde ou coupe (null = ancienne version de
--              l'app : seulement les rappels qui existaient deja)
--    agenda  : les HEURES des prochaines taches (jamais leur titre : c'est le
--              telephone qui l'ajoute a la notification)
--    left_by : combien de choses restent a faire, par jour
--    sent    : dernier jour d'envoi des nouveaux rappels
-- ==========================================================================
alter table public.push_subs add column if not exists want    jsonb;
alter table public.push_subs add column if not exists agenda  timestamptz[] not null default '{}';
alter table public.push_subs add column if not exists left_by jsonb not null default '{}'::jsonb;
alter table public.push_subs add column if not exists sent    jsonb not null default '{}'::jsonb;
create index if not exists push_subs_user_idx on public.push_subs (user_id);

-- jour minimum / maximum possible quelque part dans le monde en ce moment
create or replace function public.jd_day_min() returns date
language sql stable as $$ select ((now() - interval '12 hours') at time zone 'UTC')::date $$;
create or replace function public.jd_day_max() returns date
language sql stable as $$ select ((now() + interval '14 hours') at time zone 'UTC')::date $$;

-- un choix : vrai sauf si coupe ; ancienne version de l'app : valeur p_old
create or replace function public.push_wants(p_want jsonb, p_key text, p_old boolean) returns boolean
language sql immutable as $$
  select case when p_want is null then p_old else coalesce((p_want ->> p_key) <> 'false', true) end
$$;

create or replace function public.push_prefs(p_endpoint text, p_want jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  w jsonb := case when jsonb_typeof(p_want) = 'object' then p_want else '{}'::jsonb end;
  h jsonb;
begin
  select coalesce(jsonb_object_agg(k, case
           when jsonb_typeof(w -> k) = 'number' and (w ->> k)::numeric between 0 and 23
             then floor((w ->> k)::numeric)::int else d end), '{}'::jsonb)
    into h
    from (values ('h_voeu', 8), ('h_quote', 13), ('h_next', 17), ('h_soir', 20)) v(k, d);
  update public.push_subs s set
    want = h || (select jsonb_object_agg(k, coalesce(w ->> k, 'true') <> 'false')
                   from unnest(array['task','next','soir','serie','voeu','quote','timer','bilan','duo']) k),
    remind_hour = (h ->> 'h_soir')::int,
    goal_hour = case when coalesce(w ->> 'voeu', 'true') <> 'false' then (h ->> 'h_voeu')::int end,
    user_id = coalesce(auth.uid(), s.user_id)
  where s.endpoint = p_endpoint;
end
$$;

create or replace function public.push_agenda(p_endpoint text, p_at timestamptz[], p_left jsonb) returns void
language sql security definer set search_path = public as $$
  update public.push_subs s set
    agenda = coalesce((select array_agg(x.t order by x.t) from (
        select distinct t from unnest(p_at[1:200]) t
         where t > now() - interval '1 minute' and t < now() + interval '5 days'
         order by t limit 60) x), '{}'),
    left_by = coalesce((select jsonb_object_agg(x.key, least(x.value::int, 99)) from (
        select e.key, e.value
          from jsonb_each_text(case when jsonb_typeof(p_left) = 'object' then p_left else '{}'::jsonb end) e
         where e.key ~ '^\d{4}-\d{2}-\d{2}$' and e.value ~ '^\d{1,3}$'
         order by e.key limit 6) x), '{}'::jsonb)
  where s.endpoint = p_endpoint;
$$;

revoke all on function public.push_prefs(text, jsonb) from public;
revoke all on function public.push_agenda(text, timestamptz[], jsonb) from public;
grant execute on function public.push_prefs(text, jsonb) to anon, authenticated;
grant execute on function public.push_agenda(text, timestamptz[], jsonb) to anon, authenticated;

-- Messages du duo en attente d'envoi (remplis par les fonctions duo_*)
create table if not exists public.duo_push (
  id      bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind    text not null check (kind in ('duo-join', 'duo-done', 'duo-nudge')),
  who     text not null,
  at      timestamptz not null default now()
);
alter table public.duo_push enable row level security;
revoke all on public.duo_push from anon, authenticated;

-- Qui doit recevoir quoi MAINTENANT. Contrairement a push_due, chaque ligne est
-- marquee « envoyee » au moment ou elle est prise : si l'envoi dure plus de
-- 30 secondes, le passage suivant ne renvoie pas les memes.
--  'focus'/'brk' : le minuteur vient de finir
--  'task'        : c'est l'heure d'une tache
--  'duo-*'       : message du duo (de 8 h a 22 h chez la personne)
--  'serie'       : le soir, rien fait, serie en cours
--  'soir'        : le soir, sinon : il reste des choses, ou rien fait recemment
--                  (jamais les deux le meme soir)
--  'next'        : la prochaine chose de la liste, s'il en reste
--  'quote'       : citation du jour (s'arrete apres 7 jours sans venir)
--  'voeu', 'bilan' : comme avant
create or replace function public.push_take(p_max integer default 150)
returns table (endpoint text, p256dh text, auth text, lang text, streak integer, kind text,
               who text, n integer, fails integer)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  r record;
begin
  if not pg_try_advisory_xact_lock(7101) then return; end if;
  delete from public.duo_push d
    where d.at < now() - case when d.kind = 'duo-nudge' then interval '12 hours' else interval '40 minutes' end;
  for r in
    with s as (
      select p.*, (now() at time zone p.tz) as lt, (now() at time zone p.tz)::date as ld,
             extract(hour from now() at time zone p.tz)::int as lh,
             coalesce((p.left_by ->> (now() at time zone p.tz)::date::text)::int, 0) as nleft
        from public.push_subs p where p.fails < 5
    ), e as (
      select s.*, (public.push_wants(s.want, 'serie', true) and s.streak > 0 and s.last_active < s.ld
                   and s.last_active >= s.ld - 2) as danger
        from s
    ), due as (
      select e.endpoint, e.timer_kind as kind, null::text as who, null::bigint as duo_id, 1 as prio
        from e where e.timer_end is not null and e.timer_kind is not null
         and e.timer_end <= now() and e.timer_end > now() - interval '10 minutes'
         and public.push_wants(e.want, 'timer', true)
      union all
      select e.endpoint, 'task', null, null, 2 from e
       where public.push_wants(e.want, 'task', false)
         and exists (select 1 from unnest(e.agenda) t where t <= now() and t > now() - interval '10 minutes')
      union all
      select e.endpoint, d.kind, d.who, d.id, 3 from e join public.duo_push d on d.user_id = e.user_id
       where public.push_wants(e.want, 'duo', false) and e.lh between 8 and 21
      union all
      select e.endpoint, case when e.danger then 'serie' else 'soir' end, null, null, 4 from e
       where e.lh = e.remind_hour and (e.last_sent is null or e.last_sent < e.ld)
         and (e.danger or (public.push_wants(e.want, 'soir', false)
              and (e.nleft > 0 or (e.last_active < e.ld and e.last_active >= e.ld - 3))))
      union all
      select e.endpoint, 'voeu', null, null, 5 from e
       where e.goal_hour = e.lh and (e.last_goal is null or e.last_goal < e.ld)
      union all
      select e.endpoint, 'next', null, null, 6 from e
       where public.push_wants(e.want, 'next', false) and e.nleft > 0
         and e.lh = coalesce((e.want ->> 'h_next')::int, 17)
         and coalesce(e.sent ->> 'next', '') < e.ld::text
      union all
      select e.endpoint, 'bilan', null, null, 7 from e
       where extract(isodow from e.lt) = 7 and e.lh = 19 and public.push_wants(e.want, 'bilan', true)
         and (e.last_bilan is null or e.last_bilan < e.ld)
      union all
      select e.endpoint, 'quote', null, null, 8 from e
       where public.push_wants(e.want, 'quote', false)
         and e.lh = coalesce((e.want ->> 'h_quote')::int, 13)
         and coalesce(e.last_active, e.created_at::date) >= e.ld - 7
         and coalesce(e.sent ->> 'quote', '') < e.ld::text
    )
    select e.endpoint, e.p256dh, e.auth, e.lang, e.streak, due.kind, due.who, e.nleft, e.fails, e.ld, due.duo_id
      from due join e on e.endpoint = due.endpoint
     order by due.prio, e.endpoint limit least(greatest(p_max, 1), 500)
  loop
    update public.push_subs u set
      timer_end  = case when r.kind in ('focus', 'brk') then null else u.timer_end end,
      timer_kind = case when r.kind in ('focus', 'brk') then null else u.timer_kind end,
      agenda     = case when r.kind = 'task'
                     then coalesce((select array_agg(t order by t) from unnest(u.agenda) t where t > now()), '{}')
                     else u.agenda end,
      last_sent  = case when r.kind in ('serie', 'soir') then r.ld else u.last_sent end,
      last_goal  = case when r.kind = 'voeu' then r.ld else u.last_goal end,
      last_bilan = case when r.kind = 'bilan' then r.ld else u.last_bilan end,
      sent       = case when r.kind in ('next', 'quote')
                     then u.sent || jsonb_build_object(r.kind, r.ld::text) else u.sent end
    where u.endpoint = r.endpoint;
    if r.duo_id is not null then
      delete from public.duo_push d where d.id = r.duo_id;
    end if;
    endpoint := r.endpoint; p256dh := r.p256dh; auth := r.auth; lang := r.lang; streak := r.streak;
    kind := r.kind; who := r.who; n := r.nleft; fails := r.fails;
    return next;
  end loop;
end
$$;
revoke all on function public.push_take(integer) from public, anon, authenticated;
grant execute on function public.push_take(integer) to service_role;


-- ==========================================================================
-- 2. CLASSEMENT DE LA SEMAINE (du lundi au dimanche minuit, heure de chacun)
--    Points gagnes cette semaine seulement, sans le bonus de serie : un
--    nouveau part a egalite. La table n'est lisible par personne directement,
--    tout passe par les fonctions.
-- ==========================================================================
create table if not exists public.lb_week (
  week       date not null check (extract(isodow from week) = 1),
  user_id    uuid not null references auth.users (id) on delete cascade,
  pseudo     text not null,
  points     integer not null check (points between 0 and 20000),
  days       smallint not null check (days between 0 and 7),
  rank_id    smallint not null check (rank_id between 0 and 7),
  hidden     boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (week, user_id)
);
create index if not exists lb_week_points_idx on public.lb_week (week, points desc, updated_at);
alter table public.lb_week enable row level security;
revoke all on public.lb_week from anon, authenticated;

create or replace function public.lb_week_ok(p_week date) returns boolean
language sql stable as $$
  select p_week in (date_trunc('week', public.jd_day_min())::date, date_trunc('week', public.jd_day_max())::date)
$$;

create or replace function public.lb_week_post(
  p_week date, p_points integer, p_days integer, p_rank integer, p_doubts integer
) returns void
language plpgsql security definer set search_path = public as $$
declare
  uid  uuid := auth.uid();
  nom  text;
  pts  integer := least(greatest(coalesce(p_points, 0), 0), 20000);
  bad  boolean;
begin
  if uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  if p_week is null or not public.lb_week_ok(p_week) then
    raise exception 'bad_week' using errcode = '22023';
  end if;
  select left(btrim(p.pseudo), 24) into nom from public.profiles p where p.id = uid;
  if nom is null or char_length(nom) < 2 then raise exception 'no_pseudo' using errcode = '23514'; end if;
  if exists (select 1 from public.lb_owners o where lower(o.pseudo) = lower(nom) and o.user_id <> uid) then
    raise exception 'pseudo_reserved' using errcode = '23505';
  end if;
  -- plus de 1200 points par jour ecoule (environ 20 h d'activites) : impossible
  bad := coalesce(p_doubts, 0) >= 3
      or pts > 1200 * least(7, greatest(1, public.jd_day_max() - p_week + 1));
  insert into public.lb_week as w (week, user_id, pseudo, points, days, rank_id, hidden)
    values (p_week, uid, nom, pts, least(greatest(coalesce(p_days, 0), 0), 7),
            least(greatest(coalesce(p_rank, 0), 0), 7), bad)
  on conflict (week, user_id) do update set
    pseudo = excluded.pseudo, points = excluded.points, days = excluded.days,
    rank_id = excluded.rank_id, hidden = excluded.hidden,
    updated_at = case when w.points <> excluded.points then now() else w.updated_at end;
  if random() < 0.02 then delete from public.lb_week where week < p_week - 28; end if;
end
$$;

create or replace function public.lb_week_leave() returns void
language sql security definer set search_path = public as $$
  delete from public.lb_week where user_id = auth.uid() and week >= date_trunc('week', public.jd_day_min())::date;
$$;

-- L'owner retire quelqu'un : invisible cette semaine et les suivantes
create or replace function public.lb_week_kick(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.lb_is_owner() then raise exception 'forbidden' using errcode = '42501'; end if;
  insert into public.leaderboard_flags (user_id) values (p_user) on conflict (user_id) do nothing;
end
$$;

-- Lignes visibles d'une semaine, avec leur place
create or replace function public.lb_week_rows(p_week date)
returns table (user_id uuid, pseudo text, points integer, days smallint, rank_id smallint, pos bigint)
language sql stable security definer set search_path = public as $$
  select w.user_id, w.pseudo, w.points, w.days, w.rank_id,
         row_number() over (order by w.points desc, w.updated_at, w.user_id)
    from public.lb_week w
   where w.week = p_week and w.points > 0 and (w.user_id = auth.uid() or (not w.hidden
     and not exists (select 1 from public.leaderboard_flags f where f.user_id = w.user_id)
     and not exists (select 1 from public.leaderboard l where l.user_id = w.user_id and l.flagged)))
$$;

-- Tout l'ecran en une seule requete
create or replace function public.lb_week_board(p_week date) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when p_week is null or not public.lb_week_ok(p_week) then null else (
    with b as (select * from public.lb_week_rows(p_week))
    select jsonb_build_object(
      'total', (select count(*) from b),
      'rows', coalesce((select jsonb_agg(to_jsonb(x) order by x.pos) from (select * from b order by pos limit 50) x), '[]'::jsonb),
      'mine', (select to_jsonb(b) from b where b.user_id = auth.uid()),
      'last', coalesce((select jsonb_agg(jsonb_build_object('pseudo', l.pseudo, 'points', l.points) order by l.pos)
                 from (select * from public.lb_week_rows(p_week - 7) order by pos limit 3) l), '[]'::jsonb)
    )) end
$$;

revoke all on function public.lb_week_post(date, integer, integer, integer, integer) from public, anon;
revoke all on function public.lb_week_leave() from public, anon;
revoke all on function public.lb_week_kick(uuid) from public, anon;
revoke all on function public.lb_week_rows(date) from public, anon, authenticated;
revoke all on function public.lb_week_board(date) from public;
grant execute on function public.lb_week_post(date, integer, integer, integer, integer) to authenticated;
grant execute on function public.lb_week_leave() to authenticated;
grant execute on function public.lb_week_kick(uuid) to authenticated;
grant execute on function public.lb_week_board(date) to anon, authenticated;


-- ==========================================================================
-- 3. EVENEMENT DUO
--    - On forme un duo par code ou par lien (valable 48 h), jamais au hasard.
--    - Les deux font une action le meme jour : points de ce jour + boost %.
--    - Risque double : si l'un des deux rate un jour, ce jour est rate pour
--      LES DEUX (un joker chacun, ou la serie tombe).
--    - Un jour rate n'est definitif que le surlendemain : ca laisse le temps
--      d'envoyer une journee faite sans connexion.
--    - 2 jours rates d'affilee par la meme personne : le duo s'arrete seul.
--    Chacun ne voit de l'autre que son pseudo et « a fait / n'a pas fait ».
-- ==========================================================================

-- Un evenement = une ligne. Pour en relancer un : AJOUTER une ligne, ne pas
-- modifier les anciennes (les points deja gagnes en dependent).
create table if not exists public.duo_event (
  id        integer generated always as identity primary key,
  starts_on date not null,
  ends_on   date not null,
  boost     integer not null default 25 check (boost between 0 and 100),
  check (ends_on >= starts_on)
);
create table if not exists public.duos (
  id         bigint generated always as identity primary key,
  a          uuid not null references auth.users (id) on delete cascade,
  b          uuid not null references auth.users (id) on delete cascade,
  started_on date not null,
  ended_on   date,
  nudge_a    date,
  nudge_b    date,
  check (a <> b)
);
create unique index if not exists duos_a_uniq on public.duos (a) where ended_on is null;
create unique index if not exists duos_b_uniq on public.duos (b) where ended_on is null;
create index if not exists duos_a_idx on public.duos (a);
create index if not exists duos_b_idx on public.duos (b);
create table if not exists public.duo_codes (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  code       text not null unique,
  created_at timestamptz not null default now()
);
create table if not exists public.duo_days (
  user_id uuid not null references auth.users (id) on delete cascade,
  day     date not null,
  primary key (user_id, day)
);
alter table public.duo_event enable row level security;
alter table public.duos      enable row level security;
alter table public.duo_codes enable row level security;
alter table public.duo_days  enable row level security;
revoke all on public.duo_event, public.duos, public.duo_codes, public.duo_days from anon, authenticated;

create or replace function public.duo_name(p_user uuid) returns text
language sql stable security definer set search_path = public as $$
  select left(btrim(p.pseudo), 24) from public.profiles p where p.id = p_user
$$;

-- L'app dit « j'ai fait ma journee » (aujourd'hui / hier) et recoit l'etat du
-- duo. Sans compte : seulement les dates de l'evenement.
create or replace function public.duo_sync(p_day date, p_today boolean, p_yest boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  uid   uuid := auth.uid();
  d     public.duos;
  ev    public.duo_event;
  mate  uuid;
  final date := public.jd_day_min() - 2;   -- dernier jour dont le resultat ne bouge plus
  stop  date;
  out   jsonb;
  fresh boolean := false;
begin
  if p_day is null or p_day < public.jd_day_min() or p_day > public.jd_day_max() then
    raise exception 'bad_day' using errcode = '22023';
  end if;
  select * into ev from public.duo_event e where e.ends_on >= p_day order by e.starts_on limit 1;
  out := jsonb_build_object('event', case when ev.id is not null then
    jsonb_build_object('from', ev.starts_on, 'to', ev.ends_on, 'boost', ev.boost) end);
  if uid is null then return out; end if;

  select * into d from public.duos x where (x.a = uid or x.b = uid) and x.ended_on is null for update;
  if d.id is not null then
    mate := case when d.a = uid then d.b else d.a end;
    if p_yest and p_day - 1 >= d.started_on then
      insert into public.duo_days values (uid, p_day - 1) on conflict do nothing;
    end if;
    if p_today then
      insert into public.duo_days values (uid, p_day) on conflict do nothing;
      fresh := found;
    end if;
    -- 2 jours definitifs rates d'affilee par la meme personne
    select min(g.day)::date into stop
      from generate_series(d.started_on + 2, final, interval '1 day') g(day)
     where exists (select 1 from unnest(array[d.a, d.b]) u
            where not exists (select 1 from public.duo_days y
                               where y.user_id = u and y.day in (g.day::date, g.day::date - 1)));
    if stop is not null then
      update public.duos set ended_on = stop + 1 where id = d.id;
      d.id := null;
    elsif fresh and not exists (select 1 from public.duo_days y where y.user_id = mate and y.day = p_day) then
      insert into public.duo_push (user_id, kind, who) values (mate, 'duo-done', public.duo_name(uid));
    end if;
  end if;

  if d.id is not null then
    out := out || jsonb_build_object('duo', jsonb_build_object(
      'name', coalesce(public.duo_name(mate), '?'), 'since', d.started_on,
      'me_t',   exists (select 1 from public.duo_days y where y.user_id = uid  and y.day = p_day),
      'them_t', exists (select 1 from public.duo_days y where y.user_id = mate and y.day = p_day),
      'me_y',   p_day - 1 < d.started_on or exists (select 1 from public.duo_days y where y.user_id = uid  and y.day = p_day - 1),
      'them_y', p_day - 1 < d.started_on or exists (select 1 from public.duo_days y where y.user_id = mate and y.day = p_day - 1),
      'nudged', coalesce(case when d.a = uid then d.nudge_a else d.nudge_b end = p_day, false)));
  else
    out := out || jsonb_build_object(
      'code', (select c.code from public.duo_codes c
                where c.user_id = uid and c.created_at > now() - interval '48 hours'),
      'ended', (select jsonb_build_object('name', coalesce(public.duo_name(case when x.a = uid then x.b else x.a end), '?'),
                       'on', x.ended_on)
                  from public.duos x where (x.a = uid or x.b = uid) and x.ended_on >= p_day - 4
                 order by x.ended_on desc, x.id desc limit 1));
  end if;

  return out || jsonb_build_object(
    -- jours ou les deux ont agi : { jour: boost }
    'both', coalesce((select jsonb_object_agg(m.day::text, e.boost)
       from public.duos x
       join public.duo_days m on m.user_id = uid and m.day between x.started_on and coalesce(x.ended_on, p_day)
       join public.duo_days t on t.day = m.day and t.user_id = case when x.a = uid then x.b else x.a end
       join public.duo_event e on m.day between e.starts_on and e.ends_on
      where x.a = uid or x.b = uid), '{}'::jsonb),
    -- jours rates par l'autre (le premier jour ne compte pas)
    'miss', coalesce((select jsonb_agg(distinct g.day::date)
       from public.duos x
       cross join lateral generate_series(x.started_on + 1, least(coalesce(x.ended_on - 1, final), final), interval '1 day') g(day)
       join public.duo_event e on g.day::date between e.starts_on and e.ends_on
      where (x.a = uid or x.b = uid)
        and not exists (select 1 from public.duo_days t
                         where t.day = g.day::date and t.user_id = case when x.a = uid then x.b else x.a end)), '[]'::jsonb));
end
$$;

-- Verifications communes : connecte, pseudo, evenement en cours, pas deja en duo
create or replace function public.duo_check() returns uuid
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  if char_length(coalesce(public.duo_name(uid), '')) < 2 then
    raise exception 'no_pseudo' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.duo_event e
                  where e.starts_on <= public.jd_day_max() and e.ends_on >= public.jd_day_min()) then
    raise exception 'no_event' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.duos x where (x.a = uid or x.b = uid) and x.ended_on is null) then
    raise exception 'in_duo' using errcode = 'P0001';
  end if;
  return uid;
end
$$;

create or replace function public.duo_invite() returns text
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := public.duo_check();
  abc constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789X';   -- sans 0/O, 1/I/L
  b   bytea;
  c   text;
begin
  select k.code into c from public.duo_codes k
    where k.user_id = uid and k.created_at > now() - interval '40 hours';
  if c is not null then return c; end if;
  for i in 1..5 loop
    b := uuid_send(gen_random_uuid());
    c := '';
    for j in 0..5 loop c := c || substr(abc, get_byte(b, j) % 32 + 1, 1); end loop;
    begin
      insert into public.duo_codes as k (user_id, code) values (uid, c)
        on conflict (user_id) do update set code = excluded.code, created_at = now();
      return c;
    exception when unique_violation then null;
    end;
  end loop;
  raise exception 'retry' using errcode = 'P0001';
end
$$;

-- De qui vient cette invitation ? (null = code faux ou trop vieux)
create or replace function public.duo_peek(p_code text) returns text
language sql stable security definer set search_path = public as $$
  select public.duo_name(k.user_id) from public.duo_codes k
   where k.code = upper(btrim(p_code)) and k.created_at > now() - interval '48 hours' and k.user_id <> auth.uid()
$$;

create or replace function public.duo_join(p_code text, p_day date) returns void
language plpgsql security definer set search_path = public as $$
declare
  uid  uuid;
  mate uuid;
begin
  perform pg_advisory_xact_lock(7102);      -- deux personnes ne prennent pas le meme code
  uid := public.duo_check();
  if p_day is null or p_day < public.jd_day_min() or p_day > public.jd_day_max() then
    raise exception 'bad_day' using errcode = '22023';
  end if;
  select k.user_id into mate from public.duo_codes k
    where k.code = upper(btrim(p_code)) and k.created_at > now() - interval '48 hours';
  if mate is null then raise exception 'bad_code' using errcode = 'P0001'; end if;
  if mate = uid then raise exception 'self' using errcode = 'P0001'; end if;
  if exists (select 1 from public.duos x where (x.a = mate or x.b = mate) and x.ended_on is null) then
    raise exception 'taken' using errcode = 'P0001';
  end if;
  insert into public.duos (a, b, started_on) values (mate, uid, p_day);
  delete from public.duo_codes where user_id in (uid, mate);
  insert into public.duo_push (user_id, kind, who) values (mate, 'duo-join', public.duo_name(uid));
end
$$;

-- Quitter : tout de suite, sans condition. Les jours deja passes restent.
create or replace function public.duo_leave(p_day date) returns void
language sql security definer set search_path = public as $$
  update public.duos x set ended_on = greatest(x.started_on, least(greatest(p_day, public.jd_day_min()), public.jd_day_max()))
   where (x.a = auth.uid() or x.b = auth.uid()) and x.ended_on is null;
$$;

-- Faire signe a l'autre : une fois par jour, seulement si sa journee n'est pas faite
create or replace function public.duo_nudge(p_day date) returns boolean
language plpgsql security definer set search_path = public as $$
declare
  uid  uuid := auth.uid();
  d    public.duos;
  mate uuid;
begin
  if p_day is null or p_day < public.jd_day_min() or p_day > public.jd_day_max() then return false; end if;
  select * into d from public.duos x where (x.a = uid or x.b = uid) and x.ended_on is null for update;
  if d.id is null then return false; end if;
  mate := case when d.a = uid then d.b else d.a end;
  if coalesce(case when d.a = uid then d.nudge_a else d.nudge_b end >= p_day, false)
     or exists (select 1 from public.duo_days y where y.user_id = mate and y.day = p_day) then
    return false;
  end if;
  update public.duos set nudge_a = case when a = uid then p_day else nudge_a end,
                         nudge_b = case when b = uid then p_day else nudge_b end where id = d.id;
  insert into public.duo_push (user_id, kind, who) values (mate, 'duo-nudge', public.duo_name(uid));
  return true;
end
$$;

revoke all on function public.duo_name(uuid) from public, anon, authenticated;
revoke all on function public.duo_check() from public, anon, authenticated;
revoke all on function public.duo_sync(date, boolean, boolean) from public;
revoke all on function public.duo_invite() from public, anon;
revoke all on function public.duo_peek(text) from public, anon;
revoke all on function public.duo_join(text, date) from public, anon;
revoke all on function public.duo_leave(date) from public, anon;
revoke all on function public.duo_nudge(date) from public, anon;
grant execute on function public.duo_sync(date, boolean, boolean) to anon, authenticated;
grant execute on function public.duo_invite() to authenticated;
grant execute on function public.duo_peek(text) to authenticated;
grant execute on function public.duo_join(text, date) to authenticated;
grant execute on function public.duo_leave(date) to authenticated;
grant execute on function public.duo_nudge(date) to authenticated;

-- Le premier evenement : 4 semaines a partir d'aujourd'hui, +25 %
insert into public.duo_event (starts_on, ends_on, boost)
  select current_date, current_date + 27, 25
   where not exists (select 1 from public.duo_event);

notify pgrst, 'reload schema';
select 'OK, duo du ' || starts_on || ' au ' || ends_on || ', +' || boost || ' %' as resultat
  from public.duo_event order by id desc limit 1;
