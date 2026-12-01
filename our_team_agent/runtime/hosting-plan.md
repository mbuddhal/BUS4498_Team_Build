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

StockBrief monitors each user’s saved stock watchlist, retrieves current market data and source-backed context, explains movement cautiously, suggests neutral topics to monitor, and sends a concise briefing without providing personalized financial advice or making trades.

## Our tasks

Use the tasks in our task specifications: `our_team_agent/agent/workflow-of-tasks.md` and `our_team_agent/agent/task-specs/`.

## Who can see or change what

Each user can view and change only their own watchlist and briefing history. StockBrief can read the approved market and context sources, but it cannot access another user’s private watchlist or recipient email. The designated reviewer can see exception packets and approve or reject qualified wording; the agent never approves its own exception. Only the validated recipient receives a briefing email.

## External tools and applications

| # | Tool or application | What the agent uses it for | What it does with it | Most sensitive data it touches | How it connects |
|---|---|---|---|---|---|
| 1 | Finnhub Stock API (`finnhub.io`) | Reads current quotes and company news for saved US stock symbols, with source and observation metadata. | Reads from it | Public market data | `FINNHUB_API_KEY` in Supabase Edge Function Secrets; labeled fixtures remain available for test mode if the key is unavailable. |
| 2 | Finnhub Company News endpoint | Reads dated company headlines for a symbol and time window; headlines are context, not proof of causation. | Reads from it | Public market data | Same `FINNHUB_API_KEY`; bounded query and freshness checks in the controller. |
| 3 | Yahoo Finance chart endpoint (demo fallback only) | Supplies a read-only comparison observation when the browser demo cannot use the server-side Finnhub adapter; never presented as the connected production source. | Reads from it | Public market data | No key in the website; failures are labeled and fall back to synthetic fixtures. |
| 4 | Gmail API | Sends the completed briefing only after the recipient and content checks pass, then records the provider response. | Sends with it | Confidential recipient/message metadata | Google sign-in/OAuth refresh configuration held server-side; no Gmail token in the website. |

## Files people upload

No file uploads planned; users enter structured watchlist symbols and recipient email in the app.

