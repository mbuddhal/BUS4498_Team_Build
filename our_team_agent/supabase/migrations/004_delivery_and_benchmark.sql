-- Scheduled delivery receipts and idempotency state.
-- The Edge Function sends only after it has generated a fresh market-close report.
alter table public.report_schedules
  add column if not exists last_attempt_at timestamptz,
  add column if not exists last_delivery_status text not null default 'not_attempted',
  add column if not exists provider_message_id text,
  add column if not exists last_error text,
  add column if not exists last_run_id uuid references public.briefing_runs(id) on delete set null;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'report_schedules_delivery_status'
      and conrelid = 'public.report_schedules'::regclass
  ) then
    alter table public.report_schedules
      add constraint report_schedules_delivery_status
      check (last_delivery_status in ('not_attempted', 'processing', 'accepted', 'held_for_review', 'failed'));
  end if;
end $$;

create index if not exists report_schedules_due_lookup
  on public.report_schedules(status, last_delivery_status, last_attempt_at);

alter table public.report_schedules enable row level security;
drop policy if exists report_schedules_owner on public.report_schedules;
create policy report_schedules_owner on public.report_schedules
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

revoke all on public.report_schedules from anon;
grant select, insert, update, delete on public.report_schedules to authenticated;
