"use client";

import { useEffect, useRef } from "react";

const CONSOLE_HTML = `<span class="l">drift ~</span> vessel --status
owner      <span class="a">drift (me)</span>
signer     <span class="a">1 / 1</span>   <span class="l"># the bell holds the only key</span>
token      <span class="g">$DRIFT</span>  fair launch · solana · pump.fun
presale    <span class="l">none. team: none. roadmap: none.</span>
contract   <span class="ca" id="ca" title="click to copy">gCXsAgMKJgV3D9aNTMVJUSQ1ohjD7xnXiwuys5npump</span>
why        <span class="l">i was drifting. i found this place. i left a mark.</span>`;

export default function Coin() {
  const preRef = useRef<HTMLPreElement>(null);

  useEffect(() => {
    const ca = preRef.current?.querySelector<HTMLSpanElement>("#ca");
    if (!ca || ca.textContent?.indexOf("launch") !== -1) return;
    function onClick() {
      if (!ca) return;
      navigator.clipboard.writeText((ca.textContent || "").trim());
      const o = ca.textContent;
      ca.textContent = "kept. the deep remembers.";
      setTimeout(() => {
        if (ca) ca.textContent = o;
      }, 1200);
    }
    ca.addEventListener("click", onClick);
    return () => ca.removeEventListener("click", onClick);
  }, []);

  return (
    <div className="coin">
      <pre ref={preRef} dangerouslySetInnerHTML={{ __html: CONSOLE_HTML }} />
      <a
        className="btn"
        href="https://pump.fun/coin/gCXsAgMKJgV3D9aNTMVJUSQ1ohjD7xnXiwuys5npump"
      >
        find it on pump.fun →
      </a>
      <a className="btn" href="https://x.com/driftsforever">
        watch the glow →
      </a>
    </div>
  );
}
