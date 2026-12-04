# Reviewer setup

StockBrief uses two account experiences:

- A normal account can save a watchlist, run reports, and see market facts immediately.
- A designated reviewer account can resolve evidence exceptions. Reviewer access is not granted by a browser flag or editable user metadata.

## Create the accounts

1. Create or confirm the normal test account in Supabase Auth.
2. Create or confirm the reviewer accounts in Supabase Auth. The project allowlist is recorded in `supabase/migrations/006_reviewer_allowlist.sql` and currently contains only the Manu and Zoe Auth user IDs.
3. If the reviewer identities change, update migration 006 and apply the corresponding allowlist update in the Supabase SQL editor. Do not grant reviewer access through browser flags, display names, or editable user metadata.

For a one-off reviewer identity, the underlying table operation is:

```sql
insert into public.reviewers (user_id, display_name, role, is_active)
values ('REVIEWER_AUTH_USER_ID', 'Designated StockBrief reviewer', 'owner', true)
on conflict (user_id) do update
set display_name = excluded.display_name,
    role = excluded.role,
    is_active = excluded.is_active;
```

Replace only the placeholder user ID. Do not put passwords, service-role keys, or provider secrets in this file or in the browser.

## Exception behavior

Routine reports do not wait for a person. The report shows market facts and neutral context automatically. A review packet is created only when evidence is missing, stale, conflicting, poorly matched, time-misaligned, or the proposed wording is too strong.

The reviewer console appears after the designated account signs in. Each packet includes the proposed wording, exception reason, evidence quality, article links, and publication times. The reviewer can include the factor as a possible contributor, edit it, remove it, or request more evidence. A rejected factor is removed from the final explanation; the market facts remain available.

## Test accounts

Use separate test identities in the handoff rather than publishing real account passwords. A normal account should verify that it cannot see the reviewer console or call reviewer decisions. A reviewer account should verify the queue, evidence links, all four decisions, and the lesson saved for the next run.
