import { useLayoutEffect, useRef, useState } from "react";
import type { Epoch, Run, Sample } from "../data";
import { day, hm, num, signed } from "../format";

/** Round tick values covering [lo, hi] with about n steps. */
function niceTicks(lo: number, hi: number, n: number) {
  const raw = (hi - lo) / n;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw)!;
  const a = Math.floor(lo / step) * step;
  const b = Math.ceil(hi / step) * step;
  const ticks: number[] = [];
  for (let v = a; v <= b + step / 1e6; v += step) ticks.push(+v.toFixed(6));
  return { lo: a, hi: b, ticks };
}

const outcome = (e: Epoch) => (e.payout > 0 ? "paid" : e.fee > 0 ? "fee" : "inside");
const COLOR = { paid: "var(--loss)", fee: "var(--gain)", inside: "var(--bench)" } as const;

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

/**
 * Panel A: vault NAV and passive benchmark (USD). Panel B: their gap, with each epoch's no-fee band hatched.
 * One column per epoch runs through both panels. Drawn at the container's pixel width so text stays legible.
 */
export function MainChart({ run, t }: { run: Run; t: number }) {
  const [ref, width] = useWidth();
  const [hover, setHover] = useState<Sample | null>(null);
  const W = Math.max(300, width);
  const compact = W < 640;
  const E = run.epochs;
  const S = run.series;

  const L = compact ? 46 : 76, R = W - 12;
  const HB = compact ? 46 : 60;
  const AT = HB + (compact ? 40 : 44), AB = AT + (compact ? 170 : 220);
  const BT = AB + (compact ? 56 : 64), BB = BT + (compact ? 160 : 200);
  const XL = BB + (compact ? 20 : 24), H = XL + 10;

  const x = (s: number) => L + ((s - run.t0) / (run.t1 - run.t0)) * (R - L);
  const colW = (R - L) / E.length;
  const values = S.flatMap((s) => [s.navLive, s.benchLive]);
  const V = niceTicks(Math.min(...values), Math.max(...values), 4);
  const y = (v: number) => AB - ((v - V.lo) / (V.hi - V.lo)) * (AB - AT);
  const gaps = [0, ...E.flatMap((e) => [e.band, -e.band, e.diff]), ...S.filter((s) => s.t >= run.t0).map((s) => s.navLive - s.benchLive)];
  const G = niceTicks(Math.min(...gaps), Math.max(...gaps), 4);
  const yg = (v: number) => BB - ((v - G.lo) / (G.hi - G.lo)) * (BB - BT);
  const yLabel = (v: number) => (compact ? `${(v / 1000).toFixed(v % 1000 ? 1 : 0)}k` : num(v, 0));
  const P = (v: number) => v.toFixed(1);

  const done = (e: Epoch) => e.end <= t;
  const complete = t >= run.t1;
  let head = S[0];
  for (const s of S) if (s.t <= t) head = s;
  const headX = x(Math.min(t, run.t1));

  const onMove = (ev: React.PointerEvent) => {
    const box = (ev.currentTarget as Element).closest(".fig")!.getBoundingClientRect();
    const px = ev.clientX - box.left;
    const at = run.t0 + ((px - L) / (R - L)) * (run.t1 - run.t0);
    let best = S[0];
    for (const s of S) if (Math.abs(s.t - at) < Math.abs(best.t - at)) best = s;
    setHover(best);
  };

  const ticksX = [run.t0, ...E.map((e) => e.end)];
  const every = colW < 62 ? 2 : 1;
  const hx = hover ? x(hover.t) : 0;

  return (
    <div className="fig" ref={ref}>
      {width > 0 && (
        <svg viewBox={`0 0 ${W} ${H}`} className={compact ? "compact" : undefined} role="img"
          aria-label="Vault value and passive benchmark per day, and the gap between them with each settlement">
          <defs>
            <pattern id="hatch" patternUnits="userSpaceOnUse" width="6" height="6" patternTransform="rotate(45)">
              <line x1="0" y1="0" x2="0" y2="6" style={{ stroke: "var(--ink-3)" }} strokeWidth="1" />
            </pattern>
            <clipPath id="reveal">
              <rect x={L - 3} y={0} width={Math.max(0, headX - L + 3)} height={H} />
            </clipPath>
          </defs>

          {E.map((e, k) => {
            const xs = x(e.start), xe = k < E.length - 1 ? x(E[k + 1].start) : R, cx = (xs + x(e.end)) / 2;
            const o = outcome(e);
            const headText = colW >= 150 ? `DAY ${k + 1} · ${day(e.start).toUpperCase()}` : colW >= 80 ? `D${k + 1} · ${day(e.start).toUpperCase()}` : `D${k + 1}`;
            const outText = colW >= 150
              ? o === "paid" ? `BOND PAID −${num(e.payout)}` : o === "fee" ? `FEE +${num(e.fee)}` : "INSIDE BAND"
              : o === "paid" ? `−${num(e.payout)}` : o === "fee" ? `+${num(e.fee)}` : "inside";
            return (
              <g key={`col-${k}`}>
                {k % 2 === 1 && <rect x={xs} y={0} width={xe - xs} height={BB} style={{ fill: "var(--zebra)" }} />}
                <text className="ep" x={cx} y={compact ? 18 : 22} textAnchor="middle">{headText}</text>
                <g className={`settle${done(e) ? " on" : ""}`}>
                  <text className="out" x={cx} y={compact ? 36 : 44} textAnchor="middle" style={{ fill: COLOR[o] }}>{outText}</text>
                </g>
              </g>
            );
          })}

          {ticksX.map((s, k) => (
            <g key={`tx-${k}`}>
              <line x1={x(s)} x2={x(s)} y1={0} y2={BB + 5} style={{ stroke: "var(--rule)" }} />
              {(k % every === 0 || k === ticksX.length - 1) && (
                <text x={x(s)} y={XL} textAnchor={k === 0 ? "start" : k === ticksX.length - 1 ? "end" : "middle"}>
                  {day(s)}{colW >= 120 ? ` ${hm(s)}` : ""}
                </text>
              )}
            </g>
          ))}
          <line x1={L} x2={R} y1={HB} y2={HB} style={{ stroke: "var(--ink)" }} />

          <PanelTitle k="A" x={L} y={AT - 16} text={compact ? "VALUE, USD" : "VALUE OF THE VAULT AND OF THE PASSIVE BENCHMARK, USD"} />
          <PanelTitle k="B" x={L} y={BT - 16} text={compact ? "GAP = VAULT − BENCHMARK" : "GAP = VAULT − BENCHMARK, USD · STARTS AT ZERO EACH DAY"} />

          {V.ticks.map((v) => (
            <g key={`va-${v}`}>
              <line x1={L} x2={R} y1={y(v)} y2={y(v)} style={{ stroke: "var(--grid)" }} />
              <text x={L - 8} y={y(v) + 4} textAnchor="end">{yLabel(v)}</text>
            </g>
          ))}
          {G.ticks.map((v) => (
            <g key={`gb-${v}`}>
              <line x1={L} x2={R} y1={yg(v)} y2={yg(v)} style={{ stroke: v === 0 ? "var(--ink)" : "var(--grid)" }} />
              <text x={L - 8} y={yg(v) + 4} textAnchor="end">{v > 0 ? "+" : v < 0 ? "−" : ""}{num(v, 0)}</text>
            </g>
          ))}

          {E.map((e, k) => (
            <g key={`band-${k}`}>
              <rect x={x(e.start)} width={x(e.end) - x(e.start)} y={yg(e.band)} height={yg(-e.band) - yg(e.band)} fill="url(#hatch)" opacity={0.7} />
              <line x1={x(e.start)} x2={x(e.end)} y1={yg(e.band)} y2={yg(e.band)} style={{ stroke: "var(--ink-3)" }} />
              <line x1={x(e.start)} x2={x(e.end)} y1={yg(-e.band)} y2={yg(-e.band)} style={{ stroke: "var(--ink-3)" }} />
            </g>
          ))}

          {/* Lines are drawn per epoch: the benchmark restarts at the vault's value when each epoch opens. */}
          <g clipPath="url(#reveal)">
            {E.map((e, k) => {
              const pts = S.filter((s) => s.t > e.start && s.t < e.end);
              const first = pts[0] ?? { navLive: e.navEnd, benchLive: e.benchEnd };
              const path = (f: (s: { navLive: number; benchLive: number }) => number, end: number) =>
                `M${P(x(e.start))} ${P(f(first))}` + pts.map((s) => `L${P(x(s.t))} ${P(f(s))}`).join("") + `L${P(x(e.end))} ${P(end)}`;
              const gap = `M${P(x(e.start))} ${P(yg(0))}` + pts.map((s) => `L${P(x(s.t))} ${P(yg(s.navLive - s.benchLive))}`).join("") + `L${P(x(e.end))} ${P(yg(e.diff))}`;
              return (
                <g key={`ln-${k}`}>
                  <path d={path((s) => y(s.benchLive), y(e.benchEnd))} fill="none" style={{ stroke: "var(--bench)" }} strokeWidth={2} />
                  <path d={path((s) => y(s.navLive), y(e.navEnd))} fill="none" style={{ stroke: "var(--vault)" }} strokeWidth={2.5} strokeLinejoin="round" />
                  <path d={gap} fill="none" style={{ stroke: "var(--vault)" }} strokeWidth={2.25} strokeLinejoin="round" />
                </g>
              );
            })}
          </g>

          {E.map((e, k) => {
            const o = outcome(e), m = compact ? 5 : 7, cx = x(e.end), cy = yg(e.diff);
            return (
              <g key={`mk-${k}`} className={`settle${done(e) ? " on" : ""}`}>
                <rect x={cx - m} y={cy - m} width={2 * m} height={2 * m} transform={`rotate(45 ${cx} ${cy})`} strokeWidth={2}
                  style={{ fill: o === "inside" ? "var(--paper)" : COLOR[o], stroke: COLOR[o] }} />
              </g>
            );
          })}

          {!complete && (
            <g>
              <line x1={headX} x2={headX} y1={HB} y2={BB} style={{ stroke: "var(--ink)" }} />
              <circle cx={headX} cy={y(head.navLive)} r={5} strokeWidth={2} style={{ fill: "var(--vault)", stroke: "var(--paper)" }} />
              <circle cx={headX} cy={yg(head.navLive - head.benchLive)} r={5} strokeWidth={2} style={{ fill: "var(--vault)", stroke: "var(--paper)" }} />
            </g>
          )}

          {hover && (
            <g>
              <line x1={hx} x2={hx} y1={HB} y2={BB} style={{ stroke: "var(--ink-2)" }} strokeDasharray="3 3" />
              <circle cx={hx} cy={y(hover.navLive)} r={4} style={{ fill: "var(--vault)" }} />
              <circle cx={hx} cy={y(hover.benchLive)} r={4} style={{ fill: "var(--bench)" }} />
              <circle cx={hx} cy={yg(hover.navLive - hover.benchLive)} r={4} style={{ fill: "var(--vault)" }} />
            </g>
          )}
          <rect x={L} y={HB} width={R - L} height={BB - HB} fill="transparent"
            onPointerMove={onMove} onPointerDown={onMove} onPointerLeave={() => setHover(null)} />
        </svg>
      )}
      {hover && <Tooltip s={hover} x={hx} width={W} top={HB + 8} />}
    </div>
  );
}

function PanelTitle({ k, x, y, text }: { k: string; x: number; y: number; text: string }) {
  return (
    <g>
      <rect x={x} y={y - 13} width={18} height={17} style={{ fill: "var(--ink)" }} />
      <text className="pkey" x={x + 9} y={y} textAnchor="middle">{k}</text>
      <text className="ptitle" x={x + 26} y={y}>{text}</text>
    </g>
  );
}

function Tooltip({ s, x, width, top }: { s: Sample; x: number; width: number; top: number }) {
  const gap = s.navLive - s.benchLive;
  const TIP_W = 200;
  const left = Math.max(0, Math.min(width - TIP_W, x > width / 2 ? x - TIP_W - 14 : x + 14));
  return (
    <div className="tip" style={{ left, top, width: TIP_W }}>
      <span className="tt">{day(s.t)} {hm(s.t)} UTC</span>
      <span>ETH</span><span>{num(s.price)}</span>
      <span>Vault</span><span>{num(s.navLive)}</span>
      <span>Benchmark</span><span>{num(s.benchLive)}</span>
      <span>Gap</span><span className={gap < 0 ? "loss" : "gain"}>{signed(gap)}</span>
    </div>
  );
}
