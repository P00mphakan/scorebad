import PublicCheckin from "@/components/PublicCheckin";
import { hydrateMatches } from "@/lib/data";
import { mergeOrgMaps } from "@/lib/orgs";
import {
  getActiveCheckinDisplayMode,
  getActiveTournament,
  readCheckinGates,
  readCheckins,
  readOrgOverrides,
  readOverlaysAsync,
} from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function PublicCheckinPage({
  searchParams,
}: {
  searchParams: Promise<{ key?: string }>;
}) {
  const activeTournament = await getActiveTournament();
  const tournamentClosed = Boolean(
    activeTournament?.checkinClosedForTournament || activeTournament?.frozen
  );

  // When tournament is finished/closed, skip heavy Redis reads to minimize Vercel load
  if (tournamentClosed) {
    return (
      <PublicCheckin
        matches={[]}
        initialCheckins={{}}
        initialDisplayMode="day_play"
        initialGates={{}}
        orgNames={{}}
        orgLogos={{}}
        tournamentClosed
        tournamentName={activeTournament?.name}
      />
    );
  }

  const [{ key }, overlays, checkins, orgOverrides, checkinDisplayMode, checkinGates] =
    await Promise.all([
      searchParams,
      readOverlaysAsync(),
      readCheckins(),
      readOrgOverrides(),
      getActiveCheckinDisplayMode(),
      readCheckinGates(),
    ]);
  const matches = hydrateMatches(overlays);
  const { names, logos } = mergeOrgMaps(orgOverrides);

  return (
    <PublicCheckin
      matches={matches}
      initialCheckins={checkins}
      initialKey={key}
      initialDisplayMode={checkinDisplayMode}
      initialGates={checkinGates}
      orgNames={names}
      orgLogos={logos}
      tournamentClosed={false}
      tournamentName={activeTournament?.name}
    />
  );
}
