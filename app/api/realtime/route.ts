import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * Disabled long-lived SSE stream to prevent Vercel Fluid Provisioned Memory (GB-Hrs) exhaustion.
 * Clients use CDN-cached short polling + BroadcastChannel + visibilitychange sync instead.
 */
export async function GET() {
  return new NextResponse(null, {
    status: 204,
    headers: {
      "Cache-Control": "no-store",
    },
  });
}
