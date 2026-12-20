import PublicCheckin from "@/components/PublicCheckin";
import { hydrateMatches } from "@/lib/data";
import { mergeOrgMaps } from "@/lib/orgs";
import { readCheckins, readOrgOverrides, readOverlaysAsync } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function PublicCheckinPage({
  searchParams,
}: {
  searchParams: Promise<{ key?: string }>;
}) {
  const [{ key }, overlays, checkins, orgOverrides] = await Promise.all([
    searchParams,
    readOverlaysAsync(),
    readCheckins(),
    readOrgOverrides(),
  ]);
  const matches = hydrateMatches(overlays);
  const { names, logos } = mergeOrgMaps(orgOverrides);

  return (
    <PublicCheckin
      matches={matches}
      initialCheckins={checkins}
      initialKey={key}
      orgNames={names}
      orgLogos={logos}
    />
  );
}
