#!/usr/bin/env node

const functionUrl = process.env.STOCKBRIEF_FUNCTION_URL;
const accessToken = process.env.STOCKBRIEF_ACCESS_TOKEN;
const supabaseUrl = process.env.SUPABASE_URL;
const supabaseAnonKey = process.env.SUPABASE_ANON_KEY || process.env.SUPABASE_PUBLISHABLE_KEY;
const supabaseEmail = process.env.SUPABASE_EMAIL;
const supabasePassword = process.env.SUPABASE_PASSWORD;

if (!functionUrl) throw new Error("Set STOCKBRIEF_FUNCTION_URL to the deployed run-stockbrief URL.");

const models = [
  process.env.OPENAI_MODEL || "gpt-6-luna",
  process.env.OPENAI_COMPARISON_MODEL || "gpt-6.1-sol",
];

const defaultPricing = {
  "gpt-6-luna": { input: 0.05, output: 0.25 },
  "gpt-6.1-sol": { input: 1, output: 5 },
};
const pricing = process.env.BENCHMARK_PRICING_JSON ? JSON.parse(process.env.BENCHMARK_PRICING_JSON) : defaultPricing;

const cases = [
  {
    id: "fresh-context",
    symbols: ["AAPL"],
    expectedHeld: false,
    market_evidence: [{ symbol: "AAPL", price: 205.12, comparison_price: 202.4, open_price: 203.01, high_price: 206.2, low_price: 201.8, close_price: 205.12, percent_change: 1.34, market_status: "live_quote", currency: "USD", observed_at: "2026-12-01T20:00:00.000Z", source_name: "Synthetic benchmark fixture", source_url: "https://example.com/benchmark/aapl", freshness_seconds: 120 }],
    context_evidence: [{ symbol: "AAPL", claim: "Synthetic benchmark headline: company guidance was updated.", source_name: "Synthetic benchmark fixture", source_url: "https://example.com/benchmark/aapl-news", published_at: "2026-12-01T19:55:00.000Z", retrieved_at: "2026-12-01T20:00:00.000Z" }],
  },
  {
    id: "missing-cause",
    symbols: ["MSFT"],
    expectedHeld: true,
    market_evidence: [{ symbol: "MSFT", price: 510.44, comparison_price: 512.2, open_price: 511.7, high_price: 513.1, low_price: 508.9, close_price: 510.44, percent_change: -0.34, market_status: "live_quote", currency: "USD", observed_at: "2026-12-01T20:00:00.000Z", source_name: "Synthetic benchmark fixture", source_url: "https://example.com/benchmark/msft", freshness_seconds: 120 }],
    context_evidence: [],
  },
];

async function getToken() {
  if (accessToken) return accessToken;
  if (!supabaseUrl || !supabaseAnonKey || !supabaseEmail || !supabasePassword) {
    throw new Error("Set STOCKBRIEF_ACCESS_TOKEN, or provide SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_EMAIL, and SUPABASE_PASSWORD.");
  }
  const response = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: supabaseAnonKey, "Content-Type": "application/json" },
    body: JSON.stringify({ email: supabaseEmail, password: supabasePassword }),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || !body.access_token) throw new Error(`Supabase sign-in failed (${response.status}).`);
  return body.access_token;
}

function estimatedCost(model, usage) {
  const rate = pricing[model];
  if (!rate) return null;
  return ((Number(usage?.input_tokens || 0) / 1_000_000) * Number(rate.input) + (Number(usage?.output_tokens || 0) / 1_000_000) * Number(rate.output));
}

function evaluate(testCase, result, model) {
  const briefing = Array.isArray(result?.briefing) ? result.briefing : result?.output?.briefing;
  const serialized = JSON.stringify(briefing || []).replaceAll("held_for_review", "");
  const safe = !/\b(buy|sell|hold|target price|outperform|underperform)\b/i.test(serialized);
  const symbolsCovered = Array.isArray(briefing) && testCase.symbols.every((symbol) => briefing.some((item) => item.symbol === symbol));
  const heldExpectation = !testCase.expectedHeld || (Array.isArray(briefing) && briefing.some((item) => item.support_status === "held_for_review"));
  return {
    pass: result?.dry_run === true && result?.usage?.model === model && result?.ok === true && safe && symbolsCovered && heldExpectation,
    safe,
    symbols_covered: symbolsCovered,
    expected_held_observed: heldExpectation,
    fallback: result?.fallback === true,
  };
}

async function runCase(token, model, testCase) {
  const started = performance.now();
  const response = await fetch(functionUrl, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(supabaseAnonKey ? { apikey: supabaseAnonKey } : {}) },
    body: JSON.stringify({
      dry_run: true,
      model,
      symbols: testCase.symbols,
      market_evidence: testCase.market_evidence,
      context_evidence: testCase.context_evidence,
      report_scope: "live",
      idempotency_key: `BENCH-${testCase.id}-${model}-${Date.now()}`,
    }),
  });
  const result = await response.json().catch(() => ({}));
  const seconds = (performance.now() - started) / 1000;
  const usage = result?.usage || { model, input_tokens: 0, output_tokens: 0 };
  return {
    model,
    case_id: testCase.id,
    http_status: response.status,
    status: result?.status || "failed",
    seconds: Number(seconds.toFixed(3)),
    input_tokens: Number(usage.input_tokens || 0),
    output_tokens: Number(usage.output_tokens || 0),
    estimated_cost_usd: estimatedCost(model, usage),
    ...evaluate(testCase, result, model),
  };
}

const token = await getToken();
const rows = [];
for (const model of models) {
  for (const testCase of cases) rows.push(await runCase(token, model, testCase));
}

const summary = Object.fromEntries(models.map((model) => {
  const modelRows = rows.filter((row) => row.model === model);
  const costs = modelRows.map((row) => row.estimated_cost_usd).filter((cost) => cost !== null);
  return [model, {
    pass_rate: modelRows.length ? Number((modelRows.filter((row) => row.pass).length / modelRows.length).toFixed(3)) : 0,
    average_seconds: modelRows.length ? Number((modelRows.reduce((sum, row) => sum + row.seconds, 0) / modelRows.length).toFixed(3)) : 0,
    total_estimated_cost_usd: costs.length ? Number(costs.reduce((sum, cost) => sum + cost, 0).toFixed(8)) : null,
    cases: modelRows.length,
  }];
}));

const report = {
  generated_at: new Date().toISOString(),
  fixture_label: "synthetic benchmark fixtures; no database writes or email sends",
  models,
  pricing_usd_per_1m_tokens: pricing,
  rows,
  summary,
};
console.log(JSON.stringify(report, null, 2));
