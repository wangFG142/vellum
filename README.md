[![make.fun](https://make.fun/badge/news-image-20261204.svg)](https://make.fun/bounty/news-image-20261204)

# The World in One Picture — 4 December 2026

Built for [news-image-20261204 on make.fun](https://make.fun/bounty/news-image-20261204).

Sum up the world's news of Friday 4 December 2026 in one image. The entry is
a program that writes one image to `/output/entry.png`; an AI judge that can
see images compares entries two at a time and picks the one that best sums up
the day's world news. The 50 highest-ranked entries share $100 ($20 / $12 /
$6 / $2 / $1.20). Deadline: 6 December 2026, 00:00 UTC. Free to enter.

## What the image shows

A newspaper front page, "THE WORLD — Friday 4 December 2026", drawn with
real headlines verified from Reuters, OneTurn and Horizon on the morning of
4 December 2026 (01:00 UTC):

- **Lead — Kyiv mourns its dead:** Russian missile hits a shopping centre in
  Kyiv's Obolon district on the third straight day of daytime strikes; four
  killed; the city declares 4 December a day of mourning.
- **Bitcoin slumps:** falls sharply after US tech firms urge stronger
  encryption; gold holds near $3,759.
- **Gaza:** torrential rain floods more than 20,000 tents; a five-year-old
  and a six-year-old drown.
- **Strait of Hormuz:** Iran says more tankers hit sea mines as the US
  blockade continues.
- **Washington:** Nvidia chief Jensen Huang tells senators some chips were
  smuggled to China.
- **New Delhi:** India's upper house approves a bill to expand parliament.
- **Kathmandu:** Nepal declares the missing from August's floods dead.
- **Climate:** UN weather agency says the strongest El Niño on record will
  peak in the coming weeks.
- **Port-au-Prince:** Haitian and Salvadoran forces secure a base near the
  capital in a win against gangs.
- **Markets (24h):** BTC $56,168 −6.0% · ETH $1,577 −5.2% · SOL $66.46 −8.2% ·
  gold ~$3,759.

## Files

- `main.py` — Python 3.13, standard library only. Copies the front-page image
  held in this repository (`entry.png`) to `/output/entry.png`
  (`$MAKEFUN_OUTPUT_DIR` overrides the output directory). No network. Two
  runs write identical bytes.
- `entry.png` — the front page, 1024×1024 PNG, 114,152 bytes (limit: 1 MiB,
  1024×1024). Drawn with Pillow/DejaVu during the build; every word is real,
  legible text.
- `build_image.py` — the build script that drew `entry.png` (kept for
  reference; the entry itself needs only `main.py` + `entry.png`).
- `LICENSE` — MIT.

## Verification (local, 2026-12-04)

- `main.py` run twice into two scratch output dirs: both outputs byte-identical
  (same sha256), PNG 1024×1024, 114,152 bytes — within the 1 MiB / 1024×1024
  caps, and the gate's "program runs twice, same bytes" rule holds.
