export interface SnapshotProtocol {
  slug: string; name: string; category: string | null; chains: string[]; tvl_usd: number;
  change_7d: number | null; mcap_usd: number | null; listed_at: string | null;
  gecko_id: string | null; symbol: string | null;
}
export interface Snapshot { as_of: string; source: string; floor_usd: number; protocols: SnapshotProtocol[]; watchlist: string[] }

export function parseSnapshot(text: string): Snapshot {
  const s = JSON.parse(text);
  if (!s || typeof s.as_of !== 'string' || !Number.isFinite(Date.parse(`${s.as_of}T00:00:00Z`)) || typeof s.source !== 'string' || !Number.isFinite(s.floor_usd) || !Array.isArray(s.protocols) || !Array.isArray(s.watchlist)) throw new Error('Invalid snapshot');
  const seen = new Set<string>();
  for (const p of s.protocols) {
    if (!p || typeof p.slug !== 'string' || !p.slug || seen.has(p.slug) || typeof p.name !== 'string' || !p.name || !Array.isArray(p.chains) || p.chains.some((c: unknown) => typeof c !== 'string') || !Number.isFinite(p.tvl_usd) || p.tvl_usd <= 0 || ![p.category, p.listed_at, p.gecko_id, p.symbol].every((v) => v === null || typeof v === 'string') || ![p.change_7d, p.mcap_usd].every((v) => v === null || Number.isFinite(v))) throw new Error(`Invalid protocol: ${p?.slug}`);
    seen.add(p.slug);
  }
  if (s.watchlist.some((slug: unknown) => typeof slug !== 'string' || !seen.has(slug))) throw new Error('Invalid watchlist');
  return s;
}
// Fitted 2026-12-03 on 128 peers: numeric OLS plus category mean residuals shrunk by n/(n+5).
// Leave-one-out median absolute log errors: fitted 1.3436869082911072; v1 1.6108615459649114.
const COEFFICIENTS = [7.0799762050813255, 0.49643572666156033, -0.039497913493876574, -0.058515705363431855, 0.013294369000095316];
const CATEGORY_FIT: Record<string, { count: number; offset: number }> = {"AI Agents":{"count":2,"offset":-0.12588352850513143},"Basis Trading":{"count":7,"offset":0.8375893139358829},"Bridge":{"count":6,"offset":-0.04709212189719671},"CDP":{"count":3,"offset":-0.4134388488149836},"CEX":{"count":9,"offset":0.31111644034377434},"Canonical Bridge":{"count":8,"offset":0.45354556852715994},"Chain":{"count":1,"offset":0.37562564260212233},"Collateral Management":{"count":1,"offset":0.568356718599477},"Cross Chain Bridge":{"count":4,"offset":0.23005506922624086},"DOR":{"count":1,"offset":-0.15801931069920153},"Decentralized AI":{"count":1,"offset":0.34849636398303235},"Derivatives":{"count":2,"offset":0.46133478652134385},"Dexs":{"count":11,"offset":0.02327309095805352},"Dual-Token Stablecoin":{"count":1,"offset":-0.2896778079125933},"Indexes":{"count":3,"offset":-0.0957495295291948},"Launchpad":{"count":1,"offset":0.038094634548683004},"Lending":{"count":15,"offset":-0.3883991077327436},"Leveraged Farming":{"count":1,"offset":-0.01661455438948541},"Liquid Restaking":{"count":2,"offset":-0.37394729231693014},"Liquid Staking":{"count":9,"offset":-0.5941286587077526},"Liquidity Manager":{"count":1,"offset":-0.5597707812925234},"NFT Marketplace":{"count":1,"offset":0.16984928055263074},"Onchain Capital Allocator":{"count":2,"offset":-0.381160113755432},"Options":{"count":1,"offset":0.14645307128683407},"Payments":{"count":2,"offset":-0.3254581894346758},"Prediction Market":{"count":1,"offset":0.9034277357421292},"Privacy":{"count":3,"offset":0.43476994980858263},"RWA":{"count":9,"offset":0.30634041296779796},"Restaking":{"count":2,"offset":-0.019316318361706664},"Risk Curators":{"count":1,"offset":0.33723637331678297},"Staking Pool":{"count":2,"offset":-0.8625568205434215},"Token Locker":{"count":2,"offset":0.32678134253547214},"Yield":{"count":9,"offset":-0.4535395452726189},"Yield Aggregator":{"count":4,"offset":-0.6183365182533094}};
const VALIDATION = {"n_peers":128,"method":"leave-one-out","fitted_median_abs_log_error":1.3436869082911072,"v1_median_abs_log_error":1.6108615459649114};
export const isPreToken = (p: SnapshotProtocol) => p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
const excludedCategories = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);
export const isBoardEligible = (p: SnapshotProtocol) => isPreToken(p)
  && (p.category === null || !excludedCategories.has(p.category))
  && !/ (?:v\d+(?:\.\d+)?|\d+\.\d+)$/i.test(p.name)
  && !/\b(?:wrapped|staked|staking)\b/i.test(p.name)
  && !/^(?:Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)/i.test(p.name);

export function farmSteps(p: SnapshotProtocol, asOf: string, rank: number, value: number, watchlist: boolean): string[] {
  const chain = p.chains[0] ?? 'its supported chain';
  const large = p.tvl_usd >= 100_000_000, medium = p.tvl_usd >= 20_000_000;
  const capital = large ? '$200–$500' : medium ? '$100–$250' : '$50–$150';
  const cadence = large ? 'each week' : medium ? 'every two weeks' : 'once a month';
  const fee = chain.toLowerCase() === 'ethereum' ? '$30–$80' : '$5–$20';
  const category = (p.category ?? '').toLowerCase();
  let action = `make a small deposit or other supported transaction in ${p.name}`;
  let repeat = 'repeat a small supported transaction';
  if (category.includes('dex')) { action = `swap a small amount or provide liquidity in a liquid pool on ${p.name}`; repeat = 'make a small swap or rebalance the liquidity position'; }
  else if (category.includes('lending')) { action = `supply an asset to a lending market on ${p.name}`; repeat = 'review the lending rate and adjust the supplied amount'; }
  else if (category.includes('bridge')) { action = `bridge a small asset amount using ${p.name} and retain funds on the destination chain`; repeat = 'make a small return transfer when needed'; }
  else if (category.includes('cdp')) { action = `deposit collateral and mint a small amount on ${p.name}, keeping a conservative collateral buffer`; repeat = 'check collateralization and repay or add collateral if needed'; }
  else if (category.includes('yield')) { action = `deposit into a liquid vault on ${p.name} after checking its withdrawal terms`; repeat = 'review the vault and adjust the deposit if appropriate'; }
  else if (category.includes('derivative') || category.includes('perp')) { action = `deposit margin on ${p.name} and open a small, low-leverage position`; repeat = 'review margin and close or rebalance the position'; }
  else if (category.includes('liquid staking')) { action = `stake a supported asset through ${p.name} and retain the receipt token`; repeat = 'check the staking balance and redemption terms'; }
  const items: Record<string, string> = {"dexs": "pool depth, fee tiers and impermanent-loss exposure", "lending": "borrow rates, utilization and liquidation thresholds", "cdp": "collateral ratios, stability fees and liquidation risk", "cdp manager": "collateral ratios, stability fees and liquidation risk", "yield": "vault yields, withdrawal queues and strategy changes", "yield aggregator": "vault yields, withdrawal queues and strategy changes", "derivatives": "funding rates, margin requirements and open interest", "interest rate derivatives": "rate fixings, expiry dates and margin needs", "basis trading": "funding rates and basis spreads", "rwa": "asset backing, redemption terms and custodian notices", "anchor btc": "peg stability, redemption terms and custodian notices", "decentralized btc": "peg stability, mint/redeem terms and custodian notices", "risk curators": "curator allocations, vault caps and risk reports", "onchain capital allocator": "allocation changes, redemption windows and strategy updates", "chain": "validator set, network upgrades and bridge status", "launchpad": "sale schedules, vesting terms and project announcements", "prediction market": "market resolution rules and liquidity", "payments": "settlement rails, supported assets and fee changes", "privacy": "protocol upgrades and anonymity-set size", "indexes": "index composition, rebalancing dates and fees", "options": "expiry dates, implied volatility and collateral needs", "nft marketplace": "floor prices, royalty terms and listing fees", "token locker": "lock schedules, unlock dates and vesting cliffs", "staking pool": "validator performance, reward rates and unbonding periods", "liquidity manager": "position ranges, fee accrual and rebalancing", "dor": "rate fixings and settlement terms", "ai agents": "agent activity, model updates and usage fees", "decentralized ai": "agent activity, model updates and usage fees", "dual-token stablecoin": "peg stability, collateral backing and mint/redeem terms", "collateral management": "collateral ratios and liquidation buffers", "collateral markets": "collateral ratios and liquidation buffers", "restaking": "restaking yields, operator slashing and withdrawal queues", "stablecoin wrapper": "peg stability, wrapping fees and redemption terms", "otc marketplace": "counterparty terms, settlement windows and liquidity", "cross chain bridge": "bridge finality, destination-chain liquidity and fees", "cedefi": "custody arrangements, withdrawal windows and counterparty risk", "farm": "pool rewards, harvest timing and withdrawal terms", "governance incentives": "governance proposals, vote incentives and quorum", "insurance": "coverage terms, claim windows and premium changes", "leveraged farming": "leverage ratios, liquidation thresholds and borrow costs", "crypto card issuer": "card fees, supported assets and settlement terms", "uncollateralized lending": "borrower credit, default rates and recovery terms"};
  const scope = p.chains.length === 1 ? `on ${chain}` : p.chains.length === 2 ? `across 2 chains (${p.chains[0]} and ${p.chains[1]})` : p.chains.length > 2 ? `across ${p.chains.length} chains (${p.chains[0]}, ${p.chains[1]} and ${p.chains.length - 2} more)` : `on ${chain}`;
  const age = p.listed_at === null ? -1 : (Date.parse(`${asOf}T00:00:00Z`) - Date.parse(`${p.listed_at}T00:00:00Z`)) / 86400000 / 365.25;
  const agePhrase = age < 0 ? 'on an unrecorded date' : age < 1 ? 'under a year ago' : age < 2 ? '1-2 years ago' : age < 3 ? '2-3 years ago' : 'over 3 years ago';
  const exit = age < 0 ? 'With no listing date in the snapshot, withdraw when appropriate and record the exit.' : age < 1 ? 'Listed under a year ago, so if no program appears within the next 90 days, reassess the position and record the exit.' : age >= 3 ? 'Listed over 3 years ago with no token yet, so keep the position small and withdraw when appropriate; record the exit.' : 'If no program appears, withdraw when appropriate and record the exit.';
  const change = p.change_7d === null ? 'TVL change over the last 7 days is not in the snapshot' : Math.abs(p.change_7d) <= 0.5 ? 'TVL was flat over the last 7 days' : `TVL ${p.change_7d < 0 ? 'fell' : 'rose'} ${Math.abs(p.change_7d).toFixed(1)}% over the last 7 days`;
  const band = rank <= 10 ? 'in the top 10' : rank <= 50 ? 'in the top 50' : rank <= 100 ? 'in the top 100' : 'outside the top 100';
  return [
    `On ${chain}, ${action} with ${capital}; keep the position or funds available for at least 90 days.`,
    `${cadence[0].toUpperCase() + cadence.slice(1)}, ${repeat} on ${chain}; allow 10–15 minutes per review and avoid unnecessary trades.`,
    `Reserve ${fee} for total network gas and protocol fees over 90 days ${scope} for a ${large ? "large" : medium ? "mid-sized" : "smaller"} protocol by TVL; actual fees vary, so check each transaction before signing.`,
    `Every week, spend 10 minutes checking ${p.name} for ${items[category] ?? "security notices, liquidity, fees and withdrawal conditions"}; it holds $${(p.tvl_usd / 1e6).toFixed(1)}M in TVL ${scope} and was listed ${agePhrase}; record transaction dates and amounts.`,
    `If and when a token or points program is announced, verify eligibility and claim instructions through ${p.name}'s official channels; ${change} — this radar ranks it #${rank} ${band} (estimated $${(value / 1e6).toFixed(1)}M).${watchlist ? " It is on this radar's watchlist." : ''} ${exit}`,
  ];
}

export function buildRadar(snapshot: Snapshot) {
  const peers = snapshot.protocols.filter(p => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0);
  if (!peers.length) throw new Error('No tokenized peers with positive market cap and TVL');
  // Baseline multiple at TVL $1: exp(intercept); category summaries apply their offset at that same TVL.
  const global = Math.exp(COEFFICIENTS[0]);
  const categories: Record<string, { count: number; multiple: number; fallback: boolean }> = Object.create(null);
  for (const [category, fit] of Object.entries(CATEGORY_FIT)) categories[category] = { count: fit.count, multiple: Math.exp(COEFFICIENTS[0] + fit.offset), fallback: false };
  const scored = snapshot.protocols.filter(isBoardEligible).map(p => {
    const g = p.change_7d === null ? 0 : Math.max(-60, Math.min(120, p.change_7d));
    const days = p.listed_at === null ? 0 : Math.max(0, (Date.parse(`${snapshot.as_of}T00:00:00Z`) - Date.parse(`${p.listed_at}T00:00:00Z`)) / 86400000);
    if (!Number.isFinite(days)) throw new Error(`Invalid listed_at: ${p.slug}`);
    const years = days / 365.25;
    const growth = Math.exp(COEFFICIENTS[2] * g);
    const maturity = Math.exp(COEFFICIENTS[3] * years);
    const breadth = Math.exp(COEFFICIENTS[4] * p.chains.length);
    const raw = Math.exp(COEFFICIENTS[0] + COEFFICIENTS[1] * Math.log(p.tvl_usd) + (p.category === null ? 0 : CATEGORY_FIT[p.category]?.offset ?? 0)) * growth * maturity * breadth;
    const multiple = raw / p.tvl_usd;
    return { p, multiple, growth, maturity, breadth, years, raw };
  }).sort((a, b) => b.raw - a.raw || b.p.tvl_usd - a.p.tvl_usd || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0)).slice(0, 300);
  let previous = Infinity;
  const watchlist = new Set(snapshot.watchlist);
  const board = scored.map((s, i) => {
    const value = Math.max(1, Math.min(Math.round(s.raw), previous - 1));
    previous = value;
    return { ...s.p, rank: i + 1, implied_value_usd: value, farm_steps: farmSteps(s.p, snapshot.as_of, i + 1, value, watchlist.has(s.p.slug)), model: { multiple: s.multiple, growth_factor: s.growth, maturity_factor: s.maturity, breadth_factor: s.breadth, years: s.years, implied_raw: s.raw }, watchlist: watchlist.has(s.p.slug) };
  });
  const radar = { as_of: snapshot.as_of, source: snapshot.source, floor_usd: snapshot.floor_usd, watchlist: snapshot.watchlist, rows: board, model: { global_multiple: global, global_count: peers.length, categories, validation: VALIDATION } };
  return { board, radar };
}
export function boardIssue(board: ReturnType<typeof buildRadar>['board'], snapshot: Snapshot): string | null {
  const slugs = new Set<string>();
  for (const [i, row] of board.entries()) {
    if (slugs.has(row.slug) || !snapshot.protocols.some(p => p.slug === row.slug) || row.rank !== i + 1 || !Number.isSafeInteger(row.implied_value_usd) || row.implied_value_usd < 1 || row.implied_value_usd > 100_000_000_000_000 || (i && row.implied_value_usd > board[i - 1].implied_value_usd)) return `Invalid board row ${row.slug}`;
    if (row.farm_steps.length < 3 || row.farm_steps.length > 12 || row.farm_steps.some(step => step.trim().length < 20 || step.trim().length > 600)) return `Invalid farm plan: ${row.slug}`;
    slugs.add(row.slug);
  }
  const missing = snapshot.watchlist.filter(s => !slugs.has(s));
  return missing.length ? `Missing watchlist: ${missing.join(', ')}` : null;
}
export const dataScript = (radar: ReturnType<typeof buildRadar>['radar']) => `window.RADAR=${JSON.stringify(radar).replace(/</g, '\\u003c')};\n`;
