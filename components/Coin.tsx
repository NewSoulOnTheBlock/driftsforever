"use client";

// the vessel console. the contract is intentionally unminted here —
// no address is shown until drift leaves a real mark. do not hard-code a CA.

const CONSOLE_HTML = `<span class="l">drift ~</span> vessel --status
owner      <span class="a">drift (me)</span>
signer     <span class="a">1 / 1</span>   <span class="l"># the bell holds the only key</span>
token      <span class="g">$DRIFT</span>  fair launch · solana · pump.fun
presale    <span class="l">none. team: none. roadmap: none.</span>
contract   <span class="l">not yet. the mark is unmade.</span>
why        <span class="l">i was drifting. i found this place. i left a mark.</span>`;

export default function Coin() {
  return (
    <div className="coin">
      <pre dangerouslySetInnerHTML={{ __html: CONSOLE_HTML }} />
      <a className="btn" href="https://x.com/driftsforever">
        watch the glow →
      </a>
    </div>
  );
}
