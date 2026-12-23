import { ALL_BASE_MATCHES, hydrateMatches } from "./data";
import { dbGetJsonStrict } from "./db";
import type { Draw } from "./draw";
import { BUILT_IN_TOURNAMENT_ID } from "./roster";
import { readOverlaysAsync, readTournaments } from "./store";
import { CATEGORIES, type BaseMatchDef, type TournamentRecord } from "./types";

/** One competition year with its bracket. Results and check-ins are stored per tournament id. */
export type Season = {
  id: string;
  tournament: TournamentRecord;
  base: BaseMatchDef[];
  baseMap: Map<string, BaseMatchDef>;
};

export function drawKey(tournamentId: string): string {
  return `draw.${tournamentId}`;
}

export function readDraw(tournamentId: string): Promise<Draw | null> {
  return dbGetJsonStrict<Draw>(drawKey(tournamentId));
}

/** The active year, or the most recently archived one while no year is active. Never a draft. */
export function currentTournament(list: TournamentRecord[]): TournamentRecord {
  const archived = list
    .filter((t) => t.status === "archived")
    .sort((a, b) => (b.archivedAt ?? "").localeCompare(a.archivedAt ?? ""));
  return list.find((t) => t.status === "active") ?? archived[0] ?? list[0];
}

export async function seasonOf(tournament: TournamentRecord): Promise<Season> {
  const base =
    tournament.id === BUILT_IN_TOURNAMENT_ID
      ? ALL_BASE_MATCHES
      : ((await readDraw(tournament.id))?.matches ?? []);
  return { id: tournament.id, tournament, base, baseMap: new Map(base.map((m) => [m.id, m])) };
}

export async function loadSeason(): Promise<Season> {
  return seasonOf(currentTournament(await readTournaments()));
}

/** Any year the public may see. Drafts stay hidden until they are opened. */
export async function loadPublicSeason(
  year?: string | null
): Promise<{ season: Season; current: boolean; years: string[] } | null> {
  const list = await readTournaments();
  const now = currentTournament(list);
  const visible = list.filter((t) => t.status !== "draft");
  const target = year ? visible.find((t) => t.season === year) : now;
  if (!target) return null;
  return {
    season: await seasonOf(target),
    current: target.id === now.id && target.status === "active",
    years: visible.map((t) => t.season).sort((a, b) => b.localeCompare(a)),
  };
}

export async function loadMatches(season: Season) {
  return hydrateMatches(await readOverlaysAsync(season.id), season.base);
}

/** The year that closing would freeze, with how many of its matches still lack a result. */
export async function unfinishedInActiveSeason(): Promise<{ year: string; unfinished: number } | null> {
  const season = await loadSeason();
  if (season.tournament.status !== "active") return null;
  const matches = await loadMatches(season);
  return {
    year: season.tournament.season,
    unfinished: matches.filter((m) => m.status !== "bye" && m.status !== "finished").length,
  };
}

export async function summarizeSeason(
  tournament: TournamentRecord
): Promise<NonNullable<TournamentRecord["summary"]>> {
  const matches = (await loadMatches(await seasonOf(tournament))).filter((m) => m.status !== "bye");
  const champions: { category: string; winner: string; org: string }[] = [];
  for (const c of CATEGORIES) {
    const final = matches.find((m) => m.category === c.id && !m.nextMatchId);
    if (final?.winnerSlot) {
      champions.push({ category: c.shortName, winner: final.winnerSlot.name, org: final.winnerSlot.org });
    }
  }
  return {
    totalMatches: matches.length,
    finishedMatches: matches.filter((m) => m.status === "finished").length,
    champions,
  };
}
