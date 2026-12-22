import PublicCheckin from "@/components/PublicCheckin";
import { hydrateMatches } from "@/lib/data";
import { mergeOrgMaps } from "@/lib/orgs";
import {
  getActiveCheckinDisplayMode,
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
    />
  );
}
