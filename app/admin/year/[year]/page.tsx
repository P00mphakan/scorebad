import { notFound, redirect } from "next/navigation";
import SeasonAdmin from "@/components/SeasonAdmin";
import { getServerSession, listPublicUsers } from "@/lib/auth";
import { drawEntries } from "@/lib/draw";
import { mergeOrgMaps } from "@/lib/orgs";
import { isAdmin } from "@/lib/roles";
import { allEntriesClosed, entryWindow, playSettings, usesRoster } from "@/lib/roster";
import { readRosters } from "@/lib/roster-store";
import { readDraw, unfinishedInActiveSeason } from "@/lib/season";
import { readOrgOverrides, readTournaments } from "@/lib/store";
import { ORG_OPTIONS } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function SeasonPage({ params }: { params: Promise<{ year: string }> }) {
  const user = await getServerSession();
  if (!user) redirect("/login");
  if (!isAdmin(user.role)) redirect("/");
  const { year } = await params;
  const tournament = (await readTournaments()).find((t) => t.season === year);
  if (!tournament) notFound();
  if (!usesRoster(tournament)) redirect("/admin/manage");

  const [rosters, draw, overrides, users, closing] = await Promise.all([
    readRosters(tournament.id),
    readDraw(tournament.id),
    readOrgOverrides(),
    listPublicUsers(),
    unfinishedInActiveSeason(),
  ]);
  const { names, logos } = mergeOrgMaps(overrides);
  return (
    <SeasonAdmin
      tournament={tournament}
      play={playSettings(tournament)}
      entryWindow={entryWindow(tournament)}
      entries={drawEntries(rosters)}
      closing={closing}
      entriesClosed={allEntriesClosed(tournament)}
      orgs={ORG_OPTIONS.map(([code]) => ({
        code,
        name: names[code],
        status: rosters.find((r) => r.org === code)?.status ?? null,
        managers: users.filter((u) => u.managedOrg === code).map((u) => u.displayName),
      }))}
      draw={draw}
      logos={logos}
    />
  );
}
