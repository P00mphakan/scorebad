import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import { isAdmin } from "@/lib/roles";
import { hydrateMatches } from "@/lib/data";
import { loadPublicSeason, loadSeason } from "@/lib/season";
import { publishRealtimeEvent } from "@/lib/realtime";
import { verifySameOrigin } from "@/lib/security";
import { readCourts, readOverlaysAsync, writeOverlayAsync } from "@/lib/store";
import type { CategoryId } from "@/lib/types";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const category = searchParams.get("category") as CategoryId | null;
  const courtParam = searchParams.get("court");
  const status = searchParams.get("status");

  const view = await loadPublicSeason(searchParams.get("year"));
  if (!view) return NextResponse.json({ error: "ไม่พบปีการแข่งขัน" }, { status: 404 });
  const { season } = view;
  const [overlays, session] = await Promise.all([
    readOverlaysAsync(season.id),
    getServerSession(),
  ]);
  let matches = hydrateMatches(overlays, season.base);

  if (category) matches = matches.filter((m) => m.category === category);
  if (courtParam) {
    const c = Number(courtParam);
    matches = matches.filter((m) => m.court === c);
  }
  if (status) matches = matches.filter((m) => m.status === status);

  // Strip internal usernames from unauthenticated public responses
  if (!session) {
    matches = matches.map(({ updatedBy: _u, ...rest }) => rest);
  }

  return NextResponse.json({ matches, year: season.tournament.season });
}

/**
 * Assign court / update match scheduling metadata (Admin only)
 * Supports both single assignment ({ matchId, court, status }) and bulk ({ assignments: [...] }).
 */
export async function POST(req: Request) {
  const csrf = verifySameOrigin(req);
  if (csrf) return csrf;
  const user = await getServerSession();
  if (!user || !isAdmin(user.role)) {
    return NextResponse.json(
      { error: "เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่จัดการสนาม/แมตช์ได้" },
      { status: 403 }
    );
  }

  const season = await loadSeason();
  const activeCourts = (await readCourts()).filter((c) => c.active).map((c) => c.number);

  const body = (await req.json()) as {
    matchId?: string;
    court?: number | null;
    status?: "pending" | "live";
    assignments?: { matchId: string; court: number | null }[];
  };

  // Bulk assignment for Day Play auto-queue
  if (Array.isArray(body.assignments) && body.assignments.length > 0) {
    const overlays = await readOverlaysAsync(season.id);
    const now = new Date().toISOString();
    let latestOverlays = overlays;

    for (const item of body.assignments) {
      if (!item.matchId || !season.baseMap.has(item.matchId)) continue;
      if (item.court !== null && !activeCourts.includes(item.court)) {
        continue;
      }
      const prev = latestOverlays[item.matchId];
      const nextVersion = (prev?.version ?? 0) + 1;
      latestOverlays = await writeOverlayAsync(season.id, item.matchId, {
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
      tournamentId: season.id,
      timestamp: now,
    });

    return NextResponse.json({ matches: hydrateMatches(latestOverlays, season.base) });
  }

  if (!body.matchId || !season.baseMap.has(body.matchId)) {
    return NextResponse.json({ error: "ไม่พบรหัสแมตช์ที่ระบุ" }, { status: 404 });
  }

  if (
    body.court !== undefined &&
    body.court !== null &&
    !activeCourts.includes(body.court)
  ) {
    return NextResponse.json(
      { error: `กรุณาเลือกสนามที่เปิดแข่งขันเท่านั้น (${activeCourts.join(", ")})` },
      { status: 400 }
    );
  }

  const overlays = await readOverlaysAsync(season.id);
  const prev = overlays[body.matchId];
  const nextVersion = (prev?.version ?? 0) + 1;
  const now = new Date().toISOString();

  const nextOverlays = await writeOverlayAsync(season.id, body.matchId, {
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
    tournamentId: season.id,
    matchId: body.matchId,
    court: body.court ?? prev?.court ?? null,
    version: nextVersion,
    timestamp: now,
  });

  return NextResponse.json({ matches: hydrateMatches(nextOverlays, season.base) });
}
