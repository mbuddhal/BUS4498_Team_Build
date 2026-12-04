-- Exception-based review workflow.
-- Normal market facts remain available immediately; only questionable
-- contributing-factor wording is held for a designated reviewer.

alter table public.review_packets
  add column if not exists exception_type text not null default 'unsupported_insight',
  add column if not exists evidence_quality text not null default 'weak',
  add column if not exists proposed_wording text,
  add column if not exists decision_note text,
  add column if not exists edited_wording text;

alter table public.review_packets
  drop constraint if exists review_packets_decision_check;

alter table public.review_packets
  add constraint review_packets_decision_check
  check (decision in ('pending', 'approved', 'edited', 'rejected', 'needs_more_evidence'));

alter table public.review_packets
  drop constraint if exists review_packets_exception_type_check;

alter table public.review_packets
  add constraint review_packets_exception_type_check
  check (exception_type in ('missing_evidence', 'conflicting_evidence', 'stale_evidence', 'timing_mismatch', 'low_relevance', 'unsupported_language', 'unsupported_insight'));

alter table public.review_packets
  drop constraint if exists review_packets_evidence_quality_check;

alter table public.review_packets
  add constraint review_packets_evidence_quality_check
  check (evidence_quality in ('strong', 'mixed', 'weak', 'missing'));

create index if not exists review_packets_pending_queue
  on public.review_packets(decision, created_at)
  where decision = 'pending';

revoke all on public.review_packets from anon;
grant select on public.review_packets to authenticated;
