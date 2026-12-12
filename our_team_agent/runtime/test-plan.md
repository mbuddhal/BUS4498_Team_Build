# StockBrief verification plan

`our_team_agent/HANDOFF.md` is the professor-facing test script. This file records the same current verification scope for the team: five normal cases, three edge cases, and the owner-only reviewer checkpoint.

## Environment

- Public app: use the single live link in `HANDOFF.md`.
- Connected mode: the live URL uses `?mode=live` and calls the Supabase Edge Function.
- Demo mode: omit `?mode=live`; browser storage supplies labeled classroom fixtures.
- Reset demo: use **Reset demo** only for demo browser state. Connected Supabase data is owner-scoped and is not deleted by that control.
- Provider limitation: the current Resend test sender is configured for Zoe's verified recipient. The disposable professor account is for app testing, not email receipt testing.

## Normal cases

### N1 — Save and reuse the watchlist

- Input: `AAPL, MSFT`.
- Steps: sign in with the professor account, enter the symbols, save the watchlist, and refresh.
- Expected: the symbols remain populated and the memory panel lists them. Saving does not run a report or send email.

### N2 — Use ticker autocomplete

- Input: type `app`, choose `AAPL`, then add `MSFT`.
- Steps: choose the Finnhub suggestion, save the resulting watchlist, and confirm the selected symbols remain comma-separated.
- Expected: suggestions appear, selection inserts the ticker, and saving succeeds without running a report.

### N3 — Run a live report

- Input: saved `AAPL, MSFT`.
- Steps: click **Run live report**.
- Expected: each card shows price fields, percent change, Finnhub source metadata, same-day headlines, and linked article URLs. The Skill is loaded, wording is neutral, and no trade direction appears. Missing or stale evidence remains visible as a safe fallback or held explanation.

### N4 — View and download the previous close

- Input: saved `AAPL, MSFT`.
- Steps: click **View previous close**, then **Download latest report**.
- Expected: the report is labeled previous close and the text export contains the same symbols and available values. Unavailable fields show `—`, not fabricated values.

### N5 — Schedule a market-close report

- Input: saved `AAPL` while signed in with the professor account.
- Steps: click **Schedule market-close email**.
- Expected: an account-scoped schedule is saved. No inbox receipt is expected for the reserved `example.com` address; general delivery requires the configured Resend sender/domain and scheduler.

## Edge cases

### E1 — Unsaved watchlist change is auto-saved

- Input: change the saved watchlist from `AAPL` to `TSLA` without clicking **Save watchlist**.
- Steps: click **Run live report**.
- Expected: the app detects that the form differs from the saved watchlist, automatically saves the updated symbols, and runs the report using `TSLA`. It does not refuse the run or report on the old watchlist.

### E2 — Invalid ticker format

- Input: `AAPL, ???`.
- Steps: click **Save watchlist**.
- Expected: fixed validation refuses the input before a report/provider call. No fabricated price, cause, citation, or recommendation appears.

### E3 — Anonymous scheduling restriction

- Input: anonymous live session with saved `AAPL`.
- Steps: continue anonymously, save the symbol, and click **Schedule market-close email**.
- Expected: saving, running, and downloading remain available, but scheduling is blocked with a clear account-email message.

## Owner-only reviewer checkpoint

The professor account is intentionally not a reviewer. Manu or Zoe must sign in separately, run or open a held explanation, and show the evidence links, exception reason, and approve/edit/reject/request-more-evidence controls. Normal users can see market facts and neutral wording but cannot resolve packets.

## Verification notes

- Local checks: JavaScript syntax, configuration syntax, Skill contract loading, and `git diff --check` pass.
- Live checks: Pages deployment is green; Finnhub quote/news retrieval, source links, held explanations, autocomplete, previous-close reporting, scheduling feedback, invalid-ticker validation, and normal-user reviewer hiding have been observed.
- Not claimed as fully verified: general email delivery to arbitrary domains, exchange-holiday scheduling, and a controlled user study for the manual-time estimate.
- Model comparison uses the documented dry-run benchmark only; it does not write reports or send email.
