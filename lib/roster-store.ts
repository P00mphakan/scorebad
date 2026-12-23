import crypto from "crypto";
import {
  dbCompareAndSetJson,
  dbDelete,
  dbGetJsonStrict,
  dbGetManyJsonStrict,
  dbSetJson,
} from "./db";
import {
  cleanRoster,
  entryWindow,
  isReopened,
  rosterProblems,
  usesRoster,
  type Roster,
} from "./roster";
import { readDraw } from "./season";
import { readTournaments } from "./store";
import { ORG_NAMES, type TournamentRecord } from "./types";

export class RosterError extends Error {
  constructor(
    message: string,
    readonly status = 400
  ) {
    super(message);
  }
}

// One record per organization, so faculties saving at the same time cannot overwrite each other
function rosterKey(tournamentId: string, org: string): string {
  return `roster.${tournamentId}.${org.toUpperCase()}`.replace(/[^\w.-]/g, "_");
}

async function getRosterTournament(id: string): Promise<TournamentRecord> {
  const tournament = (await readTournaments()).find((t) => t.id === id);
  if (!tournament) throw new RosterError("ไม่พบรายการแข่งขัน", 404);
  if (!usesRoster(tournament)) {
    throw new RosterError("รายการนี้ปิดการแก้ไขรายชื่อแล้ว ทำได้เฉพาะรายงานตัว", 409);
  }
  if ((await readDraw(id))?.matches.length) {
    throw new RosterError("แบ่งสายแล้ว แก้ไขรายชื่อไม่ได้ Admin ต้องล้างสายก่อน", 409);
  }
  return tournament;
}

export function readRoster(tournamentId: string, org: string): Promise<Roster | null> {
  return dbGetJsonStrict<Roster>(rosterKey(tournamentId, org));
}

export async function readRosters(tournamentId: string): Promise<Roster[]> {
  const orgs = [...new Set(Object.keys(ORG_NAMES).map((o) => o.toUpperCase()))];
  const rows = await dbGetManyJsonStrict<Roster>(orgs.map((o) => rosterKey(tournamentId, o)));
  return rows.filter((r): r is Roster => r !== null);
}

async function writeRoster(next: Roster, expectedVersion: number): Promise<Roster> {
  // Atomic: a save that raced with a submit is rejected instead of changing a locked roster
  if (!(await dbCompareAndSetJson(rosterKey(next.tournamentId, next.org), expectedVersion, next))) {
    throw new RosterError("รายชื่อนี้เพิ่งถูกแก้ไขจากที่อื่น กรุณารีเฟรชหน้าก่อน", 409);
  }
  return next;
}

/** The tournament and current roster, or an error when the organization cannot change it now. */
async function openForEditing(
  tournamentId: string,
  org: string
): Promise<{ tournament: TournamentRecord; prev: Roster | null }> {
  const tournament = await getRosterTournament(tournamentId);
  const prev = await readRoster(tournamentId, org);
  if (prev?.status === "submitted") {
    throw new RosterError("ส่งรายชื่อแล้ว แก้ไขไม่ได้ หากต้องแก้ไขกรุณาติดต่อ Admin", 409);
  }
  const window = entryWindow(tournament, org);
  if (window === "unset" || window === "before") {
    throw new RosterError("ยังไม่ถึงช่วงเวลาส่งรายชื่อ", 409);
  }
  if (window === "closed" && !isReopened(prev)) {
    throw new RosterError("ปิดรับรายชื่อแล้ว หากต้องแก้ไขกรุณาติดต่อ Admin", 409);
  }
  return { tournament, prev };
}

function photoKey(tournamentId: string, org: string, athleteId: string): string {
  return `photo.${rosterKey(tournamentId, org)}.${athleteId}`;
}

/** Stores a photo and returns its version, which the manager's next save records on the athlete. */
export async function savePhoto(
  tournamentId: string,
  org: string,
  athleteId: string,
  dataUrl: string
): Promise<string> {
  await openForEditing(tournamentId, org);
  await dbSetJson(photoKey(tournamentId, org, athleteId), dataUrl);
  return Date.now().toString(36);
}

export function readPhoto(tournamentId: string, org: string, athleteId: string): Promise<string | null> {
  return dbGetJsonStrict<string>(photoKey(tournamentId, org, athleteId));
}

/** Nobody may be in the Open category twice, even when two organizations enter them. */
async function checkOpenAcrossOrgs(next: Pick<Roster, "athletes" | "entries">, tournamentId: string, org: string) {
  const openAthletes = (r: Pick<Roster, "athletes" | "entries">) => {
    const ids = new Set(r.entries.filter((e) => e.category === "OPEN").flatMap((e) => e.players));
    return r.athletes.filter((a) => ids.has(a.id));
  };
  const mine = openAthletes(next);
  if (mine.length === 0) return;
  for (const other of await readRosters(tournamentId)) {
    if (other.org === org || other.status !== "submitted") continue;
    const emails = new Set(openAthletes(other).map((a) => a.email));
    const same = mine.find((a) => emails.has(a.email));
    if (same) throw new RosterError(`ประเภท Open: ${same.name} อยู่ในรายชื่อที่ ${other.org} ส่งแล้ว`, 409);
  }
}

export async function saveRoster(input: {
  tournamentId: string;
  org: string;
  athletes: unknown;
  entries: unknown;
  expectedVersion: number;
  submit: boolean;
  actor: string;
  actorName: string;
}): Promise<Roster> {
  const { tournament, prev } = await openForEditing(input.tournamentId, input.org);
  if ((prev?.version ?? 0) !== input.expectedVersion) {
    throw new RosterError("รายชื่อนี้เพิ่งถูกแก้ไขจากที่อื่น กรุณารีเฟรชหน้าก่อน", 409);
  }
  const now = new Date().toISOString();
  const next = cleanRoster(
    input,
    prev?.entries ?? [],
    () => crypto.randomBytes(8).toString("hex"),
    input.org
  );
  if (input.submit) {
    if (next.entries.length === 0) throw new RosterError("กรุณาเพิ่มรายการแข่งอย่างน้อย 1 รายการก่อนกดส่ง");
    const [problem] = rosterProblems(next, input.org, tournament.season);
    if (problem) {
      const athlete = next.athletes.find((a) => a.id === problem.id);
      const entry = next.entries.find((e) => e.id === problem.id);
      throw new RosterError(`${athlete ? athlete.name || "สมาชิกที่ยังไม่มีชื่อ" : entry?.category}: ${problem.text}`);
    }
    await checkOpenAcrossOrgs(next, input.tournamentId, input.org);
  }
  const saved = await writeRoster(
    {
      tournamentId: input.tournamentId,
      org: input.org,
      status: input.submit ? "submitted" : "draft",
      ...next,
      version: input.expectedVersion + 1,
      updatedAt: now,
      updatedBy: input.actor,
      ...(input.submit ? { submittedAt: now, submittedBy: input.actor, submittedByName: input.actorName } : {}),
      history: [
        ...(prev?.history ?? []),
        ...(input.submit ? [{ action: "submit" as const, at: now, by: input.actor }] : []),
      ],
    },
    input.expectedVersion
  );
  const kept = new Set(next.athletes.filter((a) => a.photo).map((a) => a.id));
  const removed = (prev?.athletes ?? []).filter((a) => a.photo && !kept.has(a.id));
  // The roster is already saved; a photo that fails to delete is only unused storage
  await Promise.allSettled(
    removed.map((a) => dbDelete(photoKey(input.tournamentId, input.org, a.id)))
  );
  return saved;
}

export async function reopenRoster(tournamentId: string, org: string, actor: string): Promise<Roster> {
  await getRosterTournament(tournamentId);
  const prev = await readRoster(tournamentId, org);
  if (prev?.status !== "submitted") throw new RosterError("รายชื่อนี้ยังไม่ได้ส่ง", 409);
  const now = new Date().toISOString();
  const { submittedAt: _at, submittedBy: _by, submittedByName: _name, ...rest } = prev;
  return writeRoster(
    {
      ...rest,
      status: "draft",
      version: prev.version + 1,
      updatedAt: now,
      updatedBy: actor,
      history: [...prev.history, { action: "reopen", at: now, by: actor }],
    },
    prev.version
  );
}
