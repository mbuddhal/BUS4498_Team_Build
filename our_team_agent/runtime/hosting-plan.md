# Hosting plan

Written in plain words with the BUS 4498 Agent Builder Kit. Our AI assistant turns it into a GitHub Pages website and a Supabase backend, following `runtime/hosting-rules.md`. Where this plan and our task specifications disagree, this plan wins.

## Our project

- GitHub repository: https://github.com/mbuddhal/BUS4498_Team_Build
- Our agent’s folder: `our_team_agent` (our plans are in `our_team_agent/runtime/`)
- Supabase project: https://iwrgkcgqdfcbzjzrfmpp.supabase.co
- Owner of the repository and the Supabase project: Manu Buddhala
- Teammate: Zoe Lee, a collaborator on GitHub and an authorized alternate reviewer in the Supabase project
- We say “I’m working on it” and “pushed” in: Our team GroupMe chat. One of us works at a time.

## What our agent does

StockBrief lets a visitor create a symbol-only watchlist, run a live or previous-close market report, and download the result. Each report includes current/closing price, open, day high, day low, previous close, percent change, and related news headlines. It may explain movement cautiously and hold unsupported causal wording for review, but market facts remain visible. It does not provide personalized financial advice or make trades.

## Our tasks

Use the tasks in our task specifications: `our_team_agent/agent/workflow-of-tasks.md` and `our_team_agent/agent/task-specs/`.

## Who can see or change what

Each user can view and change only their own watchlist and report history. Anonymous Supabase sessions can save, run, and download their own reports. A non-anonymous account with an email is required to schedule a market-close email; the schedule uses the authenticated account email and is never entered as a separate watchlist field. The designated reviewer can approve or reject qualified explanation wording; approval does not gate the market facts. Actual delivery requires a separately connected email provider and a delivery receipt.

## External tools and applications

| # | Tool or application | What the agent uses it for | What it does with it | Most sensitive data it touches | How it connects |
|---|---|---|---|---|---|
| 1 | Finnhub Stock API (`finnhub.io`) | Reads current quotes and company news for saved US stock symbols, with source and observation metadata. | Reads from it | Public market data | `FINNHUB_API_KEY` in Supabase Edge Function Secrets; labeled fixtures remain available for test mode if the key is unavailable. |
| 2 | Finnhub Company News endpoint | Reads dated company headlines for a symbol and time window; headlines are context, not proof of causation. | Reads from it | Public market data | Same `FINNHUB_API_KEY`; bounded query and freshness checks in the controller. |
| 3 | Yahoo Finance chart endpoint (demo fallback only) | Supplies a read-only comparison observation when the browser demo cannot use the server-side Finnhub adapter; never presented as the connected production source. | Reads from it | Public market data | No key in the website; failures are labeled and fall back to synthetic fixtures. |
| 4 | Email provider (future delivery adapter) | Delivers a scheduled market-close report to the authenticated account email and records provider status. | Sends with it | Confidential account email and report metadata | Provider secret held server-side; the current build records schedules but does not claim delivery. |

## Files people upload

No file uploads planned; users enter structured ticker symbols. Account identity supplies the email used for optional scheduling.

