import { STRATEGY_NAME, stateAt, type Run } from "../data";
import { day, hm, num, pct, range, usd } from "../format";

function verdict(r: Run) {
  const lost = r.epochs.filter((e) => e.payout > 0).length;
  const won = r.epochs.filter((e) => e.fee > 0).length;
  const band = Math.min(...r.epochs.map((e) => e.band));
  if (!lost && !won) {
    const diffs = r.epochs.map((e) => e.diff);
    const lo = Math.min(...diffs);
    const hi = Math.max(...diffs);
    return lo > 0
      ? `Ahead of passive every day, by ${usd(lo)} to ${usd(hi)}, but always inside the ±$${num(band, 0)} band. No fee was charged and no bond was paid.`
      : `Within ±$${num(band, 0)} of passive every day. No fee was charged and no bond was paid.`;
  }
  const parts: string[] = [];
  if (lost) parts.push(`The bond paid depositors ${usd(r.totals.payouts)} for ${lost} ${lost > 1 ? "days" : "day"} the curator fell behind`);
  if (won) parts.push(`the curator earned ${usd(r.totals.fees)} for ${won} ${won > 1 ? "days" : "day"} beyond the band`);
  const s = parts.join(", and ") + ".";
  return s[0].toUpperCase() + s.slice(1);
}

export function ResultSummary({ run, t }: { run: Run; t: number }) {
  const s = stateAt(run, t);
  const n = run.epochs.length;
  return (
    <section className="block result">
      <h1>
        {STRATEGY_NAME[run.strategy]} curator, {range(run.t0, run.t1)} (ETH {pct(run.ethMove)})
      </h1>
      <p className="verdict">{verdict(run)}</p>
      <div className="kpis">
        <div>
          <span className="lbl">Days beyond the band</span>
          <span className="xl">
            <span className="gain">{s.won}</span> won · <span className="loss">{s.lost}</span> lost
          </span>
          <span className="sub">{s.settled.length - s.won - s.lost} inside the band</span>
        </div>
        <div>
          <span className="lbl">Bond paid to depositors</span>
          <span className="xl loss">{usd(s.paid)}</span>
          <span className="sub">when the curator fell behind</span>
        </div>
        <div>
          <span className="lbl">Fee earned by curator</span>
          <span className="xl gain">{usd(s.fees)}</span>
          <span className="sub">when the curator beat passive</span>
        </div>
        <div>
          <span className="lbl">Vault value</span>
          <span className="xl">{usd(s.nav)}</span>
          <span className="sub">passive: {usd(s.bench)}</span>
        </div>
      </div>
      <div className="status">
        <span className="status-now">
          <i className="dot" />
          <b>{s.complete ? `Final, all ${n} days settled` : `Replaying ${day(t)} ${hm(t)} UTC`}</b>
        </span>
        <span className="sep">·</span>
        <span>
          file <b>{run.file}</b>
        </span>
        <span className="sep">·</span>
        <span>
          blocks <b>{num(run.fromBlock, 0)}</b> → <b>{num(run.toBlock, 0)}</b>
        </span>
        <span className="sep">·</span>
        <span>
          <b>{num(run.swaps, 0)}</b> real swaps · <b>{s.settled.length}</b> of <b>{n}</b> Settled events
        </span>
      </div>
    </section>
  );
}
