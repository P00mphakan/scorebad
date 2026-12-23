import crypto from "crypto";
import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import { isStaff } from "@/lib/roles";
import {
  hydrateMatches,
  summarizeMatchGames,
  summarizeTeamRubbers,
} from "@/lib/data";
import { publishRealtimeEvent } from "@/lib/realtime";
import { loadSeason } from "@/lib/season";
import { verifySameOrigin } from "@/lib/security";
import {
  appendScoreEvent,
  deleteOverlayAsync,
  readCourts,
  readOverlaysAsync,
  writeOverlayAsync,
} from "@/lib/store";
import type { GameScore, RubberScore } from "@/lib/types";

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
  if (!isStaff(user.role)) {
    return NextResponse.json(
      { error: "เฉพาะเจ้าหน้าที่และ Admin เท่านั้นที่บันทึกผลได้" },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const matchId = decodeURIComponent(id);
  const season = await loadSeason();
  if (season.tournament.status !== "active") {
    return NextResponse.json({ error: "ปีการแข่งขันนี้ปิดแล้ว แก้ไขผลไม่ได้" }, { status: 409 });
  }
  const base = season.baseMap.get(matchId);
  if (!base) {
    return NextResponse.json({ error: "ไม่พบแมตช์ที่ระบุ" }, { status: 404 });
  }

  const body = (await req.json()) as {
    action?: "save" | "reset";
    status?: "pending" | "live" | "finished";
    scoreA?: number | null;
    scoreB?: number | null;
    rubbers?: RubberScore[];
    games?: GameScore[];
    court?: number | null;
    expectedVersion?: number;
    force?: boolean;
  };

  const overlays = await readOverlaysAsync(season.id);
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
        matches: hydrateMatches(overlays, season.base),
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
    const nextOverlays = await deleteOverlayAsync(season.id, matchId);
    await appendScoreEvent(season.id, {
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
      tournamentId: season.id,
      matchId,
      court: targetCourt,
      version: nextVersion,
      timestamp: now,
    });
    return NextResponse.json({ matches: hydrateMatches(nextOverlays, season.base) });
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

    const currentHydrated = hydrateMatches(overlays, season.base).find((m) => m.id === matchId);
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

    const nextOverlays = await writeOverlayAsync(season.id, matchId, {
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

    await appendScoreEvent(season.id, {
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

    const hydratedAll = hydrateMatches(nextOverlays, season.base);
    const updatedMatch = hydratedAll.find((m) => m.id === matchId);

    publishRealtimeEvent({
      type: agg.status === "finished" ? "match_finished" : "match_updated",
      tournamentId: season.id,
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

  // Individual doubles category with per-game scores (best of 3 games, 0-30 points per game)
  if (Array.isArray(body.games) && body.games.length === 3) {
    for (const g of body.games) {
      if (
        (typeof g.scoreA === "number" && (g.scoreA < 0 || g.scoreA > 30)) ||
        (typeof g.scoreB === "number" && (g.scoreB < 0 || g.scoreB > 30))
      ) {
        return NextResponse.json(
          { error: "คะแนนแต่ละเกมต้องอยู่ระหว่าง 0 ถึง 30 เท่านั้น" },
          { status: 400 }
        );
      }
    }

    const sanitizedGames: GameScore[] = body.games.map((g, idx) => {
      const gameNum = (idx + 1) as 1 | 2 | 3;
      const gA =
        typeof g.scoreA === "number" && Number.isFinite(g.scoreA) && g.scoreA >= 0
          ? Math.floor(g.scoreA)
          : null;
      const gB =
        typeof g.scoreB === "number" && Number.isFinite(g.scoreB) && g.scoreB >= 0
          ? Math.floor(g.scoreB)
          : null;
      let gWinner: "A" | "B" | null = null;
      let gStatus: "pending" | "finished" = "pending";
      if (g.status === "finished" && gA !== null && gB !== null && gA !== gB) {
        gStatus = "finished";
        gWinner = gA > gB ? "A" : "B";
      } else if (g.winner === "A" || g.winner === "B") {
        gStatus = "finished";
        gWinner = g.winner;
      }
      return { game: gameNum, scoreA: gA, scoreB: gB, winner: gWinner, status: gStatus };
    });

    const agg = summarizeMatchGames(sanitizedGames);
    const finalStatus: "pending" | "live" | "finished" =
      agg.status === "finished"
        ? "finished"
        : body.status === "live"
        ? "live"
        : agg.status;
    const finalWinner = agg.winner;

    if (
      base.nextMatchId &&
      prev?.winner &&
      finalWinner &&
      prev.winner !== finalWinner
    ) {
      const downstream = overlays[base.nextMatchId];
      if (
        downstream &&
        (downstream.status === "live" || downstream.status === "finished") &&
        !body.force
      ) {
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

    const nextOverlays = await writeOverlayAsync(season.id, matchId, {
      status: finalStatus,
      scoreA: agg.winsA,
      scoreB: agg.winsB,
      winner: finalWinner,
      games: sanitizedGames,
      court: targetCourt,
      version: nextVersion,
      updatedAt: now,
      updatedBy: user.username,
    });

    const gameNote = sanitizedGames
      .filter((g) => g.scoreA !== null && g.scoreB !== null)
      .map((g) => `G${g.game}: ${g.scoreA}-${g.scoreB}`)
      .join(", ");

    await appendScoreEvent(season.id, {
      id: crypto.randomUUID(),
      matchId,
      action: finalStatus === "finished" ? "finish" : "set_score",
      prevScoreA: prev?.scoreA ?? null,
      prevScoreB: prev?.scoreB ?? null,
      nextScoreA: agg.winsA,
      nextScoreB: agg.winsB,
      version: nextVersion,
      actor: user.username,
      timestamp: now,
      note: gameNote ? `ผลเกม ${agg.winsA}-${agg.winsB} (${gameNote})` : undefined,
    });

    const hydratedAll = hydrateMatches(nextOverlays, season.base);
    const updatedMatch = hydratedAll.find((m) => m.id === matchId);

    publishRealtimeEvent({
      type: finalStatus === "finished" ? "match_finished" : "match_updated",
      tournamentId: season.id,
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

  // Fallback legacy single-pair score (0-30 strict)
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

  const nextOverlays = await writeOverlayAsync(season.id, matchId, {
    status: desiredStatus,
    scoreA: sA,
    scoreB: sB,
    winner,
    court: targetCourt,
    version: nextVersion,
    updatedAt: now,
    updatedBy: user.username,
  });

  await appendScoreEvent(season.id, {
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

  const hydratedAll = hydrateMatches(nextOverlays, season.base);
  const updatedMatch = hydratedAll.find((m) => m.id === matchId);

  publishRealtimeEvent({
    type: desiredStatus === "finished" ? "match_finished" : "match_updated",
    tournamentId: season.id,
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
