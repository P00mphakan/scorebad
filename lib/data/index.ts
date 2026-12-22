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
  winsA: number;
  winsB: number;
  winner: "A" | "B" | null;
  status: "pending" | "live" | "finished";
  summary: string;
} {
  let winsA = 0;
  let winsB = 0;
  let played = 0;
  const detailsA: string[] = [];
  const detailsB: string[] = [];

  for (const r of rubbers) {
    if (r.status === "finished" && r.winner) {
      played++;
      if (r.winner === "A") {
        winsA++;
        detailsA.push(`ชนะ${r.label}`);
        detailsB.push(`แพ้${r.label}`);
      } else {
        winsB++;
        detailsB.push(`ชนะ${r.label}`);
        detailsA.push(`แพ้${r.label}`);
      }
    }
  }

  const nameA = teamA?.name && !teamA.isBye ? teamA.name : "ทีม 1";
  const nameB = teamB?.name && !teamB.isBye ? teamB.name : "ทีม 2";

  if (winsA >= 2) {
    return {
      winsA,
      winsB,
      winner: "A",
      status: "finished",
      summary: `${nameA} ชนะ ${winsA}-${winsB} คู่ (${detailsA.join(" · ")})`,
    };
  }
  if (winsB >= 2) {
    return {
      winsA,
      winsB,
      winner: "B",
      status: "finished",
      summary: `${nameB} ชนะ ${winsB}-${winsA} คู่ (${detailsB.join(" · ")})`,
    };
  }
  if (played > 0) {
    return {
      winsA,
      winsB,
      winner: null,
      status: "live",
      summary: `กำลังแข่งขัน (${nameA} ${winsA} - ${winsB} ${nameB} คู่ · ต้องชนะ 2 ใน 3 คู่)`,
    };
  }
  return {
    winsA: 0,
    winsB: 0,
    winner: null,
    status: "pending",
    summary: "ยังไม่แข่งขัน (ลำดับ: ชายคู่ → หญิงคู่ → คู่ผสม · ชนะ 2 ใน 3 คู่)",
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
      m.scoreA = agg.winsA;
      m.scoreB = agg.winsB;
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
