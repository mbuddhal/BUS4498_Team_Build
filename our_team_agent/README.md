# StockBrief

StockBrief is a BUS 4498 classroom prototype for people who want a fast, readable market report for a personal watchlist. A visitor can sign in, create an account, or continue anonymously; save ticker symbols; run a live or previous-close report; and download the most recent report. Each symbol shows current/closing price, open, day high, day low, previous close, percent change, and related news headlines. It does not provide personalized financial advice or make trades.

## Run the demo

From this folder:

```powershell
py -m http.server 4173
```

Open <http://127.0.0.1:4173/>. Demo mode requires no login or API key. The app stores demo watchlists, runs, reviewer decisions, and lessons in browser storage so the memory cases can be repeated after reload. Use **Reset demo** between cases.

## External tool

`market-data.js` contains a bounded, read-only adapter for the Yahoo Finance chart endpoint. Browser CORS or provider failures are explicit and cause a labeled synthetic-fixture fallback; the demo never presents fallback data as live data. To test the provider from Node without browser CORS:

```powershell
node scripts/market-data-smoke.mjs AAPL MSFT
```

## Reusable Skill

The recurring T6 composition task is documented in `agent/skills/stockbrief-briefing/SKILL.md`. The app loads `skill-contract.json` before every run and refuses to proceed when the contract is unavailable.

## Connected mode

The default `config.js` mode is demo. Use `?mode=live` only after applying `supabase/migrations/002_stockbrief.sql`, deploying the Edge Function, creating a Supabase test user, and provisioning Secrets. The publishable Supabase key may be used by the browser; `OPENAI_API_KEY` and provider keys belong only in Supabase Edge Function Secrets.

The current Edge Function retrieves Finnhub quote/candle/news evidence, performs constrained synthesis, persists runs, and keeps only questionable contributing-factor wording in an exception queue without hiding the market facts. Migration `003_market_report_workflow.sql` makes the watchlist symbol-only and adds an account-scoped market-close schedule; migration `004_delivery_and_benchmark.sql` adds delivery receipts; migration `005_exception_review_workflow.sql` adds exception reasons, evidence quality, reviewer decisions, and a pending queue; migration `006_reviewer_allowlist.sql` restricts review access to the two designated Supabase Auth users. Anonymous users can run and download reports; scheduling requires a non-anonymous account with an email. Normal users see only the market dashboard; designated reviewers get a separate Reviewer Console tab containing the exception queue, evidence ledger, memory, safeguards, and test controls. The server now includes a Resend adapter and a protected `process_due_schedules` action; actual delivery becomes active only after the provider secrets and Supabase Cron setup in `docs/scheduled-delivery-setup.md`. GitHub Pages publication is defined by `.github/workflows/deploy-pages.yml`; enable GitHub Actions as the Pages source to publish `our_team_agent/` at the repository project URL.

## Documentation

- `HANDOFF.md` contains the exact five normal and three edge test cases.
- `runtime/test-plan.md` tracks live and local verification status.
- `docs/development-handoff.md` describes the system architecture and remaining engineering checks.
