// Loads the real replay results (copied from demo/results by scripts/copy-data.mjs) and derives what the page
// shows. Every number on the page comes from these files; nothing is typed in by hand.

export type Strategy = "tight" | "recentering" | "wide";

export interface Sample {
  t: number;
  price: number;
  navLive: number;
  benchLive: number;
}

export interface Epoch {
  index: number;
  start: number;
  end: number;
  startPrice: number;
  endPrice: number;
  navEnd: number;
  benchEnd: number;
  diff: number;
  band: number;
  payout: number;
  fee: number;
  bondAfter: number;
  /** Bond the curator posted at this epoch's start to stay at the minimum bond (derived, see below). */
  topUp: number;
}

export interface Params {
  epochDuration: number;
  bandBps: number;
  perfFeeBps: number;
  capBps: number;
}

export interface Totals {
  payouts: number;
  fees: number;
  bondPosted: number;
  navEnd: number;
  benchEnd: number;
  hodlEnd: number;
}

export interface ManifestEntry {
  file: string;
  window: string;
  strategy: Strategy;
  fromBlock: number;
  toBlock: number;
  swaps: number;
}

export interface Run extends ManifestEntry {
  params: Params;
  series: Sample[];
  epochs: Epoch[];
  totals: Totals;
  /** First epoch start and last epoch end (unix seconds). */
  t0: number;
  t1: number;
  /** ETH price change from the first epoch's start TWAP to the last epoch's end TWAP. */
  ethMove: number;
}

/** The demo curator's first bond: `BOND = 1_500e6` USDC in script/demo/Seed.s.sol. */
export const SEED_BOND = 1500;

interface RawResult {
  window: string;
  strategy: Strategy;
  mode: string;
  params: Params;
  series: Sample[];
  epochs: Omit<Epoch, "topUp">[];
  totals: Totals;
}

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return (await res.json()) as T;
}

function derive(entry: ManifestEntry, raw: RawResult): Run {
  // Top-ups: Replay.s.sol tops the bond up to minBondBps of the start NAV before each epoch, so
  // bondAfter[k] = bondAfter[k-1] + topUp[k] − payout[k], starting from SEED_BOND. They reconcile with
  // totals.bondPosted to the cent for every run.
  let prev = SEED_BOND;
  const epochs: Epoch[] = raw.epochs.map((e) => {
    const topUp = Math.max(0, round2(e.bondAfter - prev + e.payout));
    prev = e.bondAfter;
    return { ...e, topUp };
  });
  const t0 = epochs[0].start;
  const t1 = epochs[epochs.length - 1].end;
  return {
    ...entry,
    params: raw.params,
    epochs,
    totals: raw.totals,
    // The series also samples the open window before the first epoch and after the last; keep the measured span.
    series: raw.series.filter((s) => s.t >= t0 - 3600 && s.t <= t1),
    t0,
    t1,
    ethMove: epochs[epochs.length - 1].endPrice / epochs[0].startPrice - 1,
  };
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export async function loadRuns(): Promise<Run[]> {
  const base = import.meta.env.BASE_URL;
  const manifest = await getJson<{ runs: ManifestEntry[] }>(`${base}data/index.json`);
  return Promise.all(
    manifest.runs.map(async (entry) => derive(entry, await getJson<RawResult>(`${base}data/${entry.file}`))),
  );
}

/** Windows ordered with the longest (the crash week) first, then most recent first. */
export function windowsOf(runs: Run[]): string[] {
  const first = (w: string) => runs.find((r) => r.window === w)!;
  return [...new Set(runs.map((r) => r.window))].sort(
    (a, b) => first(b).epochs.length - first(a).epochs.length || first(b).t0 - first(a).t0,
  );
}

export const STRATEGIES: Strategy[] = ["tight", "recentering", "wide"];
export const STRATEGY_NAME: Record<Strategy, string> = { tight: "Tight", recentering: "Recentering", wide: "Wide" };

/** A window is labelled a crash week when ETH moved more than 5% over it; otherwise calm. */
export const windowKind = (r: Run) => (Math.abs(r.ethMove) > 0.05 ? "crash week" : "calm");

/** State of a run at replay time t: what has settled so far. */
export function stateAt(r: Run, t: number) {
  const settled = r.epochs.filter((e) => e.end <= t);
  const complete = settled.length === r.epochs.length;
  const sum = (f: (e: Epoch) => number) => settled.reduce((a, e) => a + f(e), 0);
  const topUps = r.epochs.filter((e) => e.start <= t).reduce((a, e) => a + e.topUp, 0);
  let sample = r.series[0];
  for (const s of r.series) if (s.t <= t) sample = s;
  const last = r.epochs[r.epochs.length - 1];
  return {
    settled,
    complete,
    won: settled.filter((e) => e.fee > 0).length,
    lost: settled.filter((e) => e.payout > 0).length,
    // When complete, use the run's exact totals (the per-epoch values are rounded to cents).
    paid: complete ? r.totals.payouts : sum((e) => e.payout),
    fees: complete ? r.totals.fees : sum((e) => e.fee),
    posted: complete ? r.totals.bondPosted : SEED_BOND + topUps,
    topUps: complete ? r.totals.bondPosted - SEED_BOND : topUps,
    nav: complete ? last.navEnd : sample.navLive,
    bench: complete ? last.benchEnd : sample.benchLive,
  };
}
