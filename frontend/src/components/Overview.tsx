import { REPO_URL, FACTS, LOCAL_TESTS } from "../facts";
import { num } from "../format";
import type { Run } from "../data";

export function TopBar() {
  return (
    <header className="nav-wrap">
      <div className="wrap nav">
        <a className="logo" href="#top">Oath</a>
        <nav className="links" aria-label="Sections">
          <a href="#how">How it works</a>
          <a href="#hook">The hook</a>
          <a href="#results">Results</a>
          <a href="#fair">Fairness</a>
          <a className="gh" href={REPO_URL} target="_blank" rel="noopener noreferrer">GitHub ↗</a>
        </nav>
      </div>
    </header>
  );
}

export function Seal() {
  return (
    <svg className="seal" viewBox="0 0 120 120" aria-hidden="true">
      <defs><path id="seal-ring" d="M60,60 m-45,0 a45,45 0 1,1 90,0 a45,45 0 1,1 -90,0" /></defs>
      <circle cx="60" cy="60" r="58" fill="none" stroke="currentColor" strokeWidth="1.2" />
      <circle cx="60" cy="60" r="54.5" fill="none" stroke="currentColor" strokeWidth=".6" />
      <circle cx="60" cy="60" r="33" fill="none" stroke="currentColor" strokeWidth="1" />
      <g className="ring">
        <text className="seal-ring"><textPath href="#seal-ring">MEASURED ON-CHAIN · SETTLED EVERY EPOCH ·</textPath></text>
      </g>
      <text x="60" y="61" textAnchor="middle" className="seal-o">O</text>
      <text x="60" y="76" textAnchor="middle" className="seal-b">BONDED</text>
    </svg>
  );
}

/** Hero and proof strip. The swap count is summed from the real swap files of each replayed window. */
export function Hero({ runs }: { runs: Run[] }) {
  const perWindow = new Map(runs.map((r) => [r.window, r.swaps]));
  const swaps = [...perWindow.values()].reduce((a, b) => a + b, 0);
  return (
    <>
      <section className="wrap hero" id="top">
        <div className="hero-text">
          <span className="lbl">Uniswap v4 hook · UHI11 Hookathon · Active management &amp; curation</span>
          <h1 className="display">Curators get paid only when they beat passive.</h1>
          <p className="lead">
            Oath is a Uniswap v4 hook and vault. The curator posts a bond. Every day the hook measures the vault against
            the same money held as a passive full-range LP, and settles the difference on-chain: a fee for real
            outperformance, the bond for losses.
          </p>
          <div className="cta">
            <a className="btn primary" href="#results">See the results ↓</a>
            <a className="btn" href={REPO_URL} target="_blank" rel="noopener noreferrer">Read the code ↗</a>
          </div>
        </div>
        <Seal />
      </section>
      <div className="wrap">
        <div className="stats">
          <div title={FACTS[0].source}><span className="big">{FACTS[0].value}</span><span className="lbl">{FACTS[0].label}</span></div>
          <div title={FACTS[1].source}><span className="big">{FACTS[1].value}</span><span className="lbl">{FACTS[1].label}</span></div>
          <div><span className="big">{num(LOCAL_TESTS, 0)} tests</span><span className="lbl">Unit, fuzz, invariant, plus mainnet fork</span></div>
          <div><span className="big">{num(swaps, 0)} swaps</span><span className="lbl">Real ETH/USDC mainnet swaps replayed</span></div>
        </div>
      </div>
    </>
  );
}

export function HowItWorks({ bandBps, feePct }: { bandBps: number; feePct: number }) {
  return (
    <section className="block" id="how">
      <div className="sh"><h2>How it works</h2><p>The problem, and the three steps Oath adds to every vault.</p></div>
      <div className="how">
        <div className="problem">
          <span className="lbl">Why it matters</span>
          <p>Liquidity vault curators charge fees whether or not they add value. Depositors cannot tell skill from luck, or from what they would have earned by simply providing passive liquidity.</p>
          <p>Oath makes the curator's claim checkable on-chain and puts the curator's own money behind it. Small daily noise is ignored, so depositors never pay for luck.</p>
        </div>
        <ol className="steps">
          <li><span className="k">1</span><div><b>The curator posts a bond</b><span>Before managing depositors' money, the curator locks up collateral of their own.</span></div></li>
          <li><span className="k">2</span><div><b>Every day, the hook checks the score</b><span>It compares the vault with the same money held as a passive full-range LP, exactly, on-chain.</span></div></li>
          <li><span className="k">3</span><div><b>The difference is settled</b><span>Beat passive beyond a {bandBps} bps band and the curator earns {feePct}% of the excess. Fall behind and the bond pays depositors.</span></div></li>
        </ol>
      </div>
    </section>
  );
}

/** What the hook does in each callback (see src/OathHook.sol) and the settlement rule (MATH.md §9, SettlementLib). */
export function InsideHook({ bandBps, feePct }: { bandBps: number; feePct: number }) {
  return (
    <section className="block" id="hook">
      <div className="sh"><h2>Inside the hook</h2><p>What runs on-chain, and the rule every settlement follows.</p></div>
      <div className="hook">
        <div className="block" style={{ gap: "var(--s3)" }}>
          <span className="lbl">Hook callbacks</span>
          <table className="cb">
            <colgroup><col style={{ width: "42%" }} /><col /></colgroup>
            <tbody>
              <tr><td className="l"><code>beforeInitialize</code></td><td className="l">Only the Oath factory can create an Oath pool, after registering its vault. Starts the TWAP accumulator.</td></tr>
              <tr><td className="l"><code>beforeSwap</code><br /><code>beforeDonate</code></td><td className="l">Observe only, never change the trade. Advance the TWAP and record any due epoch checkpoint and fee-growth snapshot before the price or fees move. No keeper needed.</td></tr>
              <tr><td className="l"><code>beforeAddLiquidity</code><br /><code>beforeRemoveLiquidity</code></td><td className="l">Other LPs are never restricted. The vault's own changes revert if the price was pushed earlier in the same block.</td></tr>
            </tbody>
          </table>
        </div>
        <div className="formula">
          <span className="lbl">Settlement rule, each epoch</span>
          <pre>
            <span className="muted">band</span>{`  = ${bandBps} bps × benchmark\n`}
            <span className="muted">gap</span>{`   = vault − benchmark\n\n`}
            {`gap > +band   `}<span className="gain">{`curator fee = ${feePct}% × (gap − band)`}</span>{`\n`}
            {`gap < −band   `}<span className="loss">{`bond pays   = −gap − band, up to the bond`}</span>{`\n`}
            {`otherwise     nothing moves`}
          </pre>
          <span className="sub">
            Both sides are marked at the epoch-end TWAP. The fee is paid as new vault shares. Full derivation in{" "}
            <a href={`${REPO_URL}/blob/main/MATH.md`} target="_blank" rel="noopener noreferrer">MATH.md ↗</a>
          </span>
        </div>
      </div>
      <div className="parts">
        <div><b>OathHook</b><span>The referee: TWAP, checkpoints, fee-growth snapshot, same-block guard.</span></div>
        <div><b>OathVault</b><span>Shares, the curator's bond, rebalancing, permissionless settlement.</span></div>
        <div><b>OathFactory</b><span>Creates each vault and its pool together, with bounded parameters.</span></div>
        <div><b>Pure libraries</b><span>ValuationLib, BenchmarkLib, SettlementLib: small and readable.</span></div>
      </div>
    </section>
  );
}
