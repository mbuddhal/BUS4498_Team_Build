# Permissions and boundaries plan

Written in plain words with the BUS 4498 Agent Builder Kit. Our AI assistant builds it following `runtime/permission-rules.md`. Where this plan and our task specifications disagree, this plan wins.

- Agent: StockBrief monitors each user’s saved stock watchlist, retrieves current market data and source-backed context, explains movement cautiously, suggests neutral topics to monitor, and sends a concise briefing without providing personalized financial advice or making trades. (`our_team_agent`)
- Owner, who answers for this agent: Manu Buddhala
- Teammate and alternate reviewer: Zoe Lee
- Written on: November 8, 2026

## 1. May (on its own)

| # | Action |
|---|---|
| 1 | Read one validated, owner-scoped watchlist configuration. |
| 2 | Read approved market-data and context evidence for the symbols in that watchlist. |
| 3 | Draft a qualified briefing with source links and explicit limitations. |
| 4 | Prepare neutral monitoring suggestions tied to available evidence. |

## 2. May, with a limit

| # | What | The limit | Kind | Who can change it |
|---|---|---|---|---|
| 1 | Retrieve market data. | At most one request per symbol per run; symbols are capped at 20. | Fixed: only builders change it | Only the builders, by changing the code |
| 2 | Investigate one evidence gap. | At most 45 seconds and 5 total investigation calls per gap. | Fixed: only builders change it | Only the builders, by changing the code |
| 3 | Call the model for one briefing run. | One bounded synthesis call per run; no automatic retry of a policy failure. | Fixed: only builders change it | Only the builders, by changing the code |
| 4 | Send a completed briefing. | At most one delivery per run ID and validated recipient. | Fixed: only builders change it | Only the builders, by changing the code |

## 3. Ask first (hold for a person)

| # | When | What the agent does instead |
|---|---|---|
| 1 | Evidence cannot support a causal explanation. | Hold the affected symbol and create a T9 review packet naming the missing support. |
| 2 | A requested source is outside the approved source list. | Refuse the source and create a review packet; do not broaden source authority automatically. |
| 3 | A recipient or saved watchlist change is requested during a run. | Stop the run and require the signed-in owner to update configuration first. |
| 4 | Evidence is missing, stale, mismatched, or contradictory after bounded investigation. | Record the gap and wait for a human decision rather than guessing. |

## 4. Never

| # | Never | Where it is enforced |
|---|---|---|
| 1 | Provide buy, sell, or hold recommendations, target prices, or personalized trade directions. | Deterministic prohibited-language check on the model draft and final briefing; held output cannot reach delivery. |
| 2 | Invent, estimate, or silently substitute missing, stale, or mismatched evidence. | Evidence schema requires source, timestamp, symbol, and freshness; controller routes failures to T8/T9. |
| 3 | Send to an unvalidated or unauthenticated recipient. | Scheduling is available only to a non-anonymous authenticated account; the email is taken from the Supabase user record and stored in the owner-scoped `report_schedules` table. |
| 4 | Retry indefinitely or exceed investigation limits. | Named timeout, retry, and call-budget constants in the controller; exhausted gaps stop or hold. |
| 5 | Duplicate a run, approval, or delivery. | Database uniqueness constraints on run idempotency and review outcomes, plus delivery-status checks. |

## 5. Who signs off

| Decision | Who | How |
|---|---|---|
| Whether unresolved movement explanations or unsupported insights may be included. | Manu Buddhala as owner; Zoe Lee as alternate reviewer. | Approve or reject the review packet with a signed-in, recorded in-app decision; never approve trade direction. |

## The off switch

Manu Buddhala, the owner, can pause StockBrief with the Paused switch in the app; Zoe Lee can perform the same action as the designated alternate reviewer. When paused, no retrieval, model call, or email run starts.

## How mistakes are reported

Use the Report a problem control on the affected briefing; the owner reviews the run ID, sources, policy decision, and delivery record, then records the correction and lesson.

## Rules we keep

- Every permission starts off. The agent may do only what this plan lists under *May* and *May, with a limit*.
- Writing a permission down does not enforce it. Every limit and every *Never* is enforced in code or in a database rule, never in instructions alone.
- A limit a person may change is a setting with an owner and a reason, which the code reads on every run.
- Asking means holding, not guessing: the record waits with a plain reason that names what is missing.
- A sign-off is a click in the app, recorded with who and when. A chat message is not a sign-off.
- Test mode never acts: with `dry_run`, the agent decides but saves nothing.

