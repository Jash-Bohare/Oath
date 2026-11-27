// Static facts shown on the page that do not come from the replay files, with where each one is proven.
// Update them here if the tests change.
export const REPO_URL = "https://github.com/Jash-Bohare/Oath";

export const FACTS = [
  {
    value: "0 wei",
    label: "Benchmark error vs a real mainnet position",
    source: "test/fork/F1_Identity.t.sol, F2_History.t.sol: predicted fees equal a real full-range position's fees",
  },
  {
    value: "16,062 gas",
    label: "Cost of a daily checkpoint",
    source: "test/fork/F4_Gas.t.sol: cold checkpoint on the real ETH/USDC pool",
  },
  {
    value: "≤ 34 bps",
    label: "Worst case, fixed-size flow at 1% of TVL",
    source: "test/fork/F3_Replay.t.sol: total-value error of the benchmark when swap sizes are fixed",
  },
] as const;

/** Local suites (unit, fuzz, invariant): `forge test --no-match-path "test/fork/*"`. */
export const LOCAL_TESTS = 295;
