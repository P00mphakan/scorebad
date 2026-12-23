import fs from "fs";
import path from "path";
import { dbGetJson, dbGetJsonStrict, dbSetJson } from "./db";
import { BUILT_IN_TOURNAMENT_ID } from "./roster";
import type { OrgOverride } from "./orgs";
import type {
  CheckinDayGate,
  CheckinRecord,
  CourtConfig,
  ImportPreviewJob,
  MatchResultOverlay,
  ScoreEventLog,
  TournamentRecord,
} from "./types";

const DATA_DIR = path.join(process.cwd(), ".data");
const STATE_FILE = path.join(DATA_DIR, "tournament-state.json");

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

// Synchronous helpers kept for backward compatibility in Server Components when using local fallback
export function readOverlays(): Record<string, MatchResultOverlay> {
  ensureDataDir();
  if (!fs.existsSync(STATE_FILE)) return {};
  try {
    const parsed = JSON.parse(fs.readFileSync(STATE_FILE, "utf8"));
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function writeOverlay(
  matchId: string,
  overlay: MatchResultOverlay
): Record<string, MatchResultOverlay> {
  ensureDataDir();
  const current = readOverlays();
  const next = { ...current, [matchId]: overlay };
  const tmp = `${STATE_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(next, null, 2), "utf8");
  fs.renameSync(tmp, STATE_FILE);
  return next;
}

export function deleteOverlay(matchId: string): Record<string, MatchResultOverlay> {
  ensureDataDir();
  const current = readOverlays();
  delete current[matchId];
  const tmp = `${STATE_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(current, null, 2), "utf8");
  fs.renameSync(tmp, STATE_FILE);
  return current;
}

// Results, score history and check-ins belong to one year. 2569 keeps its original keys.
function yearKey(name: string, tournamentId: string): string {
  return tournamentId === BUILT_IN_TOURNAMENT_ID ? name : `${name}.${tournamentId}`;
}

async function readYearState<T>(name: string, tournamentId: string, fallback: T): Promise<T> {
  const key = yearKey(name, tournamentId);
  if (tournamentId === BUILT_IN_TOURNAMENT_ID) return dbGetJson(key, fallback);
  // Throwing keeps a failed read from being saved back as an empty year
  return (await dbGetJsonStrict<T>(key)) ?? fallback;
}

export async function readOverlaysAsync(
  tournamentId: string
): Promise<Record<string, MatchResultOverlay>> {
  return readYearState<Record<string, MatchResultOverlay>>("tournament-state", tournamentId, {});
}

export async function writeOverlayAsync(
  tournamentId: string,
  matchId: string,
  overlay: MatchResultOverlay
): Promise<Record<string, MatchResultOverlay>> {
  const current = await readOverlaysAsync(tournamentId);
  const next = { ...current, [matchId]: overlay };
  await dbSetJson(yearKey("tournament-state", tournamentId), next);
  return next;
}

export async function deleteOverlayAsync(
  tournamentId: string,
  matchId: string
): Promise<Record<string, MatchResultOverlay>> {
  const current = await readOverlaysAsync(tournamentId);
  delete current[matchId];
  await dbSetJson(yearKey("tournament-state", tournamentId), current);
  return current;
}

export async function readScoreEvents(tournamentId: string): Promise<ScoreEventLog[]> {
  return readYearState<ScoreEventLog[]>("score-events", tournamentId, []);
}

export async function appendScoreEvent(
  tournamentId: string,
  event: ScoreEventLog
): Promise<ScoreEventLog[]> {
  const current = await readScoreEvents(tournamentId);
  const next = [event, ...current].slice(0, 500);
  await dbSetJson(yearKey("score-events", tournamentId), next);
  return next;
}

// Corrections made to the 2569 draw after check-in began; pair names are part of check-in keys
const RENAMED: [string, string][] = [
  ["พีรพัฒน์ สงศ์สุวรรณ", "พีรพัฒน์ วงศ์สุวรรณ์"],
];

function currentPairName(text: string): string {
  return RENAMED.reduce((t, [from, to]) => t.replace(from, to), text);
}

export async function readCheckins(tournamentId: string): Promise<Record<string, CheckinRecord>> {
  const stored = await readYearState<Record<string, CheckinRecord>>("checkins", tournamentId, {});
  // Records saved under a pair's old name still count; the newer one wins if both exist
  const renamed: Record<string, CheckinRecord> = {};
  for (const rec of Object.values(stored)) {
    const key = currentPairName(rec.key);
    if (renamed[key] && renamed[key].checkedInAt > rec.checkedInAt) continue;
    renamed[key] =
      key === rec.key
        ? rec
        : {
            ...rec,
            key,
            entryName: currentPairName(rec.entryName),
          };
  }
  return renamed;
}

export async function writeCheckin(
  tournamentId: string,
  record: CheckinRecord
): Promise<Record<string, CheckinRecord>> {
  const current = await readCheckins(tournamentId);
  const next = { ...current, [record.key]: record };
  await dbSetJson(yearKey("checkins", tournamentId), next);
  return next;
}

export async function readCheckinGates(): Promise<Record<string, CheckinDayGate>> {
  return dbGetJson<Record<string, CheckinDayGate>>("checkin-gates", {});
}

export async function writeCheckinGate(
  gate: CheckinDayGate
): Promise<Record<string, CheckinDayGate>> {
  const current = await readCheckinGates();
  const next = { ...current, [gate.date]: gate };
  await dbSetJson("checkin-gates", next);
  return next;
}

export async function readImportJobs(): Promise<ImportPreviewJob[]> {
  return dbGetJson<ImportPreviewJob[]>("import-jobs", []);
}

export async function saveImportJobs(jobs: ImportPreviewJob[]): Promise<void> {
  await dbSetJson("import-jobs", jobs.slice(0, 50));
}

export async function readOrgOverrides(): Promise<Record<string, OrgOverride>> {
  return dbGetJson<Record<string, OrgOverride>>("org-overrides", {});
}

export async function writeOrgOverride(
  override: OrgOverride
): Promise<Record<string, OrgOverride>> {
  const current = await readOrgOverrides();
  const next = { ...current, [override.code]: override };
  await dbSetJson("org-overrides", next);
  return next;
}

const DEFAULT_COURTS: CourtConfig[] = [
  { number: 1, name: "สนาม 1", active: true },
  { number: 2, name: "สนาม 2", active: true },
  { number: 3, name: "สนาม 3", active: true },
  { number: 4, name: "สนาม 4", active: true },
  { number: 5, name: "สนาม 5", active: true },
  { number: 6, name: "สนาม 6", active: true },
];

export async function readCourts(): Promise<CourtConfig[]> {
  const list = await dbGetJson<CourtConfig[]>("courts", []);
  if (!Array.isArray(list) || list.length === 0) {
    return DEFAULT_COURTS;
  }
  return [...list].sort((a, b) => a.number - b.number);
}

export async function saveCourts(courts: CourtConfig[]): Promise<CourtConfig[]> {
  const sorted = [...courts].sort((a, b) => a.number - b.number);
  await dbSetJson("courts", sorted);
  return sorted;
}

export async function getActiveCourtNumbers(): Promise<number[]> {
  const courts = await readCourts();
  return courts.filter((c) => c.active).map((c) => c.number);
}

const DEFAULT_TOURNAMENTS: TournamentRecord[] = [
  {
    id: BUILT_IN_TOURNAMENT_ID,
    name: "การแข่งขันกีฬาแบดมินตันบุคลากร มหาวิทยาลัยเชียงใหม่ ประจำปี 2569",
    season: "2569",
    status: "active",
    teamDates: ["14/12/2569", "17/12/2569", "18/12/2569", "19/12/2569"],
    pairDates: ["21/12/2569", "22/12/2569", "23/12/2569", "24/12/2569", "25/12/2569"],
    checkinDisplayMode: "day_play",
    createdAt: "2026-12-14T00:00:00.000Z",
  },
];

/** Throws when the read fails: guessing the year could show or save the wrong one. */
export async function readTournaments(): Promise<TournamentRecord[]> {
  const list = await dbGetJsonStrict<TournamentRecord[]>("tournaments");
  return list?.length ? list : DEFAULT_TOURNAMENTS;
}

export async function saveTournaments(
  tournaments: TournamentRecord[]
): Promise<TournamentRecord[]> {
  await dbSetJson("tournaments", tournaments);
  return tournaments;
}
