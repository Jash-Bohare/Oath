import type { Run } from "../data";
import { day, num, signed } from "../format";

/** One row per Settled event of the run, revealed as the replay reaches it. Cards on phones. */
export function SettlementTable({ run, t }: { run: Run; t: number }) {
  const last = run.epochs[run.epochs.length - 1];
  return (
    <div className="scroll">
      <table className="ledger">
        <colgroup>
          <col style={{ width: "5%" }} /><col style={{ width: "17%" }} /><col style={{ width: "14%" }} />
          <col style={{ width: "11%" }} /><col style={{ width: "11%" }} /><col style={{ width: "10%" }} />
          <col style={{ width: "8%" }} /><col style={{ width: "11%" }} /><col style={{ width: "13%" }} />
        </colgroup>
        <thead>
          <tr>
            <th className="l">Day</th><th className="l">Period, UTC</th><th className="l">Outcome</th>
            <th>Vault</th><th>Benchmark</th><th>Difference</th><th>Band ±</th><th>Amount</th><th>Bond after</th>
          </tr>
        </thead>
        <tbody>
          {run.epochs.map((e, k) => {
            const done = e.end <= t;
            const [cls, label] = e.payout > 0 ? ["paid", "Bond paid"] : e.fee > 0 ? ["fee", "Fee earned"] : ["inside", "Inside band"];
            return (
              <tr key={k} className={done ? "on" : "pending"}>
                <td className="l no">{k + 1}</td>
                <td className="l ep" data-k={`Day ${k + 1}`}>
                  {day(e.start)} → {day(e.end)}
                  <small>ETH {num(e.startPrice, 0)} → {num(e.endPrice, 0)}</small>
                </td>
                <td className="l oc">
                  {done ? <span className={`stamp ${cls}`}>{label}</span> : <span className="wait">PENDING…</span>}
                </td>
                <td className="v" data-k="Vault">{num(e.navEnd)}</td>
                <td className="v" data-k="Benchmark">{num(e.benchEnd)}</td>
                <td className={`v ${e.diff < 0 ? "loss" : "gain"}`} data-k="Difference">{signed(e.diff)}</td>
                <td className="v" data-k="Band ±">{num(e.band)}</td>
                <td className="v" data-k="Amount">
                  {e.payout > 0 ? <span className="loss">−{num(e.payout)}</span> : e.fee > 0 ? <span className="gain">+{num(e.fee)}</span> : <span className="muted">0.00</span>}
                </td>
                <td className="v" data-k="Bond after">{num(e.bondAfter)}</td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr>
            <td /><td className="l" colSpan={6}>Total paid from the bond to depositors</td>
            <td className="loss">−{num(run.totals.payouts)}</td><td />
          </tr>
          <tr>
            <td /><td className="l" colSpan={6}>Total fees paid to the curator</td>
            <td className="gain">+{num(run.totals.fees)}</td><td className="bnd">{num(last.bondAfter)}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
