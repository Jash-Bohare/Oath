import { FACTS, LOCAL_TESTS } from "../facts";
import { num } from "../format";

/** Why the measurement resists gaming (each point is enforced in src/), and how exact it is. */
export function FairnessPanel() {
  return (
    <section className="block" id="fair">
      <div className="sh">
        <h2>Why the score is fair</h2>
        <p>How the measurement resists gaming, and how exact it is.</p>
      </div>
      <ol className="method">
        <li><b>i.</b><span>Each epoch starts at a TWAP price, and both the vault and the benchmark are marked at the same end-of-epoch TWAP, never at spot. Moving the price at the edges cannot favour either side.</span></li>
        <li><b>ii.</b><span>The benchmark's fees come from an exact snapshot of the pool's fee growth at the epoch boundary. The hook takes it before any later swap or donation can change it.</span></li>
        <li><b>iii.</b><span>The vault's own liquidity changes revert if a swap earlier in the same block moved the price, so nobody can sandwich the curator's rebalance or the settlement.</span></li>
      </ol>
      <div className="proofs">
        {FACTS.map((f) => (
          <div key={f.value} title={f.source}>
            <span className="big">{f.value}</span>
            <span className="lbl">{f.label}</span>
          </div>
        ))}
        <div title='forge test --no-match-path "test/fork/*"'>
          <span className="big">{num(LOCAL_TESTS, 0)} tests</span>
          <span className="lbl">Unit, fuzz and invariant, all passing</span>
        </div>
      </div>
    </section>
  );
}
