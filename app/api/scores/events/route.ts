import crypto from "crypto";
import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import { isStaff } from "@/lib/roles";
import { hydrateMatches } from "@/lib/data";
import { loadSeason } from "@/lib/season";
import { publishRealtimeEvent } from "@/lib/realtime";
import {
  appendScoreEvent,
  readOverlaysAsync,
  readScoreEvents,
  writeOverlayAsync,
} from "@/lib/store";
import type { RubberScore } from "@/lib/types";

export async function GET(req: Request) {
  const user = await getServerSession();
  if (!user || !isStaff(user.role)) {
    return NextResponse.json({ error: "กรุณาเข้าสู่ระบบเพื่อดูประวัติคะแนน" }, { status: 401 });
  }
  const { searchParams } = new URL(req.url);
  const matchId = searchParams.get("matchId");
  const season = await loadSeason();
  const events = await readScoreEvents(season.id);
  const filtered = matchId ? events.filter((e) => e.matchId === matchId) : events.slice(0, 100);
  return NextResponse.json({ events: filtered });
}

export async function POST(req: Request) {
  const user = await getServerSession();
  if (!user) {
    return NextResponse.json(
      { error: "กรุณาเข้าสู่ระบบก่อนบันทึกคะแนน" },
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
    expectedVersion?: number;
    action?: "point_add" | "point_sub" | "set_score" | "undo";
    side?: "A" | "B";
    rubberIndex?: number;
    scoreA?: number | null;
    scoreB?: number | null;
    court?: number | null;
  };

  const season = await loadSeason();
  if (season.tournament.status !== "active") {
    return NextResponse.json({ error: "ปีการแข่งขันนี้ปิดแล้ว แก้ไขผลไม่ได้" }, { status: 409 });
  }
  if (!body.matchId || !season.baseMap.has(body.matchId)) {
    return NextResponse.json({ error: "ไม่พบรหัสแมตช์ที่ระบุ" }, { status: 404 });
  }

  const overlays = await readOverlaysAsync(season.id);
  const prev = overlays[body.matchId];
  const currentVersion = prev?.version ?? 0;

  // Optimistic locking: prevent two referees from overwriting each other
  if (
    typeof body.expectedVersion === "number" &&
    body.expectedVersion !== currentVersion
  ) {
    return NextResponse.json(
      {
        error: "มีกรรมการหรือผู้ดูแลท่านอื่นอัปเดตแมตช์นี้แล้ว กรุณารีเฟรชข้อมูลล่าสุดก่อนบันทึกซ้ำ",
        conflict: true,
        currentVersion,
        matches: hydrateMatches(overlays, season.base),
      },
      { status: 409 }
    );
  }

  const base = season.baseMap.get(body.matchId)!;
  const now = new Date().toISOString();
  const nextVersion = currentVersion + 1;

  // Court permission check for referee role
  const targetCourt = body.court !== undefined ? body.court : prev?.court ?? null;
  if (
    user.role === "referee" &&
    targetCourt !== null &&
    user.assignedCourts?.length &&
    !user.assignedCourts.includes(targetCourt)
  ) {
    return NextResponse.json(
      { error: `คุณไม่ได้รับมอบหมายให้ดูแลสนาม ${targetCourt}` },
      { status: 403 }
    );
  }

  if (body.action === "undo") {
    const events = await readScoreEvents(season.id);
    const last = events.find((e) => e.matchId === body.matchId && e.action !== "undo");
    if (!last) {
      return NextResponse.json(
        { error: "ไม่มีประวัติคะแนนให้ย้อนกลับ (Undo)" },
        { status: 400 }
      );
    }

    let nextRubbers: RubberScore[] | undefined = prev?.rubbers;
    if (base.category === "TEAM" && typeof last.rubberIndex === "number" && prev?.rubbers) {
      nextRubbers = prev.rubbers.map((r, i) =>
        i === last.rubberIndex
          ? {
              ...r,
              scoreA: last.prevScoreA,
              scoreB: last.prevScoreB,
              winner: null,
              status: "pending" as const,
            }
          : r
      );
    }

    const nextOverlays = await writeOverlayAsync(season.id, body.matchId, {
      status: prev?.status === "finished" ? "live" : prev?.status ?? "live",
      scoreA: base.category === "TEAM" ? prev?.scoreA ?? 0 : last.prevScoreA,
      scoreB: base.category === "TEAM" ? prev?.scoreB ?? 0 : last.prevScoreB,
      winner: base.category === "TEAM" ? prev?.winner ?? null : null,
      ...(nextRubbers ? { rubbers: nextRubbers } : {}),
      court: targetCourt,
      version: nextVersion,
      updatedAt: now,
      updatedBy: user.username,
    });

    await appendScoreEvent(season.id, {
      id: crypto.randomUUID(),
      matchId: body.matchId,
      rubberIndex: last.rubberIndex,
      action: "undo",
      prevScoreA: last.nextScoreA,
      prevScoreB: last.nextScoreB,
      nextScoreA: last.prevScoreA,
      nextScoreB: last.prevScoreB,
      version: nextVersion,
      actor: user.username,
      timestamp: now,
      note: `Undo เหตุการณ์ ${last.action}`,
    });

    publishRealtimeEvent({
      type: "score_event",
      tournamentId: season.id,
      matchId: body.matchId,
      court: targetCourt,
      version: nextVersion,
      timestamp: now,
    });

    return NextResponse.json({
      version: nextVersion,
      matches: hydrateMatches(nextOverlays, season.base),
    });
  }

  // Validate 0-30 range
  const clampCheck = (v: unknown) =>
    typeof v === "number" && (v < 0 || v > 30);

  if (clampCheck(body.scoreA) || clampCheck(body.scoreB)) {
    return NextResponse.json(
      { error: "คะแนนต้องอยู่ระหว่าง 0 ถึง 30 เท่านั้น" },
      { status: 400 }
    );
  }

  const prevA = prev?.scoreA ?? 0;
  const prevB = prev?.scoreB ?? 0;
  let nextA = prevA;
  let nextB = prevB;

  if (body.action === "point_add") {
    if (body.side === "A") nextA = Math.min(30, prevA + 1);
    else if (body.side === "B") nextB = Math.min(30, prevB + 1);
  } else if (body.action === "point_sub") {
    if (body.side === "A") nextA = Math.max(0, prevA - 1);
    else if (body.side === "B") nextB = Math.max(0, prevB - 1);
  } else if (body.action === "set_score") {
    nextA = typeof body.scoreA === "number" ? Math.min(30, Math.max(0, Math.floor(body.scoreA))) : prevA;
    nextB = typeof body.scoreB === "number" ? Math.min(30, Math.max(0, Math.floor(body.scoreB))) : prevB;
  }

  const nextOverlays = await writeOverlayAsync(season.id, body.matchId, {
    status: prev?.status === "finished" ? "finished" : "live",
    scoreA: nextA,
    scoreB: nextB,
    winner: prev?.winner ?? null,
    ...(prev?.rubbers ? { rubbers: prev.rubbers } : {}),
    court: targetCourt,
    version: nextVersion,
    updatedAt: now,
    updatedBy: user.username,
  });

  await appendScoreEvent(season.id, {
    id: crypto.randomUUID(),
    matchId: body.matchId,
    action: body.action ?? "set_score",
    side: body.side,
    prevScoreA: prevA,
    prevScoreB: prevB,
    nextScoreA: nextA,
    nextScoreB: nextB,
    version: nextVersion,
    actor: user.username,
    timestamp: now,
  });

  publishRealtimeEvent({
    type: "score_event",
    tournamentId: season.id,
    matchId: body.matchId,
    court: targetCourt,
    version: nextVersion,
    timestamp: now,
  });

  return NextResponse.json({
    version: nextVersion,
    matches: hydrateMatches(nextOverlays, season.base),
  });
}
