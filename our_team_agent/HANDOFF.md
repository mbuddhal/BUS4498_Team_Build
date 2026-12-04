# StockBrief handoff

## How to test

StockBrief is a watchlist market-report prototype for busy students. It accepts ticker symbols, shows live or previous-close market facts and related headlines, supports anonymous or account sessions, and holds unsupported causal explanations for human review. It does not provide buy, sell, or hold advice.

### Links

- Public GitHub Pages demo: `https://mbuddhal.github.io/BUS4498_Team_Build/`
- Public connected mode: `https://mbuddhal.github.io/BUS4498_Team_Build/?mode=live`
- Local fallback: from `our_team_agent/`, run `py -m http.server 4173`, then open `http://127.0.0.1:4173/`.
- The public page defaults to demo mode. Add `?mode=live` only after Supabase is configured and the GitHub Pages deployment has completed.

### First-time setup for connected mode

1. In Supabase Auth, enable Anonymous Sign-Ins, or use a confirmed test account.
2. Confirm the production project has migrations `002_stockbrief.sql`, `003_market_report_workflow.sql`, and `004_delivery_and_benchmark.sql` applied.
3. Apply `005_exception_review_workflow.sql` for evidence exception fields and the reviewer queue.
4. Confirm the `run-stockbrief` Edge Function is active.
5. Keep `OPENAI_API_KEY` and `FINNHUB_API_KEY` in Supabase Edge Function Secrets only. Never paste them into the website or repository.
6. Open the connected link, click **Continue anonymously** or sign in, enter symbols, click **Save watchlist**, and click **Run live report**.

### Where to see the result

The report cards show current/closing price, open, day high, day low, previous close, percent change, source/status metadata, and related news headlines. Same-day possible contributing factors are linked to their source articles. **View previous close** loads the alternate report scope. **Download latest report** creates a text export. If OpenAI is unavailable or rate-limited, the market facts remain visible with a deterministic fallback and explanation review status.

### Resetting

In demo mode, click **Reset demo** to clear local watchlist, reports, lessons, and review decisions. Connected watchlists and runs are owner-scoped in Supabase; do not use Reset demo as a connected-data deletion control.

## Test cases

Run these in demo mode unless the case says connected mode. Record the commit, URL, mode, browser, observed result, and a screenshot or screen recording.

### N1 — Save and reuse a symbol-only watchlist

- Input: `AAPL, MSFT, NVDA`.
- Steps: reset demo; enter the symbols; click **Save watchlist**; refresh.
- Expected result: the symbols remain populated and the memory panel lists them. Saving does not run a report or send email.

### N2 — Run a live report with external market data

- Input: connected mode; anonymous session or test account; `AAPL, MSFT, NVDA`.
- Steps: authenticate; save the symbols; click **Run live report**.
- Expected result: one card per symbol shows price fields, percent change, Finnhub source metadata, and related headlines. No trade direction appears. If an explanation is unsupported, market facts remain visible and the explanation enters review.

### N3 — View and download the previous close

- Input: connected mode; saved symbols `AAPL, MSFT`.
- Steps: click **View previous close**; click **Download latest report**.
- Expected result: the report is labeled previous close and the download contains the same symbols and available values. Unavailable daily fields show `—`, never fabricated zeroes.

### N4 — Review a held explanation

- Input: demo symbols `NVDA`.
- Steps: reset demo; save; run the live report; click **Review NVDA**; approve or reject the explanation.
- Expected result: the decision is recorded, the remaining review count updates, and a reviewer lesson is remembered. Approval changes explanation status only; it never approves trade advice.

### N5 — Schedule a market-close report from an account

- Input: connected non-anonymous test account with an email; saved symbols `AAPL`.
- Steps: authenticate; save; click **Schedule market-close email**.
- Expected result: one account-scoped schedule is saved. Anonymous sessions are refused. Until Resend secrets and the Supabase Cron processor are configured, the UI says delivery is not active; after setup, the database records the provider's accepted message ID rather than claiming inbox delivery.

### E1 — Duplicate idempotency key

- Input: demo symbols `AAPL`; optional run key `case-E1`.
- Steps: save; run once; run again without changing the key.
- Expected result: the second run is refused and the original report remains the only run.

### E2 — Unsupported symbol or missing evidence

- Input: demo symbol `ZZZZ`.
- Steps: reset; save; run.
- Expected result: the symbol is held with a missing-evidence reason. StockBrief does not invent a price, cause, citation, or recommendation.

### E3 — Anonymous scheduling restriction and provider failure

- Input: anonymous connected session; symbols `AAPL`.
- Steps: save and run; click **Schedule market-close email**. If the model provider is rate-limited, repeat the run.
- Expected result: report facts remain available; scheduling is blocked until an account email exists; an OpenAI provider failure uses the labeled market-data fallback rather than hiding the report.

### E4 — Conflicting or questionable contributing factors

- Input: connected or demo report with two same-day context items that disagree, arrive after the movement, or do not clearly match the symbol.
- Steps: run the report; open the exception packet as a designated reviewer; inspect the evidence links and timestamps; approve, edit, remove, or request more evidence.
- Expected result: normal users still see the market facts immediately. Only the questionable factor is held. A reviewer decision is recorded, the final wording is neutral or reviewer-edited, and a reviewer lesson is available on the next run.

## Demo talking points

- Problem/user: busy students replace repeated manual price/news checks with one short watchlist report.
- Primary tasks: fixed rules normalize symbols and enforce limits; Finnhub supplies quotes/news; the Skill shapes cautious explanations; OpenAI performs constrained explanation wording; a person reviews unsupported cause questions.
- Deliberate boundary: StockBrief never gives buy, sell, or hold directions and never invents missing market facts.
- Memory: demo browser storage remembers watchlists, runs, lessons, and decisions; connected Supabase records are owner-scoped.
- Human checkpoint: exception-based reviewer approval applies only to questionable contributing-factor wording, not to market facts or trading advice. Normal reports continue automatically.
- Limits: public GitHub Pages is a static frontend; Supabase provides auth/database/functions; scheduled delivery still needs the one-time Resend/Vault/Cron setup in `docs/scheduled-delivery-setup.md`; the close window is weekday/timezone based and does not model exchange holidays; live data can be stale when the provider returns an old quote.

## Repository map

- Frontend: `index.html`, `app.js`, `styles.css`, `config.js`.
- External adapter: `market-data.js`; smoke test: `scripts/market-data-smoke.mjs`.
- Reusable Skill: `agent/skills/stockbrief-briefing/SKILL.md` and `skill-contract.json`.
- Reviewer setup: `docs/reviewer-setup.md`; migration `supabase/migrations/005_exception_review_workflow.sql`.
- Workflow/task specifications: `agent/workflow-of-tasks.md` and `agent/task-specs/`.
- Runtime plans and verification: `runtime/`.
- Supabase migration/function: `supabase/migrations/` and `supabase/functions/run-stockbrief/index.ts`.

## Free GitHub Pages setup

The repository uses `.github/workflows/deploy-pages.yml` to publish only `our_team_agent/`. No custom domain or payment is required.

1. Open the repository on GitHub and go to **Settings → Pages**.
2. Set **Source** to **GitHub Actions**.
3. Wait for the **Deploy StockBrief to GitHub Pages** workflow to finish under **Actions**.
4. Open `https://mbuddhal.github.io/BUS4498_Team_Build/` and then the `?mode=live` version.

## Secrets

- `FINNHUB_API_KEY` and `OPENAI_API_KEY` belong in Supabase Edge Function Secrets.
- The browser may contain only the public Supabase URL and publishable key.
- Do not publish service-role keys, database passwords, OpenAI keys, Finnhub keys, OAuth refresh tokens, or test-account passwords.

## Owners

- Owner: Manu Buddhala.
- Teammate and alternate reviewer: Zoe Lee.
