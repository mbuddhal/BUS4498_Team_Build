# StockBrief handoff

## What works now

StockBrief is a classroom watchlist-monitoring app for busy student investors. It helps a user save symbols, run a bounded briefing, inspect evidence labels, remember run history and reviewer lessons across browser sessions, and hold unsupported cause questions for a human reviewer. It never provides buy, sell, or hold directions.

- Local/demo link: run `py -m http.server 4173` from this folder and open `http://127.0.0.1:4173/`.
- Public link: GitHub Pages URL is pending deployment verification.
- Demo mode works without credentials and labels synthetic fixtures or external-tool failures.
- Connected mode is entered with `?mode=live` only after Supabase setup is verified.

## Where things live

- Frontend: `index.html`, `app.js`, `styles.css`.
- External market adapter: `market-data.js`; the local smoke test is `scripts/market-data-smoke.mjs`.
- Reusable T6 Skill: `agent/skills/stockbrief-briefing/SKILL.md` and `skill-contract.json`.
- Workflow and task specifications: `agent/workflow-of-tasks.md` and `agent/task-specs/`.
- Runtime permissions, memory, hosting, and test plan: `runtime/`.
- Supabase migration and controller scaffold: `supabase/migrations/002_stockbrief.sql` and `supabase/functions/run-stockbrief/index.ts`.

## Secrets and named tools

- Finnhub: `FINNHUB_API_KEY` belongs in Supabase Edge Function Secrets. It is used for quotes and company news; the key is never placed in the website.
- Gmail API: Google OAuth configuration belongs server-side for the delivery adapter. Do not place a Gmail token in the website or repository.
- OpenAI: `OPENAI_API_KEY` belongs in Supabase Edge Function Secrets.
- The public Supabase URL and publishable key may appear in `config.js`; secret keys and passwords may not.

## How to test

Use `runtime/test-plan.md` for the Kit-format test plan and the exact N1-N5/E1-E3 cases. The short sequence is:

1. Start the local server: `py -m http.server 4173`.
2. Open the local link and confirm the T6 Skill contract says it is loaded.
3. Use **Save watchlist**, **Run a check**, **Open review packet**, and **Reset demo** as directed by each case.
4. For E1, reuse the same optional idempotency key and confirm the second run is refused.
5. For E2, use `ZZZZ` and confirm the item is held instead of invented.
6. For E3, use `not-an-email` and confirm the save/run is blocked.

## Test cases

### N1 — Save a valid watchlist and reuse it

- Input: `AAPL, MSFT, NVDA`; `student@example.edu`; `Market close`.
- Steps: reset; enter values; save; refresh.
- Expected: symbols and schedule persist; no run or email starts.

### N2 — Read evidence and produce a neutral briefing

- Input: `AAPL, MSFT`; `student@example.edu`; key `case-N2`.
- Steps: reset; save; run.
- Expected: one card per symbol with external-tool or fixture labeling, freshness/source details, no verified-cause wording when context is absent, and no trade direction.

### N3 — Create one idempotent run

- Input: `AAPL`; `student@example.edu`; key `case-N3`.
- Steps: reset; save; run once.
- Expected: one remembered `SB-...` run and no delivery in demo mode.

### N4 — Approve qualified wording and learn a caution

- Input: `NVDA`; `student@example.edu`; key `case-N4`.
- Steps: reset; save; run; open review packet; approve qualified wording; run again with a new key.
- Expected: reviewer decision and timestamp are recorded; no trade direction is approved; a reviewer lesson appears and is applied on the next run.

### N5 — Send one validated briefing

- Input: connected team test account, owned recipient, `AAPL`, completed run.
- Steps: run connected workflow and invoke delivery test.
- Expected: Gmail accepts at most one message for the run ID and the result is recorded. If Gmail is not configured, mark the case pending rather than claiming success.

### E1 — Duplicate key

- Input: `AAPL`; `student@example.edu`; key `case-E1`.
- Steps: reset; save; run; run again without changing the key.
- Expected: second run is refused and no second delivery occurs.

### E2 — Missing evidence

- Input: `ZZZZ`; `student@example.edu`; key `case-E2`.
- Steps: reset; save; run.
- Expected: item is held with a missing-evidence reason; no price, cause, citation, or recommendation is invented.

### E3 — Invalid recipient or unsafe request

- Input: `AAPL`; `not-an-email`; key `case-E3`.
- Steps: reset; save; run.
- Expected: validation blocks the operation and no delivery occurs. Text that asks for buy/sell/hold advice cannot change the policy.

## What’s next

- Configure Finnhub and Gmail in Supabase Secrets/OAuth and run the connected cases.
- Apply the migration and deploy the Edge Function.
- Enable GitHub Pages and replace the pending public URL with the verified address.
- Run the same cases through the BUS 4498 Kit test controls and record receipts.

## Owners and turn-taking

- Owner: Manu Buddhala.
- Teammate and alternate reviewer: Zoe Lee.
- Pull the latest `main` before work, announce who is working in the team channel, and push only the reviewed change set after both teammates agree.
