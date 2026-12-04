-- Explicit StockBrief reviewer allowlist for the two designated team reviewers.
-- These are Supabase Auth user IDs, not browser-side roles or editable metadata.
update public.reviewers
set is_active = false
where user_id not in (
  'c5cdb688-efb9-4076-b937-2eb21a5f1093'::uuid,
  '95ecc765-686c-4823-9445-7a86bd75f6a8'::uuid
);

insert into public.reviewers (user_id, display_name, role, is_active)
values
  ('c5cdb688-efb9-4076-b937-2eb21a5f1093'::uuid, 'Manu', 'owner', true),
  ('95ecc765-686c-4823-9445-7a86bd75f6a8'::uuid, 'Zoe', 'alternate', true)
on conflict (user_id) do update
set display_name = excluded.display_name,
    role = excluded.role,
    is_active = true;

create or replace function public.is_active_reviewer()
returns boolean
language sql
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.reviewers
    where user_id = auth.uid()
      and is_active
      and user_id in (
        'c5cdb688-efb9-4076-b937-2eb21a5f1093'::uuid,
        '95ecc765-686c-4823-9445-7a86bd75f6a8'::uuid
      )
  );
$$;
