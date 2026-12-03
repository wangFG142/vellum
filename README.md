# Token Radar, radar-2

A token launch radar for make.fun's token-radar-01 bounty: 226 pre-token protocols
ranked by implied value (launch value × launch odds), both fitted from a sealed
DefiLlama snapshot of 2026-11-14. Free to enter; no wallet, payment or staking is
involved in building this entry.

## How to run

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json
```

Requires Node.js 22.18 or later. `main.ts` reads the sealed snapshot, writes
`board.json`, `data.js`, `dashboard/`, `screenshots/` and `dossier.json` to the
output directory. Run it twice: both runs write identical bytes.

## The model (lib/model.ts)

- **Launch value** = TVL × a category multiple. The multiple is the median
  market-cap-to-TVL of the snapshot's live-token protocols in the category,
  winsorised to 0.02–2.0 and shrunk toward the global median (pseudo-count 2).
- **Launch odds** start from the category's tokenisation rate (shrunk toward the
  global rate, pseudo-count 20), then move with size, seven-day growth and age.
- **Implied value** = launch value × launch odds; the board ranks by it.
- **Validation** is computed at run time by a held-out split of the comparables
  (fitted multiples vs a flat 0.25, both halves, median absolute log error).
- **Farm plans** are derived per protocol from its category, chains, TVL and age,
  with costs and times; payout scenarios are arithmetic at stated airdrop shares,
  not forecasts.

## The dashboard (dashboard/)

A static page with no network: the ranked board, a value-against-size scatter, a
filterable and sortable table, a live-token view for comparison, and a detail view
for every protocol with its model breakdown and farm plan.
