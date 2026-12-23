import { notFound, redirect } from "next/navigation";
import RosterEditor from "@/components/RosterEditor";
import { getServerSession } from "@/lib/auth";
import { mergeOrgMaps } from "@/lib/orgs";
import { entryDeadline, entryWindow, usesRoster } from "@/lib/roster";
import { readRoster } from "@/lib/roster-store";
import { readDraw } from "@/lib/season";
import { readOrgOverrides, readTournaments } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function TeamRosterPage({ params }: { params: Promise<{ year: string }> }) {
  const user = await getServerSession();
  if (!user) redirect("/login");
  const org = user.managedOrg;
  if (user.role !== "manager" || !org) redirect("/");
  const { year } = await params;
  const tournament = (await readTournaments()).find((t) => t.season === year);
  if (!tournament) notFound();
  if (!usesRoster(tournament)) redirect("/team");
  const [roster, draw, overrides] = await Promise.all([
    readRoster(tournament.id, org),
    readDraw(tournament.id),
    readOrgOverrides(),
  ]);
  return (
    <RosterEditor
      tournament={{
        id: tournament.id,
        season: tournament.season,
        entryOpenAt: tournament.entryOpenAt,
        deadline: entryDeadline(tournament, org),
      }}
      org={org}
      orgName={mergeOrgMaps(overrides).names[org] ?? org}
      representative={user.displayName}
      initialRoster={roster}
      entryWindow={entryWindow(tournament, org)}
      drawn={Boolean(draw?.matches.length)}
    />
  );
}
