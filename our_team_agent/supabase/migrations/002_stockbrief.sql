-- StockBrief private workflow state.
-- Apply with Supabase CLI or the SQL editor in the shared team project.

create extension if not exists pgcrypto;

create table if not exists public.watchlists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  symbols text[] not null check (cardinality(symbols) between 1 and 20),
  recipient_email text not null check (recipient_email ~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
  schedule text not null default 'manual' check (schedule in ('open', 'close', 'manual')),
  is_active boolean not null default true,
  paused boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists watchlists_one_active_per_user
  on public.watchlists(user_id) where is_active;

create table if not exists public.market_evidence (
  id uuid primary key default gen_random_uuid(),
  run_id uuid,
  user_id uuid not null references auth.users(id) on delete cascade,
  symbol text not null,
  price numeric not null,
  comparison_price numeric not null,
  percent_change numeric not null,
  market_status text not null,
  currency text not null,
  observed_at timestamptz not null,
  source_name text not null,
  source_url text not null,
  freshness_seconds integer not null check (freshness_seconds >= 0),
  created_at timestamptz not null default now()
);

create table if not exists public.context_evidence (
  id uuid primary key default gen_random_uuid(),
  run_id uuid,
  user_id uuid not null references auth.users(id) on delete cascade,
  symbol text not null,
  claim text not null,
  source_name text not null,
  source_url text not null,
  published_at timestamptz,
  retrieved_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table if not exists public.briefing_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  watchlist_id uuid references public.watchlists(id) on delete set null,
  idempotency_key text not null,
  status text not null check (status in ('running', 'completed', 'failed', 'held_for_review')),
  model_id text,
  output jsonb,
  error_code text,
  delivery_status text not null default 'not_sent' check (delivery_status in ('not_sent', 'queued', 'accepted', 'failed')),
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  unique (user_id, idempotency_key)
);

create table if not exists public.review_packets (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.briefing_runs(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  symbol text not null,
  question text not null,
  evidence jsonb not null default '[]'::jsonb,
  decision text not null default 'pending' check (decision in ('pending', 'approved', 'rejected')),
  decided_by uuid references auth.users(id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now()
);

create unique index if not exists review_packets_one_per_symbol
  on public.review_packets(run_id, symbol);

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'watchlists_recipient_email_format'
      and conrelid = 'public.watchlists'::regclass
  ) then
    alter table public.watchlists
      add constraint watchlists_recipient_email_format
      check (recipient_email ~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$');
  end if;
end $$;

create table if not exists public.lessons (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  topic text not null,
  lesson text not null,
  outcome text not null default 'review',
  source_run_id uuid references public.briefing_runs(id) on delete set null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  switched_off_at timestamptz
);

alter table public.lessons add column if not exists outcome text not null default 'review';

create unique index if not exists lessons_one_per_outcome
  on public.lessons(source_run_id, outcome);

create table if not exists public.reviewers (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null,
  role text not null default 'alternate' check (role in ('owner', 'alternate')),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.agent_settings (
  key text primary key,
  label text not null,
  kind text not null check (kind in ('boolean', 'number', 'text')),
  value jsonb not null,
  reason text not null,
  changed_by uuid references auth.users(id) on delete set null,
  changed_at timestamptz not null default now()
);

create table if not exists public.problem_reports (
  id uuid primary key default gen_random_uuid(),
  run_id uuid references public.briefing_runs(id) on delete set null,
  user_id uuid not null references auth.users(id) on delete cascade,
  note text not null check (char_length(note) between 1 and 2000),
  status text not null default 'open' check (status in ('open', 'reviewed', 'closed')),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

insert into public.agent_settings(key, label, kind, value, reason)
values
  ('paused', 'Stop all new StockBrief runs', 'boolean', 'false'::jsonb, 'Safe default: the owner can pause retrieval, model calls, and delivery.'),
  ('max_symbols', 'Maximum symbols per run', 'number', '20'::jsonb, 'Fixed workflow limit from the permissions plan.'),
  ('max_investigation_calls', 'Maximum investigation calls per evidence gap', 'number', '5'::jsonb, 'Fixed workflow limit from the permissions plan.')
on conflict (key) do nothing;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists watchlists_set_updated_at on public.watchlists;
create trigger watchlists_set_updated_at
before update on public.watchlists
for each row execute function public.set_updated_at();

alter table public.watchlists enable row level security;
alter table public.market_evidence enable row level security;
alter table public.context_evidence enable row level security;
alter table public.briefing_runs enable row level security;
alter table public.review_packets enable row level security;
alter table public.lessons enable row level security;
alter table public.reviewers enable row level security;
alter table public.agent_settings enable row level security;
alter table public.problem_reports enable row level security;

create or replace function public.is_active_reviewer()
returns boolean
language sql
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.reviewers
    where user_id = auth.uid() and is_active
  );
$$;

revoke all on function public.is_active_reviewer() from public;
grant execute on function public.is_active_reviewer() to authenticated;

drop policy if exists watchlists_owner on public.watchlists;
create policy watchlists_owner on public.watchlists
for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists market_evidence_owner on public.market_evidence;
create policy market_evidence_owner on public.market_evidence
for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists context_evidence_owner on public.context_evidence;
create policy context_evidence_owner on public.context_evidence
for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists briefing_runs_owner on public.briefing_runs;
create policy briefing_runs_owner on public.briefing_runs
for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists review_packets_owner on public.review_packets;
drop policy if exists review_packets_access on public.review_packets;
create policy review_packets_access on public.review_packets
for all using (auth.uid() = user_id or public.is_active_reviewer())
with check (auth.uid() = user_id or public.is_active_reviewer());

drop policy if exists lessons_owner on public.lessons;
create policy lessons_owner on public.lessons
for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists reviewers_self_or_owner on public.reviewers;
create policy reviewers_self_or_owner on public.reviewers
for select using (auth.uid() = user_id or public.is_active_reviewer());

drop policy if exists agent_settings_reviewer on public.agent_settings;
create policy agent_settings_reviewer on public.agent_settings
for select using (public.is_active_reviewer());

drop policy if exists problem_reports_owner_or_reviewer on public.problem_reports;
create policy problem_reports_owner_or_reviewer on public.problem_reports
for all using (auth.uid() = user_id or public.is_active_reviewer())
with check (auth.uid() = user_id or public.is_active_reviewer());

revoke all on public.reviewers, public.agent_settings, public.problem_reports from anon;
grant select on public.reviewers to authenticated;
grant select on public.agent_settings to authenticated;
grant select, insert, update on public.problem_reports to authenticated;
