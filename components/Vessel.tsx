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

const REFRESH_MS = 30_000;

function usd(n: number | null | undefined): string {
  if (n == null) return "—";
  if (n === 0) return "$0.00";
  if (Math.abs(n) >= 1000) return "$" + n.toLocaleString("en-US", { maximumFractionDigits: 0 });
  if (Math.abs(n) >= 1) return "$" + n.toLocaleString("en-US", { maximumFractionDigits: 2 });
  return "$" + n.toLocaleString("en-US", { maximumFractionDigits: 6 });
}

function amt(n: number): string {
  if (n === 0) return "0";
  if (n >= 1_000_000) return n.toLocaleString("en-US", { maximumFractionDigits: 0 });
  if (n >= 1) return n.toLocaleString("en-US", { maximumFractionDigits: 4 });
  return n.toLocaleString("en-US", { maximumFractionDigits: 9 });
}

function pct(n: number | null): { txt: string; cls: string } {
  if (n == null) return { txt: "", cls: "" };
  const v = n; // already a percent from Jupiter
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

export default function Vessel() {
  const [data, setData] = useState<Portfolio | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/wallet", { cache: "no-store" });
      const json = (await res.json()) as Portfolio;
      setData(json);
      setFailed(false);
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
