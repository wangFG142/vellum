// radar-3: pre-token protocol launch radar.
//
// Idea: a protocol that has not issued a token yet is worth what its
// business would be worth if it did, times the chance it ever does.
//   launch value = TVL x category multiple
//   launch odds  = category tokenisation rate, adjusted by size, growth, age
//   implied value = launch value x launch odds
// Every number comes from the sealed snapshot alone. No network, no
// outside data, no forecast of whether or when a token is issued.

export interface Protocol {
  slug: string;
  name: string;
  category: string;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: Protocol[];
  watchlist: string[];
}

export interface ScoredRow {
  rank: number;
  slug: string;
  name: string;
  category: string;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  age_years: number;
  category_multiple: number;
  launch_value_usd: number;
  launch_odds: number;
  implied_value_usd: number;
  farm_verdict: 'Farm' | 'Thin' | 'Watch';
  farm_steps: string[];
  on_watchlist: boolean;
}

export interface Validation {
  comparables: number;
  global_multiple: number;
  half_a_fitted: number;
  half_a_flat: number;
  half_b_fitted: number;
  half_b_flat: number;
}

export interface BoardResult {
  rows: ScoredRow[];
  validation: Validation;
  as_of: string;
  watchlist_total: number;
  early_total: number;
  live_set_aside: number;
}

export function clamp(x: number, lo: number, hi: number): number {
  return x < lo ? lo : x > hi ? hi : x;
}

export function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  if (s.length === 0) return 0;
  const m = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export function winsorise(x: number, lo: number, hi: number): number {
  return clamp(x, lo, hi);
}

function ageYears(listedAt: string | null, asOf: string): number {
  if (!listedAt) return 0;
  const start = Date.parse(listedAt);
  const end = Date.parse(asOf);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return 0;
  return clamp((end - start) / (365.25 * 86400000), 0, 8);
}

function farmSteps(row: ScoredRow): string[] {
  const name = row.name;
  const cat = row.category;
  const chain = row.chains[0] ?? 'its main chain';
  const tvl = `$${Math.round(row.tvl_usd / 1e6)}M TVL`;
  const verdict = row.farm_verdict;
  const steps = [
    `Open ${name} on DefiLlama and confirm ${tvl} and the ${cat} category before doing anything else.`,
    `Bridge only what you can afford to lose to ${chain}, keep gas aside, and never move funds in one go.`,
    `Use ${name} the way a real user would: deposit, swap or lend in small amounts over several weeks.`,
    `If ${name} runs points, quests or a leaderboard, do the recurring tasks and keep proof of each one.`,
    `Watch ${name} announcements for a token or snapshot date, and stop farming the day the rules change.`,
    `Verdict ${verdict}: size the position to the implied value, and exit if the protocol's TVL falls hard.`,
  ];
  return steps.map((s) => (s.length > 175 ? s.slice(0, 172) + '...' : s));
}

export function buildBoard(snapshot: Snapshot): BoardResult {
  const asOf = snapshot.as_of;
  const floor = snapshot.floor_usd;
  const protocols = snapshot.protocols;

  // Comparables: protocols whose token already trades, with a market cap.
  const comparables = protocols.filter(
    (p) => p.gecko_id !== null && p.mcap_usd !== null && p.tvl_usd > 0,
  );
  const multiples = comparables.map((p) =>
    winsorise((p.mcap_usd as number) / p.tvl_usd, 0.02, 2.0),
  );
  const globalMultiple = median(multiples);

  // Category multiples, shrunk toward the global median (pseudo-count 2).
  const byCategory = new Map<string, number[]>();
  for (const p of comparables) {
    const list = byCategory.get(p.category) ?? [];
    list.push(winsorise((p.mcap_usd as number) / p.tvl_usd, 0.02, 2.0));
    byCategory.set(p.category, list);
  }
  const categoryMultiple = (cat: string): number => {
    const list = byCategory.get(cat);
    if (!list || list.length === 0) return globalMultiple;
    const med = median(list);
    return (list.length * med + 2 * globalMultiple) / (list.length + 2);
  };

  // Tokenisation rate per category, shrunk toward the global rate
  // (pseudo-count 20). Rate = live-token protocols / all protocols.
  const catTotals = new Map<string, { live: number; total: number }>();
  for (const p of protocols) {
    const t = catTotals.get(p.category) ?? { live: 0, total: 0 };
    t.total += 1;
    if (p.gecko_id !== null) t.live += 1;
    catTotals.set(p.category, t);
  }
  const globalRate =
    protocols.filter((p) => p.gecko_id !== null).length / protocols.length;
  const categoryRate = (cat: string): number => {
    const t = catTotals.get(cat);
    if (!t) return globalRate;
    return (t.live + 20 * globalRate) / (t.total + 20);
  };

  const score = (p: Protocol): ScoredRow => {
    const mult = categoryMultiple(p.category);
    const launchValue = p.tvl_usd * mult;
    const rate = categoryRate(p.category);
    const sizeAdj = 1 + 0.12 * clamp(Math.log10(Math.max(p.tvl_usd, 1) / 50_000_000), -1, 1.5);
    const growth = p.change_7d === null ? 0 : clamp(p.change_7d, -0.5, 0.5);
    const growthAdj = 1 + 0.4 * growth;
    const age = ageYears(p.listed_at, asOf);
    const ageAdj = 1 - 0.03 * clamp(age, 0, 5);
    const odds = clamp(rate * sizeAdj * growthAdj * ageAdj, 0.01, 0.95);
    const implied = launchValue * odds;
    const verdict: ScoredRow['farm_verdict'] =
      implied >= 10_000_000
        ? 'Farm'
        : implied >= 1_000_000
          ? 'Thin'
          : 'Watch';
    const row: ScoredRow = {
      rank: 0,
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      change_7d: p.change_7d,
      age_years: Math.round(age * 10) / 10,
      category_multiple: Math.round(mult * 10000) / 10000,
      launch_value_usd: Math.round(launchValue),
      launch_odds: Math.round(odds * 10000) / 10000,
      implied_value_usd: Math.round(implied),
      farm_verdict: verdict,
      farm_steps: [],
      on_watchlist: false,
    };
    row.farm_steps = farmSteps(row);
    return row;
  };

  const isPreToken = (p: Protocol): boolean => p.gecko_id === null && p.symbol === null;
  const watchlist = new Set(snapshot.watchlist);
  const watchRows = protocols
    .filter((p) => watchlist.has(p.slug))
    .map((p) => ({ ...score(p), on_watchlist: true }));
  const early = protocols
    .filter((p) => isPreToken(p) && !watchlist.has(p.slug) && p.tvl_usd < floor)
    .sort((a, b) => b.tvl_usd - a.tvl_usd)
    .slice(0, 186)
    .map((p) => score(p));
  const liveSetAside = protocols.filter(
    (p) => isPreToken(p) && !watchlist.has(p.slug) && p.tvl_usd >= floor,
  ).length;

  const rows = [...watchRows, ...early]
    .sort((a, b) => b.implied_value_usd - a.implied_value_usd)
    .map((r, i) => ({ ...r, rank: i + 1 }));

  // Held-out validation: split comparables in two, fit each half's
  // category multiples on the other half, compare median |log error|
  // of the fitted multiple against the flat global multiple.
  const sorted = [...comparables].sort((a, b) => (a.slug < b.slug ? -1 : 1));
  const half = Math.floor(sorted.length / 2);
  const halves = [sorted.slice(0, half), sorted.slice(half)];
  const logErr = (pred: number, actual: number): number =>
    Math.abs(Math.log10(Math.max(pred, 1e-9) / Math.max(actual, 1e-9)));
  const evalHalf = (test: Protocol[], train: Protocol[]): [number, number] => {
    const trainByCat = new Map<string, number[]>();
    for (const p of train) {
      const list = trainByCat.get(p.category) ?? [];
      list.push(winsorise((p.mcap_usd as number) / p.tvl_usd, 0.02, 2.0));
      trainByCat.set(p.category, list);
    }
    const trainGlobal = median(
      train.map((p) => winsorise((p.mcap_usd as number) / p.tvl_usd, 0.02, 2.0)),
    );
    const fitted: number[] = [];
    const flat: number[] = [];
    for (const p of test) {
      const actual = winsorise((p.mcap_usd as number) / p.tvl_usd, 0.02, 2.0);
      const list = trainByCat.get(p.category);
      const catMed = list ? median(list) : trainGlobal;
      const pred = list
        ? (list.length * catMed + 2 * trainGlobal) / (list.length + 2)
        : trainGlobal;
      fitted.push(logErr(pred, actual));
      flat.push(logErr(trainGlobal, actual));
    }
    return [median(fitted), median(flat)];
  };
  const [aFit, aFlat] = evalHalf(halves[0], halves[1]);
  const [bFit, bFlat] = evalHalf(halves[1], halves[0]);

  return {
    rows,
    validation: {
      comparables: comparables.length,
      global_multiple: Math.round(globalMultiple * 10000) / 10000,
      half_a_fitted: Math.round(aFit * 1000) / 1000,
      half_a_flat: Math.round(aFlat * 1000) / 1000,
      half_b_fitted: Math.round(bFit * 1000) / 1000,
      half_b_flat: Math.round(bFlat * 1000) / 1000,
    },
    as_of: asOf,
    watchlist_total: watchRows.length,
    early_total: early.length,
    live_set_aside: liveSetAside,
  };
}
