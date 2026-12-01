/*
 * StockBrief external tool adapter.
 * It reads public Yahoo Finance chart data in a bounded, read-only request.
 * Browser CORS or provider availability failures are returned as a named
 * unavailable result so the UI can use clearly labeled demo fixtures.
 */
window.StockBriefMarketTool = (() => {
  const endpoint = 'https://query1.finance.yahoo.com/v8/finance/chart/';
  const timeoutMs = 8000;

  function validSymbol(symbol) {
    return /^[A-Z][A-Z0-9.\-]{0,9}$/.test(symbol);
  }

  function quoteFromChart(symbol, payload) {
    const result = payload?.chart?.result?.[0];
    const timestamps = result?.timestamp || [];
    const quote = result?.indicators?.quote?.[0];
    const closes = (quote?.close || []).filter((value) => Number.isFinite(value));
    const current = closes.at(-1);
    const previous = closes.at(-2) ?? current;
    if (!result || !Number.isFinite(current) || !Number.isFinite(previous)) throw new Error('quote_missing');
    const percent = previous === 0 ? 0 : ((current - previous) / previous) * 100;
    const observedAt = timestamps.at(-1) ? new Date(timestamps.at(-1) * 1000).toISOString() : new Date().toISOString();
    return {
      symbol,
      price: Number(current.toFixed(4)),
      comparison_price: Number(previous.toFixed(4)),
      percent_change: Number(percent.toFixed(2)),
      market_status: result.meta?.marketState || 'unknown',
      currency: result.meta?.currency || 'USD',
      observed_at: observedAt,
      source_name: 'Yahoo Finance chart API',
      source_url: `${endpoint}${encodeURIComponent(symbol)}?range=5d&interval=1d&events=history`,
      freshness_seconds: Math.max(0, Math.round((Date.now() - new Date(observedAt).getTime()) / 1000)),
    };
  }

  async function fetchOne(symbol) {
    if (!validSymbol(symbol)) return { symbol, error: 'invalid_symbol' };
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(`${endpoint}${encodeURIComponent(symbol)}?range=5d&interval=1d&events=history`, {
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      if (!response.ok) throw new Error(`provider_${response.status}`);
      return { quote: quoteFromChart(symbol, await response.json()) };
    } catch (error) {
      return { symbol, error: error?.name === 'AbortError' ? 'timeout' : (error?.message || 'provider_unavailable') };
    } finally {
      clearTimeout(timer);
    }
  }

  async function fetchQuotes(symbols) {
    const results = await Promise.all(symbols.map(fetchOne));
    const quotes = results.filter((result) => result.quote).map((result) => result.quote);
    const failures = results.filter((result) => result.error).map(({ symbol, error }) => ({ symbol, error }));
    return {
      mode: quotes.length === symbols.length ? 'external' : (quotes.length ? 'partial_external' : 'unavailable'),
      quotes,
      failures,
      checked_at: new Date().toISOString(),
    };
  }

  return { fetchQuotes };
})();
