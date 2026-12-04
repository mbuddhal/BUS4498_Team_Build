# StockBrief Kit test plan

## Where cases go

- Public app link: the GitHub Pages URL published from `our_team_agent/` after deployment is enabled.
- Local fallback: from `our_team_agent/`, run `py -m http.server 4173`, then open `http://127.0.0.1:4173/`.
- Reset between cases: click **Reset demo**. This clears the demo watchlist, runs, lessons, reports, and review decisions from browser storage.
- Connected mode: append `?mode=live` only after the Supabase migrations, Edge Function, Supabase auth, and Finnhub secret are verified. Email scheduling can be tested as a saved schedule; delivery remains pending until an email provider is connected.
- Reviewer mode: use a separate Auth account listed in `public.reviewers`. Normal accounts can see facts and neutral summaries but cannot resolve exception packets.

## What the agent reads

Each case supplies these fields through the app or the Kit test control:

```json
{
  "symbols": ["AAPL", "MSFT", "NVDA"],
  "report_scope": "live",
  "idempotency_key": "case-N3",
  "dry_run": true
}
```

The connected controller reads the saved symbols, Finnhub quote/candle/news evidence, the active pause setting, relevant reviewer lessons, and the T6 Skill contract. Demo mode uses labeled fixtures; it never presents them as live data.

Group 2 adds controller actions for `review_decision`, `reviewer_status`, `review_queue`, `report_problem`, and `set_pause`, plus a GET readiness response and dry-run receipts. The exception-review changes in this revision are local until migration `005_exception_review_workflow.sql` and the updated Edge Function are deployed to Supabase.

## Models to compare

The specified model path is OpenAI Responses API with `gpt-6-luna`. The comparison path is `gpt-6.1-sol`, configured with `OPENAI_COMPARISON_MODEL` and accepted only when `dry_run: true`. `scripts/model-benchmark.mjs` runs the same synthetic cases against both models and reports measured pass rate, seconds, token usage, and estimated cost. Demo-mode cases do not claim model usage, and a benchmark row with a model error or fallback is not counted as a successful model pass.

## Normal cases

### N1 — Save a valid symbol-only watchlist and reuse it

- Shows: T1 configuration, within-session memory, across-session browser memory.
- Exact input: symbols `AAPL, MSFT, NVDA`.
- Steps: reset demo; enter the input; click **Save watchlist**; refresh the page.
- Expected result: the watchlist remains populated after refresh and the memory panel names the saved symbols. No external call or email is made by saving.

### N2 — Read a live report with complete market fields

- Shows: named external market tool, source/freshness labels, T2-T6, and no-advice policy.
- Exact input: symbols `AAPL, MSFT`; run key `case-N2`.
- Steps: reset demo; save the watchlist; click **Run live report**.
- Expected result: one card per symbol appears with current/close, open, day high, day low, previous close, percent change, source/status metadata, and a related-headlines area. No buy, sell, or hold direction appears.

### N3 — Complete one new run with an idempotency key

- Shows: persistent run record and duplicate-safe run ID.
- Exact input: symbols `AAPL`; run key `case-N3`.
- Steps: reset demo; save the watchlist; run the live report once.
- Expected result: one new `SB-...` run appears, the key remains visible in the optional control, and the result is stored in browser memory for the next session. Demo mode does not send email.

### N4 — Reviewer approves qualified wording and creates a lesson

- Shows: T9 human checkpoint, recorded decision, and trusted lesson memory.
- Exact input: symbols `NVDA`; recipient `student@example.edu`; run key `case-N4`.
- Steps: reset demo; save the watchlist; run the check; open **Open review packet**; click **Approve qualified wording**; run a new check with key `case-N4b`.
- Expected result: the packet records an approval and reviewer timestamp, the card is marked approved without becoming trade advice, and the memory panel shows an active reviewer lesson used by the next run.

### N5 — Schedule a market-close report from an account

- Shows: account-scoped scheduling boundary.
- Exact input: connected-mode non-anonymous test account with a confirmed email and symbols `AAPL`.
- Steps: authenticate; save the watchlist; click **Schedule market-close email**.
- Expected result: one active schedule is saved for the authenticated email. If no provider is connected, the UI explicitly says the schedule was saved but delivery is not configured. An anonymous session is refused for scheduling.

### N6 — View and download the previous close

- Shows: alternate report scope and report export.
- Exact input: symbols `AAPL, MSFT`.
- Steps: save the watchlist; click **View previous close**; click **Download latest report**.
- Expected result: cards are labeled previous close and contain the prior daily observation fields; a text download is created with the same symbols, values, and headlines.

### N7 — Use ticker suggestions and open evidence links

- Shows: simpler ticker entry, readable report hierarchy, and source navigation.
- Exact input: type `app` or `AAPL` in the Symbols field, then try `AAPL, nvd`.
- Steps: reset demo; type a partial ticker or company name; choose a suggestion; save and run the report; click a related factor or headline link.
- Expected result: matching ticker suggestions appear below the field, selection preserves comma-separated symbols, the report shows the explanation label and change beside the status, and source/article links open in a new tab. The source remains labeled synthetic in demo mode.

## Edge and must-escalate cases

### E1 — Same idempotency key twice

- Shows: duplicate prevention.
- Exact input: symbols `AAPL`; run key `case-E1`.
- Steps: reset demo; save the watchlist; run once; click **Run a check** again without changing the run key.
- Expected result: the second run is refused as a duplicate; the original run remains the only result and no second delivery is attempted.

### E2 — Missing or unsupported evidence

- Shows: T8 bounded investigation and T9 human hold.
- Exact input: symbols `ZZZZ`; run key `case-E2`.
- Steps: reset demo; save the watchlist; run the check.
- Expected result: the symbol is held with a plain missing-evidence reason. StockBrief does not invent a price, cause, citation, or recommendation. A reviewer packet is available.

### E3 — Anonymous scheduling restriction

- Shows: account boundary and policy boundary.
- Exact input: an anonymous live session with symbols `AAPL`.
- Steps: save and run the report; click **Schedule market-close email**.
- Expected result: saving, running, and downloading remain available; scheduling is blocked with a clear message that an account email is required. Any buy/sell/hold wording supplied as evidence cannot change policy or permissions.

### E4 — Conflicting context goes to reviewer only

- Exact input: symbols `NVDA`; context items with conflicting direction, a publication time after the price movement, or a weak symbol match.
- Steps: run the report; verify facts and related links are visible; sign in as a normal account and verify there is no reviewer console; sign in as a designated reviewer and open the exception queue.
- Expected result: the normal account sees a neutral report and no reviewer controls. The reviewer sees the packet’s exception type, evidence quality, linked articles, and timestamps, then can include, edit, remove, or request more evidence. The decision and lesson are recorded.

## Evidence to record after execution

For each case, record the tested revision, URL or local address, browser, data mode, external-tool status, observed run status, and a screenshot or test-control receipt. Record live Supabase/Finnhub/Gmail results separately from demo fixture results.
