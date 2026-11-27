import { useEffect, useRef, useState } from "react";
import { STRATEGIES, STRATEGY_NAME, windowKind, type Run, type Strategy } from "../data";
import { pct, range } from "../format";

interface Props {
  runs: Run[];
  windows: string[];
  window: string;
  strategy: Strategy;
  onWindow: (w: string) => void;
  onStrategy: (s: Strategy) => void;
  onReplay: () => void;
}

export function FilterBar({ runs, windows, window: current, strategy, onWindow, onStrategy, onReplay }: Props) {
  const firstOf = (w: string) => runs.find((r) => r.window === w)!;
  return (
    <div className="bar-wrap">
      <div className="wrap">
        <div className="bar" role="group" aria-label="Choose a run">
          <div className="field f-win">
            <span className="lbl" id="win-lbl">Market window</span>
            <WindowSelect windows={windows} value={current} runOf={firstOf} onChange={onWindow} />
          </div>
          <div className="field">
            <span className="lbl">Curator strategy</span>
            <div className="ctl seg">
              {STRATEGIES.map((s) => {
                const available = runs.some((r) => r.window === current && r.strategy === s);
                return (
                  <button
                    key={s}
                    aria-pressed={s === strategy}
                    disabled={!available}
                    title={available ? undefined : "Not run in this window"}
                    onClick={() => onStrategy(s)}
                  >
                    {STRATEGY_NAME[s]}
                  </button>
                );
              })}
            </div>
          </div>
          <button className="replay" onClick={onReplay}>
            <span aria-hidden="true">↻</span> Replay
          </button>
        </div>
      </div>
    </div>
  );
}

function WindowSelect(props: { windows: string[]; value: string; runOf: (w: string) => Run; onChange: (w: string) => void }) {
  const { windows, value, runOf, onChange } = props;
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, []);

  const label = (w: string) => {
    const r = runOf(w);
    return `${range(r.t0, r.t1)} · ETH ${pct(r.ethMove)} · ${windowKind(r)}`;
  };
  const toggle = () => {
    setActive(windows.indexOf(value));
    setOpen((o) => !o);
  };
  const pick = (w: string) => {
    onChange(w);
    setOpen(false);
    button.current?.focus();
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) return toggle();
      const d = e.key === "ArrowDown" ? 1 : -1;
      setActive((a) => (a + d + windows.length) % windows.length);
    } else if ((e.key === "Enter" || e.key === " ") && open) {
      e.preventDefault();
      pick(windows[active]);
    } else if (e.key === "Escape") setOpen(false);
  };

  return (
    <div className="dd" ref={root}>
      <button
        ref={button}
        className="ctl dd-btn"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-labelledby="win-lbl"
        aria-activedescendant={open ? `win-opt-${active}` : undefined}
        onClick={toggle}
        onKeyDown={onKey}
      >
        <span>{label(value)}</span>
        <svg width="12" height="8" viewBox="0 0 12 8" aria-hidden="true">
          <path d="M1 1l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.8" />
        </svg>
      </button>
      {open && (
        <ul className="dd-list" role="listbox" aria-labelledby="win-lbl">
          {windows.map((w, k) => {
            const r = runOf(w);
            const kind = windowKind(r);
            return (
              <li
                key={w}
                id={`win-opt-${k}`}
                role="option"
                aria-selected={w === value}
                className={k === active ? "act" : undefined}
                onMouseEnter={() => setActive(k)}
                onClick={() => pick(w)}
              >
                <span className="chk">✓</span>
                <span>{range(r.t0, r.t1)}</span>
                <span className="mv">ETH {pct(r.ethMove)}</span>
                <span className={`chip${kind === "calm" ? "" : " crash"}`}>{kind}</span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
