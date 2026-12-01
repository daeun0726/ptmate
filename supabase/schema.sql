-- PT메이트 스키마 v2
-- Supabase SQL Editor에 통째로 붙여넣고 실행하세요. 여러 번 실행해도 안전합니다.
-- 시간 표시는 한국 시간(Asia/Seoul) 기준입니다.

-- ===================================================================
-- 테이블
-- ===================================================================

create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  name text not null check (length(trim(name)) between 1 and 30),
  role text not null check (role in ('trainer', 'member')),
  created_at timestamptz not null default now()
);

-- PT 등록 1건. 회원 자리와 트레이너 자리 중 하나는 비어 있을 수 있다.
create table if not exists public.memberships (
  id uuid primary key default gen_random_uuid(),
  trainer_id uuid references public.profiles on delete set null,
  member_id uuid references public.profiles on delete set null,
  created_by uuid not null references public.profiles on delete cascade,
  member_label text not null default '',   -- 트레이너가 부르는 회원 이름
  trainer_label text not null default '',  -- 회원이 부르는 트레이너 이름
  total_sessions int not null check (total_sessions between 1 and 1000),
  used_before int not null default 0 check (used_before >= 0),
  late_cancel_hours int not null default 24 check (late_cancel_hours between 0 and 168),
  late_cancel_charge boolean not null default false, -- 회원이 늦게 취소하면 1회 차감
  invite_code text not null unique default upper(substr(md5(gen_random_uuid()::text), 1, 6)),
  created_at timestamptz not null default now(),
  check (trainer_id is not null or member_id is not null)
);

-- PT 일정
--   proposed          한쪽이 제안, 상대 응답 대기
--   confirmed         확정 (시작 시간이 지나면 사용 1회)
--   declined          제안 거절
--   cancel_requested  확정 후 한쪽이 취소 요청, 상대 승인 대기
--   cancelled         취소 (charged=true면 늦은 취소로 1회 차감)
create table if not exists public.sessions (
  id uuid primary key default gen_random_uuid(),
  membership_id uuid not null references public.memberships on delete cascade,
  starts_at timestamptz not null,
  duration_min int not null default 50 check (duration_min between 10 and 240),
  status text not null default 'proposed'
    check (status in ('proposed', 'confirmed', 'declined', 'cancel_requested', 'cancelled')),
  proposed_by uuid not null references public.profiles,
  note text check (length(note) <= 200),
  cancel_requested_by uuid references public.profiles,
  cancel_reason text check (length(cancel_reason) <= 200),
  late_cancel boolean not null default false, -- 취소 요청 시점이 규정 시간 이내였는지
  charged boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 트레이너가 열어둔 가능 시간 (트레이너 단위, 연결된 모든 회원에게 보임)
create table if not exists public.availability_slots (
  id uuid primary key default gen_random_uuid(),
  trainer_id uuid not null references public.profiles on delete cascade,
  starts_at timestamptz not null,
  duration_min int not null default 50,
  session_id uuid references public.sessions on delete set null,
  created_at timestamptz not null default now(),
  unique (trainer_id, starts_at)
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  membership_id uuid not null references public.memberships on delete cascade,
  sender_id uuid not null references public.profiles,
  body text not null check (length(body) between 1 and 4000),
  kind text not null default 'text' check (kind in ('text', 'system')),
  created_at timestamptz not null default now()
);

create table if not exists public.meals (
  id uuid primary key default gen_random_uuid(),
  membership_id uuid not null references public.memberships on delete cascade,
  author_id uuid not null references public.profiles,
  eaten_on date not null,
  meal_type text not null check (meal_type in ('breakfast', 'lunch', 'dinner', 'snack')),
  photo_path text,
  note text check (length(note) <= 1000),
  verdict text check (verdict in ('good', 'fix')),
  created_at timestamptz not null default now()
);

-- 운동 기록: 하루 1건(PT 또는 개인 운동), 종목은 jsonb 배열
--   exercises: [{ "name": "스쿼트", "sets": [{ "w": 40, "r": 10 }] }]
create table if not exists public.workouts (
  id uuid primary key default gen_random_uuid(),
  membership_id uuid not null references public.memberships on delete cascade,
  author_id uuid not null references public.profiles,
  done_on date not null,
  kind text not null default 'self' check (kind in ('pt', 'self')),
  exercises jsonb not null default '[]' check (jsonb_typeof(exercises) = 'array'),
  memo text check (length(memo) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.homework (
  id uuid primary key default gen_random_uuid(),
  membership_id uuid not null references public.memberships on delete cascade,
  created_by uuid not null references public.profiles,
  name text not null check (length(name) between 1 and 60),
  target text not null default '' check (length(target) <= 100),
  done boolean not null default false,
  done_at timestamptz,
  created_at timestamptz not null default now()
);

-- 식단·운동 기록에 다는 코멘트
create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  membership_id uuid not null references public.memberships on delete cascade,
  target_type text not null check (target_type in ('meal', 'workout')),
  target_id uuid not null,
  author_id uuid not null references public.profiles,
  body text not null check (length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);

create index if not exists sessions_m_idx on public.sessions (membership_id, starts_at);
create index if not exists slots_t_idx on public.availability_slots (trainer_id, starts_at);
create index if not exists messages_m_idx on public.messages (membership_id, created_at);
create index if not exists meals_m_idx on public.meals (membership_id, eaten_on desc);
create index if not exists workouts_m_idx on public.workouts (membership_id, done_on desc);
create index if not exists homework_m_idx on public.homework (membership_id);
create index if not exists comments_t_idx on public.comments (target_id);

-- ===================================================================
-- 도우미 함수
-- ===================================================================

create or replace function public.in_membership(mid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from memberships m
    where m.id = mid and (m.trainer_id = auth.uid() or m.member_id = auth.uid()));
$$;

create or replace function public.kst(ts timestamptz)
returns text language sql immutable as $$
  select to_char(ts at time zone 'Asia/Seoul', 'FMMM/FMDD HH24:MI');
$$;

-- 시스템 메시지 (함수 안에서만 사용)
create or replace function public._sys(mid uuid, body text)
returns void language sql security definer set search_path = public as $$
  insert into messages (membership_id, sender_id, body, kind) values (mid, auth.uid(), body, 'system');
$$;
revoke all on function public._sys(uuid, text) from public, anon, authenticated;

-- 상대가 없는(혼자 쓰는) PT인지
create or replace function public._solo(m public.memberships)
returns boolean language sql immutable as $$
  select m.trainer_id is null or m.member_id is null;
$$;

-- ===================================================================
-- 연결
-- ===================================================================

-- 초대 코드 사용: 내 역할에 맞는 빈 자리에 들어간다
create or replace function public.redeem_invite(code text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  my_role text;
  m memberships;
begin
  select role into my_role from profiles where id = auth.uid();
  if my_role is null then raise exception '프로필을 먼저 만들어 주세요'; end if;

  select * into m from memberships where invite_code = upper(trim(code)) for update;
  if m.id is null then raise exception '유효하지 않은 코드예요'; end if;
  if m.trainer_id = auth.uid() or m.member_id = auth.uid() then raise exception '이미 연결된 PT예요'; end if;

  if my_role = 'trainer' and m.trainer_id is null then
    update memberships set trainer_id = auth.uid() where id = m.id;
  elsif my_role = 'member' and m.member_id is null then
    update memberships set member_id = auth.uid() where id = m.id;
  else
    raise exception '%', case
      when my_role = 'trainer' and m.trainer_id is not null then '이미 트레이너가 연결된 PT예요'
      when my_role = 'member' and m.member_id is not null then '이미 회원이 연결된 PT예요'
      else '연결할 수 없는 코드예요' end;
  end if;

  perform _sys(m.id, case when my_role = 'trainer' then '트레이너로 연결됐어요' else '회원으로 연결됐어요' end);
  return m.id;
end $$;

-- 재등록: 횟수 추가
create or replace function public.add_sessions(mid uuid, n int)
returns void language plpgsql security definer set search_path = public as $$
declare total int;
begin
  if not in_membership(mid) then raise exception '권한이 없어요'; end if;
  if n < 1 or n > 200 then raise exception '1~200회 사이로 입력해 주세요'; end if;
  update memberships set total_sessions = total_sessions + n where id = mid returning total_sessions into total;
  perform _sys(mid, n || '회 재등록 (총 ' || total || '회)');
end $$;

-- ===================================================================
-- 일정
-- ===================================================================

-- 시간 제안. 혼자 쓰는 PT면 바로 확정.
create or replace function public.propose_session(mid uuid, at timestamptz, note text default null, minutes int default 50)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  m memberships;
  sid uuid;
  st text;
begin
  if not in_membership(mid) then raise exception '권한이 없어요'; end if;
  select * into m from memberships where id = mid;
  if at < now() then raise exception '지난 시간은 제안할 수 없어요'; end if;
  st := case when _solo(m) then 'confirmed' else 'proposed' end;
  insert into sessions (membership_id, starts_at, duration_min, status, proposed_by, note)
    values (mid, at, minutes, st, auth.uid(), nullif(trim(note), '')) returning id into sid;
  if st = 'proposed' then
    perform _sys(mid, kst(at) || ' PT 제안' || coalesce(' · ' || nullif(trim(note), ''), ''));
  end if;
  return sid;
end $$;

-- 제안에 응답 (제안한 사람은 응답할 수 없음)
create or replace function public.respond_session(sid uuid, accept boolean)
returns void language plpgsql security definer set search_path = public as $$
declare s sessions;
begin
  select * into s from sessions where id = sid for update;
  if s.id is null or not in_membership(s.membership_id) then raise exception '권한이 없어요'; end if;
  if s.status <> 'proposed' then raise exception '이미 처리된 제안이에요'; end if;
  if s.proposed_by = auth.uid() then raise exception '내가 보낸 제안이에요'; end if;
  update sessions set status = case when accept then 'confirmed' else 'declined' end, updated_at = now() where id = sid;
  perform _sys(s.membership_id, kst(s.starts_at) || case when accept then ' PT 확정' else ' 제안 거절' end);
end $$;

-- 확정 일정 취소 요청. 혼자 쓰는 PT면 바로 취소.
create or replace function public.request_cancel(sid uuid, reason text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  s sessions;
  m memberships;
  late boolean;
begin
  select * into s from sessions where id = sid for update;
  if s.id is null or not in_membership(s.membership_id) then raise exception '권한이 없어요'; end if;
  if s.status <> 'confirmed' then raise exception '확정된 일정만 취소할 수 있어요'; end if;
  if s.starts_at < now() then raise exception '이미 지난 일정이에요'; end if;
  select * into m from memberships where id = s.membership_id;

  if _solo(m) then
    update sessions set status = 'cancelled', updated_at = now() where id = sid;
    update availability_slots set session_id = null where session_id = sid;
    return;
  end if;

  late := s.starts_at - now() < make_interval(hours => m.late_cancel_hours);
  update sessions set status = 'cancel_requested', cancel_requested_by = auth.uid(),
    cancel_reason = nullif(trim(reason), ''), late_cancel = late, updated_at = now() where id = sid;
  perform _sys(s.membership_id, kst(s.starts_at) || ' 취소 요청'
    || coalesce(' · ' || nullif(trim(reason), ''), '')
    || case when late and m.late_cancel_charge and auth.uid() = m.member_id
            then ' (' || m.late_cancel_hours || '시간 이내 취소라 승인 시 1회 차감)' else '' end);
end $$;

-- 취소 요청에 응답 (요청한 사람은 응답할 수 없음)
create or replace function public.resolve_cancel(sid uuid, approve boolean)
returns void language plpgsql security definer set search_path = public as $$
declare
  s sessions;
  m memberships;
  charge boolean;
begin
  select * into s from sessions where id = sid for update;
  if s.id is null or not in_membership(s.membership_id) then raise exception '권한이 없어요'; end if;
  if s.status <> 'cancel_requested' then raise exception '처리할 취소 요청이 없어요'; end if;
  if s.cancel_requested_by = auth.uid() then raise exception '내가 보낸 요청이에요'; end if;
  select * into m from memberships where id = s.membership_id;

  if approve then
    -- 회원이 늦게 취소했고, 트레이너가 차감 규칙을 켜둔 경우에만 차감
    charge := s.late_cancel and m.late_cancel_charge and s.cancel_requested_by = m.member_id;
    update sessions set status = 'cancelled', charged = charge, updated_at = now() where id = sid;
    update availability_slots set session_id = null where session_id = sid;
    perform _sys(s.membership_id, kst(s.starts_at) || ' 취소 승인' || case when charge then ' · 1회 차감' else '' end);
  else
    update sessions set status = 'confirmed', cancel_requested_by = null, cancel_reason = null,
      late_cancel = false, updated_at = now() where id = sid;
    perform _sys(s.membership_id, kst(s.starts_at) || ' 취소 요청 거절 · 일정 유지');
  end if;
end $$;

-- 보낸 제안·취소 요청 철회
create or replace function public.withdraw_session(sid uuid)
returns void language plpgsql security definer set search_path = public as $$
declare s sessions;
begin
  select * into s from sessions where id = sid for update;
  if s.id is null or not in_membership(s.membership_id) then raise exception '권한이 없어요'; end if;
  if s.status = 'proposed' and s.proposed_by = auth.uid() then
    delete from sessions where id = sid;
    perform _sys(s.membership_id, kst(s.starts_at) || ' 제안 철회');
  elsif s.status = 'cancel_requested' and s.cancel_requested_by = auth.uid() then
    update sessions set status = 'confirmed', cancel_requested_by = null, cancel_reason = null,
      late_cancel = false, updated_at = now() where id = sid;
    perform _sys(s.membership_id, kst(s.starts_at) || ' 취소 요청 철회');
  else
    raise exception '철회할 수 없어요';
  end if;
end $$;

-- 회원이 트레이너의 가능 시간을 골라 바로 예약
create or replace function public.book_slot(slot uuid, mid uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  sl availability_slots;
  m memberships;
  sid uuid;
begin
  select * into m from memberships where id = mid;
  if m.id is null or m.member_id is distinct from auth.uid() then raise exception '권한이 없어요'; end if;
  select * into sl from availability_slots where id = slot for update;
  if sl.id is null or sl.trainer_id is distinct from m.trainer_id then raise exception '이 트레이너의 시간이 아니에요'; end if;
  if sl.session_id is not null then raise exception '이미 예약된 시간이에요'; end if;
  if sl.starts_at < now() then raise exception '지난 시간이에요'; end if;
  insert into sessions (membership_id, starts_at, duration_min, status, proposed_by)
    values (mid, sl.starts_at, sl.duration_min, 'confirmed', auth.uid()) returning id into sid;
  update availability_slots set session_id = sid where id = slot;
  perform _sys(mid, kst(sl.starts_at) || ' 가능 시간 예약 · 확정');
  return sid;
end $$;

-- ===================================================================
-- 푸시 알림: 상대방의 구독 정보 (서버 API가 사용자 권한으로 호출)
-- ===================================================================
create or replace function public.push_targets(mid uuid)
returns table (endpoint text, p256dh text, auth text)
language sql stable security definer set search_path = public as $$
  select p.endpoint, p.p256dh, p.auth
  from memberships m
  join push_subscriptions p on p.user_id = case when m.trainer_id = auth.uid() then m.member_id else m.trainer_id end
  where m.id = mid and (m.trainer_id = auth.uid() or m.member_id = auth.uid());
$$;

-- ===================================================================
-- 쓰기 제한 트리거
-- ===================================================================

-- 늦은 취소 규칙은 트레이너만 (혼자 쓸 때는 회원도) 바꿀 수 있다
create or replace function public._guard_membership()
returns trigger language plpgsql as $$
begin
  if (new.late_cancel_hours, new.late_cancel_charge) is distinct from (old.late_cancel_hours, old.late_cancel_charge)
     and old.trainer_id is not null and auth.uid() is distinct from old.trainer_id then
    raise exception '취소 규칙은 트레이너만 바꿀 수 있어요';
  end if;
  return new;
end $$;
drop trigger if exists guard_membership on public.memberships;
create trigger guard_membership before update on public.memberships
  for each row execute function public._guard_membership();

-- 식단 평가는 트레이너만
create or replace function public._guard_meal()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.verdict is distinct from old.verdict and not exists (
    select 1 from memberships m where m.id = old.membership_id and m.trainer_id = auth.uid()) then
    raise exception '평가는 트레이너만 할 수 있어요';
  end if;
  return new;
end $$;
drop trigger if exists guard_meal on public.meals;
create trigger guard_meal before update on public.meals
  for each row execute function public._guard_meal();

create or replace function public._touch_done()
returns trigger language plpgsql as $$
begin
  new.done_at := case when new.done then coalesce(old.done_at, now()) else null end;
  return new;
end $$;
drop trigger if exists touch_done on public.homework;
create trigger touch_done before update on public.homework
  for each row execute function public._touch_done();

-- ===================================================================
-- 권한 (RLS + 컬럼 단위 UPDATE)
-- ===================================================================
alter table public.profiles enable row level security;
alter table public.memberships enable row level security;
alter table public.sessions enable row level security;
alter table public.availability_slots enable row level security;
alter table public.messages enable row level security;
alter table public.meals enable row level security;
alter table public.workouts enable row level security;
alter table public.homework enable row level security;
alter table public.comments enable row level security;
alter table public.push_subscriptions enable row level security;

-- 바꿀 수 있는 컬럼만 열어 둔다 (연결 정보·초대 코드·일정 상태는 함수로만 변경)
revoke update on public.memberships, public.meals, public.profiles from anon, authenticated;
grant update (member_label, trainer_label, used_before, late_cancel_hours, late_cancel_charge)
  on public.memberships to authenticated;
grant update (name) on public.profiles to authenticated;
grant update (note, verdict) on public.meals to authenticated;
revoke insert, update, delete on public.sessions from anon, authenticated;

do $$
declare t text;
begin
  -- public 스키마의 기존 정책을 지우고 아래에서 다시 만든다
  for t in select format('drop policy if exists %I on %I.%I', policyname, schemaname, tablename)
           from pg_policies where schemaname = 'public'
  loop execute t; end loop;
end $$;

create policy "profiles read" on public.profiles for select using (
  id = auth.uid() or exists (select 1 from memberships m
    where (m.trainer_id = auth.uid() and m.member_id = profiles.id)
       or (m.member_id = auth.uid() and m.trainer_id = profiles.id)));
create policy "profiles insert" on public.profiles for insert with check (id = auth.uid());
create policy "profiles update" on public.profiles for update using (id = auth.uid());

create policy "memberships read" on public.memberships for select
  using (trainer_id = auth.uid() or member_id = auth.uid());
create policy "memberships insert" on public.memberships for insert with check (
  created_by = auth.uid() and (
    (trainer_id = auth.uid() and member_id is null
      and exists (select 1 from profiles p where p.id = auth.uid() and p.role = 'trainer'))
    or (member_id = auth.uid() and trainer_id is null)));
create policy "memberships update" on public.memberships for update
  using (trainer_id = auth.uid() or member_id = auth.uid());
-- 상대가 없을 때만 만든 사람이 삭제
create policy "memberships delete" on public.memberships for delete
  using (created_by = auth.uid() and (trainer_id is null or member_id is null));

create policy "sessions read" on public.sessions for select using (in_membership(membership_id));

create policy "slots read" on public.availability_slots for select using (
  trainer_id = auth.uid() or exists (select 1 from memberships m
    where m.trainer_id = availability_slots.trainer_id and m.member_id = auth.uid()));
create policy "slots insert" on public.availability_slots for insert with check (
  trainer_id = auth.uid() and session_id is null
  and exists (select 1 from profiles p where p.id = auth.uid() and p.role = 'trainer'));
create policy "slots delete" on public.availability_slots for delete
  using (trainer_id = auth.uid() and session_id is null);

create policy "messages read" on public.messages for select using (in_membership(membership_id));
create policy "messages insert" on public.messages for insert
  with check (in_membership(membership_id) and sender_id = auth.uid() and kind = 'text');

create policy "meals read" on public.meals for select using (in_membership(membership_id));
create policy "meals insert" on public.meals for insert
  with check (in_membership(membership_id) and author_id = auth.uid() and verdict is null);
create policy "meals update" on public.meals for update using (in_membership(membership_id));
create policy "meals delete" on public.meals for delete using (author_id = auth.uid());

create policy "workouts read" on public.workouts for select using (in_membership(membership_id));
create policy "workouts insert" on public.workouts for insert
  with check (in_membership(membership_id) and author_id = auth.uid());
create policy "workouts update" on public.workouts for update
  using (author_id = auth.uid()) with check (author_id = auth.uid() and in_membership(membership_id));
create policy "workouts delete" on public.workouts for delete using (author_id = auth.uid());

create policy "homework all" on public.homework for all
  using (in_membership(membership_id))
  with check (in_membership(membership_id));

create policy "comments read" on public.comments for select using (in_membership(membership_id));
create policy "comments insert" on public.comments for insert
  with check (in_membership(membership_id) and author_id = auth.uid());
create policy "comments delete" on public.comments for delete using (author_id = auth.uid());

create policy "push own" on public.push_subscriptions for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- 함수 실행 권한
revoke execute on function public.push_targets(uuid) from public, anon;
grant execute on function public.redeem_invite(text), public.add_sessions(uuid, int),
  public.propose_session(uuid, timestamptz, text, int), public.respond_session(uuid, boolean),
  public.request_cancel(uuid, text), public.resolve_cancel(uuid, boolean),
  public.withdraw_session(uuid), public.book_slot(uuid, uuid), public.push_targets(uuid)
  to authenticated;

-- ===================================================================
-- 실시간 + 사진 저장소
-- ===================================================================
do $$
declare t text;
begin
  foreach t in array array['messages','sessions','meals','workouts','homework','comments','availability_slots','memberships'] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;

insert into storage.buckets (id, name, public) values ('meals', 'meals', false)
on conflict (id) do nothing;

drop policy if exists "meal photos read" on storage.objects;
create policy "meal photos read" on storage.objects for select
  using (bucket_id = 'meals' and public.in_membership(((storage.foldername(name))[1])::uuid));
drop policy if exists "meal photos write" on storage.objects;
create policy "meal photos write" on storage.objects for insert
  with check (bucket_id = 'meals' and public.in_membership(((storage.foldername(name))[1])::uuid));
