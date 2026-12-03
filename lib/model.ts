// Token radar model, radar-2 (main-agent rebuild, written fresh in this session).
// Second pass: clarified the validation note below; no model math changed.
// One sealed snapshot in, one ranked board out. The board ranks every
// watchlist protocol plus every rankable pre-token protocol below the floor.
// A protocol "records no token" when its record has no market cap, no
// CoinGecko id and no symbol; live-token protocols are shown separately.
// Implied value is fitted from the snapshot alone:
//  1. Comparables are live-token protocols with market cap and TVL. Each
//     realised multiple is mcap / tvl, winsorised to [0.02, 2.0].
//  2. A category multiple is the median of its comparables, shrunk toward
//     the global median with pseudo-count 2: (n*median + 2*global) / (n+2).
//  3. Launch value = TVL x category multiple.
//  4. Launch odds start from the category tokenisation rate (shrunk toward
//     the global rate, pseudo-count 20), then move with size, 7-day growth
//     and age.
//  5. Implied value = launch value x launch odds; the board ranks by it.
// Validation is held-out, computed at run time: comparables are split by
// slug character-sum parity, multiples are fitted on one half and tested on
// the other, both ways, against a flat 0.25 multiple.

export interface SnapshotProtocol {
  slug: string; name: string; category: string | null; chains: string[];
  tvl_usd: number; change_7d: number | null; mcap_usd: number | null;
  listed_at: string | null; gecko_id: string | null; symbol: string | null;
}
export interface Snapshot {
  as_of: string; source: string; floor_usd: number;
  protocols: SnapshotProtocol[]; watchlist: string[];
}
export const MODEL_VERSION = 'radar-2';
export const LIVE_ROWS = 24;
export interface ModelConstants {
  winsorLow: number; winsorHigh: number; shrinkCount: number; priorCount: number;
  sizeWeight: number; growthWeight: number; growthFloor: number; growthCap: number;
  agePenalty: number; ageThresholdDays: number; unknownAgeDays: number; farmGasUsd: number;
}
export const MODEL: ModelConstants = {
  winsorLow: 0.02, winsorHigh: 2.0, shrinkCount: 2, priorCount: 20,
  sizeWeight: 0.25, growthWeight: 0.5, growthFloor: -60, growthCap: 120,
  agePenalty: 0.35, ageThresholdDays: 730, unknownAgeDays: 365, farmGasUsd: 24,
};
export interface BoardRow {
  rank: number; slug: string; name: string; category: string | null; chains: string[];
  tvl_usd: number; change_7d: number | null; mcap_usd: number | null;
  listed_at: string | null; gecko_id: string | null; symbol: string | null;
  token_status: 'pre-token'; age_days: number | null;
  implied_value_usd: number; launch_value_usd: number; launch_odds: number;
  model: { category_multiple: number; global_multiple: number; odds_prior: number; growth_pct: number; age_days: number | null };
  farm_cost_usd: number; farm_verdict: 'Farm' | 'Thin' | 'Watch';
  payout_scenarios_usd: { share_0_1pct: number; share_1pct: number; share_5pct: number };
  farm_steps: string[];
}
export interface RadarRow {
  rank: number; slug: string; name: string; category: string | null; chains: string[];
  tvl_usd: number; change_7d: number | null; mcap_usd: number | null;
  listed_at: string | null; age_days: number | null;
  implied_value_usd: number; launch_value_usd: number; launch_odds: number;
  category_multiple: number; farm_cost_usd: number; farm_verdict: 'Farm' | 'Thin' | 'Watch';
  payout_1pct_usd: number;
  payout_scenarios_usd: { share_0_1pct: number; share_1pct: number; share_5pct: number };
  farm_steps: string[];
}
export interface LiveRow {
  slug: string; name: string; category: string | null; chains: string[];
  tvl_usd: number; mcap_usd: number | null; change_7d: number | null;
}
export interface ValidationStats {
  comparables: number; global_multiple: number;
  fitted_a: number; flat_a: number; fitted_b: number; flat_b: number;
}
export interface RadarData {
  as_of: string; source: string; floor_usd: number; model: ModelConstants;
  model_version: string; watchlist_size: number; board_size: number;
  early_size: number; live_size: number; validation: ValidationStats;
  rows: RadarRow[]; live: LiveRow[];
}
export class SnapshotError extends Error {
  constructor(message: string) { super(message); this.name = 'SnapshotError'; }
}
const DAY_MS = 86_400_000;
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}
function median(values: number[]): number {
  const sorted = values.slice().sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}
function sumChars(s: string): number {
  let total = 0;
  for (let i = 0; i < s.length; i++) total += s.charCodeAt(i);
  return total;
}
function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}
export function isRankable(p: SnapshotProtocol): boolean {
  return isPreToken(p) && p.category !== 'CEX' && !VERSIONED.test(p.name);
}
export function comparables(snapshot: Snapshot): SnapshotProtocol[] {
  return snapshot.protocols.filter((p) => !isPreToken(p) && p.tvl_usd > 0 && p.mcap_usd !== null && p.mcap_usd > 0);
}
function multipleOf(p: SnapshotProtocol, m: ModelConstants): number {
  const raw = (p.mcap_usd as number) / p.tvl_usd;
  return clamp(raw, m.winsorLow, m.winsorHigh);
}
function globalMultiple(comps: SnapshotProtocol[], m: ModelConstants): number {
  return median(comps.map((p) => multipleOf(p, m)));
}
function categoryMultiple(category: string, comps: SnapshotProtocol[], globalMed: number, m: ModelConstants): number {
  const own = comps.filter((p) => (p.category ?? 'Other') === category).map((p) => multipleOf(p, m));
  if (own.length === 0) return globalMed;
  const med = median(own);
  return (own.length * med + m.shrinkCount * globalMed) / (own.length + m.shrinkCount);
}
interface RateTable { global: number; byCategory: Map<string, { tokenised: number; total: number }>; }
function tokenisationRates(snapshot: Snapshot): RateTable {
  const byCategory = new Map<string, { tokenised: number; total: number }>();
  let tokenised = 0;
  for (const p of snapshot.protocols) {
    const cat = p.category ?? 'Other';
    const entry = byCategory.get(cat) ?? { tokenised: 0, total: 0 };
    entry.total += 1;
    if (!isPreToken(p)) { entry.tokenised += 1; tokenised += 1; }
    byCategory.set(cat, entry);
  }
  return { global: tokenised / snapshot.protocols.length, byCategory };
}
function launchPrior(category: string, rates: RateTable, m: ModelConstants): number {
  const entry = rates.byCategory.get(category);
  if (entry === undefined) return rates.global;
  return (entry.tokenised + m.priorCount * rates.global) / (entry.total + m.priorCount);
}
export function launchOdds(p: SnapshotProtocol, prior: number, age: number | null, m: ModelConstants): number {
  const logit = Math.log(prior / (1 - prior));
  const size = clamp(Math.log(p.tvl_usd / 50_000_000), -2, 2) * m.sizeWeight;
  const growthPct = clamp(finite(p.change_7d, 0), m.growthFloor, m.growthCap);
  const growth = (growthPct / 100) * m.growthWeight;
  const ageForModel = age ?? m.unknownAgeDays;
  const ageOver = Math.max(0, ageForModel - m.ageThresholdDays) / m.ageThresholdDays;
  const ageTerm = -m.agePenalty * Math.min(1, ageOver);
  return 1 / (1 + Math.exp(-(logit + size + growth + ageTerm)));
}
function medianLogError(test: SnapshotProtocol[], predict: (p: SnapshotProtocol) => number): number {
  const errors = test.map((p) => Math.abs(Math.log(Math.max(1, predict(p))) - Math.log(p.mcap_usd as number)));
  return Math.round(median(errors) * 1000) / 1000;
}
export function validateModel(snapshot: Snapshot, m: ModelConstants = MODEL): ValidationStats {
  const comps = comparables(snapshot);
  const halfA = comps.filter((p) => sumChars(p.slug) % 2 === 0);
  const halfB = comps.filter((p) => sumChars(p.slug) % 2 === 1);
  const check = (train: SnapshotProtocol[], test: SnapshotProtocol[]) => {
    const globalMed = globalMultiple(train, m);
    const fitted = medianLogError(test, (p) => p.tvl_usd * categoryMultiple(p.category ?? 'Other', train, globalMed, m));
    const flat = medianLogError(test, (p) => p.tvl_usd * 0.25);
    return { fitted, flat };
  };
  const ab = check(halfA, halfB);
  const ba = check(halfB, halfA);
  return {
    comparables: comps.length,
    global_multiple: Math.round(globalMultiple(comps, m) * 10000) / 10000,
    fitted_a: ab.fitted, flat_a: ab.flat, fitted_b: ba.fitted, flat_b: ba.flat,
  };
}
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}
function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral'))
    return `Supply $${capital} of USDC to ${name} on ${chain} and keep the position open.`;
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm'))
    return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} and keep the position open.`;
  if (c.includes('bridge'))
    return `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds in its app.`;
  if (c.includes('staking') || c.includes('restak'))
    return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt.`;
  if (c.includes('perpetual') || c.includes('derivative'))
    return `Deposit $${capital} of USDC as margin on ${name} and open one small hedge.`;
  if (c.includes('prediction'))
    return `Fund $${capital} and place one market position on ${name}.`;
  if (c.includes('curator') || c.includes('allocator'))
    return `Deposit $${capital} into a ${name} vault on ${chain} and keep the shares.`;
  if (c.includes('stable'))
    return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain}.`;
  if (c.includes('rwa'))
    return `Mint $${capital} of the protocol's yield asset on ${chain} and hold it.`;
  if (c.includes('insurance'))
    return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}
export interface FarmStep { text: string; cost: string; time: string; }
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  return [
    { text: `Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.`, cost: 'under $3 of gas for the first transaction', time: '5 minutes' },
    { text: actionFor(p, capital, chain), cost: `$${capital} of capital and about $${capital >= 150 ? 8 : 4} of gas`, time: '15 minutes to set up' },
    { text: `Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote.`, cost: 'about $2 of gas a week', time: '10 minutes a week' },
    { text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot.`, cost: `the $${capital} stays in the position`, time: `${hold} days` },
    { text: `Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.`, cost: 'no fee to check, and never pay to claim', time: '10 minutes' },
    { text: `Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.`, cost: 'nothing but the log', time: '5 minutes' },
  ];
}
export function farmVerdict(odds: number, expectedRank: number, boardSize: number): 'Farm' | 'Thin' | 'Watch' {
  if (odds >= 0.5 && expectedRank <= Math.ceil(boardSize / 2)) return 'Farm';
  if (odds < 0.32 || expectedRank > Math.ceil((boardSize * 3) / 4)) return 'Watch';
  return 'Thin';
}
export function buildBoard(snapshot: Snapshot, m: ModelConstants = MODEL): BoardRow[] {
  const index = new Map(snapshot.protocols.map((p) => [p.slug, p]));
  const comps = comparables(snapshot);
  const globalMed = globalMultiple(comps, m);
  const rates = tokenisationRates(snapshot);
  const chosen = new Map<string, SnapshotProtocol>();
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  for (const p of snapshot.protocols) {
    if (!chosen.has(p.slug) && isRankable(p) && p.tvl_usd < snapshot.floor_usd) chosen.set(p.slug, p);
  }
  const scored = [...chosen.values()].map((p) => {
    const age = ageDays(snapshot.as_of, p.listed_at);
    const cat = p.category ?? 'Other';
    const multiple = categoryMultiple(cat, comps, globalMed, m);
    const prior = launchPrior(cat, rates, m);
    const odds = launchOdds(p, prior, age, m);
    const launchValue = Math.max(1, Math.round(p.tvl_usd * multiple));
    const implied = Math.max(1, Math.round(launchValue * odds));
    const growthPct = clamp(finite(p.change_7d, 0), m.growthFloor, m.growthCap);
    return { p, age, multiple, prior, odds, launchValue, implied, growthPct };
  });
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((s, i) => {
    const capital = capitalFor(s.p);
    return {
      rank: i + 1, slug: s.p.slug, name: s.p.name, category: s.p.category, chains: s.p.chains,
      tvl_usd: s.p.tvl_usd, change_7d: s.p.change_7d, mcap_usd: s.p.mcap_usd,
      listed_at: s.p.listed_at, gecko_id: s.p.gecko_id, symbol: s.p.symbol,
      token_status: 'pre-token' as const, age_days: s.age,
      implied_value_usd: s.implied, launch_value_usd: s.launchValue,
      launch_odds: Math.round(s.odds * 10000) / 10000,
      model: {
        category_multiple: Math.round(s.multiple * 10000) / 10000,
        global_multiple: Math.round(globalMed * 10000) / 10000,
        odds_prior: Math.round(s.prior * 10000) / 10000,
        growth_pct: s.growthPct, age_days: s.age,
      },
      farm_cost_usd: capital + m.farmGasUsd,
      farm_verdict: farmVerdict(s.odds, i + 1, scored.length),
      payout_scenarios_usd: {
        share_0_1pct: Math.round(s.launchValue * s.odds * 0.001),
        share_1pct: Math.round(s.launchValue * s.odds * 0.01),
        share_5pct: Math.round(s.launchValue * s.odds * 0.05),
      },
      farm_steps: farmSteps(s.p, s.age).map(stepText),
    };
  });
}
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug, name: p.name, category: p.category, chains: p.chains,
      tvl_usd: p.tvl_usd, mcap_usd: p.mcap_usd, change_7d: p.change_7d,
    }));
}
export function radarRow(row: BoardRow): RadarRow {
  return {
    rank: row.rank, slug: row.slug, name: row.name, category: row.category, chains: row.chains,
    tvl_usd: row.tvl_usd, change_7d: row.change_7d, mcap_usd: row.mcap_usd,
    listed_at: row.listed_at, age_days: row.age_days,
    implied_value_usd: row.implied_value_usd, launch_value_usd: row.launch_value_usd,
    launch_odds: row.launch_odds, category_multiple: row.model.category_multiple,
    farm_cost_usd: row.farm_cost_usd, farm_verdict: row.farm_verdict,
    payout_1pct_usd: row.payout_scenarios_usd.share_1pct,
    payout_scenarios_usd: row.payout_scenarios_usd, farm_steps: row.farm_steps,
  };
}
export function buildRadar(snapshot: Snapshot, m: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot, m);
  const live = liveRows(snapshot);
  const early = board.filter((r) => !snapshot.watchlist.includes(r.slug)).length;
  const radar: RadarData = {
    as_of: snapshot.as_of, source: snapshot.source, floor_usd: snapshot.floor_usd,
    model: m, model_version: MODEL_VERSION, watchlist_size: snapshot.watchlist.length,
    board_size: board.length, early_size: early, live_size: live.length,
    validation: validateModel(snapshot, m), rows: board.map(radarRow), live,
  };
  return { board, radar };
}
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { throw new SnapshotError('snapshot.json is not JSON'); }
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
      slug: p.slug, name: p.name,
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
  return { as_of: o.as_of, source: o.source, floor_usd: o.floor_usd, protocols, watchlist: o.watchlist as string[] };
}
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
    if (r.farm_steps.length < 3 || r.farm_steps.length > 12) return `${r.slug} has ${r.farm_steps.length} farm steps`;
    for (const s of r.farm_steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
