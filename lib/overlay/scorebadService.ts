import { ORG_LOGOS } from "@/lib/logos";
import {
  TOURNAMENT_TITLES,
  type CategoryPodium,
  type MatchOverlayData,
  type PodiumWinnerEntry,
  type TeamSideData,
} from "./types";

const ORG_LOGO_LOWER_MAP: Record<string, string> = Object.fromEntries(
  Object.entries(ORG_LOGOS).map(([k, v]) => [k.toLowerCase(), v])
);

/**
 * Resolve a CMU faculty/organization logo URL from an abbreviation or team code
 * (e.g. "DENT", "MED", "SCI_1", "OOU_1", "STeP"). Returns undefined if no verified logo exists.
 */
export function resolveOrgLogoUrl(abbr?: string): string | undefined {
  const code = (abbr ?? "").trim();
  if (!code || code === "-" || code.toUpperCase() === "TBD") return undefined;
  const direct =
    ORG_LOGOS[code] ??
    ORG_LOGOS[code.toUpperCase()] ??
    ORG_LOGO_LOWER_MAP[code.toLowerCase()];
  if (direct) return direct;

  const base = code.replace(/_\d+$/, "");
  if (base && base !== code) {
    return (
      ORG_LOGOS[base] ??
      ORG_LOGOS[base.toUpperCase()] ??
      ORG_LOGO_LOWER_MAP[base.toLowerCase()]
    );
  }
  return undefined;
}

export const SAMPLE_MATCHES: MatchOverlayData[] = [
  {
    id: "MD#36",
    tournamentMode: "cmu",
    tournamentTitle: TOURNAMENT_TITLES.cmu,
    matchDay: "DAY 2",
    matchOrder: "MATCH #36",
    teamA: {
      abbr: "DENT",
      orgName: "คณะทันตแพทยศาสตร์",
      logoUrl: resolveOrgLogoUrl("DENT"),
      players: ["P. BOONPIM", "N. NAM"],
      setsWon: 2,
    },
    teamB: {
      abbr: "ENG",
      orgName: "คณะวิศวกรรมศาสตร์",
      logoUrl: resolveOrgLogoUrl("ENG"),
      players: ["J. NATH", "S. SANGA"],
      setsWon: 1,
    },
    gameScores: [
      { a: 21, b: 18 },
      { a: 19, b: 21 },
      { a: 21, b: 15 },
    ],
    medal: "none",
    maxSmashKmh: 328,
    category: "MD",
    categoryId: "MD",
    categoryLabel: "ชายคู่ ทั่วไป",
    round: "SF",
    durationMin: 42,
    courtVenue: "COURT 3 • CMU",
    status: "finished",
  },
  {
    id: "WD#18",
    tournamentMode: "cmu",
    tournamentTitle: TOURNAMENT_TITLES.cmu,
    matchDay: "DAY 3",
    matchOrder: "MATCH #18",
    teamA: {
      abbr: "MED",
      orgName: "คณะแพทยศาสตร์",
      logoUrl: resolveOrgLogoUrl("MED"),
      players: ["ปิยธิดา วงศ์คำ", "สุพัตรา แก้วใส"],
      setsWon: 2,
    },
    teamB: {
      abbr: "PHARX",
      orgName: "คณะเภสัชศาสตร์",
      logoUrl: resolveOrgLogoUrl("PHARX"),
      players: ["กนกวรรณ ศรีสุข", "พิมพ์ชนก ใจดี"],
      setsWon: 0,
    },
    gameScores: [
      { a: 21, b: 14 },
      { a: 21, b: 16 },
    ],
    medal: "gold",
    maxSmashKmh: 284,
    category: "WD",
    categoryId: "WD",
    categoryLabel: "หญิงคู่ ทั่วไป",
    round: "FINAL",
    durationMin: 31,
    courtVenue: "COURT 1 • CMU",
    status: "finished",
  },
  {
    id: "XD#24",
    tournamentMode: "cmu",
    tournamentTitle: TOURNAMENT_TITLES.cmu,
    matchDay: "DAY 2",
    matchOrder: "MATCH #24",
    teamA: {
      abbr: "SCI",
      orgName: "คณะวิทยาศาสตร์",
      logoUrl: resolveOrgLogoUrl("SCI"),
      players: ["กมลภพ ศรีโสภา", "ณัฐณิชา มณีรัตน์"],
      setsWon: 2,
    },
    teamB: {
      abbr: "CAMT",
      orgName: "วิทยาลัยศิลปะ สื่อ และเทคโนโลยี",
      logoUrl: resolveOrgLogoUrl("CAMT"),
      players: ["ณัฎธ์ เต่าทอง", "ชลธิชา ปิงยศ"],
      setsWon: 1,
    },
    gameScores: [
      { a: 18, b: 21 },
      { a: 21, b: 17 },
      { a: 21, b: 19 },
    ],
    medal: "silver",
    maxSmashKmh: 312,
    category: "XD",
    categoryId: "XD",
    categoryLabel: "คู่ผสม ทั่วไป",
    round: "QF",
    durationMin: 48,
    courtVenue: "COURT 2 • CMU",
    status: "finished",
  },
  {
    id: "MD35#08",
    tournamentMode: "cmu",
    tournamentTitle: TOURNAMENT_TITLES.cmu,
    matchDay: "DAY 1",
    matchOrder: "MATCH #08",
    teamA: {
      abbr: "OOU",
      orgName: "สำนักงานมหาวิทยาลัย",
      logoUrl: resolveOrgLogoUrl("OOU"),
      players: ["กรกช มาลี", "นพคุณ วรสา"],
      setsWon: 2,
    },
    teamB: {
      abbr: "FON",
      orgName: "คณะพยาบาลศาสตร์",
      logoUrl: resolveOrgLogoUrl("FON"),
      players: ["พัชรพล ปิงยศ", "เฉลิมพล เชียงหลง"],
      setsWon: 0,
    },
    gameScores: [
      { a: 21, b: 15 },
      { a: 21, b: 12 },
    ],
    medal: "none",
    maxSmashKmh: 342,
    category: "MD",
    categoryId: "MD35",
    categoryLabel: "ชายคู่ 35+",
    round: "R16",
    durationMin: 28,
    courtVenue: "COURT 4 • CMU",
    status: "finished",
  },
  {
    id: "TEAM#63",
    tournamentMode: "cmu",
    tournamentTitle: TOURNAMENT_TITLES.cmu,
    matchDay: "DAY 4",
    matchOrder: "MATCH #63",
    teamA: {
      abbr: "DENT",
      orgName: "คณะทันตแพทยศาสตร์",
      logoUrl: resolveOrgLogoUrl("DENT"),
      players: ["DENT_1"],
      setsWon: 2,
    },
    teamB: {
      abbr: "MED",
      orgName: "คณะแพทยศาสตร์",
      logoUrl: resolveOrgLogoUrl("MED"),
      players: ["MED_1"],
      setsWon: 1,
    },
    gameScores: [
      { a: 21, b: 19 },
      { a: 17, b: 21 },
      { a: 21, b: 16 },
    ],
    medal: "gold",
    maxSmashKmh: 335,
    category: "",
    categoryId: "TEAM",
    categoryLabel: "ประเภททีม",
    round: "FINAL",
    durationMin: 65,
    courtVenue: "COURT 1 • CMU",
    status: "finished",
  },
];

export interface OverlayCategoryOption {
  id: string;
  shortName: string;
  name: string;
}

export interface FetchOverlayMatchesResult {
  matches: MatchOverlayData[];
  categories?: OverlayCategoryOption[];
  podiums: Record<string, CategoryPodium>;
  source: "api" | "fallback";
  year?: string;
}

interface CacheEntry {
  matches: MatchOverlayData[];
  categories?: OverlayCategoryOption[];
  podiums: Record<string, CategoryPodium>;
  year?: string;
  fetchedAt: number;
}

const CACHE_TTL_MS = 30_000;
let cachedAll: CacheEntry | null = null;

function scoreMatch(item: MatchOverlayData, tokens: string[]): number {
  const orderDigits = item.matchOrder.replace(/^MATCH\s*#?/i, "");
  const fields = {
    meta: `${item.matchDay} ${item.matchOrder} #${orderDigits} ${orderDigits} ${item.id ?? ""}`.toLowerCase(),
    category: `${item.category ?? ""} ${item.categoryId ?? ""} ${item.categoryLabel ?? ""}`.toLowerCase(),
    org: `${item.teamA.abbr} ${item.teamB.abbr} ${item.teamA.orgName ?? ""} ${item.teamB.orgName ?? ""}`.toLowerCase(),
    players: [...item.teamA.players, ...item.teamB.players]
      .join(" ")
      .toLowerCase(),
    extra: `${item.round ?? ""} ${item.courtVenue ?? ""}`.toLowerCase(),
  };
  const combined = `${fields.meta} ${fields.category} ${fields.org} ${fields.players} ${fields.extra}`;

  let totalScore = 0;
  for (const token of tokens) {
    if (!combined.includes(token)) {
      if (!isSubsequence(token, combined)) {
        return -1;
      }
      totalScore += 1;
      continue;
    }
    if (fields.meta.includes(token)) totalScore += 10;
    else if (fields.org.includes(token)) totalScore += 9;
    else if (fields.players.includes(token)) totalScore += 8;
    else if (fields.category.includes(token)) totalScore += 7;
    else totalScore += 4;
  }

  if (item.status === "live") totalScore += 3;
  else if (item.status === "finished") totalScore += 2;

  return totalScore;
}

function isSubsequence(needle: string, haystack: string): boolean {
  if (needle.length < 2) return false;
  let i = 0;
  for (let j = 0; j < haystack.length && i < needle.length; j++) {
    if (haystack[j] === needle[i]) i++;
  }
  return i === needle.length;
}

/**
 * Fast client-side fuzzy search across:
 * 1. Match number / day (เลขแมตช์)
 * 2. Category code & label (รายการประเภท)
 * 3. Player names (ชื่อนักกีฬา)
 * 4. Team abbr & full Thai/English organization name (ชื่อหน่วยงาน/คณะ)
 */
export function fuzzySearchMatches(
  matches: MatchOverlayData[],
  query: string,
  categoryFilter?: string
): MatchOverlayData[] {
  let pool = matches;
  if (categoryFilter && categoryFilter !== "ALL") {
    const cat = categoryFilter.toUpperCase();
    pool = pool.filter((m) =>
      m.categoryId
        ? m.categoryId.toUpperCase() === cat
        : (m.category ?? "").toUpperCase() === cat
    );
  }

  const tokens = query
    .toLowerCase()
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (tokens.length === 0) return pool;

  const scored: Array<{ item: MatchOverlayData; score: number }> = [];
  for (const item of pool) {
    const s = scoreMatch(item, tokens);
    if (s >= 0) {
      scored.push({ item, score: s });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.map((entry) => entry.item);
}

/**
 * Fetch matches from /api/overlay-matches with in-memory caching, client-side fuzzy filtering,
 * and automatic offline/sample fallback.
 */
export async function fetchOverlayMatches(
  query = "",
  options?: {
    category?: string;
    signal?: AbortSignal;
    forceRefresh?: boolean;
  }
): Promise<FetchOverlayMatchesResult> {
  const trimmed = query.trim();

  if (
    !options?.forceRefresh &&
    cachedAll &&
    Date.now() - cachedAll.fetchedAt < CACHE_TTL_MS
  ) {
    return {
      matches: fuzzySearchMatches(cachedAll.matches, trimmed, options?.category),
      categories: cachedAll.categories,
      podiums: cachedAll.podiums,
      source: "api",
      year: cachedAll.year,
    };
  }

  try {
    const params = new URLSearchParams();
    params.set("limit", "400");

    const res = await fetch(`/api/overlay-matches?${params.toString()}`, {
      method: "GET",
      signal: options?.signal,
      headers: { Accept: "application/json" },
    });

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }

    const data = (await res.json()) as {
      matches?: MatchOverlayData[];
      categories?: OverlayCategoryOption[];
      podiums?: Record<string, CategoryPodium>;
      year?: string;
    };

    const hasApiMatches = Array.isArray(data.matches) && data.matches.length > 0;
    const list = hasApiMatches ? (data.matches as MatchOverlayData[]) : SAMPLE_MATCHES;
    const podiums = data.podiums && typeof data.podiums === "object" ? data.podiums : {};

    if (hasApiMatches) {
      cachedAll = {
        matches: list,
        categories: data.categories,
        podiums,
        year: data.year,
        fetchedAt: Date.now(),
      };
    }

    return {
      matches: fuzzySearchMatches(list, trimmed, options?.category),
      categories: data.categories,
      podiums,
      source: hasApiMatches ? "api" : "fallback",
      year: data.year,
    };
  } catch {
    return {
      matches: fuzzySearchMatches(SAMPLE_MATCHES, trimmed, options?.category),
      podiums: {},
      source: "fallback",
    };
  }
}

export function clearOverlayMatchesCache(): void {
  cachedAll = null;
}

function normStr(val?: string): string {
  return (val ?? "").trim().toLowerCase();
}

function realPlayers(players?: string[]): string[] {
  return (players ?? [])
    .map((p) => normStr(p))
    .filter((p) => p.length > 0 && p !== "tbd" && p !== "-");
}

function sideMatchesPodiumEntry(
  side: TeamSideData,
  entry: PodiumWinnerEntry
): boolean {
  const sidePlayers = realPlayers(side.players);
  const entryPlayers = realPlayers(entry.players);
  const entryAbbr = normStr(entry.abbr);
  const sideAbbr = normStr(side.abbr);
  const entryOrg = normStr(entry.orgName);
  const sideOrg = normStr(side.orgName);

  // If both sides have real player/team names, require a player/team-name match
  // so non-podium pairs from the same faculty don't falsely unlock Podium.
  if (sidePlayers.length > 0 && entryPlayers.length > 0) {
    if (
      sidePlayers.some(
        (sp) => entryPlayers.includes(sp) || (entryAbbr !== "" && sp === entryAbbr)
      )
    ) {
      return true;
    }
    return false;
  }

  // Manual or team-level entry without player names: match by abbr or orgName
  if (sideAbbr && sideAbbr !== "tbd" && entryAbbr && sideAbbr === entryAbbr) {
    return true;
  }
  if (sideOrg && entryOrg && sideOrg === entryOrg) {
    return true;
  }
  if (
    sidePlayers.length > 0 &&
    entryAbbr &&
    sidePlayers.includes(entryAbbr)
  ) {
    return true;
  }
  return false;
}

function matchAppearsInPodium(
  match: MatchOverlayData,
  podium: CategoryPodium
): boolean {
  const allEntries: PodiumWinnerEntry[] = [
    ...podium.first,
    ...podium.second,
    ...podium.third,
  ];
  return allEntries.some(
    (entry) =>
      sideMatchesPodiumEntry(match.teamA, entry) ||
      sideMatchesPodiumEntry(match.teamB, entry)
  );
}

/**
 * Checks whether either side of `match` is an official Podium winner for `match.categoryId`
 * (or across all podiums if `categoryId` is not set). Returns the matching `CategoryPodium`
 * ONLY when eligible, otherwise `null`.
 */
export function getEligiblePodiumForMatch(
  match: MatchOverlayData,
  podiums: Record<string, CategoryPodium>
): CategoryPodium | null {
  if (!podiums || Object.keys(podiums).length === 0) return null;

  const catId = (match.categoryId ?? "").trim();
  if (catId) {
    const podium = podiums[catId] ?? podiums[catId.toUpperCase()];
    if (!podium) return null;
    return matchAppearsInPodium(match, podium) ? podium : null;
  }

  for (const podium of Object.values(podiums)) {
    if (matchAppearsInPodium(match, podium)) {
      return podium;
    }
  }
  return null;
}

export function isPodiumEligible(
  match: MatchOverlayData,
  podiums: Record<string, CategoryPodium>
): boolean {
  return getEligiblePodiumForMatch(match, podiums) !== null;
}
