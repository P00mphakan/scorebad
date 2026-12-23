import type { Roster } from "./roster";
import {
  CATEGORIES,
  type BaseMatchDef,
  type BracketSlot,
  type CategoryId,
  type PlayBlock,
  type PlaySettings,
} from "./types";

export type Draw = {
  tournamentId: string;
  version: number;
  matches: BaseMatchDef[]; // empty = the draw was cleared
  warnings: string[];
  scheduleWarnings: string[];
  updatedAt: string;
  updatedBy: string;
};

export type DrawEntry = { id: string; category: CategoryId; slot: BracketSlot };

const BYE: BracketSlot = { name: "Bye", org: "-", isBye: true };
const ROUND_LABELS: Record<number, string> = { 1: "รอบชิงชนะเลิศ", 2: "รอบรองชนะเลิศ" };

/** Every entry from the submitted rosters, named the way brackets show them. */
export function drawEntries(rosters: Roster[]): DrawEntry[] {
  return rosters
    .filter((r) => r.status === "submitted")
    .flatMap((r) => {
      const teams = r.entries.filter((e) => e.category === "TEAM");
      const byId = new Map(r.athletes.map((a) => [a.id, a]));
      return r.entries.map((e) => {
        const players = e.players.flatMap((id) => byId.get(id) ?? []);
        // Open pairs may join two organizations, so each name shows its own
        const label = (p: (typeof players)[number]) =>
          e.category === "OPEN" ? `${p.name} (${p.org})` : p.name;
        return {
        id: e.id,
        category: e.category,
        slot: {
          name:
            e.category !== "TEAM"
              ? players.map(label).join("-")
              : teams.length > 1
                ? `${r.org}_${teams.indexOf(e) + 1}`
                : r.org,
          org: r.org,
          players: players.map((p) => p.name),
        },
      };
      });
    });
}

/** Standard seeding: which rank sits at each position, so ranks 1 and 2 can only meet in the final. */
export function seedPositions(size: number): number[] {
  let order = [1];
  while (order.length < size) {
    const sum = order.length * 2 + 1;
    order = order.flatMap((rank, i) => (i % 2 === 0 ? [rank, sum - rank] : [sum - rank, rank]));
  }
  return order;
}

/** 0 when two positions meet in the first round, 1 in the second, and so on. */
function meetingRound(a: number, b: number): number {
  return 31 - Math.clz32(a ^ b);
}

function shuffle<T>(list: T[], randomInt: (max: number) => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Places entries at random, then swaps unseeded ones until same-organization meetings are as late as possible. */
function placeEntries(
  entries: DrawEntry[],
  seeds: Record<string, number>,
  randomInt: (max: number) => number
): (DrawEntry | null)[] {
  let size = 2;
  while (size < entries.length) size *= 2;
  const rounds = Math.log2(size);
  const positions = seedPositions(size);
  const seeded = entries.filter((e) => seeds[e.id]).sort((a, b) => seeds[a.id] - seeds[b.id]);
  const rest = entries.filter((e) => !seeds[e.id]);

  let best: (DrawEntry | null)[] = [];
  let bestCost = Infinity;
  for (let attempt = 0; attempt < 12 && bestCost > 0; attempt++) {
    // Byes take the last ranks, so they always face the top ranks and never each other
    const ranked = [...seeded, ...shuffle(rest, randomInt)];
    const layout = positions.map((rank) => ranked[rank - 1] ?? null);
    const movable = layout.flatMap((e, i) => (e && !seeds[e.id] ? [i] : []));
    const costAt = (entry: DrawEntry, at: number, ignore: number) => {
      let cost = 0;
      layout.forEach((other, i) => {
        if (other && i !== at && i !== ignore && other.slot.org === entry.slot.org) {
          cost += 8 ** (rounds - 1 - meetingRound(at, i));
        }
      });
      return cost;
    };
    for (let improved = true; improved; ) {
      improved = false;
      for (const i of movable) {
        for (const j of movable) {
          const a = layout[i]!;
          const b = layout[j]!;
          if (j <= i || a.slot.org === b.slot.org) continue;
          if (costAt(a, j, i) + costAt(b, i, j) < costAt(a, i, j) + costAt(b, j, i)) {
            layout[i] = b;
            layout[j] = a;
            improved = true;
          }
        }
      }
    }
    // Meeting in the final (weight 1) is fine, so only earlier meetings count
    let cost = 0;
    layout.forEach((e, i) => {
      if (e) cost += costAt(e, i, i);
    });
    if (cost < bestCost) {
      best = layout;
      bestCost = cost;
    }
  }
  return best;
}

export function buildDraw(
  year: string,
  entries: DrawEntry[],
  seeds: Record<string, number>,
  randomInt: (max: number) => number
): { matches: BaseMatchDef[]; warnings: string[] } {
  const matches: BaseMatchDef[] = [];
  const warnings: string[] = [];

  for (const category of CATEGORIES) {
    const list = entries.filter((e) => e.category === category.id);
    if (list.length === 0) continue;
    if (list.length === 1) {
      warnings.push(`${category.name}: มีเพียง 1 รายการ (${list[0].slot.name}) จึงไม่ได้จัดสาย`);
      continue;
    }
    // Check-in identifies an entry by its name, so names must be unique in a category
    const names = list.map((e) => e.slot.name);
    const duplicate = names.find((n, i) => names.indexOf(n) !== i);
    if (duplicate) throw new Error(`${category.name}: มีรายการชื่อซ้ำกัน "${duplicate}" จากคนละหน่วยงาน`);

    const layout = placeEntries(list, seeds, randomInt);
    const slot = (e: DrawEntry | null): BracketSlot =>
      e ? { ...e.slot, ...(seeds[e.id] ? { seed: seeds[e.id] } : {}) } : BYE;
    let clashes = 0;
    let start = 1;
    let roundIndex = 0;
    for (let count = layout.length / 2; count >= 1; count /= 2) {
      for (let i = 0; i < count; i++) {
        const num = start + i;
        const a = roundIndex === 0 ? layout[i * 2] : null;
        const b = roundIndex === 0 ? layout[i * 2 + 1] : null;
        if (a && b && a.slot.org === b.slot.org) clashes++;
        matches.push({
          // The year keeps a screen left open from another year from saving into this one
          id: `${year}-${category.id}#${num}`,
          category: category.id,
          matchNumber: num,
          round: ROUND_LABELS[count] ?? `รอบ ${count * 2} ${category.isTeam ? "ทีม" : "คู่"}`,
          roundIndex,
          ...(roundIndex === 0 ? { slotA: slot(a), slotB: slot(b) } : {}),
          ...(count > 1
            ? {
                nextMatchId: `${year}-${category.id}#${start + count + Math.floor(i / 2)}`,
                nextSlot: i % 2 === 0 ? ("A" as const) : ("B" as const),
              }
            : {}),
        });
      }
      start += count;
      roundIndex++;
    }
    if (clashes > 0) warnings.push(`${category.name}: หน่วยงานเดียวกันเจอกันรอบแรก ${clashes} คู่ เพราะจำนวนรายการไม่พอให้แยก`);
  }
  return { matches, warnings };
}

export function isByeMatch(m: BaseMatchDef): boolean {
  return Boolean(m.slotA?.isBye || m.slotB?.isBye);
}

type TimeSlot = { date: string; day: number; minute: number };

function toMinutes(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

function blockSlots(dates: string[], block: PlayBlock): TimeSlot[] {
  const slots: TimeSlot[] = [];
  dates.forEach((date, day) => {
    for (let t = toMinutes(block.start); t <= toMinutes(block.end); t += block.minutes) {
      slots.push({ date, day, minute: t });
    }
  });
  return slots;
}

/** Assigns each match to a time slot. Returns null when they do not all fit. */
function fillSlots(
  matches: BaseMatchDef[],
  slots: TimeSlot[],
  courts: number,
  days: number,
  options: { avoidPlayerClash: boolean; spreadDays: boolean }
): { placed: Map<string, number>; possibleClashes: number } | null {
  const feeders = new Map<string, BaseMatchDef[]>();
  for (const m of matches) {
    if (m.nextMatchId) feeders.set(m.nextMatchId, [...(feeders.get(m.nextMatchId) ?? []), m]);
  }
  // Who is certain to play in a match, and who could still get there by winning
  const certain = new Map<string, Set<string>>();
  const possible = new Map<string, Set<string>>();
  for (const m of [...matches].sort((a, b) => a.roundIndex - b.roundIndex)) {
    const sure = new Set<string>();
    // By name alone: in Open a player may be entered by another organization
    for (const s of [m.slotA, m.slotB]) s?.players?.forEach((p) => sure.add(p));
    const maybe = new Set(sure);
    for (const f of feeders.get(m.id) ?? []) {
      possible.get(f.id)!.forEach((p) => maybe.add(p));
      if (isByeMatch(f)) certain.get(f.id)!.forEach((p) => sure.add(p));
    }
    certain.set(m.id, sure);
    possible.set(m.id, maybe);
  }
  const overlaps = (names: Set<string>, busy: Set<string>) => [...names].some((p) => busy.has(p));
  const lastRound = new Map<CategoryId, number>();
  for (const m of matches) lastRound.set(m.category, Math.max(lastRound.get(m.category) ?? 0, m.roundIndex));
  const roundsLeft = (m: BaseMatchDef) => lastRound.get(m.category)! - m.roundIndex;
  // Latest day a match can be played and still leave room for the rounds after it
  const roundsPerDay = Math.ceil(slots.length / days / 2);
  const lastDay = (m: BaseMatchDef) => days - 1 - Math.floor(roundsLeft(m) / roundsPerDay);

  let waiting = matches.filter((m) => !isByeMatch(m)).sort((a, b) => roundsLeft(b) - roundsLeft(a));
  const placed = new Map<string, number>();
  let possibleClashes = 0;
  let day = -1;
  let quota = 0;
  for (let i = 0; i < slots.length && waiting.length > 0; i++) {
    if (slots[i].day !== day) {
      day = slots[i].day;
      quota = options.spreadDays ? Math.ceil(waiting.length / (days - day)) : Infinity;
    }
    const ready = waiting.filter((m) =>
      (feeders.get(m.id) ?? []).every((f) => {
        if (isByeMatch(f)) return true;
        const at = placed.get(f.id);
        // Winners get at least one time slot to rest before playing again on the same day
        return at !== undefined && at < i && (slots[at].day !== day || i - at >= 2);
      })
    );
    const busy = new Set<string>();
    const maybeBusy = new Set<string>();
    const chosen: BaseMatchDef[] = [];
    // First matches that cannot share a player at all, then ones that only might
    for (const strict of [true, false]) {
      for (const m of ready) {
        if (chosen.length >= courts) break;
        if (chosen.includes(m) || (chosen.length >= quota && lastDay(m) > day)) continue;
        const risky = overlaps(possible.get(m.id)!, maybeBusy);
        if (strict && risky) continue;
        if (options.avoidPlayerClash && overlaps(certain.get(m.id)!, busy)) continue;
        if (risky) possibleClashes++;
        certain.get(m.id)!.forEach((p) => busy.add(p));
        possible.get(m.id)!.forEach((p) => maybeBusy.add(p));
        chosen.push(m);
      }
    }
    chosen.forEach((m) => placed.set(m.id, i));
    quota = Math.max(0, quota - chosen.length);
    waiting = waiting.filter((m) => !placed.has(m.id));
  }
  return waiting.length === 0 ? { placed, possibleClashes } : null;
}

/** Gives every playable match a date and time, team events and pairs on their own dates. */
export function scheduleDraw(
  matches: BaseMatchDef[],
  play: PlaySettings
): { matches: BaseMatchDef[]; warnings: string[] } {
  const warnings: string[] = [];
  const result = new Map<string, BaseMatchDef["schedule"]>();
  for (const kind of ["team", "pair"] as const) {
    const label = kind === "team" ? "ประเภททีม" : "ประเภทคู่";
    const list = matches.filter((m) => (m.category === "TEAM") === (kind === "team"));
    const total = list.filter((m) => !isByeMatch(m)).length;
    if (total === 0) continue;
    const { dates, ...block } = play[kind];
    if (dates.length === 0) throw new Error(`${label}: กรุณากำหนดวันแข่งก่อน`);
    const slots = blockSlots(dates, block);
    let fit: ReturnType<typeof fillSlots> = null;
    let avoidPlayerClash = true;
    for (const avoid of [true, false]) {
      for (const spreadDays of [true, false]) {
        if (fit) continue;
        avoidPlayerClash = avoid;
        fit = fillSlots(list, slots, block.courts, dates.length, { avoidPlayerClash, spreadDays });
      }
    }
    if (!fit) {
      throw new Error(
        `${label}: มี ${total} แมตช์ แต่วันและเวลาที่ตั้งไว้จัดได้ไม่ครบ (มี ${slots.length * block.courts} ช่อง) กรุณาเพิ่มวัน เวลา หรือจำนวนสนาม`
      );
    }
    const { placed, possibleClashes } = fit;
    if (!avoidPlayerClash) {
      warnings.push(`${label}: เวลาแข่งไม่พอ มีคนต้องแข่ง 2 รายการพร้อมกัน กรุณาเพิ่มวัน เวลา หรือสนาม`);
    } else if (possibleClashes > 0) {
      warnings.push(
        `${label}: ${possibleClashes} แมตช์อาจมีนักกีฬาชนเวลากับอีกรายการ ขึ้นกับว่าใครชนะเข้ารอบ`
      );
    }
    const order = new Map<number, number>();
    for (const m of [...list].sort((a, b) => (placed.get(a.id) ?? 0) - (placed.get(b.id) ?? 0))) {
      const at = placed.get(m.id);
      if (at === undefined) continue;
      const { date, day, minute } = slots[at];
      const orderPlay = (order.get(day) ?? 0) + 1;
      order.set(day, orderPlay);
      const time = `${String(Math.floor(minute / 60)).padStart(2, "0")}.${String(minute % 60).padStart(2, "0")}น`;
      result.set(m.id, { date, day: `Day${day + 1}`, orderPlay, time, code: `Day${day + 1}-${orderPlay}-${time}` });
    }
  }
  return {
    matches: matches.map(({ schedule: _old, ...m }) => {
      const schedule = result.get(m.id);
      return schedule ? { ...m, schedule } : m;
    }),
    warnings,
  };
}

export function isFullyScheduled(matches: BaseMatchDef[]): boolean {
  return matches.length > 0 && matches.every((m) => isByeMatch(m) || m.schedule);
}

/** "ENG_1 — ชายคู่". Teams choose who plays each rubber on the day. */
export function rubberEntryName(slot: BracketSlot, label: string): string {
  return `${slot.name} — ${label}`;
}
