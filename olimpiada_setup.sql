-- Safe additions for the existing Xalqaro Olimpiada G‘oliblari kubogi.
-- Run once in Supabase SQL Editor. This does not activate the draft contest.

create table if not exists public.problem_test_cases (
  id uuid primary key default gen_random_uuid(),
  problem_id uuid not null references public.problems(id) on delete cascade,
  input_text text not null,
  expected_output text not null,
  is_sample boolean not null default false,
  position integer not null default 1,
  created_at timestamptz not null default now()
);

alter table public.problem_test_cases enable row level security;
revoke all on public.problem_test_cases from anon, authenticated;
grant select, insert, update, delete on public.problem_test_cases to authenticated;
grant all on public.problem_test_cases to service_role;

drop policy if exists "Read sample tests or teacher tests" on public.problem_test_cases;
create policy "Read sample tests or teacher tests"
on public.problem_test_cases for select to authenticated
using (is_sample or public.is_teacher());

drop policy if exists "Teacher manages problem tests" on public.problem_test_cases;
create policy "Teacher manages problem tests"
on public.problem_test_cases for all to authenticated
using (public.is_teacher()) with check (public.is_teacher());

alter table public.submissions
  add column if not exists solve_time_seconds integer not null default 0
  check (solve_time_seconds >= 0);

create index if not exists idx_problem_test_cases_problem
  on public.problem_test_cases(problem_id, position);
create index if not exists idx_submissions_contest_score
  on public.submissions(contest_id, score desc, solve_time_seconds, execution_time_ms);

-- Keep all scoring writes on the trusted Edge Function.
revoke insert, update, delete on public.submissions from anon, authenticated;
grant select on public.submissions to authenticated;
grant all on public.submissions to service_role;

-- Sample tests are visible to logged-in students; judge tests remain private.
with target_problems as (
  select id, title from public.problems
  where contest_id = (
    select id from public.contests
    where title = 'Xalqaro Olimpiada G‘oliblari kubogi'
    order by created_at desc limit 1
  )
), new_tests as (
  select p.title, t.input_text, t.expected_output, t.is_sample, t.position
  from (values
    ('Maxsus sonlar', '5', '0' || chr(10) || '0', true, 1),
    ('Maxsus sonlar', '30', '4' || chr(10) || '60', false, 2),
    ('Maxsus sonlar', '100', '13' || chr(10) || '636', false, 3),
    ('Maxsus sonlar', '1000', '133' || chr(10) || '66336', false, 4),
    ('Raqamlari o‘sib boruvchi son', '123', 'YES', true, 1),
    ('Raqamlari o‘sib boruvchi son', '132', 'NO', false, 2),
    ('Raqamlari o‘sib boruvchi son', '789', 'YES', false, 3),
    ('Raqamlari o‘sib boruvchi son', '321', 'NO', false, 4),
    ('Palindrom son', '121', 'YES', true, 1),
    ('Palindrom son', '123', 'NO', false, 2),
    ('Palindrom son', '909', 'YES', false, 3),
    ('Palindrom son', '100', 'NO', false, 4)
  ) as t(title, input_text, expected_output, is_sample, position)
)
insert into public.problem_test_cases(problem_id, input_text, expected_output, is_sample, position)
select p.id, t.input_text, t.expected_output, t.is_sample, t.position
from new_tests t join target_problems p using (title)
where not exists (
  select 1 from public.problem_test_cases old
  where old.problem_id = p.id and old.position = t.position
);
