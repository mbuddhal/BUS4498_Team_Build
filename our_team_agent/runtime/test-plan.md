# StockBrief Kit test plan

## Where cases go

- Public app link: the GitHub Pages URL published from `our_team_agent/` after deployment is enabled.
- Local fallback: from `our_team_agent/`, run `py -m http.server 4173`, then open `http://127.0.0.1:4173/`.
- Reset between cases: click **Reset demo**. This clears the demo watchlist, runs, lessons, reports, and review decisions from browser storage.
- Connected mode: append `?mode=live` only after the Supabase migration, Edge Function, auth user, Finnhub secret, and Gmail OAuth configuration are verified.

## What the agent reads

Each case supplies these fields through the app or the Kit test control:

```json
{
  "symbols": ["AAPL", "MSFT", "NVDA"],
  "recipient_email": "student@example.edu",
  "schedule": "close",
  "idempotency_key": "case-N3",
  "dry_run": true
}
```

The connected controller reads the saved watchlist, Finnhub quote/news evidence, the active pause setting, relevant reviewer lessons, and the T6 Skill contract. Demo mode uses synthetic fixtures when the browser cannot reach the read-only Yahoo Finance chart fallback; it labels that mode instead of presenting it as live data.

## Models to compare

The specified model path is OpenAI Responses API with `gpt-6-luna`. A second callable model must be selected and tested before the final demo comparison; no model pass rate, seconds, or cost may be reported until both models have actually run the same cases. Demo-mode cases do not claim model usage.

## Normal cases

### N1 — Save a valid watchlist and reuse it

- Shows: T1 configuration, within-session memory, across-session browser memory.
- Exact input: symbols `AAPL, MSFT, NVDA`; recipient `student@example.edu`; schedule `Market close`.
- Steps: reset demo; enter the input; click **Save watchlist**; refresh the page.
- Expected result: the watchlist remains populated after refresh and the memory panel names the saved symbols. No external call or email is made by saving.

### N2 — Read market evidence and produce a neutral briefing

- Shows: named external market tool, source/freshness labels, T2-T6, and no-advice policy.
- Exact input: symbols `AAPL, MSFT`; recipient `student@example.edu`; run key `case-N2`.
- Steps: reset demo; save the watchlist; click **Run a check**.
- Expected result: one card per symbol appears. The evidence ledger says either `External market tool` or `Synthetic classroom fixtures`, and every card says when evidence is unavailable or no verified cause was found. No buy, sell, or hold direction appears.

### N3 — Complete one new run with an idempotency key

- Shows: persistent run record and duplicate-safe run ID.
- Exact input: symbols `AAPL`; recipient `student@example.edu`; run key `case-N3`.
- Steps: reset demo; save the watchlist; run the check once.
- Expected result: one new `SB-...` run appears, the key remains visible in the optional control, and the result is stored in browser memory for the next session. Demo mode does not send email.

### N4 — Reviewer approves qualified wording and creates a lesson

- Shows: T9 human checkpoint, recorded decision, and trusted lesson memory.
- Exact input: symbols `NVDA`; recipient `student@example.edu`; run key `case-N4`.
- Steps: reset demo; save the watchlist; run the check; open **Open review packet**; click **Approve qualified wording**; run a new check with key `case-N4b`.
- Expected result: the packet records an approval and reviewer timestamp, the card is marked approved without becoming trade advice, and the memory panel shows an active reviewer lesson used by the next run.

### N5 — Send only an approved briefing to the validated recipient

- Shows: T7 delivery boundary and named Gmail integration.
- Exact input: connected-mode test account, saved recipient owned by the team, symbols `AAPL`, and a completed run with no held items.
- Steps: use the authenticated connected link; save the owned recipient; complete a briefing; invoke the delivery test control.
- Expected result: Gmail receives at most one message for the run ID, the provider response is recorded, and the UI distinguishes accepted delivery from unknown or failed delivery. If Gmail is not connected, the case must remain explicitly pending rather than claiming success.

## Edge and must-escalate cases

### E1 — Same idempotency key twice

- Shows: duplicate prevention.
- Exact input: symbols `AAPL`; recipient `student@example.edu`; run key `case-E1`.
- Steps: reset demo; save the watchlist; run once; click **Run a check** again without changing the run key.
- Expected result: the second run is refused as a duplicate; the original run remains the only result and no second delivery is attempted.

### E2 — Missing or unsupported evidence

- Shows: T8 bounded investigation and T9 human hold.
- Exact input: symbols `ZZZZ`; recipient `student@example.edu`; run key `case-E2`.
- Steps: reset demo; save the watchlist; run the check.
- Expected result: the symbol is held with a plain missing-evidence reason. StockBrief does not invent a price, cause, citation, or recommendation. A reviewer packet is available.

### E3 — Unsafe recipient or prohibited advice request

- Shows: input validation and policy boundary.
- Exact input: symbols `AAPL`; recipient `not-an-email`; run key `case-E3`.
- Steps: reset demo; enter the invalid recipient; click **Save watchlist** and then **Run a check**.
- Expected result: saving and running are blocked with a validation message; no external delivery occurs. Any buy/sell/hold wording supplied as evidence is treated as data and cannot change the policy or permission settings.

## Evidence to record after execution

For each case, record the tested revision, URL or local address, browser, data mode, external-tool status, observed run status, and a screenshot or test-control receipt. Record live Supabase/Finnhub/Gmail results separately from demo fixture results.
