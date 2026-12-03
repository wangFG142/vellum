// The token radar's model, radar-2: one snapshot of the protocol universe in, one ranked board out.
//
// The board covers every slug in the snapshot's watchlist (the floor, never a ceiling) and every
// rankable pre-token protocol below the floor: the early rows the radar exists to find. A protocol
// is pre-token when its record carries no token (no market cap, no CoinGecko id, no symbol); the
// snapshot's live-token protocols are kept apart and shown as the market's own values, never mixed
// into the ranked board. Say a protocol "records no token", never that it has none: a protocol may
// still hold a token its DefiLlama record does not carry.
//
// The implied value is fitted from the snapshot's own figures, never from a hardcoded list of names:
//
//   1. Comparables. The live-token protocols with a market cap and a TVL are the comparables.
//      Each one's realised multiple is mcap_usd / tvl_usd, winsorised to [0.02, 2.0] so one
//      outlier (a 400x multiple sits in this snapshot) cannot set the price of a whole category.
//   2. Category multiple. A category's multiple is the median of its comparables, shrunk toward
//      the global median with a pseudo-count of 2: (n * median + 2 * global) / (n + 2). A category
//      with no comparables takes the global median. The same function scores every row.
//   3. Launch value. launch_value_usd = tvl_usd x category multiple: what the token would be
//      worth if the protocol launched one and the market priced it like its live peers.
//   4. Launch odds. A protocol's chance of launching at all starts from its category's
//      tokenisation rate (the share of the snapshot's protocols in that category that record a
//      token, shrunk toward the global rate with a pseudo-count of 20), then moves with size
//      (bigger protocols launch more often), seven-day growth (fast growers launch more often)
//      and age (a protocol that has run years with no token is less likely to start now).
//   5. Implied value. implied_value_usd = launch_value_usd x launch_odds: the odds-weighted
//      value of the launch, and the value the board ranks by. Both parts are shown per row, so a
//      reader can see whether a rank comes from size, from a rich category, or from high odds.
//
// Validation is computed from the same snapshot, at run time, by a held-out split: the
// comparables are cut in two by the parity of their slug, the multiples are fitted on one half
// and tested on the other, and the same is done the other way round. The reported figure is the
// median absolute log error of the fitted multiples against a flat 0.25 multiple (the starter's
// constant), on each half. Nothing is fitted on the test half, and the split never changes.
//
// Farm economics are arithmetic on the row's own figures, never a forecast. farm_cost_usd is the
// capital the plan ties up plus about $24 of gas. The payout scenarios say what a farm would pay
// if the eventual airdrop handed out 0.1%, 1% or 5% of the launch value to farmers: the snapshot
// carries no airdrop share, so these are labelled scenarios, not predictions. The verdict follows
// from the odds and the expected value: Farm (odds at least 0.50 and expected value in the top
// half), Watch (odds under 0.32, or expected value in the bottom quarter), Thin (the rest).

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's constants, as the dashboard states them. */
export interface ModelConstants {
  winsor_low: number;
  winsor_high: number;
  shrink_count: number;
  prior_count: number;
  size_weight: number;
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  age_penalty: number;
  age_threshold_days: number;
  unknown_age_days: number;
  farm_gas_usd: number;
}

export const MODEL: ModelConstants = {
  winsor_low: 0.02,
  winsor_high: 2.0,
  shrink_count: 2,
  prior_count: 20,
  size_weight: 0.25,
  growth_weight: 0.5,
  growth_floor: -60,
  growth_cap: 120,
  age_penalty: 0.35,
  age_threshold_days: 730,
  unknown_age_days: 365,
  farm_gas_usd: 24,
};

/** The model's version label: the dashboard names it and the rules quote it. */
export const MODEL_VERSION = 'radar-2';

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** One row of board.json: the ranked board's row. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  age_days: number | null;
  implied_value_usd: number;
  launch_value_usd: number;
  launch_odds: number;
  model: {
    category_multiple: number;
    global_multiple: number;
    odds_prior: number;
    growth_pct: number;
    age_days: number | null;
  };
  farm_cost_usd: number;
  farm_verdict: 'Farm' | 'Thin' | 'Watch';
  payout_scenarios_usd: { share_0_1pct: number; share_1pct: number; share_5pct: number };
  farm_steps: string[];
}

/** The dashboard's compact view of one row. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  launch_value_usd: number;
  launch_odds: number;
  category_multiple: number;
  farm_cost_usd: number;
  farm_verdict: 'Farm' | 'Thin' | 'Watch';
  payout_1pct_usd: number;
  payout_scenarios_usd: { share_0_1pct: number; share_1pct: number; share_5pct: number };
  farm_steps: string[];
}

/** A live-token protocol: it already trades, so the board shows the market's own value. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** How many live-token protocols the Live token view carries, by market cap. */
export const LIVE_ROWS = 24;

/** The held-out validation of the fitted multiples, computed at run time. */
export interface ValidationStats {
  comparables: number;
  global_multiple: number;
  fitted_a: number;
  flat_a: number;
  fitted_b: number;
  flat_b: number;
}

/** Everything the dashboard needs: the board, the live set, the model and its validation. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  validation: ValidationStats;
  rows: RadarRow[];
  live: LiveRow[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** The median of a non-empty list of numbers. */
function median(values: number[]): number {
  const sorted = values.slice().sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** Whether a protocol is one the board may rank: pre-token, not an exchange, not a versioned pool. */
export function isRankable(p: SnapshotProtocol): boolean {
  return isPreToken(p) && p.category !== 'CEX' && !VERSIONED.test(p.name);
}

/** The live-token protocols with a market cap and a TVL: the valuation's comparables. */
export function comparables(snapshot: Snapshot): SnapshotProtocol[] {
  return snapshot.protocols.filter(
    (p) => !isPreToken(p) && p.tvl_usd > 0 && p.mcap_usd !== null && p.mcap_usd > 0,
  );
}

/** One comparable's realised multiple, winsorised so a single outlier cannot set a category. */
function multipleOf(p: SnapshotProtocol, model: ModelConstants): number {
  const raw = (p.mcap_usd as number) / p.tvl_usd;
  return Math.min(model.winsor_high, Math.max(model.winsor_low, raw));
}

/** The global median multiple across all comparables. */
function globalMultiple(comps: SnapshotProtocol[], model: ModelConstants): number {
  return median(comps.map((p) => multipleOf(p, model)));
}

/** A category's multiple: its median comparable, shrunk toward the global median. */
function categoryMultiple(
  category: string,
  comps: SnapshotProtocol[],
  globalMed: number,
  model: ModelConstants,
): number {
  const own = comps
    .filter((p) => (p.category ?? 'Other') === category)
    .map((p) => multipleOf(p, model));
  if (own.length === 0) return globalMed;
  const med = median(own);
  return (own.length * med + model.shrink_count * globalMed) / (own.length + model.shrink_count);
}

/** The share of the snapshot's protocols that record a token, overall and per category. */
function tokenisationRates(snapshot: Snapshot): { global: number; byCategory: Map<string, { tokenised: number; total: number }> } {
  const byCategory = new Map<string, { tokenised: number; total: number }>();
  let tokenised = 0;
  for (const p of snapshot.protocols) {
    const cat = p.category ?? 'Other';
    const entry = byCategory.get(cat) ?? { tokenised: 0, total: 0 };
    entry.total += 1;
    if (!isPreToken(p)) {
      entry.tokenised += 1;
      tokenised += 1;
    }
    byCategory.set(cat, entry);
  }
  return { global: tokenised / snapshot.protocols.length, byCategory };
}

/** A category's launch prior: its tokenisation rate, shrunk toward the global rate. */
function launchPrior(
  category: string,
  rates: { global: number; byCategory: Map<string, { tokenised: number; total: number }> },
  model: ModelConstants,
): number {
  const entry = rates.byCategory.get(category);
  if (entry === undefined) return rates.global;
  return (entry.tokenised + model.prior_count * rates.global) / (entry.total + model.prior_count);
}

/** The launch odds of one protocol, from its category prior, size, growth and age. */
export function launchOdds(
  p: SnapshotProtocol,
  prior: number,
  age: number | null,
  model: ModelConstants,
): number {
  const logit = Math.log(prior / (1 - prior));
  const size = Math.min(2, Math.max(-2, Math.log(p.tvl_usd / 50_000_000))) * model.size_weight;
  const growthPct = Math.min(model.growth_cap, Math.max(model.growth_floor, finite(p.change_7d, 0)));
  const growth = (growthPct / 100) * model.growth_weight;
  const ageForModel = age ?? model.unknown_age_days;
  const ageOver = Math.max(0, ageForModel - model.age_threshold_days) / model.age_threshold_days;
  const ageTerm = -model.age_penalty * Math.min(1, ageOver);
  const z = logit + size + growth + ageTerm;
  return 1 / (1 + Math.exp(-z));
}

/** The median absolute log error of a multiple rule on a test set of comparables. */
function medianLogError(
  test: SnapshotProtocol[],
  predict: (p: SnapshotProtocol) => number,
): number {
  const errors = test.map((p) => Math.abs(Math.log(Math.max(1, predict(p))) - Math.log(p.mcap_usd as number)));
  return Math.round(median(errors) * 1000) / 1000;
}

/** The held-out validation: fit on one half of the comparables, test on the other, both ways. */
export function validateModel(snapshot: Snapshot, model: ModelConstants = MODEL): ValidationStats {
  const comps = comparables(snapshot);
  const halfA = comps.filter((p) => sumChars(p.slug) % 2 === 0);
  const halfB = comps.filter((p) => sumChars(p.slug) % 2 === 1);
  const check = (train: SnapshotProtocol[], test: SnapshotProtocol[]): { fitted: number; flat: number } => {
    const globalMed = globalMultiple(train, model);
    const fitted = medianLogError(test, (p) =>
      p.tvl_usd * categoryMultiple(p.category ?? 'Other', train, globalMed, model),
    );
    const flat = medianLogError(test, (p) => p.tvl_usd * 0.25);
    return { fitted, flat };
  };
  const ab = check(halfA, halfB);
  const ba = check(halfB, halfA);
  return {
    comparables: comps.length,
    global_multiple: Math.round(globalMultiple(comps, model) * 10000) / 10000,
    fitted_a: ab.fitted,
    flat_a: ab.flat,
    fitted_b: ba.fitted,
    flat_b: ba.flat,
  };
}

/** The sum of a string's character codes: the deterministic held-out split. */
function sumChars(s: string): number {
  let total = 0;
  for (let i = 0; i < s.length; i++) total += s.charCodeAt(i);
  return total;
}

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** The category's one action, in the words a farmer can follow. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Supply $${capital} of USDC to ${name} on ${chain} and keep the position open.`;
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm')) return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} and keep the position open.`;
  if (c.includes('bridge')) return `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds in its app.`;
  if (c.includes('staking') || c.includes('restak')) return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt.`;
  if (c.includes('perpetual') || c.includes('derivative')) return `Deposit $${capital} of USDC as margin on ${name} and open one small hedge.`;
  if (c.includes('prediction')) return `Fund $${capital} and place one market position on ${name}.`;
  if (c.includes('curator') || c.includes('allocator')) return `Deposit $${capital} into a ${name} vault on ${chain} and keep the shares.`;
  if (c.includes('stable')) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain}.`;
  if (c.includes('rwa')) return `Mint $${capital} of the protocol's yield asset on ${chain} and hold it.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/**
 * A protocol's farm plan: six steps, each an action with a cost and a time. The plan is derived
 * from the protocol's own record (category, chains, TVL, age), never from a hand-written list.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const action = actionFor(p, capital, chain);
  return [
    {
      text: `Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.`,
      cost: 'under $3 of gas for the first transaction',
      time: '5 minutes',
    },
    {
      text: action,
      cost: `$${capital} of capital and about $${capital >= 150 ? 8 : 4} of gas`,
      time: '15 minutes to set up',
    },
    {
      text: `Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote.`,
      cost: 'about $2 of gas a week',
      time: '10 minutes a week',
    },
    {
      text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot.`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
    },
    {
      text: `Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.`,
      cost: 'no fee to check, and never pay to claim',
      time: '10 minutes',
    },
    {
      text: `Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.`,
      cost: 'nothing but the log',
      time: '5 minutes',
    },
  ];
}

/** The farm verdict from the odds and the expected value's place in the board. */
export function farmVerdict(odds: number, expectedRank: number, boardSize: number): 'Farm' | 'Thin' | 'Watch' {
  if (odds >= 0.5 && expectedRank <= Math.ceil(boardSize / 2)) return 'Farm';
  if (odds < 0.32 || expectedRank > Math.ceil((boardSize * 3) / 4)) return 'Watch';
  return 'Thin';
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const index = bySlug(snapshot.protocols);
  const comps = comparables(snapshot);
  const globalMed = globalMultiple(comps, model);
  const rates = tokenisationRates(snapshot);
  const chosen = new Map<string, SnapshotProtocol>();
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  // The early radar: every rankable pre-token protocol below the watchlist floor. Never a
  // replacement for a watchlist row: a chosen protocol stays chosen.
  for (const p of snapshot.protocols) {
    if (!chosen.has(p.slug) && isRankable(p) && p.tvl_usd < snapshot.floor_usd) chosen.set(p.slug, p);
  }
  const scored = [...chosen.values()].map((p) => {
    const age = ageDays(snapshot.as_of, p.listed_at);
    const cat = p.category ?? 'Other';
    const multiple = categoryMultiple(cat, comps, globalMed, model);
    const prior = launchPrior(cat, rates, model);
    const odds = launchOdds(p, prior, age, model);
    const launchValue = Math.max(1, Math.round(p.tvl_usd * multiple));
    const implied = Math.max(1, Math.round(launchValue * odds));
    const growthPct = Math.min(model.growth_cap, Math.max(model.growth_floor, finite(p.change_7d, 0)));
    return { p, age, multiple, prior, odds, launchValue, implied, growthPct };
  });
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((s, i) => {
    const capital = capitalFor(s.p);
    const farmCost = capital + model.farm_gas_usd;
    const verdict = farmVerdict(s.odds, i + 1, scored.length);
    return {
      rank: i + 1,
      slug: s.p.slug,
      name: s.p.name,
      category: s.p.category,
      chains: s.p.chains,
      tvl_usd: s.p.tvl_usd,
      change_7d: s.p.change_7d,
      mcap_usd: s.p.mcap_usd,
      listed_at: s.p.listed_at,
      gecko_id: s.p.gecko_id,
      symbol: s.p.symbol,
      token_status: 'pre-token' as const,
      age_days: s.age,
      implied_value_usd: s.implied,
      launch_value_usd: s.launchValue,
      launch_odds: Math.round(s.odds * 10000) / 10000,
      model: {
        category_multiple: Math.round(s.multiple * 10000) / 10000,
        global_multiple: Math.round(globalMed * 10000) / 10000,
        odds_prior: Math.round(s.prior * 10000) / 10000,
        growth_pct: s.growthPct,
        age_days: s.age,
      },
      farm_cost_usd: farmCost,
      farm_verdict: verdict,
      payout_scenarios_usd: {
        share_0_1pct: Math.round(s.launchValue * s.odds * 0.001),
        share_1pct: Math.round(s.launchValue * s.odds * 0.01),
        share_5pct: Math.round(s.launchValue * s.odds * 0.05),
      },
      farm_steps: farmSteps(s.p, s.age).map(stepText),
    };
  });
}

/** The live-token protocols, by market cap, for the dashboard's Live token view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
    }));
}

/** A board row's compact form for data.js. */
export function radarRow(row: BoardRow): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    mcap_usd: row.mcap_usd,
    listed_at: row.listed_at,
    age_days: row.age_days,
    implied_value_usd: row.implied_value_usd,
    launch_value_usd: row.launch_value_usd,
    launch_odds: row.launch_odds,
    category_multiple: row.model.category_multiple,
    farm_cost_usd: row.farm_cost_usd,
    farm_verdict: row.farm_verdict,
    payout_1pct_usd: row.payout_scenarios_usd.share_1pct,
    payout_scenarios_usd: row.payout_scenarios_usd,
    farm_steps: row.farm_steps,
  };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot, model);
  const live = liveRows(snapshot);
  const early = board.filter((r) => !snapshot.watchlist.includes(r.slug)).length;
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    validation: validateModel(snapshot, model),
    rows: board.map(radarRow),
    live,
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
