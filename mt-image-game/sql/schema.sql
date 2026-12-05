-- =====================================================================
-- MT 이미지게임 데이터베이스 (Supabase SQL Editor 에 통째로 붙여넣고 Run)
-- 여러 번 실행해도 안전합니다(이미 있으면 건너뜀).
-- =====================================================================

-- 1) 표 ----------------------------------------------------------------
create table if not exists participants (
  id         smallint primary key,
  name       text not null unique,
  sort_order smallint not null unique          -- 가나다순 번호
);

create table if not exists rounds (
  id          bigserial primary key,
  number      int  not null unique,            -- ROUND 번호(자동 증가)
  status      text not null default 'voting' check (status in ('voting','closed','revealed')),
  started_at  timestamptz not null default now(),
  closed_at   timestamptz,
  revealed_at timestamptz
);

-- 게임 진행 상태(딱 1행). 공개해도 되는 값만 들어 있어서 실시간(Realtime)으로 내보냅니다.
create table if not exists game (
  id                 smallint primary key default 1 check (id = 1),
  phase              text not null default 'lobby' check (phase in ('lobby','voting','closed','revealed')),
  round_id           bigint references rounds(id) on delete set null,
  round_number       int  not null default 0,
  voted_count        int  not null default 0,
  total_participants int  not null default 32,
  revealed_at        timestamptz,
  version            bigint not null default 0,
  updated_at         timestamptz not null default now()
);

-- 투표 기록: 라운드당 1명 1표 (UNIQUE 로 중복 방지)
create table if not exists votes (
  id           bigserial primary key,
  round_id     bigint   not null references rounds(id) on delete cascade,
  voter_id     smallint not null references participants(id),
  candidate_id smallint not null references participants(id),
  created_at   timestamptz not null default now(),
  constraint votes_one_per_round unique (round_id, voter_id)
);
create index if not exists votes_round_candidate_idx on votes (round_id, candidate_id);

-- 기기 점유: 이름 1개 = 기기 1대. 토큰 원문은 저장하지 않고 해시만 저장.
create table if not exists claims (
  participant_id smallint primary key references participants(id),
  token_hash     text not null unique,
  claimed_at     timestamptz not null default now(),
  last_seen      timestamptz not null default now()
);

-- 2) 참가자 32명 (가나다순) -----------------------------------------------
insert into participants (id, name, sort_order) values
  (1, '권세연', 1),
  (2, '김민경', 2),
  (3, '김민지', 3),
  (4, '김유진', 4),
  (5, '김윤배', 5),
  (6, '김지우', 6),
  (7, '김진우', 7),
  (8, '김현서', 8),
  (9, '김희담', 9),
  (10, '박유진', 10),
  (11, '배세운', 11),
  (12, '배진원', 12),
  (13, '배혜원', 13),
  (14, '백신우', 14),
  (15, '손건희', 15),
  (16, '송민아', 16),
  (17, '송혜민', 17),
  (18, '오민교', 18),
  (19, '오제혁', 19),
  (20, '옥원주', 20),
  (21, '윤수빈', 21),
  (22, '이승현', 22),
  (23, '이인석', 23),
  (24, '이재용', 24),
  (25, '이제형', 25),
  (26, '이현규', 26),
  (27, '전정수', 27),
  (28, '진휘', 28),
  (29, '차세라', 29),
  (30, '차현철', 30),
  (31, '홍성표', 31),
  (32, '황광윤', 32)
on conflict (id) do nothing;

insert into game (id) values (1) on conflict (id) do nothing;

-- 3) 서버 함수: 투표 저장/마감/공개를 한 번에(원자적으로) 처리 ---------------
-- 모든 함수는 game 행을 잠그고(FOR UPDATE) 시작하므로 32명이 동시에 눌러도 순서대로 정확히 처리됩니다.

create or replace function mt_start_round() returns jsonb language plpgsql as $$
declare g game%rowtype; r_id bigint; n int;
begin
  select * into g from game where id = 1 for update;
  if g.phase = 'voting' then return jsonb_build_object('ok', false, 'error', 'already_voting'); end if;
  if g.phase = 'closed' then return jsonb_build_object('ok', false, 'error', 'not_revealed'); end if;
  n := coalesce((select max(number) from rounds), 0) + 1;
  insert into rounds (number, status) values (n, 'voting') returning id into r_id;
  update game set phase = 'voting', round_id = r_id, round_number = n, voted_count = 0,
         revealed_at = null, total_participants = (select count(*) from participants),
         version = version + 1, updated_at = now()
   where id = 1;
  return jsonb_build_object('ok', true, 'round', n);
end $$;

create or replace function mt_cast_vote(p_voter smallint, p_candidate smallint) returns jsonb language plpgsql as $$
declare g game%rowtype; cnt int; auto boolean := false;
begin
  select * into g from game where id = 1 for update;
  if g.phase <> 'voting' then return jsonb_build_object('ok', false, 'error', 'not_voting'); end if;
  if not exists (select 1 from participants where id = p_voter)
     or not exists (select 1 from participants where id = p_candidate) then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;
  begin
    insert into votes (round_id, voter_id, candidate_id) values (g.round_id, p_voter, p_candidate);
  exception when unique_violation then
    return jsonb_build_object('ok', false, 'error', 'already_voted');
  end;
  select count(*) into cnt from votes where round_id = g.round_id;
  if cnt >= g.total_participants then
    auto := true;
    update rounds set status = 'closed', closed_at = now() where id = g.round_id;
  end if;
  update game set voted_count = cnt, phase = case when auto then 'closed' else phase end,
         version = version + 1, updated_at = now()
   where id = 1;
  return jsonb_build_object('ok', true, 'voted_count', cnt, 'auto_closed', auto);
end $$;

create or replace function mt_close_round() returns jsonb language plpgsql as $$
declare g game%rowtype;
begin
  select * into g from game where id = 1 for update;
  if g.phase <> 'voting' then return jsonb_build_object('ok', false, 'error', 'not_voting'); end if;
  update rounds set status = 'closed', closed_at = now() where id = g.round_id;
  update game set phase = 'closed', version = version + 1, updated_at = now() where id = 1;
  return jsonb_build_object('ok', true);
end $$;

create or replace function mt_reveal() returns jsonb language plpgsql as $$
declare g game%rowtype;
begin
  select * into g from game where id = 1 for update;
  if g.phase <> 'closed' then return jsonb_build_object('ok', false, 'error', 'not_closed'); end if;
  -- 공개 시각을 1.5초 뒤로 잡는다: 모든 폰이 신호를 받은 뒤 동시에 3·2·1 카운트다운을 시작하도록
  update rounds set status = 'revealed', revealed_at = clock_timestamp() + interval '1500 milliseconds' where id = g.round_id;
  update game set phase = 'revealed', revealed_at = clock_timestamp() + interval '1500 milliseconds',
         version = version + 1, updated_at = now() where id = 1;
  return jsonb_build_object('ok', true);
end $$;

create or replace function mt_reset_game() returns jsonb language plpgsql as $$
begin
  perform 1 from game where id = 1 for update;
  update game set round_id = null where id = 1;
  delete from votes;
  delete from rounds;
  update game set phase = 'lobby', round_number = 0, voted_count = 0, revealed_at = null,
         version = version + 1, updated_at = now()
   where id = 1;
  return jsonb_build_object('ok', true);
end $$;

-- 4) 보안(RLS): 일반 사용자(anon)는 votes/claims/rounds 를 아예 못 읽습니다 ----
alter table participants enable row level security;
alter table rounds       enable row level security;
alter table game         enable row level security;
alter table votes        enable row level security;
alter table claims       enable row level security;

do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on all tables in schema public from anon, authenticated;
    revoke all on all sequences in schema public from anon, authenticated;
    revoke execute on all functions in schema public from public, anon, authenticated;
    grant select on game, participants to anon, authenticated;
    drop policy if exists "game is public" on game;
    create policy "game is public" on game for select to anon, authenticated using (true);
    drop policy if exists "participants are public" on participants;
    create policy "participants are public" on participants for select to anon, authenticated using (true);
  end if;
end $$;

-- 5) 실시간(Realtime): 공개 상태(game)만 내보냄. 투표자/후보 정보는 절대 포함되지 않음 -------
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables
                      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'game') then
    alter publication supabase_realtime add table game;
  end if;
end $$;
