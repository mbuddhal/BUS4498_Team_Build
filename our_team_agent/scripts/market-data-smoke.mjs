const symbols = process.argv.slice(2).map((value) => value.trim().toUpperCase()).filter(Boolean);
if (!symbols.length) symbols.push('AAPL');

const endpoint = 'https://query1.finance.yahoo.com/v8/finance/chart/';
const results = [];

for (const symbol of symbols.slice(0, 5)) {
  if (!/^[A-Z][A-Z0-9.\-]{0,9}$/.test(symbol)) {
    results.push({ symbol, status: 'rejected', reason: 'invalid_symbol' });
    continue;
  }
  const url = `${endpoint}${encodeURIComponent(symbol)}?range=5d&interval=1d&events=history`;
  try {
    const response = await fetch(url, { headers: { 'user-agent': 'StockBrief/1.0 classroom prototype' } });
    if (!response.ok) throw new Error(`provider_${response.status}`);
    const payload = await response.json();
    const result = payload?.chart?.result?.[0];
    const closes = (result?.indicators?.quote?.[0]?.close || []).filter(Number.isFinite);
    if (!closes.length) throw new Error('quote_missing');
    results.push({ symbol, status: 'ok', source: 'Yahoo Finance chart API', points: closes.length, latest_close: closes.at(-1) });
  } catch (error) {
    results.push({ symbol, status: 'error', reason: error.message });
  }
}

console.log(JSON.stringify({ checked_at: new Date().toISOString(), results }, null, 2));
