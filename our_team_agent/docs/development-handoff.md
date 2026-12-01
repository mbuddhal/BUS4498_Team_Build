# StockBrief development handoff

## 1. System and readiness snapshot

- System: StockBrief, a watchlist monitoring prototype for busy student investors.
- Goal: reduce manual market-checking effort while avoiding personalized financial advice, trades, unsupported claims, and duplicate deliveries.
- Confirmed baseline: repository README, `our_team_agent/agent/workflow-of-tasks.md`, nine task specifications, and Week 11 runtime plans.
- Implementation baseline: commit `b7297f6` on `main`; the dashboard, live report workflow, and OpenAI fallback are published.
- Delivery target: GitHub Pages frontend plus Supabase database and Edge Functions. The Pages workflow publishes `our_team_agent/`; the repository owner must set GitHub Pages to use GitHub Actions once.
- Current status: dashboard demo, connected anonymous session, live/previous-close report paths, Supabase migration, and Edge Function deployment verified; Pages workflow is committed but its public deployment still needs the one-time Pages source setting.
- Owners: Manu Buddhala and Zoe Lee.

## 2. Architecture and repository map

The browser dashboard collects a symbol-only watchlist and displays a live or previous-close market report. The authenticated path calls the Supabase Edge Function, which validates the user and idempotency key, retrieves Finnhub quote/candle/news evidence, calls OpenAI for constrained explanation text, persists the run, and creates review packets when a causal explanation is unsupported. Market facts are displayed even when an explanation is held. Anonymous sessions can use owner-scoped report features; account-email scheduling uses the separate `report_schedules` table. Reviewer decisions, problem reports, and pause changes use separate guarded controller actions.

| Component | Responsibility | Source |
|---|---|---|
| Static dashboard | Watchlist UX, demo mode, pause state, review packet display | `index.html`, `app.js`, `styles.css` |
| Workflow contract | Ordered task behavior and limits | `agent/workflow-of-tasks.md`, `agent/task-specs/` |
| Persistent state | Private watchlists, evidence, runs, review packets, lessons, schedules, and delivery receipts | `supabase/migrations/002_stockbrief.sql`, `003_market_report_workflow.sql`, `004_delivery_and_benchmark.sql` |
| Synthesis controller | Auth, input/policy validation, idempotency, OpenAI call, persistence | `supabase/functions/run-stockbrief/index.ts` |
| Runtime controls | Hosting, memory, permission rules | `runtime/` |

## 3. Runtime, model, and configuration

- OpenAI model: `gpt-6-luna` through `POST https://api.openai.com/v1/responses`.
- Output contract: strict JSON schema with movement, cautious explanation, neutral suggestions, citations, limitations, and `supported`/`held_for_review` status.
- Privacy setting: `store: false` in the OpenAI request; account email is not included in the model input.
- Required secret: `OPENAI_API_KEY` in Supabase Secrets.
- Optional safe settings: `OPENAI_MODEL`, `OPENAI_COMPARISON_MODEL`, `ALLOWED_ORIGIN`.
- Delivery settings: `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, and `STOCKBRIEF_CRON_SECRET` are server-side only. The `process_due_schedules` action is protected by that secret and is intended to be invoked by Supabase Cron.
- No credentials are stored in the repository.

## 4. Tools and integrations

| Tool | Intended operation | Status |
|---|---|---|
| Supabase Auth/Database | Authenticate users and persist private state under RLS | Migration `003` and connected anonymous save verified |
| OpenAI Responses API | Produce structured, policy-constrained briefing language | Adapter and live response/fallback verified |
| Market data API | Supply price and news evidence | Finnhub quote/news retrieval verified; provider freshness can still limit detail |
| Approved context sources | Supply source-backed context | Finnhub Company News verified |
| Email provider | Send one validated briefing | Resend adapter implemented; provider secrets/Cron setup pending |

## 5. Data and persistence

Migrations `002_stockbrief.sql`, `003_market_report_workflow.sql`, and `004_delivery_and_benchmark.sql` create owner-scoped tables for symbol-only watchlists, optional schedules, market evidence, context evidence, briefing runs, review packets, lessons, reviewers, agent settings, problem reports, and delivery receipts. RLS policies restrict owner data and expose review controls only to active reviewers. The unique `(user_id, idempotency_key)` constraint prevents duplicate runs, and reviewer lessons are unique per run/outcome. Backup/restore and production retention are not verified.

## 6. Workflow controls and human review

The controller owns authentication, evidence-only inputs, idempotency, output schema validation, prohibited-advice rejection, held-review packet creation, pause enforcement, reviewer authorization, and trusted lesson/report writes. Unsupported causal explanations stop at human review. The agent does not approve its own exception and cannot authorize trading directions. Group 2 server-side controls are deployed and verified for the connected prototype.

## 7. Setup and operation

1. Confirm Supabase migrations `002_stockbrief.sql`, `003_market_report_workflow.sql`, and `004_delivery_and_benchmark.sql` are applied.
2. Confirm `OPENAI_API_KEY` and `FINNHUB_API_KEY` are in Supabase Secrets.
3. Confirm `supabase/functions/run-stockbrief/` is deployed.
4. Enable Anonymous Sign-Ins or use a confirmed account.
5. Open the GitHub repository Settings → Pages and set Source to GitHub Actions.
6. Run the cases in `HANDOFF.md` and `runtime/test-plan.md` and record observed results.
7. Keep the frontend publishable key only in `config.js`; never add a secret key.

The local demo can be previewed from `our_team_agent/` with a static server. It is not a live agent.

## 8. Verification limits

The static dashboard was verified locally and in connected mode for initial render, demo run, anonymous save, live/previous-close reports, pause blocking, download, and review-dialog behavior. The model benchmark script and browser JavaScript passed Node syntax checks; repository whitespace checks passed. Deno type-checking was not available in the local environment. The provider delivery path and benchmark are implemented but still need a production Resend sender/secret, migration 004, Cron/Vault setup, and two live model runs before they can be called connected. The final GitHub Pages deployment still needs the one-time Pages source setting.

## 9. System engineer review register

| Priority | Component | Finding and next check | Owner | Release impact |
|---|---|---|---|---|
| P0 | Supabase migration/function | Applied migration and deployed function; pass connected N1–N3 and E1 tests without cross-user reads. | Manu and Zoe | Verified for prototype |
| P0 | Market/context adapters | Finnhub quote/news retrieval and freshness/source labeling are connected; continue monitoring stale-provider responses. | Manu and Zoe | Provider freshness can limit report detail |
| P0 | Provider activation and scheduler | Add Resend secrets, verify the sender, apply migration 004, and enable the documented Supabase Cron/Vault job. | Project owner | The code path is implemented; production delivery remains disabled until this setup is completed |
| P1 | Frontend auth/config | Sign-in, anonymous session, publishable key, function URL, and RLS-aware client are connected; verify the Pages base path after enabling Actions source. | Manu and Zoe | Blocks public URL verification |
| P1 | Handoff/test evidence | Run the documented Builder Kit cases and attach observed receipts or a recording. | Manu and Zoe | Recommended before final submission |
