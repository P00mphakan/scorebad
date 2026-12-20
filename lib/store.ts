import fs from "fs";
import path from "path";
import { dbGetJson, dbSetJson } from "./db";
import type { OrgOverride } from "./orgs";
import type {
  CheckinRecord,
  ImportPreviewJob,
  MatchResultOverlay,
  ScoreEventLog,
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

// Async Upstash-ready helpers (automatically use Upstash Redis when env vars are set!)
export async function readOverlaysAsync(): Promise<Record<string, MatchResultOverlay>> {
  return dbGetJson<Record<string, MatchResultOverlay>>("tournament-state", {});
}

export async function writeOverlayAsync(
  matchId: string,
  overlay: MatchResultOverlay
): Promise<Record<string, MatchResultOverlay>> {
  const current = await readOverlaysAsync();
  const next = { ...current, [matchId]: overlay };
  await dbSetJson("tournament-state", next);
  return next;
}

export async function deleteOverlayAsync(
  matchId: string
): Promise<Record<string, MatchResultOverlay>> {
  const current = await readOverlaysAsync();
  delete current[matchId];
  await dbSetJson("tournament-state", current);
  return current;
}

export async function readScoreEvents(): Promise<ScoreEventLog[]> {
  return dbGetJson<ScoreEventLog[]>("score-events", []);
}

export async function appendScoreEvent(event: ScoreEventLog): Promise<ScoreEventLog[]> {
  const current = await readScoreEvents();
  const next = [event, ...current].slice(0, 500);
  await dbSetJson("score-events", next);
  return next;
}

export async function readCheckins(): Promise<Record<string, CheckinRecord>> {
  return dbGetJson<Record<string, CheckinRecord>>("checkins", {});
}

export async function writeCheckin(record: CheckinRecord): Promise<Record<string, CheckinRecord>> {
  const current = await readCheckins();
  const next = { ...current, [record.key]: record };
  await dbSetJson("checkins", next);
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
