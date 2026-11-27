import { useEffect, useMemo, useState } from "react";
import { loadRuns, windowsOf, type Run, type Strategy } from "./data";
import { useReplay } from "./useReplay";
import { FilterBar } from "./components/FilterBar";
import { ResultSummary } from "./components/ResultSummary";
import { MainChart } from "./components/MainChart";
import { SettlementTable } from "./components/SettlementTable";
import { BondMeter } from "./components/BondMeter";
import { FairnessPanel } from "./components/FairnessPanel";
import { Hero, HowItWorks, InsideHook, TopBar } from "./components/Overview";

export default function App() {
  const [runs, setRuns] = useState<Run[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sel, setSel] = useState<{ window: string; strategy: Strategy } | null>(null);

  useEffect(() => {
    loadRuns()
      .then((rs) => {
        setRuns(rs);
        setSel({ window: windowsOf(rs)[0], strategy: "tight" });
      })
      .catch((e: Error) => setError(e.message));
  }, []);

  const windows = useMemo(() => (runs ? windowsOf(runs) : []), [runs]);
  const run = runs && sel ? runs.find((r) => r.window === sel.window && r.strategy === sel.strategy) : undefined;
  const { t, replay } = useReplay(run);

  if (error) return <p className="wrap load">Could not load the replay results: {error}</p>;
  if (!runs || !sel || !run) return <p className="wrap load">Loading the replay results…</p>;

  const onWindow = (w: string) => {
    const keep = runs.some((r) => r.window === w && r.strategy === sel.strategy);
    setSel({ window: w, strategy: keep ? sel.strategy : "tight" });
  };

  const { bandBps, perfFeeBps } = run.params;
  const feePct = perfFeeBps / 100;

  return (
    <>
      <TopBar />
      <Hero runs={runs} />
      <main className="wrap page">
        <HowItWorks bandBps={bandBps} feePct={feePct} />
        <InsideHook bandBps={bandBps} feePct={feePct} />
        <section className="block" id="results">
          <div className="sh">
            <h2>Results on real data</h2>
            <p>
              We replayed real ETH/USDC swaps from Ethereum mainnet through Oath on a fork, with three curator
              strategies. Pick a window and a curator.
            </p>
          </div>
        </section>
      </main>
      <FilterBar
        runs={runs}
        windows={windows}
        window={sel.window}
        strategy={sel.strategy}
        onWindow={onWindow}
        onStrategy={(s) => setSel({ ...sel, strategy: s })}
        onReplay={replay}
      />
      <main className="wrap page results">
        <ResultSummary run={run} t={t} />
        <section className="block">
          <div className="sh">
            <h2>Vault against the passive benchmark</h2>
            <p>
              Each column is one day. <span className="mouse">Hover</span>
              <span className="touch">Tap</span> the chart for hourly values.
            </p>
          </div>
          <div className="legend">
            <span><i className="sw" style={{ borderColor: "var(--vault)" }} />Vault</span>
            <span><i className="sw" style={{ borderColor: "var(--bench)" }} />Passive benchmark</span>
            <span><i className="hs" />No-fee band</span>
            <span><i className="dm" style={{ background: "var(--loss)", borderColor: "var(--loss)" }} />Bond paid</span>
            <span><i className="dm" style={{ background: "var(--gain)", borderColor: "var(--gain)" }} />Fee earned</span>
            <span><i className="dm" style={{ borderColor: "var(--bench)" }} />Inside band</span>
          </div>
          <MainChart run={run} t={t} />
          <p className="caption">
            A shows both values in USD, sampled every hour of the replay. B shows the gap between them. The benchmark
            restarts at the vault's value each day, so the gap starts at zero. At day's end: inside the hatched band
            nothing happens, below it the bond pays, above it the curator earns a fee.
          </p>
        </section>
        <section className="block">
          <div className="sh">
            <h2>Daily settlements</h2>
            <p>One row per on-chain settlement: what the curator owed or earned that day, in USD.</p>
          </div>
          <SettlementTable run={run} t={t} />
        </section>
        <div className="pair">
          <BondMeter run={run} t={t} />
          <FairnessPanel />
        </div>
        <footer className="foot">
          <span>Every figure above is read from the replay results in demo/results and the swap files in demo/swaps.</span>
          <span>PoolManager 0x000000000004444c5dc75cB358380D2e3dE08A90</span>
        </footer>
      </main>
    </>
  );
}
