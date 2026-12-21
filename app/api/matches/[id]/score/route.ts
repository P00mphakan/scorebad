import crypto from "crypto";
import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import { BASE_MATCH_MAP, hydrateMatches, summarizeTeamRubbers } from "@/lib/data";
import { publishRealtimeEvent } from "@/lib/realtime";
import { verifySameOrigin } from "@/lib/security";
import {
  appendScoreEvent,
  deleteOverlayAsync,
  readCourts,
  readOverlaysAsync,
  writeOverlayAsync,
} from "@/lib/store";
import type { RubberScore } from "@/lib/types";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const csrf = verifySameOrigin(req);
  if (csrf) return csrf;
  const user = await getServerSession();
  if (!user) {
    return NextResponse.json(
      { error: "กรุณาเข้าสู่ระบบก่อนบันทึกผลการแข่งขัน" },
      { status: 401 }
    );
  }
  if (user.role === "pending") {
    return NextResponse.json(
      { error: "บัญชีของคุณยังรออนุมัติสิทธิ์จากผู้ดูแลระบบ (Admin)" },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const matchId = decodeURIComponent(id);
  const base = BASE_MATCH_MAP.get(matchId);
  if (!base) {
    return NextResponse.json({ error: "ไม่พบแมตช์ที่ระบุ" }, { status: 404 });
  }

  const body = (await req.json()) as {
    action?: "save" | "reset";
    status?: "pending" | "live" | "finished";
    scoreA?: number | null;
    scoreB?: number | null;
    rubbers?: RubberScore[];
    court?: number | null;
    expectedVersion?: number;
    force?: boolean;
  };

  const overlays = await readOverlaysAsync();
  const prev = overlays[matchId];
  const currentVersion = prev?.version ?? 0;

  // Optimistic locking check
  if (
    typeof body.expectedVersion === "number" &&
    body.expectedVersion !== currentVersion
  ) {
    return NextResponse.json(
      {
        error: "มีกรรมการหรือผู้ดูแลท่านอื่นบันทึกแมตช์นี้ไปแล้ว กรุณารีเฟรชข้อมูลล่าสุดก่อนบันทึกอีกครั้ง",
        conflict: true,
        currentVersion,
        matches: hydrateMatches(overlays),
      },
      { status: 409 }
    );
  }

  const targetCourt = body.court !== undefined ? body.court : prev?.court ?? null;
  if (targetCourt !== null) {
    const activeCourts = (await readCourts()).filter((c) => c.active).map((c) => c.number);
    if (!activeCourts.includes(targetCourt)) {
      return NextResponse.json(
        { error: `กรุณาเลือกสนามที่เปิดแข่งขันเท่านั้น (${activeCourts.join(", ")})` },
        { status: 400 }
      );
    }
  }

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

  const now = new Date().toISOString();
  const nextVersion = currentVersion + 1;

  if (body.action === "reset") {
    const nextOverlays = await deleteOverlayAsync(matchId);
    await appendScoreEvent({
      id: crypto.randomUUID(),
      matchId,
      action: "reset",
      prevScoreA: prev?.scoreA ?? null,
      prevScoreB: prev?.scoreB ?? null,
      nextScoreA: null,
      nextScoreB: null,
      version: nextVersion,
      actor: user.username,
      timestamp: now,
      note: "ล้างผลการแข่งขัน",
    });
    publishRealtimeEvent({
      type: "match_updated",
      tournamentId: "cmu-badminton-2569",
      matchId,
      court: targetCourt,
      version: nextVersion,
      timestamp: now,
    });
    return NextResponse.json({ matches: hydrateMatches(nextOverlays) });
  }

  if (base.category === "TEAM") {
    if (!Array.isArray(body.rubbers) || body.rubbers.length !== 3) {
      return NextResponse.json(
        { error: "ข้อมูลประเภททีมต้องมีครบ 3 คู่ (ชายคู่ หญิงคู่ คู่ผสม)" },
        { status: 400 }
      );
    }

    for (const r of body.rubbers) {
      if (
        (typeof r.scoreA === "number" && (r.scoreA < 0 || r.scoreA > 30)) ||
        (typeof r.scoreB === "number" && (r.scoreB < 0 || r.scoreB > 30))
      ) {
        return NextResponse.json(
          { error: "คะแนนแต่ละคู่ต้องอยู่ระหว่าง 0 ถึง 30 เท่านั้น" },
          { status: 400 }
        );
      }
    }

    const sanitized: RubberScore[] = body.rubbers.map((r, idx) => {
      const orderMeta = [
        { type: "MD" as const, label: "ชายคู่", order: 1 },
        { type: "WD" as const, label: "หญิงคู่", order: 2 },
        { type: "XD" as const, label: "คู่ผสม", order: 3 },
      ][idx];
      const sA =
        typeof r.scoreA === "number" && Number.isFinite(r.scoreA) && r.scoreA >= 0
          ? Math.floor(r.scoreA)
          : null;
      const sB =
        typeof r.scoreB === "number" && Number.isFinite(r.scoreB) && r.scoreB >= 0
          ? Math.floor(r.scoreB)
          : null;
      let winner: "A" | "B" | null = null;
      let status: "pending" | "finished" = "pending";

      if (r.status === "finished" && sA !== null && sB !== null && sA !== sB) {
        status = "finished";
        winner = sA > sB ? "A" : "B";
      } else if (r.winner === "A" || r.winner === "B") {
        status = "finished";
        winner = r.winner;
      }

      return {
        ...orderMeta,
        scoreA: sA,
        scoreB: sB,
        winner,
        status,
      };
    });

    const currentHydrated = hydrateMatches(overlays).find((m) => m.id === matchId);
    const agg = summarizeTeamRubbers(
      sanitized,
      currentHydrated?.teamA ?? null,
      currentHydrated?.teamB ?? null
    );

    // Retroactive impact check if previous winner changes and downstream started/finished
    if (
      base.nextMatchId &&
      prev?.winner &&
      agg.winner &&
      prev.winner !== agg.winner
    ) {
      const downstream = overlays[base.nextMatchId];
      if (downstream && (downstream.status === "live" || downstream.status === "finished") && !body.force) {
        return NextResponse.json(
          {
            error: `รอบถัดไป (${base.nextMatchId}) เริ่มแข่งหรือจบแล้ว การเปลี่ยนผลทีมจะกระทบสายแข่งขัน`,
            impactWarning: true,
            affectedMatchId: base.nextMatchId,
          },
          { status: 409 }
        );
      }
    }

    const nextOverlays = await writeOverlayAsync(matchId, {
      status: agg.status,
      scoreA: agg.winsA,
      scoreB: agg.winsB,
      winner: agg.winner,
      rubbers: sanitized,
      court: targetCourt,
      version: nextVersion,
      updatedAt: now,
      updatedBy: user.username,
    });

    await appendScoreEvent({
      id: crypto.randomUUID(),
      matchId,
      action: agg.status === "finished" ? "finish" : "set_score",
      prevScoreA: prev?.scoreA ?? null,
      prevScoreB: prev?.scoreB ?? null,
      nextScoreA: agg.winsA,
      nextScoreB: agg.winsB,
      version: nextVersion,
      actor: user.username,
      timestamp: now,
      note: agg.summary,
    });

    const hydratedAll = hydrateMatches(nextOverlays);
    const updatedMatch = hydratedAll.find((m) => m.id === matchId);

    publishRealtimeEvent({
      type: agg.status === "finished" ? "match_finished" : "match_updated",
      tournamentId: "cmu-badminton-2569",
      matchId,
      court: targetCourt,
      version: nextVersion,
      timestamp: now,
      payload: { match: updatedMatch },
    });

    return NextResponse.json({
      version: nextVersion,
      updatedMatch,
      matches: hydratedAll,
    });
  }

  // Individual doubles category (0-30 strict)
  if (
    (typeof body.scoreA === "number" && (body.scoreA < 0 || body.scoreA > 30)) ||
    (typeof body.scoreB === "number" && (body.scoreB < 0 || body.scoreB > 30))
  ) {
    return NextResponse.json(
      { error: "คะแนนต้องอยู่ระหว่าง 0 ถึง 30 เท่านั้น" },
      { status: 400 }
    );
  }

  const sA =
    typeof body.scoreA === "number" && Number.isFinite(body.scoreA) && body.scoreA >= 0
      ? Math.floor(body.scoreA)
      : null;
  const sB =
    typeof body.scoreB === "number" && Number.isFinite(body.scoreB) && body.scoreB >= 0
      ? Math.floor(body.scoreB)
      : null;
  const desiredStatus = body.status ?? "live";
  let winner: "A" | "B" | null = null;

  if (desiredStatus === "finished") {
    if (sA === null || sB === null || sA === sB) {
      return NextResponse.json(
        { error: "กรุณาระบุคะแนนทั้งสองฝ่ายและต้องไม่เสมอกันก่อนยืนยันจบแมตช์" },
        { status: 400 }
      );
    }
    winner = sA > sB ? "A" : "B";
  }

  // Retroactive impact check if previous winner changes and downstream started/finished
  if (
    base.nextMatchId &&
    prev?.winner &&
    winner &&
    prev.winner !== winner
  ) {
    const downstream = overlays[base.nextMatchId];
    if (downstream && (downstream.status === "live" || downstream.status === "finished") && !body.force) {
      return NextResponse.json(
        {
          error: `รอบถัดไป (${base.nextMatchId}) เริ่มแข่งหรือจบแล้ว การเปลี่ยนผู้ชนะจะกระทบสายแข่งขัน`,
          impactWarning: true,
          affectedMatchId: base.nextMatchId,
        },
        { status: 409 }
      );
    }
  }

  const nextOverlays = await writeOverlayAsync(matchId, {
    status: desiredStatus,
    scoreA: sA,
    scoreB: sB,
    winner,
    court: targetCourt,
    version: nextVersion,
    updatedAt: now,
    updatedBy: user.username,
  });

  await appendScoreEvent({
    id: crypto.randomUUID(),
    matchId,
    action: desiredStatus === "finished" ? "finish" : "set_score",
    prevScoreA: prev?.scoreA ?? null,
    prevScoreB: prev?.scoreB ?? null,
    nextScoreA: sA,
    nextScoreB: sB,
    version: nextVersion,
    actor: user.username,
    timestamp: now,
  });

  const hydratedAll = hydrateMatches(nextOverlays);
  const updatedMatch = hydratedAll.find((m) => m.id === matchId);

  publishRealtimeEvent({
    type: desiredStatus === "finished" ? "match_finished" : "match_updated",
    tournamentId: "cmu-badminton-2569",
    matchId,
    court: targetCourt,
    version: nextVersion,
    timestamp: now,
    payload: { match: updatedMatch },
  });

  return NextResponse.json({
    version: nextVersion,
    updatedMatch,
    matches: hydratedAll,
  });
}
