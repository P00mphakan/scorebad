import {
  DEFAULT_GAMES,
  DEFAULT_RUBBERS,
  ORG_NAMES,
  type BaseMatchDef,
  type BracketSlot,
  type CategoryId,
  type GameScore,
  type HydratedMatch,
  type MatchResultOverlay,
  type RubberScore,
} from "../types";
import { TEAM_MATCHES } from "./team";
import {
  MD35_MATCHES,
  MD_MATCHES,
  OPEN_MATCHES,
  WD40_MATCHES,
  WD_MATCHES,
  XD35_MATCHES,
  XD40_MATCHES,
  XD_MATCHES,
} from "./doubles";

export const ALL_BASE_MATCHES: BaseMatchDef[] = [
  ...TEAM_MATCHES,
  ...MD_MATCHES,
  ...MD35_MATCHES,
  ...OPEN_MATCHES,
  ...WD_MATCHES,
  ...WD40_MATCHES,
  ...XD_MATCHES,
  ...XD35_MATCHES,
  ...XD40_MATCHES,
];

export const BASE_MATCH_MAP = new Map<string, BaseMatchDef>(
  ALL_BASE_MATCHES.map((m) => [m.id, m])
);

export function getOrgFullName(org: string): string {
  return ORG_NAMES[org] ?? ORG_NAMES[org.toUpperCase()] ?? org;
}

export function cloneDefaultRubbers(): RubberScore[] {
  return DEFAULT_RUBBERS.map((r) => ({ ...r }));
}

export function cloneDefaultGames(): GameScore[] {
  return DEFAULT_GAMES.map((g) => ({ ...g }));
}

export function summarizeMatchGames(games: GameScore[]): {
  winsA: number;
  winsB: number;
  winner: "A" | "B" | null;
  status: "pending" | "live" | "finished";
} {
  let winsA = 0;
  let winsB = 0;
  let hasAnyScore = false;

  for (const g of games) {
    if (g.scoreA !== null || g.scoreB !== null) hasAnyScore = true;
    if (g.status === "finished" && g.winner) {
      if (g.winner === "A") winsA++;
      else if (g.winner === "B") winsB++;
    }
  }

  if (winsA >= 2) {
    return { winsA, winsB, winner: "A", status: "finished" };
  }
  if (winsB >= 2) {
    return { winsA, winsB, winner: "B", status: "finished" };
  }
  if (hasAnyScore || winsA > 0 || winsB > 0) {
    return { winsA, winsB, winner: null, status: "live" };
  }
  return { winsA: 0, winsB: 0, winner: null, status: "pending" };
}

export function summarizeTeamRubbers(
  rubbers: RubberScore[],
  teamA: BracketSlot | null,
  teamB: BracketSlot | null
): {
  totalA: number;
  totalB: number;
  thirtyA: number;
  thirtyB: number;
  winsA: number;
  winsB: number;
  finishedCount: number;
  winner: "A" | "B" | null;
  status: "pending" | "live" | "finished";
  summary: string;
} {
  let totalA = 0;
  let totalB = 0;
  let thirtyA = 0;
  let thirtyB = 0;
  let winsA = 0;
  let winsB = 0;
  let finishedCount = 0;
  let hasAnyScore = false;

  for (const r of rubbers) {
    if (r.scoreA !== null || r.scoreB !== null) {
      hasAnyScore = true;
    }
    const sA = r.scoreA ?? 0;
    const sB = r.scoreB ?? 0;
    totalA += sA;
    totalB += sB;
    if (r.scoreA === 30) thirtyA++;
    if (r.scoreB === 30) thirtyB++;

    if (r.status === "finished" && r.scoreA !== null && r.scoreB !== null) {
      finishedCount++;
      if (r.scoreA > r.scoreB) winsA++;
      else if (r.scoreB > r.scoreA) winsB++;
    }
  }

  const nameA = teamA?.name && !teamA.isBye ? teamA.name : "ทีม 1";
  const nameB = teamB?.name && !teamB.isBye ? teamB.name : "ทีม 2";

  // Decision rule requires all 3 rubbers (MD, WD, XD) to be completed
  if (finishedCount === 3) {
    // Rule 1: Highest total raw points across all 3 rubbers wins
    if (totalA > totalB) {
      return {
        totalA,
        totalB,
        thirtyA,
        thirtyB,
        winsA,
        winsB,
        finishedCount,
        winner: "A",
        status: "finished",
        summary: `${nameA} ชนะด้วยคะแนนดิบรวม ${totalA}-${totalB} (คู่ 30 แต้ม: ${thirtyA}-${thirtyB})`,
      };
    }
    if (totalB > totalA) {
      return {
        totalA,
        totalB,
        thirtyA,
        thirtyB,
        winsA,
        winsB,
        finishedCount,
        winner: "B",
        status: "finished",
        summary: `${nameB} ชนะด้วยคะแนนดิบรวม ${totalB}-${totalA} (คู่ 30 แต้ม: ${thirtyB}-${thirtyA})`,
      };
    }
    // Rule 2: If total raw points are tied, most 30-point rubbers wins
    if (thirtyA > thirtyB) {
      return {
        totalA,
        totalB,
        thirtyA,
        thirtyB,
        winsA,
        winsB,
        finishedCount,
        winner: "A",
        status: "finished",
        summary: `${nameA} ชนะ (คะแนนดิบรวมเท่ากัน ${totalA}-${totalB} · ชนะด้วยจำนวนคู่ที่ได้ 30 แต้ม ${thirtyA}-${thirtyB} คู่)`,
      };
    }
    if (thirtyB > thirtyA) {
      return {
        totalA,
        totalB,
        thirtyA,
        thirtyB,
        winsA,
        winsB,
        finishedCount,
        winner: "B",
        status: "finished",
        summary: `${nameB} ชนะ (คะแนนดิบรวมเท่ากัน ${totalA}-${totalB} · ชนะด้วยจำนวนคู่ที่ได้ 30 แต้ม ${thirtyB}-${thirtyA} คู่)`,
      };
    }
    return {
      totalA,
      totalB,
      thirtyA,
      thirtyB,
      winsA,
      winsB,
      finishedCount,
      winner: null,
      status: "live",
      summary: `คะแนนดิบรวมเท่ากัน ${totalA}-${totalB} และจำนวนคู่ที่ได้ 30 แต้มเท่ากัน (${thirtyA}-${thirtyB})`,
    };
  }

  if (hasAnyScore || finishedCount > 0) {
    return {
      totalA,
      totalB,
      thirtyA,
      thirtyB,
      winsA,
      winsB,
      finishedCount,
      winner: null,
      status: "live",
      summary: `กำลังแข่งขัน (${nameA} ${totalA} - ${totalB} ${nameB} · จบแล้ว ${finishedCount}/3 คู่ · คู่ 30 แต้ม: ${thirtyA}-${thirtyB})`,
    };
  }
  return {
    totalA: 0,
    totalB: 0,
    thirtyA: 0,
    thirtyB: 0,
    winsA: 0,
    winsB: 0,
    finishedCount: 0,
    winner: null,
    status: "pending",
    summary: "ยังไม่แข่งขัน (แข่งครบ 3 คู่: ชายคู่ · หญิงคู่ · คู่ผสม · ตัดสินจากคะแนนดิบรวมสูงสุด, เท่ากันดูจำนวนคู่ที่ได้ 30 แต้ม)",
  };
}

/**
 * Computes full bracket state from static PDF defs + persisted score overlays.
 * Automatically advances Bye slots and finished match winners into next round slots.
 */
export function hydrateMatches(
  overlays: Record<string, MatchResultOverlay> = {}
): HydratedMatch[] {
  const byId = new Map<string, HydratedMatch>();

  // Initialize in round order so winners propagate cleanly
  const ordered = [...ALL_BASE_MATCHES].sort((a, b) => {
    if (a.category !== b.category) return a.category.localeCompare(b.category);
    if (a.roundIndex !== b.roundIndex) return a.roundIndex - b.roundIndex;
    return a.matchNumber - b.matchNumber;
  });

  for (const base of ordered) {
    const isTeam = base.category === "TEAM";
    const match: HydratedMatch = {
      ...base,
      teamA: base.slotA ?? null,
      teamB: base.slotB ?? null,
      status: "pending",
      scoreA: null,
      scoreB: null,
      winner: null,
      winnerSlot: null,
      court: null,
      version: 0,
      ...(isTeam ? { rubbers: cloneDefaultRubbers(), teamWinsA: 0, teamWinsB: 0 } : {}),
    };
    byId.set(base.id, match);
  }

  // Propagate round by round
  for (const base of ordered) {
    const m = byId.get(base.id)!;
    const ov = overlays[base.id];

    // Detect bye match (only in first round where PDF literally lists Bye)
    const aIsBye = Boolean(m.teamA?.isBye);
    const bIsBye = Boolean(m.teamB?.isBye);

    if (aIsBye || bIsBye) {
      m.status = "bye";
      if (!aIsBye && m.teamA) {
        m.winner = "A";
        m.winnerSlot = m.teamA;
      } else if (!bIsBye && m.teamB) {
        m.winner = "B";
        m.winnerSlot = m.teamB;
      }
    } else if (m.category === "TEAM") {
      const rubbers = ov?.rubbers && ov.rubbers.length === 3 ? ov.rubbers : cloneDefaultRubbers();
      m.rubbers = rubbers;
      const agg = summarizeTeamRubbers(rubbers, m.teamA, m.teamB);
      m.teamWinsA = agg.winsA;
      m.teamWinsB = agg.winsB;
      m.scoreA = agg.totalA;
      m.scoreB = agg.totalB;
      m.winner = agg.winner;
      m.status = agg.status;
      m.teamSummary = agg.summary;
      if (m.winner === "A") m.winnerSlot = m.teamA;
      if (m.winner === "B") m.winnerSlot = m.teamB;
      m.court = ov?.court ?? null;
      m.version = ov?.version ?? 0;
      m.updatedAt = ov?.updatedAt;
      m.updatedBy = ov?.updatedBy;
    } else if (ov) {
      m.games = ov.games && ov.games.length === 3 ? ov.games : undefined;
      if (m.games) {
        const agg = summarizeMatchGames(m.games);
        m.scoreA = agg.winsA;
        m.scoreB = agg.winsB;
        m.winner = ov.winner ?? agg.winner;
        m.status = ov.status === "finished" || agg.status === "finished" ? "finished" : agg.status;
      } else {
        m.status = ov.status;
        m.scoreA = ov.scoreA;
        m.scoreB = ov.scoreB;
        m.winner = ov.winner;
      }
      if (m.winner === "A") m.winnerSlot = m.teamA;
      if (m.winner === "B") m.winnerSlot = m.teamB;
      m.court = ov.court ?? null;
      m.version = ov.version ?? 0;
      m.updatedAt = ov.updatedAt;
      m.updatedBy = ov.updatedBy;
    }

    // Advance winner into next match slot
    if (m.winnerSlot && m.nextMatchId && m.nextSlot) {
      const next = byId.get(m.nextMatchId);
      if (next) {
        if (m.nextSlot === "A") next.teamA = m.winnerSlot;
        else next.teamB = m.winnerSlot;
      }
    }
  }

  return ordered.map((b) => byId.get(b.id)!);
}

export function getCategoryMatches(
  all: HydratedMatch[],
  category: CategoryId
): HydratedMatch[] {
  return all.filter((m) => m.category === category);
}
