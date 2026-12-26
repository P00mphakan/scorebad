import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import {
  readCheckinGates,
  readCheckins,
  readCourts,
  readOrgOverrides,
  readOverlaysAsync,
  readScoreEvents,
  readTournaments,
} from "@/lib/store";

export const dynamic = "force-dynamic";

/**
 * 1-Click Full Tournament Backup JSON (Admin only)
 * Exports tournaments, courts, match overlays, checkins, gates, org overrides, and score audit log.
 */
export async function GET() {
  const user = await getServerSession();
  if (!user || user.role !== "admin") {
    return NextResponse.json(
      { error: "เฉพาะผู้ดูแลระบบ (Admin) เท่านั้น" },
      { status: 403 }
    );
  }

  const [
    tournaments,
    courts,
    overlays,
    checkins,
    checkinGates,
    orgOverrides,
    scoreEvents,
  ] = await Promise.all([
    readTournaments(),
    readCourts(),
    readOverlaysAsync(),
    readCheckins(),
    readCheckinGates(),
    readOrgOverrides(),
    readScoreEvents(),
  ]);

  const payload = {
    schemaVersion: 1,
    app: "CMU Badminton (BTMS)",
    exportedAt: new Date().toISOString(),
    exportedBy: user.email || user.username,
    counts: {
      tournaments: tournaments.length,
      courts: courts.length,
      matchOverlays: Object.keys(overlays).length,
      checkins: Object.keys(checkins).length,
      scoreEvents: scoreEvents.length,
    },
    data: {
      tournaments,
      courts,
      overlays,
      checkins,
      checkinGates,
      orgOverrides,
      scoreEvents,
    },
  };

  const stamp = new Date().toISOString().slice(0, 10);
  return new NextResponse(JSON.stringify(payload, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="cmu-badminton-backup-${stamp}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
