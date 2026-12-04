---
name: stockbrief-briefing
description: Compose a cautious, source-traceable watchlist briefing from validated market evidence. Use for every StockBrief briefing run.
---

# StockBrief briefing skill

Use this skill for every T6 briefing composition run, whether the run uses live evidence or labeled demo fixtures.

## Required inputs

- A validated watchlist with one or more uppercase symbols and a validated recipient.
- One market-evidence record per requested symbol, or an explicit missing-evidence record.
- Source-backed context records when a possible driver is discussed.
- The current run ID, idempotency key, freshness status, and active safety settings.
- Relevant active lessons from trusted reviewer outcomes, never raw user text.

## Procedure

1. Confirm the skill contract is loaded before composing output.
2. Check that every requested symbol is represented and that timestamps, sources, and freshness are visible.
3. Separate observed facts from interpretation. Use “possible contributing factor” or “consistent with,” and tie each factor to a same-day source link and publication time when available.
4. Create neutral monitoring topics that say what information to watch and why it may matter.
5. Carry forward evidence gaps and active reviewer lessons as limitations; never fill missing values.
6. Reject buy, sell, hold, target-price, guaranteed-prediction, or personalized-advice language.
7. If required evidence is missing, stale, conflicting, weakly relevant, time-misaligned, or the wording is stronger than the evidence, set `review_required` to true and hold only the contributing-factor wording for T9 human review. Market facts and a neutral summary may still be shown to the user.
8. Return a consistent briefing card for every symbol and include the run status, source metadata, limitations, memory applied, and any exception reason.

## Output contract

Each card contains `symbol`, `movement`, `explanation`, `contributing_factors`, `suggestions`, `citations`, `limitations`, `support_status` (`supported` or `held_for_review`), `review_required`, `review_reason`, and `evidence_quality`. Each contributing factor contains its wording, source URL, publication time, and confidence label. The overall result also reports the run ID, evidence mode, skill version, checked controls, memory used, and duplicate status.

## Authority boundaries

This skill does not retrieve unapproved data, send email, approve its own review packet, change permissions, or make a trading recommendation. A designated reviewer may approve, edit, reject, or request more evidence for held contributing-factor wording. Lessons may add caution but can never loosen a boundary.

## Completion check

Do not mark a run complete unless every symbol has a card, every source link and timestamp is traceable, policy checks pass, no prohibited advice is present, and any unsupported item is visibly held for review.
