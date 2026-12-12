# StockBrief handoff

## How to test

StockBrief is a watchlist market-report prototype for busy students. It accepts ticker symbols, shows live or previous-close market facts and related headlines, supports anonymous or account sessions, and holds unsupported causal explanations for human review. It does not provide buy, sell, or hold advice.

### Live link

- Live connected app: `https://mbuddhal.github.io/BUS4498_Team_Build/?mode=live`
- Professor test account (regular user, not a reviewer): `stockbrief-demo@example.com`
- Temporary password: `StockBriefDemo!2026`
- This disposable account is auto-confirmed and can sign in, save a watchlist, and run reports, but it cannot open Reviewer Console. It cannot receive email because `example.com` is reserved; use Manu or Zoe for reviewer and email demonstrations. Delete or rotate it after grading.
- Email limitation for the current live demo: Resend is using its test sender, so scheduled delivery is currently demonstrated only with Zoe's configured recipient. It is not yet a general email service for every account.
- To send to arbitrary users, purchase or otherwise own a sending domain, verify it in Resend with the required DNS records, change `RESEND_FROM_EMAIL` to that verified domain, and then test delivery to Gmail, Outlook, school, and other recipient domains.

### First-time setup for connected mode

1. In Supabase Auth, enable Anonymous Sign-Ins, or use a confirmed test account.
2. Confirm the production project has migrations `002_stockbrief.sql`, `003_market_report_workflow.sql`, and `004_delivery_and_benchmark.sql` applied.
3. Apply `005_exception_review_workflow.sql` for evidence exception fields and the reviewer queue, then apply `006_reviewer_allowlist.sql` for the Manu/Zoe reviewer allowlist.
4. Confirm the `run-stockbrief` Edge Function is active.
5. Keep `OPENAI_API_KEY` and `FINNHUB_API_KEY` in Supabase Edge Function Secrets only. Never paste them into the website or repository.
6. Open the connected link, click **Continue anonymously** or sign in, enter symbols, click **Save watchlist**, and click **Run live report**.

### Where to see the result

The report cards show current/closing price, open, day high, day low, previous close, percent change, source/status metadata, and related news headlines. Same-day possible contributing factors are linked to their source articles. **View previous close** loads the alternate report scope. **Download latest report** creates a text export. If OpenAI is unavailable or rate-limited, the market facts remain visible with a deterministic fallback and explanation review status.

### Resetting

In demo mode, click **Reset demo** to clear local watchlist, reports, lessons, and review decisions. Connected watchlists and runs are owner-scoped in Supabase; do not use Reset demo as a connected-data deletion control.

## Test cases

Run these from the live link with the professor test account unless a case explicitly says anonymous mode. Record the browser, observed result, and a screenshot or screen recording.

### N1 — Save and reuse the watchlist

- Input: `AAPL, MSFT`.
- Steps: sign in with the professor test account; enter the symbols; click **Save watchlist**; refresh the page.
- Expected result: the symbols remain populated and the memory panel lists them. Saving does not run a report or send email.

### N2 — Use ticker autocomplete

- Input: type `app` in the Symbols field, then add `MSFT`.
- Steps: choose the `AAPL` suggestion returned by Finnhub; save the resulting `AAPL, MSFT` watchlist.
- Expected result: ticker suggestions appear, the selected symbol is inserted into the comma-separated field, and saving succeeds without running a report.

### N3 — Run a live report with external market data

- Input: saved symbols `AAPL, MSFT`.
- Steps: click **Run live report**.
- Expected result: one card per symbol shows price fields, percent change, Finnhub source metadata, same-day related headlines, and linked article URLs. The Skill status is loaded, explanations remain neutral, and no trade direction appears. If the model provider is temporarily unavailable, the report remains labeled as a fallback or fails safely rather than inventing data.

### N4 — View and download the previous close

- Input: saved symbols `AAPL, MSFT`.
- Steps: click **View previous close**; click **Download latest report**.
- Expected result: the report is labeled previous close and the download contains the same symbols and available values. Unavailable daily fields show `—`, never fabricated zeroes.

### N5 — Schedule a market-close report

- Input: saved symbol `AAPL` while signed in with the professor test account.
- Steps: click **Schedule market-close email**.
- Expected result: one account-scoped schedule is saved for `stockbrief-demo@example.com`. The schedule is accepted by the app, but no inbox receipt is expected because the test address is reserved and the current Resend test sender is configured for Zoe's recipient only.

### E1 — Unsaved watchlist change is auto-saved

- Input: change the saved watchlist from `AAPL` to `TSLA` without clicking **Save watchlist**.
- Steps: click **Run live report** without saving the changed symbol.
- Expected result: StockBrief detects that the form differs from the saved watchlist, automatically saves the updated symbols, and then runs the report. The status confirms the saved ticker and the new report uses `TSLA`. This is intentional current behavior; the app does not refuse the run or create a report for the old watchlist.

### E2 — Invalid ticker format

- Input: `AAPL, ???`.
- Steps: click **Save watchlist**.
- Expected result: the fixed validation rule refuses the input with a clear error before a report or provider call is made. No fabricated price, cause, citation, or recommendation appears.

### E3 — Anonymous scheduling restriction

- Input: anonymous live session; saved symbol `AAPL`.
- Steps: sign out; click **Continue anonymously**; save the symbol; click **Schedule market-close email**.
- Expected result: saving, running, and downloading remain available, but scheduling is blocked with a clear account-email message. Sign back in with the professor test account before continuing.

### Owner-only reviewer checkpoint

The professor test account is intentionally not a reviewer. During the team demo, Manu or Zoe should sign in separately, open a live run that contains a held explanation, and show the evidence links, exception reason, and approve/edit/reject/request-more-evidence controls. The normal account can verify that Reviewer Console is absent; only the two designated owner accounts can resolve the packet.

## Demo talking points

- Problem/user: busy students replace repeated manual price/news checks with one short watchlist report.
- Primary tasks: fixed rules normalize symbols and enforce limits; Finnhub supplies quotes/news; the Skill shapes cautious explanations; OpenAI performs constrained explanation wording; a person reviews unsupported cause questions.
- Deliberate boundary: StockBrief never gives buy, sell, or hold directions and never invents missing market facts.
- Memory: demo browser storage remembers watchlists, runs, lessons, and decisions; connected Supabase records are owner-scoped.
- Human checkpoint: exception-based reviewer approval applies only to questionable contributing-factor wording, not to market facts or trading advice. Normal reports continue automatically.
- Limits: public GitHub Pages is a static frontend; Supabase provides auth/database/functions; current Resend delivery is a Zoe-only test configuration and arbitrary recipients require a verified sending domain; the close window is weekday/timezone based and does not model exchange holidays; live data can be stale when the provider returns an old quote; there is no custom per-user/IP flood limiter or daily spending cap yet.

## Model comparison evidence

Dry-run benchmark against the deployed Edge Function using the same two synthetic cases (`fresh-context` and `missing-cause`); dry runs do not write reports or send email.

| Model | Passed | Average time per case | Average estimated cost per case |
|---|---:|---:|---:|
| `gpt-6-luna` | 2/2 | 3.504 seconds | $0.00012683 |
| `gpt-6.1-sol` | 2/2 | 7.269 seconds | $0.00254650 |

Luna was about 3.765 seconds faster per case and about 20 times cheaper in this benchmark. The team goal is to reduce a manual 15–30 minute daily check to under five minutes; the benchmark measures model calls, not a controlled user study.

## Repository map

- Frontend: `index.html`, `app.js`, `styles.css`, `config.js`.
- External adapter: `market-data.js`; smoke test: `scripts/market-data-smoke.mjs`.
- Reusable Skill: `agent/skills/stockbrief-briefing/SKILL.md` and `skill-contract.json`.
- Reviewer setup: `docs/reviewer-setup.md`; migrations `supabase/migrations/005_exception_review_workflow.sql` and `supabase/migrations/006_reviewer_allowlist.sql`.
- Workflow/task specifications: `agent/workflow-of-tasks.md` and `agent/task-specs/`.
- Runtime plans and verification: `runtime/`.
- Supabase migration/function: `supabase/migrations/` and `supabase/functions/run-stockbrief/index.ts`.

## Free GitHub Pages setup

The repository uses `.github/workflows/deploy-pages.yml` to publish only `our_team_agent/`. No custom domain or payment is required.

1. Open the repository on GitHub and go to **Settings → Pages**.
2. Set **Source** to **GitHub Actions**.
3. Wait for the **Deploy StockBrief to GitHub Pages** workflow to finish under **Actions**.
4. Open the live link at the top of this handoff.

## Secrets

- `FINNHUB_API_KEY` and `OPENAI_API_KEY` belong in Supabase Edge Function Secrets.
- The browser may contain only the public Supabase URL and publishable key.
- Do not publish service-role keys, database passwords, OpenAI keys, Finnhub keys, or OAuth refresh tokens. The password above is intentionally disposable for grading only; do not reuse it anywhere else.

## Owners

- Owner: Manu Buddhala.
- Teammate and alternate reviewer: Zoe Lee.
