import { useEffect, useMemo, useState } from "react";
import { loadRuns, windowsOf, type Run, type Strategy } from "./data";
import { useReplay } from "./useReplay";
import { FilterBar } from "./components/FilterBar";
import { ResultSummary } from "./components/ResultSummary";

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

  return (
    <>
      <FilterBar
        runs={runs}
        windows={windows}
        window={sel.window}
        strategy={sel.strategy}
        onWindow={onWindow}
        onStrategy={(s) => setSel({ ...sel, strategy: s })}
        onReplay={replay}
      />
      <main className="wrap page">
        <ResultSummary run={run} t={t} />
      </main>
    </>
  );
}
