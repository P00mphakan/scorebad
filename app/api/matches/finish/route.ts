import crypto from "crypto";
import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import { isStaff } from "@/lib/roles";
import { hydrateMatches } from "@/lib/data";
import { loadSeason } from "@/lib/season";
import { publishRealtimeEvent } from "@/lib/realtime";
import { appendScoreEvent, readOverlaysAsync, writeOverlayAsync } from "@/lib/store";

export async function POST(req: Request) {
  const user = await getServerSession();
  if (!user) {
    return NextResponse.json(
      { error: "กรุณาเข้าสู่ระบบก่อนยืนยันผลการแข่งขัน" },
      { status: 401 }
    );
  }
  if (!isStaff(user.role)) {
    return NextResponse.json(
      { error: "เฉพาะเจ้าหน้าที่และ Admin เท่านั้นที่บันทึกผลได้" },
      { status: 403 }
    );
  }

  const body = (await req.json()) as {
    matchId?: string;
    scoreA?: number;
    scoreB?: number;
    expectedVersion?: number;
    force?: boolean;
    court?: number | null;
  };

  const season = await loadSeason();
  if (season.tournament.status !== "active") {
    return NextResponse.json({ error: "ปีการแข่งขันนี้ปิดแล้ว แก้ไขผลไม่ได้" }, { status: 409 });
  }
  if (!body.matchId || !season.baseMap.has(body.matchId)) {
    return NextResponse.json({ error: "ไม่พบรหัสแมตช์" }, { status: 404 });
  }

  const overlays = await readOverlaysAsync(season.id);
  const prev = overlays[body.matchId];
  const currentVersion = prev?.version ?? 0;

  if (
    typeof body.expectedVersion === "number" &&
    body.expectedVersion !== currentVersion
  ) {
    return NextResponse.json(
      {
        error: "ข้อมูลแมตช์นี้ถูกแก้ไขโดยผู้อื่นแล้ว กรุณารีเฟรชก่อนยืนยันผล",
        conflict: true,
        currentVersion,
      },
      { status: 409 }
    );
  }

  const base = season.baseMap.get(body.matchId)!;

  // Retroactive edit impact check: warn/block if downstream match already started/finished
  if (base.nextMatchId) {
    const nextOverlay = overlays[base.nextMatchId];
    if (
      nextOverlay &&
      (nextOverlay.status === "live" || nextOverlay.status === "finished") &&
      !body.force
    ) {
      return NextResponse.json(
        {
          error: `รอบถัดไป (${base.nextMatchId}) เริ่มแข่งขันหรือจบแล้ว การแก้ไขผลย้อนหลังจะกระทบสายการแข่งขัน กรุณาให้ Admin ยืนยัน (force) อีกครั้ง`,
          impactWarning: true,
          affectedMatchId: base.nextMatchId,
        },
        { status: 409 }
      );
    }
  }

  const sA = typeof body.scoreA === "number" ? Math.floor(body.scoreA) : prev?.scoreA;
  const sB = typeof body.scoreB === "number" ? Math.floor(body.scoreB) : prev?.scoreB;

  if (
    sA === null ||
    sA === undefined ||
    sB === null ||
    sB === undefined ||
    sA < 0 ||
    sA > 30 ||
    sB < 0 ||
    sB > 30
  ) {
    return NextResponse.json(
      { error: "คะแนนต้องอยู่ระหว่าง 0 ถึง 30 เท่านั้น" },
      { status: 400 }
    );
  }

  if (sA === sB) {
    return NextResponse.json(
      { error: "ไม่สามารถยืนยันผลเสมอได้ กรุณาระบุคะแนนที่ต่างกัน" },
      { status: 400 }
    );
  }

  const now = new Date().toISOString();
  const nextVersion = currentVersion + 1;
  const winner: "A" | "B" = sA > sB ? "A" : "B";
  const targetCourt = body.court !== undefined ? body.court : prev?.court ?? null;

  const nextOverlays = await writeOverlayAsync(season.id, body.matchId, {
    status: "finished",
    scoreA: sA,
    scoreB: sB,
    winner,
    ...(prev?.rubbers ? { rubbers: prev.rubbers } : {}),
    court: targetCourt,
    version: nextVersion,
    updatedAt: now,
    updatedBy: user.username,
  });

  await appendScoreEvent(season.id, {
    id: crypto.randomUUID(),
    matchId: body.matchId,
    action: "finish",
    prevScoreA: prev?.scoreA ?? null,
    prevScoreB: prev?.scoreB ?? null,
    nextScoreA: sA,
    nextScoreB: sB,
    version: nextVersion,
    actor: user.username,
    timestamp: now,
    note: body.force ? "แก้ไขผลย้อนหลังโดยยืนยันผลกระทบสายแข่ง" : "ยืนยันจบการแข่งขัน",
  });

  publishRealtimeEvent({
    type: "match_finished",
    tournamentId: season.id,
    matchId: body.matchId,
    court: targetCourt,
    version: nextVersion,
    timestamp: now,
  });

  return NextResponse.json({
    version: nextVersion,
    matches: hydrateMatches(nextOverlays, season.base),
    advancedTo: base.nextMatchId ?? null,
  });
}
