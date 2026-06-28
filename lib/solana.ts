// the Vessel — read-only view of drift's wallet. NO private keys here; the
// site only reads public on-chain state by address. Signing stays in the
// local Vessel (the bell that carries the wallet).

const TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
const TOKEN_2022 = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";
const SOL_MINT = "So11111111111111111111111111111111111111112";
const JUP = "https://lite-api.jup.ag";

const RPC_TIMEOUT = 12_000;
const JUP_TIMEOUT = 10_000;

export function vesselAddress(): string | null {
  const a = (process.env.VESSEL_ADDRESS || process.env.DRIFT_WALLET_ADDRESS || "").trim();
  return a || null;
}

export function isPubkey(a: string): boolean {
  return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a);
}

function rpcUrl(): string {
  return (
    process.env.SOLANA_RPC_URL ||
    process.env.HELIUS_RPC_URL ||
    "https://api.mainnet-beta.solana.com"
  );
}

async function rpc<T>(method: string, params: unknown[]): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), RPC_TIMEOUT);
  try {
    const res = await fetch(rpcUrl(), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      signal: ctrl.signal,
    });
    if (!res.ok) throw new Error(`rpc ${res.status}`);
    const json = await res.json();
    if (json.error) throw new Error(json.error.message || "rpc error");
    return json.result as T;
  } finally {
    clearTimeout(timer);
  }
}

type RawToken = {
  account: {
    data: { parsed: { info: { mint: string; tokenAmount: { amount: string; decimals: number; uiAmount: number | null } } } };
  };
};

async function tokensForProgram(owner: string, programId: string) {
  // raw JSON-RPC method name is getTokenAccountsByOwner (the *Parsed* variant
  // is a @solana/web3.js Connection convenience, not a real RPC method); we get
  // parsed results via the { encoding: "jsonParsed" } config below.
  const r = await rpc<{ value: RawToken[] }>("getTokenAccountsByOwner", [
    owner,
    { programId },
    { encoding: "jsonParsed" },
  ]);
  return r.value.map((v) => {
    const info = v.account.data.parsed.info;
    return {
      mint: info.mint,
      amount: info.tokenAmount.uiAmount ?? 0,
      decimals: info.tokenAmount.decimals,
    };
  });
}

export type PriceInfo = { usdPrice: number; decimals?: number; priceChange24h?: number };

async function jupPrices(mints: string[]): Promise<Record<string, PriceInfo>> {
  const out: Record<string, PriceInfo> = {};
  const uniq = Array.from(new Set(mints));
  for (let i = 0; i < uniq.length; i += 50) {
    const chunk = uniq.slice(i, i + 50);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), JUP_TIMEOUT);
    try {
      const res = await fetch(`${JUP}/price/v3?ids=${chunk.join(",")}`, { signal: ctrl.signal });
      if (res.ok) {
        const json = (await res.json()) as Record<string, PriceInfo>;
        for (const [mint, info] of Object.entries(json)) {
          if (info && typeof info.usdPrice === "number") out[mint] = info;
        }
      }
    } catch {
      /* prices are best-effort */
    } finally {
      clearTimeout(timer);
    }
  }
  return out;
}

export type TokenMeta = { symbol?: string; name?: string; icon?: string };

async function jupMeta(mints: string[]): Promise<Record<string, TokenMeta>> {
  const out: Record<string, TokenMeta> = {};
  const uniq = Array.from(new Set(mints)).slice(0, 40);
  if (uniq.length === 0) return out;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), JUP_TIMEOUT);
  try {
    const res = await fetch(`${JUP}/tokens/v2/search?query=${uniq.join(",")}`, { signal: ctrl.signal });
    if (res.ok) {
      const data = await res.json();
      const arr = Array.isArray(data) ? data : [data];
      for (const t of arr) {
        if (t && t.id) out[t.id] = { symbol: t.symbol, name: t.name, icon: t.icon };
      }
    }
  } catch {
    /* metadata is cosmetic */
  } finally {
    clearTimeout(timer);
  }
  return out;
}

export type Holding = {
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

export type Portfolio = {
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

function short(mint: string): string {
  return mint.length > 10 ? `${mint.slice(0, 4)}…${mint.slice(-4)}` : mint;
}

export async function buildPortfolio(address: string): Promise<Portfolio> {
  const readAt = new Date().toISOString();
  const base: Portfolio = {
    configured: true,
    address,
    rpcOk: false,
    tokensRead: true,
    sol: { amount: 0, usd: null, priceChange24h: null },
    holdings: [],
    totalUsd: 0,
    holdingCount: 0,
    pricedCount: 0,
    readAt,
  };

  // balance is the floor: if we can't read it, the chain is unreadable to us
  let lamports = 0;
  try {
    const bal = await rpc<{ value: number }>("getBalance", [address]);
    lamports = bal.value;
  } catch (err) {
    return { ...base, error: (err as Error).message };
  }

  // token listing needs a fuller RPC (the public endpoint disables
  // getParsedTokenAccountsByOwner) — make it non-fatal so the wallet balance
  // still shows even when the full portfolio can't be read.
  let tokens: { mint: string; amount: number; decimals: number }[] = [];
  let tokensRead = true;
  try {
    const [t1, t2] = await Promise.all([
      tokensForProgram(address, TOKEN_PROGRAM),
      tokensForProgram(address, TOKEN_2022).catch(() => []),
    ]);
    tokens = [...t1, ...t2].filter((t) => t.amount > 0);
  } catch {
    tokensRead = false;
  }

  const solAmount = lamports / 1e9;
  const mints = [SOL_MINT, ...tokens.map((t) => t.mint)];
  const [prices, meta] = await Promise.all([jupPrices(mints), jupMeta(tokens.map((t) => t.mint))]);

  const solPrice = prices[SOL_MINT]?.usdPrice ?? null;
  const solUsd = solPrice != null ? solAmount * solPrice : null;

  const tokenHoldings: Holding[] = tokens.map((t) => {
    const p = prices[t.mint];
    const m = meta[t.mint];
    const price = p?.usdPrice ?? null;
    return {
      mint: t.mint,
      symbol: m?.symbol ?? null,
      name: m?.name ?? null,
      icon: m?.icon ?? null,
      amount: t.amount,
      price,
      usd: price != null ? t.amount * price : null,
      priceChange24h: p?.priceChange24h ?? null,
    };
  });

  const solHolding: Holding = {
    mint: SOL_MINT,
    symbol: "SOL",
    name: "Solana",
    icon: "https://raw.githubusercontent.com/solana-labs/token-list/main/assets/mainnet/So11111111111111111111111111111111111111112/logo.png",
    amount: solAmount,
    price: solPrice,
    usd: solUsd,
    priceChange24h: prices[SOL_MINT]?.priceChange24h ?? null,
    isSol: true,
  };

  const holdings = [solHolding, ...tokenHoldings]
    .map((h) => ({ ...h, symbol: h.symbol ?? short(h.mint) }))
    .sort((a, b) => (b.usd ?? 0) - (a.usd ?? 0));

  const totalUsd = holdings.reduce((s, h) => s + (h.usd ?? 0), 0);
  const pricedCount = holdings.filter((h) => h.usd != null).length;

  return {
    ...base,
    rpcOk: true,
    tokensRead,
    sol: { amount: solAmount, usd: solUsd, priceChange24h: solHolding.priceChange24h },
    holdings,
    totalUsd,
    holdingCount: holdings.length,
    pricedCount,
    readAt,
  };
}
