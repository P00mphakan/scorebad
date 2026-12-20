import BtmsDashboard from "@/components/BtmsDashboard";
import { getServerSession } from "@/lib/auth";
import { hydrateMatches } from "@/lib/data";
import { mergeOrgMaps } from "@/lib/orgs";
import { readOrgOverrides, readOverlaysAsync } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [user, overlays, orgOverrides] = await Promise.all([
    getServerSession(),
    readOverlaysAsync(),
    readOrgOverrides(),
  ]);
  const initialMatches = hydrateMatches(overlays);
  const orgMaps = mergeOrgMaps(orgOverrides);
  return (
    <BtmsDashboard
      initialMatches={initialMatches}
      initialUser={user}
      initialOrgNames={orgMaps.names}
      initialOrgLogos={orgMaps.logos}
      initialOrgShorts={orgMaps.shortNames}
    />
  );
}
