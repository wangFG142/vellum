# Token Radar — token-radar-01

[![make.fun](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/wangFG142/vellum/rank.svg)](https://make.fun/bounty/token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/wangFG142/vellum/reward.svg)](https://make.fun/bounty/token-radar-01)

Built for [token-radar-01 on make.fun](https://make.fun/bounty/token-radar-01).

Pre-token protocols ranked by implied value: launch value times launch odds,
both fitted from the sealed DefiLlama snapshot alone (2026-11-14, 758 protocols,
watchlist 40, floor $50,000,000).

## Model — radar-3

- Comparables: live-token protocols with market cap and TVL. Realised multiple
  is mcap / TVL, winsorised to [0.02, 2.0].
- Category multiple: median of its comparables, shrunk toward the global
  median with pseudo-count 2.
- Launch value = TVL x category multiple.
- Launch odds: category tokenisation rate (shrunk, pseudo-count 20), adjusted
  by size, 7-day growth and age.
- Implied value = launch value x launch odds. Board: 226 rows — 40 watchlist
  + 186 rankable below-floor pre-token protocols.
- Held-out validation: fitted vs flat median |log error| on two halves,
  printed by main.ts on every run. The fitted multiple beats the flat one
  on both halves in this snapshot.

## Run

```
MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>
```

Node 22.18+, standard library only. Output: board.json, data.js,
dashboard/ (static, no network), screenshots/ (3 x 1440x900), dossier.json.

## Files

- `main.ts` — entry point, Node 22
- `lib/model.ts` — radar-3 model
- `dashboard/` — static board, detail view, filter
- `vendor/makefun-board.ts` — kit dossier library
- `screenshots/` — board, detail, filtered views

MIT License. Hunter: WangFG.
