import { NextResponse } from "next/server";
import { hydrateMatches } from "@/lib/data";
import { ORG_LOGOS } from "@/lib/logos";
import { mergeOrgMaps } from "@/lib/orgs";
import { computeCategoryPodium } from "@/lib/podium-export";
import { readOrgOverrides, readOverlaysAsync } from "@/lib/store";
import {
  CATEGORIES,
  ORG_NAMES,
  type BracketSlot,
  type CategoryId,
  type HydratedMatch,
} from "@/lib/types";
import {
  TOURNAMENT_TITLES,
  type BadmintonCategory,
  type CategoryPodium,
  type GameScorePair,
  type MatchOverlayData,
  type PodiumWinnerEntry,
} from "@/lib/overlay/types";

const CATEGORY_MAP = new Map(CATEGORIES.map((c) => [c.id, c]));

function formatMatchDay(day?: string, date?: string): string {
  if (day) {
    const m = day.trim().match(/^day\s*(\d+)$/i);
    if (m) return `DAY ${m[1]}`;
    return day.trim().toUpperCase();
  }
  return date ? date.trim() : "";
}

function formatMatchOrder(match: HydratedMatch): string {
  const num = match.schedule?.orderPlay ?? match.matchNumber;
  return `MATCH #${num}`;
}

function mapCategory(category: CategoryId): BadmintonCategory {
  if (category.startsWith("MD")) return "MD";
  if (category.startsWith("WD")) return "WD";
  if (category.startsWith("XD")) return "XD";
  return "";
}

function mapRound(round: string): string {
  const r = round.trim();
  if (r.includes("ชิงชนะเลิศ")) return "FINAL";
  if (r.includes("รองชนะเลิศ")) return "SF";
  if (r.includes("8")) return "QF";
  if (r.includes("16")) return "R16";
  if (r.includes("32")) return "R32";
  if (r.includes("64")) return "R64";
  return r;
}

function extractPlayers(slot: BracketSlot | null, isTeam: boolean): string[] {
  if (!slot || slot.isBye) return ["TBD"];
  const rawName = slot.name?.trim();
  if (!rawName) return ["TBD"];
  if (isTeam) return [rawName];

  const parts = rawName
    .split(/\s*[-/]\s*/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (parts.length >= 2) {
    return parts.slice(0, 2);
  }
  return [rawName];
}

function extractAbbr(
  slot: BracketSlot | null,
  shortNames: Record<string, string>
): string {
  if (!slot || slot.isBye) return "TBD";
  if (slot.org && slot.org !== "-") {
    const override = shortNames[slot.org] ?? shortNames[slot.org.toUpperCase()];
    return (override || slot.org).trim().toUpperCase();
  }
  const fallback = slot.name?.trim().slice(0, 6).toUpperCase();
  return fallback || "TBD";
}

function extractOrgName(
  slot: BracketSlot | null,
  orgNames: Record<string, string>
): string {
  if (!slot || slot.isBye || !slot.org || slot.org === "-") return "";
  return (
    orgNames[slot.org] ??
    orgNames[slot.org.toUpperCase()] ??
    ORG_NAMES[slot.org] ??
    ORG_NAMES[slot.org.toUpperCase()] ??
    ""
  );
}

function lookupLogoUrl(
  rawCode: string | undefined,
  orgLogos: Record<string, string>
): string | undefined {
  const code = (rawCode ?? "").trim();
  if (!code || code === "-" || code.toUpperCase() === "TBD") return undefined;
  const direct =
    orgLogos[code] ??
    orgLogos[code.toUpperCase()] ??
    ORG_LOGOS[code] ??
    ORG_LOGOS[code.toUpperCase()];
  if (direct) return direct;

  const base = code.replace(/_\d+$/, "");
  const lowerCode = code.toLowerCase();
  const lowerBase = base.toLowerCase();
  for (const [k, v] of Object.entries(orgLogos)) {
    const lk = k.toLowerCase();
    if (lk === lowerCode || lk === lowerBase) return v;
  }
  for (const [k, v] of Object.entries(ORG_LOGOS)) {
    const lk = k.toLowerCase();
    if (lk === lowerCode || lk === lowerBase) return v;
  }
  return undefined;
}

function extractLogoUrl(
  slot: BracketSlot | null,
  orgLogos: Record<string, string>
): string | undefined {
  if (!slot || slot.isBye) return undefined;
  return (
    lookupLogoUrl(slot.org, orgLogos) ?? lookupLogoUrl(slot.name, orgLogos)
  );
}

function extractGameScores(match: HydratedMatch): GameScorePair[] {
  if (match.category === "TEAM" && match.rubbers) {
    return match.rubbers
      .filter((r) => r.scoreA !== null && r.scoreB !== null)
      .map((r) => ({ a: r.scoreA as number, b: r.scoreB as number }));
  }
  if (match.games) {
    return match.games
      .filter((g) => g.scoreA !== null && g.scoreB !== null)
      .map((g) => ({ a: g.scoreA as number, b: g.scoreB as number }));
  }
  return [];
}

function normalizeMatch(
  match: HydratedMatch,
  orgNames: Record<string, string>,
  shortNames: Record<string, string>,
  orgLogos: Record<string, string>
): MatchOverlayData {
  const isTeam = match.category === "TEAM";
  const setsA = isTeam
    ? (match.teamWinsA ?? match.scoreA ?? 0)
    : (match.scoreA ?? 0);
  const setsB = isTeam
    ? (match.teamWinsB ?? match.scoreB ?? 0)
    : (match.scoreB ?? 0);
  const catMeta = CATEGORY_MAP.get(match.category);

  return {
    id: match.id,
    tournamentMode: "cmu",
    tournamentTitle: TOURNAMENT_TITLES.cmu,
    matchDay: formatMatchDay(match.schedule?.day, match.schedule?.date),
    matchOrder: formatMatchOrder(match),
    teamA: {
      abbr: extractAbbr(match.teamA, shortNames),
      orgName: extractOrgName(match.teamA, orgNames),
      logoUrl: extractLogoUrl(match.teamA, orgLogos),
      players: extractPlayers(match.teamA, isTeam),
      setsWon: setsA,
    },
    teamB: {
      abbr: extractAbbr(match.teamB, shortNames),
      orgName: extractOrgName(match.teamB, orgNames),
      logoUrl: extractLogoUrl(match.teamB, orgLogos),
      players: extractPlayers(match.teamB, isTeam),
      setsWon: setsB,
    },
    gameScores: extractGameScores(match),
    medal: "none",
    category: mapCategory(match.category),
    categoryId: match.category,
    categoryLabel: catMeta?.name ?? match.category,
    round: mapRound(match.round),
    courtVenue: match.court ? `COURT ${match.court} • CMU` : "CMU GYMNASIUM",
    status: match.status,
  };
}

function matchesQuery(item: MatchOverlayData, rawQuery: string): boolean {
  const tokens = rawQuery
    .toLowerCase()
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (tokens.length === 0) return true;

  const haystack = [
    item.id ?? "",
    item.matchDay,
    item.matchOrder,
    item.matchOrder.replace(/^MATCH\s*/i, ""),
    item.matchOrder.replace(/^MATCH\s*#/i, ""),
    item.category ?? "",
    item.categoryId ?? "",
    item.categoryLabel ?? "",
    item.teamA.abbr,
    item.teamA.orgName ?? "",
    item.teamB.abbr,
    item.teamB.orgName ?? "",
    ...item.teamA.players,
    ...item.teamB.players,
    item.round ?? "",
    item.courtVenue ?? "",
  ]
    .join(" ")
    .toLowerCase();

  return tokens.every((t) => haystack.includes(t));
}

function sortPriority(m: MatchOverlayData): number {
  const hasBothTeams = m.teamA.abbr !== "TBD" && m.teamB.abbr !== "TBD";
  if (m.status === "live") return 0;
  if (m.status === "finished") return 1;
  if (hasBothTeams) return 2;
  return 3;
}

function buildPodiumEntry(
  slot: BracketSlot,
  rank: 1 | 2 | 3,
  isTeam: boolean,
  orgNames: Record<string, string>,
  shortNames: Record<string, string>,
  orgLogos: Record<string, string>,
  scoreText?: string
): PodiumWinnerEntry {
  const logoUrl = extractLogoUrl(slot, orgLogos);
  return {
    abbr: isTeam
      ? slot.name?.trim() || extractAbbr(slot, shortNames)
      : extractAbbr(slot, shortNames),
    orgName: extractOrgName(slot, orgNames) || undefined,
    ...(logoUrl ? { logoUrl } : {}),
    players: extractPlayers(slot, isTeam),
    ...(scoreText ? { scoreText } : {}),
    rank,
  };
}

function buildOfficialPodiums(
  hydrated: HydratedMatch[],
  orgNames: Record<string, string>,
  shortNames: Record<string, string>,
  orgLogos: Record<string, string>
): Record<string, CategoryPodium> {
  const result: Record<string, CategoryPodium> = {};
  for (const meta of CATEGORIES) {
    const p = computeCategoryPodium(meta, hydrated);
    const first: PodiumWinnerEntry[] = [];
    const second: PodiumWinnerEntry[] = [];
    const third: PodiumWinnerEntry[] = [];

    const finalScoreText = p.finalScore ? `(${p.finalScore})` : undefined;
    if (p.gold && !p.gold.isBye) {
      first.push(
        buildPodiumEntry(p.gold, 1, meta.isTeam, orgNames, shortNames, orgLogos, finalScoreText)
      );
    }
    if (p.silver && !p.silver.isBye) {
      second.push(
        buildPodiumEntry(p.silver, 2, meta.isTeam, orgNames, shortNames, orgLogos, finalScoreText)
      );
    }
    for (const b of p.bronze) {
      if (b && !b.isBye) {
        third.push(
          buildPodiumEntry(b, 3, meta.isTeam, orgNames, shortNames, orgLogos)
        );
      }
    }

    if (first.length > 0 || second.length > 0 || third.length > 0) {
      result[meta.id] = {
        categoryId: meta.id,
        categoryLabel: meta.name,
        first,
        second,
        third,
      };
    }
  }
  return result;
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q")?.trim() ?? "";
  const categoryParam = searchParams.get("category")?.trim().toUpperCase() ?? "";
  const limitParam = Number(searchParams.get("limit") ?? "250");
  const limit = Number.isFinite(limitParam)
    ? Math.min(Math.max(limitParam, 1), 400)
    : 250;

  let hydrated: HydratedMatch[] = [];
  let orgNames: Record<string, string> = { ...ORG_NAMES };
  let shortNames: Record<string, string> = {};
  let orgLogos: Record<string, string> = { ...ORG_LOGOS };
  let source: "live" | "fallback" = "live";

  try {
    const [overlays, orgOverrides] = await Promise.all([
      readOverlaysAsync(),
      readOrgOverrides(),
    ]);
    const maps = mergeOrgMaps(orgOverrides);
    orgNames = maps.names;
    shortNames = maps.shortNames;
    orgLogos = maps.logos;
    hydrated = hydrateMatches(overlays);
  } catch {
    source = "fallback";
    hydrated = hydrateMatches({});
  }

  const playable = hydrated.filter((m) => m.status !== "bye");
  let normalized = playable
    .map((m) => normalizeMatch(m, orgNames, shortNames, orgLogos))
    .sort((a, b) => sortPriority(a) - sortPriority(b));

  if (categoryParam && categoryParam !== "ALL") {
    normalized = normalized.filter((m) =>
      m.categoryId
        ? m.categoryId.toUpperCase() === categoryParam
        : (m.category ?? "").toUpperCase() === categoryParam
    );
  }

  const filtered = q
    ? normalized.filter((item) => matchesQuery(item, q))
    : normalized;

  const podiums = buildOfficialPodiums(hydrated, orgNames, shortNames, orgLogos);

  return NextResponse.json({
    matches: filtered.slice(0, limit),
    total: filtered.length,
    categories: CATEGORIES.map((c) => ({
      id: c.id,
      shortName: c.shortName,
      name: c.name,
    })),
    podiums,
    year: "2569",
    source,
  });
}
