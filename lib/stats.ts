import { CATEGORIES, type BracketSlot, type CategoryMeta, type HydratedMatch } from "./types";

export type CategoryStats = {
  category: CategoryMeta;
  entries: number;
  matches: number;
  finished: number;
  champion: BracketSlot | null;
  runnerUp: BracketSlot | null;
  thirds: BracketSlot[]; // both losing semi-finalists; there is no third-place match
};

export type OrgStats = {
  org: string;
  entries: number;
  gold: number;
  silver: number;
  bronze: number;
  played: number;
  won: number;
};

/** "ก (EDU)-ข (RIHES)" plays for both organizations. "Med" and "MED" are the same faculty. */
export function slotOrgs(slot: BracketSlot): string[] {
  const named = [...slot.name.matchAll(/\(([^()]+)\)/g)].map((m) => m[1].trim());
  const orgs = named.length > 0 ? named : [slot.org];
  return [...new Set(orgs.map((o) => (o === "Med" ? "MED" : o)))];
}

/** Placings and totals of one year, always counted from the stored results. */
export function seasonStats(all: HydratedMatch[]): { categories: CategoryStats[]; orgs: OrgStats[] } {
  const byOrg = new Map<string, OrgStats>();
  const add = (slot: BracketSlot | null, field: Exclude<keyof OrgStats, "org">) => {
    if (!slot || slot.isBye) return;
    for (const org of slotOrgs(slot)) {
      let row = byOrg.get(org);
      if (!row) {
        row = { org, entries: 0, gold: 0, silver: 0, bronze: 0, played: 0, won: 0 };
        byOrg.set(org, row);
      }
      row[field]++;
    }
  };
  const loserOf = (m: HydratedMatch) => (m.winner === "A" ? m.teamB : m.teamA);

  const categories = CATEGORIES.flatMap((category): CategoryStats[] => {
    const list = all.filter((m) => m.category === category.id);
    if (list.length === 0) return [];
    const played = list.filter((m) => m.status === "finished" && m.winnerSlot);
    const entries = list
      .filter((m) => m.roundIndex === 0)
      .flatMap((m) => [m.teamA, m.teamB])
      .filter((s) => s && !s.isBye);
    const final = played.find((m) => !m.nextMatchId);
    const semis = final ? played.filter((m) => m.nextMatchId === final.id) : [];
    const champion = final?.winnerSlot ?? null;
    const runnerUp = final ? loserOf(final) : null;
    const thirds = semis.map(loserOf).filter((s): s is BracketSlot => s !== null);

    entries.forEach((s) => add(s, "entries"));
    for (const m of played) {
      add(m.teamA, "played");
      add(m.teamB, "played");
      add(m.winnerSlot, "won");
    }
    add(champion, "gold");
    add(runnerUp, "silver");
    thirds.forEach((s) => add(s, "bronze"));
    return [
      {
        category,
        entries: entries.length,
        matches: list.filter((m) => m.status !== "bye").length,
        finished: played.length,
        champion,
        runnerUp,
        thirds,
      },
    ];
  });

  const orgs = [...byOrg.values()].sort(
    (a, b) =>
      b.gold - a.gold ||
      b.silver - a.silver ||
      b.bronze - a.bronze ||
      b.won - a.won ||
      a.org.localeCompare(b.org)
  );
  return { categories, orgs };
}
