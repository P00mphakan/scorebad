import { getBangkokNowParts, parseThaiDateNum } from "./checkin-gate";
import { BUILT_IN_TOURNAMENT_ID } from "./roster";
import { readRosters } from "./roster-store";
import { loadMatches, type Season } from "./season";
import { readCheckins } from "./store";
import { getPlayerEntries, sameName } from "./team-entries";
import type { CategoryId, CheckinRecord, RubberType, SessionUser } from "./types";

export type MyEntry = {
  key: string;
  category: CategoryId;
  entryName: string;
  org: string;
  rubber?: RubberType;
  date?: string; // the match on the check-in day, or else the latest known one
  time?: string;
  canCheckin: boolean; // plays on the check-in day
};

/**
 * Entries the signed-in person plays in, plus their check-ins. Matched by the email their faculty
 * registered, the name CMU returned, and the name an admin linked to this CMU account.
 */
export async function loadMyCheckin(
  user: SessionUser,
  season: Season
): Promise<{ entries: MyEntry[]; checkins: Record<string, CheckinRecord>; playDate: string }> {
  const [matches, all, rosters] = await Promise.all([
    loadMatches(season),
    readCheckins(season.id),
    season.id === BUILT_IN_TOURNAMENT_ID ? [] : readRosters(season.id),
  ]);
  const today = getBangkokNowParts();
  // Today, or the next match day when nothing is played today
  const playDate =
    matches
      .flatMap((m) => (m.status !== "bye" && m.schedule?.date ? [m.schedule.date] : []))
      .filter((d) => parseThaiDateNum(d) >= today.thaiDateNum)
      .sort((a, b) => parseThaiDateNum(a) - parseThaiDateNum(b))[0] ?? today.thaiDateStr;
  const everyDay = season.tournament.checkinDisplayMode === "all";

  const names = [user.cmuName, user.playerName].filter((n): n is string => Boolean(n));
  const registered = rosters
    .filter((r) => r.status === "submitted")
    .flatMap((r) => r.athletes)
    .filter((a) => a.email === user.cmuAccount || names.some((n) => sameName(a.name, n)));
  // A team's three rubbers belong to its whole squad, except the doubles of the other gender
  const gender = registered[0]?.gender;
  const mine = getPlayerEntries(matches, [...names, ...registered.map((a) => a.name)]).filter(
    (e) => !(e.rubber === "MD" && gender === "F") && !(e.rubber === "WD" && gender === "M")
  );
  const checkins: Record<string, CheckinRecord> = {};
  const entries = mine.map(({ matches: played, ...entry }): MyEntry => {
    if (all[entry.key]) checkins[entry.key] = all[entry.key];
    const onDay = played.find((m) => m.date === playDate);
    const shown = onDay ?? played.at(-1);
    return { ...entry, date: shown?.date, time: shown?.time, canCheckin: everyDay || Boolean(onDay) };
  });
  return { entries, checkins, playDate };
}
