import Link from "next/link";
import { redirect } from "next/navigation";
import { countByCategory, thaiTime } from "@/components/RosterView";
import TeamManager from "@/components/TeamManager";
import { getServerSession } from "@/lib/auth";
import { evaluateCheckinGate, getBangkokNowParts } from "@/lib/checkin-gate";
import { mergeOrgMaps } from "@/lib/orgs";
import { entryDeadline, entryWindow, usesRoster } from "@/lib/roster";
import { readRoster } from "@/lib/roster-store";
import { loadMatches, loadSeason } from "@/lib/season";
import { readCheckinGates, readCheckins, readOrgOverrides, readTournaments } from "@/lib/store";
import { getTeamEntries } from "@/lib/team-entries";

export const dynamic = "force-dynamic";

export default async function TeamPage() {
  const user = await getServerSession();
  if (!user) redirect("/login");
  const org = user.managedOrg;
  if (user.role !== "manager" || !org) redirect("/");

  const [season, gates, overrides, tournaments] = await Promise.all([
    loadSeason(),
    readCheckinGates(),
    readOrgOverrides(),
    readTournaments(),
  ]);
  const [matches, checkins, rosters] = await Promise.all([
    loadMatches(season),
    readCheckins(season.id),
    Promise.all(
      tournaments.filter(usesRoster).map(async (tournament) => ({
        tournament,
        roster: await readRoster(tournament.id, org),
      }))
    ),
  ]);
  const entries = getTeamEntries(matches, org);
  const checkedIn: Record<string, string> = {};
  for (const e of entries) {
    const rec = checkins[e.key];
    if (rec?.status === "checked_in") checkedIn[e.key] = rec.checkedInAt;
  }
  const today = getBangkokNowParts().thaiDateStr;
  const { isOpen, reason } = evaluateCheckinGate(today, gates);

  return (
    <TeamManager
      orgName={mergeOrgMaps(overrides).names[org] ?? org}
      entries={entries}
      initialCheckedIn={checkedIn}
      today={today}
      gate={{ isOpen, reason }}
    >
      {rosters.map(({ tournament, roster }) => (
        <section
          key={tournament.id}
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 md:p-5"
        >
          <div>
            <h2 className="text-base font-black">รายชื่อแข่งปี {tournament.season}</h2>
            <p className="mt-1 text-sm text-slate-600">
              {roster?.status === "submitted"
                ? `ส่งแล้วเมื่อ ${thaiTime(roster.submittedAt!)}`
                : {
                    unset: "ยังไม่ได้กำหนดช่วงส่งรายชื่อ",
                    before: `เริ่มส่งได้ ${thaiTime(tournament.entryOpenAt ?? "")}`,
                    open: `ยังไม่ได้ส่ง ปิดรับ ${thaiTime(entryDeadline(tournament, org) ?? "")}`,
                    closed: "ปิดรับรายชื่อแล้ว ยังไม่ได้ส่ง",
                  }[entryWindow(tournament, org)]}
            </p>
            {roster && roster.entries.length > 0 && (
              <p className="mt-1 text-xs text-slate-600">{countByCategory(roster.entries)}</p>
            )}
          </div>
          <Link
            href={`/team/${tournament.season}`}
            className="rounded-xl bg-purple-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-purple-800"
          >
            {roster?.status !== "submitted" && entryWindow(tournament, org) === "open"
              ? "กรอกรายชื่อ"
              : "ดูรายชื่อ"}
          </Link>
        </section>
      ))}
    </TeamManager>
  );
}
