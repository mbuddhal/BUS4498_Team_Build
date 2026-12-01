-- Market-report workflow revision: watchlists are symbol-only; delivery is optional and account-scoped.
alter table public.watchlists drop column if exists recipient_email;
alter table public.watchlists drop column if exists schedule;

create table if not exists public.report_schedules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  watchlist_id uuid references public.watchlists(id) on delete cascade,
  recipient_email text not null check (recipient_email ~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
  schedule_kind text not null default 'market_close' check (schedule_kind in ('market_close')),
  report_scope text not null default 'live' check (report_scope in ('live', 'previous_close')),
  timezone text not null default 'America/Los_Angeles',
  status text not null default 'active' check (status in ('active', 'paused', 'canceled')),
  last_sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists report_schedules_one_active_per_user
  on public.report_schedules(user_id) where status = 'active';

alter table public.report_schedules enable row level security;
drop policy if exists report_schedules_owner on public.report_schedules;
create policy report_schedules_owner on public.report_schedules
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

revoke all on public.report_schedules from anon;
grant select, insert, update, delete on public.report_schedules to authenticated;
