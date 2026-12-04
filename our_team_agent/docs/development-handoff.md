# StockBrief development handoff

## 1. System and readiness snapshot

- System: StockBrief, a watchlist monitoring prototype for busy student investors.
- Goal: reduce manual market-checking effort while avoiding personalized financial advice, trades, unsupported claims, and duplicate deliveries.
- Confirmed baseline: repository README, `our_team_agent/agent/workflow-of-tasks.md`, nine task specifications, and Week 11 runtime plans.
- Implementation baseline: remote `main` is at `4fa5a9a`; the exception-review changes in this working revision are local and not yet published.
- Delivery target: GitHub Pages frontend plus Supabase database and Edge Functions. The Pages workflow publishes `our_team_agent/`; the repository owner must set GitHub Pages to use GitHub Actions once.
- Current status: dashboard demo, connected anonymous session, live/previous-close report paths, Supabase migration, and Edge Function deployment verified; Pages workflow is committed but its public deployment still needs the one-time Pages source setting.
- Owners: Manu Buddhala and Zoe Lee.

## 2. Architecture and repository map

The browser dashboard collects a symbol-only watchlist and displays a live or previous-close market report. The authenticated path calls the Supabase Edge Function, which validates the user and idempotency key, retrieves Finnhub quote/candle/news evidence, calls OpenAI for constrained explanation text, persists the run, and creates exception packets only when contributing-factor evidence is missing, stale, conflicting, poorly matched, time-misaligned, or overconfident. Market facts and neutral summaries remain available while an exception is reviewed. Anonymous sessions can use owner-scoped report features; account-email scheduling uses the separate `report_schedules` table. Reviewer decisions, queue access, problem reports, and pause changes use separate guarded controller actions.

| Component | Responsibility | Source |
|---|---|---|
| Static dashboard | Watchlist UX, demo mode, pause state, review packet display | `index.html`, `app.js`, `styles.css` |
| Workflow contract | Ordered task behavior and limits | `agent/workflow-of-tasks.md`, `agent/task-specs/` |
| Persistent state | Private watchlists, evidence, runs, exception packets, lessons, schedules, and delivery receipts | `supabase/migrations/002_stockbrief.sql`, `003_market_report_workflow.sql`, `004_delivery_and_benchmark.sql`, `005_exception_review_workflow.sql` |
| Synthesis controller | Auth, input/policy validation, idempotency, OpenAI call, persistence | `supabase/functions/run-stockbrief/index.ts` |
| Runtime controls | Hosting, memory, permission rules | `runtime/` |

## 3. Runtime, model, and configuration

- OpenAI model: `gpt-6-luna` through `POST https://api.openai.com/v1/responses`.
- Output contract: strict JSON schema with movement, cautious explanation, linked contributing factors, neutral suggestions, citations, limitations, evidence quality, review reason, and `supported`/`held_for_review` status.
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

Migrations `002_stockbrief.sql`, `003_market_report_workflow.sql`, `004_delivery_and_benchmark.sql`, and `005_exception_review_workflow.sql` create owner-scoped tables for symbol-only watchlists, optional schedules, market evidence, context evidence, briefing runs, exception packets, lessons, reviewers, agent settings, problem reports, and delivery receipts. Migration 005 records exception type, evidence quality, proposed wording, decision notes, edited wording, and expanded reviewer decisions. RLS policies restrict owner data and expose review controls only to active reviewers. The unique `(user_id, idempotency_key)` constraint prevents duplicate runs, and reviewer lessons are unique per run/outcome. Backup/restore and production retention are not verified.

## 6. Workflow controls and human review

The controller owns authentication, evidence-only inputs, idempotency, output schema validation, prohibited-advice rejection, exception packet creation, pause enforcement, reviewer authorization, and trusted lesson/report writes. Routine reports continue automatically; only the questionable factor is held. A designated reviewer can include, edit, remove, or request more evidence. The agent does not approve its own exception and cannot authorize trading directions. The new reviewer queue and migration 005 are implemented locally and require deployment before live verification.

## 7. Setup and operation

1. Confirm Supabase migrations `002_stockbrief.sql`, `003_market_report_workflow.sql`, `004_delivery_and_benchmark.sql`, and `005_exception_review_workflow.sql` are applied.
2. Confirm `OPENAI_API_KEY` and `FINNHUB_API_KEY` are in Supabase Secrets.
3. Confirm `supabase/functions/run-stockbrief/` is deployed.
4. Enable Anonymous Sign-Ins or use a confirmed account.
5. Add the reviewer Auth user ID to `public.reviewers` as documented in `docs/reviewer-setup.md`.
6. Open the GitHub repository Settings → Pages and set Source to GitHub Actions.
7. Run the cases in `HANDOFF.md` and `runtime/test-plan.md` and record observed results.
8. Keep the frontend publishable key only in `config.js`; never add a secret key.

The local demo can be previewed from `our_team_agent/` with a static server. It is not a live agent.

## 8. Verification limits

The browser JavaScript and Skill contract passed local syntax/JSON checks; repository whitespace checks passed. A local static-server preview was blocked by the sandbox's socket permission, and Deno type-checking was not available in the local environment. The new reviewer queue, migration 005, live reviewer account, and cross-user RLS behavior still need deployment and a two-account Supabase test. The provider delivery path and benchmark still need a production Resend sender/secret, Cron/Vault setup, and two live model runs before they can be called connected. The final GitHub Pages deployment still needs the one-time Pages source setting.

## 9. System engineer review register

| Priority | Component | Finding and next check | Owner | Release impact |
|---|---|---|---|---|
| P0 | Supabase migration/function | Apply migration 005 and deploy the updated function; pass E4 with one normal account and one designated reviewer without cross-user reads for the normal account. | Manu and Zoe | Release blocker for live exception review |
| P0 | Market/context adapters | Finnhub quote/news retrieval and freshness/source labeling are connected; continue monitoring stale-provider responses. | Manu and Zoe | Provider freshness can limit report detail |
| P0 | Provider activation and scheduler | Add Resend secrets, verify the sender, apply migration 004, and enable the documented Supabase Cron/Vault job. | Project owner | The code path is implemented; production delivery remains disabled until this setup is completed |
| P1 | Frontend auth/config | Sign-in, anonymous session, publishable key, function URL, and RLS-aware client are connected; verify the Pages base path after enabling Actions source. | Manu and Zoe | Blocks public URL verification |
| P1 | Handoff/test evidence | Run the documented Builder Kit cases and attach observed receipts or a recording. | Manu and Zoe | Recommended before final submission |
