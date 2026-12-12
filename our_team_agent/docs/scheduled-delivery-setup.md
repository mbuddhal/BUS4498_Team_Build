# Scheduled market-close delivery

The app now has the complete server-side delivery path, but delivery is intentionally off until the owner connects a provider and scheduler:

1. At about 1:00 PM in the schedule's timezone on weekdays, Supabase Cron calls `process_due_schedules`.
2. The Edge Function reads the saved watchlist, retrieves fresh Finnhub quote/news data, and generates the report with the primary model.
3. A report with a pending explanation review is not emailed.
4. Resend accepts the resulting text/HTML email and the database records the provider message ID and delivery status.

For the current classroom demo, the schedule-save path is live but the configured Resend test sender is restricted to Zoe's verified recipient. The disposable professor account can demonstrate that a schedule is saved, but it should not be used to claim inbox delivery. General recipient delivery requires a verified sending domain and the scheduler setup below.

The provider's `accepted` status means Resend accepted the API request; it is not a guarantee that the message reached the inbox.

## One-time provider setup

Create or verify a sender in Resend, then add these server-side Supabase Edge Function secrets. Do not put them in `app.js`, GitHub Pages, or chat:

```text
RESEND_API_KEY
RESEND_FROM_EMAIL       # e.g. StockBrief <briefing@your-verified-domain.example>
STOCKBRIEF_CRON_SECRET  # a long random value used only by the scheduler
```

The sender must be a Resend-verified address or domain. A custom domain is optional for a class demo if Resend provides a permitted test sender, but recipient and sender restrictions still come from the provider account.

## Apply the database change

From the repository root, after the Supabase CLI is installed and the project is linked:

```powershell
supabase db push --db-url "<database-url>"
supabase functions deploy run-stockbrief --no-verify-jwt
```

The migration is `supabase/migrations/004_delivery_and_benchmark.sql`. If migration 003 is already applied, only 004 is new.

## Enable the processor with Supabase Cron

Supabase Cron uses `pg_cron`, `pg_net`, and Vault so the function URL and scheduler secret stay out of SQL history. Run the following in the Supabase SQL editor after replacing the two placeholders with values entered through the secure SQL editor workflow:

```sql
select vault.create_secret(
  'https://<project-ref>.supabase.co/functions/v1/run-stockbrief',
  'stockbrief_function_url'
);
select vault.create_secret('<same value as STOCKBRIEF_CRON_SECRET>', 'stockbrief_cron_secret');

select cron.schedule(
  'stockbrief-market-close',
  '*/15 * * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'stockbrief_function_url'),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'X-StockBrief-Cron-Secret', (select decrypted_secret from vault.decrypted_secrets where name = 'stockbrief_cron_secret')
    ),
    body := '{"action":"process_due_schedules"}'::jsonb
  );
  $$
);
```

The function itself only processes a schedule during the first 15 minutes after 1:00 PM in its saved timezone, Monday through Friday. A 15-minute Cron interval prevents the job from depending on an exact minute. This simple market-close window does not model exchange holidays; pause or cancel a schedule around holidays if exact exchange-calendar behavior is required.

To inspect or remove the job:

```sql
select * from cron.job where jobname = 'stockbrief-market-close';
select cron.unschedule('stockbrief-market-close');
```

## Model comparison benchmark

The Edge Function accepts the configured primary model and one dry-run-only comparison model. Both default to the models already documented in the project: `gpt-6-luna` and `gpt-6.1-sol`. Dry-run requests call the model, return `usage`, `ms`, and `dry_run: true`, and write no report, review packet, schedule, lesson, or email.

Run the benchmark with a short-lived Supabase access token or environment-only test-account credentials:

```powershell
$env:STOCKBRIEF_FUNCTION_URL = 'https://<project-ref>.supabase.co/functions/v1/run-stockbrief'
$env:STOCKBRIEF_ACCESS_TOKEN = '<short-lived-access-token>'
node .\scripts\model-benchmark.mjs
```

The output includes per-case pass/fail, seconds, input/output tokens, estimated cost, and an aggregate pass rate. The cases are explicitly labeled synthetic and isolate model behavior; they do not claim that the app's live Finnhub path or delivery provider succeeded.

The default cost table is editable with `BENCHMARK_PRICING_JSON`, because provider pricing and model aliases can change. The current values are standard per-million-token rates from the [OpenAI pricing page](https://platform.openai.com/pricing/). Confirm the model IDs are enabled in the API project before treating a benchmark as complete.
