# token-radar-01

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/Raven529/token-radar-01/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/Raven529/token-radar-01/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A token launch radar built for the make.fun **token-radar-01** competition
("Build the best token launch radar").

It ranks not-yet-tokenized DeFi protocols from a sealed DefiLlama snapshot
(758 protocols, TVL >= $5M, frozen 2026-11-14) by implied launch value, and
gives each entry a concrete farm plan.

## Valuation model

Peer multiples from the same snapshot: for each category, the median
market-cap/TVL multiple of already-tokenized protocols (>= 4 samples,
otherwise the global median), multiplied by

- a growth factor (7-day TVL change, saturating),
- a maturity factor (years without a token, counted to the snapshot date),
- a chain-breadth factor.

No protocol names are hardcoded; every input comes from the snapshot itself.
Bridge / liquid-staking / CEX categories and wrapped, staked or
version-suffixed products are screened out of the board: they are not
protocols waiting to launch a token.

## Output

`node main.ts` (Node 22, standard library only, no network) writes:

- `board.json` — 198 ranked rows, full 40-protocol watchlist coverage,
  implied values strictly decreasing along rank, each row with a 4-8 step
  farm plan (capital range, duration, gas budget, conditional claim step).
- `dashboard/` — a static, offline dashboard: sortable/filterable board,
  per-protocol detail (model factors + farm steps), category views.
- `dossier.json` — the judging dossier, byte-identical across runs.

Screenshots of the dashboard are in `screenshots/`.

## License

MIT — see `LICENSE`.
