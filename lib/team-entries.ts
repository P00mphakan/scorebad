import { rubberEntryName } from "./draw";
import { sameOrg } from "./roles";
import type { BracketSlot, CategoryId, HydratedMatch, RubberType } from "./types";

export type TeamEntry = {
  key: string; // same key format as the check-in screens
  category: CategoryId;
  entryName: string;
  org: string;
  rubber?: RubberType;
  matches: { id: string; round: string; status: string; date?: string; time?: string; court: number | null }[];
};

const RUBBERS: [RubberType, string][] = [
  ["MD", "ชายคู่"],
  ["WD", "หญิงคู่"],
  ["XD", "คู่ผสม"],
];

/** Every team rubber and pair entered by one organization, with the matches they appear in. */
export function getTeamEntries(matches: HydratedMatch[], org: string): TeamEntry[] {
  return collectEntries(matches, (slot) => sameOrg(slot.org, org));
}

/** Splits a name into first and last, without case, tone marks, "์" or an organization in brackets. */
function nameParts(name: string): { first: string; last: string } {
  const [first = "", ...rest] = name
    .normalize("NFC")
    .replace(/\([^)]*\)/g, " ")
    .replace(/[\u0E47-\u0E4E]/g, "")
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
  return { first, last: rest.join(" ") };
}

function editDistance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    row = next;
  }
  return row[b.length];
}

/**
 * The draw was typed by hand, so a surname may be slightly misspelled: "สงศ์สุวรรณ" for "วงศ์สุวรรณ์".
 * First names must match, since relatives share a surname and may differ by one letter.
 */
export function sameName(a: string, b: string): boolean {
  const x = nameParts(a);
  const y = nameParts(b);
  if (!x.first || x.first !== y.first) return false;
  if (x.last === y.last) return true;
  const shorter = Math.min(x.last.length, y.last.length);
  return shorter >= 4 && editDistance(x.last, y.last) <= (shorter >= 8 ? 2 : 1);
}

/** The entries one person plays in. The 2569 teams list no player names, so only pairs match there. */
export function getPlayerEntries(matches: HydratedMatch[], names: string[]): TeamEntry[] {
  return collectEntries(matches, (slot) => {
    const players = slot.players ?? slot.name.split("-");
    return players.some((p) => names.some((n) => sameName(p, n)));
  });
}

function collectEntries(
  matches: HydratedMatch[],
  wanted: (slot: BracketSlot) => boolean
): TeamEntry[] {
  const byKey = new Map<string, TeamEntry>();
  for (const m of matches) {
    for (const slot of [m.teamA, m.teamB]) {
      if (!slot || slot.isBye || !wanted(slot)) continue;
      const base = { category: m.category, org: slot.org };
      const entries: Omit<TeamEntry, "matches">[] =
        m.category === "TEAM"
          ? RUBBERS.map(([rubber, label]) => ({
              ...base,
              key: `TEAM:${slot.name}:${rubber}`,
              entryName: rubberEntryName(slot, label),
              rubber,
            }))
          : [{ ...base, key: `${m.category}:${slot.name}`, entryName: slot.name }];
      for (const e of entries) {
        const entry = byKey.get(e.key) ?? { ...e, matches: [] };
        if (m.status !== "bye") {
          entry.matches.push({
            id: m.id,
            round: m.round,
            status: m.status,
            date: m.schedule?.date,
            time: m.schedule?.time,
            court: m.court ?? null,
          });
        }
        byKey.set(e.key, entry);
      }
    }
  }
  return [...byKey.values()];
}
