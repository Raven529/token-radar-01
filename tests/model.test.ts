import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildRadar, boardIssue } from '../lib/model.ts';

const protocol = (slug, overrides = {}) => ({ slug, name: slug, category: 'Dexs', chains: ['Ethereum'], tvl_usd: 100, change_7d: null, mcap_usd: null, listed_at: null, gecko_id: null, symbol: null, ...overrides });
test('uses the fitted model and reports held-out validation', () => {
  const peers = [1, 2, 3, 4].map((n) => protocol(`peer${n}`, { mcap_usd: n * 100 }));
  const snapshot = { as_of: '2024-01-01', source: 'fixture', floor_usd: 1, watchlist: ['a'], protocols: [...peers, protocol('a', { change_7d: 40, chains: ['Ethereum', 'Arbitrum'] }), protocol('b', { category: null })] };
  const { board, radar } = buildRadar(snapshot);
  assert.equal(board.length, 2);
  assert.equal(board.find(row => row.slug === 'a').model.growth_factor, Math.exp(-0.039497913493876574 * 40));
  assert.equal(board.find(row => row.slug === 'b').model.growth_factor, 1);
  assert.equal(radar.model.validation.fitted_median_abs_log_error, 1.3436869082911072);
  assert.ok(board.every(row => Math.abs(row.model.multiple - row.model.implied_raw / row.tvl_usd) < 1e-12));
  assert.equal(radar.model.validation.method, 'leave-one-out');
  assert.equal(radar.model.validation.n_peers, 128);
  assert.equal(boardIssue(board, snapshot), null);
});

test('board excludes tokenized protocols and screened product categories and names', () => {
  const excluded = [
    ...['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX'].map((category, i) => protocol(`category${i}`, { category })),
    ...['Alpha V2', 'Alpha v2.3', 'Alpha 2.3', 'Wrapped Alpha', 'Alpha STAKED', 'Alpha staking pool', 'Binance Alpha', 'Coinbase Alpha', 'Bybit Alpha', 'Kraken Alpha', 'Bitget Alpha', 'OKX Alpha', 'Bitfinex Alpha', 'Gemini Alpha'].map((name, i) => protocol(`name${i}`, { name })),
    protocol('gecko', { gecko_id: 'id' }), protocol('symbol', { symbol: 'SYM' }), protocol('mcap', { mcap_usd: 1 }),
  ];
  const included = [protocol('valid', { name: 'Unwrapped Alpha' }), protocol('null-category', { category: null }), protocol('version-inside', { name: 'Alpha V2 Pool' })];
  const snapshot = { as_of: '2024-01-01', source: 'fixture', floor_usd: 1, watchlist: [], protocols: [protocol('peer', { mcap_usd: 100 }), ...excluded, ...included] };
  assert.deepEqual(new Set(buildRadar(snapshot).board.map(row => row.slug)), new Set(['valid', 'null-category', 'version-inside']));
});

test('farm plan uses protocol context and percent TVL change', () => {
  const snapshot = { as_of: '2026-11-14', source: 'fixture', floor_usd: 1, watchlist: ['example'], protocols: [protocol('peer', { mcap_usd: 100 }), protocol('example', { name: 'Example', tvl_usd: 25_000_000, chains: ['Ethereum', 'Base'], change_7d: -2.2, listed_at: '2026-08-01' })] };
  const steps = buildRadar(snapshot).board[0].farm_steps;
  assert.match(steps[2], /across 2 chains \(Ethereum and Base\) for a mid-sized protocol/);
  assert.match(steps[3], /pool depth, fee tiers and impermanent-loss exposure/);
  assert.match(steps[4], /TVL fell 2\.2% over the last 7 days — this radar ranks it #1 in the top 10/);
  assert.match(steps[4], /watchlist.*within the next 90 days/);
});
