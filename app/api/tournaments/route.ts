import crypto from "crypto";
import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import { hydrateMatches } from "@/lib/data";
import { getDbBackendLabel } from "@/lib/db";
import { publishRealtimeEvent } from "@/lib/realtime";
import { verifySameOrigin } from "@/lib/security";
import {
  readCourts,
  readOverlaysAsync,
  readTournaments,
  saveTournaments,
} from "@/lib/store";
import { CATEGORIES, type CheckinDisplayMode, type TournamentRecord } from "@/lib/types";

export async function GET() {
  const [tournaments, courts] = await Promise.all([readTournaments(), readCourts()]);
  return NextResponse.json({
    backend: getDbBackendLabel(),
    courts,
    tournaments,
    categories: CATEGORIES,
    scoringRule: {
      minScore: 0,
      maxScore: 30,
      teamBestOf: 3,
      teamOrder: ["MD", "WD", "XD"],
    },
  });
}

export async function POST(req: Request) {
  const csrf = verifySameOrigin(req);
  if (csrf) return csrf;
  const user = await getServerSession();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "เฉพาะ Admin เท่านั้น" }, { status: 403 });
  }

  const body = (await req.json()) as {
    name?: string;
    season?: string;
    teamDates?: string[];
    pairDates?: string[];
    setActive?: boolean;
    templateFromId?: string;
  };
  if (!body.name?.trim() || !body.season?.trim()) {
    return NextResponse.json({ error: "กรุณาระบุชื่อรายการและปี พ.ศ." }, { status: 400 });
  }

  const existing = await readTournaments();
  const sourceTemplate = body.templateFromId
    ? existing.find((t) => t.id === body.templateFromId)
    : undefined;
  const id = `cmu-${body.season.trim()}-${crypto.randomBytes(3).toString("hex")}`;
  const created: TournamentRecord = {
    id,
    name: body.name.trim(),
    season: body.season.trim(),
    status: body.setActive ? "active" : "draft",
    teamDates: body.teamDates ?? [],
    pairDates: body.pairDates ?? [],
    checkinDisplayMode: sourceTemplate?.checkinDisplayMode ?? "day_play",
    frozen: false,
    checkinClosedForTournament: false,
    templateFromId: sourceTemplate?.id,
    createdAt: new Date().toISOString(),
  };

  const next = body.setActive
    ? [
        created,
        ...existing.map((t) =>
          t.status === "active" ? { ...t, status: "archived" as const, archivedAt: new Date().toISOString() } : t
        ),
      ]
    : [created, ...existing];

  await saveTournaments(next);
  publishRealtimeEvent({ type: "tournaments_updated", timestamp: new Date().toISOString() });
  return NextResponse.json({ tournament: created, tournaments: next }, { status: 201 });
}

export async function PATCH(req: Request) {
  const csrf = verifySameOrigin(req);
  if (csrf) return csrf;
  const user = await getServerSession();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "เฉพาะ Admin เท่านั้น" }, { status: 403 });
  }

  const body = (await req.json()) as {
    id?: string;
    action?: "activate" | "archive" | "set_checkin_mode" | "set_freeze" | "set_checkin_closed";
    checkinDisplayMode?: CheckinDisplayMode;
    frozen?: boolean;
    checkinClosedForTournament?: boolean;
  };
  if (!body.id) {
    return NextResponse.json({ error: "กรุณาระบุรหัสรายการ" }, { status: 400 });
  }

  const existing = await readTournaments();
  const target = existing.find((t) => t.id === body.id);
  if (!target) {
    return NextResponse.json({ error: "ไม่พบรายการแข่งขัน" }, { status: 404 });
  }

  const now = new Date().toISOString();
  let next: TournamentRecord[];

  if (body.action === "set_freeze") {
    const frozen = Boolean(body.frozen);
    next = existing.map((t) =>
      t.id === body.id ? { ...t, frozen } : t
    );
  } else if (body.action === "set_checkin_closed") {
    const checkinClosedForTournament = Boolean(body.checkinClosedForTournament);
    next = existing.map((t) =>
      t.id === body.id ? { ...t, checkinClosedForTournament } : t
    );
  } else if (body.action === "set_checkin_mode") {
    const mode = body.checkinDisplayMode;
    if (mode !== "day_play" && mode !== "all") {
      return NextResponse.json(
        { error: "รูปแบบการแสดงผล Check-in ไม่ถูกต้อง" },
        { status: 400 }
      );
    }
    next = existing.map((t) =>
      t.id === body.id ? { ...t, checkinDisplayMode: mode } : t
    );
  } else if (body.action === "archive") {
    // Capture historical snapshot of finished matches, champions & full 1st–4th podiums
    const matches = hydrateMatches(await readOverlaysAsync()).filter((m) => m.status !== "bye");
    const champions: { category: string; winner: string; org: string }[] = [];
    const podiums: {
      category: string;
      gold?: { name: string; org: string };
      silver?: { name: string; org: string };
      bronze: { name: string; org: string }[];
    }[] = [];
    for (const c of CATEGORIES) {
      const catMatches = matches.filter((m) => m.category === c.id);
      const maxRound = Math.max(...catMatches.map((m) => m.roundIndex), 0);
      const finalMatch = catMatches.find((m) => m.roundIndex === maxRound);
      const semiMatches = catMatches
        .filter((m) => m.roundIndex === maxRound - 1)
        .sort((a, b) => a.matchNumber - b.matchNumber);

      let gold: { name: string; org: string } | undefined;
      let silver: { name: string; org: string } | undefined;
      if (finalMatch?.status === "finished" && finalMatch.winner) {
        const gSlot = finalMatch.winner === "A" ? finalMatch.teamA : finalMatch.teamB;
        const sSlot = finalMatch.winner === "A" ? finalMatch.teamB : finalMatch.teamA;
        if (gSlot && !gSlot.isBye) {
          gold = { name: gSlot.name, org: gSlot.org };
          champions.push({ category: c.shortName, winner: gSlot.name, org: gSlot.org });
        }
        if (sSlot && !sSlot.isBye) {
          silver = { name: sSlot.name, org: sSlot.org };
        }
      }

      const bronze: { name: string; org: string }[] = [];
      for (const sm of semiMatches) {
        if (sm.status === "finished" && sm.winner) {
          const loser = sm.winner === "A" ? sm.teamB : sm.teamA;
          if (loser && !loser.isBye) {
            bronze.push({ name: loser.name, org: loser.org });
          }
        }
      }

      if (gold || silver || bronze.length > 0) {
        podiums.push({ category: c.shortName, gold, silver, bronze });
      }
    }
    next = existing.map((t) =>
      t.id === body.id
        ? {
            ...t,
            status: "archived" as const,
            frozen: true,
            checkinClosedForTournament: true,
            archivedAt: now,
            summary: {
              totalMatches: matches.length,
              finishedMatches: matches.filter((m) => m.status === "finished").length,
              champions,
              podiums,
            },
          }
        : t
    );
  } else {
    next = existing.map((t) =>
      t.id === body.id
        ? { ...t, status: "active" as const }
        : t.status === "active"
        ? { ...t, status: "archived" as const, archivedAt: t.archivedAt ?? now }
        : t
    );
  }

  await saveTournaments(next);
  publishRealtimeEvent({ type: "tournaments_updated", timestamp: now });
  return NextResponse.json({ tournaments: next });
}
