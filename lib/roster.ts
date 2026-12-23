import { CATEGORIES, ORG_NAMES } from "./types";
import type { CategoryId, CategoryMeta, PlayBlock, PlaySettings, TournamentRecord } from "./types";

/** The 2569 draw is built into lib/data, so its entries are final and only check-in remains. */
export const BUILT_IN_TOURNAMENT_ID = "cmu-badminton-2569";

export type Athlete = {
  id: string;
  name: string; // first and last name, without a title
  gender: "M" | "F" | "";
  birthYear: number | null; // Buddhist era
  email: string;
  phone: string;
  org: string; // differs from the roster's only for an Open partner from another organization
  photo?: string; // version of the stored photo; the image is kept apart
};

export type RosterEntry = {
  id: string;
  category: CategoryId;
  players: string[]; // athlete ids: two for a pair ("" while not chosen), the squad for a team
};

export type Roster = {
  tournamentId: string;
  org: string;
  status: "draft" | "submitted";
  athletes: Athlete[];
  entries: RosterEntry[];
  version: number;
  updatedAt: string;
  updatedBy: string;
  submittedAt?: string;
  submittedBy?: string;
  submittedByName?: string; // the organization's representative
  history: { action: "submit" | "reopen"; at: string; by: string }[];
};

export const TEAM_SIZE = { min: 6, max: 10, perGender: 3 };
export const MAX_TEAMS = 2;
const MAX_ATHLETES = 150;
const MAX_ENTRIES = 60;
const MAX_TEXT = 100;

/** Rosters and the draw can only change while a year is being prepared. */
export function usesRoster(t: TournamentRecord): boolean {
  return t.id !== BUILT_IN_TOURNAMENT_ID && t.status === "draft";
}

export type EntryWindow = "unset" | "before" | "open" | "closed";

/** For one organization, or the common period when none is given. */
export function entryWindow(
  t: TournamentRecord,
  org?: string,
  now: Date = new Date()
): EntryWindow {
  if (!t.entryOpenAt || !t.entryCloseAt) return "unset";
  if (now < new Date(t.entryOpenAt)) return "before";
  return now < new Date(entryDeadline(t, org)!) ? "open" : "closed";
}

export function entryDeadline(t: TournamentRecord, org?: string): string | undefined {
  return (org && t.entryCloseByOrg?.[org]) || t.entryCloseAt;
}

/** Drawing waits for every organization, including those given a later deadline. */
export function allEntriesClosed(t: TournamentRecord): boolean {
  return [undefined, ...Object.keys(t.entryCloseByOrg ?? {})].every(
    (org) => entryWindow(t, org) === "closed"
  );
}

/** A roster an admin unlocked may still be corrected and resubmitted after the deadline. */
export function isReopened(roster: Roster | null): boolean {
  return roster?.status === "draft" && roster.history.at(-1)?.action === "reopen";
}

const DEFAULT_PLAY: Record<"team" | "pair", PlayBlock> = {
  team: { start: "18:00", end: "20:00", minutes: 60, courts: 4 },
  pair: { start: "18:00", end: "21:00", minutes: 20, courts: 6 },
};

export function playSettings(t: TournamentRecord): PlaySettings {
  const play = t.play ?? DEFAULT_PLAY;
  return {
    team: { ...play.team, dates: t.teamDates },
    pair: { ...play.pair, dates: t.pairDates },
  };
}

function pairType(category: CategoryId): "MD" | "WD" | "XD" | null {
  const type = category.slice(0, 2);
  return type === "MD" || type === "WD" || type === "XD" ? type : null;
}

/** "ชาย 2 คน · เกิดไม่เกิน พ.ศ. 2535" */
export function categoryRule(category: CategoryMeta, season: string): string {
  if (category.id === "TEAM") {
    return `${TEAM_SIZE.min}–${TEAM_SIZE.max} คน ชายอย่างน้อย ${TEAM_SIZE.perGender} คน หญิงอย่างน้อย ${TEAM_SIZE.perGender} คน`;
  }
  if (category.id === "OPEN") return "ไม่จำกัดเพศและอายุ คู่กับคนต่างหน่วยงานได้";
  const who = { MD: "ชาย 2 คน", WD: "หญิง 2 คน", XD: "ชาย 1 คน หญิง 1 คน" }[pairType(category.id)!];
  return category.minAge
    ? `${who} · เกิดไม่เกิน พ.ศ. ${Number(season) - category.minAge}`
    : `${who} · ไม่จำกัดอายุ`;
}

/** Whether one athlete may be chosen. Details still missing are reported when submitting instead. */
export function mayPlay(a: Athlete, category: CategoryMeta, org: string, season: string): boolean {
  if (category.id === "OPEN") return true;
  if (a.org !== org) return false;
  const type = pairType(category.id);
  if (a.gender && ((type === "MD" && a.gender !== "M") || (type === "WD" && a.gender !== "F"))) return false;
  return !category.minAge || !a.birthYear || Number(season) - a.birthYear >= category.minAge;
}

export type RosterProblem = { id: string; text: string };

function athleteProblem(a: Athlete, season: string): string | null {
  if (!/\S \S/.test(a.name)) return "กรุณากรอกชื่อและนามสกุล";
  if (!a.gender) return "กรุณาเลือกเพศ";
  const age = Number(season) - (a.birthYear ?? 0);
  if (!a.birthYear || age < 15 || age > 100) return "กรุณากรอกปีเกิดเป็น พ.ศ. 4 หลัก";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(a.email)) return "กรุณากรอกอีเมลให้ถูกต้อง";
  if (!/^\d{9,10}$/.test(a.phone)) return "กรุณากรอกเบอร์โทร 9–10 หลัก";
  return null;
}

/** Everything that stops a roster from being submitted. Ids are of athletes or entries. */
export function rosterProblems(
  { athletes, entries }: Pick<Roster, "athletes" | "entries">,
  org: string,
  season: string
): RosterProblem[] {
  const problems: RosterProblem[] = [];
  const emails = new Set<string>();
  for (const a of athletes) {
    const text = athleteProblem(a, season) ?? (emails.has(a.email) ? "อีเมลซ้ำกับสมาชิกคนอื่น" : null);
    if (text) problems.push({ id: a.id, text });
    emails.add(a.email);
  }

  const byId = new Map(athletes.map((a) => [a.id, a]));
  const taken = new Set<string>();
  for (const e of entries) {
    const category = CATEGORIES.find((c) => c.id === e.category)!;
    const players = e.players.flatMap((id) => byId.get(id) ?? []);
    const men = players.filter((p) => p.gender === "M").length;
    const women = players.filter((p) => p.gender === "F").length;
    const repeated = players.find((p) => taken.has(`${e.category}:${p.id}`));
    players.forEach((p) => taken.add(`${e.category}:${p.id}`));
    const barred = players.find((p) => !mayPlay(p, category, org, season));
    let text: string | null = null;
    if (category.isTeam) {
      if (
        players.length < TEAM_SIZE.min ||
        players.length > TEAM_SIZE.max ||
        men < TEAM_SIZE.perGender ||
        women < TEAM_SIZE.perGender
      ) {
        text = `ต้องมี ${categoryRule(category, season)} (ตอนนี้ชาย ${men} หญิง ${women})`;
      }
    } else if (players.length < 2) text = "กรุณาเลือกนักกีฬาให้ครบ 2 คน";
    else if (players[0] === players[1]) text = "เลือกนักกีฬาคนเดียวกันซ้ำ";
    else if (pairType(e.category) === "XD" && (men !== 1 || women !== 1)) text = "คู่ผสมต้องเป็นชาย 1 คน หญิง 1 คน";
    else if (!players.some((p) => p.org === org)) text = "ต้องมีนักกีฬาของหน่วยงานนี้อย่างน้อย 1 คน";
    if (!text && barred) text = `${barred.name} ลงประเภทนี้ไม่ได้ (${categoryRule(category, season)})`;
    if (!text && repeated) text = `${repeated.name} ลงประเภทนี้ซ้ำ`;
    if (text) problems.push({ id: e.id, text });
  }
  return problems;
}

/**
 * Cleans a roster sent by a manager. Drafts may be incomplete; submitting must pass rosterProblems.
 * An entry keeps its id only while its players are unchanged.
 */
export function cleanRoster(
  input: { athletes?: unknown; entries?: unknown },
  previous: RosterEntry[],
  newId: () => string,
  org: string
): Pick<Roster, "athletes" | "entries"> {
  if (!Array.isArray(input.athletes) || !Array.isArray(input.entries)) throw new Error("รูปแบบรายชื่อไม่ถูกต้อง");
  if (input.athletes.length > MAX_ATHLETES) throw new Error(`เพิ่มสมาชิกได้ไม่เกิน ${MAX_ATHLETES} คน`);
  if (input.entries.length > MAX_ENTRIES) throw new Error(`ส่งได้ไม่เกิน ${MAX_ENTRIES} รายการต่อหน่วยงาน`);

  const ids = new Set<string>();
  const athletes = input.athletes.map((raw: Partial<Athlete> | null): Athlete => {
    const text = (v: unknown) => {
      const s = typeof v === "string" ? v.normalize("NFC").trim().replace(/\s+/g, " ") : "";
      if (s.length > MAX_TEXT) throw new Error(`ข้อมูลสมาชิกยาวเกิน ${MAX_TEXT} ตัวอักษร`);
      return s;
    };
    const id = String(raw?.id ?? "");
    if (!ATHLETE_ID.test(id) || ids.has(id)) throw new Error("รูปแบบรายชื่อไม่ถูกต้อง");
    ids.add(id);
    const year = Number(raw?.birthYear);
    const from = text(raw?.org) || org;
    if (!Object.hasOwn(ORG_NAMES, from)) throw new Error("สังกัดของสมาชิกไม่ถูกต้อง");
    return {
      id,
      name: text(raw?.name),
      gender: raw?.gender === "M" || raw?.gender === "F" ? raw.gender : "",
      birthYear: Number.isInteger(year) && year > 2400 && year < 2700 ? year : null,
      email: text(raw?.email).toLowerCase(),
      phone: text(raw?.phone).replace(/[\s-]/g, ""),
      org: from,
      ...(typeof raw?.photo === "string" && /^[a-z0-9]{1,16}$/.test(raw.photo) ? { photo: raw.photo } : {}),
    };
  });

  const usedIds = new Set<string>();
  const entries = input.entries.map((raw: Partial<RosterEntry> | null): RosterEntry => {
    const category = CATEGORIES.find((c) => c.id === raw?.category);
    if (!category) throw new Error("ประเภทการแข่งขันไม่ถูกต้อง");
    const chosen = (Array.isArray(raw?.players) ? raw.players : []).map((p) => (ids.has(p) ? p : ""));
    const players = category.isTeam
      ? [...new Set(chosen.filter(Boolean))]
      : [chosen[0] ?? "", chosen[1] ?? ""];
    const before = previous.find((e) => e.id === raw?.id);
    const unchanged =
      before &&
      !usedIds.has(before.id) &&
      before.category === category.id &&
      before.players.join() === players.join();
    const id = unchanged ? before.id : newId();
    usedIds.add(id);
    return { id, category: category.id, players };
  });
  if (entries.filter((e) => e.category === "TEAM").length > MAX_TEAMS) {
    throw new Error(`ประเภททีมส่งได้ไม่เกิน ${MAX_TEAMS} ทีม`);
  }
  return { athletes, entries };
}

export const ATHLETE_ID = /^[0-9a-f]{16}$/;
