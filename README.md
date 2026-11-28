# Oath

**Performance-bonded liquidity curation for Uniswap v4.**

Curators only earn a performance fee when they beat a passive LP, and their own bond pays depositors when they don't.

| | |
| --- | --- |
| **Live results** | [oath-bjm.pages.dev](https://oath-bjm.pages.dev/) |
| **Testnet** | Unichain Sepolia, see [Deployments](#deployments) |
| **Specification** | [`MATH.md`](MATH.md): every formula, unit and rounding rule |
| **Reference model** | [`script/reference/oath_math.py`](script/reference/oath_math.py) |
| **Built for** | UHI11 Hookathon, Active Management & Curation |

## Contents

1. [Overview](#overview)
2. [The problem](#the-problem)
3. [How Oath works](#how-oath-works)
4. [Results](#results)
5. [Architecture](#architecture)
6. [Epoch lifecycle](#epoch-lifecycle)
7. [Settlement math](#settlement-math)
8. [Manipulation resistance](#manipulation-resistance)
9. [Uniswap v4 integration](#uniswap-v4-integration)
10. [Parameters](#parameters)
11. [Security](#security)
12. [Limitations and scaling](#limitations-and-scaling)
13. [Testing and coverage](#testing-and-coverage)
14. [Gas](#gas)
15. [Getting started](#getting-started)
16. [Deployments](#deployments)
17. [What makes Oath different](#what-makes-oath-different)
18. [Roadmap](#roadmap)
19. [Repository structure](#repository-structure)

## Overview

Oath is a Uniswap v4 hook and vault for actively managed concentrated liquidity. Depositors pool two tokens into a vault; a **curator** manages the vault's position and posts a **bond**. Every epoch, the hook measures the vault against an exact on-chain counterfactual: **the same capital, placed full-range in the same pool at the start of the epoch, and never touched**. At the end of the epoch, anyone can settle:

- If the curator beat that passive position by more than a 35 bps band, they earn 20% of the excess.
- If they trailed it by more than the band, their bond pays the shortfall to depositors.
- Inside the band, nothing happens: the difference is within measurement tolerance.

The benchmark is not an oracle, a simulation or a second funded position. It is two fee-growth reads from the `PoolManager` plus closed-form maths, and on an Ethereum mainnet fork it matches a real full-range position **to the wei**.

## The problem

1. **Curators have no skin in the game.** Managed liquidity vaults charge fees whether or not their management helped; when a strategy fails, depositors carry the whole loss.
2. **Nobody measures curators against the honest alternative.** Active LP returns are dominated by market moves. Roughly half of the Uniswap v3 LPs studied did worse than simply holding their tokens ([Loesch et al., 2021](https://arxiv.org/abs/2111.09192)), yet vaults report APY rather than performance against passive liquidity.
3. **There is no on-chain referee.** Performance is graded off-chain, by the manager.

Oath makes the referee part of the pool: a hook that measures every epoch exactly, and a bond that makes the curator's own capital answer for the result.

## How Oath works

| Outcome at epoch end | Result |
| --- | --- |
| Vault beat the benchmark by more than the band | Curator earns **20% of the excess above the band**, minted as vault shares |
| Within ±35 bps of the benchmark | **Nothing.** The difference is within measurement tolerance |
| Vault trailed the benchmark by more than the band | The curator's **bond pays the shortfall beyond the band** into the vault, up to the bond size |

**The benchmark.** At epoch start, the vault's start value `V_S` is converted into full-range liquidity `L_b` in the same pool at the same price, so vault and benchmark start equal by construction. At epoch end, the benchmark is worth its principal at the end price plus the fees that `L_b` would have earned: `L_b × (fee growth at E − fee growth at S)`. Nothing is deposited; the pool's own fee-growth accumulators make the counterfactual exact.

**The marks.** Both sides are valued at the same 30-minute TWAP at the end of the epoch, computed from checkpoints the hook records itself. Spot price is never used in settlement.

**The bond.** The curator must post at least 10% of the start value before an epoch can begin. The bond can only leave the vault as a payout to depositors, or be withdrawn by the curator between epochs.

## Results

### Mainnet evidence

Measured on an Ethereum mainnet fork of the real ETH/USDC v4 pool (fee 0.05%, tick spacing 10, no hook; pool id `0x21c67e77…a82ca27`), pinned at blocks 26,367,600 (Nov 8, 2026) and 26,418,000 (Nov 15, 2026). The tests live in [`test/fork/`](test/fork).

| | Claim | Result |
| --- | --- | --- |
| **F1** | The benchmark equals a real full-range position | **Exact to the wei.** After 100 real-pool swaps, fees (24,028,771,676,984,960 wei ETH; 1,766,158 USDC units) and withdrawn amounts each equal the prediction |
| **F2** | Over a real week, fee growth inside the full range equals global fee growth | **Exact**, both tokens, Nov 8–15 |
| **F3** | The hypothetical benchmark stays accurate under real flow | 500 real swaps replayed. Arbitrage-driven flow: fees **to the wei** at 0.1% and 1% of TVL. Fixed-size flow: total-value error **3.38 bps** at 0.1% of TVL and **33.96 bps** at 1%, which sets the 35 bps band |
| **F4** | Measuring is cheap | **16,184 gas** per benchmark checkpoint (two fee-growth reads, cold) |

### Real-data backtest

An Oath pool seeded with the real ETH/USDC liquidity curve replays **19,727 real mainnet swaps** across four market windows, each swap anchored to its recorded price. The vault holds $15,000 with a $1,500 starting bond (topped up to the 10% minimum at each epoch start) and settles daily. Code: [`script/demo/`](script/demo). Outputs: [`demo/results/`](demo/results).

| Window | ETH move | Swaps | Curator | Epochs (beat / trailed / inside) | Bond paid to depositors | Fee earned |
| --- | --- | --- | --- | --- | --- | --- |
| Nov 8–15 | $2,235.49 → $1,904.21 (−14.8%) | 12,712 | Tight range | 6 (2 / 3 / 1) | **$498.40** | **$2.62** |
| Nov 8–15 | same | same | Recentering | 6 (0 / 3 / 3) | **$274.97** | $0.00 |
| Nov 8–15 | same | same | Wide | 6 (0 / 0 / 6) | $0.00 | $0.00 |
| Oct 5–7 | −1.0% | 3,401 | Tight, recentering | 2 each, all inside | $0.00 | $0.00 |
| Oct 30 – Nov 2 | +1.2% | 2,291 | Tight, recentering | 2 each, all inside | $0.00 | $0.00 |
| Nov 6–8 | +0.1% | 1,323 | Tight, recentering | 2 each, all inside | $0.00 | $0.00 |

In the crash week, the tight-range curator fell behind passive on three days and its bond paid depositors $498.40; on the two days it beat passive beyond the band, it earned $2.62. In the three calm windows, found by a search over eight weeks of prices, both curators finished slightly ahead of passive but inside the band, so depositors paid no fee for noise.

The [results page](https://oath-bjm.pages.dev/) charts every run, epoch by epoch, from these files; nothing on it is typed by hand.

## Architecture

```mermaid
flowchart LR
    subgraph Actors
        D[Depositors]
        C[Curator]
        K[Anyone / keeper]
        X[Swappers and other LPs]
    end

    F[OathFactory]
    V["OathVault<br/>shares · bond · position"]
    H["OathHook<br/>TWAP · snapshot · guard"]
    PM[("Uniswap v4<br/>PoolManager")]
    L["BenchmarkLib<br/>ValuationLib<br/>SettlementLib"]

    F -->|deploys via OathVaultDeployer| V
    F -->|registerVault| H
    F -->|initialize pool| PM
    D -->|deposit / withdraw| V
    C -->|postBond / startEpoch / rebalance| V
    K -->|settle| V
    K -->|poke| H
    X -->|swap / modifyLiquidity / donate| PM
    V -->|unlock: modifyLiquidity, swap| PM
    PM -->|before* hooks| H
    V -->|openEpoch / poke / reads| H
    V -->|pure maths| L
```

| Contract | Role |
| --- | --- |
| [`OathHook`](src/OathHook.sol) | The referee. Advances an exact tick accumulator on every pool action, records the TWAP checkpoints and the end-of-epoch fee-growth snapshot, guards the vault's liquidity changes, and only lets the factory create pools |
| [`OathVault`](src/OathVault.sol) | Holds depositors' shares, the curator's bond and the position. Runs epochs: start, rebalance, settle |
| [`OathFactory`](src/OathFactory.sol) | Creates a vault and its pool atomically and enforces parameter bounds |
| [`OathVaultDeployer`](src/OathVaultDeployer.sol) | Holds the vault's creation code so the factory fits the 24,576-byte contract size limit; only the factory can call it |
| [`BenchmarkLib`](src/libraries/BenchmarkLib.sol) | Benchmark creation and value at a price (pure) |
| [`ValuationLib`](src/libraries/ValuationLib.sol) | Position principal, uncollected fees and NAV at a price (pure) |
| [`SettlementLib`](src/libraries/SettlementLib.sol) | The verdict: payout, fee or nothing (pure) |

**The hook's four jobs:**

1. **Exact TWAP.** A time-weighted tick accumulator, advanced before every swap, donation and liquidity change, with checkpoints scheduled at `E − W` and `E` (W = 30 minutes).
2. **Keeperless boundary snapshot.** The first pool action at or after the epoch end records global fee growth and fee growth inside the vault's range. Anyone may also call `poke`.
3. **Intra-block guard.** The vault's own liquidity changes revert if the tick moved more than `maxIntraBlockTicks` (default 50) from where it was at the start of the current block.
4. **Gatekeeping.** `beforeInitialize` accepts only the factory, which registers its own vault in the same transaction.

The hook never takes a fee, never returns a delta, and never blocks anyone else's swap or liquidity change.

## Epoch lifecycle

```mermaid
stateDiagram-v2
    direction LR
    [*] --> OPEN: factory creates vault and pool
    OPEN --> OPEN: deposit, withdraw, postBond, withdrawBond
    OPEN --> ACTIVE: startEpoch (curator)
    ACTIVE --> ACTIVE: rebalance (curator, 1 h cooldown)
    ACTIVE --> SETTLEABLE: epoch end E reached
    SETTLEABLE --> OPEN: settle (anyone)
```

1. **Open window.** Depositors join or leave pro rata, in kind. The curator posts a bond. The window must last at least the TWAP window `W`, so the start price cannot be set by a single trade.
2. **`startEpoch`** (curator). The start price is the TWAP over the whole open window. The vault's value at that price, `V_S`, becomes the benchmark's full-range liquidity. Checks: bond ≥ 10% of `V_S`, and `L_b` ≤ 0.25% of the pool's active liquidity. The curator's chosen range is then funded, with an optional exact-input swap.
3. **During the epoch.** The curator may `rebalance` into a new range (1 hour cooldown). Every swap in the pool updates the hook's accumulator; the vault and the benchmark earn from the same fee growth.
4. **`settle`** (anyone, at or after `E`). The vault is frozen from `E`. Settlement marks both sides, applies the verdict, unwinds the position and reopens the vault.

```mermaid
sequenceDiagram
    autonumber
    actor K as Anyone
    participant V as OathVault
    participant H as OathHook
    participant PM as PoolManager

    K->>V: settle()
    V->>H: poke(key)
    Note over H: records any due checkpoint<br/>and the boundary snapshot at E
    V->>H: read checkpoints and snapshot
    Note over V: end price = TWAP over [E − W, E]<br/>NAV_E and B_E at that price<br/>verdict: payout, fee or nothing
    V->>V: payout from bond to depositors,<br/>or fee shares minted to curator
    V->>PM: unlock: remove the whole position (guarded)
    V->>H: closeEpoch(key)
    V-->>K: emit Settled(epoch, result), state OPEN
```

## Settlement math

Full derivations, rounding directions and worked examples are in [`MATH.md`](MATH.md) (§6 benchmark, §7 NAV, §8 snapshot, §9 settlement).

**Benchmark creation** at start price `sqrtP_S` (§6.1): split `V_S` 50/50 by value into `x` of token0 and `y` of token1, then

```
L_b = LiquidityAmounts.getLiquidityForAmounts(sqrtP_S, sqrtMin, sqrtMax, x, y)
```

and store `L_b`, the rounding leftovers `r0, r1`, and the global fee growth `G0_S, G1_S`.

**Benchmark value** at end price `sqrtP_E` (§6.2):

```
(p0, p1) = principal(L_b, fullRange, sqrtP_E)
f0       = (G0_E − G0_S) · L_b / 2^128        unchecked difference, as in v4
f1       = (G1_E − G1_S) · L_b / 2^128
B_E      = value(p0 + f0 + r0, p1 + f1 + r1, sqrtP_E)
```

**Vault NAV** at `sqrtP_E` (§7): idle balances (excluding the bond) plus the position's principal and its uncollected fees up to the boundary snapshot.

**Verdict** (§9, `SettlementLib.settle`):

```
d    = NAV_E − B_E
band = B_E · bandBps / 10,000                                    bandBps = 35

d < −band :  payout = min(−d − band, bond)                       fee = 0
d >  band :  fee    = (d − band) · perfFeeBps / 10,000            payout = 0     perfFeeBps = 2,000
otherwise :  nothing

feeShares = totalShares · fee / (NAV_E − fee)
```

After minting, the curator owns exactly `fee / NAV_E` of the vault. A payout stays inside the vault and becomes depositors' idle balance. If the shortfall exceeds the bond, the whole bond is paid and `BondExhausted` is emitted.

## Manipulation resistance

| Attack | Why it fails |
| --- | --- |
| Push the price at the epoch end | Both sides are marked at the TWAP over `[E − W, E]`, never at spot. A 2,000-tick push held through settlement leaves the result identical (`test_settle_spotManipulationAtE_noEffect`) |
| Push the price at the epoch start | The start price is the TWAP over the whole open window, and vault and benchmark start equal by construction, so there is nothing to gain |
| Trade after the epoch end to change fees | Fee growth is frozen at the first action at or after `E`. Settling with or without post-epoch swaps gives the same result (unit test and invariant I7) |
| Sandwich the vault's rebalance or unwind | The guard reverts the vault's liquidity change if the tick moved more than 50 ticks earlier in the block; anyone can retry settlement in the next block |
| Wash-trade to inflate the vault's fees | Wash trades raise global fee growth, so the benchmark earns them too, and the curator pays the swap fee (fork test `Attacks.t.sol`) |
| Donate to the pool to make the curator look bad | The benchmark gains `ΔG · L_b`, bounded by the cap and the band, and the donor pays for it (fork test `Attacks.t.sol`) |
| Exploit benchmark measurement error | The band (35 bps) covers the worst measured error at the cap (33.96 bps at 1% of TVL) |

## Uniswap v4 integration

Hook permissions: `beforeInitialize`, `beforeAddLiquidity`, `beforeRemoveLiquidity`, `beforeSwap`, `beforeDonate` (address flags `0x2AA0`).

| What | Where |
| --- | --- |
| Permissions | [`OathHook.getHookPermissions`](src/OathHook.sol#L51) |
| Only the factory can create an Oath pool | [`OathHook._beforeInitialize`](src/OathHook.sol#L166) |
| Accumulator, checkpoints and boundary snapshot on every swap | [`OathHook._beforeSwap`](src/OathHook.sol#L178), [`_advance`](src/OathHook.sol#L265), [`_snapshot`](src/OathHook.sol#L297) |
| The same on donations, which change fee growth | [`OathHook._beforeDonate`](src/OathHook.sol#L195) |
| The same on liquidity changes, plus the guard on the vault's own changes | [`_beforeAddLiquidity`](src/OathHook.sol#L206), [`_beforeRemoveLiquidity`](src/OathHook.sol#L224), [`_guard`](src/OathHook.sol#L244) |
| Keeperless snapshot trigger | [`OathHook.poke`](src/OathHook.sol#L132) |
| The vault's position changes and swaps inside one `unlock` | [`OathVault.unlockCallback`](src/OathVault.sol#L478) |

Built on OpenZeppelin `BaseHook` and `CurrencySettler` (`uniswap-hooks` v1.2.1) and the v4-core libraries `StateLibrary`, `TickMath`, `SqrtPriceMath`, `FullMath` and `LiquidityAmounts`. Native ETH pools are supported.

**Partner integrations:** none.

## Parameters

Per vault, immutable, bounded by the factory ([`MATH.md` §12](MATH.md)).

| Parameter | Default | Bounds | Purpose |
| --- | --- | --- | --- |
| `epochDuration` | 7 days (demo: 1 day) | ≥ 2 × `twapWindow` | Measurement period |
| `twapWindow` | 30 min | 5 min – 2 h | Start and end marks |
| `maxOpen` | 6 h | > `twapWindow` | Longest open window before a refresh |
| `rebalanceCooldown` | 1 h | ≤ `epochDuration` | Minimum time between repositions |
| `maxIntraBlockTicks` | 50 | 1 – 1,000 | Guard on the vault's liquidity changes |
| `bandBps` | 35 | ≤ 500 | Tolerance; covers the worst measured benchmark error |
| `perfFeeBps` | 2,000 | ≤ 5,000 | Curator's share of the excess above the band |
| `minBondBps` | 1,000 | ≥ 100 | Bond ≥ 10% of start value |
| `capBps` | 25 | 1 – 1,000 | `L_b` ≤ 0.25% of active liquidity (≈ 1% of TVL on the demo pool) |

## Security

| Threat | Mitigation |
| --- | --- |
| Settlement price manipulation | TWAP marks from exact checkpoints; spot never used at settlement |
| Start price manipulation | TWAP over the whole open window; vault and benchmark start equal |
| Sandwiching the vault's liquidity changes | Intra-block guard on start, rebalance and unwind |
| Curator self-dealing through rebalance swaps | Exact-input only; price impact bounded by the guard; any loss shows up in NAV against the benchmark |
| Wash trading, donation griefing, JIT liquidity | The benchmark draws from the same fee growth; snapshot at the first action at or after `E` |
| First-depositor share inflation | First deposit burns `MIN_SHARES`; shares minted pro rata to holdings |
| Reentrancy | `ReentrancyGuardTransient` on every state-changing vault function; `receive()` only from the `PoolManager` |
| Bond misuse | Withdrawable only while OPEN; a balance check after every `unlock`; leaves only as a payout to depositors |
| Settlement liveness | `settle` is permissionless; withdrawals reopen after it |
| Fake pools or vaults | `beforeInitialize` accepts only the factory, which registers its own vault |
| Fee-growth overflow | All fee-growth differences are `unchecked`, as in v4's `Position.sol` |
| Rounding drift | Rounding directions fixed in `MATH.md` §1; share accounting covered by invariants |

Static analysis: **Slither reports 0 results**; each finding was fixed or annotated in place with a one-line reason.

**Out of scope:** multi-block MEV by block builders, fee-on-transfer and rebasing tokens, pools with other hooks, governance and upgrades (there are none), and losses larger than the bond.

## Limitations and scaling

- **Protection is capped at the bond.** If the shortfall beyond the band exceeds the bond, depositors are covered only up to the bond.
- **The benchmark is "passive LP", not "profit".** In a falling market both can lose. Oath measures skill relative to the passive alternative, not absolute returns.
- **Vault size is tied to pool depth.** The benchmark may hold at most 0.25% of the pool's active liquidity at the start: about 1% of TVL on the demo pool, or about $40,554 at the Nov 8 block.
- **Multi-block manipulation** by block builders is out of scope; the guard is intra-block.

### Scaling beyond the cap

**Why there is a cap.** The benchmark is hypothetical, so it never moves the pool the way a real full-range position of its size would. Under arbitrage-driven flow, where the price is set by arbitrage, this makes no difference at any size we measured: fees to the wei at 0.1% and 1% of TVL, 0.00 bps total-value error up to 10%. Under fixed-size flow, where swap amounts are fixed, the total-value error grows with the vault's share of the pool:

| Vault size (share of TVL) | Total-value error, fixed-size flow | Total-value error, arbitrage flow |
| --- | --- | --- |
| 0.1% | 3.38 bps | 0.00 bps |
| 1% | 33.96 bps | 0.00 bps |
| 10% | 116.15 bps | 0.00 bps |

At 1% the error sits just inside the 35 bps band, which is why the cap is 0.25% of active liquidity. Real ETH/USDC flow is probably mostly arbitrage, but F3 cannot measure the mix, so the true error is bounded between the two models.

**What the error is.** Almost all of it is the end price differing between the two worlds (a real position changes how far fixed-size swaps move the price), not fees. Fees alone are understated by 2.4% / 21% / 74% at 0.1% / 1% / 10% of TVL, but fees are small over an epoch (about 6 bps a week on this pool, F2), so they barely move total value.

**Above the cap.** Under fixed-size flow the error would exceed the band (116 bps at 10% of TVL against 35 bps), so the verdict could reward or punish measurement error instead of skill.

**Ways to go bigger** (none built):

- The cap already scales with pool depth, so deeper pools allow proportionally larger vaults.
- Widen the band with the vault's share of the pool: about 116 bps would be needed at 10% of TVL under worst-case flow, a looser test of skill.
- Split capital across several Oath pools.

A fee "dilution correction" does **not** help: it leaves the total-value error unchanged (33.98 / 116.24 bps) and over-pays the benchmark under arbitrage flow (+23% of fees at 1% of TVL).

## Testing and coverage

- **302 local tests**: unit, fuzz (256 runs each) and invariant, all against the real Uniswap v4 `PoolManager`. No mock `PoolManager` anywhere.
- **21 mainnet fork tests** on pinned blocks: F1–F4, a full epoch on a cloned mainnet ETH/USDC pool, wash-trading and donation-griefing attacks, and demo seed and replay checks.
- **8 invariants** over random deposits, withdrawals, bond moves, epoch starts, rebalances and settlements, mixed with outside swaps, donations, liquidity changes and direct transfers to the vault (64 runs × depth 200 by default):

  | | Invariant |
  | --- | --- |
  | I1 | The vault's token1 balance always covers the bond |
  | I2 | No liquidity in the pool while the vault is OPEN |
  | I3 | Share supply equals the sum of balances and changes only through deposit, withdraw and fee minting |
  | I4 | No outside actor can reduce what a depositor can redeem |
  | I5 | The hook never returns a delta and never reverts other users' actions |
  | I6 | The accumulator equals a brute-force Σ tick · dt |
  | I7 | Settlement is deterministic with or without post-epoch swaps |
  | — | The vault's lifecycle state matches the hook's epoch state |

  The suite found one bug, since fixed: a dust vault whose benchmark rounded to zero could get stuck.
- **Cross-checked against the reference model.** Valuation vectors come from `oath_math.py`; an on-chain replay of the Nov 8–15 price move matches the model within $0.01.
- **Mutation-checked.** New logic was verified by breaking the line and confirming a test fails.

**Coverage** (`forge coverage --ir-minimum`, local suites):

| File | Lines | Branches | Functions |
| --- | --- | --- | --- |
| `OathHook.sol` | 100% (115/115) | 100% (20/20) | 100% (20/20) |
| `OathVault.sol` | 97.62% (246/252) | 96.55% (56/58) | 100% (42/42) |
| `OathFactory.sol` | 100% (31/31) | 100% (12/12) | 100% (6/6) |
| `OathVaultDeployer.sol` | 100% (5/5) | 100% (1/1) | 100% (2/2) |
| `BenchmarkLib.sol` | 100% (23/23) | n/a | 100% (4/4) |
| `SettlementLib.sol` | 100% (12/12) | 100% (5/5) | 100% (1/1) |
| `ValuationLib.sol` | 100% (20/20) | 100% (4/4) | 100% (4/4) |
| **Total `src/`** | **98.69% (452/458)** | **98.00% (98/100)** | **100% (79/79)** |

`--ir-minimum` maps some internal-call lines imprecisely, so a few reached lines may show as uncovered.

## Gas

Execution gas of one call, without the 21,000 transaction base cost, against the real `PoolManager` in a pool as deep as the real ETH/USDC pool.

| Operation | Gas |
| --- | --- |
| Hook overhead per swap: later swap in the same block (warm) | 4,701 |
| Hook overhead per swap: first swap of a block (warm) | 10,480 |
| Hook overhead per swap: first swap of a block (cold) | 20,980 |
| Hook overhead per swap: the swap that records checkpoints and the snapshot (once per epoch) | 101,209 |
| Benchmark checkpoint on the real mainnet pool (F4, cold) | 16,184 |
| `startEpoch` (cold) | 482,779 |
| `rebalance` (cold) | 261,525 |
| `settle`, inside the band (cold) | 683,287 |
| `settle`, bond payout (cold) | 584,778 |
| `settle`, performance fee (cold) | 750,866 |

Sources: `OathHookSwapGasTest` in [`test/unit/OathHook.Oracle.t.sol`](test/unit/OathHook.Oracle.t.sol), [`test/fork/F4_Gas.t.sol`](test/fork/F4_Gas.t.sol), and [`snapshots/OathVaultGasTest.json`](snapshots/OathVaultGasTest.json).

## Getting started

**Requirements:** [Foundry](https://book.getfoundry.sh/) (tested with 1.8.1), Python 3 (reference model), Node.js 18+ (results page).

```bash
git clone --recurse-submodules https://github.com/Jash-Bohare/Oath.git    # or `forge install` in an existing clone
cd Oath
forge build
forge test --no-match-path "test/fork/*"                                  # unit, fuzz and invariant suites
```

**Mainnet fork tests** (pinned blocks; needs an archive RPC):

```bash
cp .env.example .env        # set ETH_RPC_URL
source .env
forge test --match-path "test/fork/*" --fork-url $ETH_RPC_URL -vv
```

**Reference model and worked examples:**

```bash
python3 script/reference/oath_math.py
```

**Real-data replay** (the swap files are already in `demo/swaps/`; writes `demo/results/*.json`):

```bash
FOUNDRY_PROFILE=demo forge script script/demo/Replay.s.sol --fork-url $ETH_RPC_URL    # env: WINDOW, STRATEGY, MODE
```

**Results page:**

```bash
cd frontend && npm install && npm run dev
```

**Deploy** (mines a CREATE2 salt for the hook's flagged address, deploys the hook through the deterministic deployer, then the factory):

```bash
POOL_MANAGER=0x00b036b58a818b1bc34d502d3fe730db729e62ac \
  forge script script/Deploy.s.sol --rpc-url unichain_sepolia --account <keystore> --broadcast --verify
```

**Low-memory machines.** `via_ir` builds are memory-hungry. With under 8 GB of RAM, build `src/` first (`forge build src`) and then the rest, and run `forge coverage` in batches of test files, merging the LCOV reports (that is how the coverage above was produced).

## Deployments

**Unichain Sepolia** (chain id 1301), Uniswap v4 `PoolManager` [`0x00b036b58a818b1bc34d502d3fe730db729e62ac`](https://sepolia.uniscan.xyz/address/0x00b036b58a818b1bc34d502d3fe730db729e62ac):

| Contract | Address | Verified source |
| --- | --- | --- |
| `OathHook` | `0x0826be5c6bA1966C7c3924819871634012EEeaA0` | [Sourcify](https://repo.sourcify.dev/1301/0x0826be5c6bA1966C7c3924819871634012EEeaA0) · [Blockscout](https://unichain-sepolia.blockscout.com/address/0x0826be5c6bA1966C7c3924819871634012EEeaA0?tab=contract) |
| `OathFactory` | `0x2D848D5ED1424F1D830697242b31D6ddadf4052d` | [Sourcify](https://repo.sourcify.dev/1301/0x2D848D5ED1424F1D830697242b31D6ddadf4052d) · [Blockscout](https://unichain-sepolia.blockscout.com/address/0x2D848D5ED1424F1D830697242b31D6ddadf4052d?tab=contract) |
| `OathVaultDeployer` (created by the factory) | `0x8504D48aaB3E9847840081736BfED65Ec3567944` | [Sourcify](https://repo.sourcify.dev/1301/0x8504D48aaB3E9847840081736BfED65Ec3567944) · [Blockscout](https://unichain-sepolia.blockscout.com/address/0x8504D48aaB3E9847840081736BfED65Ec3567944?tab=contract) |

The hook's address ends in `…EAA0`: its low 14 bits are exactly its permission flags (`0x2AA0`), mined by [`script/Deploy.s.sol`](script/Deploy.s.sol). All three are source-verified on [Sourcify](https://sourcify.dev/) and [Blockscout](https://unichain-sepolia.blockscout.com/) (chain 1301). Deployment record: [`broadcast/Deploy.s.sol/1301/`](broadcast/Deploy.s.sol/1301).

**Results page:** [oath-bjm.pages.dev](https://oath-bjm.pages.dev/)

## What makes Oath different

Paying a curator relative to a passive LP, with a bond for underperformance, is a natural idea for this theme. What Oath adds is a benchmark that is **exact, capital-free and measured**:

- **Exact without capital or heuristics.** No liquidity is set aside for a control position, and no cap or estimate is applied to the benchmark's fees. It is two fee-growth reads plus closed-form maths, and on mainnet it equals a real full-range position to the wei (F1, F2). Wash trading needs no special handling, because the benchmark earns the same fee growth the wash trades create.
- **A measured error budget.** We replayed real swaps to bound how far a hypothetical benchmark can drift from a real one (F3), derived the band and the size cap from that measurement, and stated the limits above the cap.
- **Keeperless and exact at the boundary.** The first pool action at or after the epoch end freezes fee growth, so settlement never depends on a keeper being on time, and post-epoch activity cannot change the result.
- **Cheap enough to run on every swap:** 4,701 gas for a later swap in the same block and 10,480 for the first swap of a block (warm).

## Roadmap

- Multiple competing curators per pool
- Reputation-weighted AUM
- Strategy migration between vaults
- Unichain mainnet deployment

## Repository structure

```
src/
  OathHook.sol                 the referee: accumulator, checkpoints, boundary snapshot, guard
  OathVault.sol                shares, bond, position, epochs, settlement
  OathFactory.sol              atomic vault + pool creation, parameter bounds
  OathVaultDeployer.sol        deploys vaults for the factory (keeps it under the EIP-170 size limit)
  interfaces/                  IOathHook, IOathVault, IOathFactory
  libraries/                   BenchmarkLib, ValuationLib, SettlementLib (pure)
test/
  unit/                        per-contract suites, fuzz tests, gas
  invariant/                   handler-driven invariant suite
  fork/                        mainnet fork tests: F1–F4, end-to-end, attacks, demo
script/
  Deploy.s.sol                 testnet deployment
  demo/                        seed and replay scripts for the real-data backtest
  reference/oath_math.py       reference model
demo/                          swap fetchers, recorded swaps, liquidity layouts, results
frontend/                      results page (React + Vite)
MATH.md                        the specification
```

## License

MIT
