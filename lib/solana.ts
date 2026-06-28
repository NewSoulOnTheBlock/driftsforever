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

// ---- the ledger: activity + pnl --------------------------------------------
// drift's trades and flows, read from Helius' enhanced (parsed) transaction
// history. realized pnl is computed by an average-cost walk in SOL terms; the
// headline "net pnl" is total return = current value − net SOL put into the
// bell, which needs no historical price oracle and is always honest.

const HELIUS_TX_API = "https://api.helius.xyz/v0/addresses";

function heliusKey(): string | null {
  const url = process.env.SOLANA_RPC_URL || process.env.HELIUS_RPC_URL || "";
  const m = url.match(/[?&]api-key=([a-z0-9-]+)/i);
  if (m) return m[1];
  return process.env.HELIUS_API_KEY || null;
}

export type TradeKind = "buy" | "sell" | "deposit" | "withdraw" | "other";

export type Activity = {
  signature: string;
  time: string; // ISO
  kind: TradeKind;
  solDelta: number; // net SOL change for the wallet (+in / −out), fee-aware
  mint: string | null; // primary token (buy/sell/token transfer)
  symbol: string | null;
  tokenDelta: number; // + received / − sent of the primary token
  realizedSol: number | null; // realized pnl in SOL on a sell, else null
  description: string;
};

export type ActivitySummary = {
  depositedSol: number;
  withdrawnSol: number;
  netInSol: number; // deposited − withdrawn (external flow only)
  realizedSol: number; // sum of realized pnl across closed sells
  tradeCount: number; // buys + sells
  eventCount: number;
  firstAt: string | null;
};

export type VesselActivity =
  | { ok: false; reason: "no_key" | "rpc_error"; error?: string; activities: []; summary: null }
  | { ok: true; activities: Activity[]; summary: ActivitySummary };

type HeliusTx = {
  signature: string;
  timestamp: number;
  type: string;
  fee: number;
  feePayer: string;
  description?: string;
  nativeTransfers?: { fromUserAccount: string; toUserAccount: string; amount: number }[];
  tokenTransfers?: { fromUserAccount: string; toUserAccount: string; mint: string; tokenAmount: number }[];
};

// net effect of one tx on the watched wallet: SOL delta (fee-aware) + per-mint
// token deltas. this mirrors what Helius prints in its human description.
function walletDeltas(tx: HeliusTx, owner: string) {
  let lamports = 0;
  for (const n of tx.nativeTransfers || []) {
    if (n.toUserAccount === owner) lamports += n.amount;
    if (n.fromUserAccount === owner) lamports -= n.amount;
  }
  if (tx.feePayer === owner) lamports -= tx.fee || 0; // we paid the gas
  const tokens: Record<string, number> = {};
  for (const t of tx.tokenTransfers || []) {
    if (!t.mint) continue;
    const a = Number(t.tokenAmount) || 0;
    if (t.toUserAccount === owner) tokens[t.mint] = (tokens[t.mint] || 0) + a;
    if (t.fromUserAccount === owner) tokens[t.mint] = (tokens[t.mint] || 0) - a;
  }
  return { sol: lamports / 1e9, tokens };
}

export async function buildActivity(address: string, limit = 25): Promise<VesselActivity> {
  const key = heliusKey();
  if (!key) return { ok: false, reason: "no_key", activities: [], summary: null };

  let raw: HeliusTx[];
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), RPC_TIMEOUT);
  try {
    const res = await fetch(
      `${HELIUS_TX_API}/${address}/transactions?api-key=${key}&limit=${limit}`,
      { signal: ctrl.signal }
    );
    if (!res.ok) throw new Error(`helius ${res.status}`);
    raw = (await res.json()) as HeliusTx[];
  } catch (err) {
    return { ok: false, reason: "rpc_error", error: (err as Error).message, activities: [], summary: null };
  } finally {
    clearTimeout(timer);
  }
  if (!Array.isArray(raw)) raw = [];

  // oldest → newest so cost-basis accounting runs in chronological order
  const ordered = [...raw].sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));

  const pos: Record<string, { qty: number; cost: number }> = {}; // avg-cost book, SOL
  const acts: Activity[] = [];
  let depositedSol = 0;
  let withdrawnSol = 0;
  let realizedTotal = 0;
  let tradeCount = 0;

  for (const tx of ordered) {
    const { sol, tokens } = walletDeltas(tx, address);
    const mints = Object.keys(tokens).filter((m) => Math.abs(tokens[m]) > 1e-12);
    let primary: string | null = null;
    for (const m of mints) {
      if (primary === null || Math.abs(tokens[m]) > Math.abs(tokens[primary])) primary = m;
    }
    const tokenDelta = primary ? tokens[primary] : 0;

    let kind: TradeKind = "other";
    let realizedSol: number | null = null;

    const isSwap = tx.type === "SWAP" || (Math.abs(sol) > 1e-9 && primary !== null);
    if (isSwap && primary !== null) {
      if (tokenDelta > 0 && sol < 0) kind = "buy";
      else if (tokenDelta < 0 && sol > 0) kind = "sell";
      else kind = sol < 0 ? "buy" : "sell";

      if (kind === "buy") {
        const spent = -sol;
        if (tokenDelta > 0 && spent > 0) {
          const p = (pos[primary] ||= { qty: 0, cost: 0 });
          p.qty += tokenDelta;
          p.cost += spent;
        }
        tradeCount++;
      } else {
        const sent = -tokenDelta;
        const recv = sol;
        const p = (pos[primary] ||= { qty: 0, cost: 0 });
        if (p.qty > 1e-12 && sent > 0) {
          const avg = p.cost / p.qty;
          const used = Math.min(sent, p.qty);
          const basis = avg * used;
          realizedSol = recv - basis;
          p.qty -= used;
          p.cost -= basis;
        } else {
          realizedSol = recv; // proceeds with no tracked basis (e.g. airdropped token sold)
        }
        realizedTotal += realizedSol;
        tradeCount++;
      }
    } else if (sol > 1e-9 && mints.length === 0) {
      kind = "deposit";
      depositedSol += sol;
    } else if (sol < -1e-9 && mints.length === 0) {
      kind = "withdraw";
      withdrawnSol += -sol;
    } else if (mints.length > 0 && Math.abs(sol) <= 1e-9) {
      kind = tokenDelta > 0 ? "deposit" : "withdraw";
    }

    acts.push({
      signature: tx.signature,
      time: new Date((tx.timestamp || 0) * 1000).toISOString(),
      kind,
      solDelta: sol,
      mint: primary,
      symbol: null,
      tokenDelta,
      realizedSol,
      description: tx.description || "",
    });
  }

  // resolve human symbols for the tokens that appeared
  const involved = Array.from(new Set(acts.map((a) => a.mint).filter(Boolean))) as string[];
  if (involved.length) {
    const meta = await jupMeta(involved);
    for (const a of acts) {
      if (a.mint && meta[a.mint]?.symbol) a.symbol = meta[a.mint]!.symbol!;
    }
  }

  acts.reverse(); // newest first for display

  const summary: ActivitySummary = {
    depositedSol,
    withdrawnSol,
    netInSol: depositedSol - withdrawnSol,
    realizedSol: realizedTotal,
    tradeCount,
    eventCount: acts.length,
    firstAt: ordered.length ? new Date((ordered[0].timestamp || 0) * 1000).toISOString() : null,
  };

  return { ok: true, activities: acts, summary };
}
