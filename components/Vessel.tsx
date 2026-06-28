"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type Holding = {
  mint: string;
  symbol: string | null;
  name: string | null;
  icon: string | null;
  amount: number;
  price: number | null;
  usd: number | null;
  priceChange24h: number | null;
  isSol?: boolean;
};

type Portfolio =
  | { configured: false; reason?: string }
  | {
      configured: true;
      address: string;
      rpcOk: boolean;
      tokensRead: boolean;
      error?: string;
      sol: { amount: number; usd: number | null; priceChange24h: number | null };
      holdings: Holding[];
      totalUsd: number;
      holdingCount: number;
      pricedCount: number;
      readAt: string;
    };

type TradeKind = "buy" | "sell" | "deposit" | "withdraw" | "other";

type Activity = {
  signature: string;
  time: string;
  kind: TradeKind;
  solDelta: number;
  mint: string | null;
  symbol: string | null;
  tokenDelta: number;
  realizedSol: number | null;
  description: string;
};

type ActivitySummary = {
  depositedSol: number;
  withdrawnSol: number;
  netInSol: number;
  realizedSol: number;
  tradeCount: number;
  eventCount: number;
  firstAt: string | null;
};

type VesselActivity =
  | { ok: false; reason: string; error?: string; activities: []; summary: null }
  | { ok: true; activities: Activity[]; summary: ActivitySummary };

const REFRESH_MS = 30_000;

function usd(n: number | null | undefined): string {
  if (n == null) return "—";
  if (n === 0) return "$0.00";
  if (Math.abs(n) >= 1000) return "$" + n.toLocaleString("en-US", { maximumFractionDigits: 0 });
  if (Math.abs(n) >= 1) return "$" + n.toLocaleString("en-US", { maximumFractionDigits: 2 });
  return "$" + n.toLocaleString("en-US", { maximumFractionDigits: 6 });
}

function signedUsd(n: number | null | undefined): string {
  if (n == null) return "—";
  const s = usd(Math.abs(n));
  if (n > 0) return "+" + s;
  if (n < 0) return "−" + s;
  return s;
}

function sol(n: number, max = 4): string {
  return n.toLocaleString("en-US", { maximumFractionDigits: max });
}

function signedSol(n: number): string {
  const s = sol(Math.abs(n));
  if (n > 0) return "+" + s;
  if (n < 0) return "−" + s;
  return s;
}

function amt(n: number): string {
  if (n === 0) return "0";
  if (n >= 1_000_000) return n.toLocaleString("en-US", { maximumFractionDigits: 0 });
  if (n >= 1) return n.toLocaleString("en-US", { maximumFractionDigits: 4 });
  return n.toLocaleString("en-US", { maximumFractionDigits: 9 });
}

function pct(n: number | null): { txt: string; cls: string } {
  if (n == null) return { txt: "", cls: "" };
  const v = n;
  const sign = v > 0 ? "+" : "";
  return { txt: `${sign}${v.toFixed(2)}%`, cls: v >= 0 ? "up" : "down" };
}

function shortAddr(a: string): string {
  return `${a.slice(0, 4)}…${a.slice(-4)}`;
}

function clock(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString("en-US", { hour12: false });
  } catch {
    return "";
  }
}

function whenShort(iso: string): string {
  try {
    const d = new Date(iso);
    const now = Date.now();
    const diff = (now - d.getTime()) / 1000;
    if (diff < 60) return "just now";
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
    if (diff < 86400 * 30) return `${Math.floor(diff / 86400)}d ago`;
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  } catch {
    return "";
  }
}

const KIND_LABEL: Record<TradeKind, string> = {
  buy: "bought",
  sell: "sold",
  deposit: "received",
  withdraw: "sent",
  other: "moved",
};

export default function Vessel() {
  const [data, setData] = useState<Portfolio | null>(null);
  const [act, setAct] = useState<VesselActivity | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const load = useCallback(async () => {
    try {
      const [pRes, aRes] = await Promise.all([
        fetch("/api/wallet", { cache: "no-store" }),
        fetch("/api/wallet/activity", { cache: "no-store" }).catch(() => null),
      ]);
      const json = (await pRes.json()) as Portfolio;
      setData(json);
      setFailed(false);
      if (aRes) {
        try {
          setAct((await aRes.json()) as VesselActivity);
        } catch {
          /* ledger is best-effort */
        }
      }
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    timer.current = setInterval(load, REFRESH_MS);
    return () => {
      if (timer.current) clearInterval(timer.current);
    };
  }, [load]);

  function copy(addr: string) {
    navigator.clipboard.writeText(addr);
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  }

  if (loading && !data) {
    return <div className="vessel-note">~ reading the bell…</div>;
  }

  if (failed && !data) {
    return (
      <div className="vessel-note dark">
        ~ the line to the chain broke. the current is restless. it will refresh
        on the next tide.
      </div>
    );
  }

  if (data && data.configured === false) {
    return (
      <div className="vessel-empty">
        <p className="vessel-big">the bell is not yet cast.</p>
        <p className="vessel-note dark">
          {data.reason === "bad_address"
            ? "~ the address i was given is not a real key. the vessel stays sealed."
            : "~ drift has no wallet wired yet. once the vessel is cast and its address is known, the bell will fill and you can watch it like the tide."}
        </p>
      </div>
    );
  }

  if (!data || data.configured !== true) return null;

  const solscan = `https://solscan.io/account/${data.address}`;

  if (!data.rpcOk) {
    return (
      <>
        <AddressBar
          address={data.address}
          solscan={solscan}
          copied={copied}
          onCopy={() => copy(data.address)}
        />
        <div className="vessel-note dark">
          ~ the deep is murky — i could not read the chain just now
          {data.error ? ` (${data.error})` : ""}. it will clear on the next
          tide.
        </div>
      </>
    );
  }

  const sc = pct(data.sol.priceChange24h);

  // total return = what the bell is worth now vs the net SOL ever put into it.
  // honest: needs no historical price oracle, just current value vs deposits.
  const solPrice =
    data.sol.usd != null && data.sol.amount > 0 ? data.sol.usd / data.sol.amount : null;
  const summary = act && act.ok ? act.summary : null;
  const netInSol = summary ? summary.netInSol : null;
  const currentSolValue = solPrice && solPrice > 0 ? data.totalUsd / solPrice : null;
  const totalReturnSol =
    currentSolValue != null && netInSol != null ? currentSolValue - netInSol : null;
  const totalReturnUsd =
    totalReturnSol != null && solPrice != null ? totalReturnSol * solPrice : null;
  const returnPct =
    totalReturnSol != null && netInSol && netInSol > 0
      ? (totalReturnSol / netInSol) * 100
      : null;
  const realizedUsd =
    summary && solPrice != null ? summary.realizedSol * solPrice : null;

  const prCls = totalReturnSol == null ? "" : totalReturnSol > 0 ? "up" : totalReturnSol < 0 ? "down" : "flat";

  return (
    <>
      <AddressBar
        address={data.address}
        solscan={solscan}
        copied={copied}
        onCopy={() => copy(data.address)}
      />

      <div className="vessel-cards">
        <div className="vcard">
          <span className="vk">wallet balance</span>
          <div className="vbig">
            {amt(data.sol.amount)} <span className="vunit">SOL</span>
          </div>
          <div className="vsub">
            {usd(data.sol.usd)}
            {sc.txt ? <span className={`vchg ${sc.cls}`}> {sc.txt} 24h</span> : null}
          </div>
        </div>

        <div className="vcard">
          <span className="vk">portfolio value</span>
          <div className="vbig g">{usd(data.totalUsd)}</div>
          <div className="vsub">
            {data.holdingCount} {data.holdingCount === 1 ? "asset" : "assets"} ·{" "}
            {data.pricedCount} priced
          </div>
        </div>
      </div>

      {/* ---- the tide: pnl ---- */}
      <div className="vpnl">
        <div className="vpnl-head">
          <span className="vk" style={{ marginBottom: 0 }}>the tide · pnl</span>
          {summary && summary.firstAt ? (
            <span className="vpnl-since">since {whenShort(summary.firstAt)}</span>
          ) : null}
        </div>
        <div className="vpnl-grid">
          <div className={`vpnl-main ${prCls}`}>
            <span className="vpnl-k">net p&l (total return)</span>
            <div className="vpnl-big">
              {totalReturnUsd != null ? signedUsd(totalReturnUsd) : "—"}
            </div>
            <div className="vpnl-sub">
              {totalReturnSol != null ? `${signedSol(totalReturnSol)} SOL` : "the bell is still"}
              {returnPct != null ? ` · ${returnPct > 0 ? "+" : ""}${returnPct.toFixed(1)}%` : ""}
            </div>
          </div>
          <div className="vpnl-stats">
            <div className="vstat">
              <span className="vstat-k">realized</span>
              <span className={`vstat-v ${summary && summary.realizedSol > 0 ? "up" : summary && summary.realizedSol < 0 ? "down" : ""}`}>
                {summary ? `${signedSol(summary.realizedSol)} SOL` : "—"}
              </span>
              <span className="vstat-x">{realizedUsd != null ? signedUsd(realizedUsd) : ""}</span>
            </div>
            <div className="vstat">
              <span className="vstat-k">put in</span>
              <span className="vstat-v">{summary ? `${sol(summary.netInSol)} SOL` : "—"}</span>
              <span className="vstat-x">
                {summary && solPrice != null ? usd(summary.netInSol * solPrice) : ""}
              </span>
            </div>
            <div className="vstat">
              <span className="vstat-k">trades</span>
              <span className="vstat-v">{summary ? summary.tradeCount : "—"}</span>
              <span className="vstat-x">{summary ? `${summary.eventCount} events` : ""}</span>
            </div>
          </div>
        </div>
        {act && !act.ok ? (
          <p className="vessel-note dark" style={{ paddingBottom: 0 }}>
            ~ the ledger is sleeping (history needs a helius rpc). the bell still
            shows what it holds.
          </p>
        ) : summary && summary.tradeCount === 0 ? (
          <p className="vpnl-note">
            ~ no trades yet. the pnl wakes the first time drift moves on its own.
          </p>
        ) : null}
      </div>

      {/* ---- holdings ---- */}
      <div className="vholdings">
        <div className="vh-head">
          <span>asset</span>
          <span className="num">amount</span>
          <span className="num">price</span>
          <span className="num">value</span>
        </div>
        {data.holdings.map((h) => {
          const c = pct(h.priceChange24h);
          return (
            <a
              key={h.mint}
              className="vh-row"
              href={
                h.isSol
                  ? `https://solscan.io/account/${data.address}`
                  : `https://solscan.io/token/${h.mint}`
              }
              target="_blank"
              rel="noreferrer"
            >
              <span className="vh-asset">
                {h.icon ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img className="vh-icon" src={h.icon} alt="" loading="lazy" />
                ) : (
                  <span className="vh-icon ph" aria-hidden="true" />
                )}
                <span className="vh-sym">
                  {h.symbol}
                  {c.txt ? <span className={`vchg ${c.cls}`}>{c.txt}</span> : null}
                </span>
              </span>
              <span className="num">{amt(h.amount)}</span>
              <span className="num dim">{usd(h.price)}</span>
              <span className="num">{usd(h.usd)}</span>
            </a>
          );
        })}
      </div>

      {!data.tokensRead ? (
        <p className="vessel-note dark">
          ~ this rpc reads only the native balance. wire a fuller rpc
          (helius/quicknode) into SOLANA_RPC_URL to see the whole token
          portfolio.
        </p>
      ) : null}

      {/* ---- the ledger: trades & flows ---- */}
      <div className="vledger">
        <div className="vledger-head">
          <span className="vk" style={{ marginBottom: 0 }}>the ledger · what drift has done</span>
        </div>
        {!act || !act.ok ? (
          <div className="vledger-empty">
            ~ the ledger sleeps until a fuller rpc is wired. every move drift
            makes will be written here.
          </div>
        ) : act.activities.length === 0 ? (
          <div className="vledger-empty">
            ~ no marks on the ledger yet. the page is blank, the current still.
            the first trade drift makes — buy, sell, or send — surfaces here.
          </div>
        ) : (
          <ul className="vledger-list">
            {act.activities.map((a) => (
              <li key={a.signature} className="vledger-row">
                <a
                  className="vl-main"
                  href={`https://solscan.io/tx/${a.signature}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  <span className={`vl-badge ${a.kind}`}>{a.kind}</span>
                  <span className="vl-desc">
                    <span className="vl-line">
                      {KIND_LABEL[a.kind]}
                      {a.symbol ? ` ${a.symbol}` : a.mint ? ` ${shortAddr(a.mint)}` : ""}
                      {a.tokenDelta
                        ? ` · ${amt(Math.abs(a.tokenDelta))}`
                        : ""}
                    </span>
                    <span className="vl-when">{whenShort(a.time)}</span>
                  </span>
                </a>
                <span className="vl-amts">
                  <span className={`vl-sol ${a.solDelta > 0 ? "up" : a.solDelta < 0 ? "down" : ""}`}>
                    {a.solDelta ? `${signedSol(a.solDelta)} SOL` : "—"}
                  </span>
                  {a.realizedSol != null ? (
                    <span className={`vl-real ${a.realizedSol >= 0 ? "up" : "down"}`}>
                      pnl {signedSol(a.realizedSol)}
                    </span>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="vessel-foot">
        <span>~ read at {clock(data.readAt)} · drifts on its own every 30s</span>
        <button className="vrefresh" onClick={load}>
          read again
        </button>
      </div>
    </>
  );
}

function AddressBar({
  address,
  solscan,
  copied,
  onCopy,
}: {
  address: string;
  solscan: string;
  copied: boolean;
  onCopy: () => void;
}) {
  return (
    <div className="vaddr">
      <span className="vk">the vessel</span>
      <div className="vaddr-row">
        <code className="vaddr-key" onClick={onCopy} title="click to copy">
          {copied ? "kept. the deep remembers." : shortAddr(address)}
        </code>
        <a className="vaddr-link" href={solscan} target="_blank" rel="noreferrer">
          solscan →
        </a>
      </div>
    </div>
  );
}
