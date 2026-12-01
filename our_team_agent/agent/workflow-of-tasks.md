# Workflow of Tasks

## 1. Workflow Overview

### 1.1 Workflow Goal

This workflow supports the StockBrief goal in the completed [team charter](https://github.com/mbuddhal/BUS4498_Team_Build/blob/main/README.md#team-charter). StockBrief lets any visitor create a symbol-only watchlist and produce a source-backed live or previous-close market report. It shows price fields and related headlines immediately, while cautious explanations remain subject to the reviewer checkpoint. It does not provide personalized financial advice or make trades.

### 1.2 Actors, Data, and Boundary

The report workflow uses four main data areas:

1. **Watchlist Configuration Database:** stores the user's normalized stock symbols and active status.
2. **Market Data Sources:** provide current/closing price, open, day high, day low, previous close, percent change, market status, and observation timestamp.
3. **Market Context Sources:** provide related company-news headlines and source metadata.
4. **Run and Delivery Log:** records the run ID, report scope, timestamps, sources used, missing evidence, retries, review decisions, and optional schedule/delivery result.

**Prerequisite outside a report run:** The user enters stock symbols and saves them. Authentication is optional for the demo and anonymous live sessions, but Supabase requires a session for owner-scoped live writes. Email scheduling is an explicit optional action and uses the authenticated account email; it is not part of the watchlist form.

The report workflow begins after the symbols are saved. It does not silently replace symbols or invent price, headline, recipient, or schedule data.

### 1.3 Workflow Trigger

The primary trigger is a user clicking **Run live report** or **View previous close**. An optional market-close scheduler can later invoke the same report path for an authenticated account. Every run receives a unique idempotency key.

### 1.4 Completion Conditions

The report completes successfully when every saved symbol has a report card containing:

- current/closing price, open, day high, day low, previous close, percent change, and observation timestamp;
- related news headlines and source links when available;
- clearly labeled possible explanations or a held explanation status; and
- limitations or unavailable evidence when applicable.

The optional schedule completes only when the schedule row is saved. It must not claim email delivery until a provider returns a usable delivery status.

If the configuration is invalid, evidence cannot be resolved, a qualified explanation is rejected, or delivery fails, the workflow records the outcome and stops without claiming successful completion.

### 1.5 Tasks and Automation Levels

The workflow and automation worksheet use the same nine runtime tasks:

| ID | Task name | Level | What the task does |
|---|---|---|---|
| T1 | Retrieve Active Watchlist Configuration | L1 | Reads and validates one active saved watchlist record. |
| T2 | Retrieve Market Data | L1 | Retrieves current market values and timestamps for every symbol. |
| T3 | Retrieve Market Context | L1 | Retrieves source-backed news, earnings, sector, index, and event context. |
| T4 | Explain Watchlist Movement | L2 | Compares movement with evidence and writes possible, qualified explanations. |
| T5 | Generate Monitoring Suggestions | L2 | Produces neutral topics or signals for the user to monitor. |
| T6 | Compose Watchlist Briefing | L2 | Combines results, citations, timestamps, and limitations into the briefing. |
| T7 | Schedule or Deliver Report Email | L1 | Saves a market-close schedule for an account and, after an email adapter is connected, records delivery. |
| T8 | Investigate Missing Market Evidence | L3 | Handles unresolved evidence gaps through bounded, evidence-based investigation. |
| T9 | Review Unsupported Insight | L0 | Requests a human decision when the system cannot safely qualify an insight. |

L0 is used only for the human decision on the exception path. The normal scheduled path is automated; the user does not manually approve every daily briefing.

### 1.6 Normal Workflow and Control Checks

#### T1 — Retrieve Active Watchlist Configuration (L1)

T1 reads one active record using the authenticated user and report request. The record must contain:

- at least one valid stock symbol;
- an active status.

T1 also checks that the record is not duplicated, expired, or internally inconsistent. If it is missing, inactive, or malformed, the workflow goes to **Stop: configuration fix required**. It does not query market sources.

#### T2 — Retrieve Market Data (L1)

T2 processes every symbol in the validated watchlist. For a live report it requests current/closing price, open, day high, day low, previous close, percent change, market status, and observation timestamp. For a previous-close report it requests the latest completed daily candle and its prior close. The run log records the source and report scope.

If a source is unavailable, returns an invalid value, or produces stale data, T2 records the exact missing field and routes the run to T8 instead of filling the gap with an estimate.

#### T3 — Retrieve Market Context (L1)

T3 searches approved context sources for information related to each notable movement. Relevant context may include company news, earnings information, official guidance, sector or index movement, and broad market events. Each evidence item must include a source, publication or observation time, and the symbol or market factor it relates to.

T3 does not treat a search result as proof of causation. A headline can be relevant context without proving that it caused the price movement. If no notable movement or relevant event exists, the briefing can say so and continue to T6.

#### T4 — Explain Watchlist Movement (L2)

T4 compares T2's movement with T3's evidence. It may write a possible driver only when the relationship is reasonably supported by the available evidence. Explanations must use wording such as **possible driver**, **consistent with**, or **no verified cause found** unless an authoritative source directly confirms the fact.

T4 must include the relevant symbol, time window, evidence link, and limitation. It cannot claim certainty from timing alone and cannot provide a buy, sell, or hold recommendation. If the explanation is not supportable, the run returns to T8.

#### T5 — Generate Monitoring Suggestions (L2)

T5 turns the available evidence into neutral monitoring topics. Examples include monitoring a scheduled earnings release, checking updated official company guidance, watching whether sector performance continues, or checking whether a market-wide event persists.

Suggestions describe what information to watch and why it may matter. They do not direct the user to buy, sell, or hold a security, predict a guaranteed price, or present a personalized investment decision.

#### T6 — Compose Watchlist Briefing (L2)

T6 creates the final on-screen/downloadable report with a consistent section for each symbol:

1. current/closing price, open, high, low, previous close, percent change, and timestamp;
2. related headlines with source links;
3. possible explanation or an explicit statement that no verified cause was found; and
4. evidence limitations or missing-data notes.

T6 checks that unsupported causal claims, missing citations, and prohibited trade language are not presented as final content. If the briefing is not complete or within policy, it routes to T9 for human review rather than sending it.

#### T7 — Send Watchlist Email (L1)

T7 saves an account-scoped market-close schedule using the authenticated account email. If an email adapter is connected, it sends the selected report and records the provider response. A successful API call is not treated as delivery confirmation unless the provider returns a usable delivery status.

If delivery fails or the result is unknown, the workflow goes to **Stop: delivery failure recorded**. It does not silently report success or send to an unverified address.

### 1.7 Exception Workflow and Human Handoff

#### T8 — Investigate Missing Market Evidence (L3)

T8 runs only when T2, T3, T4, or T6 identifies missing, inconsistent, stale, unavailable, or unsupported evidence. T8 first identifies the exact gap, then chooses one permitted next action:

- retry an allowed source within the retry limit;
- narrow a market-context query;
- check an approved alternate context source;
- compare timestamps and symbol mappings; or
- escalate the unresolved gap to T9.

T8 is L3 because the next action depends on the specific failure and the available evidence. The system must inspect the situation and select among permitted investigation paths; it cannot blindly continue. T8 has bounded time, retry, and tool-call limits. It cannot invent data, convert a headline into proof, assert an unverified cause, recommend a trade, or send an email.

If T8 resolves the evidence gap, the workflow repeats the appropriate control check and continues to T4, T5, or T6. If the gap remains unresolved within limits, the case moves to T9.

#### T9 — Review Unsupported Insight (L0)

T9 is the final human-review exception. The reviewer receives the run ID, available market data, source links, missing fields, attempted investigations, and proposed wording. The reviewer may:

- approve a clearly qualified statement, which returns the run to T6 for composition; or
- reject the unsupported insight, which stops the run without sending a briefing that overstates the evidence.

The reviewer is not approving a trade recommendation. The decision is only whether the available wording is sufficiently limited and transparent to include in the briefing.

### 1.8 Workflow Diagram

```mermaid
flowchart TD
    START([Scheduled run starts]) --> T1["T1: Retrieve Active Watchlist Configuration"]
    T1 --> D1{"Configuration valid?"}
    D1 -->|No| STOP1([Stop: configuration fix required])
    D1 -->|Yes| T2["T2: Retrieve Market Data"]
    T2 --> D2{"Market data complete and current?"}
    D2 -->|No| T8["T8: Investigate Missing Market Evidence"]
    D2 -->|Yes| T3["T3: Retrieve Market Context"]
    T3 --> D3{"Notable movement or relevant event?"}
    D3 -->|No| T6["T6: Compose Watchlist Briefing"]
    D3 -->|Yes| D4{"Evidence complete and source-backed?"}
    D4 -->|No| T8
    D4 -->|Yes| T4["T4: Explain Watchlist Movement"]
    T4 --> D5{"Explanation supportable?"}
    D5 -->|No| T8
    D5 -->|Yes| T5["T5: Generate Monitoring Suggestions"]
    T5 --> T6
    T6 --> D6{"Briefing complete and within policy?"}
    D6 -->|No| T9["T9: Review Unsupported Insight"]
    D6 -->|Yes| T7["T7: Send Watchlist Email"]
    T7 --> D7{"Delivery confirmed?"}
    D7 -->|Yes| END([Successful completion])
    D7 -->|No| STOP2([Stop: delivery failure recorded])
    T8 --> D8{"Resolved within limits?"}
    D8 -->|Yes| D4
    D8 -->|No| T9
    T9 --> D9{"Qualified wording approved?"}
    D9 -->|Yes| T6
    D9 -->|No| STOP3([Stop: no unsupported insight sent])
```

### 1.9 End States and Records

The workflow has four explicit end states:

- **Successful completion:** the briefing was sent and delivery was confirmed.
- **Configuration stop:** the watchlist record must be fixed before another scheduled run.
- **Delivery stop:** the briefing could not be confirmed as delivered and the delivery failure was recorded.
- **Evidence or review stop:** the workflow could not support a qualified insight, so it stopped without sending unsupported information.

Every end state is written to the Run and Delivery Log with the run ID, timestamps, task reached, sources attempted, decision outcome, and reason for stopping.
