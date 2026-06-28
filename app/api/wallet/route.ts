import { vesselAddress, isPubkey, buildPortfolio } from "@/lib/solana";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function GET(): Promise<Response> {
  const address = vesselAddress();

  if (!address) {
    return Response.json(
      { configured: false, reason: "no_address" },
      { headers: { "cache-control": "no-store" } }
    );
  }
  if (!isPubkey(address)) {
    return Response.json(
      { configured: false, reason: "bad_address" },
      { headers: { "cache-control": "no-store" } }
    );
  }

  try {
    const portfolio = await buildPortfolio(address);
    return Response.json(portfolio, {
      headers: { "cache-control": "s-maxage=15, stale-while-revalidate=30" },
    });
  } catch (err) {
    return Response.json(
      { configured: true, address, rpcOk: false, error: (err as Error).message },
      { status: 200, headers: { "cache-control": "no-store" } }
    );
  }
}
