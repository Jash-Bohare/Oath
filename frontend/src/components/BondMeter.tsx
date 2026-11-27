import { SEED_BOND, stateAt, type Run } from "../data";
import { num } from "../format";

/** The curator's bond as an escrow account: posted (seed + top-ups), paid out, still held. */
export function BondMeter({ run, t }: { run: Run; t: number }) {
  const s = stateAt(run, t);
  const held = s.posted - s.paid;
  const minBondPct = 10; // minBondBps = 1,000 in script/demo/Seed.s.sol
  return (
    <section className="block">
      <div className="sh">
        <h2>The curator's bond</h2>
        <p>Collateral held in escrow, and what it has paid out.</p>
      </div>
      <div className="meter" aria-hidden="true">
        <div className="held" style={{ width: `${(held / s.posted) * 100}%` }} />
        <div className="out" style={{ width: `${(s.paid / s.posted) * 100}%` }} />
      </div>
      <table className="acct">
        <colgroup><col /><col style={{ width: "40%" }} /></colgroup>
        <tbody>
          <tr><td className="l">Seed bond</td><td>{num(SEED_BOND)}</td></tr>
          <tr><td className="l ind muted">Top-ups to keep it at {minBondPct}% of the vault</td><td className="muted">{num(s.topUps)}</td></tr>
          <tr className="sum"><td className="l">Total posted</td><td>{num(s.posted)}</td></tr>
          <tr><td className="l loss">Paid to depositors</td><td className="loss">({num(s.paid)})</td></tr>
          <tr className="fin"><td className="l">Still held</td><td>{num(held)}</td></tr>
        </tbody>
      </table>
    </section>
  );
}
