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
const median = (values: number[]) => {
  const sorted = values.slice().sort((a, b) => a - b), mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};
export const isPreToken = (p: SnapshotProtocol) => p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
const excludedCategories = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);
export const isBoardEligible = (p: SnapshotProtocol) => isPreToken(p)
  && (p.category === null || !excludedCategories.has(p.category))
  && !/ (?:v\d+(?:\.\d+)?|\d+\.\d+)$/i.test(p.name)
  && !/\b(?:wrapped|staked|staking)\b/i.test(p.name)
  && !/^(?:Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)/i.test(p.name);

export function farmSteps(p: SnapshotProtocol): string[] {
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
  return [
    `On ${chain}, ${action} with ${capital}; keep the position or funds available for at least 90 days.`,
    `${cadence[0].toUpperCase() + cadence.slice(1)}, ${repeat} on ${chain}; allow 10–15 minutes per review and avoid unnecessary trades.`,
    `Reserve ${fee} for total network gas and protocol fees over 90 days on ${chain}; actual fees vary, so check each transaction before signing.`,
    `Every week, spend 10 minutes checking ${p.name} for security notices, liquidity, fees and withdrawal conditions; record transaction dates and amounts.`,
    `If and when a token or points program is announced, verify eligibility and claim instructions through ${p.name}'s official channels; otherwise withdraw when appropriate and record the exit.`,
  ];
}

export function buildRadar(snapshot: Snapshot) {
  const peers = snapshot.protocols.filter(p => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0);
  if (!peers.length) throw new Error('No tokenized peers with positive market cap and TVL');
  const global = median(peers.map(p => p.mcap_usd! / p.tvl_usd));
  const groups = new Map<string, number[]>();
  for (const p of peers) if (p.category !== null) groups.set(p.category, [...(groups.get(p.category) ?? []), p.mcap_usd! / p.tvl_usd]);
  const categories: Record<string, { count: number; multiple: number; fallback: boolean }> = Object.create(null);
  for (const category of [...groups.keys()].sort()) {
    const ratios = groups.get(category)!;
    categories[category] = { count: ratios.length, multiple: ratios.length >= 4 ? median(ratios) : global, fallback: ratios.length < 4 };
  }
  const scored = snapshot.protocols.filter(isBoardEligible).map(p => {
    const multiple = p.category === null ? global : categories[p.category]?.multiple ?? global;
    const g = p.change_7d === null ? 0 : Math.max(-60, Math.min(120, p.change_7d));
    const growth = 1 + 0.45 * g / (40 + Math.abs(g));
    const days = p.listed_at === null ? 0 : Math.max(0, (Date.parse(`${snapshot.as_of}T00:00:00Z`) - Date.parse(`${p.listed_at}T00:00:00Z`)) / 86400000);
    if (!Number.isFinite(days)) throw new Error(`Invalid listed_at: ${p.slug}`);
    const years = days / 365.25;
    const maturity = 0.8 + 0.35 * years / (years + 1.5);
    const breadth = 1 + 0.04 * Math.min(p.chains.length - 1, 5);
    return { p, multiple, growth, maturity, breadth, years, raw: p.tvl_usd * multiple * growth * maturity * breadth };
  }).sort((a, b) => b.raw - a.raw || b.p.tvl_usd - a.p.tvl_usd || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0)).slice(0, 300);
  let previous = Infinity;
  const watchlist = new Set(snapshot.watchlist);
  const board = scored.map((s, i) => {
    const value = Math.max(1, Math.min(Math.round(s.raw), previous - 1));
    previous = value;
    return { ...s.p, rank: i + 1, implied_value_usd: value, farm_steps: farmSteps(s.p), model: { multiple: s.multiple, growth_factor: s.growth, maturity_factor: s.maturity, breadth_factor: s.breadth, years: s.years, implied_raw: s.raw }, watchlist: watchlist.has(s.p.slug) };
  });
  const radar = { as_of: snapshot.as_of, source: snapshot.source, floor_usd: snapshot.floor_usd, watchlist: snapshot.watchlist, rows: board, model: { global_multiple: global, global_count: peers.length, categories } };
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
