-- PT메이트 스키마: Supabase SQL Editor에 통째로 붙여넣고 실행하세요.

-- 1) 프로필 -------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  name text not null,
  role text not null check (role in ('trainer', 'member')),
  created_at timestamptz not null default now()
);

-- 2) 트레이너-회원 연결 (PT 등록 1건) -----------------------------------
create table if not exists public.memberships (
  id uuid primary key default gen_random_uuid(),
  trainer_id uuid not null references public.profiles on delete cascade,
  member_id uuid references public.profiles on delete set null,
  member_label text not null,                 -- 트레이너가 붙인 회원 이름
  total_sessions int not null check (total_sessions > 0),
  used_before int not null default 0 check (used_before >= 0),
  invite_code text not null unique default upper(substr(md5(random()::text), 1, 6)),
  created_at timestamptz not null default now()
);

-- 3) PT 일정 ------------------------------------------------------------
--  proposed  : 한쪽이 시간 제안, 상대 수락 대기
--  confirmed : 확정 (지나면 사용한 횟수로 계산)
--  declined  : 거절
--  cancelled : 확정 후 취소
create table if not exists public.sessions (
  id uuid primary key default gen_random_uuid(),
  membership_id uuid not null references public.memberships on delete cascade,
  starts_at timestamptz not null,
  duration_min int not null default 50,
  status text not null default 'proposed'
    check (status in ('proposed', 'confirmed', 'declined', 'cancelled')),
  proposed_by uuid not null references public.profiles,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 4) 대화 ---------------------------------------------------------------
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  membership_id uuid not null references public.memberships on delete cascade,
  sender_id uuid not null references public.profiles,
  body text not null check (length(body) between 1 and 4000),
  kind text not null default 'text' check (kind in ('text', 'system')),
  created_at timestamptz not null default now()
);

-- 5) 식단 ---------------------------------------------------------------
create table if not exists public.meals (
  id uuid primary key default gen_random_uuid(),
  membership_id uuid not null references public.memberships on delete cascade,
  author_id uuid not null references public.profiles,
  eaten_on date not null default current_date,
  meal_type text not null check (meal_type in ('breakfast', 'lunch', 'dinner', 'snack')),
  photo_path text,
  note text,
  verdict text check (verdict in ('good', 'fix')),   -- 트레이너 평가
  created_at timestamptz not null default now()
);

create table if not exists public.meal_comments (
  id uuid primary key default gen_random_uuid(),
  meal_id uuid not null references public.meals on delete cascade,
  author_id uuid not null references public.profiles,
  body text not null check (length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);

create index if not exists sessions_m_idx on public.sessions (membership_id, starts_at);
create index if not exists messages_m_idx on public.messages (membership_id, created_at);
create index if not exists meals_m_idx on public.meals (membership_id, eaten_on desc);

-- 권한 도우미 -----------------------------------------------------------
create or replace function public.in_membership(mid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from memberships m
    where m.id = mid and (m.trainer_id = auth.uid() or m.member_id = auth.uid())
  );
$$;

create or replace function public.is_trainer_of(mid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from memberships m where m.id = mid and m.trainer_id = auth.uid());
$$;

-- 회원이 초대 코드로 연결
create or replace function public.redeem_invite(code text)
returns uuid language plpgsql security definer set search_path = public as $$
declare mid uuid;
begin
  update memberships set member_id = auth.uid()
   where invite_code = upper(trim(code)) and member_id is null
     and trainer_id <> auth.uid()
  returning id into mid;
  if mid is null then raise exception '유효하지 않거나 이미 사용된 코드예요'; end if;
  return mid;
end $$;

-- RLS -------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.memberships enable row level security;
alter table public.sessions enable row level security;
alter table public.messages enable row level security;
alter table public.meals enable row level security;
alter table public.meal_comments enable row level security;

drop policy if exists "profiles read" on public.profiles;
create policy "profiles read" on public.profiles for select using (
  id = auth.uid() or exists (
    select 1 from memberships m
    where (m.trainer_id = auth.uid() and m.member_id = profiles.id)
       or (m.member_id = auth.uid() and m.trainer_id = profiles.id))
);
drop policy if exists "profiles write" on public.profiles;
create policy "profiles write" on public.profiles for insert with check (id = auth.uid());
drop policy if exists "profiles update" on public.profiles;
create policy "profiles update" on public.profiles for update using (id = auth.uid());

drop policy if exists "memberships read" on public.memberships;
create policy "memberships read" on public.memberships for select
  using (trainer_id = auth.uid() or member_id = auth.uid());
drop policy if exists "memberships insert" on public.memberships;
create policy "memberships insert" on public.memberships for insert
  with check (trainer_id = auth.uid()
    and exists (select 1 from profiles p where p.id = auth.uid() and p.role = 'trainer'));
drop policy if exists "memberships update" on public.memberships;
create policy "memberships update" on public.memberships for update using (trainer_id = auth.uid());
drop policy if exists "memberships delete" on public.memberships;
create policy "memberships delete" on public.memberships for delete using (trainer_id = auth.uid());

drop policy if exists "sessions read" on public.sessions;
create policy "sessions read" on public.sessions for select using (in_membership(membership_id));
drop policy if exists "sessions insert" on public.sessions;
create policy "sessions insert" on public.sessions for insert
  with check (in_membership(membership_id) and proposed_by = auth.uid());
drop policy if exists "sessions update" on public.sessions;
create policy "sessions update" on public.sessions for update using (in_membership(membership_id));
drop policy if exists "sessions delete" on public.sessions;
create policy "sessions delete" on public.sessions for delete
  using (in_membership(membership_id) and proposed_by = auth.uid() and status = 'proposed');

drop policy if exists "messages read" on public.messages;
create policy "messages read" on public.messages for select using (in_membership(membership_id));
drop policy if exists "messages insert" on public.messages;
create policy "messages insert" on public.messages for insert
  with check (in_membership(membership_id) and sender_id = auth.uid());

drop policy if exists "meals read" on public.meals;
create policy "meals read" on public.meals for select using (in_membership(membership_id));
drop policy if exists "meals insert" on public.meals;
create policy "meals insert" on public.meals for insert
  with check (in_membership(membership_id) and author_id = auth.uid());
drop policy if exists "meals update" on public.meals;
create policy "meals update" on public.meals for update using (in_membership(membership_id));
drop policy if exists "meals delete" on public.meals;
create policy "meals delete" on public.meals for delete using (author_id = auth.uid());

drop policy if exists "comments read" on public.meal_comments;
create policy "comments read" on public.meal_comments for select
  using (exists (select 1 from meals x where x.id = meal_id and in_membership(x.membership_id)));
drop policy if exists "comments insert" on public.meal_comments;
create policy "comments insert" on public.meal_comments for insert
  with check (author_id = auth.uid()
    and exists (select 1 from meals x where x.id = meal_id and in_membership(x.membership_id)));

-- 실시간 ----------------------------------------------------------------
do $$ begin
  alter publication supabase_realtime add table public.messages, public.sessions, public.meals, public.meal_comments;
exception when duplicate_object then null; end $$;

-- 식단 사진 저장소 (비공개, 경로 첫 폴더 = membership id) --------------
insert into storage.buckets (id, name, public) values ('meals', 'meals', false)
on conflict (id) do nothing;

drop policy if exists "meal photos read" on storage.objects;
create policy "meal photos read" on storage.objects for select
  using (bucket_id = 'meals' and public.in_membership(((storage.foldername(name))[1])::uuid));
drop policy if exists "meal photos write" on storage.objects;
create policy "meal photos write" on storage.objects for insert
  with check (bucket_id = 'meals' and public.in_membership(((storage.foldername(name))[1])::uuid));
