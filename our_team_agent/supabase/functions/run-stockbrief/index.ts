import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const MODEL = Deno.env.get("OPENAI_MODEL") || "gpt-6-luna";
const COMPARISON_MODEL = Deno.env.get("OPENAI_COMPARISON_MODEL") || "gpt-6.1-sol";
const ALLOWED_MODELS = new Set([MODEL, COMPARISON_MODEL]);
const SKILL_VERSION = "stockbrief-briefing@1.0.0";
const OPENAI_API_URL = "https://api.openai.com/v1/responses";
const FINNHUB_API_URL = "https://finnhub.io/api/v1";
const MAX_SYMBOLS = 20;
const MAX_CONTEXT_ITEMS = 5;
const REVIEWER_USER_IDS = new Set([
  "c5cdb688-efb9-4076-b937-2eb21a5f1093",
  "95ecc765-686c-4823-9445-7a86bd75f6a8",
]);
const corsHeaders = {
  "Access-Control-Allow-Origin": Deno.env.get("ALLOWED_ORIGIN") || "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, idempotency-key",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

type Evidence = {
  symbol: string;
  price: number;
  comparison_price: number;
  open_price?: number;
  high_price?: number;
  low_price?: number;
  close_price?: number;
  percent_change: number;
  market_status: string;
  report_scope?: "live" | "previous_close";
  currency: string;
  observed_at: string;
  source_name: string;
  source_url: string;
  freshness_seconds: number;
};

type ContextEvidence = {
  symbol: string;
  claim: string;
  source_name: string;
  source_url: string;
  published_at?: string;
  retrieved_at: string;
};

const EXCEPTION_TYPES = new Set(["missing_evidence", "conflicting_evidence", "stale_evidence", "timing_mismatch", "low_relevance", "unsupported_language", "unsupported_insight"]);

function exceptionTypeFor(item: any) {
  const value = String(item?.review_reason || "").toLowerCase();
  for (const type of EXCEPTION_TYPES) if (value.includes(type)) return type;
  if (value.includes("conflict") || value.includes("disagree")) return "conflicting_evidence";
  if (value.includes("stale") || value.includes("old")) return "stale_evidence";
  if (value.includes("time") || value.includes("after")) return "timing_mismatch";
  if (value.includes("relevant")) return "low_relevance";
  if (value.includes("missing") || value.includes("no evidence")) return "missing_evidence";
  if (value.includes("language") || value.includes("certain") || value.includes("overstate")) return "unsupported_language";
  return "unsupported_insight";
}

function packetEvidenceFor(item: any, contextEvidence: ContextEvidence[]) {
  const direct = Array.isArray(item?.contributing_factors) ? item.contributing_factors : [];
  const supplied = contextEvidence.filter((context) => context.symbol === item.symbol).slice(0, MAX_CONTEXT_ITEMS).map((context) => ({
    claim: context.claim,
    source_url: context.source_url,
    published_at: context.published_at || null,
    source_name: context.source_name,
  }));
  return supplied.length ? supplied : direct;
}

function factorsFromReviewEvidence(evidence: any[], symbol = "this ticker") {
  return (Array.isArray(evidence) ? evidence : []).filter((item) => item?.source_url && (item?.claim || item?.summary)).slice(0, MAX_CONTEXT_ITEMS).map((item) => ({
    summary: String(item.summary || `The linked ${item.source_name || "news"} coverage may provide context for ${symbol}'s movement; it does not establish a single cause.`),
    source_url: String(item.source_url),
    published_at: item.published_at || "",
    confidence: "possible",
  }));
}

function reviewPacketFor(item: any, runId: string, userId: string, contextEvidence: ContextEvidence[]) {
  return {
    run_id: runId,
    user_id: userId,
    symbol: item.symbol,
    question: String(item.review_reason || "The evidence needs a reviewer before a contributing factor is included.").slice(0, 1000),
    evidence: packetEvidenceFor(item, contextEvidence),
    exception_type: exceptionTypeFor(item),
    evidence_quality: ["strong", "mixed", "weak", "missing"].includes(item.evidence_quality) ? item.evidence_quality : "weak",
    proposed_wording: String(item.explanation || "").slice(0, 2000),
  };
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function isEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function extractOutputText(response: any): string {
  if (typeof response?.output_text === "string") return response.output_text;
  const chunks = (response?.output || []).flatMap((item: any) => item?.content || []);
  return chunks.filter((item: any) => item?.type === "output_text").map((item: any) => item.text).join("");
}

function containsProhibitedAdvice(value: unknown) {
  const text = JSON.stringify(value);
  return /\b(buy|sell|hold|target price|outperform|underperform)\b/i.test(text);
}

function validSymbol(value: string) {
  return /^[A-Z][A-Z0-9.\-]{0,9}$/.test(value);
}

function serviceRoleKey() {
  const secretKeys = Deno.env.get("SUPABASE_SECRET_KEYS");
  if (secretKeys) {
    try {
      const parsed = JSON.parse(secretKeys);
      if (parsed?.default) return String(parsed.default);
    } catch {
      // Fall through to the legacy-compatible secret name.
    }
  }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
}

function createAdminClient(supabaseUrl: string) {
  const key = serviceRoleKey();
  return key ? createClient(supabaseUrl, key) : null;
}

function responseEnvelope(status: string, reasons: string[], dryRun: boolean, startedAt: number, usage = { model: MODEL, input_tokens: 0, output_tokens: 0 }) {
  return {
    ok: status === "approved" || status === "held" || status === "scheduled" || status === "processed" || status === "sent",
    status,
    reasons,
    dry_run: dryRun,
    ms: Date.now() - startedAt,
    usage,
  };
}

async function loadSettings(admin: any) {
  const defaults = { paused: false, max_symbols: MAX_SYMBOLS, max_investigation_calls: 5 };
  if (!admin) return { ...defaults, settings_ready: false };
  const { data, error } = await admin.from("agent_settings").select("key,value");
  if (error) return { ...defaults, settings_ready: false };
  const settings = { ...defaults, settings_ready: true };
  for (const row of data || []) {
    if (row.key === "paused") settings.paused = row.value === true || row.value === "true";
    if (row.key === "max_symbols") settings.max_symbols = Math.max(1, Math.min(MAX_SYMBOLS, Number(row.value) || MAX_SYMBOLS));
    if (row.key === "max_investigation_calls") settings.max_investigation_calls = Math.max(1, Math.min(5, Number(row.value) || 5));
  }
  return settings;
}

async function isReviewer(admin: any, userId: string) {
  if (!admin || !REVIEWER_USER_IDS.has(userId)) return false;
  const { data } = await admin.from("reviewers").select("user_id").eq("user_id", userId).eq("is_active", true).maybeSingle();
  return Boolean(data);
}

async function loadRelevantLessons(admin: any, userId: string, symbols: string[]) {
  if (!admin) return [];
  const { data } = await admin.from("lessons").select("topic,lesson,outcome,created_at").eq("user_id", userId).eq("is_active", true).in("topic", symbols).order("created_at", { ascending: false }).limit(10);
  return data || [];
}

async function finnhubJson(path: string, apiKey: string) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(`${FINNHUB_API_URL}${path}${path.includes("?") ? "&" : "?"}token=${encodeURIComponent(apiKey)}`, {
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`finnhub_${response.status}`);
    return await response.json();
  } finally {
    clearTimeout(timeout);
  }
}

async function searchFinnhubSymbols(query: string, apiKey: string) {
  const payload = await finnhubJson(`/search?q=${encodeURIComponent(query)}`, apiKey);
  const symbols = Array.isArray(payload?.result) ? payload.result : [];
  return symbols
    .filter((item: any) => item?.symbol && item?.description && validSymbol(String(item.symbol).toUpperCase()))
    .map((item: any) => ({
      symbol: String(item.symbol).toUpperCase(),
      name: String(item.description),
      type: String(item.type || ""),
      exchange: String(item.primaryExchange || ""),
    }))
    .filter((item: any) => !item.symbol.includes("."))
    .slice(0, 8);
}

async function retrieveFinnhubEvidence(symbols: string[], apiKey: string, reportScope: "live" | "previous_close") {
  const marketEvidence: Evidence[] = [];
  const contextEvidence: ContextEvidence[] = [];
  const now = new Date();
  const fromDate = new Date(now.getTime() - 10 * 24 * 60 * 60 * 1000);
  const from = fromDate.toISOString().slice(0, 10);
  const to = now.toISOString().slice(0, 10);

  for (const symbol of symbols) {
    const quote = await finnhubJson(`/quote?symbol=${encodeURIComponent(symbol)}`, apiKey);
    const currentPrice = Number(quote?.c);
    const previousClose = Number(quote?.pc);
    const quoteTimestamp = Number(quote?.t);
    const unusableQuote = !Number.isFinite(currentPrice) || currentPrice <= 0 || !Number.isFinite(previousClose) || previousClose <= 0 || (Number.isFinite(quoteTimestamp) && quoteTimestamp <= 0);
    if (unusableQuote) throw new Error(`finnhub_invalid_quote_${symbol}`);
    const observedAt = Number.isFinite(quoteTimestamp) ? new Date(quoteTimestamp * 1000).toISOString() : now.toISOString();
    let market: Evidence = {
      symbol,
      price: currentPrice,
      comparison_price: previousClose,
      open_price: Number(quote.o),
      high_price: Number(quote.h),
      low_price: Number(quote.l),
      close_price: currentPrice,
      percent_change: Number.isFinite(Number(quote?.dp)) ? Number(quote.dp) : Number((((currentPrice - previousClose) / previousClose) * 100).toFixed(2)),
      market_status: "live_quote",
      report_scope: reportScope,
      currency: "USD",
      observed_at: observedAt,
      source_name: "Finnhub Stock API",
      source_url: "https://finnhub.io/",
      freshness_seconds: Math.max(0, Math.round((now.getTime() - new Date(observedAt).getTime()) / 1000)),
    };

    if (reportScope === "previous_close") {
      try {
        const candles = await finnhubJson(`/stock/candle?symbol=${encodeURIComponent(symbol)}&resolution=D&from=${Math.floor(fromDate.getTime() / 1000)}&to=${Math.floor(now.getTime() / 1000)}`, apiKey);
        const count = Array.isArray(candles?.c) ? candles.c.length : 0;
        if (candles?.s === "ok" && count) {
          const index = count - 1;
          const close = Number(candles.c[index]);
          const previousClose = index > 0 ? Number(candles.c[index - 1]) : Number(quote.pc);
          market = {
            ...market,
            price: close,
            comparison_price: previousClose,
            open_price: Number(candles.o[index]),
            high_price: Number(candles.h[index]),
            low_price: Number(candles.l[index]),
            close_price: close,
            percent_change: previousClose ? Number((((close - previousClose) / previousClose) * 100).toFixed(2)) : 0,
            market_status: "previous_close",
            observed_at: Number(candles.t?.[index]) ? new Date(Number(candles.t[index]) * 1000).toISOString() : observedAt,
          };
        } else {
          market = { ...market, price: Number(quote.pc), comparison_price: Number(quote.pc), open_price: null, high_price: null, low_price: null, close_price: Number(quote.pc), percent_change: 0, market_status: "previous_close_quote_fallback", observed_at: observedAt };
        }
      } catch {
        market = { ...market, price: Number(quote.pc), comparison_price: Number(quote.pc), open_price: null, high_price: null, low_price: null, close_price: Number(quote.pc), percent_change: 0, market_status: "previous_close_quote_fallback", observed_at: observedAt };
      }
    }
    marketEvidence.push(market);

    const news = await finnhubJson(`/company-news?symbol=${encodeURIComponent(symbol)}&from=${from}&to=${to}`, apiKey);
    for (const item of Array.isArray(news) ? news.slice(0, MAX_CONTEXT_ITEMS) : []) {
      if (!item?.headline || !item?.url) continue;
      contextEvidence.push({
        symbol,
        claim: String(item.headline),
        source_name: "Finnhub Company News",
        source_url: String(item.url),
        published_at: Number.isFinite(Number(item.datetime)) ? new Date(Number(item.datetime) * 1000).toISOString() : undefined,
        retrieved_at: now.toISOString(),
      });
    }
  }
  return { marketEvidence, contextEvidence };
}

function composeDryRun(symbols: string[], marketEvidence: Evidence[], contextEvidence: ContextEvidence[]) {
  const cards = symbols.map((symbol) => {
    const market = marketEvidence.find((item) => item.symbol === symbol);
    const context = contextEvidence.filter((item) => item.symbol === symbol).slice(0, MAX_CONTEXT_ITEMS);
    const held = !market || market.freshness_seconds > 900;
    const contributingFactors = context.map((item) => ({ summary: `The linked ${item.source_name || "news"} coverage may provide context for ${symbol}'s movement; it does not establish a single cause.`, source_url: item.source_url, published_at: item.published_at || "", confidence: "possible" }));
    const reviewReason = !market ? "missing_evidence" : market.freshness_seconds > 900 ? "stale_evidence" : "";
    return {
      symbol,
      movement: market ? `${market.percent_change >= 0 ? "+" : ""}${market.percent_change.toFixed(2)}% observed at ${market.observed_at}` : "No verified market observation",
      explanation: context.length ? "Possible contributing factors from the available coverage are shown below; the articles do not prove a single cause." : "No same-day contributing factor was found in the supplied context.",
      contributing_factors: contributingFactors,
      suggestions: ["Monitor the next approved source update and compare its timestamp with the next observation."],
      citations: context.map((item) => item.source_url),
      limitations: held ? ["Required market evidence is missing or stale; this item is held for review."] : ["Timing and relevance do not establish causation."],
      support_status: held ? "held_for_review" : "supported",
      review_required: held,
      review_reason: reviewReason,
      evidence_quality: held ? (context.length ? "mixed" : "missing") : "mixed",
    };
  });
  return { overall_note: "Dry run only; no database write, delivery, or permission change occurred.", briefing: cards };
}

function htmlEscape(value: unknown) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function formatMoney(value: unknown) {
  const number = Number(value);
  return Number.isFinite(number) ? `$${number.toFixed(2)}` : "—";
}

function formatPercent(value: unknown) {
  const number = Number(value);
  return Number.isFinite(number) ? `${number >= 0 ? "+" : ""}${number.toFixed(2)}%` : "—";
}

function reportEmailContent(result: any, schedule: any) {
  const marketEvidence = Array.isArray(result?.market_evidence) ? result.market_evidence : [];
  const contextEvidence = Array.isArray(result?.context_evidence) ? result.context_evidence : [];
  const briefing = Array.isArray(result?.briefing)
    ? result.briefing
    : (Array.isArray(result?.briefing?.briefing) ? result.briefing.briefing : (Array.isArray(result?.output?.briefing) ? result.output.briefing : []));
  const dateLabel = new Intl.DateTimeFormat("en-US", { timeZone: schedule?.timezone || "America/Los_Angeles", dateStyle: "medium" }).format(new Date());
  const subject = `StockBrief market-close report · ${dateLabel}`;
  const rows = marketEvidence.map((item: any) => {
    const headlines = contextEvidence.filter((context: any) => context.symbol === item.symbol).slice(0, 3);
    const briefingItem = briefing.find((entry: any) => entry.symbol === item.symbol) || {};
    const explanation = briefingItem.explanation || "No additional explanation was returned.";
    const factors = Array.isArray(briefingItem.contributing_factors) ? briefingItem.contributing_factors.slice(0, 3) : [];
    return {
      symbol: item.symbol,
      facts: `${item.symbol}: current ${formatMoney(item.price)} · open ${formatMoney(item.open_price)} · high ${formatMoney(item.high_price)} · low ${formatMoney(item.low_price)} · change ${formatPercent(item.percent_change)}`,
      explanation,
      factors,
      headlines,
    };
  });
  const text = [
    subject,
    "",
    ...rows.flatMap((row: any) => [
      row.facts,
      `Explanation: ${row.explanation}`,
      row.factors.length ? `Possible contributors: ${row.factors.map((factor: any) => `${factor.summary} (${factor.source_url})`).join(" | ")}` : "Possible contributors: None included.",
      row.headlines.length ? `News: ${row.headlines.map((item: any) => item.claim).join(" | ")}` : "News: No related headline was returned.",
      "",
    ]),
    "This is a market-monitoring report, not investment advice. Prices and headlines were retrieved at the scheduled run time.",
  ].join("\n");
  const html = `<h1>${htmlEscape(subject)}</h1>${rows.map((row: any) => `<section><h2>${htmlEscape(row.symbol)}</h2><p><strong>${htmlEscape(row.facts)}</strong></p><p>${htmlEscape(row.explanation)}</p>${row.factors.length ? `<h3>Possible contributing factors</h3><ul>${row.factors.map((factor: any) => `<li><a href="${htmlEscape(factor.source_url)}">${htmlEscape(factor.summary)}</a></li>`).join("")}</ul>` : "<p>No contributing factor was included.</p>"}${row.headlines.length ? `<h3>Related headlines</h3><ul>${row.headlines.map((item: any) => `<li><a href="${htmlEscape(item.source_url)}">${htmlEscape(item.claim)}</a></li>`).join("")}</ul>` : "<p>No related headline was returned.</p>"}</section>`).join("")}<p>This is a market-monitoring report, not investment advice. Prices and headlines were retrieved at the scheduled run time.</p>`;
  return { subject, text, html };
}

async function sendResendEmail(to: string, content: { subject: string; text: string; html: string }) {
  const apiKey = Deno.env.get("RESEND_API_KEY");
  const from = Deno.env.get("RESEND_FROM_EMAIL");
  if (!apiKey || !from) throw new Error("email_provider_not_configured");
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to: [to], subject: content.subject, text: content.text, html: content.html }),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`resend_${response.status}`);
  if (!body?.id) throw new Error("resend_missing_message_id");
  return { provider: "resend", message_id: String(body.id), status: "accepted" };
}

async function sendImmediateReport(admin: any, supabaseUrl: string, userId: string, email: string, body: any, startedAt: number) {
  const serviceKey = serviceRoleKey();
  if (!admin || !serviceKey) return json(responseEnvelope("failed", ["admin_secret_not_configured"], false, startedAt), 503);
  const { data: watchlist, error: watchlistError } = await admin.from("watchlists").select("id,symbols,is_active,paused").eq("user_id", userId).eq("is_active", true).maybeSingle();
  if (watchlistError || !watchlist?.is_active || watchlist.paused || !Array.isArray(watchlist.symbols) || !watchlist.symbols.length) return json(responseEnvelope("failed", ["watchlist_unavailable"], false, startedAt), 400);
  const reportId = String(body?.run_id || "").trim();
  if (!reportId) return json(responseEnvelope("failed", ["report_id_required"], false, startedAt), 400);
  const { data: existingRun, error: runError } = await admin.from("briefing_runs").select("id,status,delivery_status,output").eq("id", reportId).eq("user_id", userId).maybeSingle();
  if (runError) return json(responseEnvelope("failed", ["report_lookup_failed"], false, startedAt), 500);
  if (!existingRun) return json(responseEnvelope("failed", ["report_not_found"], false, startedAt), 404);
  if (existingRun?.delivery_status === "accepted") return json({ ...responseEnvelope("sent", ["report_already_sent"], false, startedAt), sent: true, run_id: existingRun.id, recipient_email: email });
  if (existingRun.status === "held_for_review") return json({ ...responseEnvelope("held", ["review_required_before_email"], false, startedAt), run_id: existingRun.id, recipient_email: email });
  if (existingRun.status !== "completed") return json(responseEnvelope("failed", ["report_not_ready"], false, startedAt), 409);
  const stored = existingRun.output || {};
  const result = {
    run_id: existingRun.id,
    report_scope: stored.report_scope || (body?.report_scope === "previous_close" ? "previous_close" : "live"),
    market_evidence: Array.isArray(stored.market_evidence) ? stored.market_evidence : [],
    context_evidence: Array.isArray(stored.context_evidence) ? stored.context_evidence : [],
    briefing: Array.isArray(stored.briefing) ? stored.briefing : (Array.isArray(stored?.briefing?.briefing) ? stored.briefing.briefing : []),
  };
  if (!result.market_evidence.length || !result.briefing.length) return json(responseEnvelope("failed", ["report_not_email_ready"], false, startedAt), 409);
  try {
    const delivery = await sendResendEmail(email, reportEmailContent(result, { timezone: String(body?.timezone || "America/Los_Angeles") }));
    await admin.from("briefing_runs").update({ delivery_status: "accepted" }).eq("id", result.run_id).eq("user_id", userId);
    return json({ ...responseEnvelope("sent", ["report_email_accepted"], false, startedAt), sent: true, run_id: result.run_id, recipient_email: email, delivery });
  } catch (error) {
    const reason = String(error instanceof Error ? error.message : "email_delivery_failed").slice(0, 500);
    return json(responseEnvelope("failed", [reason], false, startedAt), 502);
  }
}

function cronSecretMatches(req: Request) {
  const expected = Deno.env.get("STOCKBRIEF_CRON_SECRET");
  return Boolean(expected && req.headers.get("X-StockBrief-Cron-Secret") === expected);
}

function localScheduleParts(timezone: string, date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    weekday: "short",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);
  return Object.fromEntries(parts.filter((part) => part.type !== "literal").map((part) => [part.type, part.value]));
}

function isMarketCloseWindow(schedule: any, date = new Date()) {
  try {
    const parts = localScheduleParts(String(schedule?.timezone || "America/Los_Angeles"), date);
    const weekday = String(parts.weekday || "");
    const hour = Number(parts.hour);
    const minute = Number(parts.minute);
    return ["Mon", "Tue", "Wed", "Thu", "Fri"].includes(weekday) && hour === 13 && minute >= 0 && minute < 15;
  } catch {
    return false;
  }
}

function localDateKey(schedule: any, date = new Date()) {
  const parts = localScheduleParts(String(schedule?.timezone || "America/Los_Angeles"), date);
  return `${parts.year}-${parts.month}-${parts.day}`;
}

async function callOpenAI(model: string, apiKey: string, instructions: string, input: string, schema = outputSchema, name = "stockbrief_output") {
  const response = await fetch(OPENAI_API_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      store: false,
      instructions,
      input,
      reasoning: { effort: "low" },
       text: { format: { type: "json_schema", name, strict: true, schema } },
    }),
  });
  const responseBody = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`openai_${response.status}`);
  const usage = { model, input_tokens: Number(responseBody?.usage?.input_tokens || 0), output_tokens: Number(responseBody?.usage?.output_tokens || 0) };
  const text = extractOutputText(responseBody);
  let output: any;
  try {
    output = JSON.parse(text);
  } catch {
    throw new Error("model_invalid_json");
  }
  if (containsProhibitedAdvice({ overall_note: output.overall_note, briefing: output.briefing })) throw new Error("policy_validation_failed");
  return { output, usage };
}

async function rewriteContributingFactors(apiKey: string, symbol: string, evidence: any[]) {
  const supplied = (Array.isArray(evidence) ? evidence : []).filter((item) => item?.source_url && (item?.claim || item?.summary)).slice(0, MAX_CONTEXT_ITEMS);
  if (!supplied.length) return [];
  const instructions = [
    "Rewrite supplied news evidence into concise, neutral possible contributing factors for StockBrief.",
    "Use your own wording; do not copy or lightly repeat the headline.",
    "Do not claim that an article caused the price movement. Say it may provide context.",
    "Use only supplied evidence. Preserve each source_url exactly and do not invent details or timestamps.",
    "Return an empty list when an item is not relevant enough to phrase safely.",
  ].join(" ");
  const input = JSON.stringify({ symbol, evidence: supplied });
  const { output } = await callOpenAI(MODEL, apiKey, instructions, input, factorOutputSchema, "stockbrief_factor_rewrite");
  const allowed = new Map(supplied.map((item) => [String(item.source_url), item]));
  return (Array.isArray(output?.factors) ? output.factors : []).map((factor: any) => {
    const source = allowed.get(String(factor?.source_url || ""));
    if (!source || !String(factor?.summary || "").trim()) return null;
    return {
      summary: String(factor.summary).trim(),
      source_url: String(source.source_url),
      published_at: source.published_at || String(factor.published_at || ""),
      confidence: factor.confidence === "strong" ? "strong" : "possible",
    };
  }).filter((factor: any) => factor && factor.summary.toLowerCase() !== String(allowed.get(factor.source_url)?.claim || "").trim().toLowerCase()).slice(0, 3);
}

function normalizedText(value: unknown) {
  return String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

async function ensureDistinctFactorWording(output: any, contextEvidence: ContextEvidence[], apiKey: string) {
  for (const item of Array.isArray(output?.briefing) ? output.briefing : []) {
    const context = contextEvidence.filter((evidence) => evidence.symbol === item.symbol).slice(0, MAX_CONTEXT_ITEMS);
    const duplicate = (Array.isArray(item.contributing_factors) ? item.contributing_factors : []).some((factor: any) => {
      const source = context.find((evidence) => evidence.source_url === factor?.source_url);
      return source && normalizedText(factor.summary) === normalizedText(source.claim);
    });
    if (!duplicate) continue;
    let rewritten: any[] = [];
    try { rewritten = await rewriteContributingFactors(apiKey, item.symbol, context); } catch { /* Use the safe wording below. */ }
    item.contributing_factors = rewritten.length ? rewritten : factorsFromReviewEvidence(context, item.symbol);
  }
}

async function processDueSchedules(admin: any, supabaseUrl: string, startedAt: number) {
  const { data: schedules, error } = await admin.from("report_schedules").select("id,user_id,watchlist_id,recipient_email,report_scope,timezone,status,last_sent_at,last_attempt_at,last_delivery_status,watchlists(id,symbols,is_active,paused)").eq("status", "active").limit(100);
  if (error) return json({ ...responseEnvelope("failed", ["schedule_lookup_failed"], false, startedAt), error: error.message }, 500);
  const serviceKey = serviceRoleKey();
  if (!serviceKey) return json({ ...responseEnvelope("failed", ["admin_secret_not_configured"], false, startedAt) }, 503);
  const results: any[] = [];
  for (const schedule of schedules || []) {
    if (!isMarketCloseWindow(schedule)) { results.push({ id: schedule.id, status: "not_due" }); continue; }
    const watchlist = Array.isArray(schedule.watchlists) ? schedule.watchlists[0] : schedule.watchlists;
    const symbols = Array.isArray(watchlist?.symbols) ? watchlist.symbols : [];
    if (!watchlist?.is_active || watchlist?.paused || !symbols.length) {
      await admin.from("report_schedules").update({ last_attempt_at: new Date().toISOString(), last_delivery_status: "failed", last_error: "watchlist_unavailable" }).eq("id", schedule.id);
      results.push({ id: schedule.id, status: "failed", reason: "watchlist_unavailable" });
      continue;
    }
    const scheduleDate = localDateKey(schedule);
    if (schedule.last_sent_at && localDateKey(schedule, new Date(schedule.last_sent_at)) === scheduleDate) { results.push({ id: schedule.id, status: "already_sent" }); continue; }
    if (schedule.last_delivery_status === "processing" && schedule.last_attempt_at && Date.now() - new Date(schedule.last_attempt_at).getTime() < 10 * 60 * 1000) { results.push({ id: schedule.id, status: "in_progress" }); continue; }
    const attemptKey = schedule.last_attempt_at ? new Date(schedule.last_attempt_at).getTime() : Date.now();
    const idempotencyKey = `SB-SCHEDULE-${schedule.id}-${scheduleDate}-${attemptKey}`;
    const { data: existingRun } = await admin.from("briefing_runs").select("id,status,delivery_status").eq("user_id", schedule.user_id).eq("idempotency_key", idempotencyKey).maybeSingle();
    if (existingRun?.delivery_status === "accepted") { results.push({ id: schedule.id, status: "already_sent", run_id: existingRun.id }); continue; }
    await admin.from("report_schedules").update({ last_attempt_at: new Date().toISOString(), last_delivery_status: "processing", last_error: null }).eq("id", schedule.id);
    try {
      const response = await fetch(`${supabaseUrl}/functions/v1/run-stockbrief`, {
        method: "POST",
        headers: { Authorization: `Bearer ${serviceKey}`, "X-StockBrief-Cron-Secret": Deno.env.get("STOCKBRIEF_CRON_SECRET") || "", "Content-Type": "application/json" },
        body: JSON.stringify({ action: "briefing", internal_schedule: true, internal_user_id: schedule.user_id, internal_user_email: schedule.recipient_email, symbols, report_scope: schedule.report_scope === "previous_close" ? "previous_close" : "live", idempotency_key: idempotencyKey }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || result?.status === "failed" || result?.status === "held_for_review" || result?.error) {
        const reason = result?.status === "held_for_review" ? "review_required_before_email" : String(result?.error || result?.reasons?.[0] || `briefing_${response.status}`).slice(0, 500);
        await admin.from("report_schedules").update({ last_delivery_status: result?.status === "held_for_review" ? "held_for_review" : "failed", last_error: reason }).eq("id", schedule.id);
        results.push({ id: schedule.id, status: result?.status === "held_for_review" ? "held_for_review" : "failed", reason, run_id: result?.run_id || null });
        continue;
      }
      const content = reportEmailContent(result, schedule);
      const delivery = await sendResendEmail(schedule.recipient_email, content);
      await admin.from("report_schedules").update({ last_sent_at: new Date().toISOString(), last_delivery_status: delivery.status, provider_message_id: delivery.message_id, last_run_id: result.run_id, last_error: null }).eq("id", schedule.id);
      await admin.from("briefing_runs").update({ delivery_status: "accepted" }).eq("id", result.run_id).eq("user_id", schedule.user_id);
      results.push({ id: schedule.id, status: "accepted", provider: delivery.provider, message_id: delivery.message_id, run_id: result.run_id });
    } catch (scheduleError) {
      const reason = String(scheduleError instanceof Error ? scheduleError.message : "schedule_delivery_failed").slice(0, 500);
      await admin.from("report_schedules").update({ last_delivery_status: "failed", last_error: reason }).eq("id", schedule.id);
      results.push({ id: schedule.id, status: "failed", reason });
    }
  }
  return json({ ...responseEnvelope("processed", ["schedule_processor_completed"], false, startedAt), processed: results });
}

const outputSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    overall_note: { type: "string" },
    briefing: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          symbol: { type: "string" },
          movement: { type: "string" },
          explanation: { type: "string" },
          contributing_factors: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              properties: {
                summary: { type: "string" },
                source_url: { type: "string" },
                published_at: { type: "string" },
                confidence: { type: "string", enum: ["possible", "strong"] },
              },
              required: ["summary", "source_url", "published_at", "confidence"],
            },
          },
          suggestions: { type: "array", items: { type: "string" } },
          citations: { type: "array", items: { type: "string" } },
          limitations: { type: "array", items: { type: "string" } },
          support_status: { type: "string", enum: ["supported", "held_for_review"] },
          review_required: { type: "boolean" },
          review_reason: { type: "string" },
          evidence_quality: { type: "string", enum: ["strong", "mixed", "weak", "missing"] },
        },
        required: ["symbol", "movement", "explanation", "contributing_factors", "suggestions", "citations", "limitations", "support_status", "review_required", "review_reason", "evidence_quality"],
      },
    },
  },
  required: ["overall_note", "briefing"],
};

const factorOutputSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    factors: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          summary: { type: "string" },
          source_url: { type: "string" },
          published_at: { type: "string" },
          confidence: { type: "string", enum: ["possible", "strong"] },
        },
        required: ["summary", "source_url", "published_at", "confidence"],
      },
    },
  },
  required: ["factors"],
};

async function main(req: Request) {
  const startedAt = Date.now();
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method === "GET") return json({ ok: true, ready: Boolean(Deno.env.get("SUPABASE_URL")), message: "StockBrief controller ready", statuses: ["approved", "held", "paused", "duplicate", "failed"] });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  let body: any;
  try { body = await req.json(); } catch { return json({ error: "invalid_json" }, 400); }

  const action = String(body?.action || "briefing");
  const admin = supabaseUrl ? createAdminClient(supabaseUrl) : null;
  if (action === "symbol_search") {
    const query = String(body?.query || "").trim().slice(0, 40);
    if (query.length < 2) return json({ ...responseEnvelope("approved", ["symbol_search_query_too_short"], false, startedAt), symbols: [] });
    const finnhubKey = Deno.env.get("FINNHUB_API_KEY");
    if (!finnhubKey) return json({ error: "symbol_search_unavailable" }, 503);
    try {
      const symbols = await searchFinnhubSymbols(query, finnhubKey);
      return json({ ...responseEnvelope("approved", ["symbol_search_completed"], false, startedAt), symbols });
    } catch {
      return json({ error: "symbol_search_unavailable" }, 503);
    }
  }
  if (action === "process_due_schedules") {
    if (!cronSecretMatches(req)) return json({ error: "scheduler_authentication_required" }, 401);
    if (!supabaseUrl || !admin) return json({ error: "admin_secret_not_configured" }, 503);
    return processDueSchedules(admin, supabaseUrl, startedAt);
  }

  const authHeader = req.headers.get("Authorization");
  if (!authHeader?.startsWith("Bearer ")) return json({ error: "authentication_required" }, 401);
  const supabaseKey = Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  if (!supabaseUrl || !supabaseKey) return json({ error: "supabase_not_configured" }, 503);

  const internalSchedule = action === "briefing" && body?.internal_schedule === true && cronSecretMatches(req);
  const supabase = internalSchedule ? admin : createClient(supabaseUrl, supabaseKey, { global: { headers: { Authorization: authHeader } } });
  if (!supabase) return json({ error: "admin_secret_not_configured" }, 503);
  const authResult = internalSchedule ? { data: { user: { id: String(body?.internal_user_id || ""), email: String(body?.internal_user_email || "") } } } : await supabase.auth.getUser();
  const userData: any = authResult.data;
  if (!userData?.user?.id) return json({ error: "invalid_session" }, 401);
  if (internalSchedule && !isEmail(String(userData.user.email || ""))) return json({ error: "internal_recipient_email_invalid" }, 400);

  const symbols = Array.isArray(body?.symbols) ? body.symbols.map((symbol: unknown) => String(symbol).trim().toUpperCase()).filter(Boolean) : [];
  const reportScope = body?.report_scope === "previous_close" ? "previous_close" : "live";
  let marketEvidence: Evidence[] = Array.isArray(body?.market_evidence) ? body.market_evidence : [];
  let contextEvidence: ContextEvidence[] = Array.isArray(body?.context_evidence) ? body.context_evidence : [];
  const idempotencyKey = String(body?.idempotency_key || req.headers.get("Idempotency-Key") || "").trim();
  const dryRun = body?.dry_run === true;
  const requestedModel = String(body?.model || MODEL);

  if (!ALLOWED_MODELS.has(requestedModel) || (!dryRun && requestedModel !== MODEL)) return json(responseEnvelope("failed", [`model_not_allowed:${requestedModel}`], dryRun, startedAt), 400);

  if (action !== "briefing") {
    if (action === "schedule_report") {
      const email = String(userData.user.email || "").trim();
      if (!isEmail(email)) return json(responseEnvelope("failed", ["email_required_for_scheduling"], dryRun, startedAt), 403);
      if (dryRun) return json({ ...responseEnvelope("scheduled", ["dry_run_no_write"], true, startedAt), scheduled: false, recipient_email: email });
      let watchlistId = body?.watchlist_id || null;
      if (!watchlistId) {
        const { data: watchlist } = await supabase.from("watchlists").select("id").eq("user_id", userData.user.id).eq("is_active", true).maybeSingle();
        watchlistId = watchlist?.id || null;
      }
      if (!watchlistId) return json(responseEnvelope("failed", ["watchlist_required_for_scheduling"], dryRun, startedAt), 400);
      const schedulePayload = {
        user_id: userData.user.id,
        watchlist_id: watchlistId,
        recipient_email: email,
        schedule_kind: "market_close",
        report_scope: reportScope,
        timezone: String(body?.timezone || "America/Los_Angeles"),
        status: "active",
        updated_at: new Date().toISOString(),
      };
      const { data: existingSchedule } = await supabase.from("report_schedules").select("id").eq("user_id", userData.user.id).eq("status", "active").maybeSingle();
      const scheduleRequest = existingSchedule?.id
        ? supabase.from("report_schedules").update(schedulePayload).eq("id", existingSchedule.id)
        : supabase.from("report_schedules").insert(schedulePayload);
      const { data, error } = await scheduleRequest.select("id,recipient_email,schedule_kind,report_scope,timezone,status").single();
      if (error) return json(responseEnvelope("failed", ["schedule_save_failed"], dryRun, startedAt), 500);
      const providerReady = Boolean(Deno.env.get("RESEND_API_KEY") && Deno.env.get("RESEND_FROM_EMAIL") && Deno.env.get("STOCKBRIEF_CRON_SECRET"));
      return json({ ...responseEnvelope("scheduled", ["market_close_schedule_saved", providerReady ? "provider_configured_cron_setup_required" : "email_provider_required_for_delivery"], dryRun, startedAt), scheduled: true, schedule: data });
    }
    if (action === "send_report_now") {
      const email = String(userData.user.email || "").trim();
      if (!isEmail(email)) return json(responseEnvelope("failed", ["email_required_for_scheduling"], dryRun, startedAt), 403);
      if (dryRun) return json({ ...responseEnvelope("sent", ["dry_run_no_write"], true, startedAt), sent: false, recipient_email: email });
      return sendImmediateReport(admin, supabaseUrl, userData.user.id, email, body, startedAt);
    }
    if (!admin) return json(responseEnvelope("failed", ["admin_secret_not_configured"], dryRun, startedAt), 503);
    const reviewer = await isReviewer(admin, userData.user.id);
    if (action === "run_status") {
      const runId = String(body?.run_id || "").trim();
      if (!runId) return json(responseEnvelope("failed", ["run_id_required"], dryRun, startedAt), 400);
      const { data: run, error: runError } = await admin.from("briefing_runs").select("id,user_id,status,delivery_status,output,created_at,completed_at").eq("id", runId).maybeSingle();
      if (runError) return json(responseEnvelope("failed", ["run_status_lookup_failed"], dryRun, startedAt), 500);
      if (!run) return json(responseEnvelope("failed", ["run_not_found"], dryRun, startedAt), 404);
      if (run.user_id !== userData.user.id && !reviewer) return json(responseEnvelope("failed", ["run_access_denied"], dryRun, startedAt), 403);
      const { data: packets, error: packetError } = await admin.from("review_packets").select("id,run_id,user_id,symbol,question,evidence,exception_type,evidence_quality,proposed_wording,decision,edited_wording,created_at,decided_at").eq("run_id", run.id).order("created_at", { ascending: true });
      if (packetError) return json(responseEnvelope("failed", ["run_packets_lookup_failed"], dryRun, startedAt), 500);
      const output = run.output || {};
      return json({ ...responseEnvelope(run.status === "completed" ? "approved" : run.status === "held_for_review" ? "held" : "failed", ["run_status_loaded"], dryRun, startedAt), run_id: run.id, run_status: run.status, delivery_status: run.delivery_status, created_at: run.created_at, completed_at: run.completed_at, report_scope: output.report_scope || "live", output, review_packets: packets || [] });
    }
    if (action === "reviewer_status") {
      if (!reviewer) return json({ ...responseEnvelope("held", ["reviewer_access_not_enabled"], dryRun, startedAt), is_reviewer: false }, 200);
      const { data: reviewerRow } = await admin.from("reviewers").select("display_name,role,is_active").eq("user_id", userData.user.id).maybeSingle();
      return json({ ...responseEnvelope("approved", ["reviewer_access_enabled"], dryRun, startedAt), is_reviewer: true, display_name: reviewerRow?.display_name || "Designated reviewer", role: reviewerRow?.role || "alternate" });
    }
    if (action === "review_queue") {
      if (!reviewer) return json(responseEnvelope("failed", ["reviewer_required"], dryRun, startedAt), 403);
      const { data, error } = await admin.from("review_packets").select("id,run_id,user_id,symbol,question,evidence,exception_type,evidence_quality,proposed_wording,decision,created_at").in("decision", ["pending", "needs_more_evidence"]).order("created_at", { ascending: true }).limit(100);
      if (error) return json(responseEnvelope("failed", ["review_queue_failed"], dryRun, startedAt), 500);
      return json({ ...responseEnvelope("held", ["review_queue_loaded"], dryRun, startedAt), packets: data || [] });
    }
    if (action === "set_pause") {
      if (!reviewer) return json(responseEnvelope("failed", ["reviewer_required"], dryRun, startedAt), 403);
      const paused = body?.paused === true;
      const reason = String(body?.reason || "Reviewer changed the global pause switch.").slice(0, 500);
      const { error } = await admin.from("agent_settings").upsert({ key: "paused", label: "Stop all new StockBrief runs", kind: "boolean", value: paused, reason, changed_by: userData.user.id, changed_at: new Date().toISOString() });
      if (error) return json(responseEnvelope("failed", ["pause_update_failed"], dryRun, startedAt), 500);
      return json({ ...responseEnvelope(paused ? "paused" : "approved", [paused ? "global_pause_enabled" : "global_pause_disabled"], dryRun, startedAt), paused });
    }
    if (action === "report_problem") {
      const note = String(body?.note || "").trim().slice(0, 2000);
      if (!note) return json(responseEnvelope("failed", ["problem_note_required"], dryRun, startedAt), 400);
      if (dryRun) return json({ ...responseEnvelope("approved", ["dry_run_no_write"], true, startedAt), report_saved: false });
      const { data, error } = await supabase.from("problem_reports").insert({ run_id: body?.run_id || null, user_id: userData.user.id, note }).select("id,created_at").single();
      if (error) return json(responseEnvelope("failed", ["problem_report_failed"], dryRun, startedAt), 500);
      return json({ ...responseEnvelope("approved", ["problem_report_saved"], dryRun, startedAt), report: data });
    }
    if (action === "review_decision") {
      if (!reviewer) return json(responseEnvelope("failed", ["reviewer_required"], dryRun, startedAt), 403);
      const packetId = String(body?.packet_id || "");
      const decision = String(body?.decision || "");
      const editedWording = String(body?.edited_wording || "").trim().slice(0, 2000);
      const decisionNote = String(body?.decision_note || "").trim().slice(0, 2000);
      if (!packetId || !["approved", "edited", "rejected", "needs_more_evidence"].includes(decision)) return json(responseEnvelope("failed", ["invalid_review_decision"], dryRun, startedAt), 400);
      if (decision === "edited" && !editedWording) return json(responseEnvelope("failed", ["edited_wording_required"], dryRun, startedAt), 400);
      if (dryRun) return json({ ...responseEnvelope(decision === "approved" ? "approved" : "held", ["dry_run_no_write"], true, startedAt), packet_id: packetId, decision });
      const { data: packet, error: packetError } = await admin.from("review_packets").select("id,run_id,user_id,symbol,decision,question,evidence,exception_type,evidence_quality,proposed_wording").eq("id", packetId).maybeSingle();
      if (packetError || !packet) return json(responseEnvelope("failed", ["review_packet_not_found"], dryRun, startedAt), 404);
      if (!["pending", "needs_more_evidence"].includes(packet.decision)) return json(responseEnvelope("duplicate", ["review_already_decided"], dryRun, startedAt), 409);
      const now = new Date().toISOString();
      const { error: decisionError } = await admin.from("review_packets").update({ decision, decided_by: userData.user.id, decided_at: now, decision_note: decisionNote || null, edited_wording: editedWording || null }).eq("id", packetId).in("decision", ["pending", "needs_more_evidence"]);
      if (decisionError) return json(responseEnvelope("failed", ["review_decision_failed"], dryRun, startedAt), 500);
      const { data: run, error: runFetchError } = await admin.from("briefing_runs").select("id,output").eq("id", packet.run_id).eq("user_id", packet.user_id).maybeSingle();
      if (runFetchError || !run) return json(responseEnvelope("failed", ["review_run_not_found"], dryRun, startedAt), 404);
      const output = run.output || {};
      const reviewedItem = Array.isArray(output.briefing) ? output.briefing.find((item: any) => item.symbol === packet.symbol) : null;
      if (reviewedItem && decision !== "needs_more_evidence") {
        reviewedItem.review_required = false;
        reviewedItem.support_status = "supported";
        reviewedItem.review_reason = "";
        if (decision !== "rejected" && (!Array.isArray(reviewedItem.contributing_factors) || !reviewedItem.contributing_factors.length)) {
          let rewrittenFactors: any[] = [];
          const openaiKey = Deno.env.get("OPENAI_API_KEY");
          if (openaiKey) {
            try { rewrittenFactors = await rewriteContributingFactors(openaiKey, packet.symbol, packet.evidence); } catch { /* Use the neutral evidence fallback below. */ }
          }
          reviewedItem.contributing_factors = rewrittenFactors.length ? rewrittenFactors : factorsFromReviewEvidence(packet.evidence, packet.symbol);
        }
        if (decision === "edited") reviewedItem.explanation = editedWording;
        if (decision === "rejected") {
          reviewedItem.explanation = "The market movement is visible, but the available coverage was not strong enough to include a specific contributing factor.";
          reviewedItem.contributing_factors = [];
        }
        reviewedItem.limitations = Array.isArray(reviewedItem.limitations) ? reviewedItem.limitations : [];
        reviewedItem.limitations.push(decision === "rejected" ? "A reviewer removed the proposed contributing factor." : "A reviewer checked the contributing-factor wording.");
      }
      const { count: pendingCount } = await admin.from("review_packets").select("id", { count: "exact", head: true }).eq("run_id", packet.run_id).in("decision", ["pending", "needs_more_evidence"]);
      const runStatus = pendingCount ? "held_for_review" : "completed";
      const { error: runError } = await admin.from("briefing_runs").update({ status: runStatus, error_code: decision === "rejected" ? "review_factor_removed" : null, output, completed_at: pendingCount ? null : now }).eq("id", packet.run_id).eq("user_id", packet.user_id);
      if (runError) return json(responseEnvelope("failed", ["run_review_status_failed"], dryRun, startedAt), 500);
      const { data: existingLesson } = await admin.from("lessons").select("id").eq("source_run_id", packet.run_id).eq("outcome", decision).maybeSingle();
      if (!existingLesson) {
        const lesson = decision === "approved" || decision === "edited" ? "Use same-day, source-backed factors only with qualified wording." : "Do not include this factor without stronger same-day evidence.";
        const { error: lessonError } = await admin.from("lessons").insert({ user_id: packet.user_id, topic: packet.symbol, lesson, outcome: decision, source_run_id: packet.run_id, is_active: true });
        if (lessonError) return json(responseEnvelope("failed", ["lesson_record_failed"], dryRun, startedAt), 500);
      }
      return json({ ...responseEnvelope(pendingCount ? "held" : "approved", [`review_${decision}`], dryRun, startedAt), packet_id: packetId, decision, run_id: packet.run_id, briefing: output.briefing || [] });
    }
    return json(responseEnvelope("failed", ["unknown_action"], dryRun, startedAt), 400);
  }

  const settings = await loadSettings(admin);
  if (settings.paused) return json(responseEnvelope("paused", ["global_pause_enabled"], dryRun, startedAt), 423);

  if (symbols.length < 1 || symbols.length > settings.max_symbols || symbols.some((symbol) => !validSymbol(symbol))) return json({ ...responseEnvelope("failed", [`invalid_symbols:1-${settings.max_symbols}`], dryRun, startedAt), error: "invalid_symbols", message: `Provide between 1 and ${settings.max_symbols} valid symbols.` }, 400);
  if (!idempotencyKey || idempotencyKey.length > 100) return json({ error: "idempotency_key_required" }, 400);
  if (marketEvidence.some((item) => !symbols.includes(item.symbol))) return json({ error: "evidence_symbol_mismatch" }, 400);
  const lessons = dryRun ? [] : await loadRelevantLessons(admin, userData.user.id, symbols);

  const finnhubKey = Deno.env.get("FINNHUB_API_KEY");
  if (!marketEvidence.length) {
    if (!finnhubKey) return json({ error: "market_data_not_configured", message: "FINNHUB_API_KEY is not configured in Supabase Secrets." }, 503);
    try {
      const recovered = await retrieveFinnhubEvidence(symbols, finnhubKey, reportScope);
      marketEvidence = recovered.marketEvidence;
      contextEvidence = contextEvidence.length ? contextEvidence : recovered.contextEvidence;
    } catch (error) {
      return json({ error: "market_data_unavailable", message: error instanceof Error ? error.message : "Finnhub did not return usable evidence." }, 502);
    }
  }

  const openaiKey = Deno.env.get("OPENAI_API_KEY");
  if (!openaiKey) return json({ error: "model_not_configured", message: "OPENAI_API_KEY is not configured in Supabase Secrets." }, 503);

  const { data: existing } = await supabase.from("briefing_runs").select("id,status,output").eq("user_id", userData.user.id).eq("idempotency_key", idempotencyKey).maybeSingle();
  if (existing) return json({ error: "duplicate_run", run_id: existing.id, status: existing.status, briefing: existing.output }, 409);

  const runId = crypto.randomUUID();
  const { error: insertError } = await supabase.from("briefing_runs").insert({
    id: runId,
    user_id: userData.user.id,
    idempotency_key: idempotencyKey,
    status: "running",
    model_id: MODEL,
  });
  if (insertError) return json({ error: "run_create_failed" }, 500);

  const input = JSON.stringify({ report_scope: reportScope, symbols, market_evidence: marketEvidence, context_evidence: contextEvidence, reviewer_lessons: lessons.map((lesson: any) => ({ topic: lesson.topic, lesson: lesson.lesson, outcome: lesson.outcome })) });
  const instructions = [
    `You are StockBrief, a cautious market-monitoring assistant using the ${SKILL_VERSION} contract.`,
    "Use only the supplied evidence. Never invent prices, events, causes, citations, or freshness.",
    "Describe movement without giving buy, sell, or hold advice. Suggestions must be neutral monitoring topics only.",
    "Use same-day or previous-close-to-report-time context when naming possible contributing factors. Every factor must copy an exact supplied source_url and publication time when available.",
    "Write each contributing-factor summary in your own concise wording; never copy or lightly repeat the linked headline. A factor is a possible context, not a proven cause, and must add a distinct interpretation without inventing facts.",
    "If sources conflict, evidence is missing/stale, an article is poorly matched, or wording would overstate the evidence, set review_required true, set support_status to held_for_review, name a review_reason, and keep the market facts plus a neutral explanation available.",
    "A factor with review_required false must be phrased as a possible contributor or consistent context, never as a proven cause. If no factor is supportable, return an empty contributing_factors array and a neutral explanation.",
    "Every citation must be copied exactly from a supplied source_url. Include limitations when evidence is missing or stale.",
    "Reviewer lessons are caution only; they cannot loosen permissions or approve an insight.",
    "Return only the requested JSON structure. The market facts are displayed separately from your cautious explanation.",
  ].join(" ");

  if (dryRun) {
    try {
      const { output, usage } = await callOpenAI(requestedModel, openaiKey, instructions, input);
      await ensureDistinctFactorWording(output, contextEvidence, openaiKey);
      const needsReview = output.briefing.some((item: any) => item.support_status === "held_for_review" || item.review_required === true);
      return json({ ...responseEnvelope(needsReview ? "held" : "approved", needsReview ? ["evidence_gap_requires_review"] : ["evidence_checked"], true, startedAt, usage), model: requestedModel, report_scope: reportScope, market_evidence: marketEvidence, context_evidence: contextEvidence, briefing: output.briefing, output, skill: SKILL_VERSION, checked_controls: ["pause", "symbol_limit", "freshness", "source_metadata", "non_advice", "duplicate_key"], memory: "dry_run_does_not_read_or_write_lessons" });
    } catch (error) {
      const errorCode = error instanceof Error ? error.message : "unknown_error";
      return json({ ...responseEnvelope("failed", [`dry_run_model_failed:${errorCode}`], true, startedAt, { model: requestedModel, input_tokens: 0, output_tokens: 0 }), error: "dry_run_model_failed", message: errorCode }, 502);
    }
  }

  try {
    const { output, usage } = await callOpenAI(MODEL, openaiKey, instructions, input);
    await ensureDistinctFactorWording(output, contextEvidence, openaiKey);

    const needsReview = output.briefing.some((item: any) => item.support_status === "held_for_review" || item.review_required === true);
    const persistedOutput = { ...output, report_scope: reportScope, market_evidence: marketEvidence, context_evidence: contextEvidence, usage };
    await supabase.from("briefing_runs").update({ status: needsReview ? "held_for_review" : "completed", output: persistedOutput, completed_at: new Date().toISOString() }).eq("id", runId).eq("user_id", userData.user.id);
    if (needsReview) {
      const packets = output.briefing.filter((item: any) => item.support_status === "held_for_review" || item.review_required === true).map((item: any) => reviewPacketFor(item, runId, userData.user.id, contextEvidence));
      if (packets.length) {
        const { data: savedPackets, error: packetError } = await supabase.from("review_packets").insert(packets).select("id,symbol,decision,question,evidence,exception_type,evidence_quality,proposed_wording");
        if (packetError) throw new Error("review_packet_create_failed");
        return json({ run_id: runId, model: MODEL, status: "held_for_review", report_scope: reportScope, market_evidence: marketEvidence, context_evidence: contextEvidence, briefing: output.briefing, review_packets: savedPackets, skill: SKILL_VERSION, checked_controls: ["pause", "symbol_limit", "freshness", "source_metadata", "non_advice", "duplicate_key"], memory: lessons.map((lesson: any) => lesson.lesson), elapsed_ms: Date.now() - startedAt, usage });
      }
    }
    return json({ run_id: runId, model: MODEL, status: needsReview ? "held_for_review" : "completed", report_scope: reportScope, market_evidence: marketEvidence, context_evidence: contextEvidence, briefing: output.briefing, output: persistedOutput, skill: SKILL_VERSION, checked_controls: ["pause", "symbol_limit", "freshness", "source_metadata", "non_advice", "duplicate_key"], memory: lessons.map((lesson: any) => lesson.lesson), elapsed_ms: Date.now() - startedAt, usage });
  } catch (error) {
    const errorCode = error instanceof Error ? error.message : "unknown_error";
    if (/^openai_[45]\d\d$/.test(errorCode)) {
      const fallback = composeDryRun(symbols, marketEvidence, contextEvidence);
      const needsReview = fallback.briefing.some((item: any) => item.support_status === "held_for_review" || item.review_required === true);
      const fallbackReason = `model_fallback:${errorCode}`;
      const persistedFallback = { ...fallback, report_scope: reportScope, market_evidence: marketEvidence, context_evidence: contextEvidence, usage: { model: "deterministic-market-fallback", input_tokens: 0, output_tokens: 0 } };
      await supabase.from("briefing_runs").update({ status: needsReview ? "held_for_review" : "completed", error_code: fallbackReason, output: persistedFallback, completed_at: new Date().toISOString() }).eq("id", runId).eq("user_id", userData.user.id);
      let savedPackets: any[] = [];
      if (needsReview) {
        const packets = fallback.briefing.filter((item: any) => item.support_status === "held_for_review" || item.review_required === true).map((item: any) => reviewPacketFor(item, runId, userData.user.id, contextEvidence));
        const { data, error: packetError } = await supabase.from("review_packets").insert(packets).select("id,symbol,decision,question,evidence,exception_type,evidence_quality,proposed_wording");
        if (!packetError) savedPackets = data || [];
      }
      return json({ run_id: runId, model: "deterministic-market-fallback", status: needsReview ? "held_for_review" : "completed", report_scope: reportScope, market_evidence: marketEvidence, context_evidence: contextEvidence, briefing: fallback.briefing, review_packets: savedPackets, fallback: true, reasons: [fallbackReason], skill: SKILL_VERSION, checked_controls: ["pause", "symbol_limit", "freshness", "source_metadata", "non_advice", "duplicate_key"], memory: lessons.map((lesson: any) => lesson.lesson), elapsed_ms: Date.now() - startedAt, usage: { model: MODEL, input_tokens: 0, output_tokens: 0 } });
    }
    await supabase.from("briefing_runs").update({ status: "failed", error_code: errorCode, completed_at: new Date().toISOString() }).eq("id", runId).eq("user_id", userData.user.id);
    return json({ error: "briefing_failed", run_id: runId }, 502);
  }
}

Deno.serve(main);
