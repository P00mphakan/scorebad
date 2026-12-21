import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import { BASE_MATCH_MAP, hydrateMatches } from "@/lib/data";
import { publishRealtimeEvent } from "@/lib/realtime";
import { readOverlaysAsync, writeOverlayAsync } from "@/lib/store";
import { TOURNAMENT_COURTS, type CategoryId } from "@/lib/types";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const category = searchParams.get("category") as CategoryId | null;
  const courtParam = searchParams.get("court");
  const status = searchParams.get("status");

  const overlays = await readOverlaysAsync();
  let matches = hydrateMatches(overlays);

  if (category) matches = matches.filter((m) => m.category === category);
  if (courtParam) {
    const c = Number(courtParam);
    matches = matches.filter((m) => m.court === c);
  }
  if (status) matches = matches.filter((m) => m.status === status);

  return NextResponse.json({ matches });
}

/**
 * Assign court / update match scheduling metadata (Admin only)
 * Supports both single assignment ({ matchId, court, status }) and bulk ({ assignments: [...] }).
 */
export async function POST(req: Request) {
  const user = await getServerSession();
  if (!user || user.role !== "admin") {
    return NextResponse.json(
      { error: "เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่จัดการสนาม/แมตช์ได้" },
      { status: 403 }
    );
  }

  const body = (await req.json()) as {
    matchId?: string;
    court?: number | null;
    status?: "pending" | "live";
    assignments?: { matchId: string; court: number | null }[];
  };

  // Bulk assignment for Day Play auto-queue
  if (Array.isArray(body.assignments) && body.assignments.length > 0) {
    const overlays = await readOverlaysAsync();
    const now = new Date().toISOString();
    let latestOverlays = overlays;

    for (const item of body.assignments) {
      if (!item.matchId || !BASE_MATCH_MAP.has(item.matchId)) continue;
      if (
        item.court !== null &&
        !TOURNAMENT_COURTS.includes(item.court as (typeof TOURNAMENT_COURTS)[number])
      ) {
        continue;
      }
      const prev = latestOverlays[item.matchId];
      const nextVersion = (prev?.version ?? 0) + 1;
      latestOverlays = await writeOverlayAsync(item.matchId, {
        status: prev?.status ?? "pending",
        scoreA: prev?.scoreA ?? null,
        scoreB: prev?.scoreB ?? null,
        winner: prev?.winner ?? null,
        ...(prev?.rubbers ? { rubbers: prev.rubbers } : {}),
        court: item.court,
        version: nextVersion,
        updatedAt: now,
        updatedBy: user.username,
      });
    }

    publishRealtimeEvent({
      type: "match_updated",
      tournamentId: "cmu-badminton-2569",
      timestamp: now,
    });

    return NextResponse.json({ matches: hydrateMatches(latestOverlays) });
  }

  if (!body.matchId || !BASE_MATCH_MAP.has(body.matchId)) {
    return NextResponse.json({ error: "ไม่พบรหัสแมตช์ที่ระบุ" }, { status: 404 });
  }

  if (
    body.court !== undefined &&
    body.court !== null &&
    !TOURNAMENT_COURTS.includes(body.court as (typeof TOURNAMENT_COURTS)[number])
  ) {
    return NextResponse.json(
      { error: `กรุณาเลือกสนามที่เปิดแข่งขันเท่านั้น (${TOURNAMENT_COURTS.join(", ")})` },
      { status: 400 }
    );
  }

  const overlays = await readOverlaysAsync();
  const prev = overlays[body.matchId];
  const nextVersion = (prev?.version ?? 0) + 1;
  const now = new Date().toISOString();

  const nextOverlays = await writeOverlayAsync(body.matchId, {
    status: body.status ?? prev?.status ?? "pending",
    scoreA: prev?.scoreA ?? null,
    scoreB: prev?.scoreB ?? null,
    winner: prev?.winner ?? null,
    ...(prev?.rubbers ? { rubbers: prev.rubbers } : {}),
    court: body.court !== undefined ? body.court : prev?.court ?? null,
    version: nextVersion,
    updatedAt: now,
    updatedBy: user.username,
  });

  publishRealtimeEvent({
    type: "match_updated",
    tournamentId: "cmu-badminton-2569",
    matchId: body.matchId,
    court: body.court ?? prev?.court ?? null,
    version: nextVersion,
    timestamp: now,
  });

  return NextResponse.json({ matches: hydrateMatches(nextOverlays) });
}
