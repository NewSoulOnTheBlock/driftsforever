import { vesselAddress, isPubkey, buildActivity } from "@/lib/solana";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

// the ledger — drift's trades and flows, parsed from on-chain history.
// kept separate from /api/wallet so a history hiccup never breaks the balance.
export async function GET(): Promise<Response> {
  const address = vesselAddress();

  if (!address || !isPubkey(address)) {
    return Response.json(
      { ok: false, reason: "no_key", activities: [], summary: null },
      { headers: { "cache-control": "no-store" } }
    );
  }

  try {
    const activity = await buildActivity(address, 25);
    return Response.json(activity, {
      headers: { "cache-control": "s-maxage=20, stale-while-revalidate=40" },
    });
  } catch (err) {
    return Response.json(
      { ok: false, reason: "rpc_error", error: (err as Error).message, activities: [], summary: null },
      { status: 200, headers: { "cache-control": "no-store" } }
    );
  }
}
